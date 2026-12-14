import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Download, Moon, Radio, Settings, Sparkles } from 'lucide-react';
import { NAV_ITEMS } from '../data/mockData';
import { sleepAudioEngine } from '../utils/audioEngine';

interface BottomConsoleNavProps {
  readonly offlineCount: number;
}

export const BottomConsoleNav: React.FC<BottomConsoleNavProps> = ({ offlineCount }) => {
  const location = useLocation();

  return (
    <nav
      aria-label="Compact Screen Navigation Bar"
      className="y2k-nav fixed inset-x-0 bottom-0 z-30 min-h-[80px] rounded-t-[24px] pt-1.5 m3-md:hidden short:hidden"
    >
      <div className="mx-auto grid max-w-lg grid-cols-5 items-center">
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
              className={`flex min-h-[56px] min-w-[48px] flex-col items-center justify-center gap-1 rounded-2xl py-1 text-[11px] transition-colors duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber ${
                isActive ? 'y2k-accent-text font-semibold' : 'y2k-text-secondary font-medium'
              }`}
            >
              <span
                className={`relative flex h-[30px] w-[46px] items-center justify-center rounded-[12px] transition-all duration-200 ${
                  isActive ? 'y2k-nav-pill-active' : ''
                }`}
              >
                <Icon className="h-[18px] w-[18px]" strokeWidth={2} />
                {item.path === '/offline' && offlineCount > 0 ? (
                  <span className="y2k-chip-idle absolute -right-1.5 -top-1.5 !h-4 !px-1.5 !text-[9px]">
                    {offlineCount}
                  </span>
                ) : null}
              </span>
              <span className="whitespace-nowrap leading-none">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
};

export default BottomConsoleNav;
