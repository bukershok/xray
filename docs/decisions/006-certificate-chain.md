# 006: The certificate chain comes from the browser's Network.getCertificate

Decision 005 left out the certificates above the server's own. Now, when an origin answers over
a new TLS connection (or in a redirect) and its chain is not known yet, the recorder asks the
browser for that origin's chain with `Network.getCertificate({ origin })`. The answer (base64 DER, server first)
is added to the event list as an `Xray.certificateChain` event, so the normalizer and the test
fixtures read it like any other event.

Why: the browser already holds the chain it checked. Asking it needs no second connection to the
server, no new dependency and no extra permission. Node's `X509Certificate` reads it.

What is kept: a short summary per certificate (who it was issued to and by, valid dates,
authority or not, key type and size, signature algorithm, SHA-256 fingerprint, self-signed).
The certificate itself is not kept. Certificates are public, so shared files keep the summary.

Limits: at most 50 origins per recording, 8 certificates per chain, and 3 tries per origin. A
host seen only in a redirect gets an empty answer from the browser (tested with Electron 45), so
it is asked again if it later answers a page or a fetch. The call can fail; the recording goes
on and the window says "not recorded". A chain that arrives after the recording stops is lost.
Older recordings have none.
