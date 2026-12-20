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
 * Returns `message` concatenated `repeat` times (no separator).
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
 * };
 * const command = new EchoCommand(input);
 * const response = await client.send(command);
 * // { // EchoOutput
 * //   message: "STRING_VALUE", // required
 * //   repeated: Number("long"), // required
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
 * @throws {@link BadRequest} (client fault)
 *  400: the request is invalid (malformed JSON, wrong types, violated constraints, bad target).
 *
 * @throws {@link NotFound} (client fault)
 *  404: the addressed resource or operation does not exist.
 *
 * @throws {@link UnsupportedMediaType} (client fault)
 *  415: the request body is not `application/json`.
 *
 * @throws {@link ClientError} (client fault)
 *  Any other 4xx status chosen by the API (e.g. 409); the response's status is the actual one.
 *
 * @throws {@link InternalError} (server fault)
 *  500: unexpected failure in the API.
 *
 * @throws {@link BadGateway} (server fault)
 *  502: the proxy could not reach the API or got an invalid response.
 *
 * @throws {@link ServiceUnavailable} (server fault)
 *  503: no healthy instance of the API, or the proxy is overloaded.
 *
 * @throws {@link GatewayTimeout} (server fault)
 *  504: the API did not answer in time.
 *
 * @throws {@link ServerError} (server fault)
 *  Any other 5xx status chosen by the API; the response's status is the actual one.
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
