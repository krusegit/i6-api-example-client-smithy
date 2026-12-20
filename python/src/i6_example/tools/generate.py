"""``generate``: rebuild ``python/generated/`` from the Smithy model snapshot.

1. Download and verify the pinned smithy-python generator source (see
   ``smithy_source``).
2. Run ``:python:smithyBuild`` in ``model/`` with the Gradle wrapper, including
   that source as a Gradle build and pinning the tools the generator shells out to:

   * ``pandoc`` converts every documentation trait. The one from the locked
     ``pypandoc-binary`` package goes first on ``PATH``.
   * ``python3`` is probed for ``ruff`` (which then formats the output) and
     ``pyright`` (which then type-checks it). This environment's interpreter goes
     first on ``PATH``, so the locked ruff formats and pyright is never found.

3. Replace each ``python/generated/<projection>/`` with the plugin output, then
   print a digest of the tree so that two runs can be compared.
"""

from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

from i6_example.tools import paths
from i6_example.tools.paths import CODEGEN_DIR, GENERATED_DIR, MODEL_DIR, PROJECTIONS_DIR
from i6_example.tools.smithy_source import SourceError, ensure_source

PLUGIN = "python-client-codegen"
INIT_SCRIPT = MODEL_DIR / "gradle" / "smithy-python-toolchain.init.gradle.kts"
IS_WINDOWS = os.name == "nt"


class GenerateError(Exception):
    """A generation step failed; the message says which."""


def gradle_wrapper(model_dir: Path = MODEL_DIR) -> Path:
    """Return the Gradle wrapper script for this OS."""
    return model_dir / ("gradlew.bat" if IS_WINDOWS else "gradlew")


def projections(codegen_dir: Path = CODEGEN_DIR) -> list[str]:
    """Return the projection names declared in ``smithy-build.json``."""
    config = json.loads((codegen_dir / "smithy-build.json").read_text(encoding="utf-8"))
    return sorted(config["projections"])


def pandoc_dir() -> Path:
    """Return the directory holding the ``pandoc`` binary of ``pypandoc-binary``."""
    spec = importlib.util.find_spec("pypandoc")
    locations = spec.submodule_search_locations if spec else None
    if not locations:
        msg = "pypandoc-binary is not installed; run `uv sync` in python/"
        raise GenerateError(msg)
    files = Path(locations[0]) / "files"
    if not any((files / name).is_file() for name in ("pandoc", "pandoc.exe")):
        msg = f"no pandoc binary in {files}"
        raise GenerateError(msg)
    return files


def python3_dir() -> Path:
    """Return a directory whose ``python3`` is this environment's interpreter.

    The generator runs ``python3 ...`` through ``sh -c`` or ``cmd.exe /c``. A uv
    environment has a ``python3`` next to ``python`` on POSIX but not on Windows,
    where a one-line ``python3.cmd`` forwarding to it is written instead.
    """
    if not IS_WINDOWS:
        return Path(sys.executable).parent
    shim_dir = paths.SOURCE_CACHE_DIR / "bin"
    shim_dir.mkdir(parents=True, exist_ok=True)
    (shim_dir / "python3.cmd").write_text(f'@"{sys.executable}" %*\r\n', encoding="utf-8")
    return shim_dir


def generator_env() -> dict[str, str]:
    """Return the environment for the Gradle build (and so for the generator)."""
    env = dict(os.environ)
    path = os.pathsep.join([str(pandoc_dir()), str(python3_dir()), env.get("PATH", "")])
    env["PATH"] = path
    # The generator runs ruff in the output directory; keep it from writing a cache there.
    env["RUFF_NO_CACHE"] = "true"
    return env


def gradle_command(source: Path) -> list[str]:
    """Return the Gradle invocation that runs the Python plugin."""
    return [
        str(gradle_wrapper()),
        "-p",
        str(MODEL_DIR),
        "--init-script",
        str(INIT_SCRIPT),
        f"-PsmithyPythonCodegen={source / 'codegen'}",
        f":{paths.CODEGEN_PROJECT}:smithyBuild",
        # Always run the generator, even if Gradle considers its inputs unchanged.
        "--rerun",
        "--quiet",
    ]


def run_gradle(source: Path) -> None:
    """Run the model build; raise ``GenerateError`` if it fails."""
    command = gradle_command(source)
    print(f"generate: {' '.join(command)}", flush=True)
    result = subprocess.run(command, cwd=MODEL_DIR, env=generator_env(), check=False)  # noqa: S603
    if result.returncode != 0:
        msg = f"Gradle failed with exit code {result.returncode}"
        raise GenerateError(msg)


def copy_output(names: list[str], generated_dir: Path = GENERATED_DIR) -> None:
    """Replace ``generated_dir`` with the plugin output of every projection."""
    sources = {name: PROJECTIONS_DIR / name / PLUGIN for name in names}
    for name, source in sources.items():
        if not (source / "pyproject.toml").is_file():
            msg = f"projection {name!r} produced no {PLUGIN} output in {source}"
            raise GenerateError(msg)
    if generated_dir.exists():
        shutil.rmtree(generated_dir)
    generated_dir.mkdir(parents=True)
    ignore = shutil.ignore_patterns("__pycache__", ".ruff_cache")
    for name, source in sources.items():
        shutil.copytree(source, generated_dir / name, ignore=ignore)
        print(f"generate: {source} -> {generated_dir / name}")


def tree_digest(root: Path) -> str:
    """Return a SHA-256 over the relative paths and bytes of every file below ``root``."""
    digest = hashlib.sha256()
    for path in sorted(p for p in root.rglob("*") if p.is_file()):
        digest.update(path.relative_to(root).as_posix().encode() + b"\0")
        digest.update(hashlib.sha256(path.read_bytes()).digest())
    return digest.hexdigest()


def main(argv: list[str] | None = None) -> int:
    """Entry point for ``uv run generate``."""
    argparse.ArgumentParser(
        prog="generate",
        description="Regenerate python/generated/ from the model snapshot with smithy-python.",
    ).parse_args(argv)
    try:
        source = ensure_source()
        run_gradle(source)
        copy_output(projections())
    except (SourceError, GenerateError, OSError) as exc:
        print(f"generate: {exc}", file=sys.stderr)
        return 1
    print(f"generate: tree sha256 {tree_digest(GENERATED_DIR)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
