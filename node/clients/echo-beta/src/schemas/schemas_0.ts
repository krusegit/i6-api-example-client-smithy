const _AS = "AppliedStep";
const _BG = "BadGateway";
const _BR = "BadRequest";
const _C = "Case";
const _EP = "EmptyPattern";
const _GT = "GatewayTimeout";
const _I = "Info";
const _IE = "InternalError";
const _II = "InfoInput";
const _IO = "InfoOutput";
const _NF = "NotFound";
const _PTL = "PayloadTooLarge";
const _R = "Replace";
const _RI = "ReverseInput";
const _RO = "ReverseOutput";
const _RS = "ReverseStruct";
const _RTL = "ResultTooLarge";
const _Re = "Reverse";
const _SU = "ServiceUnavailable";
const _T = "Truncate";
const _TI = "TransformInput";
const _TISL = "TransformInputStepsList";
const _TMS = "TooManySteps";
const _TO = "TransformOutput";
const _TOAL = "TransformOutputAppliedList";
const _TU = "TransformUnion";
const _Tr = "Transform";
const _UMT = "UnsupportedMediaType";
const _VE = "ValidationError";
const _a = "applied";
const _c = "code";
const _ca = "case";
const _cc = "char_count";
const _cl = "client";
const _e = "error";
const _f = "field";
const _fr = "from";
const _h = "http";
const _hE = "httpError";
const _i = "instance";
const _k = "kind";
const _m = "message";
const _ma = "max";
const _mc = "max_chars";
const _n = "name";
const _o = "output";
const _r = "reason";
const _re = "reversed";
const _rep = "replace";
const _res = "result";
const _rev = "reverse";
const _s = "server";
const _sb = "smithy.ts.sdk.synthetic.i6.echo_beta";
const _sb_ = "served_by";
const _si = "step_index";
const _st = "step";
const _sta = "stats";
const _ste = "steps";
const _sty = "style";
const _t = "to";
const _ta = "tags";
const _te = "text";
const _tr = "truncate";
const _u = "uppercase";
const _um = "uptime_ms";
const _v = "version";
const n0 = "i6";
const n1 = "i6.echo_beta";

// smithy-typescript generated code
import { TypeRegistry } from "@smithy/core/schema";
import type {
  StaticErrorSchema,
  StaticListSchema,
  StaticMapSchema,
  StaticOperationSchema,
  StaticStructureSchema,
  StaticUnionSchema,
} from "@smithy/types";

import { EchoBetaServiceException } from "../models/EchoBetaServiceException";
import {
  BadGateway,
  BadRequest,
  EmptyPattern,
  GatewayTimeout,
  InternalError,
  NotFound,
  PayloadTooLarge,
  ResultTooLarge,
  ServiceUnavailable,
  TooManySteps,
  UnsupportedMediaType,
  ValidationError,
} from "../models/errors";

/* eslint no-var: 0 */
const _sb_registry = new TypeRegistry(_sb);
export var EchoBetaServiceException$: StaticErrorSchema = [-3, _sb, "EchoBetaServiceException", 0, [], []];
_sb_registry.registerError(EchoBetaServiceException$, EchoBetaServiceException);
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
export var EmptyPattern$: StaticErrorSchema = [-3, n1, _EP,
  { [_e]: _cl, [_hE]: 422 },
  [_c, _m, _si],
  [0, 0, 1], 3
];
n1_registry.registerError(EmptyPattern$, EmptyPattern);
export var ResultTooLarge$: StaticErrorSchema = [-3, n1, _RTL,
  { [_e]: _cl, [_hE]: 422 },
  [_c, _m, _si, _mc],
  [0, 0, 1, 1], 4
];
n1_registry.registerError(ResultTooLarge$, ResultTooLarge);
export var TooManySteps$: StaticErrorSchema = [-3, n1, _TMS,
  { [_e]: _cl, [_hE]: 400 },
  [_c, _m, _ma],
  [0, 0, 1], 3
];
n1_registry.registerError(TooManySteps$, TooManySteps);
/**
 * TypeRegistry instances containing modeled errors.
 * @internal
 *
 */
export const errorTypeRegistries = [
  _sb_registry,
  n0_registry,
  n1_registry,
]
export var AppliedStep$: StaticStructureSchema = [3, n1, _AS,
  0,
  [_si, _k, _st, _o],
  [1, 0, () => TransformUnion$, 0], 4
];
export var Case$: StaticStructureSchema = [3, n1, _C,
  0,
  [_sty],
  [0], 1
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
export var Replace$: StaticStructureSchema = [3, n1, _R,
  0,
  [_fr, _t],
  [0, 0], 2
];
export var ReverseInput$: StaticStructureSchema = [3, n1, _RI,
  0,
  [_te, _ta, _u],
  [0, 64 | 0, 2], 2
];
export var ReverseOutput$: StaticStructureSchema = [3, n1, _RO,
  0,
  [_re, _ta, _cc, _sb_, _i],
  [0, 64 | 0, 1, 0, 0], 5
];
export var ReverseStruct$: StaticStructureSchema = [3, n1, _RS,
  0,
  [],
  []
];
export var TransformInput$: StaticStructureSchema = [3, n1, _TI,
  0,
  [_te, _ste],
  [0, () => TransformInputStepsList], 2
];
export var TransformOutput$: StaticStructureSchema = [3, n1, _TO,
  0,
  [_res, _a, _sta, _sb_, _i],
  [0, () => TransformOutputAppliedList, 128 | 1, 0, 0], 5
];
export var Truncate$: StaticStructureSchema = [3, n1, _T,
  0,
  [_mc],
  [1], 1
];
var ReverseInputTagsList = 64 | 0;
var ReverseOutputTagsList = 64 | 0;
var TransformInputStepsList: StaticListSchema = [1, n1, _TISL,
  0, () => TransformUnion$
];
var TransformOutputAppliedList: StaticListSchema = [1, n1, _TOAL,
  0, () => AppliedStep$
];
var TransformOutputStatsMap = 128 | 1;
export var TransformUnion$: StaticUnionSchema = [4, n1, _TU,
  0,
  [_rev, _ca, _rep, _tr],
  [() => ReverseStruct$, () => Case$, () => Replace$, () => Truncate$]
];
export var Info$: StaticOperationSchema = [9, n1, _I,
  { [_h]: ["GET", "/echo-beta/info", 200] }, () => InfoInput$, () => InfoOutput$
];
export var Reverse$: StaticOperationSchema = [9, n1, _Re,
  { [_h]: ["POST", "/echo-beta/reverse", 200] }, () => ReverseInput$, () => ReverseOutput$
];
export var Transform$: StaticOperationSchema = [9, n1, _Tr,
  { [_h]: ["POST", "/echo-beta/transform", 200] }, () => TransformInput$, () => TransformOutput$
];
