"""fetch-model: snapshot the Smithy model served by the i6 proxy.

GET <proxy>/smithy.json over h2c (HTTP/2 prior knowledge), require HTTP 200 and a
JSON object with a top-level "smithy" key, and write the body byte-for-byte to
model/i6-api.smithy.json.

Usage: uv run fetch_model.py [--proxy URL]   (default: $I6_PROXY_URL, else http://127.0.0.1:8080)
"""

import argparse
import json
import os
import sys
from pathlib import Path

import httpx

MODEL_PATH = Path(__file__).resolve().parents[2] / "model" / "i6-api.smithy.json"

parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
parser.add_argument("--proxy", default=os.environ.get("I6_PROXY_URL") or "http://127.0.0.1:8080")
url = parser.parse_args().proxy.rstrip("/") + "/smithy.json"

try:
    with httpx.Client(http1=False, http2=True, timeout=10.0) as client:
        response = client.get(url)
except httpx.HTTPError as exc:
    sys.exit(f"fetch-model: cannot GET {url}: {exc}\nIs the platform running? Set --proxy or I6_PROXY_URL.")
if response.status_code != 200:
    sys.exit(f"fetch-model: {url} answered HTTP {response.status_code}, expected 200")
try:
    document = json.loads(response.content)
except ValueError as exc:
    sys.exit(f"fetch-model: {url} did not return JSON: {exc}")
if not isinstance(document, dict) or "smithy" not in document:
    sys.exit(f'fetch-model: {url} is not a Smithy JSON AST (no top-level "smithy" key)')

MODEL_PATH.write_bytes(response.content)  # verbatim: no re-encoding or newline changes
print(f"fetch-model: wrote {len(response.content)} bytes from {url} to {MODEL_PATH}")
