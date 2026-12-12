const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const two = (n: number) => String(n).padStart(2, '0');

/**
 * A moment as people read it, for example "Dec 12, 2026, 08:51:27 UTC". Built by hand, not with
 * Intl, so the text is the same on every computer, language and time zone.
 */
export function formatUtc(ms: number): string {
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return 'an unknown time';
  const date = `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
  const time = `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())}`;
  return `${date}, ${time} UTC`;
}

/** A time written in a message (ISO 8601) made readable; text that is not a time stays as it is. */
export function readableTime(text: string): string {
  const ms = Date.parse(text);
  return Number.isNaN(ms) ? text : formatUtc(ms);
}
