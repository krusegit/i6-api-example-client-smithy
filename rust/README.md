# i6 API example client (Rust, smithy-rs)

[`src/main.rs`](src/main.rs) calls the i6 platform through clients that
[smithy-rs](https://github.com/smithy-lang/smithy-rs) generated from the
platform's Smithy model (`clients/i6-echo-alpha`, `clients/i6-echo-beta`).

```rust
let base_url = std::env::var("I6_BASE_URL").unwrap_or("https://localhost:8443".into());
let config = i6_echo_alpha::Config::builder().endpoint_url(&base_url);
let alpha = i6_echo_alpha::Client::from_conf(config.build());
let config = i6_echo_beta::Config::builder().endpoint_url(&base_url);
let beta = i6_echo_beta::Client::from_conf(config.build());

// Repeat a message three times.
let reply = alpha.echo().message("hello ").repeat(3).send().await?;
println!("{}", reply.message());
```

## Run

From this directory:

```sh
cargo build
SSL_CERT_FILE=/path/to/ca.pem cargo run                 # https://localhost:8443
I6_BASE_URL=http://localhost:8443 cargo run             # another base URL
```

`SSL_CERT_FILE` is only needed for a private CA. It prints:

```text
hello hello hello
HELLO I6
DLROW
"secret" is not allowed
```

An error the program doesn't catch is returned from `main`: it is printed and
the exit code is 1.

Checks: `cargo fmt --check` and `cargo clippy -- -D warnings`.

## Use it in your own project

1. Generate the clients (see [Regenerate](#regenerate-the-clients)), or copy
   `clients/i6-echo-alpha` and `clients/i6-echo-beta` into your project.
2. Copy the `[dependencies]` from [`Cargo.toml`](Cargo.toml):

   ```toml
   [dependencies]
   i6-echo-alpha = { path = "clients/i6-echo-alpha", default-features = false, features = ["behavior-version-latest", "default-https-client", "rt-tokio"] }
   i6-echo-beta = { path = "clients/i6-echo-beta", default-features = false, features = ["behavior-version-latest", "default-https-client", "rt-tokio"] }
   tokio = { version = "1.54.2", features = ["macros", "rt-multi-thread"] }
   ```

   - `default-https-client` is the stock HTTPS client (hyper 1 + rustls 0.23)
     and `rt-tokio` the tokio runtime. The default features also enable
     `rustls`, an unused legacy HTTP stack, so they are off.
   - `behavior-version-latest` saves calling
     `.behavior_version(BehaviorVersion::latest())` on each config. Without
     either, `Client::from_conf` panics.

   Everything else comes from the generated crates' re-exports, so you don't add
   the `aws-smithy-*` crates yourself.

## Regenerate the clients

Tooling lives outside this directory, in [`../tools/rust/`](../tools/rust/).
Run from the repository root:

```sh
SSL_CERT_FILE=/path/to/ca.pem cargo run --manifest-path tools/rust/Cargo.toml -- fetch-model https://localhost:8443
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
aws-smithy-types 1.10.0, aws-smithy-http-client 1.6.1, hyper 1.13.1,
hyper-util 0.1.22, h2 0.4.21, rustls 0.23.49 (aws-lc-rs 1.20.0),
rustls-native-certs 0.8.5, tokio 1.54.2. Built and linted with Rust 1.100.1;
the aws-smithy crates need at least 1.94.1.

## Transport and CA trust

- With the latest behavior version the generated crates use the default HTTPS
  client from aws-smithy-http-client 1.6.1: hyper 1 and rustls with aws-lc-rs.
- On `https://` it offers ALPN `h2, http/1.1` and the platform picks `h2`
  (observed live: the h2 frames show up in hyper's debug log). The ALPN list is
  hard-coded in aws-smithy-http-client. The model's `restJson1` `http: ["h2",
  "http/1.1"]` isn't read by the generator; it just happens to match.
- On `http://` it speaks HTTP/1.1 (observed with strace:
  `POST /echo-alpha/echo HTTP/1.1`). There is no h2c, and none is needed, because
  the platform also serves cleartext HTTP/1.1 on the same port.
- Roots come from `rustls-native-certs`, which reads `SSL_CERT_FILE`
  (and `SSL_CERT_DIR`) in place of the system store. With
  `SSL_CERT_FILE=/path/to/ca.pem` the dev CA is trusted. Without it, the
  handshake fails with `UnknownIssuer`. Verification is never turned off.
- The default client also honours `HTTP_PROXY`/`HTTPS_PROXY`/`NO_PROXY`.

## Findings

How the generated clients behave, mostly beyond what `src/main.rs` uses. By
inspection of the generated code unless marked *observed live*.

- **Typed errors:** each operation gets an error enum with one variant per
  modeled error shape (`EchoError::ForbiddenWord(ForbiddenWord)`, ...), each
  with typed accessors (`word()`, `retry_after_ms()`, `field()`/`reason()`,
  `step_index()`/`max_chars()`). The variant is chosen by the error code from
  `x-amzn-errortype` (falling back to the body's `code` or `__type`), never by
  status; with one error type per status per operation there are no collisions
  left anyway. *Observed live*, every case arrives as the right variant. The
  enums are `#[non_exhaustive]` and have a deprecated `Unhandled` variant, so an
  exhaustive `match` still needs a `_` arm.
- **Unmodeled errors:** an error code the operation doesn't declare becomes
  the enum's catch-all (`InfoError::Unhandled`, deprecated to match on by
  name, so reach it through `_`). It keeps the wire code and message:
  `code()`/`message()` (from `ProvideErrorMetadata`) give `ValidationError` and
  the message, `Display` gives `unhandled error (ValidationError)`. The
  generated deserializer also looks the code up in the service-wide error
  registry, so when the service models that error for another operation, the
  typed error is decoded and attached as `source()`: *observed live*, a
  `downcast_ref::<ValidationError>()` gives `field: ""`, `reason: "empty path
  segment"`. Triggered with a base URL ending in `//`: smithy-rs strips one
  trailing `/` from the endpoint path before appending the operation path, so
  `<base>/` is harmless (*observed live*), but `<base>//` sends `GET //echo-alpha/info`,
  which the platform rejects with a 400 that `Info` doesn't declare.
- **Enums** (`EchoStyle`, `CaseStyle`, `StepKind`) are `#[non_exhaustive]` with
  `Unknown(UnknownVariantValue)` (deprecated to match on, opaque, but
  `as_str()`/`Display` give the raw value). *Observed offline* against a stub
  server: a response with `"style": "loud"` and `"kind": "rot13"` decodes to
  `Unknown(UnknownVariantValue("loud"))`/`Unknown(...("rot13"))` instead of
  failing. On the request side, `EchoStyle::from("loud")` is sent as-is and the
  server answers `ValidationError` (field `style`).
- **Unions:** `TransformUnion` is a Rust enum with one variant per member plus a
  unit `Unknown` variant. An unknown wire key decodes to `Unknown` (*observed
  offline*: `{"rot13": {...}}` gave `step: Unknown`, `is_unknown() == true`).
  `Unknown` is `#[non_exhaustive]`, so callers can't construct it, and
  serializing it is an error.
- **Maps:** `stats` is `HashMap<String, i64>` (unordered).
- **Defaults:** `@default` members are still `Option<_>` on the input builder
  and are omitted when unset. *Observed* with a request interceptor: the body
  was `{"message":"hi"}`, and the server applied `repeat` 1 and `style` plain.
  On output, the members are plain values (`repeated: i64`, `style: EchoStyle`).
- **Constraints:** none are checked on the client. `@range` (`repeat: 0`),
  `@length` (a 10001-character `message`, 17 `steps`, an empty `replace.from`)
  and even `@required` (no `message`; the body was `{}`) all reach the server
  and come back as `ValidationError`, with `field` naming the member
  (`steps[1].replace.from`).
  Only nested structures with required members (`Case`, `Replace`, `Truncate`)
  have a fallible `build()`.
- **@retryable:** generic (non-AWS) smithy-rs clients default to
  `RetryConfig::disabled()`, and the example leaves it at that. Set
  `.retry_config(RetryConfig::standard())` on the config for 3 attempts. The generated operation registers `ModeledAsRetryableClassifier`
  and `TransientErrorClassifier`, so `QuotaExceeded` (429, `@retryable`,
  `ErrorKind::ClientError`) is retried. *Observed live* via an interceptor
  (corroborated by three `POST /echo-alpha/echo 429` lines in the proxy log):
  3 attempts, then the error. Over ten runs the gaps were 6 to 53 ms before
  the 2nd attempt and 29 to 98 ms before the 3rd, and the error came back 48
  to 152 ms after the call started. That matches Retry
  Behavior 2.1 for non-throttling errors (selected by `BehaviorVersion::latest()`):
  a 50 ms base doubling per attempt, with full jitter. `retry_after_ms` in the
  body is not read, and neither is the `Retry-After: 1` header the platform
  sends with it.
  The only explicit delay smithy-rs knows is the AWS `x-amz-retry-after`
  header, and its classifier isn't registered for a generic client; no
  classifier reads `Retry-After`. So the client retries inside the 1000 ms the
  server asked for. Honouring it would take a custom
  `ClassifyRetry` that reads the typed error and returns
  `RetryAction::retryable_error_with_explicit_delay`. With standard retries,
  connection-refused errors are retried too (3 attempts).
- **Dependencies:** the crates' default features include `rustls`, which turns
  on `aws-smithy-runtime/tls-rustls`, the *legacy* hyper 0.14 + rustls 0.21 +
  ring stack. It's compiled but unused (with a 2026 behavior version the new
  stack wins), and it roughly doubles the HTTP dependency tree (hyper 0.14,
  h2 0.3, rustls 0.21, ring). With
  `default-features = false, features = ["rt-tokio", "default-https-client"]`
  (as in `Cargo.toml`) you get only the stack that's used, and the lock
  file no longer carries rustls 0.21 / rustls-webpki 0.101, which have
  security advisories.
- Doc examples in the generated crates reference `hyper_rustls` and the
  deprecated `BehaviorVersion::v2026_11_17()`.
