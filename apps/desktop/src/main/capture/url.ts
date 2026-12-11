/** Turns what someone typed into an http(s) address, or explains why it cannot be opened. */
export function normalizeStartUrl(input: string): { url: string } | { error: string } {
  const text = input.trim();
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`;
  try {
    const u = new URL(withScheme);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') {
      return { error: 'Only http and https addresses can be recorded.' };
    }
    return { url: u.toString() };
  } catch {
    return {
      error: 'That does not look like a web address. Try something like app.example.com/login.',
    };
  }
}
