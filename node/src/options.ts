// Command-line handling shared by the CLI and the fetch-model script.

export const DEFAULT_PROXY_URL = "http://127.0.0.1:8080";
export const PROXY_ENV_VAR = "I6_PROXY_URL";

export type ParsedArgs =
  | { readonly kind: "run"; readonly proxyUrl: string }
  | { readonly kind: "help" }
  | { readonly kind: "error"; readonly message: string };

export function usage(command: string): string {
  return [
    `usage: ${command} [--proxy URL]`,
    `  --proxy URL   i6 proxy origin (default: $${PROXY_ENV_VAR}, else ${DEFAULT_PROXY_URL})`,
    "  -h, --help    show this help",
  ].join("\n");
}

/**
 * Parses `[--proxy URL | --proxy=URL] [-h | --help]`. Without `--proxy` the
 * URL comes from `$I6_PROXY_URL` (if set and non-empty), else the default.
 */
export function parseArgs(
  argv: readonly string[],
  env: Readonly<Record<string, string | undefined>>,
): ParsedArgs {
  let proxy: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? "";
    if (arg === "-h" || arg === "--help") return { kind: "help" };
    if (arg === "--proxy") {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith("-")) {
        return { kind: "error", message: "--proxy needs a URL" };
      }
      proxy = value;
      i++;
    } else if (arg.startsWith("--proxy=")) {
      proxy = arg.slice("--proxy=".length);
    } else {
      return { kind: "error", message: `unexpected argument: ${arg}` };
    }
  }
  const fromEnv = env[PROXY_ENV_VAR];
  const raw = proxy ?? (fromEnv !== undefined && fromEnv !== "" ? fromEnv : DEFAULT_PROXY_URL);
  const checked = normalizeProxyUrl(raw);
  return "error" in checked
    ? { kind: "error", message: checked.error }
    : { kind: "run", proxyUrl: checked.url };
}

/**
 * Accepts `http://host[:port][/base]` and returns it without a trailing
 * slash. Only `http:` is allowed: the platform speaks HTTP/2 over cleartext.
 */
export function normalizeProxyUrl(raw: string): { url: string } | { error: string } {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { error: `invalid proxy URL: ${raw}` };
  }
  if (url.protocol !== "http:") {
    return { error: `proxy URL must start with http:// (the platform speaks h2c): ${raw}` };
  }
  if (url.username !== "" || url.password !== "" || url.search !== "" || url.hash !== "") {
    return { error: `proxy URL must not contain credentials, a query or a fragment: ${raw}` };
  }
  return { url: `${url.origin}${url.pathname}`.replace(/\/+$/, "") };
}
