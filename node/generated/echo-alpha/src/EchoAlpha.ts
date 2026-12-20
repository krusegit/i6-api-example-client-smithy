// smithy-typescript generated code
import { createAggregatedClient } from "@smithy/core/client";
import type { HttpHandlerOptions as __HttpHandlerOptions, MetricsRecorder as __MetricsRecorder } from "@smithy/types";

import { type EchoCommandInput, type EchoCommandOutput, EchoCommand } from "./commands/EchoCommand";
import { type InfoCommandInput, type InfoCommandOutput, InfoCommand } from "./commands/InfoCommand";
import { EchoAlphaClient } from "./EchoAlphaClient";

const commands = {
  EchoCommand,
  InfoCommand,
};

/**
 * @public
 */
export interface EchoAlphaRequestOptions extends __HttpHandlerOptions {
  metricsRecorder?: __MetricsRecorder<unknown>;
}

export interface EchoAlpha {
  /**
   * @see {@link EchoCommand}
   */
  echo(
    args: EchoCommandInput,
    options?: EchoAlphaRequestOptions
  ): Promise<EchoCommandOutput>;
  echo(
    args: EchoCommandInput,
    cb: (err: any, data?: EchoCommandOutput) => void
  ): void;
  echo(
    args: EchoCommandInput,
    options: EchoAlphaRequestOptions,
    cb: (err: any, data?: EchoCommandOutput) => void
  ): void;

  /**
   * @see {@link InfoCommand}
   */
  info(): Promise<InfoCommandOutput>;
  info(
    args: InfoCommandInput,
    options?: EchoAlphaRequestOptions
  ): Promise<InfoCommandOutput>;
  info(
    args: InfoCommandInput,
    cb: (err: any, data?: InfoCommandOutput) => void
  ): void;
  info(
    args: InfoCommandInput,
    options: EchoAlphaRequestOptions,
    cb: (err: any, data?: InfoCommandOutput) => void
  ): void;
}

/**
 * Proof-of-concept upstream API: echoes messages back, optionally repeated.
 * @public
 */
export class EchoAlpha extends EchoAlphaClient implements EchoAlpha {}
createAggregatedClient(commands, EchoAlpha);
