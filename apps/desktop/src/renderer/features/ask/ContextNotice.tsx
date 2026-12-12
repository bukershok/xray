import { useEffect, useState } from 'react';
import type { AiContextPreview } from '../../../shared/ipc';
import { api, errorText } from '../../api';
import { Icon } from '../../components/Icon';

function shortenedText(preview: AiContextPreview, sent: boolean): string | undefined {
  if (preview.sentRequests >= preview.totalRequests) return undefined;
  const verb = sent ? 'sent' : 'sends';
  return `Xray ${verb} the first ${preview.sentRequests} of ${preview.totalRequests} requests.`;
}

/**
 * Says what leaves the computer before anything does, and shows the exact text on request.
 * The text is shown as plain text: it holds recorded addresses and names.
 */
export function ContextNotice({ recordingId, asked }: { recordingId: string; asked: boolean }) {
  const [preview, setPreview] = useState<AiContextPreview>();
  const [error, setError] = useState<string>();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let current = true;
    // Builds the masked copy in the main process. Nothing is sent to Claude here.
    api.aiContextPreview(recordingId).then(
      (p) => current && setPreview(p),
      (e: unknown) => current && setError(`Could not prepare the masked copy. ${errorText(e)}`),
    );
    return () => {
      current = false;
    };
  }, [recordingId]);

  const shortened = preview && shortenedText(preview, asked);
  return (
    <div className="ask-notice">
      <p className="ask-notice-line">
        <Icon name="lock" size={13} />
        <span>
          {asked ? 'Xray sent a masked copy' : 'Xray sends a masked copy'}: no passwords, cookie
          values or tokens. {shortened}
        </span>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          disabled={!preview}
        >
          <Icon name="eye" size={13} />
          {open ? 'Hide what is sent' : 'See what is sent'}
        </button>
      </p>
      {error && <p className="ask-error">{error}</p>}
      {open && preview && (
        <pre className="ask-preview scroll" aria-label="The exact text sent to Claude">
          {preview.text}
        </pre>
      )}
    </div>
  );
}
