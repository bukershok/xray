import type { Exchange } from '@xray/core';

/** The mark on a request that an extension made, or likely made. */
export function ExtensionMark({ e, name }: { e: Exchange; name: string | undefined }) {
  if (!e.extension) return null;
  const who = name ?? 'an extension';
  const where = e.extension.via === 'background' ? 'from its own background' : 'from the page';
  const title = e.extension.certain
    ? `Made by ${who}, ${where}.`
    : `Likely made by ${who}. Xray saw only the last line of the call stack, so the page may have made it through a function that the extension changed.`;
  return (
    <span className="chip chip-accent req-ext" title={title}>
      {e.extension.certain ? 'Extension' : 'Extension?'}
    </span>
  );
}
