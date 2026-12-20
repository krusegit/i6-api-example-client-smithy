//! Calls the i6 echo APIs through the clients smithy-rs generated from the
//! platform's Smithy model. Usage: `idiomatic [BASE_URL]`
//! (default: `$I6_BASE_URL`, else `https://localhost:8443`).
//! Trust a private CA with `SSL_CERT_FILE=/path/to/ca.pem`.

use std::collections::BTreeMap;
use std::error::Error;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use i6_echo_alpha::config::interceptors::BeforeTransmitInterceptorContextRef;
use i6_echo_alpha::config::retry::RetryConfig;
use i6_echo_alpha::config::timeout::TimeoutConfig;
use i6_echo_alpha::config::{BehaviorVersion, ConfigBag, Intercept, RuntimeComponents};
use i6_echo_alpha::error::{BoxError, ProvideErrorMetadata};
use i6_echo_alpha::operation::echo::EchoError;
use i6_echo_alpha::operation::info::InfoError;
use i6_echo_alpha::types::EchoStyle;
use i6_echo_alpha::types::error::ValidationError;
use i6_echo_beta::operation::transform::TransformError;
use i6_echo_beta::types::{Case, CaseStyle, Replace, ReverseStruct, TransformUnion, Truncate};

/// Notes when each HTTP attempt is sent, to watch the retry strategy at work.
#[derive(Clone, Debug, Default)]
struct Attempts(Arc<Mutex<Vec<Instant>>>);

impl Intercept for Attempts {
    fn name(&self) -> &'static str {
        "Attempts"
    }

    fn read_before_transmit(
        &self,
        _: &BeforeTransmitInterceptorContextRef<'_>,
        _: &RuntimeComponents,
        _: &mut ConfigBag,
    ) -> Result<(), BoxError> {
        self.0.lock().unwrap().push(Instant::now());
        Ok(())
    }
}

#[tokio::main(flavor = "current_thread")]
async fn main() -> Result<(), Box<dyn Error>> {
    let base_url = std::env::args()
        .nth(1)
        .or_else(|| std::env::var("I6_BASE_URL").ok())
        .unwrap_or_else(|| "https://localhost:8443".to_string());
    println!("base URL {base_url}");

    // The default HTTPS client (hyper + rustls) negotiates h2 or http/1.1 via ALPN.
    // Generic Smithy clients don't retry unless told to; standard mode makes up
    // to 3 attempts for errors the model marks @retryable. The timeout covers them all.
    let timeouts = TimeoutConfig::builder()
        .operation_timeout(Duration::from_secs(10))
        .build();
    let alpha = i6_echo_alpha::Client::from_conf(
        i6_echo_alpha::Config::builder()
            .behavior_version(BehaviorVersion::latest())
            .endpoint_url(&base_url)
            .retry_config(RetryConfig::standard())
            .timeout_config(timeouts.clone())
            .build(),
    );
    let beta = i6_echo_beta::Client::from_conf(
        i6_echo_beta::Config::builder()
            .behavior_version(BehaviorVersion::latest())
            .endpoint_url(&base_url)
            .retry_config(RetryConfig::standard())
            .timeout_config(timeouts)
            .build(),
    );

    // 1. Echo with only the required member: `repeat` and `style` are left to the server's defaults.
    let reply = match alpha.echo().message("hello i6").send().await {
        Ok(reply) => reply,
        Err(err) => {
            // One line: the error and its causes ("dispatch failure: io error: ...: Connection refused").
            let causes: Vec<String> =
                std::iter::successors(Some(&err as &dyn Error), |&e| e.source())
                    .map(|e| e.to_string())
                    .collect();
            eprintln!(
                "cannot reach the i6 platform at {base_url}: {}",
                causes.join(": ")
            );
            std::process::exit(1);
        }
    };
    println!(
        "echo: {:?} repeated={} style={} served_by={}",
        reply.message(),
        reply.repeated(),
        reply.style(),
        reply.served_by()
    );
    assert_eq!(reply.message(), "hello i6");
    assert_eq!(reply.repeated(), 1);
    assert_eq!(reply.style(), &EchoStyle::Plain);

    let reply = alpha
        .echo()
        .message("hello i6 ")
        .repeat(2)
        .style(EchoStyle::Shout)
        .send()
        .await?;
    println!(
        "echo shout x2: {:?} style={}",
        reply.message(),
        reply.style()
    );
    assert_eq!(reply.message(), "HELLO I6 HELLO I6 ");
    assert_eq!(reply.style(), &EchoStyle::Shout);

    // 2. Transform with one step of each union variant.
    let reply = beta
        .transform()
        .text("Hello, i6 world")
        .steps(TransformUnion::Reverse(ReverseStruct::builder().build()))
        .steps(TransformUnion::Case(
            Case::builder().style(CaseStyle::Upper).build()?,
        ))
        .steps(TransformUnion::Replace(
            Replace::builder().from("O").to("0").build()?,
        ))
        .steps(TransformUnion::Truncate(
            Truncate::builder().max_chars(8).build()?,
        ))
        .send()
        .await?;
    println!("transform: {:?}", reply.result());
    for step in reply.applied() {
        println!(
            "  step {} {}: {:?}",
            step.step_index(),
            step.kind(),
            step.output()
        );
    }
    let stats: BTreeMap<_, _> = reply.stats().iter().collect(); // a HashMap; sorted for printing
    println!("  stats {stats:?}");
    assert_eq!(reply.result(), "DLR0W 6I");
    let outputs: Vec<&str> = reply.applied().iter().map(|step| step.output()).collect();
    assert_eq!(
        outputs,
        [
            "dlrow 6i ,olleH",
            "DLROW 6I ,OLLEH",
            "DLR0W 6I ,0LLEH",
            "DLR0W 6I"
        ]
    );
    assert_eq!(reply.stats()["chars_in"], 15);
    assert_eq!(reply.stats()["chars_out"], 8);
    assert_eq!(reply.stats()["steps"], 4);

    // 3. Typed errors: each one arrives as a variant of the operation's generated error enum,
    // picked by the error code on the wire (one error type per status per operation).
    let err = alpha
        .echo()
        .message("top Secret plan")
        .send()
        .await
        .expect_err("accepted");
    match err.into_service_error() {
        EchoError::ForbiddenWord(e) => {
            println!("ForbiddenWord: word={:?} ({})", e.word(), e.message());
            assert_eq!(e.word(), "secret");
        }
        other => panic!("expected ForbiddenWord, got {other:?}"),
    }

    // QuotaExceeded is @retryable, so the standard retry strategy tries again until it runs
    // out of attempts, with its own short jittered backoff: it reads neither `retry_after_ms`
    // nor the `Retry-After` header.
    let attempts = Attempts::default();
    let started = Instant::now();
    let err = alpha
        .echo()
        .message("trigger:quota")
        .customize()
        .interceptor(attempts.clone())
        .send()
        .await
        .expect_err("accepted");
    let total = started.elapsed().as_millis();
    let sent: Vec<u128> = attempts
        .0
        .lock()
        .unwrap()
        .iter()
        .map(|t| (*t - started).as_millis())
        .collect();
    match err.into_service_error() {
        EchoError::QuotaExceeded(e) => {
            let (wait, n) = (e.retry_after_ms(), sent.len());
            println!("QuotaExceeded: retry_after_ms={wait}");
            println!("  {n} attempts, sent at {sent:?} ms, gave up after {total} ms");
            assert_eq!(wait, 1000);
            assert_eq!(n, 3);
        }
        other => panic!("expected QuotaExceeded, got {other:?}"),
    }

    // The client checks no constraints; the server does, and answers ValidationError
    // with the offending `field` and the `reason`.
    let err = alpha
        .echo()
        .message("hello i6")
        .repeat(0) // @range(min: 1)
        .send()
        .await
        .expect_err("accepted");
    match err.into_service_error() {
        EchoError::ValidationError(e) => {
            let (field, reason) = (e.field(), e.reason());
            println!("ValidationError: field={field:?} reason={reason:?}");
            assert_eq!((field, reason), ("repeat", "must be at least 1, got 0"));
        }
        other => panic!("expected ValidationError, got {other:?}"),
    }

    // More than 16 steps (@length), and an empty `from` (@length(min: 1)) in step 1.
    let reverse = TransformUnion::Reverse(ReverseStruct::builder().build());
    let empty = TransformUnion::Replace(Replace::builder().from("").to("x").build()?);
    let invalid_steps = [
        (
            vec![reverse.clone(); 17],
            "steps",
            "must have at most 16 items",
        ),
        (
            vec![reverse, empty],
            "steps[1].replace.from",
            "must be at least 1 characters long",
        ),
    ];
    for (steps, expected_field, expected_reason) in invalid_steps {
        let call = beta.transform().text("abc").set_steps(Some(steps));
        let err = call.send().await.expect_err("accepted");
        match err.into_service_error() {
            TransformError::ValidationError(e) => {
                let (field, reason) = (e.field(), e.reason());
                println!("ValidationError: field={field:?} reason={reason:?}");
                assert_eq!((field, reason), (expected_field, expected_reason));
            }
            other => panic!("expected ValidationError, got {other:?}"),
        }
    }

    // Each step multiplies the text by 64; the second one would pass the 10000-character limit.
    let x_to_y = Replace::builder().from("x").to("y".repeat(64)).build()?;
    let y_to_z = Replace::builder().from("y").to("z".repeat(64)).build()?;
    let err = beta
        .transform()
        .text("xxxxxxxxxx")
        .steps(TransformUnion::Replace(x_to_y))
        .steps(TransformUnion::Replace(y_to_z))
        .send()
        .await
        .expect_err("accepted");
    match err.into_service_error() {
        TransformError::ResultTooLarge(e) => {
            let (step, max) = (e.step_index(), e.max_chars());
            println!("ResultTooLarge: step_index={step} max_chars={max}");
            assert_eq!((step, max), (1, 10000));
        }
        other => panic!("expected ResultTooLarge, got {other:?}"),
    }

    // 4. An error the operation doesn't model. smithy-rs drops one trailing `/` from the
    // endpoint, but not two: with `<base>//` the client sends `GET //echo-alpha/info`, and the
    // platform rejects the empty path segment with a 400 ValidationError. `Info` declares no 400,
    // so it arrives as the enum's catch-all (`Unhandled`, deprecated to match on by name). The
    // wire code and message stay in its metadata, and its source is the decoded ValidationError.
    let url = format!("{base_url}//");
    let config = alpha.config().to_builder().endpoint_url(url);
    let typo = i6_echo_alpha::Client::from_conf(config.build());
    let err = typo.info().send().await.expect_err("accepted");
    match err.into_service_error() {
        modeled @ (InfoError::NotFound(_) | InfoError::InternalError(_)) => {
            panic!("expected an unmodeled error, got {modeled:?}")
        }
        unmodeled => {
            let (code, message) = (unmodeled.code(), unmodeled.message());
            let source = unmodeled.source().expect("the decoded error");
            let typed: &ValidationError = source.downcast_ref().expect("a ValidationError");
            let field = typed.field();
            println!("{unmodeled}: code={code:?} message={message:?} field={field:?}");
            assert_eq!(code, Some("ValidationError"));
            assert_eq!(typed.reason(), "empty path segment");
        }
    }

    println!("All checks passed.");
    Ok(())
}
