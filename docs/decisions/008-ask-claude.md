# 008: Ask Claude runs in the main process, with a masked copy and the person's own key

The Ask tab sends questions about a recording to the Claude API with the official SDK
(`@anthropic-ai/sdk`, pinned). Only the main process talks to Claude. The window gets the
answer text through one event channel and shows it as text, never as HTML. Its Content
Security Policy is unchanged.

What is sent: the masked Markdown report (the same one saved for tickets) and a table of
requests built from `maskRecording`'s output: masked address, method, answer, type and header
names, never header values. Long recordings are cut to a fixed number of requests, and the
window says so. The text is built once per recording and kept for the session, so the person
can see the exact text, and every request starts with the same bytes (prompt caching).

The key: saved encrypted by the system keychain (Electron `safeStorage`) in `claude-key.bin`,
and never sent to the window. In tests (`XRAY_TEST_KEYS=1`) it lives in memory.

Why not call Claude from the window: the window has no network access and no secrets on
purpose. Keeping both in the main process keeps it that way.
