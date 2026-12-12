const MEGABYTE = 1024 * 1024;

/** Larger files are refused before reading: parsing them would stall the app. */
export const MAX_HAR_CHARACTERS = 100 * MEGABYTE;
export const MAX_HAR_MEGABYTES = MAX_HAR_CHARACTERS / MEGABYTE;

/** More requests than this are refused. A long sign-in session has a few thousand. */
export const MAX_HAR_ENTRIES = 20_000;
