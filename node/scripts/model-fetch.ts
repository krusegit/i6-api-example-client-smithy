// Downloads the platform's Smithy model (`GET <proxy>/smithy.json`) over
// HTTP/2 cleartext with prior knowledge, using node:http2 directly: this is
// not a modeled operation, so the generated clients are not involved.
import { connect, constants } from "node:http2";

export const MODEL_PATH = "/smithy.json";

/** The proxy could not be reached (refused, reset, DNS, timeout, ...). */
export class ModelFetchError extends Error {
  override name = "ModelFetchError";
}

/** The proxy answered, but not with a Smithy JSON AST. */
export class InvalidModelError extends Error {
  override name = "InvalidModelError";
}

/**
 * Returns the response body exactly as received, after checking that the
 * status is 200 and the body is a JSON object with a top-level "smithy" key.
 */
export async function fetchModel(proxyUrl: string, timeoutMs = 10_000): Promise<Uint8Array> {
  const { status, body } = await get(new URL(proxyUrl + MODEL_PATH), timeoutMs);
  if (status !== 200) {
    throw new InvalidModelError(`GET ${proxyUrl}${MODEL_PATH} returned HTTP ${status}`);
  }
  validateModel(body);
  return body;
}

/** Throws `InvalidModelError` unless `bytes` is a Smithy JSON AST document. */
export function validateModel(bytes: Uint8Array): void {
  let doc: unknown;
  try {
    // Strict decoding: invalid UTF-8 fails instead of turning into U+FFFD.
    doc = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch (err) {
    throw new InvalidModelError(`response is not UTF-8 JSON: ${String(err)}`);
  }
  if (typeof doc !== "object" || doc === null || Array.isArray(doc) || !("smithy" in doc)) {
    throw new InvalidModelError('response is not a JSON object with a top-level "smithy" key');
  }
}

function get(url: URL, timeoutMs: number): Promise<{ status: number; body: Uint8Array }> {
  return new Promise((resolve, reject) => {
    const session = connect(url.origin);
    const fail = (err: Error): void => {
      session.destroy();
      reject(new ModelFetchError(err.message, { cause: err }));
    };
    session.on("error", fail);
    session.setTimeout(timeoutMs, () => fail(new Error(`no response within ${timeoutMs} ms`)));

    const stream = session.request({
      [constants.HTTP2_HEADER_METHOD]: "GET",
      [constants.HTTP2_HEADER_PATH]: url.pathname,
      accept: "application/json",
    });
    let status = 0;
    const chunks: Buffer[] = [];
    stream.on("response", (headers) => {
      status = Number(headers[constants.HTTP2_HEADER_STATUS]);
    });
    stream.on("data", (chunk: Buffer) => chunks.push(chunk));
    stream.on("error", fail);
    stream.on("end", () => {
      session.close();
      resolve({ status, body: Buffer.concat(chunks) });
    });
    stream.end();
  });
}
