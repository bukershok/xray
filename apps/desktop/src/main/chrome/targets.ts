import { z } from 'zod';

/** What Chrome tells about one thing it can be attached to: a tab, a frame, a worker. */
export const targetInfoSchema = z.object({
  targetId: z.string(),
  type: z.string(),
  title: z.string().default(''),
  url: z.string().default(''),
  openerId: z.string().optional(),
  browserContextId: z.string().optional(),
});
export type TargetInfo = z.infer<typeof targetInfoSchema>;

export const attachedSchema = z.object({
  sessionId: z.string(),
  targetInfo: targetInfoSchema,
  waitingForDebugger: z.boolean().default(false),
});
export const targetEventSchema = z.object({ targetInfo: targetInfoSchema });
export const targetGoneSchema = z.object({ targetId: z.string() });
export const detachedSchema = z.object({ sessionId: z.string() });

const EXTENSION_URL = /^chrome-extension:\/\/([a-p]{32})\//;

/** The id of the extension a target belongs to: its background worker or one of its pages. */
export function extensionIdOf(url: string): string | undefined {
  return EXTENSION_URL.exec(url)?.[1];
}

export function isWebPage(info: TargetInfo): boolean {
  return info.type === 'page' && /^https?:\/\//.test(info.url);
}
