/** Reads a URL-encoded form body. Returns null for other body types. */
export function parseFormBody(body: string | undefined): URLSearchParams | null {
  if (!body || body.trimStart().startsWith('{') || body.trimStart().startsWith('<')) return null;
  try {
    return new URLSearchParams(body);
  } catch {
    return null;
  }
}
