/**
 * One way to recognise a vendor. Every pattern given must match the same exchange: a host alone,
 * a host plus a path, or a distinctive path or cookie name on a custom domain.
 */
export interface VendorSignal {
  /** Tested against the host name, without port. Anchor it so "evilokta.com" does not match. */
  host?: RegExp;
  /** Tested against the path of the address. */
  path?: RegExp;
  /** Tested against the names of cookies sent or set. Never a generic name such as "sid". */
  cookie?: RegExp;
}

export interface VendorFingerprint {
  id: string;
  name: string;
  signals: VendorSignal[];
}
