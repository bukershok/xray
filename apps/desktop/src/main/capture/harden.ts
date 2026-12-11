import type { Session, WebContents } from 'electron';
import type { Download, RecordingMode } from '@xray/core';
import { isPrivateHost, isPrivateIp } from './private-address';

export interface HardenHooks {
  onDownload(d: Download): void;
  onBlocked(text: string): void;
}

/**
 * Locks down the session of the recorded page. Applies in every mode; restricted mode adds
 * a block on this computer and the local network.
 */
export function hardenSession(ses: Session, mode: RecordingMode, hooks: HardenHooks): void {
  ses.setPermissionRequestHandler((_wc, permission, callback) => {
    hooks.onBlocked(`Permission denied: ${permission}`);
    callback(false);
  });
  ses.setPermissionCheckHandler(() => false);
  ses.setDevicePermissionHandler(() => false);
  ses.on('will-download', (event, item) => {
    event.preventDefault();
    hooks.onDownload({
      url: item.getURL(),
      filename: item.getFilename(),
      mimeType: item.getMimeType(),
      at: Date.now(),
    });
    hooks.onBlocked(`Download stopped: ${item.getFilename()}`);
  });
  const resolvesPrivate = privateLookup(ses);
  ses.webRequest.onBeforeRequest((details, callback) => {
    const url = new URL(details.url);
    // The recorded page never reads files from this computer, in any mode.
    if (url.protocol === 'file:') {
      hooks.onBlocked('Blocked a file on this computer');
      return callback({ cancel: true });
    }
    if (mode !== 'restricted' || !/^(https?|wss?):$/.test(url.protocol)) return callback({});
    void resolvesPrivate(url.hostname).then((block) => {
      if (block) hooks.onBlocked(`Blocked local address: ${url.host}`);
      callback({ cancel: block });
    });
  });
}

/**
 * Checks the name, then the addresses it resolves to, so a public name that points
 * at this computer or the local network is blocked too. Results are kept per name.
 */
function privateLookup(ses: Session): (hostname: string) => Promise<boolean> {
  const cache = new Map<string, Promise<boolean>>();
  return (hostname) => {
    const known = cache.get(hostname);
    if (known) return known;
    const result = isPrivateHost(hostname)
      ? Promise.resolve(true)
      : ses
          .resolveHost(hostname.replace(/^\[|\]$/g, ''))
          .then((r) => r.endpoints.some((e) => isPrivateIp(e.address)))
          // A name that does not resolve cannot reach anything; the request fails on its own.
          .catch(() => false);
    cache.set(hostname, result);
    return result;
  };
}

const WEB = /^https?:/i;

/** Keeps the recorded page in one view and away from other apps. */
export function hardenContents(wc: WebContents, hooks: HardenHooks): void {
  wc.setWindowOpenHandler(({ url }) => {
    // Popups (often used for logins) open in the same recorded view.
    if (WEB.test(url)) void wc.loadURL(url);
    else hooks.onBlocked(`Blocked opening ${url.split(':')[0]}: link`);
    return { action: 'deny' };
  });
  const guard = (event: { preventDefault(): void }, url: string) => {
    if (!WEB.test(url) && url !== 'about:blank') {
      event.preventDefault();
      hooks.onBlocked(`Blocked a link that opens another app (${url.split(':')[0]}:)`);
    }
  };
  wc.on('will-navigate', (e) => guard(e, e.url));
  wc.on('will-redirect', (e) => guard(e, e.url));
  wc.on('will-frame-navigate', (e) => guard(e, e.url));
}
