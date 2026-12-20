//! `cargo xtask fetch-model`: snapshot the platform's Smithy model.
//!
//! The proxy only speaks HTTP/2 with prior knowledge, so this uses the same
//! kind of transport as the example: hyper's pooled client with
//! `http2_only(true)` over plain TCP.

use std::path::Path;
use std::time::Duration;

use http_body_util::{BodyExt, Empty};
use hyper::body::Bytes;
use hyper_util::client::legacy::Client;
use hyper_util::client::legacy::connect::HttpConnector;
use hyper_util::rt::{TokioExecutor, TokioTimer};

/// Upper bound for the whole download.
const TIMEOUT: Duration = Duration::from_secs(10);

/// Download `<proxy>/smithy.json`, check it, and write it verbatim.
///
/// # Errors
///
/// Returns a message when the proxy cannot be reached, answers with anything
/// but HTTP 200, the body is not a JSON object with a `"smithy"` key, or the
/// file cannot be written.
pub fn run(root: &Path, proxy: &str) -> Result<(), String> {
    let url = format!("{proxy}/smithy.json");
    let runtime = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .map_err(|error| format!("cannot start the Tokio runtime: {error}"))?;
    let body = runtime.block_on(download(&url)).map_err(|error| {
        format!("GET {url}: {error}\nIs the platform running? Pass --proxy URL or set {}.", crate::PROXY_ENV_VAR)
    })?;
    check_model(&body).map_err(|error| format!("GET {url}: {error}"))?;
    let target = root.join("model").join("i6-api.smithy.json");
    std::fs::write(&target, &body).map_err(|error| format!("cannot write {}: {error}", target.display()))?;
    println!("wrote {} ({} bytes) from {url}", target.display(), body.len());
    Ok(())
}

async fn download(url: &str) -> Result<Bytes, String> {
    let uri: http::Uri = url.parse().map_err(|error| format!("invalid URL: {error}"))?;
    let client: Client<HttpConnector, Empty<Bytes>> =
        Client::builder(TokioExecutor::new()).http2_only(true).timer(TokioTimer::new()).build(HttpConnector::new());
    let fetch = async {
        let response = client.get(uri).await.map_err(|error| chain(&error))?;
        let status = response.status();
        let body = response.into_body().collect().await.map_err(|error| chain(&error))?;
        if status != http::StatusCode::OK {
            let text = String::from_utf8_lossy(&body.to_bytes()).into_owned();
            return Err(format!("expected HTTP 200, got {status}: {}", text.trim()));
        }
        Ok(body.to_bytes())
    };
    tokio::time::timeout(TIMEOUT, fetch)
        .await
        .map_err(|_| format!("no complete response within {} s", TIMEOUT.as_secs()))?
}

/// Accept only a JSON object with a top-level `"smithy"` key (a Smithy JSON
/// AST). The bytes themselves are written unchanged.
fn check_model(body: &[u8]) -> Result<(), String> {
    let document: serde_json::Value =
        serde_json::from_slice(body).map_err(|error| format!("body is not JSON: {error}"))?;
    match document.as_object() {
        Some(object) if object.contains_key("smithy") => Ok(()),
        Some(_) => Err("JSON object has no top-level \"smithy\" key".to_owned()),
        None => Err("body is not a JSON object".to_owned()),
    }
}

/// An error and its sources on one line.
fn chain(error: &dyn std::error::Error) -> String {
    let mut text = error.to_string();
    let mut source = error.source();
    while let Some(cause) = source {
        text = format!("{text}: {cause}");
        source = cause.source();
    }
    text
}

#[cfg(test)]
#[path = "fetch_model_tests.rs"]
mod tests;
