/** Events the main process sends to the window. Kept apart from the schemas so the preload stays small. */
export const EVENTS = { capture: 'event:capture', menu: 'event:menu' } as const;
