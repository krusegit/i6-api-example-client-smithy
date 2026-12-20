// smithy-typescript generated code
import type { CaseStyle, StepKind } from "./enums";

/**
 * Change the letter case of the text.
 * @public
 */
export interface Case {
  /**
   * A letter case.
   * @public
   */
  style: CaseStyle;
}

/**
 * Replace every (non-overlapping, left to right) occurrence of `from` by `to`.
 * @public
 */
export interface Replace {
  /**
   * The pattern, 1 to 64 characters (empty fails with `EmptyPattern`).
   * @public
   */
  from: string;

  /**
   * The replacement, at most 64 characters.
   * @public
   */
  to: string;
}

/**
 * Reverse the text by Unicode scalar value.
 * @public
 */
export interface ReverseStruct {}

/**
 * Keep the first `max_chars` characters (Unicode scalar values).
 * @public
 */
export interface Truncate {
  /**
   * Characters to keep.
   * @public
   */
  max_chars: number;
}

/**
 * One step: an object with exactly one key naming the step.
 * @public
 */
export type TransformUnion =
  | TransformUnion.CaseMember
  | TransformUnion.ReplaceMember
  | TransformUnion.ReverseMember
  | TransformUnion.TruncateMember
  | TransformUnion.$UnknownMember;

/**
 * @public
 */
export namespace TransformUnion {
  /**
   * Reverse the text by Unicode scalar value.
   * @public
   */
  export interface ReverseMember {
    reverse: ReverseStruct;
    case?: never;
    replace?: never;
    truncate?: never;
    $unknown?: never;
  }

  /**
   * Change the letter case of the text.
   * @public
   */
  export interface CaseMember {
    reverse?: never;
    case: Case;
    replace?: never;
    truncate?: never;
    $unknown?: never;
  }

  /**
   * Replace every (non-overlapping, left to right) occurrence of `from` by `to`.
   * @public
   */
  export interface ReplaceMember {
    reverse?: never;
    case?: never;
    replace: Replace;
    truncate?: never;
    $unknown?: never;
  }

  /**
   * Keep the first `max_chars` characters (Unicode scalar values).
   * @public
   */
  export interface TruncateMember {
    reverse?: never;
    case?: never;
    replace?: never;
    truncate: Truncate;
    $unknown?: never;
  }

  /**
   * @public
   */
  export interface $UnknownMember {
    reverse?: never;
    case?: never;
    replace?: never;
    truncate?: never;
    $unknown: [string, any];
  }

  /**
   * @deprecated unused in schema-serde mode.
   *
   */
  export interface Visitor<T> {
    reverse: (value: ReverseStruct) => T;
    case: (value: Case) => T;
    replace: (value: Replace) => T;
    truncate: (value: Truncate) => T;
    _: (name: string, value: any) => T;
  }
}

/**
 * One applied step and its output.
 * @public
 */
export interface AppliedStep {
  /**
   * Index of the step in `steps` (from 0).
   * @public
   */
  step_index: number;

  /**
   * The kind of a step.
   * @public
   */
  kind: StepKind;

  /**
   * One step: an object with exactly one key naming the step.
   * @public
   */
  step: TransformUnion;

  /**
   * The text after this step.
   * @public
   */
  output: string;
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

/**
 * A text and the pipeline of steps to apply to it, in order.
 * @public
 */
export interface TransformInput {
  /**
   * Input text, at most 10000 characters.
   * @public
   */
  text: string;

  /**
   * Steps applied in order. More than 16 fail with `TooManySteps`
   * (more than 64 are rejected as invalid).
   * @public
   */
  steps: TransformUnion[];
}

/**
 * The transformed text, every intermediate result and statistics.
 * @public
 */
export interface TransformOutput {
  /**
   * The text after the last step (the input if there are no steps).
   * @public
   */
  result: string;

  /**
   * Every step with its output, in order.
   * @public
   */
  applied: AppliedStep[];

  /**
   * `chars_in` (input characters), `chars_out` (result characters) and
   * `steps` (steps applied).
   * @public
   */
  stats: Record<string, number>;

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
