import assert from "node:assert/strict";
import { test } from "node:test";
import {
  fetchModel,
  InvalidModelError,
  ModelFetchError,
  validateModel,
} from "../scripts/model-fetch.ts";
import { startH2cServer } from "./h2c-server.ts";

// Deliberately odd formatting: the snapshot must keep the served bytes.
const MODEL = '{"smithy":"2.0",  "shapes":{"a#B":{"type":"string"}},"x":"ü"}';

test("returns the served bytes unchanged over h2c", async () => {
  const server = await startH2cServer({
    "GET /smithy.json": () => ({ status: 200, body: MODEL }),
    "GET /base/smithy.json": () => ({ status: 200, body: MODEL }),
  });
  try {
    const body = await fetchModel(server.url);
    assert.deepEqual(Buffer.from(body), Buffer.from(MODEL, "utf8"));
    await fetchModel(`${server.url}/base`);
    assert.equal(server.requests[0]?.httpVersion, "2.0");
    assert.equal(server.requests[1]?.path, "/base/smithy.json");
  } finally {
    await server.close();
  }
});

test("rejects non-200 responses and non-model bodies", async () => {
  const server = await startH2cServer({
    "GET /smithy.json": () => ({ status: 200, body: "[1]" }),
  });
  try {
    await assert.rejects(fetchModel(server.url), InvalidModelError);
    await assert.rejects(fetchModel(`${server.url}/missing`), /HTTP 404/);
  } finally {
    await server.close();
  }
});

test("validateModel", () => {
  const bytes = (s: string) => Buffer.from(s, "utf8");
  validateModel(bytes('{"smithy":"2.0"}'));
  for (const bad of ["", "null", "[]", '"smithy"', '{"shapes":{}}', "{"]) {
    assert.throws(() => validateModel(bytes(bad)), InvalidModelError, bad);
  }
  assert.throws(() => validateModel(Uint8Array.of(0x7b, 0xff, 0x7d)), InvalidModelError);
});

test("an unreachable proxy is a ModelFetchError", async () => {
  const server = await startH2cServer({});
  await server.close();
  await assert.rejects(fetchModel(server.url), ModelFetchError);
});
