// Refreshes the model snapshot: GET <base>/smithy.json with Node's built-in
// fetch and write the body byte for byte to model/i6-api.smithy.json.
//
//   npm run fetch-model -- [BASE_URL]   (default: $I6_BASE_URL, else https://localhost:8443)
//
// For a private CA, start Node with NODE_EXTRA_CA_CERTS=/path/to/ca.pem.
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const SNAPSHOT = fileURLToPath(new URL("../../model/i6-api.smithy.json", import.meta.url));

const args = process.argv.slice(2);
const baseUrl = args[0] ?? (process.env.I6_BASE_URL || "https://localhost:8443");
if (args.length > 1 || baseUrl.startsWith("-") || !URL.canParse(baseUrl)) {
  console.error("usage: npm run fetch-model -- [BASE_URL]");
  process.exit(2);
}
const url = new URL(`${baseUrl.replace(/\/+$/, "")}/smithy.json`);

let response: Response;
let body: Buffer;
try {
  response = await fetch(url, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(10_000),
  });
  body = Buffer.from(await response.arrayBuffer());
} catch (err) {
  // fetch wraps network and TLS failures in a TypeError whose `cause` says why.
  const cause = err instanceof Error && err.cause instanceof Error ? err.cause : err;
  const reason = cause instanceof Error && "code" in cause ? String(cause.code) : String(cause);
  console.error(`error: cannot reach the i6 platform at ${baseUrl}: ${reason}`);
  console.error("hint: pass BASE_URL or set I6_BASE_URL; for a private CA set NODE_EXTRA_CA_CERTS=/path/to/ca.pem");
  process.exit(1);
}
if (response.status !== 200) {
  console.error(`error: GET ${url} returned HTTP ${response.status}`);
  process.exit(1);
}
let doc: unknown;
try {
  doc = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body));
} catch {
  doc = undefined;
}
if (typeof doc !== "object" || doc === null || Array.isArray(doc) || !("smithy" in doc)) {
  console.error(`error: ${url} is not a JSON object with a top-level "smithy" key`);
  process.exit(1);
}
await writeFile(SNAPSHOT, body);
console.log(`wrote ${body.byteLength} bytes from ${url} to ${SNAPSHOT}`);
