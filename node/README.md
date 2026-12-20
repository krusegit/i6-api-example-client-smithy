# i6 API example client: Node.js / TypeScript (Smithy)

```ts
import { BadRequest, EchoAlpha, type EchoInput } from "@i6-example/echo-alpha-client";
import { EchoBeta } from "@i6-example/echo-beta-client";
import { H2cHandler } from "./h2c.ts";

const config = { endpoint: "http://127.0.0.1:8080", requestHandler: new H2cHandler(), maxAttempts: 2 };
const alpha = new EchoAlpha(config);
const beta = new EchoBeta(config);

const request: EchoInput = { message: "hello i6 ", repeat: 3 };
const reply = await alpha.echo(request);              // reply.message, reply.repeated, reply.served_by
const reversed = await beta.reverse({ text: "Grüße, i6 ✓", tags: ["a"], uppercase: true });

try {
  await alpha.echo({ message: "hello i6", repeat: 0 }); // violates @range(min: 1)
} catch (err) {
  if (!(err instanceof BadRequest)) throw err;
  console.log(err.code, err.message);                   // modeled members of i6#BadRequest
}
alpha.destroy(); // closes the HTTP/2 connection so the process can exit
beta.destroy();
```

The full example is [`src/main.ts`](src/main.ts). The clients, request and
response types, and error classes come from code that
[smithy-typescript](https://github.com/smithy-lang/smithy-typescript)
generates from the platform's Smithy model (`GET <proxy>/smithy.json`,
snapshotted in [`../model/i6-api.smithy.json`](../model/i6-api.smithy.json)).
Nothing in `generated/` is edited by hand.

## Commands

Run from this `node/` directory. They work in cmd.exe, PowerShell and POSIX
shells. `generate` also needs a JDK 17+ for the Gradle build in `../model`.

```sh
npm ci                                       # exact locked versions
npm run fetch-model -- --proxy http://127.0.0.1:8080   # refresh ../model/i6-api.smithy.json
npm run generate                             # Gradle smithyBuild -> generated/echo-alpha, generated/echo-beta
npm run build                                # compile the generated packages (tsc, their own tsconfig)
npm run typecheck                            # tsc --noEmit on the hand-written code
npm run lint                                 # Biome (warnings are errors) + 300-line limit
npm test                                     # node:test, no network
npm start -- --proxy http://127.0.0.1:8080   # run the example (same as: npm run i6-example --)
```

`build` must run once after `npm ci` and after every `generate`; the example
imports the compiled packages. If `generate` changes the dependencies in a
generated `package.json`, run `npm install` and commit `package-lock.json`.

The proxy URL comes from `--proxy URL`, else `$I6_PROXY_URL`, else
`http://127.0.0.1:8080`. The example prints one `PASS`/`FAIL` line per check
and `All N checks passed.` or `K of N checks FAILED.`. Exit codes: `0` all
passed; `1` failed checks, an unexpected error, or proxy unreachable (two
lines naming the URL and the `--proxy`/`I6_PROXY_URL` hint, no stack trace);
`2` bad arguments.

## Layout

| Path | Contents |
| --- | --- |
| `src/main.ts` | The example, top to bottom |
| `src/h2c.ts` | `H2cHandler`: the h2c request handler, plus `isConnectionError` |
| `src/checks.ts` | Expected values (pure functions) |
| `src/options.ts` | `--proxy` / `I6_PROXY_URL` handling |
| `generated/echo-alpha`, `generated/echo-beta` | **Generated** npm workspace packages `@i6-example/echo-alpha-client` / `@i6-example/echo-beta-client` |
| `scripts/` | `fetch-model`, `generate`, the line-limit check |
| `test/` | Unit tests; the generated clients against an in-process h2c server |

## Generator and versions

Native Smithy path: smithy-typescript's `typescript-client-codegen` plugin
reads the Smithy model directly, so the client sees everything the model
says (shape IDs, `@required`, error shapes with `@httpError`, restJson1
bindings), not a lossy OpenAPI translation of it. It is the generator behind
the AWS SDK for JavaScript v3.

| Tool | Version |
| --- | --- |
| Node.js / npm | 24.22.2 / 11.19.1 (`engines.node >= 24`) |
| smithy-typescript-codegen, smithy-aws-typescript-codegen | 0.56.0 (via `../model`, Smithy CLI 1.75.1) |
| @smithy/core, @smithy/types, @smithy/node-http-handler | 3.43.3, 4.21.0, 4.14.2 |
| @aws-sdk/core (restJson1 protocol), tslib | 3.982.2, 2.9.1 |
| TypeScript (hand-written code / generated packages) | 7.1.2 / 5.8.3 |
| @types/node (hand-written / generated) | 24.19.5 / 20.19.43 |
| @biomejs/biome | 2.6.11 |

Our own dependencies are pinned exactly in `package.json`; the generated
packages declare caret ranges, which `package-lock.json` pins.
`smithy-aws-typescript-codegen` is needed because the restJson1 protocol
generator lives there; the generated runtime uses `AwsRestJsonProtocol` from
`@aws-sdk/core`.

Generator settings (`../model/codegen/typescript/smithy-build.json`), all
documented smithy-typescript options:

- `packageManager: "npm"`: otherwise the generated scripts call `yarn`.
- `private: true`: the packages are never published.
- `requiredMemberMode: "strict"`: `@required` members are typed `string`
  instead of `string | undefined`. smithy-typescript prints a warning for this
  (see Findings).

### How the generated code is built

Each generated directory is an npm workspace package with its own
`tsconfig*.json` and its own TypeScript (`~5.8.3`, as the generator
declares). `npm run build` runs its `build:cjs` and `build:types` scripts,
giving `dist-cjs/` (what Node loads, via `main`) and `dist-types/` (what our
type check reads, via `types`). `build:es` is skipped: its output uses
extensionless imports that only bundlers resolve. This keeps the generated
code out of our strict `tsconfig.json`; it is only seen through its `.d.ts`
files, which pass under `strict`, `noUncheckedIndexedAccess` and
`exactOptionalPropertyTypes` with `skipLibCheck: false`. Biome only looks at
`src/`, `scripts/`, `test/` and the top-level JSON files.

The hand-written code is not compiled. Node 24 runs `.ts` files directly by
stripping types, and `erasableSyntaxOnly` makes `tsc` reject anything that
needs more than stripping. That is one less build step and no extra runtime
(`tsx`, `ts-node`).

`generate` is repeatable: generating twice leaves the files byte-identical
(checked by hashing `generated/` before and after). It keeps only the
git-ignored `node_modules/` inside each package; build output (`dist-*`) is
ignored by the `.gitignore` that smithy-typescript writes.

## h2c: what the generated client does and what this example does

The proxy speaks HTTP/2 over cleartext with prior knowledge only and answers
HTTP/1.x with 505. The generated `runtimeConfig.ts` defaults to
`NodeHttpHandler` (HTTP/1.1). A client built with only `endpoint` gets this
from the live proxy, as an unmodeled service error (no `x-amzn-errortype`
header):

```text
http_version_not_supported "This server only speaks HTTP/2 with prior knowledge (h2c). Retry with HTTP/2, e.g. curl --http2-prior-knowledge." 505
```

(`err.name`, `err.message`, `err.$metadata.httpStatusCode`). Against the
test suite's h2c-only server, which has no HTTP/1 fallback at all, the
request fails with `Parse Error: Expected HTTP/, RTSP/ or ICE/`.

The supported hook is the client's `requestHandler` option.
`NodeHttp2Handler` from `@smithy/node-http-handler` works as is: for an
`http://` endpoint it calls `http2.connect("http://host:port")`, and in Node
that is h2c with prior knowledge. Both clients share one handler, so both
APIs multiplex over one HTTP/2 connection.

`src/h2c.ts` subclasses it for one problem. When the host does not answer
the TCP connect at all (for example a firewalled address), the request times
out, but destroying the HTTP/2 session does not abort Node's pending TCP
connect. The process then hangs after printing the error, until the OS gives
up (minutes). `H2cHandler` passes its own `createConnection` through
`nodeHttp2ConnectOptions`, which is a supported handler option, and destroys
those sockets in `destroy()`. The generated clients' `destroy()` calls that.

Fast failure uses only supported options: `maxAttempts: 2` (default 3, the
standard retry mode) and the handler's `requestTimeout` of 4 s idle time per
attempt. Measured results: a refused connection fails in about 0.3 s, and an
unanswered TCP connect fails in about 8.2 s, then the process exits.

## Typed errors

The model's errors (`i6#BadRequest`, `i6#NotFound`, `i6#InternalError`, …)
become classes in each generated package. The proxy sends
`x-amzn-errortype: BadRequest`, and restJson1 deserialization throws
`BadRequest` with the modeled `code` and `message` (the message lands in
`Error.message`), plus `$metadata.httpStatusCode` (400). The bare name
resolves even though the service's namespace is `i6.echo_alpha` and the
error's is `i6`; an absolute `i6#BadRequest` works too (both are tested).
The client does not check `@range` before sending, so `repeat: 0` reaches
the server. TypeScript cannot catch it either: `repeat` is typed `number`.

## Findings

Checked against the live platform: `fetch-model` wrote the served
`/smithy.json` (12480 bytes), then `generate`, `build` and the example
passed (`All 13 checks passed.`, exit 0).

### (a) Caused by the served model

- None. The Smithy build validates the model without errors
  (`SUCCESS: Validated 919 shapes`, prelude included), the generated
  packages compile without diagnostics, and every operation and modeled
  error works over the wire. The warnings in (b) come from the generator,
  not from the model's content.

### (b) Generator-only quirks

1. **The restJson1 `http` list is not used to pick HTTP/2 cleartext.**
   smithy-aws-typescript-codegen's `AddHttp2Dependency` switches the default
   handler to `NodeHttp2Handler` only if the protocol trait's `http` list
   contains `"h2"`. A model declaring `"http": ["h2c"]` still gets
   `NodeHttpHandler` (HTTP/1.1) in `runtimeConfig.ts`, so every user must
   inject the handler themselves.
2. **AWS defaults in a non-AWS client.** Every request carries
   `x-amz-user-agent: aws-sdk-js/0.1.0`, an AWS-style `user-agent`,
   `amz-sdk-invocation-id` and `amz-sdk-request: attempt=1; max=2`. The
   runtime also reads `AWS_MAX_ATTEMPTS`, `AWS_RETRY_MODE`,
   `AWS_DEFAULTS_MODE` and `~/.aws/config` when options are not set in code.
   Each projection logs `[WARNING] No `aws.api#service` trait found on
   `i6.echo_alpha#EchoAlpha`` about ten times.
3. **Strict required members warn.** `requiredMemberMode: "strict"` logs
   `[WARNING] By setting the required member mode to 'strict', a member that
   has the '@required' trait applied CANNOT be 'undefined'. It will be
   considered a BACKWARDS INCOMPATIBLE change for Smithy services even when
   the required constraint is dropped from a member.` The default
   (`nullable`) types every required output member as `T | undefined`.
4. **Generated build scripts are yarn- and POSIX-shell-specific.** By
   default `build` is `concurrently 'yarn:build:cjs' ...`. With
   `packageManager: "npm"` it becomes `concurrently 'npm:build:cjs' ...`, but
   the single quotes still break under cmd.exe. This example calls the
   per-target `tsc -p` scripts instead.
5. **Heavy, partly vulnerable dev tooling.** Each generated package
   devDepends on `concurrently`, `downlevel-dts`, `premove`, TypeScript 5.8
   and `@types/node` 20. `npm audit` reports 3 moderate advisories, all
   through `downlevel-dts` → `shelljs` → `glob` (GHSA-c6wh-w8c3-cv3g). None
   of these are runtime dependencies.
6. **Model defaults are not available at runtime.** `@default(1)` and
   `@default(false)` appear in neither the types nor the schemas, so
   `src/checks.ts` repeats them.
7. **`Long`/`Integer` are `number`.** There is no bigint mapping (the
   `bigNumberMode` setting does not cover `Long`), so values above 2^53−1
   would lose precision.
8. **The Gradle task ignores the model file.** The Smithy Gradle plugin does
   not treat the snapshot listed under `sources` in `smithy-build.json` as a
   task input, so `smithyBuild` stayed `UP-TO-DATE` after the model changed.
   `../model/codegen/typescript/build.gradle.kts` now declares it, the same
   way the openapi subproject does.
