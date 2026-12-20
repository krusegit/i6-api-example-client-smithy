# tools/node

Refreshes the model snapshot and regenerates the TypeScript clients used by
[`../../node`](../../node). Needs Node.js 24+ (it runs the `.ts` files
directly) and, for `generate`, a JDK 17+ for the Gradle build in
[`../../model`](../../model). No dependencies, so no `npm install` is needed.

```sh
npm run fetch-model -- [BASE_URL]   # GET <base>/smithy.json -> ../../model/i6-api.smithy.json (verbatim)
npm run generate                    # gradlew :typescript:smithyBuild -> ../../node/clients/<api>/
```

`fetch-model` takes its base URL from the first argument, else
`$I6_BASE_URL`, else `https://localhost:8443`. It uses Node's built-in
`fetch` (HTTP/1.1 over TLS or cleartext), requires HTTP 200 and a JSON object
with a top-level `"smithy"` key, and writes the body byte for byte. A private
CA is trusted through Node's standard `NODE_EXTRA_CA_CERTS` variable:

```sh
NODE_EXTRA_CA_CERTS=/tmp/i6-live-tls/ca.pem npm run fetch-model -- https://localhost:38445
```

Against `https://localhost:38445` and `http://127.0.0.1:38445` it writes the
same 24493 bytes that are committed, so `git diff model/` stays empty. When
the platform can't be reached it prints the error code (`ECONNREFUSED`,
`UNABLE_TO_VERIFY_LEAF_SIGNATURE`, …) and a hint, and exits 1.

`generate` runs the Gradle wrapper (`gradlew.bat` on Windows, `./gradlew`
elsewhere) in `../../model`. Then, for `echo-alpha` and `echo-beta`, it
empties `../../node/clients/<api>/` (keeping only `node_modules/`) and copies
the smithy-typescript output into it unchanged. Running it twice gives
byte-identical files. Afterwards, in `../../node`, run `npm install` (only if
the dependencies of a generated `package.json` changed) and `npm run build`.

The generator settings are in
[`../../model/codegen/typescript/smithy-build.json`](../../model/codegen/typescript/smithy-build.json).
