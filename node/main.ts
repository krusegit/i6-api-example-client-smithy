// Calls echo-alpha and echo-beta through the i6 proxy with the clients that
// smithy-typescript generated from the platform's Smithy model.
//
//   node main.ts [--proxy URL]   (default: $I6_PROXY_URL, else http://127.0.0.1:8080)
import { connect, type Socket } from "node:net";
import { BadRequest, EchoAlpha, type EchoInput } from "@i6-example/echo-alpha-client";
import { EchoBeta, type ReverseInput } from "@i6-example/echo-beta-client";
import { NodeHttp2Handler } from "@smithy/node-http-handler";

const args = process.argv.slice(2);
const proxy = args[0] === "--proxy" ? args[1] : process.env.I6_PROXY_URL || "http://127.0.0.1:8080";
if (proxy === undefined || args.length > (args[0] === "--proxy" ? 2 : 0) || !URL.canParse(proxy)) {
  console.error("usage: node main.ts [--proxy URL]");
  process.exit(2);
}

// The proxy speaks only HTTP/2 over cleartext with prior knowledge (h2c). The
// generated client defaults to NodeHttpHandler (HTTP/1.1, answered with 505),
// so we pass NodeHttp2Handler: for an http:// endpoint it calls
// http2.connect("http://..."), which is h2c. We open its sockets ourselves
// only to destroy them at the end: Node does not abort a TCP connect that is
// still pending when the HTTP/2 session is destroyed, so after a timeout
// against a host that never answers, the process would otherwise hang.
const sockets: Socket[] = [];
const requestHandler = new NodeHttp2Handler({
  requestTimeout: 4_000, // give up on an attempt after 4 s without activity
  nodeHttp2ConnectOptions: {
    createConnection: (url: URL) => {
      const socket = connect(Number(url.port) || 80, url.hostname.replace(/^\[|\]$/g, ""));
      sockets.push(socket);
      return socket;
    },
  },
});
// One handler for both clients: both APIs share one HTTP/2 connection.
// maxAttempts 2 (default 3) keeps a dead proxy from blocking more than ~8 s.
const config = { endpoint: proxy, requestHandler, maxAttempts: 2 };
const alpha = new EchoAlpha(config);
const beta = new EchoBeta(config);

let checks = 0;
let failed = 0;
function check(name: string, actual: unknown, expected: unknown): void {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  checks++;
  if (!ok) failed++;
  const detail = ok ? "" : `: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`;
  console.log(`  ${ok ? "PASS" : "FAIL"} ${name}${detail}`);
}

try {
  const alphaInfo = await alpha.info();
  console.log(`echo-alpha info: ${alphaInfo.name} ${alphaInfo.version}`);
  check("echo-alpha info.name", alphaInfo.name, "echo-alpha");

  const echoRequest: EchoInput = { message: "hello i6 ", repeat: 3 };
  const echo = await alpha.echo(echoRequest);
  console.log(`echo: ${JSON.stringify(echo.message)} repeated=${echo.repeated}`);
  check("echo.message", echo.message, "hello i6 hello i6 hello i6 ");
  check("echo.repeated", echo.repeated, 3);
  check("echo.served_by", echo.served_by, "echo-alpha");

  const betaInfo = await beta.info();
  console.log(`echo-beta info: ${betaInfo.name} ${betaInfo.version}`);
  check("echo-beta info.name", betaInfo.name, "echo-beta");

  const text = "Grüße, i6 ✓";
  const reverseRequest: ReverseInput = { text, tags: ["demo", "ünïcode"], uppercase: true };
  const reversed = await beta.reverse(reverseRequest);
  console.log(`reverse: ${JSON.stringify(reversed.reversed)} char_count=${reversed.char_count}`);
  // Reversed by Unicode scalar value ([...text]), then uppercased: "✓ 6I ,ESSÜRG"
  // ("ß" becomes "SS"). char_count counts the input's scalar values: 11.
  check("reverse.reversed", reversed.reversed, [...text].reverse().join("").toUpperCase());
  check("reverse.tags", reversed.tags, reverseRequest.tags);
  check("reverse.char_count", reversed.char_count, [...text].length);
  check("reverse.served_by", reversed.served_by, "echo-beta");

  // Typed error: repeat 0 breaks the model's @range(min: 1). The client does
  // not validate constraints, so the server answers 400 and the client throws
  // the generated BadRequest class with the modeled `code` and `message`.
  try {
    await alpha.echo({ message: "hello i6", repeat: 0 });
    check("echo(repeat: 0) throws BadRequest", "no error", "BadRequest");
  } catch (err) {
    if (!(err instanceof BadRequest)) throw err;
    console.log(`BadRequest: code=${err.code} message=${JSON.stringify(err.message)}`);
    check("BadRequest HTTP status", err.$metadata.httpStatusCode, 400);
  }

  console.log(failed ? `${failed} of ${checks} checks FAILED.` : `All ${checks} checks passed.`);
} catch (err) {
  failed++;
  // Errors the service answered carry an HTTP status; without one, the
  // request never got a response (proxy down, wrong URL, timeout).
  if ((err as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode) {
    console.error(`error: unexpected ${String(err)}`);
  } else {
    console.error(`error: cannot reach the i6 proxy at ${proxy}: ${(err as Error).message}`);
    console.error("hint: start the platform, or pass --proxy URL / set I6_PROXY_URL");
  }
} finally {
  alpha.destroy(); // closes the shared HTTP/2 session
  beta.destroy();
  for (const socket of sockets) socket.destroy();
}
process.exitCode = failed ? 1 : 0;
