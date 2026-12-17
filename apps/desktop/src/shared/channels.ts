/** Events the main process sends to the window. Kept apart from the schemas so the preload stays small. */
export const EVENTS = {
  capture: 'event:capture',
  menu: 'event:menu',
  chrome: 'event:chrome',
} as const;
/** Parts of a Claude answer, sent while it is written. */
export const AI_EVENTS = { delta: 'event:ai-delta' } as const;
/** Longest question the window may send to Claude. */
export const MAX_QUESTION_LENGTH = 2000;
/** Largest flow map video the window may save. Kept well under Chromium's limit for one message. */
export const MAX_VIDEO_BYTES = 200 * 1024 * 1024;
/** An API key is one word of printable characters, and short. Checked in the window and again in main. */
export const API_KEY_SHAPE = /^[\x21-\x7e]+$/;
export const MAX_API_KEY_LENGTH = 512;
