import { AI_MODEL_IDS, type AiModelId, type AiModelOption } from '../../shared/ipc';

export const DEFAULT_MODEL: AiModelId = AI_MODEL_IDS[0];

export const MODEL_OPTIONS: AiModelOption[] = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5', note: 'Best answers. The default.' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', note: 'Faster and cheaper.' },
];

/** Models Claude may hand a declined question to. Shown so the person knows who answered. */
const FALLBACK_LABELS: Record<string, string> = {
  'claude-opus-5': 'Claude Opus 5',
  'claude-opus-4-8': 'Claude Opus 4.8',
  'claude-sonnet-5': 'Claude Sonnet 5',
};

const MAX_MODEL_NAME = 60;

/** A readable name for the model that wrote an answer. */
export function modelLabel(id: string): string {
  const known = MODEL_OPTIONS.find((m) => m.id === id)?.label ?? FALLBACK_LABELS[id];
  return known ?? `Claude (${id.slice(0, MAX_MODEL_NAME)})`;
}
