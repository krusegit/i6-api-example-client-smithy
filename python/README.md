# Python example: i6 API via smithy-python

[`main.py`](main.py) (231 lines) is the whole example. It calls `echo-alpha` and
`echo-beta` through the i6 proxy using clients that
[smithy-python](https://github.com/smithy-lang/smithy-python) generated from the
platform's Smithy model (`clients/echo-alpha`, `clients/echo-beta`). Every input,
output and error type comes from the generated packages. The clients use their
default transport, so there is no HTTP code in the example. Its core:

```python
from i6_echo_alpha.client import EchoAlpha
from i6_echo_alpha.models import EchoInput, EchoStyle, ForbiddenWord, QuotaExceeded
from i6_echo_beta.client import EchoBeta
from i6_echo_beta.models import (Case, CaseStyle, Replace, ResultTooLarge, ReverseStruct,
    TransformInput, TransformUnionCase, TransformUnionReplace, TransformUnionReverse,
    TransformUnionTruncate, Truncate, ValidationError)
from smithy_core.interceptors import Interceptor, RequestContext


class AttemptCounter(Interceptor[Any, Any, Any, Any]):
    """Counts transport attempts, so retries made by the client are visible."""

    def __init__(self) -> None:
        self.attempts = 0

    def read_before_attempt(self, context: RequestContext[Any, Any]) -> None:
        self.attempts += 1


counter = AttemptCounter()
alpha = EchoAlpha(endpoint_uri=base_url, interceptors=[counter])
beta = EchoBeta(endpoint_uri=base_url)
with alpha, beta:
    reply = alpha.echo(EchoInput(message="hello i6"))  # repeat=1, style="plain" by default
    reply = alpha.echo(EchoInput(message="hello i6 ", repeat=2, style=EchoStyle.SHOUT))

    out = beta.transform(TransformInput(text="Hello, i6 world", steps=[
        TransformUnionReverse(ReverseStruct()),
        TransformUnionCase(Case(style=CaseStyle.UPPER)),
        TransformUnionReplace(Replace(from_="O", to="0")),
        TransformUnionTruncate(Truncate(max_chars=8)),
    ]))
    for applied in out.applied:                  # step_index, kind (StepKind), step, output
        print(applied.step_index, applied.kind, applied.output)
    print(out.result, out.stats)                 # DLR0W 6I {'chars_in': 15, ...}

    try:
        alpha.echo(EchoInput(message="top Secret plan"))
    except ForbiddenWord as err:                 # generated error class
        print(err.word)                          # secret
    try:
        alpha.echo(EchoInput(message="trigger:quota"))
    except QuotaExceeded as err:                 # @retryable: raised after 3 attempts
        print(err.retry_after_ms, counter.attempts)
    try:
        seventeen = [TransformUnionReverse(ReverseStruct())] * 17
        beta.transform(TransformInput(text="abc", steps=seventeen))
    except ValidationError as err:               # i6_echo_beta's own ValidationError
        print(err.field, err.reason)             # steps  must have at most 16 items
    try:
        beta.transform(TransformInput(text="x" * 10, steps=[
            TransformUnionReplace(Replace(from_="x", to="y" * 64)),
            TransformUnionReplace(Replace(from_="y", to="z" * 64)),
        ]))
    except ResultTooLarge as err:
        print(err.step_index, err.max_chars)     # 1 10000
```

The full file also checks `ValidationError` for `repeat=0` and for an empty
`replace.from`, and an error the operation doesn't model: with a base URL ending
in `//`, `info` is sent as `GET //echo-alpha/info`, the proxy answers 400
`ValidationError`, and `Info` declares no 400, so the client raises a plain
`smithy_core.exceptions.CallError` (see [Findings](#findings)). It prints
`PASS`/`FAIL` per check and turns a failed call into a one-line error.

## Use it in your own project

1. Copy `main.py` and the generated packages, `clients/echo-alpha` and
   `clients/echo-beta`, into your project.
2. Add them as dependencies (Python ≥ 3.13 for this example; the packages
   themselves need ≥ 3.12):

   ```sh
   uv add ./clients/echo-alpha ./clients/echo-beta
   ```

   When the directories are inside the project, uv makes them workspace members.
   The resulting `pyproject.toml` is this directory's:

   ```toml
   dependencies = ["i6-echo-alpha", "i6-echo-beta"]

   [tool.uv.workspace]
   members = ["clients/echo-alpha", "clients/echo-beta"]

   [tool.uv.sources]
   i6-echo-alpha = { workspace = true }
   i6-echo-beta = { workspace = true }
   ```

   With pip, use `pip install ./clients/echo-alpha ./clients/echo-beta`. The
   generated packages pull in `smithy-core`, `smithy-http[aiohttp,urllib3]`,
   `smithy-aws-core[json]` and `smithy-json` from PyPI, so the default transports
   (urllib3 for the sync client, aiohttp for the async one) need no extra step.
3. If the platform uses a private CA, point OpenSSL's standard variable at it:
   `SSL_CERT_FILE=/path/to/ca.pem`. `REQUESTS_CA_BUNDLE` is a `requests`
   setting and has no effect here (see [Transport](#transport)).

## Run

```sh
uv run main.py                                   # $I6_BASE_URL, else https://localhost:8443
SSL_CERT_FILE=/path/to/ca.pem uv run main.py https://localhost:8443
uv run main.py http://127.0.0.1:8443            # cleartext HTTP/1.1
```

Exit codes:

* `0`: all 12 checks passed.
* `1`: a check failed, an expected error didn't happen, or a call failed
  (platform down, TLS failure, unexpected response).
* `2`: bad arguments.

Live output (`https://localhost:8443` and `http://127.0.0.1:8443` print the same,
except for the retry timing, which is random):

```text
PASS  echo: 'hello i6' x1 style=plain
PASS  echo shout: 'HELLO I6 HELLO I6 ' x2 style=shout
PASS  ForbiddenWord: word=secret
PASS  QuotaExceeded: retry_after_ms=1000 attempts=3 in 97 ms (gaps [10, 81] ms)
PASS  ValidationError: field=repeat reason=must be at least 1, got 0
PASS  transform: 'DLR0W 6I'
      step 0 reverse  -> 'dlrow 6i ,olleH'
      step 1 case     -> 'DLROW 6I ,OLLEH'
      step 2 replace  -> 'DLR0W 6I ,0LLEH'
      step 3 truncate -> 'DLR0W 6I'
PASS  applied: 4 steps, each with kind, step and output
PASS  stats: {'chars_in': 15, 'chars_out': 8, 'steps': 4}
PASS  ValidationError: field=steps reason=must have at most 16 items
PASS  ValidationError: field=steps[1].replace.from reason=must be at least 1 characters long
PASS  ResultTooLarge: step_index=1 max_chars=10000
PASS  unknown error: CallError status=400 code=ValidationError fault=client attempts=1
      message: Unknown error for operation i6.echo_alpha#Info - status: 400 - id: i6.echo_alpha#ValidationError - reason: 400
All 12 checks passed.
```

Platform down (`https://localhost:38499`, exit 1, about 0.4 s):

```text
error: calling i6 at https://localhost:38499 failed: ClientTimeoutError: A timeout error occurred (NewConnectionError: HTTPSConnection(host='localhost', port=38499): Failed to establish a new connection: [Errno 111] Connection refused).
```

Without `SSL_CERT_FILE` against the dev CA (exit 1):

```text
error: calling i6 at https://localhost:8443 failed: SmithyError: [SSL: CERTIFICATE_VERIFY_FAILED] certificate verify failed: unable to get local issuer certificate (_ssl.c:1029)
```

## Regenerate the clients / refresh the model

The tooling lives outside this directory, in [`../tools/python`](../tools/python/README.md):

```sh
cd ../tools/python
uv run fetch_model.py [BASE_URL]   # -> model/i6-api.smithy.json, byte for byte
uv run generate.py                 # -> python/clients/ (needs Java + network)
```

## Generator

The generator is smithy-python's native Smithy generator,
`software.amazon.smithy.python.codegen:core` (plugin `python-client-codegen`). It's
pre-release: it's not on Maven Central, so `generate.py` builds it from a pinned
source commit (`9293f66b…`, version 0.7.0). It generates a sync client
(`i6_echo_alpha.client`) and an asyncio one (`i6_echo_alpha.aio.client`) with
the same models; the example uses the sync one.

Versions are locked in `uv.lock`: smithy-core 0.15.1, smithy-http 0.12.0,
smithy-aws-core 0.18.0, smithy-json 0.9.0, urllib3 2.8.1 and aiohttp 3.14.5.

## Transport

The generated `Config` defaults to smithy-http's `Urllib3HTTPClient` (sync) or
`AIOHTTPClient` (async). Both speak HTTP/1.1 only: over `https://`, urllib3
offers only `http/1.1` in ALPN, and over `http://` it sends plain HTTP/1.1. The
model's `restJson1` `http: ["h2", "http/1.1"]` list is copied into the generated
schema but doesn't select a transport. The proxy serves HTTP/1.1 on the same
port, so nothing needs configuring.

urllib3 builds its TLS context without a CA file, so it calls
`SSLContext.load_default_certs()`, and OpenSSL reads `SSL_CERT_FILE` (and
`SSL_CERT_DIR`). That variable replaces the system trust store for the process,
so the file must contain every CA you need. urllib3 doesn't use `certifi`, and
`REQUESTS_CA_BUNDLE` is ignored.

Default timeouts are 60 s for connect and 60 s for read. A refused connection
surfaces as `ClientTimeoutError`, which is retry-safe, so it is tried 3 times
(with a backoff of a few tens of milliseconds) before failing.

## Findings

* **Typed errors:** one class per error shape, generated per package: alpha has
  `ForbiddenWord` and `QuotaExceeded`; beta has `ResultTooLarge`. The `i6`
  platform errors (`ValidationError` and so on) are generated into each
  package, so `i6_echo_alpha.models.ValidationError` and
  `i6_echo_beta.models.ValidationError` are different classes. Each operation
  has one error per status, and dispatch reads `x-amzn-errortype` anyway.
* **Unknown errors:** an error the operation doesn't declare is raised as
  `smithy_core.exceptions.CallError` itself (not a `ModeledError`, so
  `except ServiceError` misses it; `except CallError` catches both). Its
  `response_metadata` carries `http_status_code=400` and
  `error_code='ValidationError'`, `fault` is `'client'`, `is_retry_safe` is
  `None` (one attempt), and the `message` is the client's own (`Unknown error
  for operation i6.echo_alpha#Info - status: 400 - id:
  i6.echo_alpha#ValidationError - reason: 400`): the body's `field`/`reason`
  aren't parsed. Triggered by a base URL ending in `//`; a single trailing `/`
  is dropped when the path is joined, so `<base>/` requests
  `/echo-alpha/info` and succeeds.
* **@retryable:** honoured. The generated `QuotaExceeded` has
  `is_retry_safe=True`, and the default standard strategy makes 3 attempts.
  Because it isn't `throttling: true`, the backoff is the non-throttling one:
  full jitter on a 50 ms base (over eleven runs, timed by the interceptor:
  gaps of 5–94 ms between attempts, all 3 attempts within 40–150 ms). The
  body's `retry_after_ms` isn't read, and neither is the `Retry-After: 1`
  header the platform sends with it: the only server hint the strategy uses
  is an `x-amz-retry-after` header (milliseconds, parsed in
  `smithy_aws_core.utils.parse_retry_after`), which i6 doesn't send. The
  caught error's `retry_after` is `None`.
* **Enums:** members are typed `str` in the models, and `EchoStyle`, `CaseStyle`
  and `StepKind` are `StrEnum`s with smithy-core's `UnknownEnumMixin`. An
  unknown value received from the server becomes a synthetic member
  (`<StepKind.<smithy-unknown:zap>: 'zap'>`) whose value is the raw string, so
  it still compares equal to `"zap"`. Unknown values are sent unchecked; the
  server answers `ValidationError`.
* **Unions:** one dataclass per variant (`TransformUnionReverse(value=...)` and
  so on) plus `TransformUnionUnknown`. Serializing the unknown variant raises
  `SerializationError`. Received unknown variants become
  `TransformUnionUnknown(tag='unknown')`: the tag is the literal `'unknown'`,
  not the wire key (checked offline with the generated deserializer).
* **Maps:** `stats` is a plain `dict[str, int]`.
* **Defaults:** `repeat` and `style` default to `None` in `EchoInput` and are
  omitted from the request (`{"message":"hello i6"}`); the server applies the
  model's defaults.
* **Constraints:** required members are checked before sending (a missing
  `message` raises `TypeError: Invalid Echo input: missing required member
  'message'`); `@range` and `@length` are not, so `repeat=0`, a
  10001-character message, 17 steps and an empty `replace.from`
  (`@length(min: 1)`) reach the server and come back as `ValidationError`.
* **Generator quirks:** it isn't published and needs exactly Java 17; its output
  depends on the `ruff`/`pandoc` it finds; each package gets a `tests/`
  directory that needs `smithy_test`. See the tools README.
