"""HTTP/2 cleartext with prior knowledge (h2c) for the generated clients.

The i6 proxy only speaks h2c with prior knowledge: a connection must start with
the HTTP/2 preface, and HTTP/1.1 requests get ``505 HTTP Version Not Supported``.
None of the HTTP clients that ship with ``smithy_http`` can do that:

* ``Urllib3HTTPClient`` (the sync default) and ``AIOHTTPClient`` (the async
  default) only speak HTTP/1.1.
* ``AWSCRTHTTPClient`` negotiates HTTP/2 only through TLS ALPN; for ``http://``
  it opens an HTTP/1.1 connection, and ``force_http_2`` just fails the request.

The generated ``Config`` takes any ``smithy_http.interfaces.HTTPClient`` as its
``transport``, so :class:`H2cHTTPClient` adapts ``httpx`` with ``http1=False,
http2=True`` (which needs the ``h2`` package) to that interface.
"""

from __future__ import annotations

import argparse
import os
from itertools import chain
from typing import TYPE_CHECKING
from urllib.parse import urlsplit

import httpx
from smithy_core.exceptions import ClientTimeoutError
from smithy_http import HTTPResponse, tuples_to_fields

if TYPE_CHECKING:
    from smithy_http.interfaces import HTTPRequest, HTTPRequestConfiguration
    from smithy_http.interfaces import HTTPResponse as HTTPResponseInterface

PROXY_ENV_VAR = "I6_PROXY_URL"
DEFAULT_PROXY_URL = "http://127.0.0.1:8080"


class H2cHTTPClient:
    """A ``smithy_http.interfaces.HTTPClient`` over httpx, HTTP/2 prior knowledge only.

    Listing ``httpx.TimeoutException`` in ``TIMEOUT_EXCEPTIONS`` lets the client
    pipeline turn timeouts into the retryable ``ClientTimeoutError``. Other
    failures, such as a refused connection, propagate as ``httpx.TransportError``
    and are not retried.
    """

    TIMEOUT_EXCEPTIONS: tuple[type[Exception], ...] = (httpx.TimeoutException,)

    def __init__(self, *, connect_timeout: float = 2.0, read_timeout: float = 3.0) -> None:
        """Create the connection pool; timeouts are in seconds."""
        self._timeout = httpx.Timeout(read_timeout, connect=connect_timeout)
        self._client = httpx.Client(
            http1=False,
            http2=True,
            timeout=self._timeout,
            # httpx would otherwise ask for gzip and decode it behind smithy's back.
            headers={"Accept-Encoding": "identity"},
        )

    def send(
        self, request: HTTPRequest, *, request_config: HTTPRequestConfiguration | None = None
    ) -> HTTPResponseInterface:
        """Send ``request`` and return the response with its body read."""
        timeout = self._timeout
        if request_config is not None and request_config.read_timeout is not None:
            timeout = httpx.Timeout(self._timeout, read=request_config.read_timeout)
        headers = chain.from_iterable(f.as_tuples() for f in request.fields.get_by_type("header"))
        response = self._client.request(
            request.method,
            request.destination.build(),
            headers=list(headers),
            content=request.consume_body(),
            timeout=timeout,
        )
        return HTTPResponse(
            status=response.status_code,
            fields=tuples_to_fields(response.headers.multi_items()),
            body=response.content,
            reason=response.reason_phrase or None,
        )

    def close(self) -> None:
        """Close the connection pool (the generated client calls this on close)."""
        self._client.close()


def proxy_url(value: str) -> str:
    """Validate a proxy base URL for argparse: ``http://HOST[:PORT]``, no TLS."""
    try:
        parts = urlsplit(value)
        port_ok = parts.port is None or parts.port > 0
    except ValueError:
        port_ok = False
    if not port_ok or parts.scheme != "http" or not parts.hostname:
        msg = f"invalid proxy URL {value!r}: expected http://HOST[:PORT] (h2c, no TLS)"
        raise argparse.ArgumentTypeError(msg)
    return value.rstrip("/")


def add_proxy_argument(parser: argparse.ArgumentParser) -> None:
    """Add ``--proxy URL``, defaulting to ``$I6_PROXY_URL`` or the local proxy."""
    parser.add_argument(
        "--proxy",
        metavar="URL",
        type=proxy_url,
        default=os.environ.get(PROXY_ENV_VAR) or DEFAULT_PROXY_URL,
        help=f"i6 proxy base URL (default: ${PROXY_ENV_VAR} or {DEFAULT_PROXY_URL})",
    )


def unreachable_reason(error: BaseException) -> str | None:
    """Say why the proxy could not be reached, if that is what ``error`` means.

    The client pipeline wraps transport failures in ``SmithyError``, so the
    cause chain is searched for a connection error or timeout.
    """
    current: BaseException | None = error
    while current is not None:
        if isinstance(current, (httpx.TransportError, ClientTimeoutError)):
            return f"{type(current).__name__}: {current}"
        current = current.__cause__ or current.__context__
    return None
