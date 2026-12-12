import { useEffect } from 'react';
import { Icon } from '../../components/Icon';
import { loadSettings, openSettings, useAskState } from './ask-store';
import { SettingsDialog } from './SettingsDialog';

/** Opens the Claude settings. It also hosts the dialog, so the Ask tab can open it too. */
export function SettingsButton({ className }: { className?: string }) {
  const { settings, settingsOpen, settingsError } = useAskState();
  useEffect(() => {
    if (settingsOpen) void loadSettings();
  }, [settingsOpen]);
  return (
    <>
      <button type="button" className={className} onClick={openSettings}>
        <Icon name="gear" size={14} />
        Claude settings
      </button>
      {settingsOpen && settings && (
        <SettingsDialog key={String(settings.hasKey)} settings={settings} />
      )}
      {settingsOpen && !settings && settingsError && (
        <p className="ask-error" role="alert">
          {settingsError}
        </p>
      )}
    </>
  );
}
