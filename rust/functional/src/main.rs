//! i6 echo APIs via smithy-rs clients: the cases are data, a pure core judges and renders
//! them, and an imperative shell (`send`, `main`) does the I/O.

use std::collections::BTreeMap;
use std::error::Error;
use std::iter::{once, successors};
use std::mem::take;
use std::process::ExitCode;
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::{Duration, Instant};

use i6_echo_alpha::config::interceptors::BeforeTransmitInterceptorContextRef as Ctx;
use i6_echo_alpha::config::{BehaviorVersion, ConfigBag as Bag, RuntimeComponents as Parts};
use i6_echo_alpha::config::{Intercept, retry::RetryConfig, timeout::TimeoutConfig};
use i6_echo_alpha::error::{BoxError, BuildError, SdkError};
use i6_echo_alpha::operation::echo::{EchoError, EchoOutput};
use i6_echo_alpha::{Client as Alpha, types::EchoStyle};
use i6_echo_beta::Client as Beta;
use i6_echo_beta::operation::transform::{TransformError, TransformOutput};
use i6_echo_beta::types::{Case as CaseStep, CaseStyle, Replace, ReverseStruct};
use i6_echo_beta::types::{TransformUnion as Step, Truncate};

// ---- configuration (pure) ----
/// The base URL: the first argument, else a non-empty `I6_BASE_URL`, else the default.
fn parse_config(args: &[String], env: Option<String>) -> Result<String, String> {
    let url = match args {
        [] => env.filter(|url| !url.is_empty()),
        [url] => Some(url.clone()),
        _ => return Err("usage: functional [BASE_URL]".to_owned()),
    };
    let url = url.unwrap_or_else(|| "https://localhost:8443".to_owned());
    let valid = url.starts_with("https://") || url.starts_with("http://");
    let error = || format!("invalid base URL {url:?}: expected http(s)://host[:port]");
    let trimmed = url.trim_end_matches('/').to_owned();
    valid.then_some(trimmed).ok_or_else(error)
}

// ---- the cases (data) ----
/// One request as data: `Echo(message, repeat, style)` or `Transform(text, steps)`.
#[derive(Clone, Debug)]
enum Call {
    Echo(&'static str, Option<i32>, Option<EchoStyle>),
    Transform(&'static str, Vec<Step>),
}

/// What a call produced, reduced to the parts the example checks: `Echo(message, repeated,
/// style)`, `Transform(result, [(index, kind, output)], stats)`, `ValidationError(field, reason)`,
/// ..., and `Other` for any other outcome (another error, an undecodable response) as text.
#[derive(Clone, Debug, PartialEq, Eq)]
enum Seen {
    Echo(String, i64, String),
    Transform(String, Vec<(i64, String, String)>, BTreeMap<String, i64>),
    ForbiddenWord(String),
    QuotaExceeded(i64),
    ValidationError(String, String),
    TooManySteps(i64),
    EmptyPattern(i64),
    Other(String),
}

/// A named call, the reply it should get and how many HTTP attempts that should take.
#[derive(Clone, Debug)]
struct Case(&'static str, Call, Seen, usize);

fn invalid(field: &str, reason: &str) -> Seen {
    Seen::ValidationError(field.to_owned(), reason.to_owned())
}
fn transformed(result: &str, steps: [(i64, &str, &str); 4], stats: [(&str, i64); 3]) -> Seen {
    let steps = steps.map(|(i, kind, out)| (i, kind.to_owned(), out.to_owned()));
    let stats = stats.map(|(key, value)| (key.to_owned(), value));
    Seen::Transform(result.to_owned(), steps.to_vec(), BTreeMap::from(stats))
}

#[rustfmt::skip] // a table: one case per line
fn cases() -> Result<Vec<Case>, BuildError> {
    let reverse = Step::Reverse(ReverseStruct::builder().build());
    let upper = Step::Case(CaseStep::builder().style(CaseStyle::Upper).build()?);
    let o_to_0 = Step::Replace(Replace::builder().from("O").to("0").build()?);
    let empty = Step::Replace(Replace::builder().from("").to("x").build()?);
    let truncate = Step::Truncate(Truncate::builder().max_chars(8).build()?);
    let four_kinds = vec![reverse.clone(), upper, o_to_0, truncate];
    let applied = [(0, "reverse", "dlrow 6i ,olleH"), (1, "case", "DLROW 6I ,OLLEH"),
                   (2, "replace", "DLR0W 6I ,0LLEH"), (3, "truncate", "DLR0W 6I")];
    let stats = [("chars_in", 15), ("chars_out", 8), ("steps", 4)];
    let (echo, transform) = (Call::Echo, Call::Transform);
    let echoed = |text: &str, n, style: &str| Seen::Echo(text.to_owned(), n, style.to_owned());
    let shout = echo("hello i6 ", Some(2), Some(EchoStyle::Shout));
    Ok(vec![
        Case("echo (defaults)", echo("hello i6", None, None), echoed("hello i6", 1, "plain"), 1),
        Case("echo shout x2", shout, echoed("HELLO I6 HELLO I6 ", 2, "shout"), 1),
        Case("transform", transform("Hello, i6 world", four_kinds),
             transformed("DLR0W 6I", applied, stats), 1),
        Case("echo secret", echo("top Secret plan", None, None),
             Seen::ForbiddenWord("secret".to_owned()), 1),
        // @retryable: the standard retry strategy makes all 3 attempts, with its own backoff.
        Case("echo quota", echo("trigger:quota", None, None), Seen::QuotaExceeded(1000), 3),
        // smithy-rs doesn't check @range on the client; the server rejects repeat 0.
        Case("echo repeat=0", echo("hello i6", Some(0), None),
             invalid("repeat", "must be at least 1, got 0"), 1),
        Case("transform 17 steps", transform("abc", vec![reverse; 17]), Seen::TooManySteps(16), 1),
        Case("transform replace \"\"", transform("abc", vec![empty]), Seen::EmptyPattern(0), 1),
    ])
}

// ---- reading replies (pure) ----
fn chain(error: &dyn Error) -> String {
    let causes = successors(Some(error), |&cause| cause.source()).map(ToString::to_string);
    causes.collect::<Vec<_>>().join(": ")
}

/// `Err` (the platform is unreachable) when no HTTP response came back.
fn observe<T, E: Error + 'static>(
    sent: Result<T, SdkError<E>>,
    ok: impl Fn(T) -> Seen,
    err: impl Fn(&E) -> Seen,
) -> Result<Seen, String> {
    match sent {
        Ok(output) => Ok(ok(output)),
        Err(SdkError::ServiceError(context)) => Ok(err(context.err())),
        Err(e @ (SdkError::DispatchFailure(_) | SdkError::TimeoutError(_))) => Err(chain(&e)),
        Err(error) => Ok(Seen::Other(chain(&error))),
    }
}

fn echo_seen(output: EchoOutput) -> Seen {
    Seen::Echo(output.message, output.repeated, output.style.to_string())
}
fn transform_seen(output: TransformOutput) -> Seen {
    let steps = output.applied.into_iter();
    let steps = steps.map(|step| (step.step_index, step.kind.to_string(), step.output));
    let stats = output.stats.into_iter().collect(); // a HashMap; sorted for printing
    Seen::Transform(output.result, steps.collect(), stats)
}

/// Every modeled error of `Echo` (each displays as "Name: message"); the enum is
/// `#[non_exhaustive]`, so `_` covers errors added to the model later.
fn echo_error(error: &EchoError) -> Seen {
    match error {
        EchoError::ForbiddenWord(e) => Seen::ForbiddenWord(e.word().to_owned()),
        EchoError::QuotaExceeded(e) => Seen::QuotaExceeded(e.retry_after_ms()),
        EchoError::ValidationError(e) => invalid(e.field(), e.reason()),
        EchoError::OutputTooLarge(e) => Seen::Other(e.to_string()),
        EchoError::BadRequest(e) => Seen::Other(e.to_string()),
        EchoError::NotFound(e) => Seen::Other(e.to_string()),
        EchoError::PayloadTooLarge(e) => Seen::Other(e.to_string()),
        EchoError::UnsupportedMediaType(e) => Seen::Other(e.to_string()),
        EchoError::InternalError(e) => Seen::Other(e.to_string()),
        EchoError::BadGateway(e) => Seen::Other(e.to_string()),
        EchoError::ServiceUnavailable(e) => Seen::Other(e.to_string()),
        EchoError::GatewayTimeout(e) => Seen::Other(e.to_string()),
        unmodeled => Seen::Other(format!("unmodeled error: {}", chain(unmodeled))),
    }
}

/// Every modeled error of `Transform`, as for `echo_error`.
fn transform_error(error: &TransformError) -> Seen {
    match error {
        TransformError::TooManySteps(e) => Seen::TooManySteps(e.max()),
        TransformError::EmptyPattern(e) => Seen::EmptyPattern(e.step_index()),
        TransformError::ValidationError(e) => invalid(e.field(), e.reason()),
        TransformError::ResultTooLarge(e) => Seen::Other(e.to_string()),
        TransformError::BadRequest(e) => Seen::Other(e.to_string()),
        TransformError::NotFound(e) => Seen::Other(e.to_string()),
        TransformError::PayloadTooLarge(e) => Seen::Other(e.to_string()),
        TransformError::UnsupportedMediaType(e) => Seen::Other(e.to_string()),
        TransformError::InternalError(e) => Seen::Other(e.to_string()),
        TransformError::BadGateway(e) => Seen::Other(e.to_string()),
        TransformError::ServiceUnavailable(e) => Seen::Other(e.to_string()),
        TransformError::GatewayTimeout(e) => Seen::Other(e.to_string()),
        unmodeled => Seen::Other(format!("unmodeled error: {}", chain(unmodeled))),
    }
}

// ---- judging and rendering (pure) ----
fn describe(seen: &Seen) -> String {
    match seen {
        Seen::Echo(text, repeated, style) => format!("{text:?} repeated={repeated} style={style}"),
        Seen::Transform(result, steps, stats) => {
            let steps = steps.iter().map(|(i, k, o)| format!("\n  {i} {k} {o:?}"));
            format!("{result:?}{}\n  stats {stats:?}", steps.collect::<String>())
        }
        Seen::Other(text) => text.clone(),
        error => format!("{error:?}"),
    }
}

/// One report line (or block); `Err` if the check failed.
fn judge((Case(name, _, expect, attempts), (seen, at)): (&Case, &Reply)) -> Result<String, String> {
    let retried = (at.len() > 1).then(|| format!("\n  {} attempts, sent at {at:?} ms", at.len()));
    let line = format!("{name}: {}{}", describe(seen), retried.unwrap_or_default());
    match (seen == expect, at.len() == *attempts) {
        (true, true) => Ok(line),
        (false, _) => Err(format!("FAIL {line}\n  expected {}", describe(expect))),
        (true, false) => Err(format!("FAIL {line}\n  expected {attempts} attempt(s)")),
    }
}

/// The report for stdout and whether every check passed.
fn render(cases: &[Case], replies: &[Reply]) -> (String, bool) {
    let judged: Vec<_> = cases.iter().zip(replies).map(judge).collect();
    let (passed, total) = (
        judged.iter().filter(|line| line.is_ok()).count(),
        judged.len(),
    );
    let summary = format!("{passed} of {total} checks passed.");
    let lines = judged.into_iter().map(|(Ok(line) | Err(line))| line);
    let lines: Vec<_> = lines.chain(once(summary)).collect();
    (lines.join("\n"), passed == total)
}

// ---- imperative shell ----
/// What a call produced, and when each HTTP attempt went out (ms after the first).
type Reply = (Seen, Vec<u128>);

/// Notes when each HTTP attempt is sent, to watch the retry strategy at work.
#[derive(Clone, Debug, Default)]
struct Attempts(Arc<Mutex<Vec<Instant>>>);

impl Intercept for Attempts {
    fn name(&self) -> &'static str {
        "Attempts"
    }

    fn read_before_transmit(&self, _: &Ctx<'_>, _: &Parts, _: &mut Bag) -> Result<(), BoxError> {
        let push = |mut times: MutexGuard<'_, Vec<Instant>>| times.push(Instant::now());
        self.0.lock().map(push).map_err(|e| e.to_string().into())
    }
}

/// Takes the attempts noted since the last call, as ms after the first of them.
fn take_ms(Attempts(times): &Attempts) -> Vec<u128> {
    let times = times.lock().map_or_default(|mut t| take(&mut *t));
    let first = times.first().copied();
    let ms = |t: &Instant| first.map_or(0, |first| t.duration_since(first).as_millis());
    times.iter().map(ms).collect()
}

/// The default HTTPS client (ALPN h2/http/1.1; trusts `SSL_CERT_FILE`), standard retries
/// (generic Smithy clients don't retry by default) and a timeout covering all attempts.
fn clients(base: &str, attempts: &Attempts) -> (Alpha, Beta) {
    let timeouts = TimeoutConfig::builder().operation_timeout(Duration::from_secs(10));
    let timeouts = timeouts.build();
    let alpha = i6_echo_alpha::Config::builder()
        .behavior_version(BehaviorVersion::latest())
        .endpoint_url(base)
        .retry_config(RetryConfig::standard())
        .timeout_config(timeouts.clone())
        .interceptor(attempts.clone());
    let beta = i6_echo_beta::Config::builder()
        .behavior_version(BehaviorVersion::latest())
        .endpoint_url(base)
        .retry_config(RetryConfig::standard())
        .timeout_config(timeouts)
        .interceptor(attempts.clone());
    let alpha = Alpha::from_conf(alpha.build());
    (alpha, Beta::from_conf(beta.build()))
}

/// Sends one call; `Err` when the platform is unreachable.
async fn send((alpha, beta): &(Alpha, Beta), call: Call) -> Result<Seen, String> {
    match call {
        Call::Echo(message, repeat, style) => {
            let echo = alpha.echo().message(message).set_repeat(repeat);
            observe(echo.set_style(style).send().await, echo_seen, echo_error)
        }
        Call::Transform(text, steps) => {
            let transform = beta.transform().text(text).set_steps(Some(steps));
            observe(transform.send().await, transform_seen, transform_error)
        }
    }
}

fn fail(code: u8, message: &str) -> ExitCode {
    eprintln!("{message}");
    ExitCode::from(code)
}

#[tokio::main(flavor = "current_thread")]
async fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let config = parse_config(&args, std::env::var("I6_BASE_URL").ok());
    let (base, cases) = match (config, cases()) {
        (Ok(base), Ok(cases)) => (base, cases),
        (Err(usage), _) => return fail(2, &usage),
        (_, Err(error)) => return fail(1, &format!("cannot build the cases: {error}")),
    };
    println!("base URL {base}");
    let attempts = Attempts::default();
    let clients = clients(&base, &attempts);
    let mut replies = Vec::with_capacity(cases.len());
    for Case(_, call, _, _) in &cases {
        match send(&clients, call.clone()).await {
            Ok(seen) => replies.push((seen, take_ms(&attempts))),
            Err(why) => return fail(1, &format!("cannot reach the i6 platform at {base}: {why}")),
        }
    }
    let (report, passed) = render(&cases, &replies);
    println!("{report}");
    ExitCode::from(u8::from(!passed))
}
