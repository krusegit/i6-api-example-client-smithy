"""End to end against an in-process h2c-only server."""

import socket
import time
from pathlib import Path

import pytest
from i6_echo_alpha.client import EchoAlpha
from smithy_core.exceptions import ClientTimeoutError, SmithyError
from smithy_core.retries import RetryStrategyOptions

from conftest import SMITHY_MODEL
from h2c_server import H2cServer
from i6_example import main
from i6_example.h2c import H2cHTTPClient
from i6_example.tools import fetch_model


def test_example_passes_against_the_fake_platform(
    platform: H2cServer, capsys: pytest.CaptureFixture[str]
) -> None:
    assert main.main(["--proxy", platform.url]) == 0
    out = capsys.readouterr().out
    assert "BadRequest (HTTP 400) bad_request: repeat must be in 1..=100" in out
    assert out.count("PASS") == 5
    assert out.endswith("All 5 checks passed.\n")
    assert all(r.headers["accept-encoding"] == "identity" for r in platform.requests)


def test_default_transport_cannot_talk_to_an_h2c_only_server(platform: H2cServer) -> None:
    # urllib3 speaks HTTP/1.1; the server only accepts the HTTP/2 preface.
    no_retry = RetryStrategyOptions(max_attempts=1)
    with (
        EchoAlpha(endpoint_uri=platform.url, retry_strategy=no_retry) as client,
        pytest.raises(SmithyError),
    ):
        client.info()
    assert platform.requests == []


def test_unreachable_proxy_fails_fast_and_cleanly(capsys: pytest.CaptureFixture[str]) -> None:
    with socket.create_server(("127.0.0.1", 0)) as unused:
        url = f"http://127.0.0.1:{unused.getsockname()[1]}"
    started = time.monotonic()
    assert main.main(["--proxy", url]) == 1
    assert time.monotonic() - started < 10
    err = capsys.readouterr().err.splitlines()
    assert len(err) == 2
    assert err[0].startswith(f"i6-example: cannot reach the i6 proxy at {url}")
    assert "--proxy or I6_PROXY_URL" in err[1]


def test_fetch_model_writes_the_body_verbatim(platform: H2cServer, tmp_path: Path) -> None:
    output = tmp_path / "model.json"
    assert fetch_model.main(["--proxy", platform.url, "--output", str(output)]) == 0
    assert output.read_bytes() == SMITHY_MODEL


def test_a_silent_server_times_out_and_is_retried_once() -> None:
    with socket.create_server(("127.0.0.1", 0)) as silent:  # accepts, never answers
        url = f"http://127.0.0.1:{silent.getsockname()[1]}"
        transport = H2cHTTPClient(connect_timeout=0.2, read_timeout=0.2)
        with EchoAlpha(endpoint_uri=url, transport=transport, retry_strategy=main.RETRY) as client:
            started = time.monotonic()
            with pytest.raises(ClientTimeoutError):
                client.info()
    assert 0.4 <= time.monotonic() - started < 2
