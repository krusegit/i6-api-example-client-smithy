// smithy-typescript generated code
/**
 * @public
 * @enum
 */
export const EchoStyle = {
  PLAIN: "plain",
  SHOUT: "shout",
  WHISPER: "whisper",
} as const;
/**
 * @public
 */
export type EchoStyle = (typeof EchoStyle)[keyof typeof EchoStyle];
