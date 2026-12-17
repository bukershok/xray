import type { Recording } from '@xray/core';
import type { LiveState } from '../../shared/ipc';

/** A recording that is running, in the built-in browser or in the Xray browser. */
export interface ActiveCapture {
  live(): LiveState;
  /** Ends the recording and returns it. */
  stop(): Promise<Recording>;
  /** Ends the recording and throws it away. */
  close(): Promise<void>;
}

/** The one place that holds the running recording. There is never more than one. */
export interface CaptureSlot {
  current: ActiveCapture | undefined;
}
