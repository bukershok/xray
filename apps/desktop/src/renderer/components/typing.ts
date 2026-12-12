/** Places where keys type text, so single-key shortcuts must leave them alone. */
const TYPING = 'input, textarea, select, [contenteditable="true"]';

export function isTyping(target: EventTarget | null): boolean {
  return target instanceof Element && !!target.closest(TYPING);
}
