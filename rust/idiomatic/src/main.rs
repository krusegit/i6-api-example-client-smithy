//! Calls the i6 echo APIs through the clients smithy-rs generated from the
//! platform's Smithy model. Usage: `idiomatic [--proxy URL]`
//! (default: `$I6_PROXY_URL`, else `http://127.0.0.1:8080`).

use std::error::Error;
use std::time::Duration;

use aws_smithy_runtime_api::client::behavior_version::BehaviorVersion;
use aws_smithy_runtime_api::client::http::{
    HttpClient, HttpConnector, HttpConnectorFuture, HttpConnectorSettings, SharedHttpConnector,
};
use aws_smithy_runtime_api::client::orchestrator::{HttpRequest, HttpResponse};
use aws_smithy_runtime_api::client::result::ConnectorError;
use aws_smithy_runtime_api::client::runtime_components::RuntimeComponents;
use aws_smithy_runtime_api::shared::IntoShared;
use aws_smithy_types::body::SdkBody;
use aws_smithy_types::timeout::TimeoutConfig;
use hyper_util::client::legacy::{Client, connect};
use hyper_util::rt::{TokioExecutor, TokioTimer};
use i6_echo_alpha::operation::echo::EchoError;

/// The proxy only speaks HTTP/2 with prior knowledge (h2c). The default
/// smithy-rs client sends HTTP/1.1 to `http://` URLs, so plug in hyper's
/// client with `http2_only(true)` through the generated `http_client` hook.
#[derive(Clone, Debug)]
struct H2c(Client<connect::HttpConnector, SdkBody>);

impl H2c {
    fn new() -> Self {
        let tcp = connect::HttpConnector::new();
        let client = Client::builder(TokioExecutor::new())
            .http2_only(true)
            .timer(TokioTimer::new())
            .build(tcp);
        H2c(client)
    }
}

impl HttpConnector for H2c {
    fn call(&self, request: HttpRequest) -> HttpConnectorFuture {
        let client = self.0.clone();
        HttpConnectorFuture::new(async move {
            let request = request
                .try_into_http1x()
                .map_err(|e| ConnectorError::user(e.into()))?;
            let response = client
                .request(request)
                .await
                .map_err(|e| ConnectorError::io(e.into()))?;
            HttpResponse::try_from(response.map(SdkBody::from_body_1_x))
                .map_err(|e| ConnectorError::other(e.into(), None))
        })
    }
}

impl HttpClient for H2c {
    fn http_connector(
        &self,
        _: &HttpConnectorSettings,
        _: &RuntimeComponents,
    ) -> SharedHttpConnector {
        self.clone().into_shared()
    }
}

#[tokio::main(flavor = "current_thread")]
async fn main() -> Result<(), Box<dyn Error>> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let proxy = match args.as_slice() {
        [flag, url] if flag == "--proxy" => url.clone(),
        [] => std::env::var("I6_PROXY_URL").unwrap_or_else(|_| "http://127.0.0.1:8080".to_string()),
        _ => {
            eprintln!("usage: idiomatic [--proxy URL]");
            std::process::exit(2);
        }
    };
    println!("proxy {proxy} (HTTP/2 cleartext, prior knowledge)");

    // One client per API, sharing the h2c connection pool. Generic Smithy
    // clients don't retry by default; the timeout keeps a hung proxy from blocking.
    let http = H2c::new();
    let timeouts = TimeoutConfig::builder()
        .operation_timeout(Duration::from_secs(8))
        .build();
    let echo_alpha = i6_echo_alpha::Client::from_conf(
        i6_echo_alpha::Config::builder()
            .behavior_version(BehaviorVersion::latest())
            .endpoint_url(&proxy)
            .http_client(http.clone())
            .timeout_config(timeouts.clone())
            .build(),
    );
    let echo_beta = i6_echo_beta::Client::from_conf(
        i6_echo_beta::Config::builder()
            .behavior_version(BehaviorVersion::latest())
            .endpoint_url(&proxy)
            .http_client(http)
            .timeout_config(timeouts)
            .build(),
    );

    let info = echo_alpha.info().send().await?;
    println!(
        "echo-alpha info: name={} version={} instance={}",
        info.name(),
        info.version(),
        info.instance()
    );
    assert_eq!(info.name(), "echo-alpha");

    let reply = echo_alpha
        .echo()
        .message("hello i6 ")
        .repeat(3)
        .send()
        .await?;
    println!(
        "echo-alpha echo: {:?} repeated={} served_by={}",
        reply.message(),
        reply.repeated(),
        reply.served_by()
    );
    assert_eq!(reply.message(), "hello i6 ".repeat(3));
    assert_eq!(reply.repeated(), 3);
    assert_eq!(reply.served_by(), "echo-alpha");

    let info = echo_beta.info().send().await?;
    println!(
        "echo-beta info: name={} version={} instance={}",
        info.name(),
        info.version(),
        info.instance()
    );
    assert_eq!(info.name(), "echo-beta");

    // Reversed by Unicode scalar values, then uppercased (ß becomes SS).
    let text = "Grüße, i6 ✓";
    let reply = echo_beta
        .reverse()
        .text(text)
        .tags("demo")
        .tags("ünïcode")
        .uppercase(true)
        .send()
        .await?;
    println!(
        "echo-beta reverse: {:?} tags={:?} char_count={}",
        reply.reversed(),
        reply.tags(),
        reply.char_count()
    );
    assert_eq!(
        reply.reversed(),
        text.chars().rev().collect::<String>().to_uppercase()
    );
    assert_eq!(reply.tags(), ["demo", "ünïcode"]);
    assert_eq!(reply.char_count(), text.chars().count() as i64);
    assert_eq!(reply.served_by(), "echo-beta");

    // `repeat: 0` breaks the model's @range(min: 1). smithy-rs doesn't validate
    // constraints, so the server answers 400 with `x-amzn-errortype: BadRequest`,
    // which the generated client turns into `EchoError::BadRequest`.
    let error = echo_alpha
        .echo()
        .message("hello i6 ")
        .repeat(0)
        .send()
        .await
        .expect_err("repeat: 0 was accepted");
    let status = error
        .raw_response()
        .expect("an HTTP response")
        .status()
        .as_u16();
    match error.into_service_error() {
        EchoError::BadRequest(e) => {
            println!(
                "echo-alpha echo repeat=0: HTTP {status} BadRequest code={} message={:?}",
                e.code(),
                e.message()
            )
        }
        other => panic!("expected EchoError::BadRequest, got {other:?}"),
    }
    assert_eq!(status, 400);

    println!("All checks passed.");
    Ok(())
}
