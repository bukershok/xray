import { readFile, writeFile } from 'node:fs/promises';
import { z } from 'zod';
import { aiModelInput, type AiModelId } from '../../shared/ipc';
import { DEFAULT_MODEL } from './models';

/** Remembers which Claude model the person chose. Not a secret. */
export interface ModelStore {
  get(): Promise<AiModelId>;
  set(model: AiModelId): Promise<void>;
}

const settingsFile = z.object({ model: aiModelInput });

/** Reads the choice from a small JSON file. A missing or unknown value means the default. */
export function fileModelStore(file: string): ModelStore {
  return {
    async get() {
      try {
        const parsed = settingsFile.safeParse(JSON.parse(await readFile(file, 'utf8')));
        return parsed.success ? parsed.data.model : DEFAULT_MODEL;
      } catch (e) {
        // No file yet, or a damaged one: the default model is a safe answer either way.
        const missing = (e as NodeJS.ErrnoException).code === 'ENOENT';
        if (missing || e instanceof SyntaxError) return DEFAULT_MODEL;
        throw e;
      }
    },
    async set(model) {
      await writeFile(file, JSON.stringify({ model }), 'utf8');
    },
  };
}

/** For automated tests only. */
export function memoryModelStore(): ModelStore {
  let model: AiModelId = DEFAULT_MODEL;
  return {
    get: () => Promise.resolve(model),
    set: (value) => {
      model = value;
      return Promise.resolve();
    },
  };
}
