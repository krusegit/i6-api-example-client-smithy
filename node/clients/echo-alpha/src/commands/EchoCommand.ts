// smithy-typescript generated code
import type { MetadataBearer as __MetadataBearer } from "@smithy/types";

import { _ep0, _mw0, command } from "../commandBuilder";
import type { EchoInput, EchoOutput } from "../models/models_0";
import { Echo$ } from "../schemas/schemas_0";

/**
 * @public
 */
export type { __MetadataBearer };
/**
 * @public
 *
 * The input for {@link EchoCommand}.
 */
export interface EchoCommandInput extends EchoInput {}
/**
 * @public
 *
 * The output of {@link EchoCommand}.
 */
export interface EchoCommandOutput extends EchoOutput, __MetadataBearer {}

/**
 * Echo a message
 *
 * Returns `message` transformed by `style` (`plain`: unchanged, `shout`: uppercase, `whisper`: lowercase) and then concatenated `repeat` times (no separator).
 *
 * Errors, checked in this order:
 * - `QuotaExceeded` (429, retryable): `message` is exactly `trigger:quota`; `retry_after_ms` is 1000, also sent as the header `Retry-After: 1` (seconds).
 * - `ForbiddenWord` (422): a word of `message` (split on non-alphanumeric characters, compared case-insensitively) is `forbidden`, `secret` or `classified`; `word` is that entry.
 * - `OutputTooLarge` (422): the output would be longer than 100000 characters (`requested_chars` = characters of the styled message times `repeat`).
 * @example
 * Use a bare-bones client and the command you need to make an API call.
 * ```javascript
 * import { EchoAlphaClient, EchoCommand } from "@i6-example/echo-alpha-client"; // ES Modules import
 * // const { EchoAlphaClient, EchoCommand } = require("@i6-example/echo-alpha-client"); // CommonJS import
 * // import type { EchoAlphaClientConfig } from "@i6-example/echo-alpha-client";
 * const config = {}; // type is EchoAlphaClientConfig
 * const client = new EchoAlphaClient(config);
 * const input = { // EchoInput
 *   message: "STRING_VALUE", // required
 *   repeat: Number("int"),
 *   style: "plain" || "shout" || "whisper",
 * };
 * const command = new EchoCommand(input);
 * const response = await client.send(command);
 * // { // EchoOutput
 * //   message: "STRING_VALUE", // required
 * //   repeated: Number("long"), // required
 * //   style: "plain" || "shout" || "whisper", // required
 * //   served_by: "STRING_VALUE", // required
 * //   instance: "STRING_VALUE", // required
 * // };
 *
 * ```
 *
 * @param EchoCommandInput - {@link EchoCommandInput}
 * @returns {@link EchoCommandOutput}
 * @see {@link EchoCommandInput} for command's `input` shape.
 * @see {@link EchoCommandOutput} for command's `response` shape.
 * @see {@link EchoAlphaClientResolvedConfig | config} for EchoAlphaClient's `config` shape.
 *
 * @throws {@link ValidationError} (client fault)
 *  The request body is valid JSON but violates the operation's types or
 * constraints: a wrong type, a missing or unknown field, an unknown enum
 * value or union variant, or a violated field rule.
 *
 * @throws {@link BadRequest} (client fault)
 *  The request is malformed: the body is not valid JSON, or the target is invalid.
 *
 * @throws {@link NotFound} (client fault)
 *  The addressed API, route or operation does not exist.
 *
 * @throws {@link PayloadTooLarge} (client fault)
 *  The request body exceeds the size limit.
 *
 * @throws {@link UnsupportedMediaType} (client fault)
 *  The request body is not `application/json`.
 *
 * @throws {@link InternalError} (server fault)
 *  Unexpected failure in the API.
 *
 * @throws {@link BadGateway} (server fault)
 *  The proxy could not reach the API or got an invalid response from it.
 *
 * @throws {@link ServiceUnavailable} (server fault)
 *  No healthy instance of the API, or the proxy is overloaded; retry later.
 *
 * @throws {@link GatewayTimeout} (server fault)
 *  The API did not answer in time.
 *
 * @throws {@link ForbiddenWord} (client fault)
 *  The message contains a forbidden word (`forbidden`, `secret` or
 * `classified`, compared case-insensitively on words split at
 * non-alphanumeric characters).
 *
 * @throws {@link OutputTooLarge} (client fault)
 *  The output would be longer than 100000 characters.
 *
 * @throws {@link QuotaExceeded} (client fault)
 *  The echo quota is exhausted: sent when the message is exactly
 * `trigger:quota` (a deterministic demo trigger). Retry after `retry_after_ms`.
 *
 * @throws {@link EchoAlphaServiceException}
 * <p>Base exception class for all service exceptions from EchoAlpha service.</p>
 *
 *
 * @public
 */
export class EchoCommand extends command<EchoCommandInput, EchoCommandOutput>(
  _ep0,
  _mw0,
  "Echo",
  Echo$
) {
  /** @internal type navigation helper, not in runtime. */
  protected declare static __types: {
    api: {
      input: EchoInput;
      output: EchoOutput;
    };
    sdk: {
      input: EchoCommandInput;
      output: EchoCommandOutput;
    };
  };
}
