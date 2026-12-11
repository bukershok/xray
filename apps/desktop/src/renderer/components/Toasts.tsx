import { useStore } from '../state/store';
import { Icon } from './Icon';
import './components.css';

export function Toasts() {
  const { state, dispatch } = useStore();
  return (
    <div className="toasts" role="status" aria-live="polite">
      {state.toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.tone} fade-in`}>
          <span className={`mark mark-${t.tone === 'neutral' ? 'neutral' : t.tone}`} />
          <span>{t.text}</span>
          <button
            className="btn btn-ghost btn-icon btn-sm"
            onClick={() => dispatch({ type: 'dismiss', id: t.id })}
            aria-label="Dismiss"
          >
            <Icon name="close" size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
