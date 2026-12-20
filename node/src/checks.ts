// What the example expects back: pure functions, no I/O, unit-tested.
//
// Text is compared by Unicode scalar values (`Array.from` iterates code
// points), not UTF-16 code units. Uppercasing uses JavaScript's full Unicode
// mapping, which can change the length ("ß" becomes "SS"); `char_count` is
// the scalar count of the *input* text.
import type { EchoInput, EchoOutput } from "@i6-example/echo-alpha-client";
import type { ReverseInput, ReverseOutput } from "@i6-example/echo-beta-client";

export interface Check {
  readonly name: string;
  readonly ok: boolean;
  readonly detail: string;
}

export function scalarCount(text: string): number {
  return Array.from(text).length;
}

export function expectedReversed(text: string, uppercase: boolean): string {
  const reversed = Array.from(text).reverse().join("");
  return uppercase ? reversed.toUpperCase() : reversed;
}

export function infoChecks(api: string, info: { name: string; version: string }): Check[] {
  return [equal(`${api} info.name`, info.name, api), nonEmpty(`${api} info.version`, info.version)];
}

// The model's defaults (repeat 1, uppercase false) are not available at
// runtime from smithy-typescript output, so they are repeated here.
export function echoChecks(request: EchoInput, reply: EchoOutput): Check[] {
  const repeat = request.repeat ?? 1;
  return [
    equal("echo.message", reply.message, request.message.repeat(repeat)),
    equal("echo.repeated", reply.repeated, repeat),
    equal("echo.served_by", reply.served_by, "echo-alpha"),
  ];
}

export function reverseChecks(request: ReverseInput, reply: ReverseOutput): Check[] {
  const expected = expectedReversed(request.text, request.uppercase ?? false);
  return [
    equal("reverse.reversed", reply.reversed, expected),
    equal("reverse.tags", reply.tags, request.tags),
    equal("reverse.char_count", reply.char_count, scalarCount(request.text)),
    equal("reverse.served_by", reply.served_by, "echo-beta"),
  ];
}

export function badRequestChecks(status: number | undefined, code: string | undefined): Check[] {
  return [
    equal("echo(repeat: 0) HTTP status", status, 400),
    nonEmpty("echo(repeat: 0) code", code),
  ];
}

/** `PASS name` or `FAIL name: detail`. */
export function format(check: Check): string {
  return check.ok ? `PASS ${check.name}` : `FAIL ${check.name}: ${check.detail}`;
}

/** `All N checks passed.` or `K of N checks FAILED.` */
export function summary(checks: readonly Check[]): string {
  const failed = checks.filter((c) => !c.ok).length;
  return failed === 0
    ? `All ${checks.length} checks passed.`
    : `${failed} of ${checks.length} checks FAILED.`;
}

function equal(name: string, actual: unknown, expected: unknown): Check {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  return { name, ok, detail: `expected ${show(expected)}, got ${show(actual)}` };
}

function nonEmpty(name: string, actual: string | undefined): Check {
  return { name, ok: Boolean(actual), detail: `expected non-empty, got ${show(actual)}` };
}

function show(value: unknown): string {
  return JSON.stringify(value) ?? String(value);
}
