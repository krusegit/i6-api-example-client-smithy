"""fetch-model: snapshot the Smithy model served by the i6 proxy.

GET <base>/smithy.json with the standard library's urllib (HTTPS or HTTP/1.1),
require HTTP 200 and a JSON object with a top-level "smithy" key, and write the
body byte-for-byte to model/i6-api.smithy.json.

Usage: uv run fetch_model.py [BASE_URL]   (default: $I6_BASE_URL, else https://localhost:8443)

A private CA is trusted through OpenSSL's SSL_CERT_FILE, which Python's default
SSL context reads: SSL_CERT_FILE=/path/to/ca.pem uv run fetch_model.py ...
"""

import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

MODEL_PATH = Path(__file__).resolve().parents[2] / "model" / "i6-api.smithy.json"

parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
parser.add_argument(
    "base_url",
    nargs="?",
    default=os.environ.get("I6_BASE_URL") or "https://localhost:8443",
)
url = parser.parse_args().base_url.rstrip("/") + "/smithy.json"

try:
    with urllib.request.urlopen(url, timeout=10) as response:
        body = response.read()
except urllib.error.HTTPError as exc:
    sys.exit(f"fetch-model: {url} answered HTTP {exc.code}, expected 200")
except (urllib.error.URLError, OSError) as exc:
    sys.exit(
        f"fetch-model: cannot GET {url}: {exc}\n"
        "Is the platform running? Pass BASE_URL or set I6_BASE_URL; "
        "for a private CA set SSL_CERT_FILE."
    )
if response.status != 200:
    sys.exit(f"fetch-model: {url} answered HTTP {response.status}, expected 200")
try:
    document = json.loads(body)
except ValueError as exc:
    sys.exit(f"fetch-model: {url} did not return JSON: {exc}")
if not isinstance(document, dict) or "smithy" not in document:
    sys.exit(f'fetch-model: {url} is not a Smithy JSON AST (no top-level "smithy" key)')

MODEL_PATH.write_bytes(body)  # verbatim: no re-encoding or newline changes
print(f"fetch-model: wrote {len(body)} bytes from {url} to {MODEL_PATH}")
