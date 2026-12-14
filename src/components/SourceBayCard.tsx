import React from 'react';
import { ExternalLink, RefreshCw, Unlink } from 'lucide-react';
import type { PlatformAccount, PlatformSource, SpotifyProfile } from '../types/sleep';
import type { SpotifyAuthStatus } from '../hooks/useSourceConnections';
import { getSpotifyPlaybackMode, getStoredSpotifyClientId } from '../utils/spotifyApi';
import { ServiceLogo } from './ServiceLogo';

interface SourceBayCardProps {
  readonly platform: PlatformAccount;
  readonly onDisconnect: (id: PlatformSource) => void;
  readonly spotifyProfile?: SpotifyProfile | null;
  readonly spotifyAuthStatus?: SpotifyAuthStatus;
  readonly spotifyAuthError?: string | null;
  readonly spotifyLoadingPlaylists?: boolean;
  readonly onSignInSpotify?: () => void;
  readonly onRefreshSpotifyPlaylists?: () => void;
}

export const SourceBayCard: React.FC<SourceBayCardProps> = ({
  platform,
  onDisconnect,
  spotifyProfile = null,
  spotifyAuthStatus = 'idle',
  spotifyAuthError = null,
  spotifyLoadingPlaylists = false,
  onSignInSpotify,
  onRefreshSpotifyPlaylists,
}) => {
  if (platform.id === 'spotify') {
    const isConnected = Boolean(platform.connected && spotifyProfile);
    const isBusy =
      spotifyAuthStatus === 'authorizing' || spotifyAuthStatus === 'exchanging';
    const isPremium = spotifyProfile?.product === 'premium';
    const hasClientId = Boolean(getStoredSpotifyClientId());
    const modeInfo = getSpotifyPlaybackMode();

    return (
      <article className="y2k-card-sm flex flex-col justify-between p-4 sm:p-5">
        <div>
          <div className="flex items-center gap-3 pb-3">
            <span className="y2k-tray y2k-text-primary flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
              <ServiceLogo source="spotify" className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="y2k-heading truncate text-base">{platform.name}</h3>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <span className={isConnected || modeInfo.canControlInApp ? 'y2k-chip' : 'y2k-chip-idle'}>
                  {modeInfo.badge}
                </span>
                {isConnected && spotifyProfile ? (
                  <span className={isPremium ? 'y2k-chip' : 'y2k-chip-idle'}>
                    {isPremium ? 'PREMIUM' : 'FREE'}
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <ul className="mt-2 space-y-1.5">
            {platform.capabilities.map((cap) => (
              <li
                key={cap}
                className="y2k-text-secondary flex items-center gap-2 text-xs sm:text-sm"
              >
                <span className="h-1 w-1 shrink-0 rounded-full bg-current opacity-60" />
                <span>{cap}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-4 space-y-2.5 pt-2">
          {isConnected && spotifyProfile ? (
            <div className="space-y-2.5">
              <div className="y2k-tray flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-xs">
                <span className="y2k-text-primary truncate font-semibold">
                  @{spotifyProfile.displayName}
                </span>
                <span className="y2k-text-secondary shrink-0">
                  {platform.syncedCount} saved links
                </span>
              </div>

              <p className="y2k-text-secondary text-xs">
                Active mode: <span className="y2k-text-primary font-semibold">{modeInfo.label}</span>
              </p>

              {!isPremium ? (
                <p className="y2k-accent-text text-xs font-semibold">
                  Spotify API playback requires a Spotify Premium account. Links fall back to Open in Spotify.
                </p>
              ) : null}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={spotifyLoadingPlaylists}
                  onClick={() => onRefreshSpotifyPlaylists?.()}
                  className="y2k-action-btn inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-1.5 px-3 text-xs font-semibold disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${spotifyLoadingPlaylists ? 'animate-spin' : ''}`}
                  />
                  <span>{spotifyLoadingPlaylists ? 'Syncing…' : 'Sync playlists'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onDisconnect('spotify')}
                  className="y2k-action-muted inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-1.5 px-3 text-xs font-semibold"
                >
                  <Unlink className="h-3.5 w-3.5" />
                  <span>Disconnect</span>
                </button>
              </div>
            </div>
          ) : hasClientId ? (
            <div className="space-y-2.5">
              {spotifyAuthError ? (
                <p role="alert" className="y2k-accent-text text-xs font-semibold">
                  {spotifyAuthError}
                </p>
              ) : null}

              <button
                type="button"
                disabled={isBusy}
                onClick={() => onSignInSpotify?.()}
                className="y2k-action-btn flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 px-3 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>
                  {spotifyAuthStatus === 'exchanging'
                    ? 'Connecting Spotify…'
                    : spotifyAuthStatus === 'authorizing'
                      ? 'Opening Spotify…'
                      : 'Sign in with Spotify'}
                </span>
              </button>

              <p className="y2k-text-secondary text-xs">
                Requires Spotify Premium for in-app playback, or opens links in Spotify.
              </p>
            </div>
          ) : (
            <div className="y2k-tray rounded-2xl px-3.5 py-3 text-xs leading-relaxed">
              <p className="y2k-text-primary font-semibold">
                Active mode: Open in Spotify
              </p>
              <p className="y2k-text-secondary mt-1">
                {modeInfo.detail}
              </p>
            </div>
          )}
        </div>
      </article>
    );
  }

  return (
    <article className="y2k-card-sm flex flex-col justify-between p-4 sm:p-5">
      <div>
        <div className="flex items-center gap-3 pb-3">
          <span className="y2k-tray y2k-text-primary flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
            <ServiceLogo source={platform.id} className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="y2k-heading truncate text-base">{platform.name}</h3>
            <div className="mt-1">
              <span className={platform.id === 'youtube' ? 'y2k-chip' : 'y2k-chip-idle'}>
                {platform.id === 'youtube' ? 'IN-APP VIDEO' : 'BOOKMARKS'}
              </span>
            </div>
          </div>
        </div>

        <ul className="mt-2 space-y-1.5">
          {platform.capabilities.map((cap) => (
            <li
              key={cap}
              className="y2k-text-secondary flex items-center gap-2 text-xs sm:text-sm"
            >
              <span className="h-1 w-1 shrink-0 rounded-full bg-current opacity-60" />
              <span>{cap}</span>
            </li>
          ))}
        </ul>
      </div>

      <p className="y2k-text-secondary mt-5 pt-2 text-xs leading-relaxed">
        {platform.id === 'youtube'
          ? 'YouTube links play inside STILL Full Player while visible on screen, with sleep timer pause and Open in YouTube.'
          : 'Apple Music links save as bookmarks below and open in Apple Music.'}
      </p>
    </article>
  );
};

export default SourceBayCard;
