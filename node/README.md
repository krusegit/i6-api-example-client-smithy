# i6 API example client: Node.js / TypeScript (Smithy)

The whole example is one file, [`main.ts`](main.ts) (106 lines). Its core:

```ts
import { BadRequest, EchoAlpha, type EchoInput } from "@i6-example/echo-alpha-client";
import { EchoBeta, type ReverseInput } from "@i6-example/echo-beta-client";
import { NodeHttp2Handler } from "@smithy/node-http-handler";

// The proxy speaks only h2c; NodeHttp2Handler does h2c for an http:// endpoint.
const requestHandler = new NodeHttp2Handler({ requestTimeout: 4_000 });
const config = { endpoint: "http://127.0.0.1:8080", requestHandler, maxAttempts: 2 };
const alpha = new EchoAlpha(config);
const beta = new EchoBeta(config);

const echoRequest: EchoInput = { message: "hello i6 ", repeat: 3 };
const echo = await alpha.echo(echoRequest);         // echo.message, echo.repeated, echo.served_by

const reverseRequest: ReverseInput = { text: "Grüße, i6 ✓", tags: ["demo"], uppercase: true };
const reversed = await beta.reverse(reverseRequest); // "✓ 6I ,ESSÜRG", char_count 11

try {
  await alpha.echo({ message: "hello i6", repeat: 0 }); // breaks @range(min: 1)
} catch (err) {
  if (!(err instanceof BadRequest)) throw err;
  console.log(err.code, err.message, err.$metadata.httpStatusCode); // bad_request … 400
}
alpha.destroy(); // closes the HTTP/2 connection so the process can exit
beta.destroy();
```

The full file adds `--proxy URL` handling, the `info` calls, one
`PASS`/`FAIL` line per check, and the error handling for an unreachable proxy.
It also opens the handler's sockets itself so it can close them at the end;
see [h2c](#h2c).

The client classes, input/output types and error classes all come from
[smithy-typescript](https://github.com/smithy-lang/smithy-typescript), which
generates them from the platform's Smithy model
([`../model/i6-api.smithy.json`](../model/i6-api.smithy.json), as served at
`GET <proxy>/smithy.json`). The generated packages are in `clients/` and are
never edited.

## Use it in your own project

1. Copy `clients/echo-alpha/` and `clients/echo-beta/` into your project (or
   generate them there, see [Regenerate](#regenerate-the-clients)), and copy
   `main.ts`.
2. List the generated packages as workspaces and add the dependencies to your
   `package.json`:

   ```json
   "type": "module",
   "workspaces": ["clients/echo-alpha", "clients/echo-beta"],
   "scripts": {
     "build": "npm run build:cjs --workspaces && npm run build:types --workspaces"
   },
   "dependencies": {
     "@i6-example/echo-alpha-client": "0.1.0",
     "@i6-example/echo-beta-client": "0.1.0",
     "@smithy/node-http-handler": "4.14.2"
   }
   ```

3. Run `npm install`, then `npm run build`. The generated packages ship
   TypeScript sources; `build` compiles each one with its own `tsconfig` and
   TypeScript version into `dist-cjs/` (what Node loads) and `dist-types/`
   (what your type check reads). Their `build:es` target is skipped because
   its extensionless imports only work with a bundler. Their own `build`
   script is not used: it quotes arguments with `'…'`, which cmd.exe does not
   understand.

npm workspaces are the only glue here. They link the two packages into
`node_modules/@i6-example/` and install the packages' dependencies, all
pinned by one `package-lock.json`.

## Run

From this directory. Works in cmd.exe, PowerShell and POSIX shells.

```sh
npm ci                                       # exact locked versions
npm run build                                # compile the generated packages (once, and after regenerating)
npm run typecheck                            # tsc, stock strict, no emit
npm start -- --proxy http://127.0.0.1:8080   # or: node main.ts --proxy http://127.0.0.1:8080
```

Node 24 runs `main.ts` directly by stripping types, so there is no build
step for the example itself. `tsconfig.json` sets `verbatimModuleSyntax` and
`erasableSyntaxOnly`, so `tsc` rejects anything stripping can't handle.

The proxy URL comes from `--proxy URL`, else `$I6_PROXY_URL`, else
`http://127.0.0.1:8080`. Exit codes:

- `0`: every check passed.
- `1`: a check failed, an unexpected error occurred, or the proxy is
  unreachable. When it is unreachable, the example prints two lines (the URL,
  plus a `--proxy`/`I6_PROXY_URL` hint) and no stack trace.
- `2`: bad arguments.

Verified against the live platform: `All 10 checks passed.`, exit 0, in
0.8 s. Against `http://127.0.0.1:1` it exits 1 in 0.2 s; against an
unanswered address it exits 1 in 8.3 s.

## Regenerate the clients

The tooling is in [`../tools/node`](../tools/node), outside this project:

```sh
cd ../tools/node
npm run fetch-model -- --proxy http://127.0.0.1:8080   # refresh ../model/i6-api.smithy.json (verbatim)
npm run generate                                       # Gradle smithyBuild -> ../node/clients/<api>/
```

Then run `npm install` here, but only if a generated `package.json` changed
its dependencies, and `npm run build`. Generating twice gives byte-identical
files.

## Versions

| Tool | Version |
| --- | --- |
| Node.js / npm | 24.22.2 / 11.19.1 |
| smithy-typescript-codegen + smithy-aws-typescript-codegen | 0.56.0 (Smithy CLI 1.75.1, via `../model`) |
| @smithy/core, @smithy/types, @smithy/node-http-handler | 3.43.3, 4.21.0, 4.14.2 |
| @aws-sdk/core (restJson1 protocol), tslib | 3.982.2, 2.9.1 |
| TypeScript: example / generated packages | 7.1.2 / 5.8.3 |
| @types/node: example / generated packages | 24.19.5 / 20.19.43 |

Native Smithy path: the generator reads the Smithy model itself (shape IDs,
`@required`, error shapes with `@httpError`, restJson1 bindings) instead of
an OpenAPI translation of it. smithy-typescript is the generator behind the
AWS SDK for JavaScript v3. Its restJson1 support lives in
smithy-aws-typescript-codegen, so the runtime needs `@aws-sdk/core`.

Generator settings, in
[`../model/codegen/typescript/smithy-build.json`](../model/codegen/typescript/smithy-build.json):

- `packageManager: "npm"`: otherwise the generated scripts call yarn.
- `private: true`: the packages are never published.
- `requiredMemberMode: "strict"`: `@required` members are typed `string`, not
  `string | undefined`.

## h2c

The proxy speaks HTTP/2 over cleartext with prior knowledge only. The
generated `runtimeConfig.ts` defaults to `NodeHttpHandler` (HTTP/1.1), and
the live proxy rejects that with an unmodeled error:
`http_version_not_supported "This server only speaks HTTP/2 with prior
knowledge (h2c). …"`, status 505. The supported hook is the client's
`requestHandler` option.

`NodeHttp2Handler` from `@smithy/node-http-handler` works unchanged: for an
`http://` endpoint it calls `http2.connect("http://host:port")`, which is h2c.
One more thing is needed. Node does not abort a TCP connect that is still
pending when its HTTP/2 session is destroyed. After a timeout against a host
that never answers, the process would print the error and then hang for
minutes. `main.ts` therefore opens the sockets through the handler's
`nodeHttp2ConnectOptions.createConnection` option and destroys them at the
end.

Fast failure uses only supported options: `maxAttempts: 2` (default 3) and
`requestTimeout` (4 s without activity per attempt).

## Typed errors

The proxy answers `repeat: 0` with HTTP 400, header
`x-amzn-errortype: BadRequest`, and body `{"code","message"}`. The client
throws the generated `BadRequest` class (shape `i6#BadRequest`) with
`err.code`, `err.message` and `err.$metadata.httpStatusCode`. It does not
check `@range` before sending, and TypeScript cannot either: `repeat` is
`number`.

## Findings

**Caused by the served model:** none. The Smithy build validates the model
(`SUCCESS: Validated 919 shapes`), the generated packages compile without
diagnostics, and every operation and modeled error works over the wire.

**Generator-only:**

1. **The restJson1 `"http": ["h2c"]` list is ignored.**
   smithy-aws-typescript-codegen (`AddHttp2Dependency`) switches the default
   handler to `NodeHttp2Handler` only if the list contains `"h2"`. Users have
   to inject the handler themselves.
2. **AWS behaviour in a non-AWS client.** Every request sends
   `x-amz-user-agent: aws-sdk-js/0.1.0`, `amz-sdk-invocation-id` and
   `amz-sdk-request`. The client reads `AWS_MAX_ATTEMPTS`, `AWS_RETRY_MODE`
   and `~/.aws/config` for options not set in code. Each build logs
   ``[WARNING] No `aws.api#service` trait found on `i6.echo_alpha#EchoAlpha` ``
   about ten times.
3. **Strict required members print a warning on every build:**
   `[WARNING] By setting the required member mode to 'strict', a member that
   has the '@required' trait applied CANNOT be 'undefined'. …`.
4. **The generated `build` script** is yarn-based by default and uses POSIX
   quoting.
5. **Generated devDependencies** (`concurrently`, `downlevel-dts`,
   `premove`, TypeScript 5.8, `@types/node` 20) bring in 3 moderate
   `npm audit` advisories (`downlevel-dts` → `shelljs` → `glob`,
   GHSA-c6wh-w8c3-cv3g). None are runtime dependencies.
6. **Model `@default` values are not available at runtime**, and
   `Long`/`Integer` map to `number`, which loses precision above 2^53−1.
