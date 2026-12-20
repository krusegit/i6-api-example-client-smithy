"""Locations inside the repository checkout.

``fetch-model`` and ``generate`` are developer tools that run from a source
checkout (``uv sync`` installs this project in editable mode), so paths are
resolved relative to this file: ``python/src/i6_example/tools/paths.py``.
"""

from __future__ import annotations

from pathlib import Path

PYTHON_DIR = Path(__file__).resolve().parents[3]
REPO_DIR = PYTHON_DIR.parent
MODEL_DIR = REPO_DIR / "model"
MODEL_PATH = MODEL_DIR / "i6-api.smithy.json"
CODEGEN_PROJECT = "python"
CODEGEN_DIR = MODEL_DIR / "codegen" / CODEGEN_PROJECT
PROJECTIONS_DIR = CODEGEN_DIR / "build" / "smithyprojections" / CODEGEN_PROJECT
GENERATED_DIR = PYTHON_DIR / "generated"
# Downloaded smithy-python source; ignored by git (see python/.gitignore).
SOURCE_CACHE_DIR = PYTHON_DIR / ".smithy-python"
