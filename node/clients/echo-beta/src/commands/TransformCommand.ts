// smithy-typescript generated code
import type { MetadataBearer as __MetadataBearer } from "@smithy/types";

import { _ep0, _mw0, command } from "../commandBuilder";
import type { TransformInput, TransformOutput } from "../models/models_0";
import { Transform$ } from "../schemas/schemas_0";

/**
 * @public
 */
export type { __MetadataBearer };
/**
 * @public
 *
 * The input for {@link TransformCommand}.
 */
export interface TransformCommandInput extends TransformInput {}
/**
 * @public
 *
 * The output of {@link TransformCommand}.
 */
export interface TransformCommandOutput extends TransformOutput, __MetadataBearer {}

/**
 * Apply a pipeline of text transformations
 *
 * Applies `steps` to `text` in order and returns the result, every step's output and statistics (`chars_in`, `chars_out`, `steps`). A step is an object with exactly one key: `reverse` (by Unicode scalar value), `case` (`upper`, `lower`, or `title`: first character of each whitespace-separated word uppercased, the rest lowercased), `replace` (every occurrence of `from` by `to`) or `truncate` (keep the first `max_chars` characters).
 *
 * Errors:
 * - `TooManySteps` (400): more than 16 steps (more than 64 are a `ValidationError`).
 * - `EmptyPattern` (422): a `replace` step has an empty `from`; `step_index` names it.
 * - `ResultTooLarge` (422): a step's result is longer than 10000 characters; `step_index` names it.
 * Steps run in order, so the first failing step decides; `TooManySteps` is checked first.
 * @example
 * Use a bare-bones client and the command you need to make an API call.
 * ```javascript
 * import { EchoBetaClient, TransformCommand } from "@i6-example/echo-beta-client"; // ES Modules import
 * // const { EchoBetaClient, TransformCommand } = require("@i6-example/echo-beta-client"); // CommonJS import
 * // import type { EchoBetaClientConfig } from "@i6-example/echo-beta-client";
 * const config = {}; // type is EchoBetaClientConfig
 * const client = new EchoBetaClient(config);
 * const input = { // TransformInput
 *   text: "STRING_VALUE", // required
 *   steps: [ // TransformInputStepsList // required
 *     { // TransformUnion Union: only one key present
 *       reverse: {},
 *       case: { // Case
 *         style: "upper" || "lower" || "title", // required
 *       },
 *       replace: { // Replace
 *         from: "STRING_VALUE", // required
 *         to: "STRING_VALUE", // required
 *       },
 *       truncate: { // Truncate
 *         max_chars: Number("long"), // required
 *       },
 *     },
 *   ],
 * };
 * const command = new TransformCommand(input);
 * const response = await client.send(command);
 * // { // TransformOutput
 * //   result: "STRING_VALUE", // required
 * //   applied: [ // TransformOutputAppliedList // required
 * //     { // AppliedStep
 * //       step_index: Number("long"), // required
 * //       kind: "reverse" || "case" || "replace" || "truncate", // required
 * //       step: { // TransformUnion Union: only one key present
 * //         reverse: {},
 * //         case: { // Case
 * //           style: "upper" || "lower" || "title", // required
 * //         },
 * //         replace: { // Replace
 * //           from: "STRING_VALUE", // required
 * //           to: "STRING_VALUE", // required
 * //         },
 * //         truncate: { // Truncate
 * //           max_chars: Number("long"), // required
 * //         },
 * //       },
 * //       output: "STRING_VALUE", // required
 * //     },
 * //   ],
 * //   stats: { // TransformOutputStatsMap // required
 * //     "<keys>": Number("long"),
 * //   },
 * //   served_by: "STRING_VALUE", // required
 * //   instance: "STRING_VALUE", // required
 * // };
 *
 * ```
 *
 * @param TransformCommandInput - {@link TransformCommandInput}
 * @returns {@link TransformCommandOutput}
 * @see {@link TransformCommandInput} for command's `input` shape.
 * @see {@link TransformCommandOutput} for command's `response` shape.
 * @see {@link EchoBetaClientResolvedConfig | config} for EchoBetaClient's `config` shape.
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
 * @throws {@link TooManySteps} (client fault)
 *  The pipeline has more than 16 steps.
 *
 * @throws {@link EmptyPattern} (client fault)
 *  A `replace` step has an empty `from` pattern.
 *
 * @throws {@link ResultTooLarge} (client fault)
 *  A step's result is longer than 10000 characters (replacements could
 * otherwise grow the text exponentially).
 *
 * @throws {@link EchoBetaServiceException}
 * <p>Base exception class for all service exceptions from EchoBeta service.</p>
 *
 *
 * @public
 */
export class TransformCommand extends command<TransformCommandInput, TransformCommandOutput>(
  _ep0,
  _mw0,
  "Transform",
  Transform$
) {
  /** @internal type navigation helper, not in runtime. */
  protected declare static __types: {
    api: {
      input: TransformInput;
      output: TransformOutput;
    };
    sdk: {
      input: TransformCommandInput;
      output: TransformCommandOutput;
    };
  };
}
