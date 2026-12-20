//! i6 echo APIs via smithy-rs clients: pure functional core, imperative shell (`main`).

#![forbid(unsafe_code)]

use std::error::Error;
use std::fmt::Display;
use std::iter::{once, successors};
use std::process::ExitCode;
use std::time::Duration;

use aws_smithy_runtime_api::client::behavior_version::BehaviorVersion;
use aws_smithy_runtime_api::client::http::{
    HttpClient, HttpConnector, HttpConnectorFuture, HttpConnectorSettings as Settings,
    SharedHttpConnector,
};
use aws_smithy_runtime_api::client::orchestrator::{HttpRequest, HttpResponse};
use aws_smithy_runtime_api::client::result::{ConnectorError, SdkError};
use aws_smithy_runtime_api::client::runtime_components::RuntimeComponents as Components;
use aws_smithy_runtime_api::shared::IntoShared;
use aws_smithy_types::body::SdkBody;
use aws_smithy_types::timeout::TimeoutConfig;
use hyper_util::client::legacy::{Client, connect};
use hyper_util::rt::{TokioExecutor, TokioTimer};
use i6_echo_alpha::operation::echo::{EchoError, EchoOutput, builders::EchoFluentBuilder};
use i6_echo_beta::operation::reverse::{ReverseOutput, builders::ReverseFluentBuilder};

type Failed<E> = SdkError<E, HttpResponse>;
type Sent<T, E> = Result<T, Failed<E>>;
/// `Err`: the proxy was unreachable (no HTTP response), with the reason.
type Judged = Result<Outcome, String>;
type Run = Result<Vec<Outcome>, String>;

// ---- h2c transport: the proxy only speaks HTTP/2 with prior knowledge ----
/// hyper's client with `http2_only(true)`, plugged into the generated `http_client` hook
/// (the default smithy-rs client sends HTTP/1.1 to `http://` URLs).
#[derive(Clone, Debug)]
struct H2c(Client<connect::HttpConnector, SdkBody>);

impl HttpConnector for H2c {
    fn call(&self, request: HttpRequest) -> HttpConnectorFuture {
        let client = self.0.clone();
        HttpConnectorFuture::new(async move {
            let send = async {
                let response = client.request(request.try_into_http1x()?).await?;
                let response = HttpResponse::try_from(response.map(SdkBody::from_body_1_x))?;
                Ok::<_, Box<dyn Error + Send + Sync>>(response)
            };
            send.await.map_err(ConnectorError::io)
        })
    }
}

impl HttpClient for H2c {
    fn http_connector(&self, _: &Settings, _: &Components) -> SharedHttpConnector {
        self.clone().into_shared()
    }
}

// ---- configuration (pure) ----
/// An `http://host[:port]` base URL without a trailing slash.
#[derive(Clone, Debug, PartialEq, Eq)]
struct ProxyUrl(String);

impl ProxyUrl {
    fn parse(raw: &str) -> Result<Self, String> {
        let url = raw.trim_end_matches('/');
        url.strip_prefix("http://")
            .filter(|host| !host.is_empty() && !host.contains(['/', '?', '#', ' ']))
            .map(|_| Self(url.to_owned()))
            .ok_or_else(|| format!("invalid proxy URL {raw:?}: expected http://host[:port]"))
    }
}

/// `--proxy URL`, else a non-empty `I6_PROXY_URL`, else the default.
fn parse_config(args: &[String], env: Option<&str>) -> Result<ProxyUrl, String> {
    let env = env.filter(|url| !url.is_empty());
    match args {
        [flag, url] if flag == "--proxy" => ProxyUrl::parse(url),
        [] => ProxyUrl::parse(env.unwrap_or("http://127.0.0.1:8080")),
        _ => Err("usage: functional [--proxy URL]".to_owned()),
    }
}

// ---- requests and the reference model (pure) ----
/// Generic Smithy clients don't retry by default; this bounds a dead or hung proxy.
const TIMEOUT: Duration = Duration::from_secs(8);
const MESSAGE: &str = "hello i6 ";
const TEXT: &str = "Grüße, i6 ✓";
const TAGS: [&str; 2] = ["demo", "ünïcode"];

fn echo_request(client: &i6_echo_alpha::Client, repeat: i32) -> EchoFluentBuilder {
    client.echo().message(MESSAGE).repeat(repeat)
}

fn reverse_request(client: &i6_echo_beta::Client) -> ReverseFluentBuilder {
    let request = client.reverse().text(TEXT).uppercase(true);
    request.set_tags(Some(TAGS.map(str::to_owned).to_vec()))
}

fn expected_echo(message: &str, repeat: i32) -> String {
    message.repeat(usize::try_from(repeat).unwrap_or_default())
}

/// Reversed by Unicode scalar values, then uppercased (`ß` becomes `SS`).
fn expected_reversed(text: &str) -> String {
    text.chars().rev().collect::<String>().to_uppercase()
}

// ---- outcomes (pure) ----
/// What one call amounted to: its report line, passed or failed.
#[derive(Clone, Debug, PartialEq, Eq)]
enum Outcome {
    Pass(String),
    Fail(String),
}

fn diff(field: &str, expected: impl Display, actual: impl Display) -> Option<String> {
    let (expected, actual) = (expected.to_string(), actual.to_string());
    (expected != actual).then(|| format!("\n  {field}: expected {expected}, got {actual}"))
}

fn verdict(line: String, problems: impl IntoIterator<Item = Option<String>>) -> Outcome {
    let problems: String = problems.into_iter().flatten().collect();
    match problems.as_str() {
        "" => Outcome::Pass(line),
        _ => Outcome::Fail(format!("{line}{problems}")),
    }
}

/// `Err` (unreachable) when there was no HTTP response, else a failed check.
fn failure<E: Error + 'static>(step: &str, error: &Failed<E>) -> Judged {
    let causes: Vec<String> = successors(Some::<&dyn Error>(error), |&cause| cause.source())
        .map(ToString::to_string)
        .collect();
    match error {
        SdkError::DispatchFailure(_) | SdkError::TimeoutError(_) => Err(causes.join(": ")),
        _ => Ok(Outcome::Fail(format!("{step}: {}", causes.join(": ")))),
    }
}

fn judge<T, E: Error + 'static>(
    step: &str,
    sent: &Sent<T, E>,
    check: impl FnOnce(&T) -> Outcome,
) -> Judged {
    sent.as_ref()
        .map_or_else(|error| failure(step, error), |output| Ok(check(output)))
}

fn info_outcome(api: &str, name: &str, version: &str, instance: &str) -> Outcome {
    let line = format!("{api} info: name={name} version={version} instance={instance}");
    verdict(line, [diff("name", api, name)])
}

fn echo_outcome(reply: &EchoOutput) -> Outcome {
    let (message, repeated, served_by) = (reply.message(), reply.repeated(), reply.served_by());
    let line = format!("echo-alpha echo: {message:?} repeated={repeated} served_by={served_by}");
    let problems = [
        diff("message", expected_echo(MESSAGE, 3), message),
        diff("repeated", 3, repeated),
        diff("served_by", "echo-alpha", served_by),
    ];
    verdict(line, problems)
}

fn reverse_outcome(reply: &ReverseOutput) -> Outcome {
    let (reversed, tags, char_count) = (reply.reversed(), reply.tags(), reply.char_count());
    let line = format!("echo-beta reverse: {reversed:?} tags={tags:?} char_count={char_count}");
    let problems = [
        diff("reversed", expected_reversed(TEXT), reversed),
        diff("tags", format!("{TAGS:?}"), format!("{tags:?}")),
        diff("char_count", TEXT.chars().count(), char_count),
        diff("served_by", "echo-beta", reply.served_by()),
    ];
    verdict(line, problems)
}

const fn error_name(error: &EchoError) -> &'static str {
    match error {
        EchoError::BadRequest(_) => "BadRequest",
        EchoError::NotFound(_) => "NotFound",
        EchoError::UnsupportedMediaType(_) => "UnsupportedMediaType",
        EchoError::ClientError(_) => "ClientError",
        EchoError::InternalError(_) => "InternalError",
        EchoError::BadGateway(_) => "BadGateway",
        EchoError::ServiceUnavailable(_) => "ServiceUnavailable",
        EchoError::GatewayTimeout(_) => "GatewayTimeout",
        EchoError::ServerError(_) => "ServerError",
        // Exhaustive over the modeled errors; `Unhandled` is deprecated to name.
        _ => "unmodeled error",
    }
}

/// `repeat: 0` breaks `@range(min: 1)`; smithy-rs doesn't check constraints, so the
/// server answers 400 and the client must surface the generated `EchoError::BadRequest`.
fn rejection_outcome(sent: &Sent<EchoOutput, EchoError>) -> Judged {
    let step = "echo-alpha echo repeat=0";
    let context = match sent {
        Err(SdkError::ServiceError(context)) => context,
        Err(error) => return failure(step, error),
        Ok(_) => return Ok(Outcome::Fail(format!("{step}: accepted"))),
    };
    let status = context.raw().status().as_u16();
    Ok(match context.err() {
        EchoError::BadRequest(e) => {
            let (code, message) = (e.code(), e.message());
            let line = format!("{step}: HTTP {status} BadRequest code={code} message={message:?}");
            verdict(line, [diff("HTTP status", 400, status)])
        }
        other => Outcome::Fail(format!("{step}: HTTP {status} {}", error_name(other))),
    })
}

// ---- report and exit code (pure) ----
/// The report for stdout, or (`Err`) the message for stderr when the proxy was unreachable.
fn render(proxy: &ProxyUrl, run: &Run) -> Result<String, String> {
    let hint = "Is the platform running? Pass --proxy URL or set I6_PROXY_URL.";
    let outcomes = run
        .as_ref()
        .map_err(|reason| format!("cannot reach the i6 proxy at {}: {reason}\n{hint}", proxy.0))?;
    let lines = outcomes.iter().map(|outcome| match outcome {
        Outcome::Pass(line) => line.clone(),
        Outcome::Fail(line) => format!("FAIL {line}"),
    });
    let summary = match lines.clone().filter(|l| l.starts_with("FAIL ")).count() {
        0 => "All checks passed.".to_owned(),
        n => format!("{n} checks FAILED"),
    };
    Ok(lines.chain(once(summary)).collect::<Vec<_>>().join("\n"))
}

fn exit_code(run: &Run) -> ExitCode {
    let passed = |outcomes: &Vec<Outcome>| outcomes.iter().all(|o| matches!(o, Outcome::Pass(_)));
    ExitCode::from(u8::from(!run.as_ref().is_ok_and(passed)))
}

// ---- imperative shell ----
fn clients(proxy: &ProxyUrl) -> (i6_echo_alpha::Client, i6_echo_beta::Client) {
    let http = H2c(Client::builder(TokioExecutor::new())
        .http2_only(true)
        .timer(TokioTimer::new())
        .build_http());
    let timeouts = TimeoutConfig::builder().operation_timeout(TIMEOUT).build();
    let alpha = i6_echo_alpha::Config::builder()
        .behavior_version(BehaviorVersion::latest())
        .endpoint_url(&proxy.0)
        .http_client(http.clone())
        .timeout_config(timeouts.clone())
        .build();
    let beta = i6_echo_beta::Config::builder()
        .behavior_version(BehaviorVersion::latest())
        .endpoint_url(&proxy.0)
        .http_client(http)
        .timeout_config(timeouts)
        .build();
    let alpha = i6_echo_alpha::Client::from_conf(alpha);
    (alpha, i6_echo_beta::Client::from_conf(beta))
}

async fn run(proxy: &ProxyUrl) -> Run {
    let (alpha, beta) = clients(proxy);
    // Stop after the first call if the proxy is unreachable.
    let alpha_info = alpha.info().send().await;
    let first = judge("echo-alpha info", &alpha_info, |i| {
        info_outcome("echo-alpha", i.name(), i.version(), i.instance())
    })?;
    let echo = echo_request(&alpha, 3).send().await;
    let info = beta.info().send().await;
    let reverse = reverse_request(&beta).send().await;
    let rejected = echo_request(&alpha, 0).send().await;
    let rest = [
        judge("echo-alpha echo", &echo, echo_outcome),
        judge("echo-beta info", &info, |i| {
            info_outcome("echo-beta", i.name(), i.version(), i.instance())
        }),
        judge("echo-beta reverse", &reverse, reverse_outcome),
        rejection_outcome(&rejected),
    ];
    once(Ok(first)).chain(rest).collect()
}

#[tokio::main(flavor = "current_thread")]
async fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    match parse_config(&args, std::env::var("I6_PROXY_URL").ok().as_deref()) {
        Err(usage) => {
            eprintln!("{usage}");
            ExitCode::from(2)
        }
        Ok(proxy) => {
            println!("proxy {} (HTTP/2 cleartext, prior knowledge)", proxy.0);
            let run = run(&proxy).await;
            match render(&proxy, &run) {
                Ok(report) => println!("{report}"),
                Err(message) => eprintln!("{message}"),
            }
            exit_code(&run)
        }
    }
}
