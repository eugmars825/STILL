import React, { createContext, useContext } from 'react';
import { useCircadianDawn } from '../hooks/useCircadianDawn';
import { useMediaFilter } from '../hooks/useMediaFilter';
import { useMindOffload } from '../hooks/useMindOffload';
import { useOfflineVault } from '../hooks/useOfflineVault';
import { useSleepAudio } from '../hooks/useSleepAudio';
import { useSourceConnections } from '../hooks/useSourceConnections';
import { useTheme } from '../hooks/useTheme';
import { useWindowSizeClass } from '../hooks/useWindowSizeClass';

function useSleepAppState() {
  const windowSize = useWindowSizeClass();
  const themeState = useTheme();
  const sourceState = useSourceConnections();
  const vaultState = useOfflineVault(sourceState.allTracks);
  const audioState = useSleepAudio(sourceState.allTracks, {
    isOnline: vaultState.isOnline,
    downloadedIds: vaultState.downloadedIds,
    storageError: vaultState.storageError,
    clearStorageError: vaultState.clearStorageError,
    resaveTrack: vaultState.resaveTrack,
  });
  const filterState = useMediaFilter(
    sourceState.allTracks,
    vaultState.downloadedIds,
    vaultState.offlineMode
  );
  const mindState = useMindOffload(themeState.theme);
  const circadianState = useCircadianDawn(themeState.setSpecificTheme);

  return {
    ...windowSize,
    ...themeState,
    ...sourceState,
    ...vaultState,
    ...audioState,
    ...filterState,
    ...mindState,
    ...circadianState,
  };
}

type SleepAppContextValue = ReturnType<typeof useSleepAppState>;

const SleepAppContext = createContext<SleepAppContextValue | null>(null);

interface SleepAppProviderProps {
  readonly children: React.ReactNode;
}

export const SleepAppProvider: React.FC<SleepAppProviderProps> = ({ children }) => {
  const value = useSleepAppState();
  return <SleepAppContext.Provider value={value}>{children}</SleepAppContext.Provider>;
};

export function useSleepApp(): SleepAppContextValue {
  const ctx = useContext(SleepAppContext);
  if (!ctx) {
    throw new Error('useSleepApp must be used inside SleepAppProvider');
  }
  return ctx;
}
