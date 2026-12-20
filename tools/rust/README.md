# Rust tooling

Cross-platform tasks for the Rust example in [`../../rust/`](../../rust/).
Run from the repository root:

```sh
cargo run --manifest-path tools/rust/Cargo.toml -- fetch-model [BASE_URL]
cargo run --manifest-path tools/rust/Cargo.toml -- generate
```

- `fetch-model` downloads `GET <base>/smithy.json`, checks that it is a JSON
  object with a top-level `"smithy"` key, and writes the body byte for byte to
  `model/i6-api.smithy.json`. The base URL is the argument, else
  `$I6_BASE_URL`, else `https://localhost:8443`.
  It uses [reqwest](https://crates.io/crates/reqwest) 0.13 with its default
  features: rustls with the platform verifier, h2 or HTTP/1.1 by ALPN on
  `https://`, HTTP/1.1 on `http://`. reqwest is the usual Rust HTTP client, and
  a single GET doesn't need the smithy runtime plumbing that the generated
  crates' `aws-smithy-http-client` expects. On Linux the verifier loads the
  system roots through `rustls-native-certs`, which reads `SSL_CERT_FILE`, so a
  private CA is trusted the same way as in the examples:

  ```sh
  SSL_CERT_FILE=/tmp/i6-live-tls/ca.pem cargo run --manifest-path tools/rust/Cargo.toml -- fetch-model https://localhost:38445
  ```

  Against `https://localhost:38445` and `http://127.0.0.1:38445` it writes the
  same 24493 bytes as the committed model (`git diff model/` stays empty).
- `generate` runs smithy-rs through the shared Gradle build
  (`model/gradlew --quiet :rust:clean :rust:smithyBuild`, `gradlew.bat` on
  Windows; configuration in `model/codegen/rust/smithy-build.json`). Then it
  replaces `rust/clients/i6-echo-alpha` and `rust/clients/i6-echo-beta` with the
  plugin output (`rust-client-codegen`), unchanged. It needs a JDK, and
  running it twice leaves no diff.
