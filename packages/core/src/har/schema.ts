import { z } from 'zod';

// Only the parts of HAR 1.2 that Xray reads. Exporters differ (Chrome, Firefox, Burp, proxies),
// so optional fields accept null too. Fields that start with "_" are Chrome's own additions.

const nameValueSchema = z.object({ name: z.string(), value: z.string() });

export const harCookieSchema = z.object({
  name: z.string(),
  value: z.string(),
  path: z.string().nullish(),
  domain: z.string().nullish(),
  expires: z.string().nullish(),
  httpOnly: z.boolean().nullish(),
  secure: z.boolean().nullish(),
  sameSite: z.string().nullish(),
});

const postDataSchema = z.object({
  text: z.string().nullish(),
  params: z.array(z.object({ name: z.string(), value: z.string().nullish() })).nullish(),
});

const requestSchema = z.object({
  method: z.string(),
  url: z.string(),
  headers: z.array(nameValueSchema),
  cookies: z.array(harCookieSchema).nullish(),
  postData: postDataSchema.nullish(),
});

const responseSchema = z.object({
  status: z.number().int(),
  statusText: z.string().nullish(),
  httpVersion: z.string().nullish(),
  headers: z.array(nameValueSchema),
  cookies: z.array(harCookieSchema).nullish(),
  content: z.object({ mimeType: z.string().nullish() }).nullish(),
  redirectURL: z.string().nullish(),
  _error: z.string().nullish(),
});

export const harEntrySchema = z.object({
  startedDateTime: z.string().refine((s) => !Number.isNaN(Date.parse(s)), 'not a date'),
  time: z.number().nullish(),
  request: requestSchema,
  response: responseSchema,
  serverIPAddress: z.string().nullish(),
  connection: z.string().nullish(),
  _resourceType: z.string().nullish(),
  _initiator: z.object({ type: z.string().nullish(), url: z.string().nullish() }).nullish(),
  _error: z.string().nullish(),
});

const toolSchema = z.object({ name: z.string(), version: z.string().nullish() });

/** The outer shape. Entries are checked one by one later, so one odd entry does not sink the file. */
export const harLogSchema = z.object({
  log: z.object({
    creator: toolSchema.nullish(),
    browser: toolSchema.nullish(),
    entries: z.array(z.unknown()),
  }),
});

export type HarCookie = z.infer<typeof harCookieSchema>;
export type HarEntry = z.infer<typeof harEntrySchema>;
export type HarNameValue = z.infer<typeof nameValueSchema>;
export type HarTool = z.infer<typeof toolSchema>;
