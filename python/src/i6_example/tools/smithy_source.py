"""Fetch the smithy-python generator source at a pinned commit.

smithy-python's Java code generator (``software.amazon.smithy.python.codegen:core``)
is not published to Maven Central yet; its README says to build it from source.
``generate`` therefore downloads the GitHub source archive of one commit, checks
its SHA-256, and unpacks it into ``python/.smithy-python/`` (ignored by git). The
model build then includes ``<source>/codegen`` as a Gradle included build.
"""

from __future__ import annotations

import hashlib
import shutil
import tarfile
import tempfile
from pathlib import Path

import httpx

from i6_example.tools.paths import SOURCE_CACHE_DIR

COMMIT = "9293f66b1a4fc83833f0729acdda82ad1d3e82e2"
ARCHIVE_URL = f"https://github.com/smithy-lang/smithy-python/archive/{COMMIT}.tar.gz"
ARCHIVE_SHA256 = "3a09561b5ad9513c0047b10cb977815315417edf982e827e74ceb5444a30ff9f"
TOP_DIR = f"smithy-python-{COMMIT}"
DOWNLOAD_TIMEOUT_SECONDS = 120.0


class SourceError(Exception):
    """The generator source could not be downloaded or did not verify."""


def sha256_of(path: Path) -> str:
    """Return the hex SHA-256 of a file."""
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1 << 20), b""):
            digest.update(block)
    return digest.hexdigest()


def _download(url: str, target: Path) -> None:
    # GitHub answers archive URLs with a redirect to codeload.github.com.
    with (
        httpx.stream("GET", url, follow_redirects=True, timeout=DOWNLOAD_TIMEOUT_SECONDS) as r,
        target.open("wb") as out,
    ):
        r.raise_for_status()
        for chunk in r.iter_bytes():
            out.write(chunk)


def _verified_archive(cache: Path) -> Path:
    archive = cache / f"smithy-python-{COMMIT}.tar.gz"
    if archive.is_file() and sha256_of(archive) == ARCHIVE_SHA256:
        return archive
    print(f"generate: downloading {ARCHIVE_URL}", flush=True)
    partial = archive.with_suffix(".part")
    try:
        _download(ARCHIVE_URL, partial)
    except httpx.HTTPError as exc:
        msg = f"cannot download {ARCHIVE_URL}: {exc}"
        raise SourceError(msg) from exc
    actual = sha256_of(partial)
    if actual != ARCHIVE_SHA256:
        partial.unlink()
        msg = f"SHA-256 mismatch for {ARCHIVE_URL}: expected {ARCHIVE_SHA256}, got {actual}"
        raise SourceError(msg)
    partial.replace(archive)
    return archive


def ensure_source(cache: Path = SOURCE_CACHE_DIR) -> Path:
    """Return the unpacked source tree, downloading and verifying it if needed.

    The tree is unpacked next to the archive only after the checksum matched,
    into a temporary directory that is renamed into place when complete, so an
    interrupted run never leaves a half-extracted tree behind.
    """
    source = cache / TOP_DIR
    marker = source / ".i6-verified"
    if marker.is_file() and marker.read_text(encoding="utf-8").strip() == ARCHIVE_SHA256:
        return source
    cache.mkdir(parents=True, exist_ok=True)
    archive = _verified_archive(cache)
    if source.exists():
        shutil.rmtree(source)
    with tempfile.TemporaryDirectory(dir=cache) as tmp:
        with tarfile.open(archive, "r:gz") as tar:
            # "data" rejects absolute paths, links out of the tree and devices.
            tar.extractall(tmp, filter="data")
        extracted = Path(tmp) / TOP_DIR
        if not (extracted / "codegen").is_dir():
            msg = f"{archive.name} does not contain {TOP_DIR}/codegen"
            raise SourceError(msg)
        extracted.replace(source)
    marker.write_text(ARCHIVE_SHA256 + "\n", encoding="utf-8")
    return source
