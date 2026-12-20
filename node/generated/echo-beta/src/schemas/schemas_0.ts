const _BG = "BadGateway";
const _BR = "BadRequest";
const _CE = "ClientError";
const _GT = "GatewayTimeout";
const _I = "Info";
const _IE = "InternalError";
const _II = "InfoInput";
const _IO = "InfoOutput";
const _NF = "NotFound";
const _R = "Reverse";
const _RI = "ReverseInput";
const _RO = "ReverseOutput";
const _SE = "ServerError";
const _SU = "ServiceUnavailable";
const _UMT = "UnsupportedMediaType";
const _c = "code";
const _cc = "char_count";
const _cl = "client";
const _e = "error";
const _h = "http";
const _hE = "httpError";
const _i = "instance";
const _m = "message";
const _n = "name";
const _r = "reversed";
const _s = "server";
const _sb = "smithy.ts.sdk.synthetic.i6.echo_beta";
const _sb_ = "served_by";
const _t = "text";
const _ta = "tags";
const _u = "uppercase";
const _um = "uptime_ms";
const _v = "version";
const n0 = "i6";
const n1 = "i6.echo_beta";

// smithy-typescript generated code
import { TypeRegistry } from "@smithy/core/schema";
import type { StaticErrorSchema, StaticListSchema, StaticOperationSchema, StaticStructureSchema } from "@smithy/types";

import { EchoBetaServiceException } from "../models/EchoBetaServiceException";
import {
  BadGateway,
  BadRequest,
  ClientError,
  GatewayTimeout,
  InternalError,
  NotFound,
  ServerError,
  ServiceUnavailable,
  UnsupportedMediaType,
} from "../models/errors";

/* eslint no-var: 0 */
const _sb_registry = new TypeRegistry(_sb);
export var EchoBetaServiceException$: StaticErrorSchema = [-3, _sb, "EchoBetaServiceException", 0, [], []];
_sb_registry.registerError(EchoBetaServiceException$, EchoBetaServiceException);
const n0_registry = new TypeRegistry(n0);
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
export var ClientError$: StaticErrorSchema = [-3, n0, _CE,
  { [_e]: _cl, [_hE]: 400 },
  [_c, _m],
  [0, 0], 2
];
n0_registry.registerError(ClientError$, ClientError);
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
export var ServerError$: StaticErrorSchema = [-3, n0, _SE,
  { [_e]: _s, [_hE]: 500 },
  [_c, _m],
  [0, 0], 2
];
n0_registry.registerError(ServerError$, ServerError);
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
/**
 * TypeRegistry instances containing modeled errors.
 * @internal
 *
 */
export const errorTypeRegistries = [
  _sb_registry,
  n0_registry,
]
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
export var ReverseInput$: StaticStructureSchema = [3, n1, _RI,
  0,
  [_t, _ta, _u],
  [0, 64 | 0, 2], 2
];
export var ReverseOutput$: StaticStructureSchema = [3, n1, _RO,
  0,
  [_r, _ta, _cc, _sb_, _i],
  [0, 64 | 0, 1, 0, 0], 5
];
var ReverseInputTagsList = 64 | 0;
var ReverseOutputTagsList = 64 | 0;
export var Info$: StaticOperationSchema = [9, n1, _I,
  { [_h]: ["GET", "/echo-beta/info", 200] }, () => InfoInput$, () => InfoOutput$
];
export var Reverse$: StaticOperationSchema = [9, n1, _R,
  { [_h]: ["POST", "/echo-beta/reverse", 200] }, () => ReverseInput$, () => ReverseOutput$
];
