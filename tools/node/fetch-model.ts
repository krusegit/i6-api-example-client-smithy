// Refreshes the model snapshot: GET <proxy>/smithy.json over HTTP/2 cleartext
// (prior knowledge) and write the body byte for byte to model/i6-api.smithy.json.
//
//   npm run fetch-model -- [--proxy URL]   (default: $I6_PROXY_URL, else http://127.0.0.1:8080)
import { writeFile } from "node:fs/promises";
import { connect } from "node:http2";
import { fileURLToPath } from "node:url";

const SNAPSHOT = fileURLToPath(new URL("../../model/i6-api.smithy.json", import.meta.url));

const args = process.argv.slice(2);
const proxy = args[0] === "--proxy" ? args[1] : process.env.I6_PROXY_URL || "http://127.0.0.1:8080";
if (proxy === undefined || args.length > (args[0] === "--proxy" ? 2 : 0) || !URL.canParse(proxy)) {
  console.error("usage: npm run fetch-model -- [--proxy URL]");
  process.exit(2);
}
const url = new URL(`${proxy.replace(/\/+$/, "")}/smithy.json`);

function get(): Promise<{ status: number; body: Buffer }> {
  return new Promise((resolve, reject) => {
    const session = connect(url.origin);
    const fail = (err: Error) => {
      session.destroy();
      reject(err);
    };
    session.on("error", fail);
    session.setTimeout(10_000, () => fail(new Error("no response within 10 s")));
    const stream = session.request({ ":path": url.pathname, accept: "application/json" });
    const chunks: Buffer[] = [];
    let status = 0;
    stream.on("response", (headers) => (status = Number(headers[":status"])));
    stream.on("data", (chunk: Buffer) => chunks.push(chunk));
    stream.on("error", fail);
    stream.on("end", () => {
      session.close();
      resolve({ status, body: Buffer.concat(chunks) });
    });
  });
}

let response: { status: number; body: Buffer };
try {
  response = await get();
} catch (err) {
  console.error(`error: cannot reach the i6 proxy at ${proxy}: ${(err as Error).message}`);
  console.error("hint: start the platform, or pass --proxy URL / set I6_PROXY_URL");
  process.exit(1);
}
if (response.status !== 200) {
  console.error(`error: GET ${url} returned HTTP ${response.status}`);
  process.exit(1);
}
let doc: unknown;
try {
  doc = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(response.body));
} catch {
  doc = undefined;
}
if (typeof doc !== "object" || doc === null || Array.isArray(doc) || !("smithy" in doc)) {
  console.error(`error: ${url} is not a JSON object with a top-level "smithy" key`);
  process.exit(1);
}
await writeFile(SNAPSHOT, response.body);
console.log(`wrote ${response.body.byteLength} bytes from ${url} to ${SNAPSHOT}`);
