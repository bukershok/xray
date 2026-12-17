import type {
  BrowserKind,
  Download,
  RawCapture,
  RecordedExtension,
  Recording,
  RecordingMode,
  SessionKind,
} from '../model';
import { buildCertificates } from './certificates';
import { buildExchanges } from './exchanges';
import { buildStorage } from './storage';

export interface RecordingMeta {
  id: string;
  name: string;
  startUrl: string;
  mode: RecordingMode;
  startedAt: number;
  endedAt: number;
  browser: string;
  downloads?: Download[];
  browserKind?: BrowserKind;
  sessionKind?: SessionKind;
  extensions?: RecordedExtension[];
}

export function buildRecording(capture: RawCapture, meta: RecordingMeta): Recording {
  const all = buildExchanges(capture.events, capture.sessions);
  const byExtension = all.filter((ex) => ex.extension?.certain);
  return {
    format: 'xray.recording',
    version: 1,
    ...meta,
    masked: false,
    exchanges: all.filter((ex) => !ex.extension?.certain),
    // Left out when empty, so a recording without extensions looks as it always did.
    ...(byExtension.length ? { extensionExchanges: byExtension } : {}),
    storage: buildStorage(capture.events),
    downloads: meta.downloads ?? [],
    certificates: buildCertificates(capture.events),
  };
}
