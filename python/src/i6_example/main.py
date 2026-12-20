"""i6-example: call echo-alpha and echo-beta with the clients generated from the Smithy model.

Exit status: 0 if every check passed, 1 if a check failed or the proxy could not
be reached, 2 for command-line usage errors.
"""

from __future__ import annotations

import argparse
import io
import sys

from i6_echo_alpha.client import EchoAlpha
from i6_echo_alpha.models import BadRequest, EchoInput
from i6_echo_beta.client import EchoBeta
from i6_echo_beta.models import ReverseInput
from smithy_core.exceptions import SmithyError
from smithy_core.retries import RetryStrategyOptions

from i6_example import checks
from i6_example.h2c import H2cHTTPClient, add_proxy_argument, unreachable_reason

# Two attempts at most: a timed-out call is retried once, then the example gives up.
RETRY = RetryStrategyOptions(retry_mode="standard", max_attempts=2)


def run(proxy: str, check: checks.Results) -> None:
    """Run the example: one call after another, each followed by its check."""
    alpha = EchoAlpha(endpoint_uri=proxy, transport=H2cHTTPClient(), retry_strategy=RETRY)
    beta = EchoBeta(endpoint_uri=proxy, transport=H2cHTTPClient(), retry_strategy=RETRY)
    with alpha, beta:
        info = alpha.info()
        print(f"echo-alpha info: {info.name} {info.version} (instance {info.instance})")
        check("echo-alpha info", checks.info("echo-alpha", info))

        reply = alpha.echo(EchoInput(message="hello i6 ", repeat=3))
        print(f"echo-alpha echo: {reply.message!r} repeated={reply.repeated}")
        check("echo-alpha echo", checks.echo("hello i6 ", 3, reply))

        about = beta.info()
        print(f"echo-beta info: {about.name} {about.version} (instance {about.instance})")
        check("echo-beta info", checks.info("echo-beta", about))

        tags = ["demo", "ünïcode"]
        result = beta.reverse(ReverseInput(text="Grüße, i6 ✓", tags=tags, uppercase=True))
        print(f"echo-beta reverse: {result.reversed!r} char_count={result.char_count}")
        check("echo-beta reverse", checks.reverse("Grüße, i6 ✓", tags, result, uppercase=True))

        # repeat must be 1..=100: the platform answers 400, raised as the generated BadRequest.
        try:
            alpha.echo(EchoInput(message="hello i6 ", repeat=0))
        except BadRequest as err:
            status = err.response_metadata.http_status_code
            print(f"echo-alpha echo repeat=0: BadRequest (HTTP {status}) {err.code}: {err.message}")
            check("typed error BadRequest", checks.bad_request(status, err.code, err.message))
        else:
            check("typed error BadRequest", ["repeat=0 was accepted"])


def main(argv: list[str] | None = None) -> int:
    """Entry point for ``uv run i6-example [--proxy URL]``."""
    if isinstance(sys.stdout, io.TextIOWrapper):  # legacy Windows code pages lack "✓"
        sys.stdout.reconfigure(errors="backslashreplace")
    parser = argparse.ArgumentParser(prog="i6-example", description=__doc__.splitlines()[0])
    add_proxy_argument(parser)
    proxy: str = parser.parse_args(argv).proxy
    check = checks.Results()
    try:
        run(proxy, check)
    except SmithyError as err:
        if reason := unreachable_reason(err):
            print(f"i6-example: cannot reach the i6 proxy at {proxy} ({reason}).", file=sys.stderr)
            print("Is the platform running? Set --proxy or I6_PROXY_URL.", file=sys.stderr)
        else:
            print(f"i6-example: unexpected {type(err).__name__}: {err}", file=sys.stderr)
        return 1
    print(check.summary())
    return 1 if check.failed else 0


if __name__ == "__main__":
    sys.exit(main())
