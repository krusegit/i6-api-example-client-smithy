# i6 API example client (Rust, smithy-rs)

A Rust program that uses the i6 API platform with nothing but its Smithy
model. Every request, response and error type, and every HTTP binding, comes
from clients that [smithy-rs](https://github.com/smithy-lang/smithy-rs)
generated from [`../model/i6-api.smithy.json`](../model/i6-api.smithy.json):
one crate per API, `generated/i6-echo-alpha` and `generated/i6-echo-beta`.
Nothing in them is edited by hand.

The core of [`i6-example/src/main.rs`](i6-example/src/main.rs):

```rust
let echo_alpha = i6_echo_alpha::Client::from_conf(
    i6_echo_alpha::Config::builder()
        .behavior_version(BehaviorVersion::latest())
        .endpoint_url(proxy)                    // e.g. http://127.0.0.1:8080
        .http_client(H2cHttpClient::default())  // h2c, see src/h2c.rs
        .build(),
);

let info = echo_alpha.info().send().await?;
let reply = echo_alpha.echo().message("hello i6 ").repeat(3).send().await?;
println!("{} says {:?} (repeated={})", info.name(), reply.message(), reply.repeated());

// echo-beta works the same way: one generated client per API.
let reply = echo_beta.reverse().text("Grüße, i6 ✓").tags("demo").uppercase(true).send().await?;

// `repeat: 0` is rejected by the server and comes back as the generated error type.
match echo_alpha.echo().message("hello i6 ").repeat(0).send().await {
    Err(error) => match error.into_service_error() {
        EchoError::BadRequest(bad) => println!("BadRequest {}: {}", bad.code(), bad.message()),
        other => println!("unexpected: {other:?}"),
    },
    Ok(_) => println!("unexpectedly accepted"),
}
```

## Commands

Run everything from this directory (`rust/`). The commands are the same on
Windows, macOS and Linux; the tasks are plain Rust (`cargo xtask` is an alias
in `.cargo/config.toml`), there are no shell scripts.

```sh
cargo run                                   # run the example against $I6_PROXY_URL or http://127.0.0.1:8080
cargo run -- --proxy http://127.0.0.1:18611

cargo xtask fetch-model [--proxy URL]       # GET <proxy>/smithy.json over h2c -> ../model/i6-api.smithy.json (verbatim)
cargo xtask generate                        # smithy-rs via ../model/gradlew -> generated/ (needs a JDK)

cargo build --workspace
cargo fmt --check                           # hand-written crates only
cargo clippy --workspace --all-targets -- -D warnings   # clippy::pedantic, warnings are errors
cargo test --workspace                      # offline: checks, options, h2c against an in-process server
```

The proxy URL comes from `--proxy`, then `I6_PROXY_URL`, then
`http://127.0.0.1:8080`. It must be `http://host[:port]` (exit 2 otherwise).

The example calls echo-alpha `info` and `echo` (`repeat: 3`), echo-beta `info`
and `reverse` (tags, `uppercase: true`, text `"Grüße, i6 ✓"`), then sends
`repeat: 0`. It prints one `PASS`/`FAIL` line per check and
`All 5 checks passed.` or `K of 5 checks FAILED`. Exit status: 0 if all
checks pass; 1 if a check fails, a call returns something unexpected, or the
proxy is unreachable; 2 for usage errors. A dead proxy gives two lines and
no backtrace:

```text
i6-example: request to http://127.0.0.1:1 failed: dispatch failure: io error: client error (Connect): tcp connect error: Connection refused (os error 111)
Is the i6 platform running? Pass --proxy URL or set I6_PROXY_URL.
```

The checks themselves live in [`i6-example/src/checks.rs`](i6-example/src/checks.rs):

- echo: `message` is the input concatenated 3 times with no separator,
  `repeated == 3`, `served_by == "echo-alpha"`.
- reverse: the input reversed by Unicode scalar values (`chars().rev()`),
  then uppercased with Rust's `str::to_uppercase` (full Unicode mapping, so
  `ß` becomes `SS` and the output is one scalar longer than the input:
  `"✓ 6I ,ESSÜRG"`); tags unchanged; `char_count` is the number of scalar
  values of the input (11); `served_by == "echo-beta"`.
- info: `name` is the API's name.
- typed error: `EchoError::BadRequest` with HTTP status 400.

## Layout

| Path | What | Hand-written? |
| --- | --- | --- |
| `i6-example/src/main.rs` | the example, top to bottom | yes |
| `i6-example/src/h2c.rs` | the h2c `HttpClient` plugged into the generated clients | yes |
| `i6-example/src/checks.rs` | expected results and the PASS/FAIL tally | yes |
| `i6-example/src/cli.rs` | `--proxy` / `I6_PROXY_URL` handling | yes |
| `i6-example/src/*_tests.rs` | unit tests and the in-process h2c server test | yes |
| `xtask/` | `fetch-model` and `generate` | yes |
| `generated/i6-echo-alpha/`, `generated/i6-echo-beta/` | smithy-rs output | **no** |
| `../model/codegen/rust/smithy-build.json` | generator configuration | yes |

`generated/` is listed under `workspace.exclude`, so the generated crates are
ordinary path dependencies, not workspace members: `cargo clippy --workspace`
and `cargo fmt` (without `--all`) never touch them, and their own lint
attributes apply. `.gitattributes` marks them `linguist-generated`.

## Generator: native Smithy (smithy-rs)

smithy-rs is the official Smithy code generator for Rust (it builds the AWS
SDK for Rust), so this example uses it directly on the Smithy model instead
of going through an OpenAPI conversion. `cargo xtask generate` runs
`../model/gradlew --quiet :rust:clean :rust:smithyBuild` (or `gradlew.bat`
on Windows) in `../model/`, then replaces `generated/<crate>` with
`model/codegen/rust/build/smithyprojections/rust/<projection>/rust-client-codegen/`.
It checks both outputs exist before deleting anything, because Cargo cannot
load this workspace while a generated crate is missing. Running it twice gives
a byte-identical tree.

Configuration (`model/codegen/rust/smithy-build.json`): plugin
`rust-client-codegen`, one projection per service (`echo-alpha` →
`i6.echo_alpha#EchoAlpha` → crate `i6-echo-alpha`, `echo-beta` →
`i6.echo_beta#EchoBeta` → `i6-echo-beta`), plus crate version, authors and
description.

### Versions

| Tool / crate | Version |
| --- | --- |
| smithy-rs `software.amazon.smithy.rust:codegen-client` | 0.1.44 (Maven Central; generated `codegen-version = "30247c273f59786f501b6e302edef3423a65c87c"`) |
| Smithy CLI / smithy-aws-traits | 1.75.1 |
| smithy-gradle-plugin (`smithy-base`) / Gradle wrapper | 1.5.0 / 9.9.4 |
| Rust toolchain (`rust-toolchain.toml`) | 1.100.1, with clippy and rustfmt |
| aws-smithy-runtime / -runtime-api / -types | 1.17.1 / 1.23.0 / 1.10.0 |
| aws-smithy-async / -json / -schema | 1.3.1 / 0.65.2 / 1.3.1 |
| hyper / hyper-util / h2 | 1.13.1 / 0.1.22 / 0.4.21 |
| tokio / http / http-body-util / serde_json | 1.54.2 / 1.6.0 / 0.1.5 / 1.0.157 |

All crate versions are locked in `Cargo.lock`; the Gradle side in
`model/**/gradle.lockfile`.

The toolchain is pinned to an exact release, not `stable`, because the build
treats clippy `pedantic` warnings as errors and clippy adds lints in every
release; a floating channel would break a clean checkout over time. rustup
installs the pinned toolchain on first use. `rust-version = "1.94.1"` is the
floor declared by the aws-smithy-* runtime crates; only 1.100.1 is tested.

## HTTP/2 cleartext (h2c) friction

The proxy speaks only HTTP/2 with prior knowledge; HTTP/1.1 gets 505.

- **Default.** With its default features the generated crate uses
  aws-smithy-http-client 1.6.1 (hyper 1 + rustls). For an `http://` endpoint
  there is no TLS ALPN, so it speaks HTTP/1.1. A generated client with only
  `endpoint_url` set fails every call against the live proxy:
  ```text
  service error: unhandled error (http_version_not_supported): Error { code: "http_version_not_supported", message: "This server only speaks HTTP/2 with prior knowledge (h2c). Retry with HTTP/2, e.g. curl --http2-prior-knowledge." }
  ```
  (HTTP 505; the response has no `x-amzn-errortype`, so the client takes the
  error code from the body's `code` key.)
- **No public switch.** In aws-smithy-http-client 1.6.1,
  `Builder::hyper_builder` (which would allow `http2_only`) is `pub(crate)`,
  and `build_http()` / `build_with_connector_fn()` are `#[doc(hidden)]`. The
  new `pool` builder's cleartext path (`build_http`, also `#[doc(hidden)]`)
  picks HTTP/2 only after ALPN. The legacy `hyper-014` feature's
  `HyperConnectorBuilder::hyper_builder` is public, but it means hyper 0.14.
- **What this example does.** The generated `Config::builder().http_client(..)`
  hook accepts any `aws_smithy_runtime_api::client::http::HttpClient`.
  [`src/h2c.rs`](i6-example/src/h2c.rs) implements it (and `HttpConnector`)
  over `hyper_util::client::legacy::Client` built with `.http2_only(true)`
  and a plain `HttpConnector`, honouring the client's `connect_timeout`. It
  converts requests with `HttpRequest::try_into_http1x()` and responses with
  `SdkBody::from_body_1_x`, and maps hyper failures to `ConnectorError`
  io/timeout/other so the retry strategy sees transient errors. One instance
  is shared by both clients; the in-process test confirms that all five
  calls use a single TCP connection.
- **Features.** The generated crates are used with
  `default-features = false, features = ["rt-tokio"]`. `rustls` and
  `default-https-client` would only build the stock HTTPS client and a TLS
  stack, which are never used here. `rt-tokio` is kept for the default sleep
  implementation that retries and timeouts need. The resulting dependency
  tree has no TLS crate.
- **Retries and timeouts** (in `main.rs`, through the generated config):
  `RetryConfig::standard().with_max_attempts(3)` (generic Smithy clients
  don't retry by default), `connect_timeout` 2 s,
  `operation_attempt_timeout` 4 s, `operation_timeout` 8 s. A refused
  connection fails in well under a second; a black-holed address fails
  after three 2 s connect attempts (about 6 s).
- **Behavior version:** `BehaviorVersion::latest()`, which smithy-rs
  recommends for CLI tools. `Cargo.lock` pins aws-smithy-runtime-api, so its
  meaning can't change silently. Named versions are deprecated as soon as a
  newer one exists.

## Typed errors

The model gives each service `i6#BadRequest` (`@httpError(400)`, members
`code`, `message`) and the other error shapes. smithy-rs generates
`EchoError::BadRequest(types::error::BadRequest)` with `code()` and
`message()`. The proxy sends `x-amzn-errortype: BadRequest`, so
`repeat: 0` arrives as that variant, through `SdkError::ServiceError` /
`into_service_error()`. Live output:

```text
echo-alpha echo repeat=0: BadRequest code=bad_request message="invalid request body at `repeat`: must be at least 1, got 0"
PASS echo-alpha echo repeat=0 -> BadRequest
```

smithy-rs clients don't enforce constraint traits, so `@range(min: 1)` doesn't
stop `repeat(0)` on the client side.

## Findings

### (a) Caused by the served model or platform

- **None that block generation.** smithy-rs 0.1.44 builds both projections
  from the served model without a warning (`SUCCESS: Validated 792 shapes`;
  every projection completes), and the generated crates compile without
  rustc warnings.
- **The error member `code` overlaps with restJson1 error-type detection.**
  When a response has no `x-amzn-errortype` header, aws-smithy-json reads the
  error type from the body's top-level `code` key (or `__type`). The
  platform's `code` values are snake_case (`bad_request`), so without the
  header a modeled error would become `Unhandled` with
  `code = "bad_request"`, not `BadRequest`. The header is present on modeled
  errors, so this works today. The proxy's 505 response for HTTP/1.1 has no
  header and shows the fallback: `unhandled error (http_version_not_supported)`.

### (b) Generator-only quirks (smithy-rs 0.1.44)

- **`restJson1` `http: ["h2c"]` is ignored.** Nothing in the generated code
  refers to the protocol trait's `http` list or to HTTP/2 (apart from a doc
  example), and the client still defaults to HTTP/1.1. h2c has to be wired up
  by hand (see above).
- **Clippy.** With default lints, `cargo clippy --all-targets --all-features`
  on a generated crate reports 9 warnings like
  ```text
  warning: redundant reference in `write!` argument
    --> src/types/error/_bad_gateway.rs:30:38
  30 |             ::std::write!(f, ": {}", &self.message)?;
  ```
  With `-W clippy::pedantic` there are also 174 `must_use_candidate`, 97
  `return_self_not_must_use`, 88 `used_underscore_binding`, 58
  `doc_markdown`, 33 `missing_errors_doc` and smaller counts. That's why the
  generated crates stay outside the workspace.
- **rustfmt.** `cargo fmt --check` in a standalone copy of `i6-echo-alpha`
  reports 251 diff hunks under default rustfmt settings. Use plain `cargo fmt`, which skips
  non-member path dependencies.
- **Everything in an input is optional.** `@required` and `@default` input
  members become `Option<_>` (`message: Option<String>`,
  `repeat: Option<i32>`). Required members are only checked when the request
  is built (`BuildError`), and defaults are left to the server. Output
  members are plain values (`repeated() -> i64`).
- **Doc examples reference crates and versions the crate doesn't use.** The
  `Config::http_client` docs show `hyper_rustls` and
  `aws_smithy_runtime::client::http::hyper_014::HyperClientBuilder`, and the
  `behavior_version` docs show `BehaviorVersion::v2026_11_17()`, which is
  deprecated in the aws-smithy-runtime-api 1.23.0 the crate pins.
- **Error variants.** Every service-level error is generated as a variant of
  every operation's error enum (`EchoError` has `BadRequest`, `NotFound`,
  `UnsupportedMediaType`, `ClientError`, `InternalError`, `BadGateway`,
  `ServiceUnavailable`, `GatewayTimeout`, `ServerError`, plus a deprecated
  `Unhandled`). Variants are selected by the error-type header, not the HTTP
  status, so `ClientError` and `BadRequest` (both `@httpError(400)`) are told
  apart correctly.
- **Gradle output.** `gradlew --quiet` still prints `Running smithy build`
  and blank lines during `generate`.
