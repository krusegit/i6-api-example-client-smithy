// smithy-typescript generated code
import type { ExceptionOptionType as __ExceptionOptionType } from "@smithy/core/client";

import { EchoBetaServiceException as __BaseException } from "./EchoBetaServiceException";

/**
 * The proxy could not reach the API or got an invalid response from it.
 * @public
 */
export class BadGateway extends __BaseException {
  public static readonly shapeId: string = "i6#BadGateway";
  readonly name = "BadGateway" as const;
  readonly $fault = "server" as const;
  code: string;
  /**
   * @internal
   */
  constructor(opts: __ExceptionOptionType<BadGateway, __BaseException>) {
    super({
      name: "BadGateway",
      $fault: "server",
      ...opts,
    });
    Object.setPrototypeOf(this, BadGateway.prototype);
    this.code = opts.code;
  }
}

/**
 * The request is malformed: the body is not valid JSON, or the target is invalid.
 * @public
 */
export class BadRequest extends __BaseException {
  public static readonly shapeId: string = "i6#BadRequest";
  readonly name = "BadRequest" as const;
  readonly $fault = "client" as const;
  code: string;
  /**
   * @internal
   */
  constructor(opts: __ExceptionOptionType<BadRequest, __BaseException>) {
    super({
      name: "BadRequest",
      $fault: "client",
      ...opts,
    });
    Object.setPrototypeOf(this, BadRequest.prototype);
    this.code = opts.code;
  }
}

/**
 * The API did not answer in time.
 * @public
 */
export class GatewayTimeout extends __BaseException {
  public static readonly shapeId: string = "i6#GatewayTimeout";
  readonly name = "GatewayTimeout" as const;
  readonly $fault = "server" as const;
  code: string;
  /**
   * @internal
   */
  constructor(opts: __ExceptionOptionType<GatewayTimeout, __BaseException>) {
    super({
      name: "GatewayTimeout",
      $fault: "server",
      ...opts,
    });
    Object.setPrototypeOf(this, GatewayTimeout.prototype);
    this.code = opts.code;
  }
}

/**
 * Unexpected failure in the API.
 * @public
 */
export class InternalError extends __BaseException {
  public static readonly shapeId: string = "i6#InternalError";
  readonly name = "InternalError" as const;
  readonly $fault = "server" as const;
  code: string;
  /**
   * @internal
   */
  constructor(opts: __ExceptionOptionType<InternalError, __BaseException>) {
    super({
      name: "InternalError",
      $fault: "server",
      ...opts,
    });
    Object.setPrototypeOf(this, InternalError.prototype);
    this.code = opts.code;
  }
}

/**
 * The addressed API, route or operation does not exist.
 * @public
 */
export class NotFound extends __BaseException {
  public static readonly shapeId: string = "i6#NotFound";
  readonly name = "NotFound" as const;
  readonly $fault = "client" as const;
  code: string;
  /**
   * @internal
   */
  constructor(opts: __ExceptionOptionType<NotFound, __BaseException>) {
    super({
      name: "NotFound",
      $fault: "client",
      ...opts,
    });
    Object.setPrototypeOf(this, NotFound.prototype);
    this.code = opts.code;
  }
}

/**
 * The request body exceeds the size limit.
 * @public
 */
export class PayloadTooLarge extends __BaseException {
  public static readonly shapeId: string = "i6#PayloadTooLarge";
  readonly name = "PayloadTooLarge" as const;
  readonly $fault = "client" as const;
  code: string;
  /**
   * @internal
   */
  constructor(opts: __ExceptionOptionType<PayloadTooLarge, __BaseException>) {
    super({
      name: "PayloadTooLarge",
      $fault: "client",
      ...opts,
    });
    Object.setPrototypeOf(this, PayloadTooLarge.prototype);
    this.code = opts.code;
  }
}

/**
 * No healthy instance of the API, or the proxy is overloaded; retry later.
 * @public
 */
export class ServiceUnavailable extends __BaseException {
  public static readonly shapeId: string = "i6#ServiceUnavailable";
  readonly name = "ServiceUnavailable" as const;
  readonly $fault = "server" as const;
  $retryable = {};
  code: string;
  /**
   * @internal
   */
  constructor(opts: __ExceptionOptionType<ServiceUnavailable, __BaseException>) {
    super({
      name: "ServiceUnavailable",
      $fault: "server",
      ...opts,
    });
    Object.setPrototypeOf(this, ServiceUnavailable.prototype);
    this.code = opts.code;
  }
}

/**
 * The request body is not `application/json`.
 * @public
 */
export class UnsupportedMediaType extends __BaseException {
  public static readonly shapeId: string = "i6#UnsupportedMediaType";
  readonly name = "UnsupportedMediaType" as const;
  readonly $fault = "client" as const;
  code: string;
  /**
   * @internal
   */
  constructor(opts: __ExceptionOptionType<UnsupportedMediaType, __BaseException>) {
    super({
      name: "UnsupportedMediaType",
      $fault: "client",
      ...opts,
    });
    Object.setPrototypeOf(this, UnsupportedMediaType.prototype);
    this.code = opts.code;
  }
}

/**
 * The request body is valid JSON but violates the operation's types or
 * constraints: a wrong type, a missing or unknown field, an unknown enum
 * value or union variant, or a violated field rule.
 * @public
 */
export class ValidationError extends __BaseException {
  public static readonly shapeId: string = "i6#ValidationError";
  readonly name = "ValidationError" as const;
  readonly $fault = "client" as const;
  code: string;
  /**
   * Path of the offending value (`items[2].name`; empty for the whole body).
   * @public
   */
  field: string;

  /**
   * What is wrong with it.
   * @public
   */
  reason: string;

  /**
   * @internal
   */
  constructor(opts: __ExceptionOptionType<ValidationError, __BaseException>) {
    super({
      name: "ValidationError",
      $fault: "client",
      ...opts,
    });
    Object.setPrototypeOf(this, ValidationError.prototype);
    this.code = opts.code;
    this.field = opts.field;
    this.reason = opts.reason;
  }
}

/**
 * A `replace` step has an empty `from` pattern.
 * @public
 */
export class EmptyPattern extends __BaseException {
  public static readonly shapeId: string = "i6.echo_beta#EmptyPattern";
  readonly name = "EmptyPattern" as const;
  readonly $fault = "client" as const;
  code: string;
  /**
   * Index of the offending step.
   * @public
   */
  step_index: number;

  /**
   * @internal
   */
  constructor(opts: __ExceptionOptionType<EmptyPattern, __BaseException>) {
    super({
      name: "EmptyPattern",
      $fault: "client",
      ...opts,
    });
    Object.setPrototypeOf(this, EmptyPattern.prototype);
    this.code = opts.code;
    this.step_index = opts.step_index;
  }
}

/**
 * A step's result is longer than 10000 characters (replacements could
 * otherwise grow the text exponentially).
 * @public
 */
export class ResultTooLarge extends __BaseException {
  public static readonly shapeId: string = "i6.echo_beta#ResultTooLarge";
  readonly name = "ResultTooLarge" as const;
  readonly $fault = "client" as const;
  code: string;
  /**
   * Index of the step whose result is too large.
   * @public
   */
  step_index: number;

  /**
   * The limit in characters (10000).
   * @public
   */
  max_chars: number;

  /**
   * @internal
   */
  constructor(opts: __ExceptionOptionType<ResultTooLarge, __BaseException>) {
    super({
      name: "ResultTooLarge",
      $fault: "client",
      ...opts,
    });
    Object.setPrototypeOf(this, ResultTooLarge.prototype);
    this.code = opts.code;
    this.step_index = opts.step_index;
    this.max_chars = opts.max_chars;
  }
}

/**
 * The pipeline has more than 16 steps.
 * @public
 */
export class TooManySteps extends __BaseException {
  public static readonly shapeId: string = "i6.echo_beta#TooManySteps";
  readonly name = "TooManySteps" as const;
  readonly $fault = "client" as const;
  code: string;
  /**
   * The most steps allowed (16).
   * @public
   */
  max: number;

  /**
   * @internal
   */
  constructor(opts: __ExceptionOptionType<TooManySteps, __BaseException>) {
    super({
      name: "TooManySteps",
      $fault: "client",
      ...opts,
    });
    Object.setPrototypeOf(this, TooManySteps.prototype);
    this.code = opts.code;
    this.max = opts.max;
  }
}
