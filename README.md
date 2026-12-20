# i6 API: example clients built from the Smithy model

This repository shows how users work with the i6 API platform when all they have is its
**Smithy model**, which the platform serves at `GET <proxy>/smithy.json` as a Smithy JSON AST.
There are four small command-line clients: Rust, .NET, Node/TypeScript and Python.

| Tier | Who | What the platform ships |
|---|---|---|
| First | Rust users of the platform SDK | A typed SDK crate plus an example app |
| Smithy consumers (this repo) | Any language with a Smithy toolchain | Only the Smithy model (and an OpenAPI document, not used here) |

Every client here is written the way an external user would write it:

- **The only input is the served Smithy model.** It is snapshotted byte for byte in
  [`model/i6-api.smithy.json`](model/i6-api.smithy.json). Nothing here reads the platform's
  source code, its Rust SDK or its OpenAPI document.
- **All types and calls are generated.** Every request/response type, every operation call and
  every error type comes from code produced by official Smithy tooling, version-pinned.
  There are no hand-written DTOs, no hand-coded HTTP paths, and generated code is never edited.
  Generated code is committed so you can read it, and regenerating it leaves no diff.
- **Problems are reported, not patched.** When the model trips up a generator, the client lives
  with it and the problem is listed under [Findings](#findings).

## What the code looks like

Each language has **one example file that reads top to bottom**: create the clients with an
HTTP/2-cleartext transport, call the generated operations, then show a typed error.
The h2c setup lives in one small helper file, and the checks live in a separate small module.

**Rust** ([`rust/i6-example/src/main.rs`](rust/i6-example/src/main.rs), smithy-rs):
```rust
let echo_alpha = i6_echo_alpha::Client::from_conf(
    i6_echo_alpha::Config::builder()
        .behavior_version(BehaviorVersion::latest())
        .endpoint_url(proxy)
        .http_client(H2cHttpClient::default()) // h2c.rs
        .build(),
);
let reply = echo_alpha.echo().message("hello i6 ").repeat(3).send().await?;
match echo_alpha.echo().message("hello i6 ").repeat(0).send().await {
    Err(e) => if let EchoError::BadRequest(bad) = e.into_service_error() { println!("{}: {}", bad.code(), bad.message()) },
    Ok(_) => println!("unexpectedly accepted"),
}
```

**Node / TypeScript** ([`node/src/main.ts`](node/src/main.ts), smithy-typescript):
```ts
const alpha = new EchoAlpha({ endpoint: proxy, requestHandler: new H2cHandler(), maxAttempts: 2 });
const reply = await alpha.echo({ message: "hello i6 ", repeat: 3 });
try {
  await alpha.echo({ message: "hello i6", repeat: 0 });
} catch (err) {
  if (!(err instanceof BadRequest)) throw err;
  console.log(err.code, err.message);
}
```

**Python** ([`python/src/i6_example/main.py`](python/src/i6_example/main.py), smithy-python):
```python
alpha = EchoAlpha(endpoint_uri=proxy, transport=H2cHTTPClient(), retry_strategy=RETRY)
with alpha:
    reply = alpha.echo(EchoInput(message="hello i6 ", repeat=3))
    try:
        alpha.echo(EchoInput(message="hello i6 ", repeat=0))
    except BadRequest as err:
        print(err.code, err.message)
```

**.NET** ([`dotnet/src/I6Example.Cli/Program.cs`](dotnet/src/I6Example.Cli/Program.cs), Smithy → OpenAPI → Kiota):
```csharp
using var http = H2c.CreateHttpClient();
var alpha = new EchoAlpha.EchoAlphaClient(H2c.CreateRequestAdapter(proxy, http));
var reply = await alpha.EchoAlpha.Echo.PostAsync(new EchoAlpha.Models.EchoRequestContent { Message = "hello i6 ", Repeat = 3 });
try { await alpha.EchoAlpha.Echo.PostAsync(new EchoAlpha.Models.EchoRequestContent { Message = "x", Repeat = 0 }); }
catch (EchoAlpha.Models.ClientErrorResponseContent e) { Console.WriteLine($"{e.Code}: {e.MessageEscaped}"); }
```

## Layout

```
model/      the Smithy model snapshot, plus the shared Gradle build that runs the generators
rust/       Rust CLI: smithy-rs client (native Smithy)
node/       Node 24 / TypeScript CLI: smithy-typescript client (native Smithy)
python/     Python 3.13 CLI: smithy-python client (native Smithy, pre-release)
dotnet/     .NET 10 CLI: Smithy → OpenAPI (smithy-openapi) → Kiota  (no official Smithy C# generator)
```

`model/` is a Gradle build (wrapper `gradlew` / `gradlew.bat`, Gradle 9.9.4 with a pinned
checksum). It uses smithy-gradle-plugin 1.5.0 and Smithy CLI 1.75.1, with versions in
[`model/gradle/libs.versions.toml`](model/gradle/libs.versions.toml) and a `gradle.lockfile` per
generator. Each generator is a subproject, `model/codegen/<rust|typescript|python|openapi>/`,
with its own `smithy-build.json`. There is one projection per service (`echo-alpha`, `echo-beta`),
so every language gets **one client per API**, with the short names from that API's namespace
(`EchoInput`, `BadRequest`, …). Running Gradle needs a JDK (17 or newer). You never call it
directly: each language's `generate` step does.

## Generators

| Client | Path | Generator (pinned) | Why |
|---|---|---|---|
| `rust/` | native Smithy | smithy-rs `codegen-client` 0.1.44 (`rust-client-codegen`); runtime aws-smithy-runtime 1.17.1 | The official Rust generator, published on Maven Central. |
| `node/` | native Smithy | smithy-typescript-codegen + smithy-aws-typescript-codegen 0.56.0 (`typescript-client-codegen`); runtime @smithy/core 3.43.3 | The official TypeScript generator. The `aws` module is needed because it hosts the restJson1 protocol generator. |
| `python/` | native Smithy, **pre-release** | smithy-python `python-client-codegen` built from commit `9293f66` (source version 0.7.0); runtime smithy-core 0.15.1, smithy-http 0.12.0, smithy-aws-core 0.18.0 | The official Python generator. It is marked unstable and isn't published, so `generate` downloads the pinned source tarball (checking its SHA-256) and builds it in the same Gradle run. |
| `dotnet/` | **Smithy → OpenAPI** | `smithy-openapi` 1.75.1 → Microsoft Kiota 1.40.0; runtime Microsoft.Kiota.Bundle 2.2.0 | There is **no official Smithy generator for C#**: the smithy-lang organisation has none, and the AWS SDK for .NET doesn't use a public one. Converting with the official `smithy-openapi` plugin and then using a mainstream OpenAPI generator is the supported route. The community project NSmithy (`thomaslaich/smithy-dotnet`, preview) was tried and works, but isn't mainstream; see [`dotnet/README.md`](dotnet/README.md). |

## HTTP/2 cleartext (h2c)

The proxy accepts only HTTP/2 with prior knowledge over plain TCP. An HTTP/1.1 request gets
`505`. The model says so in the protocol trait (`aws.protocols#restJson1` with `http: ["h2c"]`),
but **no generator acts on it**. Every generated client defaults to HTTP/1.1, so each example
plugs in its own transport through the generator's supported hook:

| Client | Default | What the example does (one helper file) |
|---|---|---|
| Rust | aws-smithy-http-client (hyper 1) sends HTTP/1.1. There is no public HTTP/2-only switch: `hyper_builder` is `pub(crate)`, and `build_http` / `build_with_connector_fn` are `#[doc(hidden)]`. | `h2c.rs`: an `HttpClient`/`HttpConnector` implementation over `hyper_util`'s legacy client with `.http2_only(true)`, passed via `Config::builder().http_client(..)`. The generated crates are used with `default-features = false`, so no TLS stack is pulled in. |
| Node | `NodeHttpHandler` sends HTTP/1.1. The generator only switches to `NodeHttp2Handler` when the list contains `"h2"`. | `h2c.ts`: `NodeHttp2Handler`, which does h2c for `http://` endpoints, passed as `requestHandler`. It opens its own sockets so a connect that never completes can be destroyed and the process can exit. |
| Python | urllib3 (sync) and aiohttp speak HTTP/1.1. AWS CRT has no prior-knowledge mode for `http://`. | `h2c.py`: a small transport over `httpx.Client(http1=False, http2=True)` (httpx 0.29.0 + h2 4.4.1), passed as the generated config's `transport`. |
| .NET | `HttpClient` sends HTTP/1.1 to `http://` URLs. | `H2c.cs`: Kiota's handler chain with `DefaultRequestVersion = 2.0` and `RequestVersionExact`. Kiota's retry/redirect handlers rebuild requests without the version, so a last handler forces HTTP/2. |

## Running it

Start the platform. From a checkout of the platform repository, start each process in its own
terminal, all sharing one registry directory:

```sh
cargo run -q -p echo-alpha -- --registry-dir .i6/registry
cargo run -q -p echo-beta -- --registry-dir .i6/registry
cargo run -q -p i6-api-proxy -- --listen 127.0.0.1:8080 --registry-dir .i6/registry
```

Every client supports `i6-example [--proxy URL]`. The default is `$I6_PROXY_URL`, or
`http://127.0.0.1:8080` if that isn't set. The example then:

1. Calls `echo-alpha` `info`, then `echo` with `repeat: 3`. It checks that the message comes back
   three times concatenated, `repeated == 3` and `served_by == "echo-alpha"`.
2. Calls `echo-beta` `info`, then `reverse` on `"Grüße, i6 ✓"` with tags and `uppercase: true`. It
   checks that the text is reversed by Unicode scalar value and then uppercased (`"✓ 6I ,ESSÜRG"`:
   `ß` becomes `SS`), that the tags come back unchanged, that `char_count == 11` and that
   `served_by == "echo-beta"`.
3. Calls `echo` with `repeat: 0`. No generator enforces `@range` on the client side, so the request
   is sent, and the HTTP 400 is caught as the **generated error type**.
4. Prints PASS/FAIL per check and a summary. It exits 0 when everything passed, 1 on a failed
   check or an unreachable proxy (a clean two-line message, no stack trace), and 2 on usage errors.

Every language uses the same three steps, run from its own directory:

| Step | Rust | Node | Python | .NET |
|---|---|---|---|---|
| fetch-model (h2c, writes `model/i6-api.smithy.json` verbatim) | `cargo xtask fetch-model` | `npm run fetch-model` | `uv run fetch-model` | `dotnet run --project tools/FetchModel` |
| generate | `cargo xtask generate` | `npm run generate` | `uv run generate` | `dotnet run --project tools/Generate` |
| run | `cargo run` | `npm run build && npm start` | `uv run i6-example` | `dotnet run --project src/I6Example.Cli` |

All four fetch steps write byte-identical files: the response body, unchanged. The platform
serves compact JSON, so the snapshot is a single line. The per-API documents
(`<proxy>/<name>/smithy.json`) aren't used, because the combined model already contains every
service, and one projection per service yields the same per-API clients. Each language README has
the lint, type-check and test commands.

## Verification (last run)

Against a live platform: fetch-model, generate, then lint/type-check, unit tests and the CLI, with
a platform-down run for each language.

| | Lint / type-check | Unit tests | Live run | Platform down (`--proxy http://127.0.0.1:1`) |
|---|---|---|---|---|
| Rust | `cargo fmt --check`, `cargo clippy --workspace --all-targets -- -D warnings` (pedantic) clean | 18 passed | All 5 checks passed, exit 0 | exit 1, about 1 s |
| Node | `tsc --noEmit` (strict, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), Biome clean | 19 passed | All 13 checks passed, exit 0 | exit 1 |
| Python | ruff, `ruff format --check`, `mypy --strict` clean | 24 passed | All 5 checks passed, exit 0 | exit 1 |
| .NET | build with 0 warnings (`TreatWarningsAsErrors`, `AnalysisLevel` latest-all), `dotnet format --verify-no-changes` | 39 passed | All 12 checks passed, exit 0 | exit 1 |

After all four fetch and generate steps had run again, the repository tree was byte-identical to
the tree before.

## Findings

### Caused by the served model

1. **Two error shapes share each status code.** `i6#BadRequest` and `i6#ClientError` are both
   `@httpError(400)`, and `i6#InternalError` and `i6#ServerError` are both `500`.
   - Native restJson1 clients aren't affected, because they dispatch on `x-amzn-errortype`. All three
     raise `BadRequest`.
   - The Smithy → OpenAPI path loses information. By default `smithy-openapi` silently keeps one
     shape per status, without a warning. So the .NET client never sees a `BadRequest` type, and
     every 400 is raised as `ClientErrorResponseContent`; the example prints the header to show
     which error it really was.
   - With `onErrorStatusConflict: "oneOf"`, Kiota drops the 400 and 500 mappings altogether:
     ```
     OpenAPI warning: #/ - The schema Echo400ErrorResponseContent is a polymorphic type but does not define a discriminator. This will result in serialization errors.
     warn: Kiota.Builder.KiotaBuilder[15504111]
           Could not create error type for 400 in Echo
     ```
   - Possible fix: give `ClientError`/`ServerError` status codes that no other error uses, or
     drop them, since the header already carries the real error name.
2. **Error type falls back to the body.** If a response lacks `x-amzn-errortype`, restJson1
   clients take the error type from the body's `code` field. The platform's `code` values are
   snake_case (`bad_request`), so they never match a shape name and decode as an unhandled error.
   Every modeled error carries the header today. Only the proxy's own HTTP/1 `505` doesn't, and that
   one is expected to be unhandled.

Everything else in the model works as intended. It validates cleanly under every generator. All
four clients generate without model-related warnings, every operation round-trips, and the
modeled errors are typed by every native generator.

### Generator and tooling quirks (not the platform's fault)

- **The `http: ["h2c"]` hint is ignored** by smithy-rs, smithy-typescript and smithy-python, so
  every client needs a custom transport (see the h2c table above).
- **The Smithy Gradle plugin doesn't track model files** listed in `smithy-build.json` `sources` as
  task inputs. `smithyBuild` stayed UP-TO-DATE after the model changed, until the snapshot was
  declared as an input in every `model/codegen/*/build.gradle.kts`.
- **smithy-python** isn't published, and its build needs exactly a Java 17 toolchain. The
  repository provisions one through [`model/gradle/smithy-python-toolchain.init.gradle.kts`](model/gradle/smithy-python-toolchain.init.gradle.kts).
  Its output depends on the `ruff`/`pandoc` it finds on `PATH`; `generate` pins both. The
  generated config's `http_request_config` never reaches the transport.
- **smithy-typescript** behaves like an AWS SDK for a non-AWS service:
  - It sends `x-amz-user-agent`/`amz-sdk-*` headers.
  - It reads `AWS_*` settings.
  - It warns `` No `aws.api#service` trait found `` about ten times per build.
  - Its generated `build` script uses yarn and quoting that breaks under cmd.exe.
- **smithy-rs** output isn't rustfmt-clean (251 hunks) or clippy-clean (9 default warnings), so the
  crates stay outside the workspace. Required and defaulted inputs are all `Option`.
- **Kiota:**
  - It warns about the missing `servers` entry on every run. smithy-openapi emits none, so the URL
    is set in code.
  - Calls are path-shaped (`alpha.EchoAlpha.Echo.PostAsync`), not operation-shaped.
  - The error's `message` member becomes `MessageEscaped`.
  - Exhausted retries throw `AggregateException` instead of the typed error, so retries are off.
- **Constraint traits aren't enforced client-side:** no generator checks `@range` or `@length`.
  That is why `repeat: 0` reaches the server; this is standard Smithy client behaviour.

Each language README has the full details and the exact tool output.

## License

MIT, see [LICENSE](LICENSE).
