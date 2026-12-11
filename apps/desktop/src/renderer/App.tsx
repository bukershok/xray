import { useEffect, useState, type DragEvent } from 'react';
import { api } from './api';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Icon } from './components/Icon';
import { Toasts } from './components/Toasts';
import { ComparePicker } from './features/compare/ComparePicker';
import { CompareView } from './features/compare/CompareView';
import { HomeView } from './features/home/HomeView';
import { RecordView } from './features/record/RecordView';
import { ReviewView } from './features/review/ReviewView';
import { Sidebar } from './features/sidebar/Sidebar';
import { useStore } from './state/store';
import './app.css';

function useMenuCommands() {
  const { state, dispatch, exportCurrent, importFile } = useStore();
  useEffect(
    () =>
      api.onMenu((cmd) => {
        if (cmd === 'new') dispatch({ type: 'view', view: state.live?.active ? 'record' : 'home' });
        if (cmd === 'import') void importFile();
        if (cmd === 'export' && state.view === 'review') void exportCurrent();
        if (cmd === 'compare' && state.view === 'review' && state.recordings.length > 1)
          dispatch({ type: 'picker', open: true });
      }),
    [state.view, state.live?.active, state.recordings.length, dispatch, exportCurrent, importFile],
  );
}

function useFileDrop() {
  const { importFile } = useStore();
  const [over, setOver] = useState(false);
  const isFile = (e: DragEvent) => e.dataTransfer.types.includes('Files');
  return {
    over,
    handlers: {
      onDragOver: (e: DragEvent) => {
        if (!isFile(e)) return;
        e.preventDefault();
        setOver(true);
      },
      onDragLeave: (e: DragEvent) => {
        if (e.currentTarget === e.target) setOver(false);
      },
      onDrop: (e: DragEvent) => {
        e.preventDefault();
        setOver(false);
        const file = e.dataTransfer.files[0];
        if (file) void importFile(file);
      },
    },
  };
}

export function App() {
  const { state, dispatch } = useStore();
  const drop = useFileDrop();
  useMenuCommands();

  const view = state.view === 'record' && !state.live?.active ? 'home' : state.view;

  return (
    <div
      className={`app platform-${api.platform} ${view === 'record' ? 'app-recording' : ''}`}
      {...(view === 'record' ? {} : drop.handlers)}
    >
      <Sidebar
        onNew={() => dispatch({ type: 'view', view: state.live?.active ? 'record' : 'home' })}
      />
      <main className="main">
        <ErrorBoundary resetKey={`${view}:${state.selectedId ?? ''}`}>
          {view === 'home' && <HomeView />}
          {state.live?.active && (
            <div className={view === 'record' ? 'record-host' : 'record-host record-host-hidden'}>
              {view === 'record' && <RecordView />}
            </div>
          )}
          {view === 'review' && <ReviewView />}
          {view === 'compare' && (
            <CompareView key={`${state.compare?.a.id ?? ''}|${state.compare?.b.id ?? ''}`} />
          )}
        </ErrorBoundary>
      </main>
      {state.comparePickerOpen && <ComparePicker />}
      {drop.over && (
        <div className="drop-overlay" aria-hidden="true">
          <div className="drop-card">
            <Icon name="file" size={28} />
            <p>Drop a shared .xray file to open it</p>
          </div>
        </div>
      )}
      <Toasts />
    </div>
  );
}
