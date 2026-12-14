import React, { useState } from 'react';
import { Check, ExternalLink, Pencil, Play, Plus, Trash2, X } from 'lucide-react';
import { ServiceLogo } from '../components/ServiceLogo';
import { SourceBayCard } from '../components/SourceBayCard';
import { UrlImportDeck } from '../components/UrlImportDeck';
import { UserAudioImportDeck } from '../components/UserAudioImportDeck';
import { useSleepApp } from '../context/SleepAppContext';
import { CATEGORY_LABELS, PLATFORM_LABELS, UI_COPY } from '../data/mockData';
import { isRadioStreamTrack } from '../utils/bookmarks';
import { openExternalLink } from '../utils/nativePlatform';
import type { SleepTrack } from '../types/sleep';

function formatFileMeta(durationSec: number, sizeMb: number): string {
  const totalMin = Math.max(1, Math.round(durationSec / 60));
  const time = totalMin >= 60 ? `${Math.floor(totalMin / 60)} h ${totalMin % 60} min` : `${totalMin} min`;
  return `${time} · ${sizeMb.toFixed(1)} MB · On this device`;
}

interface SourcesPageProps {
  readonly className?: string;
}

export const SourcesPage: React.FC<SourcesPageProps> = ({ className = '' }) => {
  const {
    platforms,
    customTracks,
    spotifyProfile,
    spotifyPlaylists,
    spotifyAuthStatus,
    spotifyAuthError,
    spotifyLoadingPlaylists,
    beginSpotifyOAuth,
    refreshSpotifyPlaylists,
    importSpotifyPlaylist,
    disconnectPlatform,
    importExternalTrack,
    selectAndPlayTrack,
    renameCustomTrack,
    removeCustomTrack,
    importUserAudioFiles,
  } = useSleepApp();

  const [editingTrackId, setEditingTrackId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState<string>('');

  const handleStartRename = (trackId: string, currentTitle: string) => {
    setEditingTrackId(trackId);
    setEditingTitle(currentTitle);
  };

  const handleCancelRename = () => {
    setEditingTrackId(null);
    setEditingTitle('');
  };

  const handleSaveRename = (trackId: string) => {
    const trimmed = editingTitle.trim();
    if (trimmed) {
      renameCustomTrack(trackId, trimmed);
    }
    setEditingTrackId(null);
    setEditingTitle('');
  };

  const bookmarkTracks = customTracks.filter((t) => !t.isUserFile);
  const userFiles = customTracks.filter((t) => t.isUserFile);

  const renderSavedRow = (track: SleepTrack) => {
              const isEditing = editingTrackId === track.id;

              return (
                <article key={track.id} className="y2k-card-sm space-y-3 p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span className="y2k-tray y2k-text-primary flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
                        <ServiceLogo source={track.source} className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="y2k-text-primary line-clamp-2 text-[15px] font-semibold">
                          {track.title}
                        </p>
                        <p className="y2k-text-secondary text-xs tabular-nums">
                          {track.isUserFile
                            ? `${CATEGORY_LABELS[track.category]} · ${formatFileMeta(track.durationSec, track.fileSizeMb)}`
                            : `${PLATFORM_LABELS[track.source]} · ${CATEGORY_LABELS[track.category]}`}
                        </p>
                      </div>
                    </div>

                    {!isEditing ? (
                      <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                        {track.isUserFile ? null : isRadioStreamTrack(track) ? (
                          <button
                            type="button"
                            onClick={() => selectAndPlayTrack(track)}
                            aria-label={`Play ${track.title} in STILL`}
                            className="y2k-action-btn inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 px-4 text-xs font-semibold"
                          >
                            <Play className="h-3.5 w-3.5" />
                            <span>Play</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openExternalLink(track.externalUrl)}
                            aria-label={`Open ${track.title} in ${PLATFORM_LABELS[track.source]}`}
                            className="y2k-action-btn inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 px-4 text-xs font-semibold"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            <span>Open</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleStartRename(track.id, track.title)}
                          aria-label={`Rename ${track.isUserFile ? 'audio file' : 'bookmark'} ${track.title}`}
                          className="y2k-action-muted inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 px-3.5 text-xs font-semibold"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Rename</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            if (editingTrackId === track.id) handleCancelRename();
                            removeCustomTrack(track.id);
                          }}
                          aria-label={`Remove ${track.isUserFile ? 'audio file' : 'bookmark'} ${track.title}`}
                          className="y2k-action-muted inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 px-3.5 text-xs font-semibold"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Remove</span>
                        </button>
                      </div>
                    ) : null}
                  </div>

                  {isEditing ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleSaveRename(track.id);
                      }}
                      className="flex flex-wrap items-center gap-2"
                    >
                      <input
                        type="text"
                        value={editingTitle}
                        onChange={(e) => setEditingTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            e.preventDefault();
                            handleCancelRename();
                          }
                        }}
                        aria-label={`Rename ${track.title}`}
                        autoFocus
                        className="y2k-tray y2k-text-primary min-h-[48px] min-w-[180px] flex-1 rounded-2xl px-4 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
                      />
                      <button
                        type="submit"
                        disabled={!editingTitle.trim()}
                        className="y2k-start-btn inline-flex !h-12 cursor-pointer items-center gap-1.5 px-4 !text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Save</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleCancelRename}
                        aria-label="Cancel rename"
                        className="y2k-action-muted inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 px-3.5 text-xs font-semibold"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Cancel</span>
                      </button>
                    </form>
                  ) : null}
                </article>
              );
  };

  return (
    <div className={`w-full space-y-5 ${className}`}>
      <header className="max-w-prose space-y-1 px-1">
        <h1 className="y2k-heading text-[26px] leading-tight">{UI_COPY.sourcesTitle}</h1>
        <p className="y2k-text-secondary text-sm">{UI_COPY.sourcesSubtitle}</p>
      </header>

      {!spotifyProfile ? (
        <section className="y2k-card-sm max-w-[720px] p-4 sm:p-5">
          <p className="y2k-heading text-sm">Built-in &amp; external audio sources</p>
          <p className="y2k-text-secondary mt-1 text-xs sm:text-sm">
            STILL includes 12 built-in sleep tracks, your imported audio files, and 24/7 live radio streams (including FastCast4U) that keep playing with your screen locked. YouTube links play visibly in Full Player, Apple Music opens in Apple Music, and Spotify uses Connect or Open in Spotify.
          </p>
        </section>
      ) : null}

      {/* Account cards: 1 column below 840px, 3 columns at Expanded+ */}
      <section
        aria-label="External Music Services"
        className="grid grid-cols-1 gap-4 m3-exp:grid-cols-3"
      >
        {platforms.map((platform) => (
          <SourceBayCard
            key={platform.id}
            platform={platform}
            onDisconnect={disconnectPlatform}
            spotifyProfile={spotifyProfile}
            spotifyAuthStatus={spotifyAuthStatus}
            spotifyAuthError={spotifyAuthError}
            spotifyLoadingPlaylists={spotifyLoadingPlaylists}
            onSignInSpotify={beginSpotifyOAuth}
            onRefreshSpotifyPlaylists={refreshSpotifyPlaylists}
          />
        ))}
      </section>

      {/* Your own audio files — play inside STILL, offline */}
      <div className="w-full max-w-[640px]">
        <UserAudioImportDeck onImportFiles={importUserAudioFiles} />
      </div>

      {userFiles.length > 0 ? (
        <section aria-label="Your audio files" className="max-w-[720px] space-y-3">
          <div className="flex items-baseline justify-between px-1">
            <h2 className="y2k-heading text-base">Your audio files</h2>
            <span className="y2k-chip-idle">{userFiles.length}</span>
          </div>
          <div className="space-y-2.5">{userFiles.map(renderSavedRow)}</div>
        </section>
      ) : null}

      {/* Single Add a link form — max 640px */}
      <div className="w-full max-w-[640px]">
        <UrlImportDeck onImportTrack={importExternalTrack} />
      </div>

      {/* Synced Spotify playlists when logged in */}
      {spotifyProfile && spotifyPlaylists.length > 0 ? (
        <section aria-label="Your Spotify Playlists" className="max-w-[720px] space-y-3">
          <div className="flex items-baseline justify-between px-1">
            <h2 className="y2k-heading text-base">Your Spotify playlists</h2>
            <span className="y2k-chip">{spotifyPlaylists.length}</span>
          </div>

          <div className="space-y-2.5">
            {spotifyPlaylists.map((playlist) => {
              const alreadyAdded = customTracks.some(
                (t) =>
                  t.source === 'spotify' &&
                  (t.externalUrl === playlist.externalUrl || t.externalUrl === playlist.uri)
              );

              return (
                <article
                  key={playlist.id}
                  className="y2k-card-sm flex flex-wrap items-center justify-between gap-3 p-4"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="y2k-tray y2k-text-primary flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
                      <ServiceLogo source="spotify" className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="y2k-text-primary line-clamp-1 text-[15px] font-semibold">
                        {playlist.name}
                      </p>
                      <p className="y2k-text-secondary text-xs">
                        {playlist.ownerName} · {playlist.trackCount} tracks
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={alreadyAdded}
                    onClick={() => importSpotifyPlaylist(playlist)}
                    className={`${
                      alreadyAdded ? 'y2k-action-muted' : 'y2k-action-btn'
                    } inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 px-4 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45`}
                  >
                    {alreadyAdded ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>Added</span>
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add channel</span>
                      </>
                    )}
                  </button>
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      <section aria-label="Saved Radio Streams and External Bookmarks" className="max-w-[720px] space-y-3">
        <div className="flex items-baseline justify-between px-1">
          <h2 className="y2k-heading text-base">Your radio streams &amp; links</h2>
          <span className="y2k-chip-idle">{bookmarkTracks.length}</span>
        </div>

        {bookmarkTracks.length === 0 ? (
          <div className="y2k-card-sm p-6 text-center">
            <p className="y2k-text-secondary text-sm">
              No radio streams or bookmarks saved yet. Any links you add above appear here and on Tonight.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {bookmarkTracks.map(renderSavedRow)}
          </div>
        )}
      </section>
    </div>
  );
};

export default SourcesPage;
