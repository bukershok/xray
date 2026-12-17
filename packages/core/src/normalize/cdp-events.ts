import { z } from 'zod';

// Schemas for the few CDP events the engine reads. Only the fields we use are listed;
// anything else in the event is ignored.

const headers = z.record(z.string(), z.union([z.string(), z.number()]).transform(String));

const securityDetails = z.object({
  protocol: z.string(),
  keyExchange: z.string().default(''),
  keyExchangeGroup: z.string().optional(),
  cipher: z.string(),
  mac: z.string().optional(),
  subjectName: z.string(),
  sanList: z.array(z.string()).default([]),
  issuer: z.string(),
  /** Seconds since 1970. */
  validFrom: z.number(),
  validTo: z.number(),
  signedCertificateTimestampList: z.array(z.unknown()).default([]),
  certificateTransparencyCompliance: z.string().optional(),
  serverSignatureAlgorithm: z.number().optional(),
  encryptedClientHello: z.boolean().optional(),
});

const response = z.object({
  url: z.string(),
  status: z.number(),
  statusText: z.string().default(''),
  headers,
  mimeType: z.string().optional(),
  connectionReused: z.boolean().optional(),
  connectionId: z.number().optional(),
  remoteIPAddress: z.string().optional(),
  remotePort: z.number().optional(),
  protocol: z.string().optional(),
  timing: z.object({ sslStart: z.number(), sslEnd: z.number() }).partial().optional(),
  securityDetails: securityDetails.optional(),
});

export type CdpResponse = z.infer<typeof response>;

const callFrames = z.array(z.object({ url: z.string() })).default([]);
/** The script call stack that started a request, and the stack that scheduled that script. */
const initiatorStack = z.object({
  callFrames,
  parent: z.object({ callFrames }).optional(),
});

export const requestWillBeSent = z.object({
  requestId: z.string(),
  wallTime: z.number(),
  type: z.string().default('Other'),
  initiator: z
    .object({ type: z.string(), url: z.string().optional(), stack: initiatorStack.optional() })
    .default({ type: 'other' }),
  request: z.object({
    url: z.string(),
    method: z.string(),
    headers,
    postData: z.string().optional(),
  }),
  redirectResponse: response.optional(),
});

const cookie = z.object({
  name: z.string(),
  value: z.string(),
  domain: z.string(),
  path: z.string(),
  sameSite: z.string().optional(),
  httpOnly: z.boolean(),
  secure: z.boolean(),
});

export const requestExtraInfo = z.object({
  requestId: z.string(),
  associatedCookies: z
    .array(z.object({ cookie, blockedReasons: z.array(z.string()).default([]) }))
    .default([]),
  headers: headers.default({}),
});

export const responseExtraInfo = z.object({
  requestId: z.string(),
  statusCode: z.number(),
  headers: headers.default({}),
  blockedCookies: z
    .array(z.object({ cookieLine: z.string(), blockedReasons: z.array(z.string()).default([]) }))
    .default([]),
});

export const responseReceived = z.object({
  requestId: z.string(),
  type: z.string().optional(),
  response,
});

export const loadingFailed = z.object({
  requestId: z.string(),
  errorText: z.string(),
  canceled: z.boolean().default(false),
  blockedReason: z.string().optional(),
  corsErrorStatus: z.object({ corsError: z.string() }).optional(),
});

export const domStorageItem = z.object({
  storageId: z.object({ securityOrigin: z.string().optional(), isLocalStorage: z.boolean() }),
  key: z.string(),
  newValue: z.string(),
});

export const domStorageRemoved = z.object({
  storageId: z.object({ securityOrigin: z.string().optional(), isLocalStorage: z.boolean() }),
  key: z.string(),
});

export type RequestWillBeSent = z.infer<typeof requestWillBeSent>;
export type RequestExtraInfo = z.infer<typeof requestExtraInfo>;
export type ResponseExtraInfo = z.infer<typeof responseExtraInfo>;

/** Xray's own event: the certificate chain of one origin, base64 DER, the server's own first. */
export const certificateChainEvent = z.object({
  origin: z.string(),
  chain: z.array(z.string()),
});
