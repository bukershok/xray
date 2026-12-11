import type { Connection } from '../model';
import type { CdpResponse } from './cdp-events';

const MS_PER_SECOND = 1000;

/** The network connection a response came over, and its encryption when it was HTTPS. */
export function connectionOf(r: CdpResponse): Connection | undefined {
  const { sslStart, sslEnd } = r.timing ?? {};
  // The browser sets the TLS times only on the request that made the handshake; -1 means none.
  const tlsMs =
    sslStart !== undefined && sslEnd !== undefined && sslStart >= 0 && sslEnd >= sslStart
      ? Math.round(sslEnd - sslStart)
      : undefined;
  const s = r.securityDetails;
  const connection: Connection = {
    id: r.connectionId === undefined ? undefined : String(r.connectionId),
    reused: r.connectionReused,
    remoteIp: r.remoteIPAddress || undefined,
    remotePort: r.remotePort,
    httpVersion: r.protocol,
    tlsMs,
    tls: s && {
      protocol: s.protocol,
      keyExchange: s.keyExchange,
      keyExchangeGroup: s.keyExchangeGroup,
      cipher: s.cipher,
      mac: s.mac,
      serverSignatureAlgorithm: s.serverSignatureAlgorithm,
      encryptedClientHello: s.encryptedClientHello,
      certificate: {
        subject: s.subjectName,
        issuer: s.issuer,
        validFrom: s.validFrom * MS_PER_SECOND,
        validTo: s.validTo * MS_PER_SECOND,
        sanList: s.sanList,
        transparency: s.certificateTransparencyCompliance,
        signedTimestamps: s.signedCertificateTimestampList.length,
      },
    },
  };
  const known = Object.values(connection).some((v) => v !== undefined);
  return known ? connection : undefined;
}
