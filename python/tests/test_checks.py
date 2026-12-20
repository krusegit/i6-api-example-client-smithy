from types import SimpleNamespace

import pytest

from i6_example import checks


def test_echo_passes_for_a_correct_reply() -> None:
    reply = SimpleNamespace(message="ab ab ab ", repeated=3, served_by="echo-alpha")
    assert checks.echo("ab ", 3, reply) == []


def test_echo_reports_every_mismatch() -> None:
    reply = SimpleNamespace(message="ab ", repeated=1, served_by="echo-beta")
    problems = checks.echo("ab ", 3, reply)
    assert [p.split(":")[0] for p in problems] == ["message", "repeated", "served_by"]


def test_reverse_is_by_scalar_values_then_uppercased() -> None:
    assert checks.expected_reversed("Grüße, i6 ✓", uppercase=True) == "✓ 6I ,ESSÜRG"
    assert checks.expected_reversed("Grüße, i6 ✓", uppercase=False) == "✓ 6i ,eßürG"
    # An emoji is one scalar value (two UTF-16 units) and stays intact.
    assert checks.expected_reversed("a👋b", uppercase=False) == "b👋a"


def test_reverse_counts_input_scalar_values_not_uppercased_length() -> None:
    reply = SimpleNamespace(
        reversed="✓ 6I ,ESSÜRG", tags=["x"], char_count=11, served_by="echo-beta"
    )
    assert checks.reverse("Grüße, i6 ✓", ["x"], reply, uppercase=True) == []
    reply.char_count = 12  # length after "ß" -> "SS"
    assert checks.reverse("Grüße, i6 ✓", ["x"], reply, uppercase=True) == [
        "char_count: expected 11, got 12"
    ]


def test_reverse_requires_tags_unchanged() -> None:
    reply = SimpleNamespace(reversed="ba", tags=["b", "a"], char_count=2, served_by="echo-beta")
    assert checks.reverse("ab", ["a", "b"], reply, uppercase=False) == [
        "tags: expected ['a', 'b'], got ['b', 'a']"
    ]


def test_info_checks_name_and_version() -> None:
    assert checks.info("echo-alpha", SimpleNamespace(name="echo-alpha", version="1")) == []
    assert checks.info("echo-alpha", SimpleNamespace(name="echo-beta", version="")) == [
        "name: expected 'echo-alpha', got 'echo-beta'",
        "version is empty",
    ]


def test_bad_request() -> None:
    assert checks.bad_request(400, "bad_request", "repeat must be at least 1") == []
    assert checks.bad_request(None, "other", "") == [
        "HTTP status: expected 400, got None",
        "code: expected 'bad_request', got 'other'",
        "message is empty",
    ]


def test_results_summary(capsys: pytest.CaptureFixture[str]) -> None:
    results = checks.Results()
    results("one", [])
    assert results.summary() == "All 1 checks passed."
    results("two", ["broken"])
    assert results.summary() == "1 of 2 checks FAILED"
    assert capsys.readouterr().out == "PASS  one\nFAIL  two\n      - broken\n"
