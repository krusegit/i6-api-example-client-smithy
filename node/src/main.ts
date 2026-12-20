#!/usr/bin/env node
// Calls echo-alpha and echo-beta through the i6 proxy with the clients that
// smithy-typescript generated from the platform's Smithy model.
//
//   i6-example [--proxy URL]   (default: $I6_PROXY_URL, else http://127.0.0.1:8080)
import { BadRequest, EchoAlpha, type EchoInput } from "@i6-example/echo-alpha-client";
import { EchoBeta, type ReverseInput } from "@i6-example/echo-beta-client";
import {
  badRequestChecks,
  type Check,
  echoChecks,
  format,
  infoChecks,
  reverseChecks,
  summary,
} from "./checks.ts";
import { H2cHandler, isConnectionError } from "./h2c.ts";
import { PROXY_ENV_VAR, parseArgs, usage } from "./options.ts";

const args = parseArgs(process.argv.slice(2), process.env);
if (args.kind !== "run") {
  if (args.kind === "error") console.error(`error: ${args.message}`);
  (args.kind === "help" ? console.log : console.error)(usage("i6-example"));
  process.exit(args.kind === "help" ? 0 : 2);
}

// Both clients share one h2c handler, i.e. one HTTP/2 connection to the
// proxy. Two attempts (SDK default: 3) and the handler's 4 s idle timeout
// keep a dead proxy from blocking for more than about 8 s.
const config = { endpoint: args.proxyUrl, requestHandler: new H2cHandler(), maxAttempts: 2 };
const alpha = new EchoAlpha(config);
const beta = new EchoBeta(config);

const checks: Check[] = [];
function verify(results: Check[]): void {
  for (const check of results) console.log(`  ${format(check)}`);
  checks.push(...results);
}

try {
  const alphaInfo = await alpha.info();
  console.log(`echo-alpha info: ${alphaInfo.name} ${alphaInfo.version}`);
  verify(infoChecks("echo-alpha", alphaInfo));

  const echoRequest: EchoInput = { message: "hello i6 ", repeat: 3 };
  const echo = await alpha.echo(echoRequest);
  console.log(
    `echo: ${JSON.stringify(echo.message)} repeated=${echo.repeated} by ${echo.served_by}`,
  );
  verify(echoChecks(echoRequest, echo));

  const betaInfo = await beta.info();
  console.log(`echo-beta info: ${betaInfo.name} ${betaInfo.version}`);
  verify(infoChecks("echo-beta", betaInfo));

  const reverseRequest: ReverseInput = { text: "Grüße, i6 ✓", tags: ["a", "ü"], uppercase: true };
  const reversed = await beta.reverse(reverseRequest);
  console.log(`reverse: ${JSON.stringify(reversed.reversed)} char_count=${reversed.char_count}`);
  verify(reverseChecks(reverseRequest, reversed));

  // Typed error: repeat 0 breaks the model's @range(min: 1). The client does
  // not validate constraints, so the server answers 400 and the generated
  // client throws its BadRequest class with the modeled `code` and `message`.
  try {
    await alpha.echo({ message: "hello i6", repeat: 0 });
    verify([{ name: "echo(repeat: 0) throws BadRequest", ok: false, detail: "it succeeded" }]);
  } catch (err) {
    if (!(err instanceof BadRequest)) throw err;
    console.log(`BadRequest: code=${err.code} message=${JSON.stringify(err.message)}`);
    verify(badRequestChecks(err.$metadata.httpStatusCode, err.code));
  }

  console.log(summary(checks));
  process.exitCode = checks.every((check) => check.ok) ? 0 : 1;
} catch (err) {
  process.exitCode = 1;
  if (isConnectionError(err)) {
    console.error(`error: cannot reach the i6 proxy at ${args.proxyUrl}: ${String(err)}`);
    console.error(`hint: start the platform, or pass --proxy URL / set ${PROXY_ENV_VAR}`);
  } else {
    console.error(`FAIL unexpected error: ${String(err)}`);
  }
} finally {
  alpha.destroy(); // closes the shared handler's connections so the process can exit
  beta.destroy();
}
