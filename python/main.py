"""Call echo-alpha and echo-beta through the i6 proxy with the smithy-python generated clients.

Usage: uv run main.py [--proxy URL]   (default: $I6_PROXY_URL, else http://127.0.0.1:8080)
"""

import argparse
import os
import sys

import httpx
from i6_echo_alpha.client import EchoAlpha
from i6_echo_alpha.models import BadRequest, EchoInput
from i6_echo_beta.client import EchoBeta
from i6_echo_beta.models import ReverseInput
from smithy_core.exceptions import SmithyError
from smithy_core.retries import RetryStrategyOptions
from smithy_http import HTTPResponse, tuples_to_fields


class H2cTransport:
    """HTTP/2 cleartext with prior knowledge, the only protocol the i6 proxy speaks.

    smithy-python's own transports use HTTP/1.1 for http:// URLs, so this plugs
    httpx into the generated config's `transport` hook instead.
    """

    TIMEOUT_EXCEPTIONS = (httpx.TimeoutException,)  # retried as ClientTimeoutError

    def __init__(self):
        self.client = httpx.Client(
            http1=False,
            http2=True,
            timeout=httpx.Timeout(3.0, connect=2.0),
            headers={"Accept-Encoding": "identity"},  # leave the body as sent
        )

    def send(self, request, *, request_config=None):
        headers = [
            pair
            for field in request.fields.get_by_type("header")
            for pair in field.as_tuples()
        ]
        response = self.client.request(
            request.method,
            request.destination.build(),
            headers=headers,
            content=request.consume_body(),
        )
        fields = tuples_to_fields(response.headers.multi_items())
        return HTTPResponse(
            status=response.status_code, fields=fields, body=response.content
        )

    def close(self):
        self.client.close()


parser = argparse.ArgumentParser(description="i6 Smithy client example")
parser.add_argument(
    "--proxy", default=os.environ.get("I6_PROXY_URL") or "http://127.0.0.1:8080"
)
proxy = parser.parse_args().proxy
sys.stdout.reconfigure(errors="backslashreplace")  # consoles that can't print "✓"

# At most one retry, so a dead platform fails within seconds.
retry = RetryStrategyOptions(retry_mode="standard", max_attempts=2)
alpha = EchoAlpha(endpoint_uri=proxy, transport=H2cTransport(), retry_strategy=retry)
beta = EchoBeta(endpoint_uri=proxy, transport=H2cTransport(), retry_strategy=retry)

results = []


def check(ok, line):
    results.append(ok)
    print("PASS " if ok else "FAIL ", line)


try:
    with alpha, beta:
        info = alpha.info()
        check(info.name == "echo-alpha", f"echo-alpha info: {info.name} {info.version}")

        reply = alpha.echo(EchoInput(message="hello i6 ", repeat=3))
        ok = reply.message == "hello i6 " * 3 and reply.repeated == 3
        check(
            ok and reply.served_by == "echo-alpha",
            f"echo: {reply.message!r} x{reply.repeated}",
        )

        info = beta.info()
        check(info.name == "echo-beta", f"echo-beta info: {info.name} {info.version}")

        text, tags = "Grüße, i6 ✓", ["demo", "ünïcode"]
        result = beta.reverse(ReverseInput(text=text, tags=tags, uppercase=True))
        # Reversed by Unicode scalar values, then uppercased (ß becomes SS);
        # char_count counts the input's scalar values: "✓ 6I ,ESSÜRG", 11.
        ok = result.reversed == text[::-1].upper() and result.char_count == len(text)
        ok = ok and result.tags == tags and result.served_by == "echo-beta"
        check(ok, f"reverse: {result.reversed!r} char_count={result.char_count}")

        try:
            alpha.echo(EchoInput(message="hello i6 ", repeat=0))
            check(False, "echo with repeat=0 was accepted")
        except BadRequest as err:  # generated from the model's error shape
            status = err.response_metadata.http_status_code
            check(
                status == 400,
                f"typed error: BadRequest HTTP {status} {err.code}: {err.message}",
            )
except SmithyError as err:  # connection refused, timeouts, unexpected responses
    print(f"error: calling the i6 proxy at {proxy} failed: {err}", file=sys.stderr)
    print(
        "Is the platform running? Pass --proxy URL or set I6_PROXY_URL.",
        file=sys.stderr,
    )
    sys.exit(1)

failed = results.count(False)
print(
    f"{failed} of {len(results)} checks FAILED"
    if failed
    else f"All {len(results)} checks passed."
)
sys.exit(1 if failed else 0)
