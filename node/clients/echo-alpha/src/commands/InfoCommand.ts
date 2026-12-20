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
 * import { EchoAlphaClient, InfoCommand } from "@i6-example/echo-alpha-client"; // ES Modules import
 * // const { EchoAlphaClient, InfoCommand } = require("@i6-example/echo-alpha-client"); // CommonJS import
 * // import type { EchoAlphaClientConfig } from "@i6-example/echo-alpha-client";
 * const config = {}; // type is EchoAlphaClientConfig
 * const client = new EchoAlphaClient(config);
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
 * @see {@link EchoAlphaClientResolvedConfig | config} for EchoAlphaClient's `config` shape.
 *
 * @throws {@link NotFound} (client fault)
 *  The addressed API, route or operation does not exist.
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
 * @throws {@link EchoAlphaServiceException}
 * <p>Base exception class for all service exceptions from EchoAlpha service.</p>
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
