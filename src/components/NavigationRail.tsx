import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Download, Menu, Moon, Radio, Settings, Sparkles } from 'lucide-react';
import { APP_BRAND, NAV_ITEMS } from '../data/mockData';
import { sleepAudioEngine } from '../utils/audioEngine';
import { StillAppIcon } from './StillAppIcon';

interface NavigationRailProps {
  readonly isPlaying: boolean;
  readonly offlineCount: number;
  readonly isLargePlus?: boolean;
  readonly isShort?: boolean;
  readonly expanded?: boolean;
  readonly onToggleExpanded?: () => void;
}

export const NavigationRail: React.FC<NavigationRailProps> = ({
  isPlaying,
  offlineCount,
  isLargePlus = false,
  isShort = false,
  expanded: controlledExpanded,
  onToggleExpanded,
}) => {
  const [internalExpanded, setInternalExpanded] = useState<boolean>(() => isLargePlus && !isShort);
  const location = useLocation();

  useEffect(() => {
    if (controlledExpanded === undefined) {
      setInternalExpanded(isLargePlus && !isShort);
    }
  }, [isLargePlus, isShort, controlledExpanded]);

  const expanded = controlledExpanded ?? internalExpanded;

  const handleToggleRail = () => {
    sleepAudioEngine.playMechanicalClick('normal');
    if (onToggleExpanded) {
      onToggleExpanded();
    } else {
      setInternalExpanded((prev) => !prev);
    }
  };

  return (
    <aside
      aria-label="Adaptive Navigation Rail"
      data-rail-expanded={String(expanded)}
      className={`y2k-nav-rail no-scrollbar sticky top-0 hidden h-[100dvh] shrink-0 flex-col justify-start overflow-y-auto py-3 transition-[width] duration-200 m3-md:flex short:flex short:py-1.5 ${
        expanded
          ? 'w-[220px] items-stretch px-3'
          : 'w-[80px] items-center px-1.5'
      }`}
    >
      <div
        className={`flex flex-col gap-3 short:gap-1 ${
          expanded ? 'items-stretch' : 'items-center'
        }`}
      >
        {/* Top Logo + Hamburger Toggle */}
        <div
          className={`flex items-center ${
            expanded
              ? 'justify-between gap-2 px-1'
              : 'flex-col gap-1.5 short:gap-0.5'
          }`}
        >
          <Link
            to="/"
            onClick={() => sleepAudioEngine.playMechanicalClick('normal')}
            className="inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-2.5 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
            title="Go to Tonight"
          >
            <StillAppIcon size="sm" />
            {expanded ? (
              <span className="y2k-wordmark relative text-lg leading-none">
                {APP_BRAND.wordmark}
                <svg
                  width="9"
                  height="9"
                  viewBox="0 0 10 10"
                  aria-hidden="true"
                  className="y2k-sparkle pointer-events-none absolute -right-[11px] -top-[4px]"
                >
                  <path d="M5 0 L6 4 L10 5 L6 6 L5 10 L4 6 L0 5 L4 4 Z" />
                </svg>
              </span>
            ) : null}
          </Link>

          <button
            type="button"
            onClick={handleToggleRail}
            aria-label={expanded ? 'Collapse navigation rail' : 'Expand navigation rail'}
            aria-expanded={expanded}
            className="y2k-tile y2k-text-primary flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
          >
            <Menu className="h-[18px] w-[18px]" />
          </button>
        </div>

        {/* 5 Destinations grouped near top */}
        <nav aria-label="Rail Destinations" className="flex flex-col gap-1.5 short:gap-0.5">
          {NAV_ITEMS.map((item) => {
            const isActive = location.pathname === item.path;
            const Icon =
              item.path === '/'
                ? Moon
                : item.path === '/lab'
                  ? Sparkles
                  : item.path === '/sources'
                    ? Radio
                    : item.path === '/offline'
                      ? Download
                      : Settings;

            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => sleepAudioEngine.playMechanicalClick('normal')}
                className={`group flex min-h-[48px] min-w-[48px] items-center rounded-2xl transition-all duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber ${
                  expanded
                    ? `gap-3 px-3 py-2 ${
                        isActive
                          ? 'y2k-nav-pill-active font-semibold'
                          : 'y2k-text-secondary hover:y2k-text-primary'
                      }`
                    : `flex-col justify-center gap-0.5 py-1 ${
                        isActive ? 'y2k-accent-text font-semibold' : 'y2k-text-secondary'
                      }`
                }`}
              >
                <span
                  className={`relative flex shrink-0 items-center justify-center rounded-[12px] transition-all duration-200 ${
                    expanded
                      ? 'h-8 w-8'
                      : `h-[28px] w-[46px] ${isActive ? 'y2k-nav-pill-active' : ''}`
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" strokeWidth={2} />
                  {!expanded && item.path === '/offline' && offlineCount > 0 ? (
                    <span className="y2k-chip-idle absolute -right-1 -top-1 !h-4 !px-1 !text-[9px]">
                      {offlineCount}
                    </span>
                  ) : null}
                </span>

                <span
                  className={`whitespace-nowrap leading-none ${
                    expanded ? 'text-sm' : 'text-[10px]'
                  }`}
                >
                  {item.label}
                </span>

                {expanded && item.path === '/offline' && offlineCount > 0 ? (
                  <span className="y2k-chip ml-auto shrink-0">{offlineCount}</span>
                ) : null}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Subtle status chip below items (hidden in short landscape height so 5 items never clip) */}
      <div
        className={`mt-auto flex pt-4 short:hidden ${
          expanded ? 'items-center justify-between px-1' : 'justify-center'
        }`}
      >
        <span className={isPlaying ? 'y2k-chip' : 'y2k-chip-idle'}>
          {expanded ? (isPlaying ? 'PLAYING' : 'READY') : isPlaying ? 'ON' : 'STBY'}
        </span>
      </div>
    </aside>
  );
};

export default NavigationRail;
