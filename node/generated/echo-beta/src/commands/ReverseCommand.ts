// smithy-typescript generated code
import type { MetadataBearer as __MetadataBearer } from "@smithy/types";

import { _ep0, _mw0, command } from "../commandBuilder";
import type { ReverseInput, ReverseOutput } from "../models/models_0";
import { Reverse$ } from "../schemas/schemas_0";

/**
 * @public
 */
export type { __MetadataBearer };
/**
 * @public
 *
 * The input for {@link ReverseCommand}.
 */
export interface ReverseCommandInput extends ReverseInput {}
/**
 * @public
 *
 * The output of {@link ReverseCommand}.
 */
export interface ReverseCommandOutput extends ReverseOutput, __MetadataBearer {}

/**
 * Reverse a text
 *
 * Reverses `text` by Unicode scalar value, then uppercases it if `uppercase` is true; `tags` are echoed unchanged.
 * @example
 * Use a bare-bones client and the command you need to make an API call.
 * ```javascript
 * import { EchoBetaClient, ReverseCommand } from "@i6-example/echo-beta-client"; // ES Modules import
 * // const { EchoBetaClient, ReverseCommand } = require("@i6-example/echo-beta-client"); // CommonJS import
 * // import type { EchoBetaClientConfig } from "@i6-example/echo-beta-client";
 * const config = {}; // type is EchoBetaClientConfig
 * const client = new EchoBetaClient(config);
 * const input = { // ReverseInput
 *   text: "STRING_VALUE", // required
 *   tags: [ // ReverseInputTagsList // required
 *     "STRING_VALUE",
 *   ],
 *   uppercase: true || false,
 * };
 * const command = new ReverseCommand(input);
 * const response = await client.send(command);
 * // { // ReverseOutput
 * //   reversed: "STRING_VALUE", // required
 * //   tags: [ // ReverseOutputTagsList // required
 * //     "STRING_VALUE",
 * //   ],
 * //   char_count: Number("long"), // required
 * //   served_by: "STRING_VALUE", // required
 * //   instance: "STRING_VALUE", // required
 * // };
 *
 * ```
 *
 * @param ReverseCommandInput - {@link ReverseCommandInput}
 * @returns {@link ReverseCommandOutput}
 * @see {@link ReverseCommandInput} for command's `input` shape.
 * @see {@link ReverseCommandOutput} for command's `response` shape.
 * @see {@link EchoBetaClientResolvedConfig | config} for EchoBetaClient's `config` shape.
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
 * @throws {@link EchoBetaServiceException}
 * <p>Base exception class for all service exceptions from EchoBeta service.</p>
 *
 *
 * @public
 */
export class ReverseCommand extends command<ReverseCommandInput, ReverseCommandOutput>(
  _ep0,
  _mw0,
  "Reverse",
  Reverse$
) {
  /** @internal type navigation helper, not in runtime. */
  protected declare static __types: {
    api: {
      input: ReverseInput;
      output: ReverseOutput;
    };
    sdk: {
      input: ReverseCommandInput;
      output: ReverseCommandOutput;
    };
  };
}
