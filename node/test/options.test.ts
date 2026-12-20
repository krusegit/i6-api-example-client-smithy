import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_PROXY_URL, normalizeProxyUrl, PROXY_ENV_VAR, parseArgs } from "../src/options.ts";

const run = (proxyUrl: string) => ({ kind: "run", proxyUrl });

test("proxy URL precedence: --proxy, then $I6_PROXY_URL, then the default", () => {
  const env = { [PROXY_ENV_VAR]: "http://env:1" };
  assert.deepEqual(parseArgs([], {}), run(DEFAULT_PROXY_URL));
  assert.deepEqual(parseArgs([], { [PROXY_ENV_VAR]: "" }), run(DEFAULT_PROXY_URL));
  assert.deepEqual(parseArgs([], env), run("http://env:1"));
  assert.deepEqual(parseArgs(["--proxy", "http://cli:2"], env), run("http://cli:2"));
  assert.deepEqual(parseArgs(["--proxy=http://cli:3/"], env), run("http://cli:3"));
});

test("help and usage errors", () => {
  assert.deepEqual(parseArgs(["-h"], {}), { kind: "help" });
  assert.deepEqual(parseArgs(["--proxy", "x", "--help"], {}), { kind: "help" });
  assert.equal(parseArgs(["--proxy"], {}).kind, "error");
  assert.equal(parseArgs(["--proxy", "--help"], {}).kind, "error");
  assert.equal(parseArgs(["extra"], {}).kind, "error");
  assert.equal(parseArgs(["--proxy", "https://h:1"], {}).kind, "error");
  assert.equal(parseArgs([], { [PROXY_ENV_VAR]: "not a url" }).kind, "error");
});

test("normalizeProxyUrl", () => {
  assert.deepEqual(normalizeProxyUrl("http://127.0.0.1:8080/"), { url: "http://127.0.0.1:8080" });
  assert.deepEqual(normalizeProxyUrl("http://Host:80/base//"), { url: "http://host/base" });
  for (const bad of [
    "https://h",
    "ftp://h",
    "http://u:p@h",
    "http://h/?q=1",
    "http://h/#f",
    "h:1",
  ]) {
    assert.ok("error" in normalizeProxyUrl(bad), bad);
  }
});
