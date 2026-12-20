"""A fake i6 platform behind an in-process h2c-only server."""

from __future__ import annotations

import json
from collections.abc import Iterator

import pytest

from h2c_server import H2cServer, Request, Response

SMITHY_MODEL = b'{"smithy": "2.0", "shapes": {}}\n'


def _json(status: int, document: object, error_type: str | None = None) -> Response:
    headers = {"content-type": "application/json"}
    if error_type:
        headers["x-amzn-errortype"] = error_type
    return Response(status, json.dumps(document).encode(), headers)


def fake_platform(request: Request) -> Response:
    """Answer like the platform documents it, for the routes the example uses."""
    body = json.loads(request.body or b"{}")
    match request.method, request.path:
        case "GET", "/smithy.json":
            return Response(200, SMITHY_MODEL, {"content-type": "application/json"})
        case "GET", "/echo-alpha/info" | "/echo-beta/info":
            name = request.path.split("/")[1]
            return _json(200, {"name": name, "version": "0.1.0", "instance": "i-1", "uptime_ms": 7})
        case "POST", "/echo-alpha/echo":
            repeat = body.get("repeat", 1)
            if not 1 <= repeat <= 100:
                error = {"code": "bad_request", "message": "repeat must be in 1..=100"}
                return _json(400, error, "BadRequest")
            reply = {"message": body["message"] * repeat, "repeated": repeat}
            return _json(200, reply | {"served_by": "echo-alpha", "instance": "i-1"})
        case "POST", "/echo-beta/reverse":
            text = body["text"][::-1]
            reply = {
                "reversed": text.upper() if body.get("uppercase") else text,
                "tags": body["tags"],
                "char_count": len(body["text"]),
            }
            return _json(200, reply | {"served_by": "echo-beta", "instance": "i-1"})
    return _json(404, {"code": "not_found", "message": request.path}, "NotFound")


@pytest.fixture
def platform() -> Iterator[H2cServer]:
    """Run the fake platform for one test."""
    with H2cServer(fake_platform) as server:
        yield server
