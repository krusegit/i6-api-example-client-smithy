// Calls the echo-alpha and echo-beta APIs of the i6 platform.

import { EchoAlpha, EchoStyle, ForbiddenWord, ValidationError } from "@i6-example/echo-alpha-client";
import { CaseStyle, EchoBeta } from "@i6-example/echo-beta-client";

const endpoint = process.env.I6_BASE_URL ?? "https://localhost:8443";
const alpha = new EchoAlpha({ endpoint });
const beta = new EchoBeta({ endpoint });

// Repeat a message three times.
const repeated = await alpha.echo({ message: "hello ", repeat: 3 });
console.log(repeated.message);

// Shout it.
const shouted = await alpha.echo({ message: "hello i6", style: EchoStyle.SHOUT });
console.log(shouted.message);

// Run a text through a list of steps, applied in order.
const transformed = await beta.transform({
  text: "hello platform",
  steps: [
    { replace: { from: "platform", to: "i6 world" } },
    { case: { style: CaseStyle.UPPER } },
    { reverse: {} },
    { truncate: { max_chars: 5 } },
  ],
});
console.log(transformed.result);

// Every operation has its own typed errors.
try {
  const reply = await alpha.echo({ message: "top secret plans" });
  console.log(reply.message);
} catch (err) {
  if (err instanceof ForbiddenWord) {
    console.log(`"${err.word}" is not allowed`);
  } else if (err instanceof ValidationError) {
    console.log(`${err.field}: ${err.reason}`);
  } else {
    throw err;
  }
}
