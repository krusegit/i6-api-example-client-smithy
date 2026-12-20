const _BG = "BadGateway";
const _BR = "BadRequest";
const _E = "Echo";
const _EI = "EchoInput";
const _EO = "EchoOutput";
const _FW = "ForbiddenWord";
const _GT = "GatewayTimeout";
const _I = "Info";
const _IE = "InternalError";
const _II = "InfoInput";
const _IO = "InfoOutput";
const _NF = "NotFound";
const _OTL = "OutputTooLarge";
const _PTL = "PayloadTooLarge";
const _QE = "QuotaExceeded";
const _SU = "ServiceUnavailable";
const _UMT = "UnsupportedMediaType";
const _VE = "ValidationError";
const _c = "code";
const _cl = "client";
const _e = "error";
const _f = "field";
const _h = "http";
const _hE = "httpError";
const _i = "instance";
const _m = "message";
const _mc = "max_chars";
const _n = "name";
const _r = "reason";
const _ram = "retry_after_ms";
const _rc = "requested_chars";
const _re = "repeat";
const _rep = "repeated";
const _s = "server";
const _sa = "smithy.ts.sdk.synthetic.i6.echo_alpha";
const _sb = "served_by";
const _st = "style";
const _um = "uptime_ms";
const _v = "version";
const _w = "word";
const n0 = "i6";
const n1 = "i6.echo_alpha";

// smithy-typescript generated code
import { TypeRegistry } from "@smithy/core/schema";
import type { StaticErrorSchema, StaticOperationSchema, StaticStructureSchema } from "@smithy/types";

import { EchoAlphaServiceException } from "../models/EchoAlphaServiceException";
import {
  BadGateway,
  BadRequest,
  ForbiddenWord,
  GatewayTimeout,
  InternalError,
  NotFound,
  OutputTooLarge,
  PayloadTooLarge,
  QuotaExceeded,
  ServiceUnavailable,
  UnsupportedMediaType,
  ValidationError,
} from "../models/errors";

/* eslint no-var: 0 */
const _sa_registry = new TypeRegistry(_sa);
export var EchoAlphaServiceException$: StaticErrorSchema = [-3, _sa, "EchoAlphaServiceException", 0, [], []];
_sa_registry.registerError(EchoAlphaServiceException$, EchoAlphaServiceException);
const n0_registry = new TypeRegistry(n0);
const n1_registry = new TypeRegistry(n1);
export var BadGateway$: StaticErrorSchema = [-3, n0, _BG,
  { [_e]: _s, [_hE]: 502 },
  [_c, _m],
  [0, 0], 2
];
n0_registry.registerError(BadGateway$, BadGateway);
export var BadRequest$: StaticErrorSchema = [-3, n0, _BR,
  { [_e]: _cl, [_hE]: 400 },
  [_c, _m],
  [0, 0], 2
];
n0_registry.registerError(BadRequest$, BadRequest);
export var GatewayTimeout$: StaticErrorSchema = [-3, n0, _GT,
  { [_e]: _s, [_hE]: 504 },
  [_c, _m],
  [0, 0], 2
];
n0_registry.registerError(GatewayTimeout$, GatewayTimeout);
export var InternalError$: StaticErrorSchema = [-3, n0, _IE,
  { [_e]: _s, [_hE]: 500 },
  [_c, _m],
  [0, 0], 2
];
n0_registry.registerError(InternalError$, InternalError);
export var NotFound$: StaticErrorSchema = [-3, n0, _NF,
  { [_e]: _cl, [_hE]: 404 },
  [_c, _m],
  [0, 0], 2
];
n0_registry.registerError(NotFound$, NotFound);
export var PayloadTooLarge$: StaticErrorSchema = [-3, n0, _PTL,
  { [_e]: _cl, [_hE]: 413 },
  [_c, _m],
  [0, 0], 2
];
n0_registry.registerError(PayloadTooLarge$, PayloadTooLarge);
export var ServiceUnavailable$: StaticErrorSchema = [-3, n0, _SU,
  { [_e]: _s, [_hE]: 503 },
  [_c, _m],
  [0, 0], 2
];
n0_registry.registerError(ServiceUnavailable$, ServiceUnavailable);
export var UnsupportedMediaType$: StaticErrorSchema = [-3, n0, _UMT,
  { [_e]: _cl, [_hE]: 415 },
  [_c, _m],
  [0, 0], 2
];
n0_registry.registerError(UnsupportedMediaType$, UnsupportedMediaType);
export var ValidationError$: StaticErrorSchema = [-3, n0, _VE,
  { [_e]: _cl, [_hE]: 400 },
  [_c, _m, _f, _r],
  [0, 0, 0, 0], 4
];
n0_registry.registerError(ValidationError$, ValidationError);
export var ForbiddenWord$: StaticErrorSchema = [-3, n1, _FW,
  { [_e]: _cl, [_hE]: 422 },
  [_c, _m, _w],
  [0, 0, 0], 3
];
n1_registry.registerError(ForbiddenWord$, ForbiddenWord);
export var OutputTooLarge$: StaticErrorSchema = [-3, n1, _OTL,
  { [_e]: _cl, [_hE]: 422 },
  [_c, _m, _mc, _rc],
  [0, 0, 1, 1], 4
];
n1_registry.registerError(OutputTooLarge$, OutputTooLarge);
export var QuotaExceeded$: StaticErrorSchema = [-3, n1, _QE,
  { [_e]: _cl, [_hE]: 429 },
  [_c, _m, _ram],
  [0, 0, 1], 3
];
n1_registry.registerError(QuotaExceeded$, QuotaExceeded);
/**
 * TypeRegistry instances containing modeled errors.
 * @internal
 *
 */
export const errorTypeRegistries = [
  _sa_registry,
  n0_registry,
  n1_registry,
]
export var EchoInput$: StaticStructureSchema = [3, n1, _EI,
  0,
  [_m, _re, _st],
  [0, 1, 0], 1
];
export var EchoOutput$: StaticStructureSchema = [3, n1, _EO,
  0,
  [_m, _rep, _st, _sb, _i],
  [0, 1, 0, 0, 0], 5
];
export var InfoInput$: StaticStructureSchema = [3, n1, _II,
  0,
  [],
  []
];
export var InfoOutput$: StaticStructureSchema = [3, n1, _IO,
  0,
  [_n, _v, _i, _um],
  [0, 0, 0, 1], 4
];
export var Echo$: StaticOperationSchema = [9, n1, _E,
  { [_h]: ["POST", "/echo-alpha/echo", 200] }, () => EchoInput$, () => EchoOutput$
];
export var Info$: StaticOperationSchema = [9, n1, _I,
  { [_h]: ["GET", "/echo-alpha/info", 200] }, () => InfoInput$, () => InfoOutput$
];
