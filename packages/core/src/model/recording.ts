import { z } from 'zod';

const headers = z.record(z.string(), z.string());

export const sentCookieSchema = z.object({
  name: z.string(),
  value: z.string(),
  domain: z.string(),
  path: z.string(),
  sameSite: z.string().optional(),
  httpOnly: z.boolean(),
  secure: z.boolean(),
  /** Why the browser kept the cookie back. Empty when it was sent. */
  blockedReasons: z.array(z.string()),
});

export const setCookieSchema = z.object({
  name: z.string(),
  value: z.string(),
  /** Attributes from the Set-Cookie line, keys lower case, e.g. samesite, max-age. */
  attributes: z.record(z.string(), z.string()),
  /** Why the browser refused to store it. Empty when it was stored. */
  blockedReasons: z.array(z.string()),
});

/** The certificate the server showed. Public data: anyone who connects sees the same. */
export const certificateSchema = z.object({
  subject: z.string(),
  issuer: z.string(),
  /** Milliseconds since 1970. */
  validFrom: z.number(),
  validTo: z.number(),
  /** Host names the certificate covers. */
  sanList: z.array(z.string()),
  /** Certificate Transparency: whether it was publicly logged, as the browser judged it. */
  transparency: z.string().optional(),
  signedTimestamps: z.number().int(),
});

/** How the browser and server agreed to encrypt this connection (the TLS handshake). */
export const tlsSchema = z.object({
  /** e.g. TLS 1.3 */
  protocol: z.string(),
  /** Key agreement. Empty for TLS 1.3, where the group below says it all. */
  keyExchange: z.string(),
  /** The Diffie-Hellman group, e.g. X25519 or X25519MLKEM768. */
  keyExchangeGroup: z.string().optional(),
  /** e.g. AES_128_GCM */
  cipher: z.string(),
  mac: z.string().optional(),
  /** TLS signature scheme number the server signed the handshake with. */
  serverSignatureAlgorithm: z.number().int().optional(),
  encryptedClientHello: z.boolean().optional(),
  certificate: certificateSchema,
});

/**
 * One certificate of the chain the server sent, as a short summary. The certificate itself is not
 * kept. Public data: anyone who connects gets the same chain.
 */
export const chainCertificateSchema = z.object({
  /** Common name (CN) and organization (O) of who it was issued to. */
  subjectName: z.string().optional(),
  subjectOrg: z.string().optional(),
  /** Common name and organization of who signed it. */
  issuerName: z.string().optional(),
  issuerOrg: z.string().optional(),
  /** Milliseconds since 1970. */
  validFrom: z.number(),
  validTo: z.number(),
  /** True for an authority: it may sign other certificates. */
  isCA: z.boolean(),
  /** e.g. rsa, ec, ed25519 */
  keyType: z.string(),
  /** Key length, for RSA. */
  keyBits: z.number().int().optional(),
  /** Named curve, for EC, e.g. prime256v1. */
  keyCurve: z.string().optional(),
  /** e.g. sha256WithRSAEncryption */
  signatureAlgorithm: z.string().optional(),
  /** SHA-256 fingerprint, hex pairs joined by colons. */
  sha256: z.string(),
  /** Issued by itself and signed with its own key. */
  selfSigned: z.boolean(),
});

/** The chain one origin's server sent: its own certificate first, then the ones that signed it. */
export const certificateChainSchema = z.object({
  origin: z.string(),
  chain: z.array(chainCertificateSchema),
});

export const connectionSchema = z.object({
  /** The browser's id for the network connection. Requests with the same id share it. */
  id: z.string().optional(),
  /** True when the request used a connection opened earlier: no new handshake. */
  reused: z.boolean().optional(),
  remoteIp: z.string().optional(),
  remotePort: z.number().int().optional(),
  /** e.g. h2, h3, http/1.1 */
  httpVersion: z.string().optional(),
  /** How long the TLS handshake took, when this request made one. */
  tlsMs: z.number().optional(),
  tls: tlsSchema.optional(),
});

/** Which extension made a request, and from where. */
export const exchangeExtensionSchema = z.object({
  id: z.string(),
  via: z.enum(['page', 'background']),
  /**
   * True when it is sure the extension made the request: it came from the extension's own
   * background, or the whole call stack was the extension's. False when only the last line of
   * the stack was known: the page may have called a function that the extension wrapped.
   */
  certain: z.boolean(),
});

export const exchangeSchema = z.object({
  /** Unique within the recording: request id plus redirect hop. */
  id: z.string(),
  requestId: z.string(),
  hop: z.number().int(),
  url: z.string(),
  method: z.string(),
  resourceType: z.string(),
  initiatorType: z.string(),
  initiatorUrl: z.string().optional(),
  startedAt: z.number(),
  requestHeaders: headers,
  postData: z.string().optional(),
  cookiesSent: z.array(sentCookieSchema),
  response: z
    .object({
      status: z.number().int(),
      statusText: z.string(),
      headers,
      mimeType: z.string().optional(),
    })
    .optional(),
  cookiesSet: z.array(setCookieSchema),
  redirectTo: z.string().optional(),
  /**
   * Set when a browser extension made the request, or likely made it: from a script it put on
   * the page, or from its own background. Added in later versions: older recordings have none.
   */
  extension: exchangeExtensionSchema.optional(),
  /** Added in later versions: older recordings have none. */
  connection: connectionSchema.optional(),
  failure: z
    .object({
      errorText: z.string(),
      corsError: z.string().optional(),
      blockedReason: z.string().optional(),
      canceled: z.boolean(),
    })
    .optional(),
});

export const storageItemSchema = z.object({
  area: z.enum(['local', 'session']),
  origin: z.string(),
  key: z.string(),
  value: z.string(),
  /** Time the value was last written. */
  writtenAt: z.number(),
});

export const downloadSchema = z.object({
  url: z.string(),
  filename: z.string(),
  mimeType: z.string(),
  at: z.number(),
});

export const recordingModeSchema = z.enum(['normal', 'restricted']);

/** Which browser recorded: the one built into Xray, or the person's installed Chrome. */
export const browserKindSchema = z.enum(['built-in', 'chrome']);

/**
 * How the browser session started. `current`: a tab that was already open, with its cookies, so
 * the storage list is partial. `clean`: an empty Incognito window. `throwaway`: an empty profile
 * that holds only the extension under test.
 */
export const sessionKindSchema = z.enum(['current', 'clean', 'throwaway']);

/** An extension that was in the browser during the recording. Public facts from its manifest. */
export const recordedExtensionSchema = z.object({
  id: z.string(),
  name: z.string(),
  version: z.string(),
  /** True for the extension loaded from a folder, alone in a throwaway profile. */
  underTest: z.boolean().optional(),
});

export const recordingSchema = z.object({
  format: z.literal('xray.recording'),
  version: z.literal(1),
  id: z.string(),
  name: z.string(),
  startUrl: z.string(),
  mode: recordingModeSchema,
  startedAt: z.number(),
  endedAt: z.number(),
  browser: z.string(),
  /** True for a masked copy made for sharing. */
  masked: z.boolean(),
  /**
   * Where the data came from. A HAR file has no cookie block reasons, storage or TLS details, so
   * their absence means "not available", not "fine". Older recordings have none: from the browser.
   */
  source: z.enum(['browser', 'har']).optional(),
  exchanges: z.array(exchangeSchema),
  storage: z.array(storageItemSchema),
  downloads: z.array(downloadSchema),
  /** Certificate chains by origin. Added in later versions: older recordings have none. */
  certificates: z.array(certificateChainSchema).optional(),
  /** The next four were added with the Xray browser: older recordings have none. */
  browserKind: browserKindSchema.optional(),
  sessionKind: sessionKindSchema.optional(),
  extensions: z.array(recordedExtensionSchema).optional(),
  /**
   * Requests that a browser extension made for certain. Kept apart from `exchanges`, so the
   * checks of the site never read them as the site's traffic. A request that only likely came
   * from an extension stays in `exchanges`, with its mark.
   */
  extensionExchanges: z.array(exchangeSchema).optional(),
});

/** The site's requests and those that extensions made for certain, in time order. */
export function everyExchange(recording: Recording): Exchange[] {
  if (!recording.extensionExchanges?.length) return recording.exchanges;
  return [...recording.exchanges, ...recording.extensionExchanges].sort(
    (a, b) => a.startedAt - b.startedAt,
  );
}

export type SentCookie = z.infer<typeof sentCookieSchema>;
export type SetCookie = z.infer<typeof setCookieSchema>;
export type Exchange = z.infer<typeof exchangeSchema>;
export type StorageItem = z.infer<typeof storageItemSchema>;
export type Download = z.infer<typeof downloadSchema>;
export type RecordingMode = z.infer<typeof recordingModeSchema>;
export type BrowserKind = z.infer<typeof browserKindSchema>;
export type SessionKind = z.infer<typeof sessionKindSchema>;
export type RecordedExtension = z.infer<typeof recordedExtensionSchema>;
export type ExchangeExtension = z.infer<typeof exchangeExtensionSchema>;
export type Recording = z.infer<typeof recordingSchema>;
export type Connection = z.infer<typeof connectionSchema>;
export type TlsDetails = z.infer<typeof tlsSchema>;
export type Certificate = z.infer<typeof certificateSchema>;
export type ChainCertificate = z.infer<typeof chainCertificateSchema>;
export type CertificateChain = z.infer<typeof certificateChainSchema>;
