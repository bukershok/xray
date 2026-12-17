import type { PickedExtension } from '../../../shared/ipc';

function Access({ label, items }: { label: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <p className="chrome-access">
      <span className="chrome-access-label">{label}</span>
      <span className="mono">{items.join(', ')}</span>
    </p>
  );
}

/** "Extension under test": the folder that was chosen, and what the extension asks for. */
export function PickedCard({
  picked,
  onPick,
}: {
  picked: PickedExtension | null;
  onPick: () => void;
}) {
  return (
    <div className="chrome-picked">
      {picked ? (
        <div className="chrome-picked-text">
          <p className="chrome-picked-name">
            {picked.name} <span className="mono chrome-picked-version">{picked.version}</span>
          </p>
          <Access label="May use" items={picked.permissions} />
          <Access label="May read and change" items={picked.sites} />
        </div>
      ) : (
        <p className="chrome-picked-text">
          Choose the folder that holds the extension: the one with the manifest.json file.
        </p>
      )}
      <button className="btn btn-ghost" type="button" onClick={onPick}>
        {picked ? 'Choose another folder' : 'Choose folder'}
      </button>
    </div>
  );
}
