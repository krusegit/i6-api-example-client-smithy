import assert from "node:assert/strict";
import { test } from "node:test";
import {
  badRequestChecks,
  type Check,
  echoChecks,
  expectedReversed,
  format,
  infoChecks,
  reverseChecks,
  scalarCount,
  summary,
} from "../src/checks.ts";

const failures = (checks: Check[]) => checks.filter((c) => !c.ok).map(format);

test("text is counted and reversed by Unicode scalar value", () => {
  assert.equal("👋".length, 2);
  assert.equal(scalarCount("hé 👋"), 4);
  assert.equal(expectedReversed("a👋b", false), "b👋a");
  assert.equal(scalarCount("Grüße, i6 ✓"), 11);
});

test("reverse first, then full Unicode uppercase (ß becomes SS)", () => {
  assert.equal(expectedReversed("Grüße, i6 ✓", false), "✓ 6i ,eßürG");
  assert.equal(expectedReversed("Grüße, i6 ✓", true), "✓ 6I ,ESSÜRG");
});

test("correct replies pass", () => {
  const checks = [
    ...infoChecks("echo-alpha", { name: "echo-alpha", version: "1" }),
    ...echoChecks(
      { message: "hi ", repeat: 3 },
      { message: "hi hi hi ", repeated: 3, served_by: "echo-alpha", instance: "a" },
    ),
    ...reverseChecks(
      { text: "Grüße, i6 ✓", tags: ["a", "ü"], uppercase: true },
      {
        reversed: "✓ 6I ,ESSÜRG",
        tags: ["a", "ü"],
        char_count: 11,
        served_by: "echo-beta",
        instance: "b",
      },
    ),
    ...badRequestChecks(400, "bad_request"),
    // Omitted optional inputs fall back to the model defaults (1, false).
    ...echoChecks(
      { message: "m" },
      { message: "m", repeated: 1, served_by: "echo-alpha", instance: "a" },
    ),
    ...reverseChecks(
      { text: "ß", tags: [] },
      { reversed: "ß", tags: [], char_count: 1, served_by: "echo-beta", instance: "b" },
    ),
  ];
  assert.deepEqual(failures(checks), []);
  assert.equal(summary(checks), `All ${checks.length} checks passed.`);
});

test("each wrong field is one FAIL line", () => {
  const checks = [
    ...infoChecks("echo-beta", { name: "echo-alpha", version: "" }),
    ...echoChecks(
      { message: "ab", repeat: 2 },
      { message: "ab", repeated: 2, served_by: "echo-beta", instance: "a" },
    ),
    ...reverseChecks(
      { text: "Grüße", tags: ["a", "b"], uppercase: true },
      { reversed: "EßüRG", tags: ["b", "a"], char_count: 6, served_by: "echo-beta", instance: "b" },
    ),
    ...badRequestChecks(500, undefined),
  ];
  assert.deepEqual(failures(checks), [
    'FAIL echo-beta info.name: expected "echo-beta", got "echo-alpha"',
    'FAIL echo-beta info.version: expected non-empty, got ""',
    'FAIL echo.message: expected "abab", got "ab"',
    'FAIL echo.served_by: expected "echo-alpha", got "echo-beta"',
    'FAIL reverse.reversed: expected "ESSÜRG", got "EßüRG"',
    'FAIL reverse.tags: expected ["a","b"], got ["b","a"]',
    "FAIL reverse.char_count: expected 5, got 6",
    "FAIL echo(repeat: 0) HTTP status: expected 400, got 500",
    "FAIL echo(repeat: 0) code: expected non-empty, got undefined",
  ]);
  assert.equal(summary(checks), `9 of ${checks.length} checks FAILED.`);
});
