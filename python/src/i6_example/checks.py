"""Verification of the example's results, as pure functions.

Each function returns the problems it found (empty when everything matched).
Replies are described by small protocols rather than the generated classes, so
the rules can be tested offline and only depend on field names.
"""

from __future__ import annotations

from collections.abc import Sequence
from typing import Protocol


class Info(Protocol):
    """The fields of an ``info`` reply that are checked."""

    @property
    def name(self) -> str: ...  # noqa: D102
    @property
    def version(self) -> str: ...  # noqa: D102


class EchoReply(Protocol):
    """The fields of an ``echo-alpha`` echo reply that are checked."""

    @property
    def message(self) -> str: ...  # noqa: D102
    @property
    def repeated(self) -> int: ...  # noqa: D102
    @property
    def served_by(self) -> str: ...  # noqa: D102


class ReverseReply(Protocol):
    """The fields of an ``echo-beta`` reverse reply that are checked."""

    @property
    def reversed(self) -> str: ...  # noqa: D102
    @property
    def tags(self) -> Sequence[str]: ...  # noqa: D102
    @property
    def char_count(self) -> int: ...  # noqa: D102
    @property
    def served_by(self) -> str: ...  # noqa: D102


def _diff(name: str, expected: object, actual: object) -> list[str]:
    return [] if expected == actual else [f"{name}: expected {expected!r}, got {actual!r}"]


def info(api: str, reply: Info) -> list[str]:
    """Check that an ``info`` reply names the API it was sent to and has a version."""
    return _diff("name", api, reply.name) + ([] if reply.version else ["version is empty"])


def echo(message: str, repeat: int, reply: EchoReply) -> list[str]:
    """Check that echo-alpha sent ``message`` back ``repeat`` times concatenated."""
    return (
        _diff("message", message * repeat, reply.message)
        + _diff("repeated", repeat, reply.repeated)
        + _diff("served_by", "echo-alpha", reply.served_by)
    )


def expected_reversed(text: str, *, uppercase: bool) -> str:
    """Reverse by Unicode scalar values, then apply full Unicode uppercasing.

    A ``str`` is a sequence of scalar values, so ``text[::-1]`` reverses those
    (not bytes, UTF-16 units or grapheme clusters). Uppercasing can change the
    length (``"ß".upper() == "SS"``); ``char_count`` counts the input instead.
    """
    return text[::-1].upper() if uppercase else text[::-1]


def reverse(text: str, tags: Sequence[str], reply: ReverseReply, *, uppercase: bool) -> list[str]:
    """Check that echo-beta reversed (and uppercased) ``text`` and kept the tags."""
    return (
        _diff("reversed", expected_reversed(text, uppercase=uppercase), reply.reversed)
        + _diff("tags", list(tags), list(reply.tags))
        + _diff("char_count", len(text), reply.char_count)
        + _diff("served_by", "echo-beta", reply.served_by)
    )


def bad_request(status: int | None, code: str, message: str) -> list[str]:
    """Check the typed error for ``repeat: 0``: HTTP 400, ``bad_request``, a message."""
    problems = _diff("HTTP status", 400, status) + _diff("code", "bad_request", code)
    return problems + ([] if message else ["message is empty"])


class Results:
    """Prints one PASS/FAIL line per check and counts the failures."""

    def __init__(self) -> None:
        """Start with no checks."""
        self.total = 0
        self.failed = 0

    def __call__(self, name: str, problems: list[str]) -> None:
        """Record the outcome of the check called ``name``."""
        self.total += 1
        self.failed += bool(problems)
        print(f"{'FAIL' if problems else 'PASS'}  {name}")
        for problem in problems:
            print(f"      - {problem}")

    def summary(self) -> str:
        """Return the closing line."""
        if self.failed:
            return f"{self.failed} of {self.total} checks FAILED"
        return f"All {self.total} checks passed."
