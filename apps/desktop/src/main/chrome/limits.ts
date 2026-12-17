/** How long Chrome may take to answer one protocol command. */
export const COMMAND_TIMEOUT_MS = 15_000;
/** Largest single protocol message Xray accepts from Chrome. A bigger one ends the connection. */
export const MAX_MESSAGE_CHARS = 64 * 1024 * 1024;
/** Most events kept for one recording. Same limit as the built-in browser. */
export const MAX_EVENTS = 200_000;
/** Largest request body kept, as in the built-in browser. */
export const MAX_POST_DATA_BYTES = 65_536;
/** How long Chrome may take to close before Xray stops it. */
export const CLOSE_TIMEOUT_MS = 5_000;
/** Chrome's own settings files are read to list extensions. A larger file is not read. */
export const MAX_SETTINGS_FILE_BYTES = 32 * 1024 * 1024;
/** How long to wait for the window of a clean session to appear. */
export const WINDOW_TIMEOUT_MS = 10_000;
