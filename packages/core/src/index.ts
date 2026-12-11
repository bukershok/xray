// Public API of the Xray engine. Apps import only from here.
export * from './model';
export { buildRecording, buildExchanges, buildStorage, type RecordingMeta } from './normalize';
export {
  buildStory,
  buildLanes,
  type FlowLanes,
  type Lane,
  type Hop,
  type Story,
  type Step,
  type StepKind,
  type StepNote,
  type Loop,
  type SiteRole,
  type Tone,
} from './story';
export {
  analyze,
  runRules,
  RULES,
  type Analysis,
  type Finding,
  type Rule,
  type Severity,
} from './findings';
export {
  compareRecordings,
  type Comparison,
  type Difference,
  type DiffKind,
  type AlignedRow,
  type HostPair,
} from './compare';
export { maskRecording, displayPath, type MaskSummary } from './masking';
export { toShareFile, fromShareFile, ShareFileError, type ShareFile } from './share';
export {
  decodeJwt,
  decodeSamlResponse,
  decodeSamlRequest,
  parseFormBody,
  looksLikeJwt,
  decodeExchange,
  type DecodedItem,
} from './decode';
export { hostOf, siteOf, originOf, pathOf } from './sites';
export { insightsOf, type Insights } from './insights';
export type { ApiAuth, ApiEndpoint, ApiHost, ApiKind, ApiReport } from './apis';
export type {
  CookieRecord,
  HostConnection,
  SecurityReport,
  StoredItem,
  TokenPlace,
  TokenRecord,
} from './security';
export type { SignInFlow, SignInProtocol, SignInReport, SignInStage } from './signin';
export type { TechCategory, TechHit, TechReport } from './tech';
