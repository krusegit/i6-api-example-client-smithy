//! `download` against an in-process server that only speaks h2c.

use std::convert::Infallible;
use std::error::Error;

use http::{Request, Response, StatusCode};
use http_body_util::Full;
use hyper::body::{Bytes, Incoming};
use hyper::service::service_fn;
use hyper_util::rt::{TokioExecutor, TokioIo};
use tokio::net::TcpListener;

use super::{check_model, download};

/// Deliberately odd formatting: the snapshot must keep it byte-for-byte.
const MODEL: &str = "{\"smithy\":\"2.0\",  \"shapes\":{}}\n";

async fn handle(request: Request<Incoming>) -> Result<Response<Full<Bytes>>, Infallible> {
    let mut response = Response::new(Full::new(Bytes::from_static(MODEL.as_bytes())));
    if request.uri().path() != "/smithy.json" {
        *response.status_mut() = StatusCode::NOT_FOUND;
    }
    Ok(response)
}

async fn start_server() -> Result<String, Box<dyn Error>> {
    let listener = TcpListener::bind("127.0.0.1:0").await?;
    let base = format!("http://{}", listener.local_addr()?);
    tokio::spawn(async move {
        while let Ok((stream, _)) = listener.accept().await {
            tokio::spawn(
                hyper::server::conn::http2::Builder::new(TokioExecutor::new())
                    .serve_connection(TokioIo::new(stream), service_fn(handle)),
            );
        }
    });
    Ok(base)
}

#[tokio::test]
async fn downloads_the_model_verbatim_over_h2c() -> Result<(), Box<dyn Error>> {
    let base = start_server().await?;
    let body = download(&format!("{base}/smithy.json")).await?;
    assert_eq!(body, MODEL.as_bytes());
    let missing = download(&format!("{base}/nope")).await;
    assert!(missing.as_ref().is_err_and(|error| error.contains("404")), "{missing:?}");
    Ok(())
}

#[test]
fn accepts_only_a_smithy_json_ast() {
    assert_eq!(check_model(MODEL.as_bytes()), Ok(()));
    assert!(check_model(br#"{"openapi": "3.0.3"}"#).is_err());
    assert!(check_model(br#"["smithy"]"#).is_err());
    assert!(check_model(b"<html>").is_err());
}
