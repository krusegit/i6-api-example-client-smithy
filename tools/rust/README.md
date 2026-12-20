# Rust tooling

Cross-platform tasks for the Rust example in [`../../rust/`](../../rust/).
Run from the repository root:

```sh
cargo run --manifest-path tools/rust/Cargo.toml -- fetch-model [--proxy URL]
cargo run --manifest-path tools/rust/Cargo.toml -- generate
```

- `fetch-model` downloads `GET <proxy>/smithy.json` over HTTP/2 cleartext
  (prior knowledge), checks that it is a JSON object with a top-level
  `"smithy"` key and writes the body byte-for-byte to
  `model/i6-api.smithy.json`. The proxy is `--proxy`, else `$I6_PROXY_URL`,
  else `http://127.0.0.1:8080`.
- `generate` runs smithy-rs through the shared Gradle build
  (`model/gradlew --quiet :rust:clean :rust:smithyBuild`, `gradlew.bat` on
  Windows; configuration in `model/codegen/rust/smithy-build.json`). Then it
  replaces `rust/clients/i6-echo-alpha` and `rust/clients/i6-echo-beta` with the
  plugin output (`rust-client-codegen`), unchanged. It needs a JDK, and
  running it twice leaves no diff.
