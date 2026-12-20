# tools/node

Refreshes the model snapshot and regenerates the TypeScript clients used by
[`../../node`](../../node). Needs Node.js 24+ (it runs the `.ts` files
directly) and, for `generate`, a JDK 17+ for the Gradle build in
[`../../model`](../../model). No dependencies, so no `npm install` is needed.

```sh
npm run fetch-model -- --proxy http://127.0.0.1:8080   # GET <proxy>/smithy.json -> ../../model/i6-api.smithy.json (verbatim)
npm run generate                                       # gradlew :typescript:smithyBuild -> ../../node/clients/<api>/
```

`fetch-model` uses `--proxy URL`, else `$I6_PROXY_URL`, else
`http://127.0.0.1:8080`. It speaks HTTP/2 cleartext with prior knowledge
(`node:http2`), requires HTTP 200 and a JSON object with a top-level
`"smithy"` key, and writes the body byte for byte.

`generate` runs the Gradle wrapper (`gradlew.bat` on Windows, `./gradlew`
elsewhere) in `../../model`. Then, for `echo-alpha` and `echo-beta`, it
empties `../../node/clients/<api>/` (keeping only `node_modules/`) and copies
the smithy-typescript output into it unchanged. Running it twice gives
byte-identical files. Afterwards, in `../../node`, run `npm install` (only if
the dependencies of a generated `package.json` changed) and `npm run build`.

The generator settings are in
[`../../model/codegen/typescript/smithy-build.json`](../../model/codegen/typescript/smithy-build.json).
