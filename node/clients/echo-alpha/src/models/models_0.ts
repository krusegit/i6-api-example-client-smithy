// smithy-typescript generated code
import type { EchoStyle } from "./enums";

/**
 * Message to echo back.
 * @public
 */
export interface EchoInput {
  /**
   * Text to echo, at most 10000 characters. Exactly `trigger:quota` fails with
   * `QuotaExceeded`; the words `forbidden`, `secret` and `classified` (any
   * case) fail with `ForbiddenWord`.
   * @public
   */
  message: string;

  /**
   * How many times to repeat the message. The output must not exceed 100000
   * characters (otherwise a `ValidationError` at `repeat`).
   * @public
   */
  repeat?: number | undefined;

  /**
   * How the message is transformed before it is repeated.
   * @public
   */
  style?: EchoStyle | undefined;
}

/**
 * Echoed message.
 * @public
 */
export interface EchoOutput {
  /**
   * The styled message repeated `repeated` times.
   * @public
   */
  message: string;

  /**
   * Number of repetitions applied.
   * @public
   */
  repeated: number;

  /**
   * How the message is transformed before it is repeated.
   * @public
   */
  style: EchoStyle;

  /**
   * Name of the API that served the request.
   * @public
   */
  served_by: string;

  /**
   * Instance id of the serving process.
   * @public
   */
  instance: string;
}

/**
 * @public
 */
export interface InfoInput {}

/**
 * Identity and uptime of the serving instance.
 * @public
 */
export interface InfoOutput {
  /**
   * API name.
   * @public
   */
  name: string;

  /**
   * API version.
   * @public
   */
  version: string;

  /**
   * Instance id of the serving process.
   * @public
   */
  instance: string;

  /**
   * Milliseconds since the instance started.
   * @public
   */
  uptime_ms: number;
}
