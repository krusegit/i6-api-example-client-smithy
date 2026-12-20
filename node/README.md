# i6 API example client: Node.js / TypeScript (Smithy)

The whole example is one file, [`main.ts`](main.ts) (205 lines). Its core:

```ts
import { EchoAlpha, EchoStyle, QuotaExceeded } from "@i6-example/echo-alpha-client";
import { CaseStyle, EchoBeta, ResultTooLarge, type TransformUnion } from "@i6-example/echo-beta-client";

// Default HTTP stack; a private CA is trusted through NODE_EXTRA_CA_CERTS.
const alpha = new EchoAlpha({ endpoint: baseUrl });
const beta = new EchoBeta({ endpoint: baseUrl });

const shout = await alpha.echo({ message: "hello i6 ", repeat: 2, style: EchoStyle.SHOUT });
// shout.message === "HELLO I6 HELLO I6 ", shout.style === "shout"

const steps: TransformUnion[] = [
  { reverse: {} },
  { case: { style: CaseStyle.UPPER } },
  { replace: { from: "O", to: "0" } },
  { truncate: { max_chars: 8 } },
];
const out = await beta.transform({ text: "Hello, i6 world", steps });
// out.result === "DLR0W 6I"; out.applied[i] = { step_index, kind, step, output }
// out.stats: Record<string, number> = { chars_in: 15, chars_out: 8, steps: 4 }

try {
  await alpha.echo({ message: "trigger:quota" });
} catch (err) {
  if (!(err instanceof QuotaExceeded)) throw err;
    console.log(err.retry_after_ms, err.$metadata.attempts, err.$metadata.totalRetryDelay); // 1000 3 2842
}

const growing: TransformUnion[] = [
  { replace: { from: "x", to: "y".repeat(64) } },
  { replace: { from: "y", to: "z".repeat(64) } },
];
try {
  await beta.transform({ text: "x".repeat(10), steps: growing });
} catch (err) {
  if (!(err instanceof ResultTooLarge)) throw err;
  console.log(err.step_index, err.max_chars); // 1 10000
}
```

The full file also sends `echo` with only `message` (server-side defaults),
checks the typed errors `ForbiddenWord` (`word`) and `ValidationError`
(`field`, `reason`: `repeat` 0, 17 transform steps, an empty `replace.from`),
and calls `info` through `<base>//` to get an error the operation does not
declare (see [Typed errors](#how-the-generated-client-behaves)). It prints
one `PASS`/`FAIL` line per check.

The client classes, input/output types, enums, unions and error classes all
come from [smithy-typescript](https://github.com/smithy-lang/smithy-typescript),
which generates them from the platform's Smithy model
([`../model/i6-api.smithy.json`](../model/i6-api.smithy.json), as served at
`GET <base>/smithy.json`). The generated packages are in `clients/` and are
never edited.

## Use it in your own project

1. Copy `clients/echo-alpha/` and `clients/echo-beta/` into your project (or
   generate them there, see [Regenerate](#regenerate-the-clients)), and copy
   `main.ts`.
2. List the generated packages as workspaces and add them as dependencies in
   your `package.json`:

   ```json
   "type": "module",
   "workspaces": ["clients/echo-alpha", "clients/echo-beta"],
   "scripts": {
     "build": "npm run build:cjs --workspaces && npm run build:types --workspaces"
   },
   "dependencies": {
     "@i6-example/echo-alpha-client": "0.1.0",
     "@i6-example/echo-beta-client": "0.1.0"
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

From this directory. Works in cmd.exe, PowerShell and POSIX shells (the
`VAR=value` prefix is POSIX; elsewhere set the variable first).

```sh
npm ci                                       # exact locked versions
npm run build                                # compile the generated packages (once, and after regenerating)
npm run typecheck                            # tsc, stock strict, no emit
NODE_EXTRA_CA_CERTS=/path/to/ca.pem node main.ts https://localhost:8443
```

Node 24 runs `main.ts` directly by stripping types, so there is no build
step for the example itself. `tsconfig.json` sets `verbatimModuleSyntax` and
`erasableSyntaxOnly`, so `tsc` rejects anything stripping can't handle.

The base URL comes from the first argument, else `$I6_BASE_URL`, else
`https://localhost:8443`. If the platform's certificate is signed by a
private CA, point Node's standard variable `NODE_EXTRA_CA_CERTS` at the CA's
PEM file. Node reads it once at startup; nothing in `main.ts` loads
certificates or turns off verification. Exit codes:

- `0`: every check passed.
- `1`: a check failed, an unexpected error occurred, or the platform could
  not be reached (one line: the URL with the error code, e.g.
  `ECONNREFUSED` or `UNABLE_TO_VERIFY_LEAF_SIGNATURE`; no stack trace).
- `2`: bad arguments.

Output against the live platform (`https://localhost:8443`, exit 0, 3.3 s,
most of it the retried `QuotaExceeded`; `http://127.0.0.1:8443` gives the
same):

```text
echo: "hello i6" x1 style=plain
  PASS echo defaults
echo: "HELLO I6 HELLO I6 " x2 style=shout
  PASS echo shout
ForbiddenWord: word=secret (the message contains the forbidden word `secret`)
  PASS ForbiddenWord.word
QuotaExceeded: retry_after_ms=1000 attempts=3 backoff=2842 ms
  PASS QuotaExceeded
ValidationError: field=repeat reason=must be at least 1, got 0
  PASS ValidationError repeat
transform: "DLR0W 6I"
    [0] reverse  reverse                -> "dlrow 6i ,olleH"
    [1] case     case upper             -> "DLROW 6I ,OLLEH"
    [2] replace  replace "O" by "0"     -> "DLR0W 6I ,0LLEH"
    [3] truncate truncate to 8          -> "DLR0W 6I"
    stats: chars_in=15 chars_out=8 steps=4
  PASS transform.result
  PASS applied kinds
  PASS applied outputs
  PASS applied steps round-trip
  PASS stats
ValidationError: field=steps reason=must have at most 16 items
  PASS ValidationError 17 steps
ValidationError: field=steps[1].replace.from reason=must be at least 1 characters long
  PASS ValidationError empty pattern
ResultTooLarge: step_index=1 max_chars=10000
  PASS ResultTooLarge
info via https://localhost:8443//: ValidationError ($fault=client, HTTP 400): empty path segment
  PASS undeclared error
  PASS undeclared error typed
All 15 checks passed.
```

With nothing listening, the client retries `ECONNREFUSED` (3 attempts) and the
example exits 1 after about 0.3 s. Without `NODE_EXTRA_CA_CERTS` it exits 1
with `UNABLE_TO_VERIFY_LEAF_SIGNATURE` (not retried).

## Regenerate the clients

The tooling is in [`../tools/node`](../tools/node), outside this project:

```sh
cd ../tools/node
NODE_EXTRA_CA_CERTS=/path/to/ca.pem npm run fetch-model -- https://localhost:8443   # refresh ../model/i6-api.smithy.json (verbatim)
npm run generate                                                                     # Gradle smithyBuild -> ../node/clients/<api>/
```

Then run `npm install` here, but only if a generated `package.json` changed
its dependencies, and `npm run build`. Generating twice gives byte-identical
files.

## Versions

| Tool | Version |
| --- | --- |
| Node.js / npm | 24.22.2 / 11.19.1 |
| smithy-typescript-codegen + smithy-aws-typescript-codegen | 0.56.0 (Smithy CLI 1.75.1, via `../model`) |
| @smithy/core, @smithy/types, @smithy/node-http-handler | 3.43.3, 4.21.0, 4.14.2 (dependencies of the generated packages) |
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

## How the generated client behaves

**Transport.** The generated `runtimeConfig.ts` uses `NodeHttpHandler` from
`@smithy/node-http-handler`, which is `node:https` / `node:http`. It offers
no ALPN, so it speaks HTTP/1.1 over TLS on `https://` and cleartext HTTP/1.1
on `http://`. The model's restJson1 `http: ["h2", "http/1.1"]` list is not
used (see [Findings](#findings)). Certificates are checked against Node's
default store plus `NODE_EXTRA_CA_CERTS`. The default handler sets no connect
timeout: against an address that never answers, each of the 3 attempts waits
for the OS TCP timeout. Passing options, not a handler, keeps the default
handler and bounds that: `new EchoAlpha({ endpoint, requestHandler: {
connectionTimeout: 2_000 } })` fails after about 6 s with `TimeoutError`.
No sockets need closing at the end: idle keep-alive sockets do not hold the
process open.

**Typed errors.** One class per error shape, each a subclass of the
package's `EchoAlphaServiceException` / `EchoBetaServiceException` with the
modeled members as fields (`word`, `retry_after_ms`, `field`/`reason`,
`step_index`/`max_chars`) and `$metadata.httpStatusCode`. `instanceof` works
for every one. The error is chosen by the `x-amzn-errortype` header, else the
body's `code`, never by status alone. Each package has its own copy of the
shared `i6#…` errors, so check `ValidationError` against the package whose
client threw it.

**Errors an operation does not declare.** The class is looked up by name
among all error shapes of the service, not the operation's own list. `Info`
declares no 400, yet the platform's 400 `ValidationError` for an empty path
segment arrives as the typed `ValidationError` (`field` `""`, `reason`
`empty path segment`, `$fault` `client`, one attempt). The client builds the
path by appending the operation path to the base URL's path as a string, and
drops only a bare `/`: `<base>/` sends `/echo-alpha/info`, but `<base>//`
sends `///echo-alpha/info`, and a base path ending in `/` (`<base>/i6/`)
sends `/i6//echo-alpha/info`. `main.ts` uses `<base>//` to trigger it. An
error name the service does not model at all (none is reachable on the live
platform; checked with a stubbed response) becomes the base
`…ServiceException` with `name` set to that name, `$fault` from the status
(`client` below 500), `message` from the body, and the body's other members
as untyped extra properties.

**@retryable.** `QuotaExceeded` gets `$retryable = {}`. The standard retry
strategy (default 3 attempts) retries it: HTTP 429 classifies it as a
throttling error, and `$retryable` alone would make it a transient one.
The platform sends `Retry-After: 1` with it, and the client honours that
header: each retry waits `max(jittered backoff, Retry-After)` (the backoff is
random × 1 s, then random × 2 s for throttling; the header wait is capped at
backoff + 5 s). Observed live: `$metadata.attempts` 3 and `totalRetryDelay`
2.0–2.8 s over eight runs (before the header was sent: 1.4–2.1 s). It would
read `x-amz-retry-after` the same way, but not the body's `retry_after_ms`.

**Enums** are a `const` object (`EchoStyle.SHOUT === "shout"`) plus a union
of string literals. Values the client doesn't know pass through unchanged as
plain strings (`"loud"` stays `"loud"`), although the type claims otherwise.

**Unions** are objects with exactly one member set. An unknown variant in a
response becomes `{ $unknown: ["rot13", { … }] }`. Sending `$unknown` writes
it back as `{"rot13": …}`, which the platform rejects with `ValidationError`.

**Maps** become `Record<string, number>`. `Long` and `Integer` map to
`number`, so values above 2^53−1 lose precision.

**Defaults and constraints.** Members with a model `@default` are optional in
the input types and omitted when unset (the request body is just
`{"message": …}`); the server applies the defaults. `@range` and `@length` are
not checked client-side: `repeat: 0`, a 10 001-character message, 17
transform steps and an empty `replace.from` reach the server and come back as
`ValidationError` with the member's path in `field` (`steps[1].replace.from`).

## Findings

**Caused by the served model:** none. Every operation, enum, union, map and
modeled error works over the wire.

**Generator-only:**

1. **The restJson1 `http` list is ignored.** smithy-aws-typescript-codegen
   0.56.0 (`AddHttp2Dependency.isHttp2Applicable`) and smithy-typescript-codegen
   (`integration.AddHttp2Dependency.requiresHttp2ForEventStreams`) switch the
   default handler to `NodeHttp2Handler` only when the protocol trait's
   **`eventStreamHttp`** list contains `"h2"`; neither reads `http`. So
   `"http": ["h2", "http/1.1"]` leaves the default at `NodeHttpHandler`
   (HTTP/1.1). That is harmless now that the platform also speaks HTTP/1.1.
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
   `premove`, TypeScript 5.8, `@types/node` 20) bring in an old `glob`
   (`downlevel-dts` → `shelljs` 0.8 → `glob` 7, GHSA-c6wh-w8c3-cv3g). None
   are runtime dependencies. `package.json` overrides `shelljs` to 0.10.0,
   which uses `fast-glob` instead; `downlevel-dts` works with it, and
   `npm audit` reports nothing.
6. **Unknown enum values are typed as known ones** (see Enums), and
   **`Long` loses precision** above 2^53−1.
