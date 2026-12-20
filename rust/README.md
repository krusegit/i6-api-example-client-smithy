# i6 API example client (Rust, smithy-rs)

The same example written two ways, each a single `src/main.rs` that calls the
i6 platform through clients [smithy-rs](https://github.com/smithy-lang/smithy-rs)
generated from the platform's Smithy model:

- [`idiomatic/src/main.rs`](idiomatic/src/main.rs) (189 lines) is written the way
  most Rust code is: `?`, `assert_eq!`, `expect`, and default lints.
- [`functional/src/main.rs`](functional/src/main.rs) (300 lines) has a functional
  core and an imperative shell. Pure functions turn args/env into a validated
  `ProxyUrl`, build the requests, model the expected results, judge each call
  into an `Outcome` (with an exhaustive `match` on the generated `EchoError`)
  and render the report. The async `main` only does I/O. It uses strict lints
  and no `mut`, `unwrap` or `panic`.

Both print the same lines and exit 0 when every check passes:

```text
proxy http://127.0.0.1:18612 (HTTP/2 cleartext, prior knowledge)
echo-alpha info: name=echo-alpha version=0.1.0 instance=8e9850e8b58da5284783abe9b78aec2b
echo-alpha echo: "hello i6 hello i6 hello i6 " repeated=3 served_by=echo-alpha
echo-beta info: name=echo-beta version=0.1.0 instance=c02253f841332098a70f56ab773e0449
echo-beta reverse: "✓ 6I ,ESSÜRG" tags=["demo", "ünïcode"] char_count=11
echo-alpha echo repeat=0: HTTP 400 BadRequest code=bad_request message="invalid request body at `repeat`: must be at least 1, got 0"
All checks passed.
```

## The idiomatic example

The core of `idiomatic/src/main.rs`. Above it in the file are the imports and
the 40-line h2c `HttpClient` described [below](#http2-cleartext-h2c):

```rust
let http = H2c::new();
let timeouts = TimeoutConfig::builder().operation_timeout(Duration::from_secs(8)).build();
let echo_alpha = i6_echo_alpha::Client::from_conf(
    i6_echo_alpha::Config::builder()
        .behavior_version(BehaviorVersion::latest())
        .endpoint_url(&proxy)
        .http_client(http.clone())
        .timeout_config(timeouts.clone())
        .build(),
);
// ... echo_beta is built the same way ...

let reply = echo_alpha.echo().message("hello i6 ").repeat(3).send().await?;
assert_eq!(reply.message(), "hello i6 ".repeat(3));

let text = "Grüße, i6 ✓";
let reply = echo_beta.reverse().text(text).tags("demo").tags("ünïcode").uppercase(true).send().await?;
assert_eq!(reply.reversed(), text.chars().rev().collect::<String>().to_uppercase()); // ß -> SS
assert_eq!(reply.char_count(), text.chars().count() as i64);

// repeat: 0 breaks @range(min: 1); smithy-rs doesn't validate client-side, the server answers 400.
let error = echo_alpha.echo().message("hello i6 ").repeat(0).send().await.expect_err("repeat: 0 was accepted");
let status = error.raw_response().expect("an HTTP response").status().as_u16();
match error.into_service_error() {
    EchoError::BadRequest(e) => println!("... HTTP {status} BadRequest code={} message={:?}", e.code(), e.message()),
    other => panic!("expected EchoError::BadRequest, got {other:?}"),
}
```

## The functional example

The shell and the typed-error judgement from `functional/src/main.rs`:

```rust
async fn run(proxy: &ProxyUrl) -> Run {
    let (alpha, beta) = clients(proxy);
    // Stop after the first call if the proxy is unreachable.
    let alpha_info = alpha.info().send().await;
    let first = judge("echo-alpha info", &alpha_info, |i| {
        info_outcome("echo-alpha", i.name(), i.version(), i.instance())
    })?;
    let echo = echo_request(&alpha, 3).send().await;
    let info = beta.info().send().await;
    let reverse = reverse_request(&beta).send().await;
    let rejected = echo_request(&alpha, 0).send().await;
    let rest = [
        judge("echo-alpha echo", &echo, echo_outcome),
        judge("echo-beta info", &info, |i| { /* ... */ }),
        judge("echo-beta reverse", &reverse, reverse_outcome),
        rejection_outcome(&rejected),
    ];
    once(Ok(first)).chain(rest).collect()
}

fn rejection_outcome(sent: &Sent<EchoOutput, EchoError>) -> Judged {
    let step = "echo-alpha echo repeat=0";
    let context = match sent {
        Err(SdkError::ServiceError(context)) => context,
        Err(error) => return failure(step, error),
        Ok(_) => return Ok(Outcome::Fail(format!("{step}: accepted"))),
    };
    let status = context.raw().status().as_u16();
    Ok(match context.err() {
        EchoError::BadRequest(e) => {
            let (code, message) = (e.code(), e.message());
            let line = format!("{step}: HTTP {status} BadRequest code={code} message={message:?}");
            verdict(line, [diff("HTTP status", 400, status)])
        }
        other => Outcome::Fail(format!("{step}: HTTP {status} {}", error_name(other))),
    })
}
```

`functional/Cargo.toml` has its own `[lints]` table: the platform workspace's
rustc and clippy lints (`warnings`, `missing_docs` and the like denied;
clippy `all`, `pedantic`, `nursery` and `cargo` plus a set of restriction
lints such as `unwrap_used`, `expect_used`, `panic`, `indexing_slicing`,
`arithmetic_side_effects`, `as_conversions` and `allow_attributes`).
One exception: `clippy::multiple_crate_versions` is allowed, because the
smithy/hyper dependency tree contains two majors of some crates (e.g. `syn`
2 and 3), which an application can't change. There is no
`[workspace.lints]`, so `idiomatic` gets only the default lints.

## Use it in your own project

1. Generate the clients (see [Regenerate](#regenerate-the-clients)). Or copy
   `clients/i6-echo-alpha` and `clients/i6-echo-beta` into your project.
2. Copy one of the `main.rs` files to `src/main.rs`. Add these to your
   `Cargo.toml` (the same lines are in `idiomatic/Cargo.toml` and
   `functional/Cargo.toml`):

   ```toml
   [dependencies]
   # The stock HTTPS client and rustls (default features) aren't needed with an h2c transport.
   i6-echo-alpha = { path = "clients/i6-echo-alpha", default-features = false, features = ["rt-tokio"] }
   i6-echo-beta = { path = "clients/i6-echo-beta", default-features = false, features = ["rt-tokio"] }
   # Used by the inline h2c HttpClient.
   aws-smithy-runtime-api = { version = "1.23.0", features = ["client", "http-1x"] }
   aws-smithy-types = { version = "1.10.0", features = ["http-body-1-x"] }
   hyper-util = { version = "0.1.22", features = ["client-legacy", "http2", "tokio"] }
   tokio = { version = "1.54.2", features = ["macros", "rt"] }
   ```

   Keep the aws-smithy-runtime-api and aws-smithy-types versions at the ones
   the generated `Cargo.toml` asks for. The custom client implements their
   traits, so both sides must use the same crate.

## Run

From this directory:

```sh
cargo run -p idiomatic -- --proxy http://127.0.0.1:18612
cargo run -p functional                 # uses $I6_PROXY_URL, else http://127.0.0.1:8080
cargo clippy -p functional              # strict lints, all denied
cargo clippy -p idiomatic               # default lints
```

Exit codes: 0 when all checks pass, 1 on a failed check or when the proxy is
unreachable, 2 on bad arguments. `idiomatic` panics on a failed `assert_eq!`
(exit 101). When the platform is down, `idiomatic` returns the error from
`main` (`Error: DispatchFailure(...)`, exit 1). `functional` prints:

```text
cannot reach the i6 proxy at http://127.0.0.1:1: dispatch failure: io error: client error (Connect): tcp connect error: Connection refused (os error 111)
Is the platform running? Pass --proxy URL or set I6_PROXY_URL.
```

A refused connection fails at once. An unroutable address is cut off by
`operation_timeout` (8 s). Generic Smithy clients don't retry by default, and
these examples don't enable retries.

`Cargo.toml` here is a minimal workspace, so both examples share one
`Cargo.lock`. `clients/` is excluded from it: the generated crates are plain
path dependencies, so `cargo clippy`/`cargo fmt` never lint or reformat them.

## Regenerate the clients

Tooling lives outside this directory, in [`../tools/rust/`](../tools/rust/).
Run from the repository root:

```sh
cargo run --manifest-path tools/rust/Cargo.toml -- fetch-model --proxy http://127.0.0.1:18612
cargo run --manifest-path tools/rust/Cargo.toml -- generate
```

`generate` runs smithy-rs 0.1.44 (`software.amazon.smithy.rust:codegen-client`,
plugin `rust-client-codegen`, configured in
[`../model/codegen/rust/smithy-build.json`](../model/codegen/rust/smithy-build.json),
Smithy CLI 1.75.1) through `model/gradlew`. It replaces
`clients/i6-echo-alpha` and `clients/i6-echo-beta` with the output,
unchanged, and running it twice gives an identical tree. This is the native
Smithy path: smithy-rs is the official Rust generator for Smithy (it builds
the AWS SDK for Rust), so there's no OpenAPI step.

Locked versions: aws-smithy-runtime 1.17.1, aws-smithy-runtime-api 1.23.0,
aws-smithy-types 1.10.0, aws-smithy-async 1.3.1, aws-smithy-json 0.65.2,
aws-smithy-schema 1.3.1, hyper 1.13.1, hyper-util 0.1.22, h2 0.4.21,
tokio 1.54.2. Built and linted with Rust 1.100.1; the aws-smithy crates need
at least 1.94.1.

## HTTP/2 cleartext (h2c)

The proxy speaks only HTTP/2 with prior knowledge; HTTP/1.1 gets 505.

- The generated crates' default HTTP client (aws-smithy-http-client 1.6.1,
  hyper 1 + rustls) uses HTTP/1.1 for `http://`, because there is no TLS
  ALPN to negotiate HTTP/2. Every call fails with
  `service error: unhandled error (http_version_not_supported): ... "This server only speaks HTTP/2 with prior knowledge (h2c)..."`.
- That client has no public HTTP/2-only switch: `Builder::hyper_builder` is
  `pub(crate)`, `build_http()`/`build_with_connector_fn()` are
  `#[doc(hidden)]`, and the `pool` builder picks HTTP/2 only via ALPN.
- The generated `Config::builder().http_client(..)` accepts any
  `HttpClient`. Each example defines `H2c` inline: 25 to 40 lines that
  wrap `hyper_util`'s client built with `.http2_only(true)` over a plain
  `HttpConnector`, and implement the `HttpConnector` and `HttpClient` traits.
  It converts with `HttpRequest::try_into_http1x()` and `SdkBody::from_body_1_x`.
  Both generated clients share one pool and one connection.
  For brevity it ignores `HttpConnectorSettings` (connect/read timeouts) and
  reports every hyper error as an I/O error. `operation_timeout` is enforced
  by the orchestrator regardless.

## Findings

From the served model and the platform:

- smithy-rs builds both projections without warnings
  (`SUCCESS: Validated 792 shapes`), and the generated crates compile cleanly.
- Error detection without the header: when `x-amzn-errortype` is missing,
  restJson1 clients take the error type from the body's top-level `code` key.
  The platform's codes are snake_case (`bad_request`), so such an error would
  decode as `Unhandled(code = "bad_request")`. Modeled errors do send the
  header. The 505 for HTTP/1.1 doesn't, and shows the fallback.

Generator-only (smithy-rs 0.1.44):

- `restJson1`'s `http: ["h2c"]` is ignored; the client still uses HTTP/1.1.
- `@required`/`@default` input members are all `Option<_>`. Constraint
  traits (`@range`) are not checked on the client.
- `EchoError` has a variant for every service error. A variant is picked from
  the error-type header, not the HTTP status, so `ClientError` and
  `BadRequest` (both 400) are told apart. Matching the `Unhandled` variant by
  name is `#[deprecated]`, so an exhaustive match needs a wildcard arm.
- The generated code has 9 default clippy warnings
  (`redundant reference in write! argument`, e.g.
  `src/types/error/_bad_gateway.rs:30`). With pedantic there are hundreds
  more. `cargo fmt --check` reports 251 hunks in `i6-echo-alpha`.
- Doc examples reference `hyper_rustls` and the deprecated
  `BehaviorVersion::v2026_11_17()`.
