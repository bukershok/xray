// The only messages that cross between the app window and the main process.
// Every request from the window is validated against these schemas in the main process.
import { z } from 'zod';
import {
  API_KEY_SHAPE,
  MAX_API_KEY_LENGTH,
  MAX_QUESTION_LENGTH,
  MAX_VIDEO_BYTES,
} from './channels';

export { MAX_VIDEO_BYTES };
import type {
  Analysis,
  BrowserKind,
  Comparison,
  DecodedItem,
  Insights,
  MaskSummary,
  Recording,
  SessionKind,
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

/** Every WebM file starts with these 4 bytes (its EBML header), so this channel saves only videos. */
const WEBM_HEADER = [0x1a, 0x45, 0xdf, 0xa3];
export const saveVideoInput = z.object({
  suggestedName: z.string().min(1).max(200),
  data: z
    .instanceof(Uint8Array)
    .refine((d) => d.byteLength > 0 && d.byteLength <= MAX_VIDEO_BYTES, 'Video too large or empty.')
    .refine((d) => WEBM_HEADER.every((byte, i) => d[i] === byte), 'Not a WebM video.'),
});

/** Claude models the person can choose. The first one is the default. */
export const AI_MODEL_IDS = ['claude-opus-5-5', 'claude-sonnet-5-5'] as const;
export const aiModelInput = z.enum(AI_MODEL_IDS);
export const aiSettingsInput = z.object({
  /** Never logged and never sent back to the window. */
  key: z.string().trim().min(1).max(MAX_API_KEY_LENGTH).regex(API_KEY_SHAPE).optional(),
  model: aiModelInput.optional(),
});
export const askInput = z.object({
  recordingId: z.string().min(1).max(100),
  question: z.string().trim().min(1).max(MAX_QUESTION_LENGTH),
});
export const recordingIdInput = z.object({ recordingId: z.string().min(1).max(100) });

/** A tab of the Xray browser, by the id Chrome gave it. Main accepts only ids from its own list. */
export const recordTabInput = z.object({
  tabId: z.string().regex(/^[0-9A-Fa-f]{8,64}$/),
  /** Load the page again at the start, so the recording begins with the page itself. */
  reload: z.boolean(),
  name: z.string().max(200).optional(),
});
export const recordUrlInput = z.object({
  url: z.string().min(1).max(4096),
  name: z.string().max(200).optional(),
});
export const hideAutomationInput = z.object({ on: z.boolean() });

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
  'video:save': saveVideoInput,
  'ai:settings-get': null,
  'ai:settings-set': aiSettingsInput,
  'ai:remove-key': null,
  'ai:ask': askInput,
  'ai:cancel': null,
  'ai:context-preview': recordingIdInput,
  'chrome:status': null,
  'chrome:open': null,
  'chrome:extensions': null,
  'chrome:hide-automation': hideAutomationInput,
  'chrome:record-tab': recordTabInput,
  'chrome:record-clean': recordUrlInput,
  'chrome:pick-extension': null,
  'chrome:record-extension': recordUrlInput,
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
  /**
   * True when one run has problems and the other does not: a is then the failing run. Otherwise
   * a is the earlier run.
   */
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
  /** Where the recording runs. The Xray browser has its own window, so the app shows no page. */
  browserKind: BrowserKind;
  sessionKind?: SessionKind;
  /** True when the recorded tab, or the browser, was closed. The recording can still be saved. */
  ended?: boolean;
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
export type SaveVideoResult = { saved: false } | { saved: true; path: string };

export type AiModelId = z.infer<typeof aiModelInput>;
export interface AiModelOption {
  id: AiModelId;
  label: string;
  note: string;
}
/** What the window may know about the Claude settings. The key itself never reaches it. */
export interface AiSettings {
  hasKey: boolean;
  model: AiModelId;
  models: AiModelOption[];
}
/** The exact masked text Xray sends to Claude for one recording. */
export interface AiContextPreview {
  text: string;
  sentRequests: number;
  totalRequests: number;
}
export type AskResult =
  | { ok: true; answer: string; answeredBy: string }
  | { ok: false; reason: 'refused' | 'stopped' | 'error'; message: string };
export interface AiDelta {
  recordingId: string;
  text: string;
}

export interface ChromeTab {
  id: string;
  title: string;
  url: string;
}
/** An extension folder chosen for a test. The window never learns where the folder is. */
export interface PickedExtension {
  name: string;
  version: string;
  permissions: string[];
  sites: string[];
}
export type PickExtensionResult =
  { picked: false; error?: string } | { picked: true; extension: PickedExtension };
/** One extension of the Xray browser. Read-only: it is managed in Chrome itself. */
export interface InstalledExtension {
  id: string;
  name: string;
  version: string;
  description: string;
  permissions: string[];
  sites: string[];
  incognito: boolean;
  byPolicy: boolean;
  enabled: boolean;
}
/** What the window may know about the Xray browser. */
export interface ChromeStatus {
  /** False when Google Chrome is not installed on this computer. */
  installed: boolean;
  /** True when an organization manages Chrome here. Null when Xray cannot tell. */
  managed: boolean | null;
  running: boolean;
  /** Open tabs that can be recorded. Empty while the browser is closed. */
  tabs: ChromeTab[];
  /** The setting "For sites that block automated browsers". Used at the next start. */
  hideAutomation: boolean;
  picked: PickedExtension | null;
}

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
  saveVideo(input: z.infer<typeof saveVideoInput>): Promise<SaveVideoResult>;
  onCapture(listener: (state: LiveState) => void): () => void;
  onMenu(listener: (command: MenuCommand) => void): () => void;
  getAiSettings(): Promise<AiSettings>;
  saveAiSettings(input: z.infer<typeof aiSettingsInput>): Promise<AiSettings>;
  removeAiKey(): Promise<AiSettings>;
  ask(input: z.infer<typeof askInput>): Promise<AskResult>;
  cancelAsk(): Promise<void>;
  aiContextPreview(recordingId: string): Promise<AiContextPreview>;
  onAiDelta(listener: (delta: AiDelta) => void): () => void;
  chromeStatus(): Promise<ChromeStatus>;
  openChrome(): Promise<ChromeStatus>;
  chromeExtensions(): Promise<InstalledExtension[]>;
  setHideAutomation(on: boolean): Promise<ChromeStatus>;
  recordTab(input: z.infer<typeof recordTabInput>): Promise<void>;
  recordClean(input: z.infer<typeof recordUrlInput>): Promise<void>;
  pickExtension(): Promise<PickExtensionResult>;
  recordExtension(input: z.infer<typeof recordUrlInput>): Promise<void>;
  onChrome(listener: (status: ChromeStatus) => void): () => void;
  platform: string;
}
