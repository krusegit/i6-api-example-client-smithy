// smithy-typescript generated code
import type { MetadataBearer as __MetadataBearer } from "@smithy/types";

import { _ep0, _mw0, command } from "../commandBuilder";
import type { InfoInput, InfoOutput } from "../models/models_0";
import { Info$ } from "../schemas/schemas_0";

/**
 * @public
 */
export type { __MetadataBearer };
/**
 * @public
 *
 * The input for {@link InfoCommand}.
 */
export interface InfoCommandInput extends InfoInput {}
/**
 * @public
 *
 * The output of {@link InfoCommand}.
 */
export interface InfoCommandOutput extends InfoOutput, __MetadataBearer {}

/**
 * Identity and uptime of the serving instance
 *
 * Reports the API name, version, instance id and uptime.
 * @example
 * Use a bare-bones client and the command you need to make an API call.
 * ```javascript
 * import { EchoBetaClient, InfoCommand } from "@i6-example/echo-beta-client"; // ES Modules import
 * // const { EchoBetaClient, InfoCommand } = require("@i6-example/echo-beta-client"); // CommonJS import
 * // import type { EchoBetaClientConfig } from "@i6-example/echo-beta-client";
 * const config = {}; // type is EchoBetaClientConfig
 * const client = new EchoBetaClient(config);
 * const input = {};
 * const command = new InfoCommand(input);
 * const response = await client.send(command);
 * // { // InfoOutput
 * //   name: "STRING_VALUE", // required
 * //   version: "STRING_VALUE", // required
 * //   instance: "STRING_VALUE", // required
 * //   uptime_ms: Number("long"), // required
 * // };
 *
 * ```
 *
 * @param InfoCommandInput - {@link InfoCommandInput}
 * @returns {@link InfoCommandOutput}
 * @see {@link InfoCommandInput} for command's `input` shape.
 * @see {@link InfoCommandOutput} for command's `response` shape.
 * @see {@link EchoBetaClientResolvedConfig | config} for EchoBetaClient's `config` shape.
 *
 * @throws {@link BadRequest} (client fault)
 *  400: the request is invalid (malformed JSON, wrong types, violated constraints, bad target).
 *
 * @throws {@link NotFound} (client fault)
 *  404: the addressed resource or operation does not exist.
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
export class InfoCommand extends command<InfoCommandInput, InfoCommandOutput>(
  _ep0,
  _mw0,
  "Info",
  Info$
) {
  /** @internal type navigation helper, not in runtime. */
  protected declare static __types: {
    api: {
      input: {};
      output: InfoOutput;
    };
    sdk: {
      input: InfoCommandInput;
      output: InfoCommandOutput;
    };
  };
}
