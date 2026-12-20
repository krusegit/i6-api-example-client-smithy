// smithy-typescript generated code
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

/**
 * Text to reverse.
 * @public
 */
export interface ReverseInput {
  /**
   * Text to reverse (by Unicode scalar value), at most 10000 characters.
   * @public
   */
  text: string;

  /**
   * Tags echoed back unchanged: at most 100, each at most 256 characters.
   * @public
   */
  tags: string[];

  /**
   * Uppercase the reversed text.
   * @public
   */
  uppercase?: boolean | undefined;
}

/**
 * Reversed text.
 * @public
 */
export interface ReverseOutput {
  /**
   * The reversed (optionally uppercased) text.
   * @public
   */
  reversed: string;

  /**
   * Tags from the request.
   * @public
   */
  tags: string[];

  /**
   * Number of Unicode scalar values in `text`.
   * @public
   */
  char_count: number;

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
