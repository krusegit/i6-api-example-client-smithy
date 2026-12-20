# i6 API example client (Rust, smithy-rs)

The same example written two ways, each a single `src/main.rs` that calls the
i6 platform through clients [smithy-rs](https://github.com/smithy-lang/smithy-rs)
generated from the platform's Smithy model. Both use the generated crates'
**default HTTP stack**, with nothing custom in the transport.

- [`idiomatic/src/main.rs`](idiomatic/src/main.rs) (298 lines) is written the way
  most Rust code is: `?`, `assert_eq!`, `expect`, `match` with a `panic!` arm, and
  default lints.
- [`functional/src/main.rs`](functional/src/main.rs) (299 lines) has a functional
  core and an imperative shell. The cases are data (`Case(name, Call, expected
  Seen, attempts)`). Pure functions turn each reply into a `Seen` value, matching
  the generated `EchoError` and `TransformError` on the variants they check and
  reading any other error by its wire code and message, then judge and render the
  report. The async shell (`send`, `main`) only does I/O. It uses strict lints,
  with no `unwrap`, `expect`, `panic` or indexing.

Each one runs the same calls:

1. `echo` with only `message`, so the server applies its defaults (`repeat` 1,
   `style` plain), then `echo` with `style: shout` and `repeat: 2`;
2. `transform` with one step of each union variant (`reverse`, `case`,
   `replace`, `truncate`), printing the result, every applied step and the
   `stats` map;
3. the typed errors, each one arriving as a variant of the generated error enum:
   `ForbiddenWord` (`word`), `QuotaExceeded` (`retry_after_ms`, plus how many
   attempts the retry strategy made and when), `ValidationError` (`field` and
   `reason`) for `repeat: 0`, for 17 steps and for an empty `replace.from` in
   step 1, and `ResultTooLarge` (`step_index`, `max_chars`) for two steps that
   each multiply the text by 64;
4. an error the operation doesn't model: `info` through a client whose base URL
   ends in `//`, so it requests `//echo-alpha/info`. The platform answers 400
   `ValidationError` (empty path segment), and `Info` declares no 400.

`idiomatic` against `https://localhost:8443`:

```text
base URL https://localhost:8443
echo: "hello i6" repeated=1 style=plain served_by=echo-alpha
echo shout x2: "HELLO I6 HELLO I6 " style=shout
transform: "DLR0W 6I"
  step 0 reverse: "dlrow 6i ,olleH"
  step 1 case: "DLROW 6I ,OLLEH"
  step 2 replace: "DLR0W 6I ,0LLEH"
  step 3 truncate: "DLR0W 6I"
  stats {"chars_in": 15, "chars_out": 8, "steps": 4}
ForbiddenWord: word="secret" (the message contains the forbidden word `secret`)
QuotaExceeded: retry_after_ms=1000
  3 attempts, sent at [0, 52, 84] ms, gave up after 88 ms
ValidationError: field="repeat" reason="must be at least 1, got 0"
ValidationError: field="steps" reason="must have at most 16 items"
ValidationError: field="steps[1].replace.from" reason="must be at least 1 characters long"
ResultTooLarge: step_index=1 max_chars=10000
unhandled error (ValidationError): code=Some("ValidationError") message=Some("empty path segment") field=""
All checks passed.
```

`functional` against `http://127.0.0.1:8443`:

```text
base URL http://127.0.0.1:8443
echo (defaults): "hello i6" repeated=1 style=plain
echo shout x2: "HELLO I6 HELLO I6 " repeated=2 style=shout
transform: "DLR0W 6I"
  0 reverse "dlrow 6i ,olleH"
  1 case "DLROW 6I ,OLLEH"
  2 replace "DLR0W 6I ,0LLEH"
  3 truncate "DLR0W 6I"
  stats {"chars_in": 15, "chars_out": 8, "steps": 4}
echo secret: ForbiddenWord("secret")
echo quota: QuotaExceeded(1000)
  3 attempts, sent at [0, 22, 86] ms
echo repeat=0: ValidationError("repeat", "must be at least 1, got 0")
transform 17 steps: ValidationError("steps", "must have at most 16 items")
transform replace "": ValidationError("steps[1].replace.from", "must be at least 1 characters long")
transform too large: ResultTooLarge(1, 10000)
info at <base>//: Error("ValidationError", "empty path segment")
10 of 10 checks passed.
```

## The idiomatic example

The client setup and a few of the calls from `idiomatic/src/main.rs`:

```rust
let timeouts = TimeoutConfig::builder().operation_timeout(Duration::from_secs(10)).build();
let alpha = i6_echo_alpha::Client::from_conf(
    i6_echo_alpha::Config::builder()
        .behavior_version(BehaviorVersion::latest())
        .endpoint_url(&base_url)
        .retry_config(RetryConfig::standard()) // generic Smithy clients don't retry by default
        .timeout_config(timeouts.clone())
        .build(),
);
// ... beta is built the same way ...

let reply = alpha.echo().message("hello i6").send().await?; // repeat and style are omitted
assert_eq!(reply.style(), &EchoStyle::Plain);

let reply = beta
    .transform()
    .text("Hello, i6 world")
    .steps(TransformUnion::Reverse(ReverseStruct::builder().build()))
    .steps(TransformUnion::Case(Case::builder().style(CaseStyle::Upper).build()?))
    .steps(TransformUnion::Replace(Replace::builder().from("O").to("0").build()?))
    .steps(TransformUnion::Truncate(Truncate::builder().max_chars(8).build()?))
    .send()
    .await?;
for step in reply.applied() {
    println!("  step {} {}: {:?}", step.step_index(), step.kind(), step.output());
}

let err = alpha.echo().message("top Secret plan").send().await.expect_err("accepted");
match err.into_service_error() {
    EchoError::ForbiddenWord(e) => assert_eq!(e.word(), "secret"),
    other => panic!("expected ForbiddenWord, got {other:?}"),
}

// `Attempts` is a 15-line `Intercept` impl that notes when each HTTP attempt is sent.
let attempts = Attempts::default();
let err = alpha.echo().message("trigger:quota")
    .customize().interceptor(attempts.clone())
    .send().await.expect_err("accepted");
match err.into_service_error() {
    EchoError::QuotaExceeded(e) => println!("retry_after_ms={}", e.retry_after_ms()),
    other => panic!("expected QuotaExceeded, got {other:?}"),
}

// An error `Info` doesn't model lands in the enum's catch-all, with its code and message.
let config = alpha.config().to_builder().endpoint_url(format!("{base_url}//"));
let typo = i6_echo_alpha::Client::from_conf(config.build());
match typo.info().send().await.expect_err("accepted").into_service_error() {
    modeled @ (InfoError::NotFound(_) | InfoError::InternalError(_)) => panic!("{modeled:?}"),
    unmodeled => {
        assert_eq!(unmodeled.code(), Some("ValidationError")); // ProvideErrorMetadata
        let source = unmodeled.source().expect("the decoded error");
        let typed: &ValidationError = source.downcast_ref().expect("a ValidationError");
        assert_eq!(typed.reason(), "empty path segment");
    }
}
```

## The functional example

The cases are a table; the shell turns a `Call` into a generated-client call,
and pure functions read the result:

```rust
Case("echo secret", echo("top Secret plan", None, None), Seen::ForbiddenWord("secret".to_owned()), 1),
// @retryable: 3 attempts, with the strategy's own backoff (`Retry-After` isn't read).
Case("echo quota", echo("trigger:quota", None, None), Seen::QuotaExceeded(1000), 3),
Case("info at <base>//", Call::InfoTypo, error("ValidationError", "empty path segment"), 1),

async fn send((alpha, beta): &(Alpha, Beta), call: Call) -> Result<Seen, String> {
    match call {
        Call::Echo(message, repeat, style) => {
            let echo = alpha.echo().message(message).set_repeat(repeat);
            observe(echo.set_style(style).send().await, echo_seen, echo_error)
        }
        Call::Transform(text, steps) => {
            let transform = beta.transform().text(text).set_steps(Some(steps));
            observe(transform.send().await, transform_seen, transform_error)
        }
    }
}

fn echo_error(error: &EchoError) -> Seen {
    match error {
        EchoError::ForbiddenWord(e) => Seen::ForbiddenWord(e.word().to_owned()),
        EchoError::QuotaExceeded(e) => Seen::QuotaExceeded(e.retry_after_ms()),
        EchoError::ValidationError(e) => invalid(e.field(), e.reason()),
        other => error_seen(other), // NotFound, InternalError, ... and the catch-all
    }
}

fn error_seen(error: &impl ProvideErrorMetadata) -> Seen {
    let (code, message) = (error.code().unwrap_or_default(), error.message());
    Seen::Error(code.to_owned(), message.unwrap_or_default().to_owned())
}
```

`observe` maps `SdkError::ServiceError` to the typed error, and
`DispatchFailure`/`TimeoutError` (no HTTP response) to "platform unreachable".
`Info` goes straight to `error_seen`: `InfoError` has no `ValidationError`
variant, so a `ValidationError` code there can only come through the catch-all.
`parse_config` trims trailing slashes from the base URL; the `<base>//` client
is built on purpose, from the same config.
The case table is `#[rustfmt::skip]` so that each case stays on one line.

`functional/Cargo.toml` has its own `[lints]` table: the platform workspace's
rustc and clippy lints (`warnings`, `missing_docs` and the like denied;
clippy `all`, `pedantic`, `nursery` and `cargo` plus a set of restriction
lints such as `unwrap_used`, `expect_used`, `panic`, `indexing_slicing`,
`arithmetic_side_effects`, `as_conversions` and `allow_attributes`).
One exception: `clippy::multiple_crate_versions` is allowed, because the
smithy, hyper and rustls dependency trees contain two majors of some crates,
which an application can't change. There is no `[workspace.lints]`, so
`idiomatic` gets only the default lints.

## Use it in your own project

1. Generate the clients (see [Regenerate](#regenerate-the-clients)), or copy
   `clients/i6-echo-alpha` and `clients/i6-echo-beta` into your project.
2. Copy one of the `main.rs` files to `src/main.rs` and add these to your
   `Cargo.toml` (the same lines are in `idiomatic/Cargo.toml` and
   `functional/Cargo.toml`):

   ```toml
   [dependencies]
   # The stock HTTPS client (hyper 1 + rustls 0.23) and the tokio runtime, without
   # the unused legacy connector that the default `rustls` feature adds.
   i6-echo-alpha = { path = "clients/i6-echo-alpha", default-features = false, features = ["rt-tokio", "default-https-client"] }
   i6-echo-beta = { path = "clients/i6-echo-beta", default-features = false, features = ["rt-tokio", "default-https-client"] }
   tokio = { version = "1.54.2", features = ["macros", "rt"] }
   ```

   Everything else comes from the generated crates' re-exports
   (`i6_echo_alpha::config::{retry::RetryConfig, timeout::TimeoutConfig,
   Intercept, ...}`), so you don't add the `aws-smithy-*` crates yourself.
3. If the platform uses a private CA (like the local dev setup), point
   `SSL_CERT_FILE` at it. Nothing about the CA is in the code.

## Run

From this directory:

```sh
export SSL_CERT_FILE=/path/to/ca.pem   # only for a private CA
cargo run -p idiomatic -- https://localhost:8443
I6_BASE_URL=http://127.0.0.1:8443 cargo run -p functional
cargo clippy --all-targets    # functional: strict lints, all denied; idiomatic: default lints
cargo fmt --check
```

The base URL is the first argument, else `$I6_BASE_URL`, else
`https://localhost:8443`.

Exit codes: 0 when all checks pass. `functional` exits 1 on a failed check or an
unreachable platform, and 2 on bad arguments. `idiomatic` panics on a failed
`assert_eq!` or an unexpected error variant (exit 101), and exits 1 when the
first call can't reach the platform. Both print the same one-line message then:

```text
cannot reach the i6 platform at https://localhost:38499: dispatch failure: io error: client error (Connect): tcp connect error: Connection refused (os error 111)
```

Without `SSL_CERT_FILE`, the private-CA endpoint fails the same way with
`... client error (Connect): TLS handshake failed: invalid peer certificate: UnknownIssuer`.
A refused connection is classified as transient and retried (3 attempts, about
80 ms in total). An unroutable address hits the default 3.1 s connect timeout on
each attempt, and the 10 s `operation_timeout` bounds the whole call, retries
included, so a hung server can't block it either.

`Cargo.toml` here is a minimal workspace, so both examples share one
`Cargo.lock`. `clients/` is excluded from it: the generated crates are plain
path dependencies, so `cargo clippy` and `cargo fmt` never lint or reformat
them (rustfmt would change 276 hunks in `i6-echo-alpha` and 389 in `i6-echo-beta`).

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

- With `BehaviorVersion::latest()` the generated crates use the default HTTPS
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

By inspection of the generated code unless marked *observed live*.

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
  `<base>/` is harmless (*observed live*: every check passes with
  `https://localhost:8443/`), but `<base>//` sends `GET //echo-alpha/info`,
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
- **Maps:** `stats` is `HashMap<String, i64>` (unordered; the examples sort it
  into a `BTreeMap` for printing).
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
  `RetryConfig::disabled()`, so both examples set `RetryConfig::standard()` (3
  attempts). The generated operation registers `ModeledAsRetryableClassifier`
  and `TransientErrorClassifier`, so `QuotaExceeded` (429, `@retryable`,
  `ErrorKind::ClientError`) is retried. *Observed live* via the interceptor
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
  `RetryAction::retryable_error_with_explicit_delay`. Connection-refused errors
  are retried too (3 attempts).
- **Dependencies:** the crates' default features include `rustls`, which turns
  on `aws-smithy-runtime/tls-rustls`, the *legacy* hyper 0.14 + rustls 0.21 +
  ring stack. It's compiled but unused (with a 2026 behavior version the new
  stack wins), and it roughly doubles the HTTP dependency tree (hyper 0.14,
  h2 0.3, rustls 0.21, ring). With
  `default-features = false, features = ["rt-tokio", "default-https-client"]`
  (what both examples use) you get only the stack that's used, and the lock
  file no longer carries rustls 0.21 / rustls-webpki 0.101, which have
  security advisories.
- Doc examples in the generated crates reference `hyper_rustls` and the
  deprecated `BehaviorVersion::v2026_11_17()`.
