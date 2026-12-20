"""Call echo-alpha and echo-beta through the i6 proxy with smithy-python clients.

Usage: uv run main.py [BASE_URL]   (default: $I6_BASE_URL, else https://localhost:8443)

The generated clients use their default transport (urllib3). For a private CA,
point the standard OpenSSL variable at it: SSL_CERT_FILE=/path/to/ca.pem.
"""

import argparse
import os
import sys
from collections.abc import Callable
from typing import Any

from i6_echo_alpha.client import EchoAlpha
from i6_echo_alpha.models import (
    EchoInput,
    EchoStyle,
    ForbiddenWord,
    QuotaExceeded,
    ValidationError,
)
from i6_echo_beta.client import EchoBeta
from i6_echo_beta.models import (
    Case,
    CaseStyle,
    EmptyPattern,
    Replace,
    ReverseStruct,
    StepKind,
    TooManySteps,
    TransformInput,
    TransformUnion,
    TransformUnionCase,
    TransformUnionReplace,
    TransformUnionReverse,
    TransformUnionTruncate,
    Truncate,
)
from smithy_core.exceptions import SmithyError
from smithy_core.interceptors import Interceptor, RequestContext


class AttemptCounter(Interceptor[Any, Any, Any, Any]):
    """Counts transport attempts, so retries made by the client are visible."""

    def __init__(self) -> None:
        self.attempts = 0

    def read_before_attempt(self, context: RequestContext[Any, Any]) -> None:
        self.attempts += 1


results: list[bool] = []


def check(ok: bool, line: str) -> None:
    results.append(ok)
    print("PASS " if ok else "FAIL ", line)


def expect_error[E: Exception](error_type: type[E], call: Callable[[], object]) -> E:
    """Run `call`, which must fail with `error_type`, and return that error."""
    try:
        call()
    except error_type as err:
        return err
    raise SystemExit(f"FAIL  expected {error_type.__name__}, but the call succeeded")


def echo_examples(alpha: EchoAlpha, counter: AttemptCounter) -> None:
    # Only `message` is set; the client omits `repeat` and `style`, and the
    # server applies the model's defaults (1, "plain").
    reply = alpha.echo(EchoInput(message="hello i6"))
    ok = (reply.message, reply.repeated, reply.style) == ("hello i6", 1, "plain")
    check(ok, f"echo: {reply.message!r} x{reply.repeated} style={reply.style}")

    reply = alpha.echo(EchoInput(message="hello i6 ", repeat=2, style=EchoStyle.SHOUT))
    ok = reply.message == "HELLO I6 HELLO I6 " and reply.style == EchoStyle.SHOUT
    check(ok, f"echo shout: {reply.message!r} x{reply.repeated} style={reply.style}")

    forbidden = expect_error(
        ForbiddenWord, lambda: alpha.echo(EchoInput(message="top Secret plan"))
    )
    check(forbidden.word == "secret", f"ForbiddenWord: word={forbidden.word}")

    # QuotaExceeded is @retryable, so the client retries it with its default
    # strategy (standard mode, 3 attempts) before raising it. The backoff is
    # its own short jitter: neither the body's `retry_after_ms` nor the
    # `Retry-After` header is read (only an `x-amz-retry-after` header would be).
    counter.attempts = 0
    quota = expect_error(
        QuotaExceeded, lambda: alpha.echo(EchoInput(message="trigger:quota"))
    )
    check(
        quota.retry_after_ms == 1000 and counter.attempts == 3,
        f"QuotaExceeded: retry_after_ms={quota.retry_after_ms} "
        f"attempts={counter.attempts}",
    )

    # The client doesn't check @range, so the server rejects repeat=0.
    invalid = expect_error(
        ValidationError, lambda: alpha.echo(EchoInput(message="hi", repeat=0))
    )
    check(
        (invalid.field, invalid.reason) == ("repeat", "must be at least 1, got 0"),
        f"ValidationError: field={invalid.field} reason={invalid.reason}",
    )


def transform_examples(beta: EchoBeta) -> None:
    steps: list[TransformUnion] = [
        TransformUnionReverse(ReverseStruct()),
        TransformUnionCase(Case(style=CaseStyle.UPPER)),
        TransformUnionReplace(Replace(from_="O", to="0")),
        TransformUnionTruncate(Truncate(max_chars=8)),
    ]
    out = beta.transform(TransformInput(text="Hello, i6 world", steps=steps))
    check(out.result == "DLR0W 6I", f"transform: {out.result!r}")
    for applied in out.applied:
        print(
            f"      step {applied.step_index} {applied.kind:<8} -> {applied.output!r}"
        )
    kinds = [StepKind.REVERSE, StepKind.CASE, StepKind.REPLACE, StepKind.TRUNCATE]
    outputs = ["dlrow 6i ,olleH", "DLROW 6I ,OLLEH", "DLR0W 6I ,0LLEH", "DLR0W 6I"]
    ok = [a.kind for a in out.applied] == kinds
    ok = ok and [a.output for a in out.applied] == outputs
    ok = ok and [a.step for a in out.applied] == steps  # union variants round-trip
    check(ok, f"applied: {len(out.applied)} steps, each with kind, step and output")
    stats = {"chars_in": 15, "chars_out": 8, "steps": 4}
    check(out.stats == stats, f"stats: {out.stats}")

    seventeen = TransformInput(
        text="abc", steps=[TransformUnionReverse(ReverseStruct())] * 17
    )
    too_many = expect_error(TooManySteps, lambda: beta.transform(seventeen))
    check(too_many.max == 16, f"TooManySteps: max={too_many.max}")

    empty = [steps[0], TransformUnionReplace(Replace(from_="", to="x"))]
    pattern = expect_error(
        EmptyPattern, lambda: beta.transform(TransformInput(text="abc", steps=empty))
    )
    check(pattern.step_index == 1, f"EmptyPattern: step_index={pattern.step_index}")


def main() -> int:
    parser = argparse.ArgumentParser(description="i6 Smithy client example (Python)")
    default = os.environ.get("I6_BASE_URL") or "https://localhost:8443"
    parser.add_argument("base_url", nargs="?", default=default)
    base_url = parser.parse_args().base_url

    counter = AttemptCounter()
    alpha = EchoAlpha(endpoint_uri=base_url, interceptors=[counter])
    beta = EchoBeta(endpoint_uri=base_url)
    try:
        with alpha, beta:
            echo_examples(alpha, counter)
            transform_examples(beta)
    except SmithyError as err:  # platform down, TLS failure, an unexpected error
        print(
            f"error: calling i6 at {base_url} failed: {type(err).__name__}: {err}",
            file=sys.stderr,
        )
        return 1

    failed = results.count(False)
    print(
        f"{failed} of {len(results)} checks FAILED"
        if failed
        else f"All {len(results)} checks passed."
    )
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
