import React, { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { BedsideBlindOverlay } from './components/BedsideBlindOverlay';
import { BottomConsoleNav } from './components/BottomConsoleNav';
import { FirstRunOnboarding, type SleepSoundPreference } from './components/FirstRunOnboarding';
import { FloatingMediaPlayer } from './components/FloatingMediaPlayer';
import { LoadInOverlay } from './components/LoadInOverlay';
import { NavigationRail } from './components/NavigationRail';
import { TonightDock } from './components/TonightDock';
import { TopConsoleBar } from './components/TopConsoleBar';
import { SleepAppProvider, useSleepApp } from './context/SleepAppContext';
import { ConsoleHomePage } from './pages/ConsoleHomePage';
import {
  getBookmarkPlatformLabel,
  isBookmarkOnlyTrack,
  isSpotifyBookmarkTrack,
  isYouTubeBookmarkTrack,
} from './utils/bookmarks';
import { formatDurationClock } from './utils/formatters';
import {
  checkNativeExternalMediaActive,
  consumeExternalHandoff,
  isCapacitorAppPluginAvailable,
  syncSystemBarsTheme,
} from './utils/nativePlatform';
import { useExternalSleepTimer } from './hooks/useExternalSleepTimer';
import { getSpotifyPlaybackMode } from './utils/spotifyApi';

// Appendix A9: lazy-load secondary routes to keep initial Tonight bundle fast
const SleepLabPage = lazy(() => import('./pages/SleepLabPage'));
const SourcesPage = lazy(() => import('./pages/SourcesPage'));
const OfflineVaultPage = lazy(() => import('./pages/OfflineVaultPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));

const ONBOARDING_STORAGE_KEY = 'still-onboarded-v1';

const PREFERENCE_TO_TRACK_ID: Record<SleepSoundPreference, string> = {
  rain: 'trk-02',
  noise: 'trk-01',
  stories: 'trk-10',
  music: 'trk-07',
};

interface AppShellProps {
  readonly className?: string;
}

const AppShell: React.FC<AppShellProps> = ({ className = '' }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const [onboardingOpen, setOnboardingOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(ONBOARDING_STORAGE_KEY) === null;
  });
  const [dawnToastVisible, setDawnToastVisible] = useState<boolean>(false);
  const dawnToastTimerRef = useRef<number | null>(null);
  const pageBehindRef = useRef<HTMLDivElement | null>(null);
  const dawnToastRef = useRef<HTMLDivElement | null>(null);
  const savedUndoToastRef = useRef<HTMLDivElement | null>(null);

  const {
    isShort,
    isExpandedPlus,
    isLargePlus,
    useRail,
    theme,
    toggleTheme,
    setSpecificTheme,
    isOnline,
    offlineTracks,
    removedUndo,
    undoRemoveDownload,
    currentTrack,
    isPlaying,
    isSpotifyActive,
    playerDock,
    downloadedIds,
    elapsedSec,
    volume,
    warmthHz,
    effectiveWarmthHz,
    videoAudioOnly,
    limiterEnabled,
    acousticDescentEnabled,
    voiceCrossfadeEnabled,
    voiceCrossfadePct,
    mixerLevels,
    liveRadioMeta,
    activeTimerMin,
    remainingTimerSec,
    currentBreathing,
    breathingPhase,
    allTracks,
    keyClickEnabled,
    openBedsideOnPlay,
    bedsideScreenMode,
    hasYouTubePremium,
    activeLoadIn,
    bedsideSkipFade,
    audioError,
    isAudioReady,
    isBuffering,
    blindModeOpen,
    circadian,
    tonightSummary,
    youtubePolicyPaused,
    youtubeSeekCommand,
    selectChannel,
    startTonightRitual,
    openExternalBookmark,
    togglePlayPause,
    handleYouTubeStateChange,
    handleYouTubeProgress,
    handleYouTubePolicyAutoPause,
    completeLoadInAudioStart,
    completeLoadInDone,
    cancelLoadIn,
    retryAudioError,
    resaveErroredTrack,
    playFallbackOriginal,
    clearAudioError,
    stepTrack,
    openFullscreenPlayer,
    minimizePlayer,
    dismissPlayer,
    seekElapsed,
    handleVolumeChange,
    handleWarmthChange,
    setTimerMinutes,
    cycleDockTimer,
    extendTimer15Min,
    cycleBreathing,
    setMixerLevel,
    toggleVideoAudioOnly,
    toggleLimiter,
    toggleAcousticDescent,
    toggleVoiceCrossfade,
    openBlindMode,
    openBedsideForExternalApp,
    openYouTubeBedsideNow,
    closeBlindMode,
  } = useSleepApp();

  const [railExpanded, setRailExpanded] = useState<boolean>(() => isLargePlus && !isShort);

  useEffect(() => {
    setRailExpanded(isLargePlus && !isShort);
  }, [isLargePlus, isShort]);

  const showDawnNoticeToast = useCallback(() => {
    setDawnToastVisible(true);
    if (dawnToastTimerRef.current !== null) {
      window.clearTimeout(dawnToastTimerRef.current);
    }
    dawnToastTimerRef.current = window.setTimeout(() => {
      dawnToastTimerRef.current = null;
      setDawnToastVisible(false);
    }, 4500);
  }, []);

  useEffect(() => {
    return () => {
      if (dawnToastTimerRef.current !== null) {
        window.clearTimeout(dawnToastTimerRef.current);
      }
    };
  }, []);

  // Appendix A5: Remind when Dawn alarm is armed and the page gets hidden
  useEffect(() => {
    if (!circadian.dawnAlarmEnabled) return undefined;
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        showDawnNoticeToast();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [circadian.dawnAlarmEnabled, showDawnNoticeToast]);

  // "Go dim after starting": coming back from the YouTube/Spotify app opens the dim bedside
  // screen with that app's countdown instead of the full UI.
  const externalTimer = useExternalSleepTimer();
  const [externalBedsideLabel, setExternalBedsideLabel] = useState<string | null>(null);
  const [externalMediaSilent, setExternalMediaSilent] = useState<boolean>(false);
  useEffect(() => {
    const onReturn = () => {
      if (document.visibilityState !== 'visible') return;
      const label = consumeExternalHandoff();
      if (!label) return;
      setExternalBedsideLabel(label);
      setExternalMediaSilent(false);
      openBedsideForExternalApp();
    };
    document.addEventListener('visibilitychange', onReturn);
    return () => document.removeEventListener('visibilitychange', onReturn);
  }, [openBedsideForExternalApp]);
  useEffect(() => {
    if (!blindModeOpen) {
      setExternalBedsideLabel(null);
      setExternalMediaSilent(false);
    }
  }, [blindModeOpen]);

  // Option 3: Check Android playback state after returning from the YouTube app.
  // Free YouTube pauses itself once hidden; offer 1-tap switch to Bedside x YouTube.
  useEffect(() => {
    if (!blindModeOpen || externalBedsideLabel !== 'YouTube') {
      setExternalMediaSilent(false);
      return undefined;
    }
    const probe = () => {
      const active = checkNativeExternalMediaActive();
      if (active === false) {
        setExternalMediaSilent(true);
      } else if (active === true) {
        setExternalMediaSilent(false);
      }
    };
    const t1 = window.setTimeout(probe, 900);
    const t2 = window.setTimeout(probe, 2200);
    const onVisible = () => {
      if (document.visibilityState === 'visible') probe();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [blindModeOpen, externalBedsideLabel]);

  const handleCloseBlindMode = useCallback(() => {
    setExternalBedsideLabel(null);
    setExternalMediaSilent(false);
    closeBlindMode();
    if (circadian.dawnAlarmEnabled) {
      showDawnNoticeToast();
    }
  }, [closeBlindMode, circadian.dawnAlarmEnabled, showDawnNoticeToast]);

  const isFullscreenPlayer = playerDock === 'fullscreen';

  // Sync native Android status/navigation bar icon contrast with active theme & bedside screen
  useEffect(() => {
    syncSystemBarsTheme(theme === 'dark' || blindModeOpen);
  }, [theme, blindModeOpen]);

  // Native Android hardware/gesture Back button navigation (closes overlays or minimizes while playing)
  const backStateRef = useRef({
    blindModeOpen,
    activeLoadIn,
    playerDock,
    pathname: location.pathname,
    handleCloseBlindMode,
    cancelLoadIn,
    minimizePlayer,
    navigate,
  });
  backStateRef.current = {
    blindModeOpen,
    activeLoadIn,
    playerDock,
    pathname: location.pathname,
    handleCloseBlindMode,
    cancelLoadIn,
    minimizePlayer,
    navigate,
  };

  useEffect(() => {
    if (!isCapacitorAppPluginAvailable()) return undefined;
    let active = true;
    let removeHandle: (() => Promise<void>) | null = null;

    try {
      void CapacitorApp.addListener('backButton', () => {
        const state = backStateRef.current;
        if (state.blindModeOpen) {
          state.handleCloseBlindMode();
          return;
        }
        if (state.activeLoadIn) {
          state.cancelLoadIn();
          return;
        }
        if (state.playerDock === 'fullscreen') {
          state.minimizePlayer();
          return;
        }
        if (state.pathname !== '/') {
          state.navigate('/');
          return;
        }
        void CapacitorApp.minimizeApp().catch(() => {
          // Ignore if App plugin is unavailable in mocked bridges
        });
      })
        .then((handle) => {
          if (!active) {
            void handle.remove().catch(() => {
              // Ignore listener cleanup errors
            });
          } else {
            removeHandle = () => handle.remove();
          }
        })
        .catch(() => {
          // Ignore unimplemented App plugin errors in mocked Android bridges
        });
    } catch {
      // Ignore synchronous bridge errors
    }

    return () => {
      active = false;
      if (removeHandle) {
        void removeHandle().catch(() => {
          // Ignore listener cleanup errors
        });
      }
    };
  }, []);

  const handleChooseOnboarding = (choice: SleepSoundPreference) => {
    const targetId = PREFERENCE_TO_TRACK_ID[choice];
    const targetTrack = allTracks.find((t) => t.id === targetId) ?? allTracks[0];
    if (targetTrack) {
      selectChannel(targetTrack);
    }
    try {
      window.localStorage.setItem(ONBOARDING_STORAGE_KEY, choice);
    } catch {
      // Ignore storage quota errors
    }
    setOnboardingOpen(false);
    if (location.pathname !== '/') {
      navigate('/');
    }
  };

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    if (blindModeOpen) {
      closeBlindMode();
    }
    if (playerDock === 'fullscreen') {
      minimizePlayer();
    }
    // Close full-viewport overlays only when route changes (e.g. clicking OPEN SOURCES or SAVED links)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  const isCurrentOffline = currentTrack ? downloadedIds.includes(currentTrack.id) : false;
  const isCurrentBookmark = isBookmarkOnlyTrack(currentTrack);
  const isCurrentYouTube = isYouTubeBookmarkTrack(currentTrack);
  const isCurrentSpotifyFallback =
    isSpotifyBookmarkTrack(currentTrack) && !getSpotifyPlaybackMode().canControlInApp;
  const isYouTubeBedside =
    blindModeOpen &&
    playerDock === 'fullscreen' &&
    isCurrentYouTube &&
    !externalBedsideLabel;
  const currentBookmarkPlatform = currentTrack
    ? getBookmarkPlatformLabel(currentTrack.source)
    : 'YouTube';
  const useTonightDock = !isExpandedPlus && !isShort;
  const isTonightRoute = location.pathname === '/';
  const showTonightDock =
    useTonightDock &&
    (isTonightRoute || isPlaying || playerDock === 'mini' || playerDock === 'fullscreen');
  const tonightDockMode: 'ready' | 'playing' =
    isTonightRoute && !isPlaying ? 'ready' : 'playing';

  // Keep everything outside the fullscreen player (container, main, nav, header, aside, dock, toasts) inert while open
  useLayoutEffect(() => {
    const container = pageBehindRef.current;
    if (!container) return undefined;

    const targets = new Set<HTMLElement>();
    targets.add(container);
    container
      .querySelectorAll<HTMLElement>(
        'main, nav, header, aside, section[aria-label="Tonight dock"], .y2k-tonight-dock'
      )
      .forEach((node) => targets.add(node));
    if (dawnToastRef.current) {
      targets.add(dawnToastRef.current);
    }
    if (savedUndoToastRef.current) {
      targets.add(savedUndoToastRef.current);
    }

    targets.forEach((node) => {
      node.inert = isFullscreenPlayer;
    });

    return () => {
      targets.forEach((node) => {
        node.inert = false;
      });
    };
  }, [isFullscreenPlayer, location.pathname, showTonightDock, dawnToastVisible, removedUndo]);

  // Hide legacy mini player on >= 840px (NOW PLAYING › button) AND < 840px non-short (TonightDock replaces it).
  // Landscape phones (data-short="true") keep the existing mini player & side-by-side layout untouched.
  const hideMiniBar = !isShort;
  const miniBarVisible = playerDock === 'mini' && !hideMiniBar;

  const mainBottomPad = useTonightDock
    ? showTonightDock
      ? useRail
        ? tonightDockMode === 'ready'
          ? 'pb-[200px]'
          : 'pb-[128px]'
        : tonightDockMode === 'ready'
          ? 'pb-[296px]'
          : 'pb-[216px]'
      : useRail
        ? 'pb-8'
        : 'pb-28'
    : useRail
      ? miniBarVisible
        ? 'pb-24'
        : 'pb-8 short:pb-4'
      : miniBarVisible
        ? 'pb-44'
        : 'pb-28';

  const loadInTimerLabel =
    activeTimerMin === -1
      ? 'TIMER OFF'
      : activeTimerMin === -2
        ? 'TIMER · END OF TRACK'
        : `TIMER ${formatDurationClock(
            remainingTimerSec > 0 ? remainingTimerSec : Math.max(0, activeTimerMin) * 60
          )} LEFT`;

  return (
    <div className={`y2k-shell flex ${className}`}>
      <div ref={pageBehindRef} className="flex min-h-[100dvh] min-w-0 flex-1">
        <a
          href="#main-content"
          className="still-skip-link sr-only focus:not-sr-only fixed left-3 top-3 z-[60] inline-flex min-h-[44px] items-center rounded-full px-4 font-sans text-xs font-semibold shadow-keycap"
        >
          Skip to main content
        </a>

        <NavigationRail
          isPlaying={isPlaying}
          offlineCount={offlineTracks.length}
          isLargePlus={isLargePlus}
          isShort={isShort}
          expanded={railExpanded}
          onToggleExpanded={() => setRailExpanded((prev) => !prev)}
        />

        <div className="flex min-w-0 flex-1 flex-col">
          <TopConsoleBar
            theme={theme}
            onToggleTheme={toggleTheme}
            onSelectTheme={setSpecificTheme}
            isOnline={isOnline}
            hideWordmark={useRail && railExpanded}
          />

          <main
            id="main-content"
            tabIndex={-1}
            className={`mx-auto w-full max-w-[1440px] flex-1 px-4 pt-2 transition-[padding] duration-200 focus:outline-none m3-md:px-6 m3-exp:ml-0 m3-exp:mr-auto short:pt-1 ${mainBottomPad}`}
          >
            <div key={location.pathname} className="animate-page-enter">
              <Suspense fallback={null}>
                <Routes>
                  <Route path="/" element={<ConsoleHomePage />} />
                  <Route path="/lab" element={<SleepLabPage />} />
                  <Route path="/sources" element={<SourcesPage />} />
                  <Route path="/offline" element={<OfflineVaultPage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
            </div>
          </main>
        </div>

        {showTonightDock ? (
          <TonightDock
            mode={tonightDockMode}
            showFadeVeil={isTonightRoute}
            isBookmarkOnly={isCurrentBookmark}
            isYouTubeTrack={isCurrentYouTube}
            isSpotifyFallback={isCurrentSpotifyFallback}
            hasYouTubePremium={hasYouTubePremium}
            bookmarkPlatformLabel={currentBookmarkPlatform}
            channelIndex={tonightSummary.channelIndex}
            trackTitle={tonightSummary.trackTitle}
            isPlaying={isPlaying}
            isBuffering={isBuffering}
            volume={volume}
            activeTimerMin={activeTimerMin}
            remainingTimerSec={remainingTimerSec}
            audioError={audioError}
            onOpenFullPlayer={openFullscreenPlayer}
            onOpenYouTubeBedside={() => openYouTubeBedsideNow()}
            onOpenBookmark={() => {
              if (currentTrack) openExternalBookmark(currentTrack);
            }}
            onCycleTimer={cycleDockTimer}
            onStartTonight={startTonightRitual}
            onTogglePlay={togglePlayPause}
            onStopAndClose={dismissPlayer}
            onRetryError={retryAudioError}
            onResaveError={resaveErroredTrack}
            onPlayOriginalError={playFallbackOriginal}
            onDismissError={clearAudioError}
          />
        ) : null}

        <BottomConsoleNav offlineCount={offlineTracks.length} />
      </div>

      <FloatingMediaPlayer
        dockState={playerDock}
        hideMiniBar={hideMiniBar}
        isObscured={(blindModeOpen && !isYouTubeBedside) || Boolean(activeLoadIn)}
        youtubeBedsideOpen={isYouTubeBedside}
        isShort={isShort}
        bedsideScreenMode={bedsideScreenMode}
        railExpanded={useRail && railExpanded}
        currentTrack={currentTrack}
        allTracks={allTracks}
        downloadedIds={downloadedIds}
        isPlaying={isPlaying}
        isSpotifyActive={isSpotifyActive}
        isBuffering={isBuffering}
        isOfflineCached={isCurrentOffline}
        liveRadioMeta={liveRadioMeta}
        audioError={audioError}
        elapsedSec={elapsedSec}
        volume={volume}
        warmthHz={warmthHz}
        effectiveWarmthHz={effectiveWarmthHz}
        videoAudioOnly={videoAudioOnly}
        limiterEnabled={limiterEnabled}
        acousticDescentEnabled={acousticDescentEnabled}
        voiceCrossfadeEnabled={voiceCrossfadeEnabled}
        voiceCrossfadePct={voiceCrossfadePct}
        mixerLevels={mixerLevels}
        activeTimerMin={activeTimerMin}
        remainingTimerSec={remainingTimerSec}
        currentBreathing={currentBreathing}
        breathingPhase={breathingPhase}
        onTogglePlay={togglePlayPause}
        onPrevTrack={() => stepTrack(-1, allTracks)}
        onNextTrack={() => stepTrack(1, allTracks)}
        onSwitchChannel={selectChannel}
        onExpandFullscreen={openFullscreenPlayer}
        onMinimize={minimizePlayer}
        onDismiss={dismissPlayer}
        onSeekElapsed={seekElapsed}
        onVolumeChange={handleVolumeChange}
        onWarmthChange={handleWarmthChange}
        onSelectTimer={setTimerMinutes}
        onMixerLayerChange={setMixerLevel}
        onCycleBreathing={cycleBreathing}
        onToggleVideoAudioOnly={toggleVideoAudioOnly}
        onToggleLimiter={toggleLimiter}
        onToggleAcousticDescent={toggleAcousticDescent}
        onToggleVoiceCrossfade={toggleVoiceCrossfade}
        onOpenBlindMode={openBlindMode}
        onCloseBlindMode={handleCloseBlindMode}
        youtubePolicyPaused={youtubePolicyPaused}
        youtubeSeekCommand={youtubeSeekCommand}
        onYouTubeStateChange={handleYouTubeStateChange}
        onYouTubeProgress={handleYouTubeProgress}
        onYouTubePolicyAutoPause={handleYouTubePolicyAutoPause}
        onOpenExternalBookmark={openExternalBookmark}
        onRetryError={retryAudioError}
        onResaveError={resaveErroredTrack}
        onPlayOriginalError={playFallbackOriginal}
        onDismissError={clearAudioError}
      />

      {activeLoadIn ? (
        <LoadInOverlay
          key={activeLoadIn.runId}
          runId={activeLoadIn.runId}
          media={activeLoadIn.media}
          layout={activeLoadIn.layout}
          channelLabel={activeLoadIn.channelLabel}
          trackTitle={activeLoadIn.trackTitle}
          timerLabel={loadInTimerLabel}
          showClockHandoff={openBedsideOnPlay}
          keyClickEnabled={keyClickEnabled}
          audioReady={isAudioReady}
          isOfflineErrorCandidate={!isOnline && !isCurrentOffline}
          onAudioStart={completeLoadInAudioStart}
          onDone={completeLoadInDone}
          onCancel={cancelLoadIn}
          onRetry={completeLoadInAudioStart}
        />
      ) : null}

      <BedsideBlindOverlay
        open={blindModeOpen && !isYouTubeBedside}
        skipEntranceFade={bedsideSkipFade}
        currentTrack={currentTrack}
        isPlaying={isPlaying}
        isBuffering={isBuffering}
        volume={volume}
        activeTimerMin={activeTimerMin}
        remainingTimerSec={remainingTimerSec}
        isShort={isShort}
        isExpandedPlus={isExpandedPlus}
        bedsideScreenMode={bedsideScreenMode}
        audioError={audioError}
        onTogglePlay={togglePlayPause}
        onSelectTimer={setTimerMinutes}
        onExtend15Min={extendTimer15Min}
        onVolumeChange={handleVolumeChange}
        onRetryError={retryAudioError}
        onResaveError={resaveErroredTrack}
        onPlayOriginalError={playFallbackOriginal}
        onDismissError={clearAudioError}
        onClose={handleCloseBlindMode}
        liveRadioMeta={liveRadioMeta}
        externalSession={
          externalBedsideLabel
            ? { label: externalTimer?.label ?? externalBedsideLabel, remainingSec: externalTimer?.remainingSec ?? null }
            : null
        }
        externalMediaSilent={externalBedsideLabel === 'YouTube' && externalMediaSilent}
        onSwitchToYouTubeBedside={() => {
          setExternalBedsideLabel(null);
          setExternalMediaSilent(false);
          openYouTubeBedsideNow();
        }}
      />

      {/* 5-second Undo toast when removing an offline file from a Tonight card */}
      {removedUndo ? (
        <div
          ref={savedUndoToastRef}
          role="status"
          aria-live="polite"
          data-testid="saved-undo-toast"
          className={`y2k-toast fixed left-1/2 z-50 flex max-w-[calc(100vw-24px)] -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-full px-4 py-1 text-center font-lcd text-xs font-extrabold uppercase tracking-[0.05em] sm:whitespace-nowrap ${
            showTonightDock
              ? tonightDockMode === 'ready' ||
                isCurrentBookmark ||
                isCurrentYouTube ||
                isCurrentSpotifyFallback
                ? 'bottom-[calc(262px+env(safe-area-inset-bottom))] m3-exp:bottom-6'
                : 'bottom-[calc(190px+env(safe-area-inset-bottom))] m3-exp:bottom-6'
              : 'bottom-[calc(96px+env(safe-area-inset-bottom))] m3-md:bottom-6'
          }`}
        >
          <span>Removed from Saved ·</span>
          <button
            type="button"
            onClick={undoRemoveDownload}
            className="min-h-[44px] cursor-pointer px-2 font-extrabold underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
          >
            Undo
          </button>
        </div>
      ) : null}

      {/* Appendix A5: Dawn alarm reminder toast */}
      {dawnToastVisible ? (
        <div
          ref={dawnToastRef}
          role="status"
          aria-live="polite"
          className="y2k-toast fixed bottom-[calc(96px+env(safe-area-inset-bottom))] left-1/2 z-50 -translate-x-1/2 rounded-full px-4 py-2.5 text-center font-lcd text-xs font-extrabold uppercase tracking-[0.05em] m3-md:bottom-6"
        >
          Dawn alarm needs STILL open on screen.
        </div>
      ) : null}

      <FirstRunOnboarding
        open={onboardingOpen}
        onChoosePreference={handleChooseOnboarding}
      />
    </div>
  );
};

interface AppProps {
  readonly className?: string;
}

class StillErrorBoundary extends React.Component<
  { readonly children: React.ReactNode },
  { readonly hasError: boolean; readonly message: string }
> {
  constructor(props: { readonly children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown) {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'Something went wrong in STILL.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="y2k-shell flex min-h-[100dvh] items-center justify-center p-6">
          <div className="y2k-card max-w-md space-y-3 p-6 text-center">
            <h1 className="y2k-heading text-lg">Playback screen recovered</h1>
            <p className="y2k-text-secondary text-xs sm:text-sm">{this.state.message}</p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.assign(import.meta.env.BASE_URL);
              }}
              className="y2k-start-btn mx-auto flex !h-12 cursor-pointer items-center justify-center px-6 text-sm font-semibold"
            >
              Return to Tonight
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export const App: React.FC<AppProps> = ({ className = '' }) => {
  const routerBasename =
    import.meta.env.BASE_URL === '/'
      ? undefined
      : import.meta.env.BASE_URL.replace(/\/+$/, '');

  return (
    <StillErrorBoundary>
      <BrowserRouter basename={routerBasename}>
        <SleepAppProvider>
          <AppShell className={className} />
        </SleepAppProvider>
      </BrowserRouter>
    </StillErrorBoundary>
  );
};

export default App;
