// Calls echo-alpha and echo-beta through the i6 proxy with the TypeScript
// clients that smithy-typescript generated from the platform's Smithy model.
//
//   node main.ts [BASE_URL]   (default: $I6_BASE_URL, else https://localhost:8443)
//
// The clients use their default HTTP stack (node:https / node:http, HTTP/1.1).
// To trust a private CA, start Node with NODE_EXTRA_CA_CERTS=/path/to/ca.pem.
import {
  EchoAlpha,
  EchoAlphaServiceException,
  EchoStyle,
  ForbiddenWord,
  QuotaExceeded,
  ValidationError,
} from "@i6-example/echo-alpha-client";
import {
  CaseStyle,
  EchoBeta,
  EchoBetaServiceException,
  ResultTooLarge,
  StepKind,
  type TransformUnion,
  ValidationError as BetaValidationError,
} from "@i6-example/echo-beta-client";

const args = process.argv.slice(2);
const baseUrl = args[0] ?? (process.env.I6_BASE_URL || "https://localhost:8443");
if (args.length > 1 || baseUrl.startsWith("-") || !URL.canParse(baseUrl)) {
  console.error("usage: node main.ts [BASE_URL]");
  process.exit(2);
}

const alpha = new EchoAlpha({ endpoint: baseUrl });
const beta = new EchoBeta({ endpoint: baseUrl });

let checks = 0;
let failed = 0;
function check(name: string, actual: unknown, expected: unknown): void {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  checks++;
  if (!ok) failed++;
  const detail = ok ? "" : `: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`;
  console.log(`  ${ok ? "PASS" : "FAIL"} ${name}${detail}`);
}

// Runs `call`, which must fail with the generated error class `type`, and
// returns that error. Any other error propagates to the handler at the bottom.
async function expectError<E extends Error>(
  type: abstract new (...args: never[]) => E,
  call: () => Promise<unknown>,
): Promise<E | undefined> {
  try {
    await call();
  } catch (err) {
    if (err instanceof type) return err;
    throw err;
  }
  check(`throws ${type.name}`, "no error", type.name);
  return undefined;
}

// A union value has exactly one member set; variants this client doesn't
// know (added to the API later) arrive as `$unknown: [name, value]`.
function describe(step: TransformUnion): string {
  if (step.reverse !== undefined) return "reverse";
  if (step.case !== undefined) return `case ${step.case.style}`;
  if (step.replace !== undefined) return `replace ${JSON.stringify(step.replace.from)} by ${JSON.stringify(step.replace.to)}`;
  if (step.truncate !== undefined) return `truncate to ${step.truncate.max_chars}`;
  return `unknown step ${step.$unknown?.[0]}`;
}

async function echoExamples(): Promise<void> {
  // Only `message` is set: the client omits `repeat` and `style`, and the
  // server applies the model's defaults (1, "plain").
  const plain = await alpha.echo({ message: "hello i6" });
  console.log(`echo: ${JSON.stringify(plain.message)} x${plain.repeated} style=${plain.style}`);
  check("echo defaults", [plain.message, plain.repeated, plain.style], ["hello i6", 1, EchoStyle.PLAIN]);

  // Enums are string constants plus a string-literal union type.
  const shout = await alpha.echo({ message: "hello i6 ", repeat: 2, style: EchoStyle.SHOUT });
  console.log(`echo: ${JSON.stringify(shout.message)} x${shout.repeated} style=${shout.style}`);
  check("echo shout", [shout.message, shout.style], ["HELLO I6 HELLO I6 ", EchoStyle.SHOUT]);

  const forbidden = await expectError(ForbiddenWord, () => alpha.echo({ message: "top Secret plan" }));
  if (forbidden) {
    console.log(`ForbiddenWord: word=${forbidden.word} (${forbidden.message})`);
    check("ForbiddenWord.word", forbidden.word, "secret");
  }

  // QuotaExceeded is @retryable (and HTTP 429), so the client's default
  // retry strategy (standard mode, 3 attempts) retries it before throwing.
  // `$metadata` reports the attempts and the total backoff. Each wait is at
  // least the platform's `Retry-After: 1` header (the body's `retry_after_ms`
  // is not read), or the client's own jittered delay if that is longer.
  const quota = await expectError(QuotaExceeded, () => alpha.echo({ message: "trigger:quota" }));
  if (quota) {
    const { attempts, totalRetryDelay } = quota.$metadata;
    console.log(`QuotaExceeded: retry_after_ms=${quota.retry_after_ms} attempts=${attempts} backoff=${totalRetryDelay} ms`);
    check("QuotaExceeded", [quota.retry_after_ms, attempts], [1000, 3]);
  }

  // The client does not check @range, so the server rejects repeat 0.
  const invalid = await expectError(ValidationError, () => alpha.echo({ message: "hi", repeat: 0 }));
  if (invalid) {
    console.log(`ValidationError: field=${invalid.field} reason=${invalid.reason}`);
    check("ValidationError repeat", [invalid.field, invalid.reason], ["repeat", "must be at least 1, got 0"]);
  }
}

// An error the operation does not declare. The client appends the operation
// path to the base URL's path as a string (only a bare "/" is dropped), so a
// base path ending in "/" sends an empty segment: `<base>//` requests
// `///echo-alpha/info`. The platform answers 400 ValidationError, which Info
// does not model. The client picks the error class by the error's name among
// all errors of the service, not the operation's list, so it is still the
// typed ValidationError. A name the service does not model at all would
// arrive as the base EchoAlphaServiceException with `name` set to it.
async function undeclaredErrorExample(): Promise<void> {
  const slashed = new URL(baseUrl);
  slashed.pathname = slashed.pathname.replace(/\/*$/, "//");
  const client = new EchoAlpha({ endpoint: slashed.href });
  const err = await expectError(EchoAlphaServiceException, () => client.info({}));
  if (err) {
    const status = err.$metadata.httpStatusCode;
    console.log(`info via ${slashed.href}: ${err.name} ($fault=${err.$fault}, HTTP ${status}): ${err.message}`);
    check("undeclared error", [err.name, err.$fault, status], ["ValidationError", "client", 400]);
    const typed = err instanceof ValidationError ? [err.field, err.reason] : "not a ValidationError";
    check("undeclared error typed", typed, ["", "empty path segment"]);
  }
}

async function transformExamples(): Promise<void> {
  const steps: TransformUnion[] = [
    { reverse: {} },
    { case: { style: CaseStyle.UPPER } },
    { replace: { from: "O", to: "0" } },
    { truncate: { max_chars: 8 } },
  ];
  const out = await beta.transform({ text: "Hello, i6 world", steps });
  console.log(`transform: ${JSON.stringify(out.result)}`);
  for (const applied of out.applied) {
    console.log(`    [${applied.step_index}] ${applied.kind.padEnd(8)} ${describe(applied.step).padEnd(22)} -> ${JSON.stringify(applied.output)}`);
  }
  // `stats` is a Smithy map<string, long>: a plain Record<string, number>.
  console.log(`    stats: ${Object.entries(out.stats).map(([k, v]) => `${k}=${v}`).join(" ")}`);
  check("transform.result", out.result, "DLR0W 6I");
  check(
    "applied kinds",
    out.applied.map((a) => a.kind),
    [StepKind.REVERSE, StepKind.CASE, StepKind.REPLACE, StepKind.TRUNCATE],
  );
  check(
    "applied outputs",
    out.applied.map((a) => a.output),
    ["dlrow 6i ,olleH", "DLROW 6I ,OLLEH", "DLR0W 6I ,0LLEH", "DLR0W 6I"],
  );
  check("applied steps round-trip", out.applied.map((a) => a.step), steps);
  check("stats", out.stats, { chars_in: 15, chars_out: 8, steps: 4 });

  // @length on `steps` (at most 16) and on `replace.from` (at least 1) is
  // checked by the server; the client sends what it is given.
  const seventeen: TransformUnion[] = Array.from({ length: 17 }, () => ({ reverse: {} }));
  const tooMany = await expectError(BetaValidationError, () => beta.transform({ text: "abc", steps: seventeen }));
  if (tooMany) {
    console.log(`ValidationError: field=${tooMany.field} reason=${tooMany.reason}`);
    check("ValidationError 17 steps", [tooMany.field, tooMany.reason], ["steps", "must have at most 16 items"]);
  }

  const emptyPattern: TransformUnion[] = [{ reverse: {} }, { replace: { from: "", to: "x" } }];
  const empty = await expectError(BetaValidationError, () => beta.transform({ text: "abc", steps: emptyPattern }));
  if (empty) {
    console.log(`ValidationError: field=${empty.field} reason=${empty.reason}`);
    check("ValidationError empty pattern", [empty.field, empty.reason], ["steps[1].replace.from", "must be at least 1 characters long"]);
  }

  // Each replacement multiplies the length by 64: 10 -> 640 -> 40960 chars.
  const growing: TransformUnion[] = [
    { replace: { from: "x", to: "y".repeat(64) } },
    { replace: { from: "y", to: "z".repeat(64) } },
  ];
  const large = await expectError(ResultTooLarge, () => beta.transform({ text: "x".repeat(10), steps: growing }));
  if (large) {
    console.log(`ResultTooLarge: step_index=${large.step_index} max_chars=${large.max_chars}`);
    check("ResultTooLarge", [large.step_index, large.max_chars], [1, 10_000]);
  }
}

try {
  await echoExamples();
  await transformExamples();
  await undeclaredErrorExample();
  console.log(failed ? `${failed} of ${checks} checks FAILED.` : `All ${checks} checks passed.`);
} catch (err) {
  failed++;
  if (err instanceof EchoAlphaServiceException || err instanceof EchoBetaServiceException) {
    // The platform answered, but not as this example expects.
    console.error(`error: unexpected ${err.name} (HTTP ${err.$metadata.httpStatusCode}): ${err.message}`);
  } else {
    // No answer: platform down, wrong URL, or an untrusted TLS certificate
    // (for a private CA, start Node with NODE_EXTRA_CA_CERTS=/path/to/ca.pem).
    const reason = err instanceof Error && "code" in err ? String(err.code) : String(err);
    console.error(`error: cannot reach the i6 platform at ${baseUrl}: ${reason}`);
  }
}
process.exitCode = failed ? 1 : 0;
