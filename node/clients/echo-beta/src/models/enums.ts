// smithy-typescript generated code
/**
 * @public
 * @enum
 */
export const StepKind = {
  CASE: "case",
  REPLACE: "replace",
  REVERSE: "reverse",
  TRUNCATE: "truncate",
} as const;
/**
 * @public
 */
export type StepKind = (typeof StepKind)[keyof typeof StepKind];

/**
 * @public
 * @enum
 */
export const CaseStyle = {
  LOWER: "lower",
  TITLE: "title",
  UPPER: "upper",
} as const;
/**
 * @public
 */
export type CaseStyle = (typeof CaseStyle)[keyof typeof CaseStyle];
