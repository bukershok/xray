# 007: Flow map videos: the window records itself

"Save as video" plays the flow map from step 1 in a clean layout (map, caption, a small "Recorded
with Xray" mark) laid over the whole window, records it, and saves a WebM file.

How: the window calls `getDisplayMedia`. The main process answers with the app window's own page
(Electron passes the requesting `WebFrameMain` as the video source), and nothing else: no screen,
no other window, no sound, only right after a click, and only for the app's main frame. Every other
permission is still refused. The window crops each frame to the layout onto a 1920 × 1080 canvas,
and the browser's own `MediaRecorder` encodes it (VP9, or VP8 when VP9 is missing). One IPC action,
`video:save`, takes the bytes (WebM header checked, 200 MB at most) and a name; the main process
asks where to save. The window never gives a path.

Why not the other ways:

- `desktopCapturer` with a window source needs the macOS Screen Recording permission (a system
  prompt and an app restart), and a system picker on Linux with Wayland. Capturing our own page
  needs neither.
- `webContents.capturePage` per frame gives pictures in the main process, but the encoder lives in
  the window. Frames would have to go back over a second IPC channel, and it is too slow for a
  smooth arrow animation.

Privacy: the layout shows only what the map already shows: host names, step titles and notes from
the story. Titles use `displayPath`, which masks token-like path parts and drops the query string,
so no query string reaches the map. The step details pane, where real values can show, is covered.

What we give up: recording runs in real time (a 40-step map at 1× takes about 80 seconds), and the
window must stay visible, because a hidden window stops drawing frames.

Found when checking it for real (Electron 45): `MediaRecorder` instances made in roughly the first
15 seconds of the window's media use end with zero bytes and no error. While the notice is open, the
window records a tiny test canvas until it gives bytes, and "Start recording" waits for that. A
video that still comes out empty is refused with a plain message, never saved.

The saved WebM has no duration in its header (a known `MediaRecorder` limit). Players and video
editors play it; some players cannot seek in it until it is re-saved by an editor.
