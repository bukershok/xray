import { canRecordAgain } from '../chrome';
import type { IconName } from '../../components/Icon';
import { formatDateTime, shortcut } from '../../format';
import type { useStore } from '../../state/store';
import type { RecordingStatus, ReviewModel } from '../../../shared/ipc';
import { openSettings } from '../ask';
import { SECURITY_PART_LABEL } from '../insights';
import { copyTicket, playMap, showSecurity, showTab, TAB_LABEL, TABS } from '../review';
import { openSheet } from './sheet-store';

export type CommandGroup = 'This recording' | 'Go to' | 'App' | 'Recordings';

export interface Command {
  id: string;
  group: CommandGroup;
  label: string;
  /** A second, quieter line: where it goes or what it holds. */
  detail?: string;
  /** More words that find it, for example "export" for "Share masked copy". */
  keywords?: string;
  shortcut?: string;
  icon?: IconName;
  /** A recording's result, shown as its colour mark instead of an icon. */
  mark?: RecordingStatus;
  run: () => void;
}

type Store = ReturnType<typeof useStore>;

function appCommands(store: Store): Command[] {
  const live = !!store.state.live?.active;
  const app = (c: Omit<Command, 'group'>): Command => ({ ...c, group: 'App' });
  return [
    app({
      id: 'new',
      label: live ? 'Go to the recording in progress' : 'New recording',
      keywords: 'start record',
      shortcut: shortcut('N'),
      icon: live ? 'record' : 'plus',
      run: store.newRecording,
    }),
    app({
      id: 'import',
      label: 'Open shared recording',
      keywords: 'import file xray har',
      shortcut: shortcut('O'),
      icon: 'import',
      run: () => void store.importFile(),
    }),
    app({
      id: 'settings',
      label: 'Claude settings',
      keywords: 'api key model ai',
      icon: 'gear',
      run: openSettings,
    }),
    app({
      id: 'shortcuts',
      label: 'Keyboard shortcuts',
      keywords: 'keys help',
      shortcut: '?',
      icon: 'keyboard',
      run: () => openSheet('shortcuts'),
    }),
  ];
}

type Draft = Omit<Command, 'group'> & { when?: boolean };

/** Record again, compare, share and report: what to do with the run as a whole. */
function runCommands(store: Store, { summary, recording }: ReviewModel): Draft[] {
  return [
    {
      id: 'again',
      when: !summary.imported && canRecordAgain(recording.sessionKind),
      label: 'Record again',
      keywords: 'rerun repeat',
      icon: 'reload',
      run: () => void store.recordAgain(summary, recording.sessionKind),
    },
    {
      id: 'compare',
      when: store.state.recordings.length > 1,
      label: 'Compare with…',
      keywords: 'diff',
      icon: 'compare',
      run: () => store.dispatch({ type: 'picker', open: true }),
    },
    {
      id: 'share',
      label: 'Share masked copy',
      keywords: 'export send',
      shortcut: shortcut('E'),
      icon: 'share',
      run: () => void store.exportCurrent(summary.id),
    },
    {
      id: 'report',
      label: 'Report',
      detail: 'Markdown for a ticket, secrets hidden',
      keywords: 'save markdown',
      icon: 'file',
      run: () => void store.saveReport(summary.id),
    },
  ];
}

/** Copy the diagnosis and play the map: ways to pass the answer on. */
function answerCommands(store: Store, { summary, analysis }: ReviewModel): Draft[] {
  const diagnosis = analysis.diagnosis;
  return [
    {
      id: 'ticket',
      when: !!diagnosis,
      label: 'Copy for a ticket',
      detail: 'The cause, evidence and fix',
      keywords: 'clipboard',
      icon: 'copy',
      run: () => diagnosis && void copyTicket(diagnosis, store.toast),
    },
    {
      id: 'play',
      label: 'Play map',
      detail: 'Step through the flow map',
      keywords: 'playback animate',
      icon: 'play',
      run: () => playMap(summary.id),
    },
  ];
}

function actionCommands(store: Store, review: ReviewModel): Command[] {
  return [...runCommands(store, review), ...answerCommands(store, review)]
    .filter((d) => d.when !== false)
    .map((d) => ({ ...d, group: 'This recording' }));
}

function goCommands(id: string): Command[] {
  const tabs: Command[] = TABS.map((tab, i) => ({
    id: `tab-${tab}`,
    group: 'Go to',
    label: TAB_LABEL[tab],
    keywords: 'tab go',
    shortcut: shortcut(String(i + 1)),
    icon: 'arrowRight',
    run: () => showTab(id, tab),
  }));
  const parts = { overview: 'Overview', ...SECURITY_PART_LABEL };
  const security: Command[] = Object.entries(parts).map(([part, label]) => ({
    id: `security-${part}`,
    group: 'Go to',
    label: `Security: ${label}`,
    keywords: 'tab go',
    icon: 'shield',
    run: () => showSecurity(id, part as keyof typeof parts),
  }));
  return [...tabs, ...security];
}

function recordingCommands(store: Store, currentId?: string): Command[] {
  return store.state.recordings
    .filter((r) => r.id !== currentId)
    .map((r) => ({
      id: `open-${r.id}`,
      group: 'Recordings',
      label: r.name,
      detail: `${r.host} · ${formatDateTime(r.startedAt)}`,
      keywords: r.headline,
      mark: r.status,
      run: () => void store.open(r.id),
    }));
}

/** What can be done from here: actions on the open recording first, then the app, then others. */
export function buildCommands(store: Store): Command[] {
  const { view, review, reviewLoading } = store.state;
  const reviewing = view === 'review' && !reviewLoading ? review : undefined;
  if (!reviewing) return [...appCommands(store), ...recordingCommands(store)];
  return [
    ...actionCommands(store, reviewing),
    ...goCommands(reviewing.summary.id),
    ...appCommands(store),
    ...recordingCommands(store, reviewing.summary.id),
  ];
}
