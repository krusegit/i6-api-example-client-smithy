// HTTP/2 cleartext (h2c, prior knowledge) for the generated clients.
//
// The generated Node runtime config defaults to `NodeHttpHandler`, which
// speaks HTTP/1.1 only, and the i6 proxy answers HTTP/1.x with 505. The
// supported hook is the client's `requestHandler` option: pass an
// `H2cHandler`. It is smithy's `NodeHttp2Handler`, which for an `http://`
// endpoint calls `http2.connect("http://host:port")`, i.e. h2c with prior
// knowledge, plus one fix: Node does not abort a TCP connect that is still
// pending when its HTTP/2 session is destroyed, so after a timeout against
// an unresponsive host the process would hang until the OS gives up. The
// handler opens the sockets itself and destroys them in `destroy()`.
import { connect, type Socket } from "node:net";
import { NodeHttp2Handler } from "@smithy/node-http-handler";

export class H2cHandler extends NodeHttp2Handler {
  readonly #sockets: Set<Socket>;

  /** `timeoutMs`: give up on a request after this long without any activity. */
  constructor(timeoutMs = 4_000) {
    const sockets = new Set<Socket>();
    super({
      requestTimeout: timeoutMs,
      sessionTimeout: 30_000,
      nodeHttp2ConnectOptions: {
        createConnection: (authority: URL) => {
          const host = authority.hostname.replace(/^\[(.*)\]$/, "$1");
          const socket = connect(Number(authority.port || 80), host);
          sockets.add(socket);
          socket.once("close", () => sockets.delete(socket));
          return socket;
        },
      },
    });
    this.#sockets = sockets;
  }

  /** Closes all sessions and sockets; the generated clients' destroy() calls this. */
  override destroy(): void {
    super.destroy();
    for (const socket of this.#sockets) socket.destroy();
  }
}

/**
 * True if `err` means the proxy could not be reached at all (refused, reset,
 * DNS failure, timeout), as opposed to an HTTP error response.
 */
export function isConnectionError(err: unknown): boolean {
  for (let e = err; e instanceof Error; e = e.cause) {
    if ((e as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode) return false;
    const code = String((e as { code?: unknown }).code);
    if (/^(ECONN|EHOST|ENET|ENOTFOUND|EAI_|ETIMEDOUT|EPIPE|ERR_HTTP2_)/.test(code)) return true;
    if (e.name === "TimeoutError") return true;
  }
  return false;
}
