//! HTTP/2 cleartext with prior knowledge (h2c) for the generated clients.
//!
//! The i6 proxy only speaks h2c: an HTTP/1.1 request gets
//! `505 HTTP Version Not Supported`. The stock smithy-rs HTTP client
//! (aws-smithy-http-client, hyper 1 + rustls) sends HTTP/1.1 to `http://`
//! URLs, because without TLS there is no ALPN to negotiate HTTP/2, and its
//! builder has no public switch for HTTP/2-only. What the generated `Config`
//! does offer is `http_client(...)`, which accepts any
//! [`HttpClient`]. [`H2cHttpClient`] is that hook: a small adapter over
//! `hyper_util`'s pooled client built with `http2_only(true)` and a plain TCP
//! connector.

use std::collections::HashMap;
use std::error::Error as StdError;
use std::sync::{Arc, Mutex, PoisonError};
use std::time::Duration;

use aws_smithy_runtime_api::client::http::{
    HttpClient, HttpConnector, HttpConnectorFuture, HttpConnectorSettings, SharedHttpConnector,
};
use aws_smithy_runtime_api::client::orchestrator::{HttpRequest, HttpResponse};
use aws_smithy_runtime_api::client::result::ConnectorError;
use aws_smithy_runtime_api::client::runtime_components::RuntimeComponents;
use aws_smithy_runtime_api::shared::IntoShared;
use aws_smithy_types::body::SdkBody;
use hyper_util::client::legacy::Client;
use hyper_util::client::legacy::connect::HttpConnector as TcpConnector;
use hyper_util::rt::{TokioExecutor, TokioTimer};

/// An [`HttpClient`] that speaks HTTP/2 with prior knowledge over plain TCP.
///
/// Clone it to share one connection pool between several generated clients.
/// The orchestrator asks for a connector per request attempt, passing the
/// client's connect timeout; connectors are cached per timeout value so that
/// connections are reused across calls.
#[derive(Clone, Debug, Default)]
pub struct H2cHttpClient {
    connectors: Arc<Mutex<HashMap<Option<Duration>, SharedHttpConnector>>>,
}

impl HttpClient for H2cHttpClient {
    fn http_connector(&self, settings: &HttpConnectorSettings, _components: &RuntimeComponents) -> SharedHttpConnector {
        let connect_timeout = settings.connect_timeout();
        let mut connectors = self.connectors.lock().unwrap_or_else(PoisonError::into_inner);
        connectors.entry(connect_timeout).or_insert_with(|| H2cConnector::new(connect_timeout).into_shared()).clone()
    }
}

/// One hyper client (and connection pool) for one connect timeout.
#[derive(Clone, Debug)]
struct H2cConnector {
    client: Client<TcpConnector, SdkBody>,
}

impl H2cConnector {
    fn new(connect_timeout: Option<Duration>) -> Self {
        let mut tcp = TcpConnector::new();
        tcp.set_nodelay(true);
        tcp.set_connect_timeout(connect_timeout);
        let client = Client::builder(TokioExecutor::new())
            // The one setting that matters: open every connection with the
            // HTTP/2 preface instead of starting with HTTP/1.1.
            .http2_only(true)
            .timer(TokioTimer::new())
            .pool_timer(TokioTimer::new())
            .build(tcp);
        Self { client }
    }
}

impl HttpConnector for H2cConnector {
    fn call(&self, request: HttpRequest) -> HttpConnectorFuture {
        let request = match request.try_into_http1x() {
            Ok(request) => request,
            Err(error) => {
                return HttpConnectorFuture::ready(Err(ConnectorError::user(error.into())));
            }
        };
        let response = self.client.request(request);
        HttpConnectorFuture::new(async move {
            let response = response.await.map_err(connector_error)?;
            HttpResponse::try_from(response.map(SdkBody::from_body_1_x))
                .map_err(|error| ConnectorError::other(error.into(), None))
        })
    }
}

/// Classify a hyper failure so the retry strategy can tell transient I/O
/// problems (refused or reset connections, connect timeouts) from the rest.
fn connector_error(error: hyper_util::client::legacy::Error) -> ConnectorError {
    let mut source: Option<&(dyn StdError + 'static)> = Some(&error);
    let mut io = error.is_connect();
    let mut timeout = false;
    while let Some(cause) = source {
        if let Some(hyper_error) = cause.downcast_ref::<hyper::Error>() {
            timeout |= hyper_error.is_timeout();
            io |= hyper_error.is_closed() || hyper_error.is_incomplete_message();
        }
        io |= cause.is::<std::io::Error>();
        source = cause.source();
    }
    if timeout {
        ConnectorError::timeout(error.into())
    } else if io {
        ConnectorError::io(error.into())
    } else {
        ConnectorError::other(error.into(), None)
    }
}

/// True when `error` (from any generated call) means the request never got
/// an HTTP response: a refused or reset connection, or a connect timeout.
#[must_use]
pub fn is_unreachable(error: &(dyn StdError + 'static)) -> bool {
    let mut source = Some(error);
    while let Some(cause) = source {
        if cause.is::<ConnectorError>() {
            return true;
        }
        source = cause.source();
    }
    false
}

/// An error and its `source()` chain on one line, e.g. `dispatch failure: io
/// error: client error (Connect): tcp connect error: Connection refused`.
#[must_use]
pub fn error_chain(error: &(dyn StdError + 'static)) -> String {
    let mut text = error.to_string();
    let mut source = error.source();
    while let Some(cause) = source {
        text = format!("{text}: {cause}");
        source = cause.source();
    }
    text
}

#[cfg(test)]
#[path = "h2c_tests.rs"]
mod tests;
