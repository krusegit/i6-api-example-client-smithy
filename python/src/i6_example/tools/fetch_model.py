"""``fetch-model``: snapshot the Smithy model served by the proxy.

``GET <proxy>/smithy.json`` over h2c prior knowledge; the body must be a JSON
object with a top-level ``"smithy"`` key and is written byte-for-byte to
``model/i6-api.smithy.json``, so every language's fetch writes the same file.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import httpx

from i6_example.h2c import add_proxy_argument
from i6_example.tools.paths import MODEL_PATH

TIMEOUT_SECONDS = 10.0


class ModelError(Exception):
    """The proxy did not serve a usable Smithy model."""


def validate_model(body: bytes) -> None:
    """Raise ``ModelError`` unless ``body`` is a JSON object with a ``smithy`` key."""
    try:
        document = json.loads(body)
    except ValueError as exc:
        msg = f"not JSON: {exc}"
        raise ModelError(msg) from exc
    if not isinstance(document, dict) or "smithy" not in document:
        msg = 'not a Smithy JSON AST (no top-level "smithy" key)'
        raise ModelError(msg)


def download_model(proxy: str) -> bytes:
    """Return the body of ``<proxy>/smithy.json``; it must be served with HTTP 200."""
    with httpx.Client(http1=False, http2=True, timeout=TIMEOUT_SECONDS) as client:
        response = client.get(f"{proxy}/smithy.json")
    if response.status_code != httpx.codes.OK:
        msg = f"HTTP {response.status_code}, expected 200"
        raise ModelError(msg)
    return response.content


def main(argv: list[str] | None = None) -> int:
    """Entry point for ``uv run fetch-model [--proxy URL] [--output FILE]``."""
    parser = argparse.ArgumentParser(prog="fetch-model", description=__doc__.splitlines()[0])
    add_proxy_argument(parser)
    parser.add_argument("--output", type=Path, default=MODEL_PATH, help="file to write")
    args = parser.parse_args(argv)
    url = f"{args.proxy}/smithy.json"
    try:
        body = download_model(args.proxy)
        validate_model(body)
    except (httpx.HTTPError, ModelError) as exc:
        print(f"fetch-model: {url}: {exc}", file=sys.stderr)
        print("Is the platform running? Set --proxy or I6_PROXY_URL.", file=sys.stderr)
        return 1
    output: Path = args.output
    output.write_bytes(body)  # bytes as served: no re-encoding, no newline translation
    print(f"fetch-model: wrote {len(body)} bytes from {url} to {output}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
