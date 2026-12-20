// smithy-typescript generated code
/**
 * Message to echo back.
 * @public
 */
export interface EchoInput {
  /**
   * Text to echo, at most 10000 characters.
   * @public
   */
  message: string;

  /**
   * How many times to repeat the message.
   * @public
   */
  repeat?: number | undefined;
}

/**
 * Echoed message.
 * @public
 */
export interface EchoOutput {
  /**
   * The message repeated `repeated` times.
   * @public
   */
  message: string;

  /**
   * Number of repetitions applied.
   * @public
   */
  repeated: number;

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
