// Every number and fixed name used to ask Claude, in one place.

/** Answers are short explanations; this leaves room for thinking as well. */
export const MAX_ANSWER_TOKENS = 16000;
/** The model's own default, set explicitly so a change of default does not change cost. */
export const ANSWER_EFFORT = 'medium';
/** Retries a declined question on the model Anthropic recommends for that kind of decline. */
export const FALLBACK_BETA = 'server-side-fallback-2026-07-01';
/** Set explicitly so an environment variable cannot send the key somewhere else. */
export const API_BASE_URL = 'https://api.anthropic.com';

/** Requests listed in the request table sent to Claude. Longer recordings are shortened. */
export const MAX_CONTEXT_REQUESTS = 400;
/** Longest address or name in one table cell. */
export const MAX_CELL_LENGTH = 300;
/** Header names listed per request and direction. */
export const MAX_HEADER_NAMES = 40;
/** Longest answer the window accepts. Far above what MAX_ANSWER_TOKENS can produce. */
export const MAX_ANSWER_CHARS = 200_000;

/** Files in the app data folder. The key file is encrypted by the system keychain. */
export const KEY_FILE = 'claude-key.bin';
export const SETTINGS_FILE = 'claude-settings.json';
