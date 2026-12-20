# i6 API: example clients built from the Smithy model

How to use the i6 API platform when all you have is its **Smithy model** (`GET <proxy>/smithy.json`).
The platform's first tier is a typed Rust SDK. This repository covers everyone else: you generate a
client from the model with official Smithy tooling, then call it.

Each language has **one example file**. Copy it into your project, add the generated client
package, and run it. Every request/response type, operation call and error type comes from
generated code. Nothing is hand-written against the wire format, and generated code is never
edited.

| Language | Example | Client generator |
|---|---|---|
| Rust | [`rust/idiomatic/src/main.rs`](rust/idiomatic/src/main.rs), [`rust/functional/src/main.rs`](rust/functional/src/main.rs) | smithy-rs 0.1.44 (native Smithy) |
| Node / TypeScript | [`node/main.ts`](node/main.ts) | smithy-typescript 0.56.0 (native Smithy) |
| Python | [`python/main.py`](python/main.py) | smithy-python, commit `9293f66` (native Smithy, pre-release) |
| .NET | [`dotnet/example/Program.cs`](dotnet/example/Program.cs) | **Smithy → OpenAPI → Kiota** (smithy-openapi 1.75.1, Kiota 1.40.0) |

There is no official Smithy code generator for C#, so .NET converts the model to OpenAPI with
the official `smithy-openapi` plugin and generates the client with Microsoft Kiota. The
community project NSmithy works but isn't mainstream; see [`dotnet/README.md`](dotnet/README.md).

## The examples in short

The proxy speaks **HTTP/2 over cleartext with prior knowledge only**, and every generated client
defaults to HTTP/1.1. So each example plugs in an h2c transport at the top of the file. Each one
then calls `info` and `echo` on echo-alpha and `info` and `reverse` on echo-beta, checking the
results, and finally sends `echo` with `repeat: 0` to show the **typed error**.

**Rust** (smithy-rs). Two variants share the generated crates: `idiomatic/` is everyday Rust, and
`functional/` is a functional core with an imperative shell and strict lints.
```rust
let echo_alpha = i6_echo_alpha::Client::from_conf(
    i6_echo_alpha::Config::builder()
        .behavior_version(BehaviorVersion::latest())
        .endpoint_url(&proxy)
        .http_client(H2c::new()) // hyper client with http2_only(true), defined in the same file
        .build(),
);
let reply = echo_alpha.echo().message("hello i6 ").repeat(3).send().await?;
match echo_alpha.echo().message("hello i6 ").repeat(0).send().await.expect_err("accepted").into_service_error() {
    EchoError::BadRequest(e) => println!("BadRequest code={} message={:?}", e.code(), e.message()),
    other => panic!("expected EchoError::BadRequest, got {other:?}"),
}
```

**Node / TypeScript** (smithy-typescript):
```ts
const alpha = new EchoAlpha({ endpoint: proxy, requestHandler: new NodeHttp2Handler({ ... }), maxAttempts: 2 });
const echo = await alpha.echo({ message: "hello i6 ", repeat: 3 });
try {
  await alpha.echo({ message: "hello i6", repeat: 0 });
} catch (err) {
  if (!(err instanceof BadRequest)) throw err;
  console.log(err.code, err.message);
}
```

**Python** (smithy-python):
```python
alpha = EchoAlpha(endpoint_uri=proxy, transport=H2cTransport(), retry_strategy=retry)  # httpx, http2=True
with alpha:
    reply = alpha.echo(EchoInput(message="hello i6 ", repeat=3))
    try:
        alpha.echo(EchoInput(message="hello i6 ", repeat=0))
    except BadRequest as err:
        print(err.code, err.message)
```

**.NET** (Smithy → OpenAPI → Kiota):
```csharp
using var http = new HttpClient { DefaultRequestVersion = HttpVersion.Version20,
    DefaultVersionPolicy = HttpVersionPolicy.RequestVersionExact };
var alpha = new EchoAlpha.EchoAlphaClient(new DefaultRequestAdapter(new AnonymousAuthenticationProvider(), httpClient: http) { BaseUrl = proxy });
var echo = await alpha.EchoAlpha.Echo.PostAsync(new() { Message = "hello i6 ", Repeat = 3 });
try { await alpha.EchoAlpha.Echo.PostAsync(new() { Message = "hello i6 ", Repeat = 0 }); }
catch (EchoAlpha.Models.ClientErrorResponseContent e) { Console.WriteLine($"{e.Code}: {e.MessageEscaped}"); }
```

Every example takes `--proxy URL`, falling back to `$I6_PROXY_URL` and then `http://127.0.0.1:8080`.
It exits 0 when all checks pass, and non-zero on a failed check or an unreachable proxy.
Each language README shows the full file and the exact steps to copy it into a project.

## Repository layout

```
model/   i6-api.smithy.json: the served model, byte for byte (compact JSON, one line)
         + the Gradle build that runs the Smithy generators (codegen/<generator>/smithy-build.json)
rust/ node/ python/ dotnet/
         only what your own project would contain: manifest, lockfile, the example file,
         the generated client package(s) under clients/, README
tools/<lang>/
         maintenance tooling: fetch-model (download the model over h2c) and generate
         (run the generator, copy its output into <lang>/clients); kept out of the examples
```

The generators run in a Gradle build (wrapper with a pinned checksum: Gradle 9.9.4,
smithy-gradle-plugin 1.5.0, Smithy CLI 1.75.1, with lockfiles), so `generate` needs a JDK 17+.
smithy-python isn't published; `tools/python` downloads its pinned source and builds it, and
Gradle downloads the Java 17 toolchain that build requires. Running `generate` again leaves no
diff, and all four `fetch-model` implementations write identical bytes.

To run the platform locally, start `echo-alpha`, `echo-beta` and `i6-api-proxy --listen
127.0.0.1:8080` from the platform repository, all with the same `--registry-dir`.

## Findings

### Caused by the served model

1. **Two error shapes share each status code.** `i6#BadRequest` and `i6#ClientError` are both
   `@httpError(400)`, and `i6#InternalError` and `i6#ServerError` are both `500`.
   - Native restJson1 clients (Rust, TypeScript, Python) aren't affected: they dispatch on
     `x-amzn-errortype` and raise `BadRequest`.
   - Smithy → OpenAPI loses the distinction. smithy-openapi silently keeps one shape per status, so
     the .NET client has no `BadRequest` type; every 400 arrives as `ClientErrorResponseContent`,
     and the example prints the header to show which error it really was.
   - With `onErrorStatusConflict: "oneOf"`, Kiota drops the 400 and 500 mappings altogether:
     ```
     OpenAPI warning: #/ - The schema Echo400ErrorResponseContent is a polymorphic type but does not define a discriminator. This will result in serialization errors.
     warn: Kiota.Builder.KiotaBuilder[15504111]
           Could not create error type for 400 in Echo
     ```
   - Fix: give `ClientError`/`ServerError` status codes that no other error uses, or drop them.
2. **The error-type fallback can't match (latent).** Without `x-amzn-errortype`, restJson1 clients
   take the error type from the body's `code`. The platform's codes are snake_case (`bad_request`),
   so they never match a shape name and decode as unhandled errors. Every modeled error carries
   the header today. Only the proxy's HTTP/1 `505` lacks it, and that one is expected.

Otherwise the model validates cleanly in every generator. All operations round-trip, and every
native generator types the modeled errors.

### Generator and tooling quirks (not the platform's fault)

- **`restJson1` `http: ["h2c"]` is ignored** by smithy-rs, smithy-typescript and smithy-python,
  so every example needs its own h2c transport. smithy-typescript only switches to HTTP/2 for `"h2"`.
- **smithy-rs:** the stock HTTP client has no public HTTP/2-only switch, so the examples carry a
  small hyper `HttpClient`. The output isn't rustfmt/clippy-clean, so the generated crates stay
  outside the workspace.
- **smithy-typescript:** for a non-AWS service it still sends `x-amz-user-agent`/`amz-sdk-*`
  headers, reads `AWS_*` settings, and logs `` No `aws.api#service` trait found ``. Node needs the
  sockets destroyed so a hung connect doesn't keep the process alive.
- **smithy-python:**
  - It's unpublished and needs exactly Java 17.
  - Its output depends on the `ruff`/`pandoc` on `PATH`; the tooling pins both.
  - `http_request_config` never reaches the transport.
  - None of its transports does h2c.
- **Kiota:**
  - It warns on every run that there is no `servers` entry.
  - Calls are path-shaped (`alpha.EchoAlpha.Echo.PostAsync`), and `message` becomes `MessageEscaped`.
  - Its retry/redirect middleware rebuilds requests as HTTP/1.1, so the example passes a plain
    `HttpClient`.
- **Smithy Gradle plugin:** model files listed in `smithy-build.json` `sources` aren't task
  inputs, so the snapshot is declared explicitly in `model/codegen/*/build.gradle.kts`.
- **No client-side constraint checks:** no generator checks `@range`/`@length`. That is why
  `repeat: 0` reaches the server, and it is standard for Smithy clients.

## License

MIT, see [LICENSE](LICENSE).
