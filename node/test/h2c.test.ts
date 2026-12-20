// The generated clients with H2cHandler against an in-process h2c server:
// transport, (de)serialization, typed errors and clean shutdown.
import assert from "node:assert/strict";
import { once } from "node:events";
import { type AddressInfo, createServer } from "node:net";
import { after, before, describe, test } from "node:test";
import { BadRequest, EchoAlpha } from "@i6-example/echo-alpha-client";
import { EchoBeta, InternalError } from "@i6-example/echo-beta-client";
import { H2cHandler, isConnectionError } from "../src/h2c.ts";
import {
  json,
  type RecordedRequest,
  sleep,
  startH2cServer,
  type TestServer,
} from "./h2c-server.ts";

/** Both clients sharing one H2cHandler, configured like src/main.ts. */
function createClients(endpoint: string, maxAttempts = 2) {
  const config = { endpoint, requestHandler: new H2cHandler(1_000), maxAttempts };
  const alpha = new EchoAlpha(config);
  const beta = new EchoBeta(config);
  const close = (): void => {
    alpha.destroy();
    beta.destroy();
  };
  return { alpha, beta, close };
}

/** The error a promise rejects with; fails the test if it resolves. */
function rejection(promise: Promise<unknown>): Promise<unknown> {
  return promise.then(
    () => assert.fail("expected the call to fail"),
    (e: unknown) => e,
  );
}

const INVALID = {
  code: "invalid_request",
  message: "repeat: must be at least 1, got 0",
};

function echo(request: RecordedRequest) {
  const input = JSON.parse(request.body) as { message: string; repeat?: number };
  const repeat = input.repeat ?? 1;
  // The platform sends the bare shape name; "qualified" exercises an
  // absolute shape ID, which restJson1 also allows.
  const errorType = input.message === "qualified" ? "i6#BadRequest" : "BadRequest";
  if (repeat < 1) return json(400, INVALID, { "x-amzn-errortype": errorType });
  return json(200, {
    message: input.message.repeat(repeat),
    repeated: repeat,
    served_by: "echo-alpha",
    instance: "a-1",
  });
}

describe("generated clients over h2c", () => {
  let server: TestServer;
  before(async () => {
    server = await startH2cServer({
      "GET /echo-alpha/info": () =>
        json(200, { name: "echo-alpha", version: "1.2.3", instance: "a-1", uptime_ms: 5 }),
      "POST /echo-alpha/echo": echo,
      "POST /echo-beta/reverse": () =>
        json(200, {
          reversed: "✓ 6I ,ESSÜRG",
          tags: ["t"],
          char_count: 11,
          served_by: "echo-beta",
          instance: "b-1",
        }),
      "GET /echo-beta/info": () =>
        json(500, { code: "internal", message: "boom" }, { "x-amzn-errortype": "InternalError" }),
    });
  });
  after(() => server.close());

  test("calls go out as HTTP/2 to the modeled paths and decode", async () => {
    const clients = createClients(server.url);
    try {
      const info = await clients.alpha.info();
      assert.equal(info.name, "echo-alpha");
      assert.equal(info.uptime_ms, 5);
      const out = await clients.alpha.echo({ message: "ab", repeat: 3 });
      assert.equal(out.message, "ababab");
      assert.equal(out.repeated, 3);
      const rev = await clients.beta.reverse({ text: "Grüße, i6 ✓", tags: ["t"], uppercase: true });
      assert.equal(rev.reversed, "✓ 6I ,ESSÜRG");
      assert.deepEqual(rev.tags, ["t"]);
    } finally {
      clients.close();
    }
    const [info, echoReq, reverse] = server.requests.slice(-3);
    assert.deepEqual(
      [info, echoReq, reverse].map((r) => `${r?.httpVersion} ${r?.method} ${r?.path}`),
      ["2.0 GET /echo-alpha/info", "2.0 POST /echo-alpha/echo", "2.0 POST /echo-beta/reverse"],
    );
    assert.deepEqual(JSON.parse(echoReq?.body ?? ""), { message: "ab", repeat: 3 });
    assert.deepEqual(JSON.parse(reverse?.body ?? ""), {
      text: "Grüße, i6 ✓",
      tags: ["t"],
      uppercase: true,
    });
  });

  for (const message of ["x", "qualified"]) {
    test(`a modeled 400 is the generated BadRequest class (${message})`, async () => {
      const clients = createClients(server.url);
      try {
        const err = await rejection(clients.alpha.echo({ message, repeat: 0 }));
        assert.ok(err instanceof BadRequest, String(err));
        assert.equal(err.name, "BadRequest");
        assert.equal(err.$fault, "client");
        assert.equal(err.code, INVALID.code);
        assert.equal(err.message, INVALID.message);
        assert.equal(err.$metadata.httpStatusCode, 400);
        assert.equal(isConnectionError(err), false);
      } finally {
        clients.close();
      }
    });
  }

  test("a modeled 500 is InternalError with status, not 'unreachable'", async () => {
    const clients = createClients(server.url, 1);
    try {
      const err = await rejection(clients.beta.info());
      assert.ok(err instanceof InternalError, String(err));
      assert.equal(err.$fault, "server");
      assert.equal(err.$metadata.httpStatusCode, 500);
      assert.equal(isConnectionError(err), false);
    } finally {
      clients.close();
    }
  });

  test("close() ends the HTTP/2 session so the process can exit", async () => {
    const clients = createClients(server.url);
    await clients.alpha.info();
    await clients.beta.reverse({ text: "x", tags: [] });
    assert.equal(server.openSessions(), 1, "both clients share one session");
    clients.close();
    for (let i = 0; i < 50 && server.openSessions() > 0; i++) await sleep(10);
    assert.equal(server.openSessions(), 0);
  });

  test("the generated default handler (HTTP/1.1) cannot talk to an h2c-only server", async () => {
    const client = new EchoAlpha({ endpoint: server.url, maxAttempts: 1 });
    try {
      await assert.rejects(client.info());
    } finally {
      client.destroy();
    }
  });
});

test("a refused connection fails fast and is classified as unreachable", async () => {
  const server = await startH2cServer({});
  const url = server.url;
  await server.close();
  const clients = createClients(url);
  const started = performance.now();
  try {
    const err = await rejection(clients.alpha.info());
    assert.ok(isConnectionError(err), String(err));
  } finally {
    clients.close();
  }
  assert.ok(performance.now() - started < 5_000);
});

test("a silent server times out per attempt and is classified as unreachable", async () => {
  const silent = createServer(); // accepts TCP, never speaks HTTP/2
  silent.listen(0, "127.0.0.1");
  await once(silent, "listening");
  const { port } = silent.address() as AddressInfo;
  const clients = createClients(`http://127.0.0.1:${port}`);
  const started = performance.now();
  try {
    const err = await rejection(clients.alpha.info());
    assert.ok(isConnectionError(err), String(err));
    assert.equal((err as Error).name, "TimeoutError");
  } finally {
    clients.close();
    silent.close();
  }
  // 2 attempts x 1 s idle timeout, plus backoff.
  assert.ok(performance.now() - started < 4_000);
});
