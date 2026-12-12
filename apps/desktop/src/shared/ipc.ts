// The only messages that cross between the app window and the main process.
// Every request from the window is validated against these schemas in the main process.
import { z } from 'zod';
import type {
  Analysis,
  Comparison,
  DecodedItem,
  Insights,
  MaskSummary,
  Recording,
  Step,
  Story,
} from '@xray/core';

export const startCaptureInput = z.object({
  url: z.string().min(1).max(4096),
  mode: z.enum(['normal', 'restricted']),
  name: z.string().max(200).optional(),
});

export const idInput = z.object({ id: z.string().min(1).max(100) });
export const renameInput = z.object({
  id: z.string().min(1).max(100),
  name: z.string().min(1).max(200),
});
export const compareInput = z.object({
  a: z.string().min(1).max(100),
  b: z.string().min(1).max(100),
});
export const navigateInput = z.object({ url: z.string().min(1).max(4096) });
export const boundsInput = z
  .object({
    x: z.number().finite().min(0),
    y: z.number().finite().min(0),
    width: z.number().finite().min(0),
    height: z.number().finite().min(0),
  })
  .nullable();
export const importPathInput = z.object({ path: z.string().min(1).max(4096) });
export const copyRequestInput = z.object({
  id: z.string().min(1).max(100),
  exchangeId: z.string().min(1).max(200),
  format: z.enum(['curl', 'raw']),
  /** Real values: a local clipboard copy the person confirmed. Never logged, never saved. */
  real: z.boolean(),
});

/** Invoke channels: name → [input schema or null]. */
export const CHANNELS = {
  'recordings:list': null,
  'recordings:open': idInput,
  'recordings:rename': renameInput,
  'recordings:delete': idInput,
  'recordings:export': idInput,
  'recordings:import': null,
  'recordings:import-path': importPathInput,
  'recordings:report': idInput,
  'request:copy': copyRequestInput,
  'compare:run': compareInput,
  'capture:start': startCaptureInput,
  'capture:stop': null,
  'capture:cancel': null,
  'capture:navigate': navigateInput,
  'capture:back': null,
  'capture:forward': null,
  'capture:reload': null,
  'capture:bounds': boundsInput,
} as const;

export type Channel = keyof typeof CHANNELS;

export type MenuCommand = 'new' | 'import' | 'export' | 'compare' | 'stop';

export type RecordingStatus = 'problem' | 'warning' | 'ok';

export interface RecordingSummary {
  id: string;
  name: string;
  startUrl: string;
  host: string;
  mode: Recording['mode'];
  startedAt: number;
  durationMs: number;
  stepCount: number;
  requestCount: number;
  status: RecordingStatus;
  headline: string;
  imported: boolean;
}

export interface ReviewModel {
  summary: RecordingSummary;
  recording: Recording;
  analysis: Analysis;
  decoded: Record<string, DecodedItem[]>;
  insights: Insights;
}

export interface CompareModel {
  /** True when one run has problems and the other does not: a is then the failing run. */
  failingFirst: boolean;
  a: RecordingSummary;
  b: RecordingSummary;
  aStory: Story;
  bStory: Story;
  comparison: Comparison;
}

export interface LiveState {
  active: boolean;
  mode: Recording['mode'];
  url: string;
  title: string;
  loading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  requestCount: number;
  startedAt: number;
  steps: Step[];
  blocked: string[];
}

export type ExportResult = { saved: false } | { saved: true; path: string; summary: MaskSummary };
export type ImportResult =
  | { imported: false; error?: string }
  | { imported: true; id: string; source: 'share' | 'har'; skipped?: number };
export type ReportResult = { saved: false } | { saved: true; path: string };

/** What the window can call. Implemented by the preload script. */
export interface XrayApi {
  listRecordings(): Promise<RecordingSummary[]>;
  openRecording(id: string): Promise<ReviewModel>;
  renameRecording(id: string, name: string): Promise<RecordingSummary>;
  deleteRecording(id: string): Promise<void>;
  exportRecording(id: string): Promise<ExportResult>;
  importRecording(): Promise<ImportResult>;
  importDroppedFile(file: File): Promise<ImportResult>;
  saveReport(id: string): Promise<ReportResult>;
  copyRequest(input: z.infer<typeof copyRequestInput>): Promise<void>;
  compare(a: string, b: string): Promise<CompareModel>;
  startCapture(input: z.infer<typeof startCaptureInput>): Promise<void>;
  stopCapture(): Promise<RecordingSummary>;
  cancelCapture(): Promise<void>;
  navigate(url: string): Promise<void>;
  back(): Promise<void>;
  forward(): Promise<void>;
  reload(): Promise<void>;
  setBrowserBounds(bounds: z.infer<typeof boundsInput>): Promise<void>;
  onCapture(listener: (state: LiveState) => void): () => void;
  onMenu(listener: (command: MenuCommand) => void): () => void;
  platform: string;
}
