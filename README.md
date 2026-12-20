# i6 API: example clients built from the Smithy model

How to use the i6 API platform when all you have is its **Smithy model** (`GET <base>/smithy.json`).
The platform's first tier is a typed Rust SDK. This repository covers everyone else: you generate a
client from the model with official Smithy tooling, then call it.

Each language has **one example file**. Copy it into your project, add the generated client
package, and run it. Every request/response type, operation call and error type comes from
generated code. Nothing is hand-written against the wire format, and generated code is never
edited.

| Language | Example | Client generator |
|---|---|---|
| Rust | [`rust/idiomatic/src/main.rs`](rust/idiomatic/src/main.rs) (255 lines), [`rust/functional/src/main.rs`](rust/functional/src/main.rs) (300) | smithy-rs 0.1.44 (native Smithy) |
| Node / TypeScript | [`node/main.ts`](node/main.ts) (169) | smithy-typescript 0.56.0 (native Smithy) |
| Python | [`python/main.py`](python/main.py) (176) | smithy-python, commit `9293f66` (generator 0.7.0; native Smithy, pre-release) |
| .NET | [`dotnet/example/Program.cs`](dotnet/example/Program.cs) (186) | **Smithy → OpenAPI → Kiota** (smithy-openapi 1.75.1, Kiota 1.40.0) |

There is no official Smithy code generator for C#, so .NET converts the model to OpenAPI with
the official `smithy-openapi` plugin and generates the client with Microsoft Kiota; see
[`dotnet/README.md`](dotnet/README.md).

## What every example does

The platform listens on one port: HTTPS (ALPN `h2`, `http/1.1`), cleartext HTTP/1.1 and h2c. The
model's `aws.protocols#restJson1` trait says `http: ["h2", "http/1.1"]`. Every example uses its
generated client's **default HTTP stack**, with no transport code of its own, and trusts a
private CA only through the platform's standard variable:

| Language | Private CA | `https://` | `http://` |
|---|---|---|---|
| Rust | `SSL_CERT_FILE` | HTTP/2 (ALPN) | HTTP/1.1 |
| Node | `NODE_EXTRA_CA_CERTS` | HTTP/1.1 (no ALPN offered) | HTTP/1.1 |
| Python | `SSL_CERT_FILE` | HTTP/1.1 (urllib3) | HTTP/1.1 |
| .NET | `SSL_CERT_FILE` (Linux) | HTTP/2 (ALPN); Kiota retries go out as HTTP/1.1 | HTTP/1.1 |

Each example takes the base URL from its first argument, else `$I6_BASE_URL`, else
`https://localhost:8443`, then:

1. `echo` with only `message` (defaults apply), then with `style: shout` (the `EchoStyle` enum);
2. `transform` with one step of each union variant (`reverse`, `case`, `replace`, `truncate`),
   printing the result, every applied step (index, kind, output) and the `stats` map;
3. the typed errors, each caught as a generated type: `ForbiddenWord` (`word`), `QuotaExceeded`
   (`retry_after_ms` and how many attempts the client's retry strategy made), `ValidationError`
   (`field`, `reason`; `repeat: 0`), `TooManySteps` (`max`; 17 steps) and `EmptyPattern`
   (`step_index`).

It exits 0 when every check passes and non-zero on a mismatch or when the platform is
unreachable (one-line error). All five were run against a live platform over `https://` and
`http://` (exit 0) and against a port with nothing listening (exit 1).

```rust
// Rust (smithy-rs): stock hyper + rustls client
let alpha = i6_echo_alpha::Client::from_conf(i6_echo_alpha::Config::builder()
    .behavior_version(BehaviorVersion::latest()).endpoint_url(&base_url)
    .retry_config(RetryConfig::standard()).build());
match alpha.echo().message("top Secret plan").send().await.expect_err("accepted").into_service_error() {
    EchoError::ForbiddenWord(e) => println!("word={}", e.word()),
    other => panic!("{other:?}"),
}
```
```ts
// Node (smithy-typescript)
const beta = new EchoBeta({ endpoint: baseUrl });
const out = await beta.transform({ text: "Hello, i6 world", steps: [{ reverse: {} }, { case: { style: CaseStyle.UPPER } }] });
```
```python
# Python (smithy-python)
alpha = EchoAlpha(endpoint_uri=base_url)
try:
    alpha.echo(EchoInput(message="trigger:quota"))
except QuotaExceeded as err:
    print(err.retry_after_ms)
```
```csharp
// .NET (Kiota): the exception type is chosen by status; the real error name is in the header
try { await alpha.Echo.PostAsync(new() { Message = "top Secret plan" }); }
catch (Alpha.OutputTooLargeResponseContent e) { /* x-amzn-errortype: ForbiddenWord; word in e.AdditionalData */ }
```

Each language README has the full walkthrough, sample output and copy-into-your-project steps.

## Repository layout

```
model/   i6-api.smithy.json: the served model, byte for byte (compact JSON, one line)
         + the Gradle build that runs the Smithy generators (codegen/<generator>/smithy-build.json)
rust/ node/ python/ dotnet/
         only what your own project would contain: manifest, lockfile, the example file,
         the generated client package(s) under clients/, README
tools/<lang>/
         maintenance tooling: fetch-model (GET <base>/smithy.json with the language's default
         HTTPS stack) and generate (run the generator, copy its output into <lang>/clients)
```

The generators run in a Gradle build (wrapper with a pinned checksum: Gradle 9.9.4,
smithy-gradle-plugin 1.5.0, Smithy CLI 1.75.1, with lockfiles), so `generate` needs a JDK 17+.
smithy-python isn't published; `tools/python` downloads its pinned source and builds it, and
Gradle downloads the Java 17 toolchain that build requires. Running `generate` again leaves no
diff, and all four `fetch-model` implementations write identical bytes. No generator version was
changed for this model; the only generator setting added is `unionStrategy: "structure"` for
smithy-openapi (see below).

The snapshot (`/smithy.json`) and the per-API models (`/echo-alpha/smithy.json`,
`/echo-beta/smithy.json`) validate with Smithy CLI 1.75.1 (`validate --severity NOTE`, with
`smithy-aws-traits`) with **zero events**.

To run the platform locally, start `echo-alpha`, `echo-beta` and `i6-api-proxy --listen
127.0.0.1:8443 --tls-cert … --tls-key …` from the platform repository, all with the same
`--registry-dir` (`cargo xtask dev-cert` there makes a development CA and certificate).

## Findings per generator

"Live" = observed against the platform; "code" = read from the generated code or generator; "offline"
= tested against a stub or by feeding the generated deserializer. **Changed** marks what the
platform's `Retry-After` header (sent with `QuotaExceeded` since platform commit `bcb9e21`) changed.

| | smithy-rs (Rust) | smithy-typescript (Node) | smithy-python | smithy-openapi + Kiota (.NET) |
|---|---|---|---|---|
| **Typed errors** | One variant per shape in `<Op>Error` (`#[non_exhaustive]`, plus a deprecated `Unhandled`), typed accessors (live) | One class per shape, `instanceof` works (live) | One class per shape (live) | One `…ResponseContent : ApiException` **per status code**, not per shape (live) |
| **Dispatch** | `x-amzn-errortype`, else body `code` (code) | Header, else body `code`; tested both ways (offline) | Header (code) | HTTP status only; header and `code` are ignored |
| **400 / 422 collisions** | No effect (live) | No effect (live) | No effect (live) | `ValidationError`, `ForbiddenWord`, `EmptyPattern` have **no type**: caught as `BadRequest` / `OutputTooLarge` / `TooManySteps` / `ResultTooLarge`, their own members in `AdditionalData` (live) |
| **Platform errors (`i6#…`)** | Separate type per crate | Separate class per package | Separate class per package | Separate class per client |
| **Enum, unknown value** | `Unknown(UnknownVariantValue)`, raw string kept (offline) | Plain string passes through, despite the literal-union type (offline) | Synthetic `StrEnum` member, equals the raw string (offline) | `null`; the raw string is lost (offline) |
| **Union, unknown variant** | `TransformUnion::Unknown` (no payload); sending it is an error (offline) | `{ $unknown: [key, value] }`; can be sent (offline) | `TransformUnionUnknown`, **but `tag` is the literal `"unknown"`, not the wire key** (offline); sending it raises | All variants null, the data in `AdditionalData` (offline); needs `unionStrategy: structure` at all (below) |
| **Map** (`stats`) | `HashMap<String, i64>` | `Record<string, number>` (above 2^53 loses precision) | `dict[str, int]` | Empty class; entries in `AdditionalData` as `decimal` (live) |
| **@retryable** (`QuotaExceeded`, 429) | Honoured once retries are enabled: generic clients default to **no retries**; `RetryConfig::standard()` → 3 attempts, ~50–140 ms in all, unchanged (live) | Honoured by default: 3 attempts. **Changed:** 2.0–2.7 s total backoff, was 1.4–2.1 s (`$metadata.attempts`/`totalRetryDelay`, live) | Honoured by default: 3 attempts, ~70–120 ms in all, unchanged (interceptor, live) | Trait lost in OpenAPI. Kiota's `RetryHandler` retries 429/503/504 **by status**: 4 attempts, then throws `AggregateException`, not the generated type. **Changed:** over 3 s (1 s apart), was 21 s (live) |
| **Server retry hint** (`Retry-After: 1` header + body `retry_after_ms`) | Neither read: no header classifier for generic clients (code), retries still ~20–100 ms apart (live) | **Changed: honoured.** Each wait is `max(own jittered backoff, Retry-After)` (code + live) | Neither read: only `x-amz-retry-after` is parsed (code); `QuotaExceeded.retry_after` stays `None` (live) | **Changed: honoured.** Waits exactly `Retry-After` instead of `Delay * 2^n` (live) |
| **Defaults** (`repeat` 1, `style` plain) | Unset members omitted; server applies them (live) | Omitted (offline capture) | Omitted (live) | `repeat = 1` set by the generated constructor and sent; `style` default dropped by Kiota (live) |
| **@range / @length / @required** | Not checked; server returns `ValidationError` (live) | Not checked (live) | `@required` checked before sending; range/length not (live) | Nothing checked, every property nullable (code) |
| **Transport** | Offers ALPN `h2, http/1.1` (fixed in the HTTP library); HTTP/1.1 on `http://` | `NodeHttpHandler`: HTTP/1.1 on both | urllib3: HTTP/1.1 on both | `HttpClient` HTTP/2 via ALPN, HTTP/1.1 on `http://` |
| **Reads restJson1 `http` list** | No | No; it switches to `NodeHttp2Handler` only for `eventStreamHttp: ["h2"]` (generator bytecode) | No (copied into `schemas.py`, unused) | No (OpenAPI can't express it) |
| **CA trust** | `SSL_CERT_FILE` (rustls-native-certs) | `NODE_EXTRA_CA_CERTS` | `SSL_CERT_FILE` (OpenSSL); `REQUESTS_CA_BUNDLE` ignored | `SSL_CERT_FILE` |
| **Workarounds in the example** | None for transport. A small public interceptor counts attempts | None | None. A public interceptor counts attempts | `unionStrategy: "structure"`; `x-amzn-errortype` + `AdditionalData` for the colliding errors; a per-request `RetryHandlerOption` (`MaxRetry`, `ShouldRetry`) to get the generated exception instead of `AggregateException`. **Changed:** its `Delay = 1` is gone, the header sets the wait |

### Caused by the served model

1. **Error shapes still share status codes.** The old `ClientError`/`ServerError` shapes are gone
   (verified: not in the model, not in any generated client). But `i6#ValidationError`,
   `i6#BadRequest` and `TooManySteps` are all `400`; `ForbiddenWord` and `OutputTooLarge` are both
   `422` on `echo`; `EmptyPattern` and `ResultTooLarge` are both `422` on `transform`.
   - Native restJson1 clients dispatch on `x-amzn-errortype` and aren't affected (live, all three).
   - smithy-openapi keeps one shape per status, silently. Its only other option,
     `onErrorStatusConflict: "oneOf"`, produces `oneOf` schemas without a discriminator, and Kiota
     then drops those error mappings altogether (`Could not create error type for 400 in Echo`,
     also 422 in Echo, 400 in Reverse, 400/422 in Transform), so the default was kept.
   - Fix, if the OpenAPI path matters: give every error shape on an operation its own status.
2. **The old error-code fallback finding is resolved.** The body `code` is now the shape name
   (`"code":"ValidationError"`), so a client without the header still picks the right type
   (smithy-typescript, offline).
3. **`QuotaExceeded` now also sends `Retry-After: 1`** (whole seconds, rounded up from
   `retry_after_ms`; the body is unchanged). No generator reads modeled body members for backoff,
   so this header is what counts:
   - smithy-typescript and Kiota honour it now (Node: each retry waits at least 1 s; Kiota: 1 s
     instead of 3, 6, 12 s, so its default 4 attempts take ~3 s instead of 21 s).
   - smithy-rs and smithy-python still ignore it and retry well inside the 1000 ms asked for.
     smithy-python parses only `x-amz-retry-after` (milliseconds, AWS); generic smithy-rs clients
     register no header classifier at all.
   - The Smithy model intentionally doesn't model the header (only the documentation of
     `retry_after_ms` and `echo` changed). The platform's own OpenAPI documents declare
     `x-amzn-errortype` and `Retry-After` response headers, but the .NET path converts the
     **Smithy** model with smithy-openapi, so neither header appears in its OpenAPI (checked:
     no response has `headers`) nor in the Kiota client. Kiota reads `Retry-After` from the
     response at run time anyway, so nothing is lost.
4. **`restJson1` `http: ["h2", "http/1.1"]` is informational.** No generator chooses its HTTP
   stack from it; the listener accepts whatever each default stack speaks, so nothing breaks.

### Generator and tooling quirks (not the platform's fault)

- **smithy-rs:** generic (non-AWS) clients don't retry unless `retry_config` is set. The default
  `rustls` feature also compiles a second, unused legacy HTTP stack (hyper 0.14, rustls 0.21);
  `default-features = false, features = ["rt-tokio", "default-https-client"]` avoids it; the
  examples use that (see [`rust/README.md`](rust/README.md)). The output isn't
  rustfmt/clippy-clean, so the generated crates stay outside the workspace.
- **smithy-typescript:** HTTP/2 only for event streams (`eventStreamHttp`). For a non-AWS service it
  still sends `x-amz-user-agent`/`amz-sdk-*` headers and reads `AWS_*` settings. The default handler
  has no connect timeout; pass `requestHandler: { connectionTimeout }` if that matters.
- **smithy-python:** unpublished and needs exactly Java 17; output depends on the `ruff`/`pandoc` on
  `PATH` (the tooling pins both); unknown union variants lose their wire key (above). Default
  timeouts are 60 s, and refused connections are retried as timeouts.
- **smithy-openapi + Kiota:**
  - With the default `unionStrategy` (`oneOf`), Kiota warns `TransformUnion is a polymorphic type
    but does not define a discriminator`; requests serialize, but every `applied[].step` comes
    back with all variants null. `"unionStrategy": "structure"` (in
    `model/codegen/openapi/smithy-build.json`) makes the union a class with one nullable property
    per variant, which round-trips. Nothing stops you from setting two.
  - Kiota warns on every run that there is no `servers` entry. Calls are path-shaped
    (`alpha.EchoAlpha.Echo.PostAsync`), and `message` becomes `MessageEscaped` on errors.
- **Smithy Gradle plugin:** model files listed in `smithy-build.json` `sources` aren't task
  inputs, so the snapshot is declared explicitly in `model/codegen/*/build.gradle.kts`.

## License

MIT, see [LICENSE](LICENSE).
