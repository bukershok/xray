import { useState } from 'react';
import { Icon } from './Icon';

/** Shows a secret value hidden, with a button to reveal it. Values of a shared copy are already masked. */
export function Secret({ value, canReveal = true }: { value: string; canReveal?: boolean }) {
  const [shown, setShown] = useState(false);
  const hidden = '••••••';
  if (!canReveal || value.startsWith('••••'))
    return <span className="mono">{value.startsWith('••••') ? value : hidden}</span>;
  return (
    <span className="secret">
      <span className={shown ? 'mono selectable secret-value' : 'mono'}>
        {shown ? value : hidden}
      </span>
      <button
        type="button"
        className="btn btn-ghost btn-icon secret-toggle"
        onClick={() => setShown((s) => !s)}
        aria-label={shown ? 'Hide value' : 'Show value'}
        title={shown ? 'Hide value' : 'Show value'}
      >
        <Icon name={shown ? 'eyeOff' : 'eye'} size={14} />
      </button>
    </span>
  );
}
