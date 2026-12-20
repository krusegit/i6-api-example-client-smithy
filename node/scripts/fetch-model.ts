// Refreshes the model snapshot: GET <proxy>/smithy.json over h2c and write
// the body byte for byte to ../model/i6-api.smithy.json.
//
//   npm run fetch-model -- [--proxy URL]
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { PROXY_ENV_VAR, parseArgs, usage } from "../src/options.ts";
import { fetchModel, InvalidModelError, ModelFetchError } from "./model-fetch.ts";

const SNAPSHOT = fileURLToPath(new URL("../../model/i6-api.smithy.json", import.meta.url));

async function main(): Promise<number> {
  const args = parseArgs(process.argv.slice(2), process.env);
  if (args.kind === "help") {
    console.log(usage("npm run fetch-model --"));
    return 0;
  }
  if (args.kind === "error") {
    console.error(`error: ${args.message}\n${usage("npm run fetch-model --")}`);
    return 2;
  }
  try {
    const body = await fetchModel(args.proxyUrl);
    await writeFile(SNAPSHOT, body);
    console.log(`wrote ${body.byteLength} bytes from ${args.proxyUrl}/smithy.json to ${SNAPSHOT}`);
    return 0;
  } catch (err) {
    if (err instanceof ModelFetchError) {
      console.error(`error: cannot reach the i6 proxy at ${args.proxyUrl}: ${err.message}`);
      console.error(`hint: start the platform, or pass --proxy URL / set ${PROXY_ENV_VAR}`);
      return 1;
    }
    if (err instanceof InvalidModelError) {
      console.error(`error: ${err.message}`);
      return 1;
    }
    throw err;
  }
}

process.exitCode = await main();
