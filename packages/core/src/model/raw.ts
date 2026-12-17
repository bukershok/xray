/** One event exactly as the Chrome DevTools Protocol delivered it. */
export interface RawEvent {
  /** Wall-clock time the event arrived, in milliseconds. */
  t: number;
  method: string;
  params: Record<string, unknown>;
  /** The protocol session the event came from. A capture of one view has none. */
  session?: string;
}

/** What is known about one protocol session of a capture. */
export interface RawSession {
  /** Set when the session belongs to an extension: its background worker or one of its pages. */
  extensionId?: string;
  /**
   * True when the recorder asked Chrome for whole call stacks on this session. Without it Chrome
   * gives only the last line, and a request cannot be pinned on an extension for certain.
   */
  fullStacks?: boolean;
}

/** Everything a capture source hands to the engine when a recording stops. */
export interface RawCapture {
  events: RawEvent[];
  /** Sessions by id, for captures that join several tabs or an extension. */
  sessions?: Record<string, RawSession>;
}
