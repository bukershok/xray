import type { Insights } from '../insights';
import type { Recording } from '../model';
import type { CookieRecord, HostConnection, TokenRecord } from '../security';
import { mdCode, mdText } from './escape';
import { isImported, NOT_IN_HAR } from './summary';

export const MAX_REPORT_HOSTS = 30;
export const MAX_REPORT_TOKENS = 15;
const MAX_SIGHTINGS = 4;

function yesNo(value: boolean): string {
  return value ? 'yes' : 'no';
}

function encryptionLine(host: HostConnection, imported: boolean): string {
  let how = 'not encrypted (plain http): anyone on the network could read it';
  if (host.encrypted) {
    if (host.tls) how = `encrypted with ${mdText(host.tls.protocol)}`;
    else how = imported ? `encrypted; details ${NOT_IN_HAR}` : 'encrypted';
  }
  return `- ${mdCode(host.host)}: ${how}`;
}

function cookieLine(c: CookieRecord, imported: boolean): string {
  const where = `${mdCode(c.name)} for ${mdCode(c.domain)}`;
  // A HAR file gives a cookie's flags only in the Set-Cookie answer that made it.
  if (imported && !c.setByHost) return `- ${where}: flags ${NOT_IN_HAR}`;
  return `- ${where}: HttpOnly ${yesNo(c.httpOnly)}, Secure ${yesNo(c.secure)}, SameSite ${mdText(c.sameSite)}`;
}

function tokenLine(t: TokenRecord): string {
  const kind = t.kind === 'jwt' ? 'JWT' : 'Token';
  const issuer = t.issuer ? ` from ${mdCode(t.issuer)}` : '';
  const places = t.seen
    .slice(0, MAX_SIGHTINGS)
    .map((s) => `${mdText(s.where)} (${mdCode(s.name)})`);
  const hidden = t.seen.length - places.length;
  if (hidden > 0) places.push(`${hidden} more places`);
  return `- ${kind} ${mdCode(t.tag)}${issuer}: ${places.join('; ')}`;
}

function more(total: number, shown: number, what: string): string[] {
  return total > shown ? [`- … and ${total - shown} more ${what}`] : [];
}

/** Encryption, login cookies' flags and where tokens went. Never a value. */
export function securitySection(recording: Recording, insights: Insights): string {
  const imported = isImported(recording);
  const { hosts, cookies, tokens } = insights.security;
  const login = cookies.filter((c) => c.login);
  const lines = ['## Security', '', '### Encryption', ''];
  lines.push(...hosts.slice(0, MAX_REPORT_HOSTS).map((h) => encryptionLine(h, imported)));
  lines.push(...more(hosts.length, MAX_REPORT_HOSTS, 'servers'));
  if (hosts.length === 0) lines.push('No connections were recorded.');
  lines.push('', '### Login cookies', '');
  lines.push(...login.map((c) => cookieLine(c, imported)));
  if (login.length === 0) lines.push('No login cookies were seen.');
  lines.push('', '### Tokens (where they went, never their values)', '');
  lines.push(...tokens.slice(0, MAX_REPORT_TOKENS).map(tokenLine));
  lines.push(...more(tokens.length, MAX_REPORT_TOKENS, 'tokens'));
  if (tokens.length === 0) lines.push('No tokens were seen.');
  if (imported) lines.push('', `Browser storage: ${NOT_IN_HAR}.`);
  return lines.join('\n');
}
