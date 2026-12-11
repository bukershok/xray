# 001: Encrypted files, not SQLite

Recordings are stored as one encrypted file each (`<id>.xdat`, AES-256-GCM) plus an encrypted index of summaries.

Why: a recording is read and written whole, and there are tens, not millions. Files need no native module, which keeps packaging for three systems simple. The key is random. It is stored in `key.bin`, encrypted by the system keychain through Electron `safeStorage` (Keychain on macOS, DPAPI on Windows, a keyring on Linux). Xray refuses to run without a real keychain rather than store recordings weakly.

Revisit if search across many recordings becomes slow.
