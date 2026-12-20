// smithy-typescript generated code
import type { ExceptionOptionType as __ExceptionOptionType } from "@smithy/core/client";

import { EchoAlphaServiceException as __BaseException } from "./EchoAlphaServiceException";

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
 * The request is invalid.
 *
 * The body is not JSON or does not decode as the operation's request
 * type (a wrong type, a missing or unknown field, an unknown enum value
 * or union variant, a violated field rule), the API rejects a value, or
 * the request as a whole is refused (a malformed target or HTTP/1.1
 * request, cleartext where TLS is required).
 * @public
 */
export class ValidationError extends __BaseException {
  public static readonly shapeId: string = "i6#ValidationError";
  readonly name = "ValidationError" as const;
  readonly $fault = "client" as const;
  code: string;
  /**
   * Path of the offending body value (`items[2].name`); empty for the
   * body as a whole (malformed JSON) or the request itself.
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
 * The message contains a forbidden word (`forbidden`, `secret` or
 * `classified`, compared case-insensitively on words split at
 * non-alphanumeric characters).
 * @public
 */
export class ForbiddenWord extends __BaseException {
  public static readonly shapeId: string = "i6.echo_alpha#ForbiddenWord";
  readonly name = "ForbiddenWord" as const;
  readonly $fault = "client" as const;
  code: string;
  /**
   * The forbidden word found (lowercase list entry).
   * @public
   */
  word: string;

  /**
   * @internal
   */
  constructor(opts: __ExceptionOptionType<ForbiddenWord, __BaseException>) {
    super({
      name: "ForbiddenWord",
      $fault: "client",
      ...opts,
    });
    Object.setPrototypeOf(this, ForbiddenWord.prototype);
    this.code = opts.code;
    this.word = opts.word;
  }
}

/**
 * The echo quota is exhausted: sent when the message is exactly
 * `trigger:quota` (a deterministic demo trigger). Retry after `retry_after_ms`.
 * @public
 */
export class QuotaExceeded extends __BaseException {
  public static readonly shapeId: string = "i6.echo_alpha#QuotaExceeded";
  readonly name = "QuotaExceeded" as const;
  readonly $fault = "client" as const;
  $retryable = {};
  code: string;
  /**
   * Milliseconds to wait before retrying (1000); also sent as the
   * `Retry-After` header, in whole seconds rounded up.
   * @public
   */
  retry_after_ms: number;

  /**
   * @internal
   */
  constructor(opts: __ExceptionOptionType<QuotaExceeded, __BaseException>) {
    super({
      name: "QuotaExceeded",
      $fault: "client",
      ...opts,
    });
    Object.setPrototypeOf(this, QuotaExceeded.prototype);
    this.code = opts.code;
    this.retry_after_ms = opts.retry_after_ms;
  }
}
