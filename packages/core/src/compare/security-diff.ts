import type { HostConnection } from '../security';
import type { InsightEmit, InsightSides } from './insight-sides';

const encryption = (h: HostConnection) => (h.encrypted ? 'encrypted' : 'not encrypted');
const linkOf = (h: HostConnection) => h.handshakes[0]?.exchangeId ?? h.exchangeIds[0];

/** Handshake details worth comparing. Each is shown in words; a missing one is skipped. */
const TLS_PARTS: Array<[label: string, read: (h: HostConnection) => string | undefined]> = [
  ['TLS version', (h) => h.tls?.protocol],
  ['Key agreement', (h) => h.keyExchangeText],
  ['Certificate issuer', (h) => h.tls?.certificate.issuer],
];

function diffEncryption(ha: HostConnection, hb: HostConnection, emit: InsightEmit): void {
  if (ha.encrypted === hb.encrypted) return;
  emit({
    group: 'security',
    kind: 'encryption',
    weight: 2,
    label: `Encryption to ${ha.host}`,
    a: encryption(ha),
    b: encryption(hb),
    note: 'One run used plain http here. Cookies marked Secure are not stored or sent over plain http.',
    aExchangeId: linkOf(ha),
    bExchangeId: linkOf(hb),
  });
}

function diffTls(ha: HostConnection, hb: HostConnection, emit: InsightEmit): void {
  for (const [label, read] of TLS_PARTS) {
    const va = read(ha);
    const vb = read(hb);
    if (!va || !vb || va === vb) continue;
    emit({
      group: 'security',
      kind: 'tls',
      weight: 1,
      label: `${label} for ${ha.host}`,
      a: va,
      b: vb,
      note: 'The encryption was set up differently. This rarely breaks a page, but it likely means a different server or setup.',
      aExchangeId: linkOf(ha),
      bExchangeId: linkOf(hb),
    });
  }
}

/** How each host was protected, for hosts seen in both runs. */
export function diffSecurity(sides: InsightSides, emit: InsightEmit): void {
  const hostsB = new Map(sides.b.security.hosts.map((h) => [sides.mapHost(h.host), h]));
  for (const ha of sides.a.security.hosts) {
    const hb = hostsB.get(ha.host);
    if (!hb) continue;
    diffEncryption(ha, hb, emit);
    diffTls(ha, hb, emit);
  }
}
