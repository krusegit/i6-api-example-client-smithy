//! The h2c transport against an in-process server that only speaks HTTP/2
//! with prior knowledge, driven through the generated clients.

use std::convert::Infallible;
use std::error::Error;
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::{Duration, Instant};

use aws_smithy_runtime_api::client::behavior_version::BehaviorVersion;
use http::{Method, Request, Response, StatusCode, Version};
use http_body_util::{BodyExt, Full};
use hyper::body::{Bytes, Incoming};
use hyper::service::service_fn;
use hyper_util::rt::{TokioExecutor, TokioIo};
use i6_echo_alpha::operation::echo::EchoError;
use serde_json::{Value, json};
use tokio::net::TcpListener;

use super::{H2cHttpClient, error_chain, is_unreachable};
use crate::checks::Checks;

type TestResult = Result<(), Box<dyn Error>>;

/// An HTTP/2-only server with just enough of the echo APIs for `run`.
struct TestServer {
    endpoint: String,
    connections: Arc<AtomicUsize>,
}

impl TestServer {
    async fn start() -> Result<Self, Box<dyn Error>> {
        let listener = TcpListener::bind("127.0.0.1:0").await?;
        let endpoint = format!("http://{}", listener.local_addr()?);
        let connections = Arc::new(AtomicUsize::new(0));
        let counter = Arc::clone(&connections);
        tokio::spawn(async move {
            while let Ok((stream, _)) = listener.accept().await {
                counter.fetch_add(1, Ordering::SeqCst);
                tokio::spawn(
                    hyper::server::conn::http2::Builder::new(TokioExecutor::new())
                        .serve_connection(TokioIo::new(stream), service_fn(handle)),
                );
            }
        });
        Ok(Self { endpoint, connections })
    }
}

fn respond(status: StatusCode, error_type: Option<&str>, body: &Value) -> Response<Full<Bytes>> {
    let mut response = Response::new(Full::new(Bytes::from(body.to_string())));
    *response.status_mut() = status;
    let headers = response.headers_mut();
    headers.insert(http::header::CONTENT_TYPE, http::HeaderValue::from_static("application/json"));
    if let Some(error_type) = error_type.and_then(|name| http::HeaderValue::from_str(name).ok()) {
        headers.insert("x-amzn-errortype", error_type);
    }
    response
}

fn bad_request(message: &str) -> Response<Full<Bytes>> {
    let body = json!({"code": "bad_request", "message": message});
    respond(StatusCode::BAD_REQUEST, Some("BadRequest"), &body)
}

async fn handle(request: Request<Incoming>) -> Result<Response<Full<Bytes>>, Infallible> {
    if request.version() != Version::HTTP_2 {
        return Ok(respond(StatusCode::HTTP_VERSION_NOT_SUPPORTED, None, &json!({})));
    }
    let (parts, body) = request.into_parts();
    let input: Value = match body.collect().await {
        Ok(bytes) => serde_json::from_slice(&bytes.to_bytes()).unwrap_or(Value::Null),
        Err(_) => Value::Null,
    };
    let text = |key: &str| input[key].as_str().unwrap_or_default().to_owned();
    let response = match (parts.method, parts.uri.path()) {
        (Method::GET, "/echo-alpha/info") => respond(
            StatusCode::OK,
            None,
            &json!({"name": "echo-alpha", "version": "0.1.0", "instance": "t-1", "uptime_ms": 7}),
        ),
        (Method::GET, "/echo-beta/info") => respond(
            StatusCode::OK,
            None,
            &json!({"name": "echo-beta", "version": "0.1.0", "instance": "t-2", "uptime_ms": 9}),
        ),
        (Method::POST, "/echo-alpha/echo") => match input["repeat"].as_i64().unwrap_or(1) {
            repeat @ 1..=100 => respond(
                StatusCode::OK,
                None,
                &json!({
                    "message": text("message").repeat(usize::try_from(repeat).unwrap_or(0)),
                    "repeated": repeat,
                    "served_by": "echo-alpha",
                    "instance": "t-1",
                }),
            ),
            repeat => bad_request(&format!("repeat must be between 1 and 100, got {repeat}")),
        },
        (Method::POST, "/echo-beta/reverse") => {
            let mut reversed: String = text("text").chars().rev().collect();
            if input["uppercase"].as_bool().unwrap_or(false) {
                reversed = reversed.to_uppercase();
            }
            respond(
                StatusCode::OK,
                None,
                &json!({
                    "reversed": reversed,
                    "tags": input["tags"],
                    "char_count": text("text").chars().count(),
                    "served_by": "echo-beta",
                    "instance": "t-2",
                }),
            )
        }
        _ => {
            let body = json!({"code": "not_found", "message": "no such route"});
            respond(StatusCode::NOT_FOUND, Some("NotFound"), &body)
        }
    };
    Ok(response)
}

#[tokio::test]
async fn example_passes_over_one_h2c_connection() -> TestResult {
    let server = TestServer::start().await?;
    let mut checks = Checks::default();
    crate::run(&server.endpoint, &mut checks).await?;
    assert_eq!(checks.summary(), "All 5 checks passed.");
    // Both generated clients share the pool, and HTTP/2 multiplexes every
    // call over the same connection.
    assert_eq!(server.connections.load(Ordering::SeqCst), 1);
    Ok(())
}

#[tokio::test]
async fn bad_request_becomes_the_generated_error_variant() -> TestResult {
    let server = TestServer::start().await?;
    let config = i6_echo_alpha::Config::builder()
        .behavior_version(BehaviorVersion::latest())
        .endpoint_url(&server.endpoint)
        .http_client(H2cHttpClient::default())
        .build();
    let client = i6_echo_alpha::Client::from_conf(config);
    let result = client.echo().message("x").repeat(0).send().await;
    let error = result.err().ok_or("repeat: 0 was accepted")?;
    match error.into_service_error() {
        EchoError::BadRequest(bad_request) => {
            assert_eq!(bad_request.code(), "bad_request");
            assert_eq!(bad_request.message(), "repeat must be between 1 and 100, got 0");
            Ok(())
        }
        other => Err(format!("expected EchoError::BadRequest, got {other:?}").into()),
    }
}

#[tokio::test]
async fn unreachable_proxy_fails_fast() -> TestResult {
    // Bind and drop a listener to get a local port nobody listens on.
    let port = TcpListener::bind("127.0.0.1:0").await?.local_addr()?.port();
    let mut checks = Checks::default();
    let started = Instant::now();
    let outcome = crate::run(&format!("http://127.0.0.1:{port}"), &mut checks).await;
    let error = outcome.err().ok_or("expected the run to fail")?;
    assert!(is_unreachable(&*error), "{}", error_chain(&*error));
    assert!(error_chain(&*error).starts_with("dispatch failure: io error"), "{}", error_chain(&*error));
    assert_eq!(checks.summary(), "All 0 checks passed.");
    assert!(started.elapsed() < Duration::from_secs(5), "took {:?}", started.elapsed());
    Ok(())
}
