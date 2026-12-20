// smithy-typescript generated code
import { createAggregatedClient } from "@smithy/core/client";
import type { HttpHandlerOptions as __HttpHandlerOptions, MetricsRecorder as __MetricsRecorder } from "@smithy/types";

import { type InfoCommandInput, type InfoCommandOutput, InfoCommand } from "./commands/InfoCommand";
import { type ReverseCommandInput, type ReverseCommandOutput, ReverseCommand } from "./commands/ReverseCommand";
import { type TransformCommandInput, type TransformCommandOutput, TransformCommand } from "./commands/TransformCommand";
import { EchoBetaClient } from "./EchoBetaClient";

const commands = {
  InfoCommand,
  ReverseCommand,
  TransformCommand,
};

/**
 * @public
 */
export interface EchoBetaRequestOptions extends __HttpHandlerOptions {
  metricsRecorder?: __MetricsRecorder<unknown>;
}

export interface EchoBeta {
  /**
   * @see {@link InfoCommand}
   */
  info(): Promise<InfoCommandOutput>;
  info(
    args: InfoCommandInput,
    options?: EchoBetaRequestOptions
  ): Promise<InfoCommandOutput>;
  info(
    args: InfoCommandInput,
    cb: (err: any, data?: InfoCommandOutput) => void
  ): void;
  info(
    args: InfoCommandInput,
    options: EchoBetaRequestOptions,
    cb: (err: any, data?: InfoCommandOutput) => void
  ): void;

  /**
   * @see {@link ReverseCommand}
   */
  reverse(
    args: ReverseCommandInput,
    options?: EchoBetaRequestOptions
  ): Promise<ReverseCommandOutput>;
  reverse(
    args: ReverseCommandInput,
    cb: (err: any, data?: ReverseCommandOutput) => void
  ): void;
  reverse(
    args: ReverseCommandInput,
    options: EchoBetaRequestOptions,
    cb: (err: any, data?: ReverseCommandOutput) => void
  ): void;

  /**
   * @see {@link TransformCommand}
   */
  transform(
    args: TransformCommandInput,
    options?: EchoBetaRequestOptions
  ): Promise<TransformCommandOutput>;
  transform(
    args: TransformCommandInput,
    cb: (err: any, data?: TransformCommandOutput) => void
  ): void;
  transform(
    args: TransformCommandInput,
    options: EchoBetaRequestOptions,
    cb: (err: any, data?: TransformCommandOutput) => void
  ): void;
}

/**
 * Proof-of-concept upstream API: reverses text and echoes tags, and applies transformation pipelines.
 * @public
 */
export class EchoBeta extends EchoBetaClient implements EchoBeta {}
createAggregatedClient(commands, EchoBeta);
