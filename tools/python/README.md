# tools/python: fetch-model and generate for the Python example

This is a uv project of its own. Run the commands from this directory:

```sh
uv run fetch_model.py [BASE_URL]   # GET <base>/smithy.json -> ../../model/i6-api.smithy.json
uv run generate.py                 # ../../model -> ../../python/clients/<projection>/
```

`fetch_model.py` takes its base URL from the first argument, then
`$I6_BASE_URL`, then `https://localhost:8443`. It uses the standard library's
`urllib.request` (HTTP/1.1, over TLS or cleartext), requires HTTP 200 and a JSON
object with a top-level `"smithy"` key, and writes the body byte for byte. A
private CA is trusted through `SSL_CERT_FILE`, which Python's default SSL
context reads via OpenSSL (`REQUESTS_CA_BUNDLE` is a `requests` setting and is
ignored):

```sh
SSL_CERT_FILE=/tmp/i6-live-tls/ca.pem uv run fetch_model.py https://localhost:38445
```

Against `https://localhost:38445` and `http://127.0.0.1:38445` it writes the
same 24493 bytes that are committed, so `git diff model/` stays empty.

`generate.py` needs Java (any version that runs Gradle 9.9.4) and network access
on its first run. It does three things:

1. **Downloads the generator source.** smithy-python's Java code generator isn't
   on Maven Central, so the script downloads
   `https://github.com/smithy-lang/smithy-python/archive/9293f66b1a4fc83833f0729acdda82ad1d3e82e2.tar.gz`
   and checks its SHA-256
   (`3a09561b5ad9513c0047b10cb977815315417edf982e827e74ceb5444a30ff9f`). It unpacks
   the archive into `build/`, which git ignores.
2. **Runs the model build.**

   ```sh
   ../../model/gradlew -p ../../model --init-script gradle/smithy-python-toolchain.init.gradle.kts \
     -PsmithyPythonCodegen=<source>/codegen :python:smithyBuild --rerun --quiet
   ```

   On Windows it runs `gradlew.bat` instead. The `-PsmithyPythonCodegen` property
   makes `model/settings.gradle.kts` include the source as a Gradle build. Its
   build requires exactly Java 17, so the init script lets Gradle download a JDK 17.
3. **Copies the output.** It replaces `python/clients/<projection>/` with the
   `python-client-codegen` output and prints a SHA-256 of the tree, so two runs
   can be compared.

The generator shells out to two tools that affect its output, so both are pinned
by `uv.lock` and put first on the generator's `PATH`:

* **pandoc** (`pypandoc-binary==1.17`, pandoc 3.9) converts documentation traits.
* **`python3`** is this environment's interpreter. The generator formats its
  output with `python3 -m ruff` (here `ruff==0.17.8`). It would also type-check
  with pyright, but pyright isn't installed, so that step is skipped. On Windows
  a `python3.cmd` shim in `build/bin/` stands in for `python3`.
  `RUFF_NO_CACHE=true` keeps ruff's cache out of the output.

Running it twice gives the same tree: sha256 `b4e303fe…c7d585` for the current model.
