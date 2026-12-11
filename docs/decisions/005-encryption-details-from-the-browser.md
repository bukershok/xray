# 005: Encryption details come from the browser, not from the network

The Security tab shows, for each server, the TLS version, the Diffie-Hellman group, the cipher,
the server's signature and its certificate. Xray reads these from the browser's own report of
each response (Chrome DevTools Protocol `securityDetails`, `connectionReused`, `timing.sslStart`).

Why: it needs no packet capture, no extra permission and no new dependency, and it is exactly
what the browser agreed to.

What we give up: the handshake messages themselves and the secret key values. Those never leave
the browser on purpose. Writing them out (a TLS key log) would let anyone with the file read
the traffic, so Xray does not do it. The certificate chain above the server's own certificate is
not in the report either.
