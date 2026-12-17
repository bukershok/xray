import type { Recording } from '@xray/core';
import { plural } from '../../format';

/** Above the story: which extensions ran in this recording, and how many requests they made. */
export function ExtensionStrip({
  recording,
  onShowRequests,
}: {
  recording: Recording;
  onShowRequests: () => void;
}) {
  const extensions = recording.extensions ?? [];
  const certain = recording.extensionExchanges?.length ?? 0;
  const likely = recording.exchanges.filter((e) => e.extension).length;
  if (extensions.length === 0 && certain + likely === 0) return null;
  return (
    <section className="ext-strip" aria-label="Extensions">
      <span className="eyebrow">Extensions</span>
      <span className="ext-strip-names">
        {extensions.length === 0 && 'Not listed'}
        {extensions.map((x) => (
          <span key={x.id} className="chip" title={`Version ${x.version}`}>
            {x.name}
            {x.underTest && ' (under test)'}
          </span>
        ))}
      </span>
      <span className="ext-strip-count">
        {certain + likely === 0
          ? 'Xray traced no request to an extension.'
          : [
              certain > 0 && `${plural(certain, 'request')} made by extensions`,
              likely > 0 && `${plural(likely, 'request')} likely made by one`,
            ]
              .filter(Boolean)
              .join(', ') + '. They are not steps of the story.'}
      </span>
      {certain + likely > 0 && (
        <button className="btn btn-sm" onClick={onShowRequests}>
          Show these requests
        </button>
      )}
    </section>
  );
}
