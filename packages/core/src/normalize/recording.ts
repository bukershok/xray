import type { Download, RawCapture, Recording, RecordingMode } from '../model';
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
}

export function buildRecording(capture: RawCapture, meta: RecordingMeta): Recording {
  return {
    format: 'xray.recording',
    version: 1,
    ...meta,
    masked: false,
    exchanges: buildExchanges(capture.events),
    storage: buildStorage(capture.events),
    downloads: meta.downloads ?? [],
    certificates: buildCertificates(capture.events),
  };
}
