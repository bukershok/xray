import { z } from 'zod';
import { recordingSchema, type Recording } from '../model';
import { maskRecording, type MaskSummary } from '../masking';

const shareFileSchema = z.object({
  format: z.literal('xray.share'),
  version: z.literal(1),
  createdAt: z.number(),
  summary: z.object({
    cookies: z.number(),
    tokens: z.number(),
    passwords: z.number(),
    other: z.number(),
  }),
  recording: recordingSchema,
});

export type ShareFile = z.infer<typeof shareFileSchema>;

/** Builds the text of a shareable file. Always masked; there is no way to export raw values. */
export function toShareFile(
  recording: Recording,
  now = Date.now(),
): { text: string; summary: MaskSummary } {
  const { recording: masked, summary } = maskRecording(recording);
  const file: ShareFile = {
    format: 'xray.share',
    version: 1,
    createdAt: now,
    summary,
    recording: masked,
  };
  return { text: JSON.stringify(file), summary };
}

export class ShareFileError extends Error {}

/** Reads a shared file. Throws ShareFileError with a message people can act on. */
export function fromShareFile(text: string): ShareFile {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new ShareFileError('This file is not an Xray recording. It could not be read as JSON.');
  }
  const parsed = shareFileSchema.safeParse(json);
  if (!parsed.success) {
    throw new ShareFileError(
      'This file is not an Xray recording, or it was made by a newer version of Xray.',
    );
  }
  return { ...parsed.data, recording: { ...parsed.data.recording, masked: true } };
}
