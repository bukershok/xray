/** One event exactly as the Chrome DevTools Protocol delivered it. */
export interface RawEvent {
  /** Wall-clock time the event arrived, in milliseconds. */
  t: number;
  method: string;
  params: Record<string, unknown>;
}

/** Everything a capture source hands to the engine when a recording stops. */
export interface RawCapture {
  events: RawEvent[];
}
