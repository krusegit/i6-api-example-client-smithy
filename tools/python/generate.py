"""generate: rebuild python/clients/ from model/i6-api.smithy.json with smithy-python.

smithy-python's Java generator (software.amazon.smithy.python.codegen:core) is not
published to Maven Central yet; its README says to build it from source. So this:

1. downloads the smithy-python source at a pinned commit, checks its SHA-256 and
   unpacks it into tools/python/build/ (ignored by git);
2. runs :python:smithyBuild in model/ with the Gradle wrapper, passing the source
   as -PsmithyPythonCodegen so model/settings.gradle.kts includes it as a Gradle
   build (it needs a Java 17 toolchain, which the init script lets Gradle fetch);
3. replaces python/clients/<projection>/ with the python-client-codegen output.

The generator shells out to tools that change its output, so they are pinned by
putting them first on PATH: `pandoc` (converts documentation traits) from the
locked pypandoc-binary, and `python3` from this environment, whose locked ruff
the generator uses to format its output (pyright is not installed, so its
type-check step is skipped).

Usage: uv run generate.py
"""

import hashlib
import json
import os
import shutil
import subprocess
import sys
import tarfile
import tempfile
from importlib.util import find_spec
from pathlib import Path

import httpx

COMMIT = "9293f66b1a4fc83833f0729acdda82ad1d3e82e2"
ARCHIVE_URL = f"https://github.com/smithy-lang/smithy-python/archive/{COMMIT}.tar.gz"
ARCHIVE_SHA256 = "3a09561b5ad9513c0047b10cb977815315417edf982e827e74ceb5444a30ff9f"

TOOLS_DIR = Path(__file__).resolve().parent
REPO_DIR = TOOLS_DIR.parents[1]
MODEL_DIR = REPO_DIR / "model"
CLIENTS_DIR = REPO_DIR / "python" / "clients"
CACHE_DIR = TOOLS_DIR / "build"
SOURCE_DIR = CACHE_DIR / f"smithy-python-{COMMIT}"
PROJECTIONS_DIR = MODEL_DIR / "codegen" / "python" / "build" / "smithyprojections" / "python"
IS_WINDOWS = os.name == "nt"


def sha256_of(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1 << 20), b""):
            digest.update(block)
    return digest.hexdigest()


def ensure_source() -> Path:
    """Download, verify and unpack the generator source unless already done."""
    marker = SOURCE_DIR / ".verified"
    if marker.is_file() and marker.read_text().strip() == ARCHIVE_SHA256:
        return SOURCE_DIR
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    archive = CACHE_DIR / f"smithy-python-{COMMIT}.tar.gz"
    if not archive.is_file() or sha256_of(archive) != ARCHIVE_SHA256:
        print(f"generate: downloading {ARCHIVE_URL}", flush=True)
        # GitHub redirects archive URLs to codeload.github.com.
        with httpx.stream("GET", ARCHIVE_URL, follow_redirects=True, timeout=120) as r:
            r.raise_for_status()
            with archive.open("wb") as out:
                for chunk in r.iter_bytes():
                    out.write(chunk)
        if (actual := sha256_of(archive)) != ARCHIVE_SHA256:
            archive.unlink()
            sys.exit(f"generate: SHA-256 mismatch: expected {ARCHIVE_SHA256}, got {actual}")
    shutil.rmtree(SOURCE_DIR, ignore_errors=True)
    with tempfile.TemporaryDirectory(dir=CACHE_DIR) as tmp, tarfile.open(archive) as tar:
        tar.extractall(tmp, filter="data")  # rejects absolute paths and links out of the tree
        (Path(tmp) / SOURCE_DIR.name).replace(SOURCE_DIR)
    marker.write_text(ARCHIVE_SHA256 + "\n")
    return SOURCE_DIR


def generator_path() -> str:
    """PATH with the pinned pandoc and this environment's python3 first."""
    pandoc_dir = Path(find_spec("pypandoc").submodule_search_locations[0]) / "files"
    python3_dir = Path(sys.executable).parent
    if IS_WINDOWS:
        # A uv environment has no python3.exe on Windows; the generator runs
        # `cmd.exe /c python3 ...`, which finds this forwarding script.
        python3_dir = CACHE_DIR / "bin"
        python3_dir.mkdir(parents=True, exist_ok=True)
        (python3_dir / "python3.cmd").write_text(f'@"{sys.executable}" %*\r\n')
    return os.pathsep.join([str(pandoc_dir), str(python3_dir), os.environ.get("PATH", "")])


def run_gradle(source: Path) -> None:
    command = [
        str(MODEL_DIR / ("gradlew.bat" if IS_WINDOWS else "gradlew")),
        "-p",
        str(MODEL_DIR),
        "--init-script",
        str(MODEL_DIR / "gradle" / "smithy-python-toolchain.init.gradle.kts"),
        f"-PsmithyPythonCodegen={source / 'codegen'}",
        ":python:smithyBuild",
        "--rerun",  # always run the generator, even if Gradle thinks nothing changed
        "--quiet",
    ]
    # The generator runs ruff in its output directory; keep ruff's cache out of it.
    env = os.environ | {"PATH": generator_path(), "RUFF_NO_CACHE": "true"}
    print(f"generate: {' '.join(command)}", flush=True)
    if subprocess.run(command, cwd=MODEL_DIR, env=env).returncode != 0:
        sys.exit("generate: Gradle failed")


def copy_output() -> None:
    config = json.loads((MODEL_DIR / "codegen" / "python" / "smithy-build.json").read_text())
    shutil.rmtree(CLIENTS_DIR, ignore_errors=True)
    for name in sorted(config["projections"]):
        source = PROJECTIONS_DIR / name / "python-client-codegen"
        if not (source / "pyproject.toml").is_file():
            sys.exit(f"generate: no python-client-codegen output in {source}")
        ignore = shutil.ignore_patterns("__pycache__", ".ruff_cache")
        shutil.copytree(source, CLIENTS_DIR / name, ignore=ignore)
        print(f"generate: wrote {CLIENTS_DIR / name}")


def tree_digest(root: Path) -> str:
    """SHA-256 over relative paths and contents, to compare two runs."""
    digest = hashlib.sha256()
    for path in sorted(p for p in root.rglob("*") if p.is_file()):
        digest.update(path.relative_to(root).as_posix().encode() + b"\0")
        digest.update(hashlib.sha256(path.read_bytes()).digest())
    return digest.hexdigest()


run_gradle(ensure_source())
copy_output()
print(f"generate: python/clients tree sha256 {tree_digest(CLIENTS_DIR)}")
