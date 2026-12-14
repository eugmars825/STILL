import React, { useMemo } from 'react';
import { ChannelPresetCard } from '../components/ChannelPresetCard';
import { MorningUnsealCard } from '../components/MorningUnsealCard';
import { TonightRitualDeck } from '../components/TonightRitualDeck';
import { useSleepApp } from '../context/SleepAppContext';
import { UI_COPY } from '../data/mockData';
import {
  getBookmarkPlatformLabel,
  isBookmarkOnlyTrack,
  isGroupedBookmarkTrack,
  isSpotifyBookmarkTrack,
  isYouTubeBookmarkTrack,
} from '../utils/bookmarks';
import { getSpotifyPlaybackMode } from '../utils/spotifyApi';
import { FeaturedYouTubeSection } from '../components/FeaturedYouTubeSection';
import { featuredMood, isFeaturedYouTubeTrack } from '../data/featuredYouTube';
import { useDeadFeaturedYouTube } from '../hooks/useFeaturedYouTube';

interface ConsoleHomePageProps {
  readonly className?: string;
}

export const ConsoleHomePage: React.FC<ConsoleHomePageProps> = ({ className = '' }) => {
  const {
    isShort,
    isExpandedPlus,
    theme,
    allTracks,
    offlineMode,
    currentTrack,
    isPlaying,
    isBuffering,
    downloadedIds,
    downloadProgress,
    activeTimerMin,
    remainingTimerSec,
    volume,
    tonightSummary,
    recipes,
    audioError,
    parkedThoughts,
    thoughtsSealed,
    morningDismissed,
    selectChannel,
    startTonightRitual,
    openExternalBookmark,
    openFullscreenPlayer,
    hasYouTubePremium,
    openYouTubeBedsideNow,
    applyRecipe,
    setTimerMinutes,
    handleVolumeChange,
    retryAudioError,
    resaveErroredTrack,
    playFallbackOriginal,
    clearAudioError,
    downloadTrack,
    removeDownload,
    removeThought,
    toggleSeal,
    clearThoughts,
    dismissMorningUnseal,
  } = useSleepApp();

  const consoleTracks = useMemo(
    () =>
      allTracks.filter((track) => {
        if (offlineMode && !track.isUserFile && !downloadedIds.includes(track.id)) return false;
        return true;
      }),
    [allTracks, offlineMode, downloadedIds]
  );

  const playableChannels = useMemo(
    () => consoleTracks.filter((track) => !isGroupedBookmarkTrack(track)),
    [consoleTracks]
  );

  const bookmarkChannels = useMemo(
    () => consoleTracks.filter((track) => isGroupedBookmarkTrack(track) && !isFeaturedYouTubeTrack(track)),
    [consoleTracks]
  );

  // Built-in YouTube picks: Lofi Girl in Lightly, sleep music in Nightly. Dead links are hidden.
  const deadFeatured = useDeadFeaturedYouTube();
  const isLightly = theme === 'light';
  const featuredForMode = useMemo(
    () =>
      offlineMode
        ? []
        : consoleTracks.filter(
            (track) =>
              isFeaturedYouTubeTrack(track) &&
              !deadFeatured.has(track.id) &&
              featuredMood(track.id) === (isLightly ? 'lightly' : 'nightly')
          ),
    [consoleTracks, deadFeatured, isLightly, offlineMode]
  );

  const handleTonightRemoveDownload = (trackId: string) => {
    removeDownload(trackId, { allowUndo: true });
  };

  const isCurrentBookmark = isBookmarkOnlyTrack(currentTrack);
  const isCurrentYouTube = isYouTubeBookmarkTrack(currentTrack);
  const isCurrentSpotifyFallback =
    isSpotifyBookmarkTrack(currentTrack) && !getSpotifyPlaybackMode().canControlInApp;
  const currentBookmarkPlatform = currentTrack
    ? getBookmarkPlatformLabel(currentTrack.source)
    : 'YouTube';

  const isTwoPane = isExpandedPlus || isShort;
  const isTallDesktopPane = isExpandedPlus && !isShort;
  const useTonightDock = !isExpandedPlus && !isShort;
  const featuredRecipes = recipes.slice(0, 3);

  // TONIGHT-DOCK.md: below 840px wide (non-landscape), channels come first and TonightDock sits at the bottom
  if (useTonightDock) {
    return (
      <div className={`mx-auto w-full max-w-[720px] space-y-5 ${className}`}>
        {theme === 'light' && parkedThoughts.length > 0 && !morningDismissed ? (
          <MorningUnsealCard
            parkedThoughts={parkedThoughts}
            thoughtsSealed={thoughtsSealed}
            onUnseal={toggleSeal}
            onCompleteThought={removeThought}
            onClearAll={clearThoughts}
            onDismissForNow={dismissMorningUnseal}
          />
        ) : null}

        <section aria-label="Sleep Audio Channels" className="w-full">
          <div className="mb-3 mt-1 flex items-baseline justify-between px-1">
            <h1 className="y2k-heading text-[24px] leading-tight">Tonight</h1>
            <span className="y2k-text-secondary text-[13px]">
              {playableChannels.length} sounds
            </span>
          </div>

          {playableChannels.length === 0 ? (
            <div className="y2k-card-sm p-8 text-center">
              <p className="y2k-text-secondary text-sm">{UI_COPY.emptyRackMessage}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-[10px] m3-md:grid-cols-2 m3-md:gap-3">
              {playableChannels.map((track) => (
                <ChannelPresetCard
                  key={track.id}
                  track={track}
                  compactDockMode
                  isActive={currentTrack?.id === track.id}
                  isPlaying={isPlaying}
                  isDownloaded={downloadedIds.includes(track.id)}
                  downloadProgress={downloadProgress[track.id]}
                  onSelectChannel={selectChannel}
                  onActivateSelected={startTonightRitual}
                  onDownload={downloadTrack}
                  onRemoveDownload={handleTonightRemoveDownload}
                />
              ))}
            </div>
          )}
        </section>

        <FeaturedYouTubeSection
          tracks={featuredForMode}
          isLightly={isLightly}
          currentTrackId={currentTrack?.id}
          layout="compact"
          onSelectChannel={selectChannel}
          onDownload={downloadTrack}
          onRemoveDownload={handleTonightRemoveDownload}
        />

        {bookmarkChannels.length > 0 ? (
          <section aria-label="Bookmarks" className="w-full">
            <div className="mb-2.5 flex items-baseline justify-between px-1">
              <h2 className="y2k-heading text-[16px]">Bookmarks</h2>
              <span className="y2k-text-secondary text-[13px]">{bookmarkChannels.length}</span>
            </div>

            <div className="grid grid-cols-1 gap-[10px] m3-md:grid-cols-2 m3-md:gap-3">
              {bookmarkChannels.map((track) => (
                <ChannelPresetCard
                  key={track.id}
                  track={track}
                  compactDockMode
                  isActive={currentTrack?.id === track.id}
                  isPlaying={false}
                  isDownloaded={false}
                  onSelectChannel={selectChannel}
                  onDownload={downloadTrack}
                  onRemoveDownload={handleTonightRemoveDownload}
                />
              ))}
            </div>
          </section>
        ) : null}
      </div>
    );
  }

  return (
    <div
      className={`w-full ${
        isTwoPane ? 'flex items-start gap-4 m3-exp:gap-6' : 'space-y-5'
      } ${className}`}
    >
      {/* Left Supporting Pane (sticky 400px & vertically centred on Expanded+, 340px on landscape phones; max-w 720px centered on Medium) */}
      <div
        className={
          isTallDesktopPane
            ? 'sticky top-[84px] flex min-h-[calc(100dvh-108px)] w-[400px] flex-none flex-col justify-center'
            : isTwoPane
              ? 'sticky top-[84px] w-[340px] flex-none space-y-4 m3-exp:w-[400px] short:top-[68px] short:max-h-[calc(100dvh-76px)] short:overflow-y-auto short:space-y-2.5 no-scrollbar'
              : 'mx-auto w-full max-w-[720px] space-y-4'
        }
      >
        <div
          className={
            isTallDesktopPane ? 'my-auto w-full space-y-4' : 'space-y-4 short:space-y-2.5'
          }
        >
          {theme === 'light' && parkedThoughts.length > 0 && !morningDismissed ? (
            <MorningUnsealCard
              parkedThoughts={parkedThoughts}
              thoughtsSealed={thoughtsSealed}
              onUnseal={toggleSeal}
              onCompleteThought={removeThought}
              onClearAll={clearThoughts}
              onDismissForNow={dismissMorningUnseal}
            />
          ) : null}

          <div className="space-y-3 short:space-y-1.5">
            <h1 className="y2k-heading px-1 text-[26px] leading-tight short:text-[20px]">
              Tonight
            </h1>

            {/* Orbit ellipse clipped cleanly behind the whole card (never pokes out at LCD edges) */}
            <div className="relative">
              <svg
                viewBox="0 0 420 200"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="y2k-orbit pointer-events-none absolute inset-x-4 -inset-y-2 -z-10 h-[calc(100%+1rem)] w-[calc(100%-2rem)]"
              >
                <ellipse cx="210" cy="100" rx="198" ry="86" fill="none" strokeWidth="1.2" />
              </svg>

              <TonightRitualDeck
                isPlaying={isPlaying}
                isBookmarkOnly={isCurrentBookmark}
                isYouTubeTrack={isCurrentYouTube}
                isSpotifyFallback={isCurrentSpotifyFallback}
                bookmarkPlatformLabel={currentBookmarkPlatform}
                isBuffering={isBuffering}
                tonightSummary={tonightSummary}
                activeTimerMin={activeTimerMin}
                remainingTimerSec={remainingTimerSec}
                volume={volume}
                hasLoadedTrack={Boolean(currentTrack)}
                audioError={audioError}
                onStartTonight={startTonightRitual}
                onOpenBookmark={() => {
                  if (currentTrack) openExternalBookmark(currentTrack);
                }}
                onSelectTimer={setTimerMinutes}
                onVolumeChange={handleVolumeChange}
                onOpenFullPlayer={openFullscreenPlayer}
                hasYouTubePremium={hasYouTubePremium}
                onOpenYouTubeBedside={() => openYouTubeBedsideNow()}
                onRetryError={retryAudioError}
                onResaveError={resaveErroredTrack}
                onPlayOriginalError={playFallbackOriginal}
                onDismissError={clearAudioError}
              />
            </div>
          </div>

          {/* Optional compact Bedtime recipes card on tall >= 840x900 screens */}
          {featuredRecipes.length > 0 ? (
            <section
              aria-label="Bedtime recipes"
              className="y2k-tall-recipes y2k-card-sm space-y-2.5 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="y2k-heading text-xs uppercase tracking-wider">Bedtime recipes</h2>
                <span className="y2k-chip-idle">{tonightSummary.recipeLabel}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {featuredRecipes.map((recipe) => {
                  const isActiveRecipe = tonightSummary.recipeLabel === recipe.name;
                  return (
                    <button
                      key={recipe.id}
                      type="button"
                      aria-pressed={isActiveRecipe}
                      onClick={() => applyRecipe(recipe)}
                      className={`min-h-[44px] cursor-pointer rounded-full px-3.5 text-xs font-semibold transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber ${
                        isActiveRecipe
                          ? 'y2k-action-btn !min-h-[44px]'
                          : 'y2k-action-muted !min-h-[44px]'
                      }`}
                    >
                      {recipe.name}
                    </button>
                  );
                })}
              </div>
            </section>
          ) : null}
        </div>
      </div>

      {/* Right Pane (Channels CD Jewel Cases: 1 col Compact, 2 cols Medium/Expanded, 3 cols Large/XL) */}
      <div className={`min-w-0 flex-1 space-y-6 ${isTwoPane ? 'pt-0.5' : 'pt-1'}`}>
        <section aria-label="Sleep Audio Channels" className="space-y-3">
          <div className="flex items-baseline justify-between px-1.5">
            <h2 className="y2k-heading text-[16px]">Channels</h2>
            <span className="y2k-text-secondary text-[13px]">
              {playableChannels.length} sounds
            </span>
          </div>

          {playableChannels.length === 0 ? (
            <div className="y2k-card-sm p-8 text-center">
              <p className="y2k-text-secondary text-sm">{UI_COPY.emptyRackMessage}</p>
            </div>
          ) : (
            <div className="y2k-channels-grid">
              {playableChannels.map((track) => (
                <ChannelPresetCard
                  key={track.id}
                  track={track}
                  isActive={currentTrack?.id === track.id}
                  isPlaying={isPlaying}
                  isDownloaded={downloadedIds.includes(track.id)}
                  downloadProgress={downloadProgress[track.id]}
                  onSelectChannel={selectChannel}
                  onDownload={downloadTrack}
                  onRemoveDownload={handleTonightRemoveDownload}
                />
              ))}
            </div>
          )}
        </section>

        <FeaturedYouTubeSection
          tracks={featuredForMode}
          isLightly={isLightly}
          currentTrackId={currentTrack?.id}
          layout="grid"
          onSelectChannel={selectChannel}
          onDownload={downloadTrack}
          onRemoveDownload={handleTonightRemoveDownload}
        />

        {bookmarkChannels.length > 0 ? (
          <section aria-label="Bookmarks" className="space-y-3">
            <div className="flex items-baseline justify-between px-1.5">
              <h2 className="y2k-heading text-[16px]">Bookmarks</h2>
              <span className="y2k-text-secondary text-[13px]">{bookmarkChannels.length}</span>
            </div>

            <div className="y2k-channels-grid">
              {bookmarkChannels.map((track) => (
                <ChannelPresetCard
                  key={track.id}
                  track={track}
                  isActive={currentTrack?.id === track.id}
                  isPlaying={false}
                  isDownloaded={false}
                  onSelectChannel={selectChannel}
                  onDownload={downloadTrack}
                  onRemoveDownload={handleTonightRemoveDownload}
                />
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
};

export default ConsoleHomePage;
