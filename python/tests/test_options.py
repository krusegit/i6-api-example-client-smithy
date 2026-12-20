import argparse

import httpx
import pytest
from smithy_core.exceptions import ClientTimeoutError, SmithyError

from i6_example import h2c
from i6_example.tools import fetch_model, generate, paths


def _proxy(argv: list[str]) -> str:
    parser = argparse.ArgumentParser()
    h2c.add_proxy_argument(parser)
    return str(parser.parse_args(argv).proxy)


def test_proxy_default(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("I6_PROXY_URL", raising=False)
    assert _proxy([]) == "http://127.0.0.1:8080"


def test_proxy_from_env_and_flag(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("I6_PROXY_URL", "http://env-host:9000/")
    assert _proxy([]) == "http://env-host:9000"
    assert _proxy(["--proxy", "http://flag-host:1"]) == "http://flag-host:1"


def test_empty_env_falls_back_to_default(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("I6_PROXY_URL", "")
    assert _proxy([]) == "http://127.0.0.1:8080"


@pytest.mark.parametrize("url", ["https://host", "host:8080", "http://", "http://h:99999"])
def test_invalid_proxy_is_a_usage_error(url: str) -> None:
    with pytest.raises(SystemExit) as exc:
        _proxy(["--proxy", url])
    assert exc.value.code == 2


def test_unreachable_reason_follows_the_cause_chain() -> None:
    wrapped = SmithyError("wrapped")
    wrapped.__cause__ = httpx.ConnectError("refused")
    assert h2c.unreachable_reason(wrapped) == "ConnectError: refused"
    assert h2c.unreachable_reason(ClientTimeoutError(message="slow")) is not None
    assert h2c.unreachable_reason(SmithyError("decode failed")) is None


def test_validate_model() -> None:
    fetch_model.validate_model(b'{"smithy": "2.0"}')
    for body in (b"[]", b'{"openapi": "3.1"}', b"<html>"):
        with pytest.raises(fetch_model.ModelError):
            fetch_model.validate_model(body)


def test_projections_come_from_smithy_build_json() -> None:
    assert generate.projections() == ["echo-alpha", "echo-beta"]


def test_gradle_command_runs_the_python_plugin() -> None:
    command = generate.gradle_command(paths.SOURCE_CACHE_DIR / "src")
    assert command[0].endswith(("gradlew", "gradlew.bat"))
    assert ":python:smithyBuild" in command
    assert "--rerun" in command
