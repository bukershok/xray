import { useState } from 'react';
import { api, errorText } from '../../api';
import { Icon } from '../../components/Icon';
import { useStore } from '../../state/store';

type Format = 'curl' | 'raw';

const FORMAT_LABEL: Record<Format, string> = {
  curl: 'cURL',
  raw: 'Raw HTTP (Burp, Caido)',
};

function useCopy(exchangeId: string) {
  const { state, toast } = useStore();
  return async (format: Format, real: boolean) => {
    if (!state.selectedId) return;
    try {
      await api.copyRequest({ id: state.selectedId, exchangeId, format, real });
      toast(
        'good',
        real
          ? `${FORMAT_LABEL[format]} copied with real values. Paste it only where you trust.`
          : `${FORMAT_LABEL[format]} copied. Secret values are hidden.`,
      );
    } catch (e) {
      toast('critical', `Could not copy the request. ${errorText(e)}`);
    }
  };
}

/** Copies the request for a terminal or a proxy tool. Real values need a second, deliberate click. */
export function CopyRequest({ exchangeId, canReveal }: { exchangeId: string; canReveal: boolean }) {
  const copy = useCopy(exchangeId);
  const [confirm, setConfirm] = useState<Format | undefined>();
  return (
    <div className="copy-request" role="group" aria-label="Copy this request">
      <span className="eyebrow">Copy as</span>
      {(Object.keys(FORMAT_LABEL) as Format[]).map((f) => (
        <button key={f} type="button" className="btn btn-sm" onClick={() => void copy(f, false)}>
          <Icon name="copy" size={14} />
          {FORMAT_LABEL[f]}
        </button>
      ))}
      {canReveal && !confirm && (
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => setConfirm('raw')}>
          With real values…
        </button>
      )}
      {confirm && (
        <span className="copy-confirm" role="group" aria-label="Confirm copy with real values">
          Includes passwords, cookies and tokens.
          {(Object.keys(FORMAT_LABEL) as Format[]).map((f) => (
            <button
              key={f}
              type="button"
              className="btn btn-sm btn-danger"
              onClick={() => {
                setConfirm(undefined);
                void copy(f, true);
              }}
            >
              Copy {FORMAT_LABEL[f]}
            </button>
          ))}
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => setConfirm(undefined)}
          >
            Cancel
          </button>
        </span>
      )}
    </div>
  );
}
