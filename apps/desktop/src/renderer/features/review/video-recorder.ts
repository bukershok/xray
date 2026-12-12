// Records a part of the app window as a WebM video, with no extra library: the window captures
// itself (the main process allows only that), each frame is cropped onto a canvas of a fixed
// size, and the browser's own MediaRecorder encodes the canvas.
import { MAX_VIDEO_BYTES } from '../../../shared/channels';

/** Every video is full HD, the size video sites expect. */
export const VIDEO_WIDTH = 1920;
export const VIDEO_HEIGHT = 1080;
const FRAMES_PER_SECOND = 30;
const BITS_PER_SECOND = 4_000_000;
const CHUNK_MS = 1000;
/** Best first: VP9 is smaller at the same quality; VP8 plays almost everywhere. */
const MIME_TYPES = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
/** Chromium's video encoder takes a while to start after the app opens: recorders made before
 * that end empty, with no error. A tiny test recording runs until one gives bytes. */
const WARM_UP_SIZE = 64;
const WARM_UP_TRY_MS = 500;
const WARM_UP_LIMIT_MS = 45_000;
let warm = false;

export interface RegionRecording {
  /** Stops recording and gives the finished video. */
  finish(): Promise<Uint8Array<ArrayBuffer>>;
  /** Stops recording and throws the video away. */
  cancel(): void;
}

/**
 * Asks to record the app window. Call it straight from a click: Chromium allows it only right
 * after a user action. The main process answers with this window only, never the screen.
 */
export function captureOwnWindow(): Promise<MediaStream> {
  return navigator.mediaDevices.getDisplayMedia({
    video: { frameRate: FRAMES_PER_SECOND },
    audio: false,
  });
}

function drawRegion(ctx: CanvasRenderingContext2D, video: HTMLVideoElement, rect: DOMRect): void {
  if (!video.videoWidth) return;
  // The captured picture is in device pixels; the rectangle is in page pixels.
  const scale = video.videoWidth / window.innerWidth;
  ctx.drawImage(
    video,
    rect.x * scale,
    rect.y * scale,
    rect.width * scale,
    rect.height * scale,
    0,
    0,
    VIDEO_WIDTH,
    VIDEO_HEIGHT,
  );
}

async function startPicture(stream: MediaStream): Promise<HTMLVideoElement> {
  const video = document.createElement('video');
  video.muted = true;
  video.srcObject = stream;
  await video.play();
  return video;
}

function canvas2d(width = VIDEO_WIDTH, height = VIDEO_HEIGHT): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This computer cannot draw the video.');
  return ctx;
}

/** Records a tiny changing canvas for a moment; true when the encoder gave any bytes. */
async function testRecording(mimeType: string): Promise<boolean> {
  const ctx = canvas2d(WARM_UP_SIZE, WARM_UP_SIZE);
  let hue = 0;
  let frame = 0;
  const draw = () => {
    ctx.fillStyle = `hsl(${hue++ % 360} 80% 50%)`;
    ctx.fillRect(0, 0, WARM_UP_SIZE, WARM_UP_SIZE);
    frame = requestAnimationFrame(draw);
  };
  draw();
  const recorder = new MediaRecorder(ctx.canvas.captureStream(FRAMES_PER_SECOND), { mimeType });
  let bytes = 0;
  recorder.ondataavailable = (e) => (bytes += e.data.size);
  recorder.start(WARM_UP_TRY_MS / 2);
  await new Promise((resolve) => setTimeout(resolve, WARM_UP_TRY_MS));
  await new Promise((resolve) => {
    recorder.onstop = resolve;
    recorder.stop();
  });
  cancelAnimationFrame(frame);
  return bytes > 0;
}

/** Waits until the video encoder works. False when it never did, or `stillWanted` said stop. */
export async function warmUpEncoder(stillWanted: () => boolean): Promise<boolean> {
  const mimeType = MIME_TYPES.find((t) => MediaRecorder.isTypeSupported(t));
  if (!mimeType) return false;
  const until = Date.now() + WARM_UP_LIMIT_MS;
  while (!warm && stillWanted() && Date.now() < until) warm = await testRecording(mimeType);
  return warm;
}

/**
 * Records the area `region()` gives, read again on every frame. `onProblem` is called when the
 * video grows past the largest size the app can save, or when the capture ends by itself.
 */
export async function recordRegion(
  stream: MediaStream,
  region: () => DOMRect,
  onProblem: (message: string) => void,
): Promise<RegionRecording> {
  const mimeType = MIME_TYPES.find((t) => MediaRecorder.isTypeSupported(t));
  if (!mimeType) throw new Error('This computer cannot make WebM videos.');
  const video = await startPicture(stream);
  const ctx = canvas2d();
  let frame = 0;
  const draw = () => {
    drawRegion(ctx, video, region());
    frame = requestAnimationFrame(draw);
  };
  draw();

  const recorder = new MediaRecorder(ctx.canvas.captureStream(FRAMES_PER_SECOND), {
    mimeType,
    videoBitsPerSecond: BITS_PER_SECOND,
  });
  const chunks: Blob[] = [];
  let bytes = 0;
  recorder.ondataavailable = (e) => {
    if (!e.data.size) return;
    chunks.push(e.data);
    bytes += e.data.size;
    if (bytes > MAX_VIDEO_BYTES) onProblem('The video got too large. Try a faster speed.');
  };
  stream
    .getVideoTracks()[0]
    ?.addEventListener('ended', () => onProblem('The recording was stopped by the system.'));
  recorder.start(CHUNK_MS);
  return controls(recorder, chunks, () => {
    cancelAnimationFrame(frame);
    stream.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
  });
}

function controls(recorder: MediaRecorder, chunks: Blob[], release: () => void): RegionRecording {
  return {
    finish: () =>
      new Promise((resolve, reject) => {
        recorder.onstop = () => {
          if (!chunks.length) {
            reject(new Error('The video came out empty.'));
            return;
          }
          new Blob(chunks, { type: recorder.mimeType })
            .arrayBuffer()
            .then((buffer) => resolve(new Uint8Array(buffer)), reject);
        };
        recorder.onerror = () => reject(new Error('The browser could not finish the video.'));
        recorder.stop();
        release();
      }),
    cancel: () => {
      recorder.ondataavailable = null;
      if (recorder.state !== 'inactive') recorder.stop();
      release();
    },
  };
}
