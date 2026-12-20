# Python example: i6 API via smithy-python

[`main.py`](main.py) is the whole example. It calls `echo-alpha` and `echo-beta`
through the i6 proxy using clients that
[smithy-python](https://github.com/smithy-lang/smithy-python) generated from the
platform's Smithy model (`clients/echo-alpha`, `clients/echo-beta`). Its core:

```python
class H2cTransport:
    """HTTP/2 cleartext with prior knowledge, the only protocol the i6 proxy speaks."""

    TIMEOUT_EXCEPTIONS = (httpx.TimeoutException,)  # retried as ClientTimeoutError

    def __init__(self):
        self.client = httpx.Client(http1=False, http2=True, timeout=httpx.Timeout(3.0, connect=2.0),
                                   headers={"Accept-Encoding": "identity"})

    def send(self, request, *, request_config=None):
        headers = [pair for field in request.fields.get_by_type("header") for pair in field.as_tuples()]
        response = self.client.request(request.method, request.destination.build(),
                                       headers=headers, content=request.consume_body())
        fields = tuples_to_fields(response.headers.multi_items())
        return HTTPResponse(status=response.status_code, fields=fields, body=response.content)

    def close(self):
        self.client.close()

retry = RetryStrategyOptions(retry_mode="standard", max_attempts=2)
alpha = EchoAlpha(endpoint_uri=proxy, transport=H2cTransport(), retry_strategy=retry)
beta = EchoBeta(endpoint_uri=proxy, transport=H2cTransport(), retry_strategy=retry)
with alpha, beta:
    reply = alpha.echo(EchoInput(message="hello i6 ", repeat=3))
    result = beta.reverse(ReverseInput(text="Grüße, i6 ✓", tags=["demo"], uppercase=True))
    try:
        alpha.echo(EchoInput(message="hello i6 ", repeat=0))
    except BadRequest as err:  # generated error class, HTTP 400
        print(err.response_metadata.http_status_code, err.code, err.message)
```

The full file also reads `--proxy URL`, verifies each reply in one line, and
prints `PASS`/`FAIL` per check plus a summary.

## Use it in your own project

1. Copy `main.py` and the generated packages, `clients/echo-alpha` and
   `clients/echo-beta`, into your project.
2. Add them as dependencies (Python ≥ 3.13):

   ```sh
   uv add ./clients/echo-alpha ./clients/echo-beta "httpx[http2]==0.29.0"
   ```

   When the directories are inside the project, uv makes them workspace members.
   The resulting `pyproject.toml` is this directory's:

   ```toml
   dependencies = ["httpx[http2]==0.29.0", "i6-echo-alpha", "i6-echo-beta"]

   [tool.uv.workspace]
   members = ["clients/echo-alpha", "clients/echo-beta"]

   [tool.uv.sources]
   i6-echo-alpha = { workspace = true }
   i6-echo-beta = { workspace = true }
   ```

   With pip, use `pip install ./clients/echo-alpha ./clients/echo-beta "httpx[http2]"`.
   The generated packages pull in `smithy-core`, `smithy-http` and
   `smithy-aws-core` from PyPI. `h2` comes with the `httpx[http2]` extra.

## Run

```sh
uv run main.py                               # http://127.0.0.1:8080, or $I6_PROXY_URL if set
uv run main.py --proxy http://127.0.0.1:18612
```

Exit codes:

* `0`: all 5 checks passed.
* `1`: a check failed, or a call failed (platform down, timeout, unexpected response).
* `2`: bad arguments.

Live output:

```text
PASS  echo-alpha info: echo-alpha 0.1.0
PASS  echo: 'hello i6 hello i6 hello i6 ' x3
PASS  echo-beta info: echo-beta 0.1.0
PASS  reverse: '✓ 6I ,ESSÜRG' char_count=11
PASS  typed error: BadRequest HTTP 400 bad_request: invalid request body at `repeat`: must be at least 1, got 0
All 5 checks passed.
```

Platform down (`--proxy http://127.0.0.1:1`, exit 1, about 0.5 s):

```text
error: calling the i6 proxy at http://127.0.0.1:1 failed: [Errno 111] Connection refused
Is the platform running? Pass --proxy URL or set I6_PROXY_URL.
```

The reverse check expects `text[::-1].upper()`. That reverses by Unicode scalar
values, then applies full Unicode uppercasing, so `ß` becomes `SS`: `"✓ 6I ,ESSÜRG"`.
It also expects `char_count == len(text)`, the input's scalar-value count, which is 11.

## Regenerate the clients / refresh the model

The tooling lives outside this directory, in [`../tools/python`](../tools/python/README.md):

```sh
cd ../tools/python
uv run fetch_model.py --proxy http://127.0.0.1:18612   # -> model/i6-api.smithy.json, byte for byte
uv run generate.py                                     # -> python/clients/ (needs Java + network)
```

## Generator

The generator is smithy-python's native Smithy generator,
`software.amazon.smithy.python.codegen:core` (plugin `python-client-codegen`). It's
pre-release: it's not on Maven Central, so `generate.py` builds it from a pinned
source commit (`9293f66b…`, version 0.7.0). It's the official Smithy generator for
Python, and it maps restJson1 errors to typed exceptions using the
`x-amzn-errortype` header. The tools README covers the details.

Versions are locked in `uv.lock`: smithy-core 0.15.1, smithy-http 0.12.0,
smithy-aws-core 0.18.0, smithy-json 0.9.0, httpx 0.29.0 and h2 4.4.1.

## h2c note

The proxy accepts only HTTP/2 cleartext with prior knowledge. None of
smithy-python's own transports can do that:

* The sync default, `Urllib3HTTPClient`, gets an untyped `CallError`:
  `Unknown error for operation i6.echo_alpha#Info - status: 505 - reason: 505`.
* The async default, `AIOHTTPClient`, also speaks only HTTP/1.1.
* `AWSCRTHTTPClient` negotiates HTTP/2 only through TLS ALPN. For `http://` it
  sends HTTP/1.1. Against an h2c-only server, `force_http_2=True` fails with
  `AWS_ERROR_INVALID_STATE`.

The generated `Config` has a `transport` hook that takes any object with
`TIMEOUT_EXCEPTIONS`, `send()` and `close()`. `main.py` passes a small httpx
adapter with `http1=False, http2=True`. The example uses the sync clients, because
the async ones need the same adapter and only add asyncio.

Timeouts are set on that transport (2 s connect, 3 s read). Retries are capped
through the generated config's `retry_strategy` at 2 attempts. A refused
connection isn't retried. A silent server fails after about 6 s.

## Findings

**Caused by the served model:** none. The model validates (809 shapes) and
generates without warnings, and all live checks pass.

**smithy-python quirks:**

1. The generator isn't published, and its build requires exactly a Java 17
   toolchain.
2. The restJson1 trait's `"http": ["h2c"]` is ignored. The default transport is
   still HTTP/1.1, so a custom transport is required (see above).
3. The output depends on the host's `python3`: the generator runs `ruff` and
   `pyright` if `python3 -m …` finds them. It logs
   `[WARNING] Unable to find the pyright package. Skipping type checking.`
   Without ruff, every file came out formatted differently. The tooling pins
   this, along with pandoc.
4. Its per-file `python3 <file>` check never runs. It tests
   `Path.endsWith(".py")`, which compares whole path elements.
5. The generated `Config.http_request_config` (read timeout) is never passed to
   the transport by smithy-core 0.15.1.
6. `@range`/`@length` aren't enforced client-side, so `repeat: 0` reaches the
   server, and the server's 400 comes back as the generated `BadRequest`. The
   error's `message` member becomes the exception's `message`.
7. Models are built at runtime (`models.py`), with types in `models.pyi`. Each
   package also gets a `tests/` directory that needs `smithy_test`.
