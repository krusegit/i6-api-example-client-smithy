// smithy-typescript generated code
import { makeBuilder } from "@smithy/core/client";
import { getEndpointPlugin } from "@smithy/core/endpoints";
import type { EndpointParameterInstructions } from "@smithy/types";

import type { EchoAlphaClientResolvedConfig, ServiceInputTypes, ServiceOutputTypes } from "./EchoAlphaClient";
import { commonParams } from "./endpoint/EndpointParameters";


/**
 * @internal
 */
export const command = makeBuilder<EchoAlphaClientResolvedConfig, ServiceInputTypes, ServiceOutputTypes>(commonParams, "EchoAlpha", "EchoAlphaClient", getEndpointPlugin);

/**
 * @internal
 */
export const _ep0: EndpointParameterInstructions = {};

/**
 * @internal
 */
export const _mw0 = (Command: any, cs: any, config: any, o: any) => [
];
