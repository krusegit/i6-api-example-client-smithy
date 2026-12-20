//! Call the i6 echo APIs with the clients smithy-rs generated from the
//! platform's Smithy model (`generated/i6-echo-alpha`, `generated/i6-echo-beta`).
//!
//! Usage: `i6-example [--proxy URL]` (default `$I6_PROXY_URL`, else
//! `http://127.0.0.1:8080`). Exit status 0 when every check passed, 1 when a
//! check failed or the proxy could not be reached, 2 for usage errors.

#![forbid(unsafe_code)]

mod checks;
mod cli;
mod h2c;

use std::error::Error;
use std::process::ExitCode;
use std::time::Duration;

use aws_smithy_runtime_api::client::behavior_version::BehaviorVersion;
use aws_smithy_types::retry::RetryConfig;
use aws_smithy_types::timeout::TimeoutConfig;
use i6_echo_alpha::operation::echo::EchoError;

use checks::Checks;
use h2c::H2cHttpClient;

#[tokio::main(flavor = "current_thread")]
async fn main() -> ExitCode {
    let proxy = match cli::proxy_from_args() {
        Ok(proxy) => proxy,
        Err(exit_code) => return exit_code,
    };
    println!("i6-example: proxy {proxy} (HTTP/2 cleartext, prior knowledge)");
    let mut checks = Checks::default();
    if let Err(error) = run(&proxy, &mut checks).await {
        eprintln!("i6-example: request to {proxy} failed: {}", h2c::error_chain(&*error));
        if h2c::is_unreachable(&*error) {
            eprintln!("Is the i6 platform running? Pass --proxy URL or set {}.", cli::PROXY_ENV_VAR);
        }
        return ExitCode::FAILURE;
    }
    println!("{}", checks.summary());
    checks.exit_code()
}

async fn run(proxy: &str, checks: &mut Checks) -> Result<(), Box<dyn Error>> {
    // The proxy only speaks HTTP/2 with prior knowledge (h2c); the stock
    // smithy-rs HTTP client would send HTTP/1.1, so plug in our own (h2c.rs).
    // Generic Smithy clients do not retry by default: retry transient
    // failures twice and keep a dead proxy from hanging the run.
    let http = H2cHttpClient::default();
    let retry = RetryConfig::standard().with_max_attempts(3);
    let timeouts = TimeoutConfig::builder()
        .connect_timeout(Duration::from_secs(2))
        .operation_attempt_timeout(Duration::from_secs(4))
        .operation_timeout(Duration::from_secs(8))
        .build();

    let echo_alpha = i6_echo_alpha::Client::from_conf(
        i6_echo_alpha::Config::builder()
            .behavior_version(BehaviorVersion::latest())
            .endpoint_url(proxy)
            .http_client(http.clone())
            .retry_config(retry.clone())
            .timeout_config(timeouts.clone())
            .build(),
    );
    let echo_beta = i6_echo_beta::Client::from_conf(
        i6_echo_beta::Config::builder()
            .behavior_version(BehaviorVersion::latest())
            .endpoint_url(proxy)
            .http_client(http)
            .retry_config(retry)
            .timeout_config(timeouts)
            .build(),
    );

    // echo-alpha: info, then echo "hello i6 " three times.
    let info = echo_alpha.info().send().await?;
    println!("echo-alpha info: name={} version={} instance={}", info.name(), info.version(), info.instance());
    checks.check("echo-alpha info", &checks::info("echo-alpha", info.name()));

    let reply = echo_alpha.echo().message("hello i6 ").repeat(3).send().await?;
    println!("echo-alpha echo: {:?} repeated={} served_by={}", reply.message(), reply.repeated(), reply.served_by());
    checks.check("echo-alpha echo", &checks::echo("hello i6 ", 3, &reply));

    // echo-beta: info, then reverse and uppercase a non-ASCII text.
    let info = echo_beta.info().send().await?;
    println!("echo-beta info: name={} version={} instance={}", info.name(), info.version(), info.instance());
    checks.check("echo-beta info", &checks::info("echo-beta", info.name()));

    let text = "Grüße, i6 ✓";
    let reply = echo_beta.reverse().text(text).tags("demo").tags("ünïcode").uppercase(true).send().await?;
    println!("echo-beta reverse: {:?} tags={:?} char_count={}", reply.reversed(), reply.tags(), reply.char_count());
    checks.check("echo-beta reverse", &checks::reverse(text, &["demo", "ünïcode"], true, &reply));

    // Typed error: `repeat: 0` breaks the model's @range(min: 1). smithy-rs
    // does not validate constraints client-side, so the proxy answers 400
    // with `x-amzn-errortype: BadRequest` and the client maps it to
    // `EchoError::BadRequest`.
    let error = match echo_alpha.echo().message("hello i6 ").repeat(0).send().await {
        Ok(reply) => return Err(format!("repeat: 0 was accepted: {reply:?}").into()),
        Err(error) => error,
    };
    let status = error.raw_response().map(|response| response.status().as_u16());
    match error.into_service_error() {
        EchoError::BadRequest(bad_request) => {
            println!(
                "echo-alpha echo repeat=0: BadRequest code={} message={:?}",
                bad_request.code(),
                bad_request.message()
            );
            checks.check("echo-alpha echo repeat=0 -> BadRequest", &checks::status(400, status));
        }
        other => {
            let problem = format!("expected EchoError::BadRequest, got {other:?}");
            checks.check("echo-alpha echo repeat=0 -> BadRequest", &[problem]);
        }
    }
    Ok(())
}
