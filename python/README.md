# Python example: i6 API via smithy-python

Calls `echo-alpha` and `echo-beta` through the i6 proxy with clients that
[smithy-python](https://github.com/smithy-lang/smithy-python) generated from the
platform's Smithy model. The whole example is
[`src/i6_example/main.py`](src/i6_example/main.py); this is its core:

```python
from i6_echo_alpha.client import EchoAlpha
from i6_echo_alpha.models import BadRequest, EchoInput
from i6_echo_beta.client import EchoBeta
from i6_echo_beta.models import ReverseInput
from smithy_core.retries import RetryStrategyOptions

from i6_example.h2c import H2cHTTPClient  # HTTP/2 cleartext, prior knowledge

RETRY = RetryStrategyOptions(retry_mode="standard", max_attempts=2)
alpha = EchoAlpha(endpoint_uri=proxy, transport=H2cHTTPClient(), retry_strategy=RETRY)
beta = EchoBeta(endpoint_uri=proxy, transport=H2cHTTPClient(), retry_strategy=RETRY)
with alpha, beta:
    reply = alpha.echo(EchoInput(message="hello i6 ", repeat=3))
    print(reply.message, reply.repeated, reply.served_by)

    result = beta.reverse(ReverseInput(text="Grüße, i6 ✓", tags=["demo"], uppercase=True))
    print(result.reversed, result.char_count)

    try:
        alpha.echo(EchoInput(message="hello i6 ", repeat=0))
    except BadRequest as err:  # the generated error class
        print(err.response_metadata.http_status_code, err.code, err.message)
```

Each call in `main.py` is followed by one line that checks it, for example
`check("echo-alpha echo", checks.echo("hello i6 ", 3, reply))`. The rules are pure
functions in [`checks.py`](src/i6_example/checks.py).

## Layout

| Path | What |
| --- | --- |
| `src/i6_example/main.py` | The example (`i6-example`), top to bottom. |
| `src/i6_example/h2c.py` | The h2c transport for the generated clients, `--proxy` handling, and spotting an unreachable proxy. |
| `src/i6_example/checks.py` | Pure verification functions, plus the PASS/FAIL printer. |
| `src/i6_example/tools/` | Developer tooling: `fetch-model`, `generate` (plus the generator source download). |
| `generated/echo-alpha/`, `generated/echo-beta/` | **Generated, do not edit.** The `python-client-codegen` output, copied as-is by `generate`; uv workspace members (packages `i6_echo_alpha`, `i6_echo_beta`). |
| `tests/` | pytest: checks, options, and end to end against an in-process h2c-only server. |
| `.smithy-python/` | Downloaded generator source (git-ignored). |

## Generator path: native Smithy (pre-release smithy-python)

The clients come straight from the Smithy model through smithy-python's own Java
code generator, `software.amazon.smithy.python.codegen:core` (the
`python-client-codegen` build plugin). It's the official Smithy generator for
Python, and it maps restJson1 directly, including typed errors via
`x-amzn-errortype`, so no OpenAPI conversion is involved.

It's **pre-release**. The generator isn't on Maven Central yet, and its README
says to build it from source. `uv run generate` handles that:

1. It downloads `smithy-lang/smithy-python` at commit
   `9293f66b1a4fc83833f0729acdda82ad1d3e82e2` (source tree version 0.7.0) from
   `https://github.com/smithy-lang/smithy-python/archive/<commit>.tar.gz`, checks
   SHA-256 `3a09561b5ad9513c0047b10cb977815315417edf982e827e74ceb5444a30ff9f`,
   and unpacks it into `.smithy-python/`.
2. It runs the model build with the Gradle wrapper (`gradlew`, or `gradlew.bat` on
   Windows):
   `model/gradlew -p model --init-script model/gradle/smithy-python-toolchain.init.gradle.kts -PsmithyPythonCodegen=<source>/codegen :python:smithyBuild --rerun --quiet`.
   `model/settings.gradle.kts` includes `<source>/codegen` as a Gradle included
   build only when that property is set. The smithy-python build requires exactly
   Java 17, so the init script applies the foojay toolchain resolver, and Gradle
   downloads a JDK 17 if none is installed. Any JDK can run Gradle itself.
3. It replaces `generated/<projection>/` with
   `model/codegen/python/build/smithyprojections/python/<projection>/python-client-codegen/`
   for each projection in `model/codegen/python/smithy-build.json`, then prints
   a SHA-256 of the tree.

### Tools the generator shells out to (pinned)

The generator runs external programs, and their versions affect the output:

* **pandoc** converts every `documentation` trait into docstrings.
  `generate` puts the pandoc from the locked `pypandoc-binary==1.17` (pandoc 3.9)
  first on `PATH`. With the current model, Debian's pandoc 3.1.11.1 produced
  identical bytes, but pinning it keeps it that way.
* **`python3` + ruff/pyright**: after generating, it runs `python3 --version`.
  If `python3 -m ruff` works, it runs `ruff check --fix` and `ruff format` on the
  output. If `python3 -m pyright` works, it type-checks the output. So the output
  depended on whatever `python3` happened to be on `PATH`. Without ruff, every
  `.py`/`.pyi` file came out formatted differently. `generate` therefore puts this
  project's environment first on `PATH`. On Windows it writes a one-line
  `python3.cmd` shim into `.smithy-python/bin/`. That way the locked
  `ruff==0.17.8` formats, and pyright, which isn't installed, is skipped.
  `RUFF_NO_CACHE=true` stops ruff from writing a cache into the output.

## Versions

| What | Version |
| --- | --- |
| Python | 3.13 (`.python-version`; `requires-python >=3.13`) |
| uv | 0.12.23 (`uv_build==0.12.23` backend; `uv.lock` committed) |
| smithy-python generator | source commit `9293f66b…` (declares 0.7.0) |
| Smithy CLI / smithy-gradle-plugin / Gradle | 1.75.1 / 1.5.0 / 9.9.4 (shared `model/` build) |
| JDK for the generator build | 17 (foojay-provisioned; Temurin 17.0.21 here) |
| Runtime: smithy-core / smithy-http / smithy-aws-core / smithy-json | 0.15.1 / 0.12.0 / 0.18.0 / 0.9.0 |
| httpx / h2 / httpcore | 0.29.0 / 4.4.1 / 1.0.9 |
| hatchling (builds the generated packages) | 1.33.0 (`build-constraint-dependencies`) |
| Dev: ruff / mypy / pytest / pypandoc-binary | 0.17.8 / 2.5.0 / 9.2.0 / 1.17 (pandoc 3.9) |

The generated `pyproject.toml` files ask for `smithy_core~=0.15.0`,
`smithy_http[aiohttp, urllib3]~=0.12.0` and `smithy_aws_core[json]~=0.18.0`, all
from PyPI. `uv.lock` pins the exact versions.

## Commands

Run everything from `python/`. `uv` installs Python 3.13 and all dependencies on
first use. `generate` also needs Java (any version that can run Gradle 9.9.4)
and network access for the source archive and the JDK 17 download.

```sh
uv run fetch-model [--proxy URL]   # GET <proxy>/smithy.json -> ../model/i6-api.smithy.json (verbatim bytes)
uv run generate                    # rebuild generated/ (prints "generate: tree sha256 ...")
uv sync                            # build: install the project and the generated packages
uv run ruff check                  # lint (generated/ excluded)
uv run ruff format --check
uv run mypy                        # mypy --strict on src/ and tests/
uv run pytest                      # unit + in-process h2c tests
uv run i6-example [--proxy URL]    # run the example; default $I6_PROXY_URL, else http://127.0.0.1:8080
```

Exit codes: `0` means every check passed. `1` means a check failed, something
unexpected went wrong, or the proxy was unreachable. `2` means a usage error,
including a `--proxy` that isn't `http://HOST[:PORT]`.

The workspace members in `pyproject.toml` (`generated/echo-alpha`,
`generated/echo-beta`) follow the projection names. If a projection is added or
renamed, update them and run `uv lock`.

## h2c: what the default does, and what this example does

The proxy accepts only HTTP/2 over cleartext with prior knowledge. No built-in
smithy-python transport can speak that:

* The default sync transport, `Urllib3HTTPClient`, speaks HTTP/1.1. Every call
  fails with an untyped `smithy_core.exceptions.CallError`:
  `Unknown error for operation i6.echo_alpha#Info - status: 505 - reason: 505`
  (`http_status_code=505, error_code='http_version_not_supported'`).
* The default async transport, `AIOHTTPClient`, also speaks only HTTP/1.1.
* `AWSCRTHTTPClient` (extra `awscrt`) negotiates HTTP/2 only through TLS ALPN.
  For `http://` it opens an HTTP/1.1 connection. Against an h2c-only server,
  `force_http_2=False` fails with
  `2058 (AWS_ERROR_HTTP_CONNECTION_CLOSED): The connection has closed or is closing.`
  and `force_http_2=True` fails with
  `AWS_ERROR_INVALID_STATE: An invalid state was encountered.`
  (checked with awscrt 0.38.3).
* The model's `aws.protocols#restJson1` trait says `"http": ["h2c"]`, but the
  generator ignores it. The generated `Config` still defaults to urllib3.

The supported hook is the generated `Config`'s `transport` field. It takes any
object that implements `smithy_http.interfaces.HTTPClient`: `TIMEOUT_EXCEPTIONS`
plus `send(request, *, request_config=None)`. `h2c.H2cHTTPClient` (about 50
lines) implements it with `httpx.Client(http1=False, http2=True)`, which needs
`h2`. It copies the request's header fields, sends the body, and wraps the reply
in `smithy_http.HTTPResponse`. It also sends `Accept-Encoding: identity`, so
httpx doesn't negotiate and silently decode gzip behind smithy's back.

The example uses the **sync** clients (`EchoAlpha`, `EchoBeta`). Their `transport`
accepts a custom sync HTTP client just like the `aio` clients do, so there's no
reason for asyncio in a sequential CLI. The same adapter over `httpx.AsyncClient`
would serve `AsyncEchoAlpha`.

## Failing fast when the platform is down

* Timeouts live in the transport: `H2cHTTPClient(connect_timeout=2.0,
  read_timeout=3.0)`, the same as `Urllib3HTTPClientConfig` does for urllib3.
  The generated `Config.http_request_config` (`read_timeout`) looks like the
  place for this, but the 0.15.1 runtime never passes it to the transport (see
  findings).
* Retries use the generated `Config`'s `retry_strategy`:
  `RetryStrategyOptions(retry_mode="standard", max_attempts=2)`. A timeout
  becomes the retryable `ClientTimeoutError`, because the transport lists
  `httpx.TimeoutException` in `TIMEOUT_EXCEPTIONS`, and is tried once more. A
  refused connection isn't retryable, so it fails at once.
* Worst cases: a refused connection takes about 0.5 s, including interpreter
  start-up. A server that accepts and never answers takes about 2 × 3 s.
* The pipeline wraps transport failures in `SmithyError`.
  `h2c.unreachable_reason` follows the `__cause__` chain to an
  `httpx.TransportError` or `ClientTimeoutError`, and the CLI prints two lines:

```text
i6-example: cannot reach the i6 proxy at http://127.0.0.1:1 (ConnectError: [Errno 111] Connection refused).
Is the platform running? Set --proxy or I6_PROXY_URL.
```

## Typed errors

Every operation lists the model's error shapes. restJson1 picks the class from
the `x-amzn-errortype` response header, so `repeat: 0` raises
`i6_echo_alpha.models.BadRequest`, a subclass of the generated `ServiceError`
and of `smithy_core.exceptions.ModeledError`. The client doesn't check `@range`
itself, so the request does reach the platform, which answers HTTP 400. The
error's `code` member is a dataclass field. Its `message` member becomes the
exception's `message` (inherited from `CallError`). The status is in
`err.response_metadata.http_status_code`. Live output:

```text
echo-alpha echo repeat=0: BadRequest (HTTP 400) bad_request: invalid request body at `repeat`: must be at least 1, got 0
PASS  typed error BadRequest
```

## Verification rules

* `echo`: the message comes back `repeat` times with no separator,
  `repeated == repeat`, and `served_by == "echo-alpha"`.
* `reverse`: the expected value is `text[::-1].upper()`. A Python `str` is a
  sequence of Unicode scalar values, so this reverses scalar values first, then
  applies Python's full Unicode uppercasing. Uppercasing can change the length
  (`ß` → `SS`): `"Grüße, i6 ✓"` gives `"✓ 6I ,ESSÜRG"` (12 scalar values), but
  `char_count` must be 11, the input's scalar-value count. Tags must come back
  unchanged, and `served_by == "echo-beta"`.
* `info`: `name` is the API's name and `version` is non-empty.
* The typed error: HTTP 400, `code == "bad_request"`, and a non-empty message.

## Tests

`uv run pytest` runs 24 tests in about 1 s:

* `test_checks.py`: the verification rules, including scalar-value reversal,
  `ß` → `SS`, and emoji.
* `test_options.py`: `--proxy`, `I6_PROXY_URL`, usage errors (exit code 2),
  unreachable detection, model validation, and the Gradle command.
* `test_h2c.py`: end to end against `tests/h2c_server.py`, a ~120-line h2c-only
  server built on `h2` that drops connections that don't start with the HTTP/2
  preface. It covers:
  * the full example against a fake platform (exit 0, typed `BadRequest`)
  * the default urllib3 transport failing against it
  * a refused connection failing fast with the two-line message
  * a silent server timing out and being retried exactly once
  * `fetch-model` writing the served bytes verbatim

The generated packages' own `tests/` directories need `smithy_test` and aren't run.

## Findings

### (a) Problems caused by the served model

None. The live `smithy.json` (12480 bytes) validates (`SUCCESS: Validated 809
shapes`) and generates without model-related warnings. All 5 live checks pass.

### (b) Generator / runtime quirks (smithy-python, not the model)

1. **Not published; Java 17 only.** The generator has to be built from source,
   and its Gradle build requires exactly a Java 17 toolchain. This repo handles
   both through `generate`, the included build and the foojay init script.
2. **No h2c, and the protocol's `http` list is ignored.** See the h2c section
   above. The trait's `"http": ["h2c"]` has no effect, and the default transport
   gets `505`. A custom transport is required.
3. **Output depends on the host's `python3`.** The formatter step runs ruff and
   pyright through whatever `python3` is on `PATH`, if it has them. The build log
   shows `[WARNING] Unable to find the pyright package. Skipping type checking.`
   for each projection. `generate` pins this as described above.
4. **Dead verification step.** `PythonFormatter` means to run `python3 <file>`
   for each generated `.py` file. It tests `file.getFileName().endsWith(".py")`
   on a `java.nio.file.Path`, which compares whole path elements, so it never
   matches and the step never runs. That's harmless here: run directly,
   `client.py` would fail on its imports.
5. **`http_request_config` is never used.** The generated `Config` and
   `AsyncConfig` take `http_request_config: HTTPRequestConfiguration` ("Configuration
   for individual HTTP requests"), but smithy-core 0.15.1 calls
   `self.transport.send(request_context.transport_request)` without it. Nothing
   in smithy-core, smithy-http or smithy-aws-core forwards it. Timeouts have to
   be set on the transport.
6. **Runtime models are dynamic.** `models.py` builds its classes at run time
   from the schemas, and the typed surface is in `models.pyi`. That works well
   with `mypy --strict` from the consumer side. Input members are all optional in
   the stub (`message: str | None = ...`), while the `...Dict` TypedDicts mark
   `@required` members as `Required`.
7. **Constraint traits aren't enforced client-side.** `@range(min: 1, max: 100)`
   and `@length` aren't checked before sending. Here that's what lets the
   typed-error demo reach the server.
8. Every generated package also gets a `tests/` directory
   (`test_restjson_protocol.py`, `test_model_conformance.py`, `_typecheck.py`)
   and a `[dependency-groups] test` group that needs `smithy_test~=0.7.0`.

## Determinism

Running `uv run generate` twice gives the same tree digest
(`b4e303feb296c75232bbcc98befa5860e247d958fb06cee5834ee45c54c7d585` for the
current model). Gradle's `--rerun` forces the generator to run every time, and
`generate` deletes and recopies `generated/` each time.
