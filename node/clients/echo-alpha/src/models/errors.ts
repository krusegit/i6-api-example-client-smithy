// smithy-typescript generated code
import type { ExceptionOptionType as __ExceptionOptionType } from "@smithy/core/client";

import { EchoAlphaServiceException as __BaseException } from "./EchoAlphaServiceException";

/**
 * 502: the proxy could not reach the API or got an invalid response.
 * @public
 */
export class BadGateway extends __BaseException {
  public static readonly shapeId: string = "i6#BadGateway";
  readonly name = "BadGateway" as const;
  readonly $fault = "server" as const;
  /**
   * Machine-readable snake_case error code, e.g. `bad_request`.
   * @public
   */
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
 * 400: the request is invalid (malformed JSON, wrong types, violated constraints, bad target).
 * @public
 */
export class BadRequest extends __BaseException {
  public static readonly shapeId: string = "i6#BadRequest";
  readonly name = "BadRequest" as const;
  readonly $fault = "client" as const;
  /**
   * Machine-readable snake_case error code, e.g. `bad_request`.
   * @public
   */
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
 * Any other 4xx status chosen by the API (e.g. 409); the response's status is the actual one.
 * @public
 */
export class ClientError extends __BaseException {
  public static readonly shapeId: string = "i6#ClientError";
  readonly name = "ClientError" as const;
  readonly $fault = "client" as const;
  /**
   * Machine-readable snake_case error code, e.g. `bad_request`.
   * @public
   */
  code: string;

  /**
   * @internal
   */
  constructor(opts: __ExceptionOptionType<ClientError, __BaseException>) {
    super({
      name: "ClientError",
      $fault: "client",
      ...opts,
    });
    Object.setPrototypeOf(this, ClientError.prototype);
    this.code = opts.code;
  }
}

/**
 * 504: the API did not answer in time.
 * @public
 */
export class GatewayTimeout extends __BaseException {
  public static readonly shapeId: string = "i6#GatewayTimeout";
  readonly name = "GatewayTimeout" as const;
  readonly $fault = "server" as const;
  /**
   * Machine-readable snake_case error code, e.g. `bad_request`.
   * @public
   */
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
 * 500: unexpected failure in the API.
 * @public
 */
export class InternalError extends __BaseException {
  public static readonly shapeId: string = "i6#InternalError";
  readonly name = "InternalError" as const;
  readonly $fault = "server" as const;
  /**
   * Machine-readable snake_case error code, e.g. `bad_request`.
   * @public
   */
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
 * 404: the addressed resource or operation does not exist.
 * @public
 */
export class NotFound extends __BaseException {
  public static readonly shapeId: string = "i6#NotFound";
  readonly name = "NotFound" as const;
  readonly $fault = "client" as const;
  /**
   * Machine-readable snake_case error code, e.g. `bad_request`.
   * @public
   */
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
 * Any other 5xx status chosen by the API; the response's status is the actual one.
 * @public
 */
export class ServerError extends __BaseException {
  public static readonly shapeId: string = "i6#ServerError";
  readonly name = "ServerError" as const;
  readonly $fault = "server" as const;
  /**
   * Machine-readable snake_case error code, e.g. `bad_request`.
   * @public
   */
  code: string;

  /**
   * @internal
   */
  constructor(opts: __ExceptionOptionType<ServerError, __BaseException>) {
    super({
      name: "ServerError",
      $fault: "server",
      ...opts,
    });
    Object.setPrototypeOf(this, ServerError.prototype);
    this.code = opts.code;
  }
}

/**
 * 503: no healthy instance of the API, or the proxy is overloaded.
 * @public
 */
export class ServiceUnavailable extends __BaseException {
  public static readonly shapeId: string = "i6#ServiceUnavailable";
  readonly name = "ServiceUnavailable" as const;
  readonly $fault = "server" as const;
  /**
   * Machine-readable snake_case error code, e.g. `bad_request`.
   * @public
   */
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
 * 415: the request body is not `application/json`.
 * @public
 */
export class UnsupportedMediaType extends __BaseException {
  public static readonly shapeId: string = "i6#UnsupportedMediaType";
  readonly name = "UnsupportedMediaType" as const;
  readonly $fault = "client" as const;
  /**
   * Machine-readable snake_case error code, e.g. `bad_request`.
   * @public
   */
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
