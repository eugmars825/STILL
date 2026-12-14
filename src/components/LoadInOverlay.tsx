import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { LoadInLayout, LoadInMedia } from '../types/sleep';
import { sleepAudioEngine } from '../utils/audioEngine';

interface LoadInOverlayProps {
  readonly runId?: number;
  readonly media: LoadInMedia;
  readonly channelLabel: string;
  readonly trackTitle: string;
  readonly layout: LoadInLayout;
  readonly timerLabel?: string;
  readonly showClockHandoff?: boolean;
  readonly mode?: 'fullscreen' | 'preview';
  readonly keyClickEnabled?: boolean;
  readonly audioReady?: boolean;
  readonly isOfflineErrorCandidate?: boolean;
  readonly onAudioStart: () => void;
  readonly onDone: () => void;
  readonly onCancel?: () => void;
  readonly onRetry?: () => void;
}

interface DiscSvgProps {
  readonly className?: string;
}

const DiscGraphicSvg: React.FC<DiscSvgProps> = ({ className = '' }) => (
  <div
    className={`still-loadin-disc-surface relative flex h-[128px] w-[128px] items-center justify-center rounded-full ${className}`}
  >
    <svg
      viewBox="0 0 128 128"
      width="128"
      height="128"
      aria-hidden="true"
      className="h-full w-full"
    >
      <circle
        cx="64"
        cy="64"
        r="52"
        fill="none"
        strokeWidth="1"
        className="still-loadin-disc-ring"
      />
      <circle
        cx="64"
        cy="64"
        r="38"
        fill="none"
        strokeWidth="1"
        className="still-loadin-disc-ring"
      />
      <circle
        cx="64"
        cy="64"
        r="22"
        strokeWidth="1"
        className="still-loadin-disc-hub"
      />
      <circle cx="64" cy="64" r="6" className="still-loadin-disc-hole" />
    </svg>
  </div>
);

interface ReelSvgProps {
  readonly className?: string;
}

const CassetteReelSvg: React.FC<ReelSvgProps> = ({ className = '' }) => (
  <svg
    viewBox="0 0 30 30"
    width="30"
    height="30"
    aria-hidden="true"
    className={`relative h-[30px] w-[30px] ${className}`}
  >
    <circle
      cx="15"
      cy="15"
      r="13"
      fill="none"
      strokeWidth="2"
      className="still-loadin-reel-stroke"
    />
    <rect x="8" y="13.5" width="14" height="3" rx="1" className="still-loadin-reel-fill" />
    <rect x="13.5" y="8" width="3" height="14" rx="1" className="still-loadin-reel-fill" />
  </svg>
);

function getLiveClockDigits(): string {
  const now = new Date();
  const h12 = now.getHours() % 12 || 12;
  const hh = String(h12).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

const DOT_STEPS = ['.', '..', '…'] as const;

export const LoadInOverlay: React.FC<LoadInOverlayProps> = ({
  runId = 0,
  media,
  channelLabel,
  trackTitle,
  layout,
  timerLabel = 'TIMER 30:00 LEFT',
  showClockHandoff = true,
  mode = 'fullscreen',
  keyClickEnabled = true,
  audioReady = false,
  isOfflineErrorCandidate = false,
  onAudioStart,
  onDone,
  onCancel,
  onRetry,
}) => {
  // NEXT-FIXES.md §0 Fix #3: lock layout once at mount so mid-animation rotation/resize finishes cleanly
  const [isWide] = useState<boolean>(() => layout === 'wide');
  const [clockDigits] = useState<string>(() => getLiveClockDigits());

  const [running, setRunning] = useState<boolean>(false);
  const [spinPhaseReached, setSpinPhaseReached] = useState<boolean>(false);
  const [minTimeElapsed, setMinTimeElapsed] = useState<boolean>(false);
  const [previewAudioReady, setPreviewAudioReady] = useState<boolean>(false);
  const [previewSettled, setPreviewSettled] = useState<boolean>(false);
  const [handoffStarted, setHandoffStarted] = useState<boolean>(false);
  const [dotIdx, setDotIdx] = useState<number>(2);
  const [slowWait, setSlowWait] = useState<boolean>(false);
  const [timedOutCode, setTimedOutCode] = useState<'CANT_PLAY_OFFLINE' | 'STREAM_OFFLINE' | null>(
    null
  );
  const [retryCount, setRetryCount] = useState<number>(0);
  const [scale, setScale] = useState<number>(1);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const audioStartedRef = useRef<boolean>(false);
  const doneCalledRef = useRef<boolean>(false);
  const timersRef = useRef<number[]>([]);
  const handoffTimerRef = useRef<number | null>(null);

  // NEXT-FIXES.md §0 Fix #1: keep latest callbacks & flags in refs so parent re-renders never reset timeline
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const onAudioStartRef = useRef(onAudioStart);
  onAudioStartRef.current = onAudioStart;
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;
  const onRetryRef = useRef(onRetry);
  onRetryRef.current = onRetry;
  const keyClickEnabledRef = useRef(keyClickEnabled);
  keyClickEnabledRef.current = keyClickEnabled;
  const isOfflineCandidateRef = useRef(isOfflineErrorCandidate);
  isOfflineCandidateRef.current = isOfflineErrorCandidate;

  const isPreview = mode === 'preview';
  const effectiveAudioReady = isPreview ? previewAudioReady : audioReady;

  // Natural stage bounds matching design-reference/load-in-*.html
  const naturalW = isWide ? 788 : media === 'cd' ? 300 : 330;
  const naturalH = isWide ? (media === 'cd' ? 220 : 250) : media === 'cd' ? 590 : 400;

  const clearAllTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
    if (handoffTimerRef.current !== null) {
      window.clearTimeout(handoffTimerRef.current);
      handoffTimerRef.current = null;
    }
  }, []);

  const fireAudioStartOnce = useCallback(() => {
    if (audioStartedRef.current) return;
    audioStartedRef.current = true;
    onAudioStartRef.current();
  }, []);

  const fireDoneOnce = useCallback(() => {
    if (doneCalledRef.current) return;
    doneCalledRef.current = true;
    clearAllTimers();
    onDoneRef.current();
  }, [clearAllTimers]);

  // Fit stage cleanly inside viewport or Settings preview box without clipping
  useEffect(() => {
    const computeScale = () => {
      const box = containerRef.current;
      const availW = box ? box.clientWidth : window.innerWidth;
      const availH = box ? box.clientHeight : window.innerHeight;
      const padX = isPreview ? 16 : 32;
      const padY = isPreview ? 16 : 48;
      const fitW = Math.max(100, availW - padX) / naturalW;
      const fitH = Math.max(100, availH - padY) / naturalH;
      const maxScale = isPreview ? 1 : 1.05;
      setScale(Math.min(maxScale, fitW, fitH));
    };

    computeScale();
    window.addEventListener('resize', computeScale);
    return () => window.removeEventListener('resize', computeScale);
  }, [naturalW, naturalH, isPreview]);

  // NEXT-FIXES.md §0 Fix #2: run timeline ONCE per start ([isPreview, runId] only!)
  useEffect(() => {
    audioStartedRef.current = false;
    doneCalledRef.current = false;
    setRunning(false);
    setSpinPhaseReached(false);
    setMinTimeElapsed(false);
    setPreviewAudioReady(false);
    setPreviewSettled(false);
    setHandoffStarted(false);
    setSlowWait(false);
    setTimedOutCode(null);
    clearAllTimers();

    const audioDelayMs = isWide ? 1000 : 600;
    const clickDelayMs = isWide ? 950 : 750;
    const spinStartMs = isWide ? 1000 : 800;
    const minHandoffMs = isWide ? 1800 : 1300;
    const previewSettleMs = isWide ? 2200 : 1600;

    const rafId = window.requestAnimationFrame(() => {
      setRunning(true);
    });

    if (!isPreview) {
      timersRef.current.push(
        window.setTimeout(() => {
          if (keyClickEnabledRef.current) {
            sleepAudioEngine.playMechanicalClick('normal');
          }
        }, clickDelayMs)
      );

      timersRef.current.push(
        window.setTimeout(() => {
          fireAudioStartOnce();
        }, audioDelayMs)
      );
    } else {
      // ANIMATION.md §5c: Settings preview has no audio; uses a fake 0.6s ready so it never waits
      timersRef.current.push(
        window.setTimeout(() => {
          setPreviewAudioReady(true);
        }, 600)
      );
    }

    timersRef.current.push(
      window.setTimeout(() => {
        setSpinPhaseReached(true);
      }, spinStartMs)
    );

    timersRef.current.push(
      window.setTimeout(() => {
        setMinTimeElapsed(true);
      }, minHandoffMs)
    );

    if (isPreview) {
      // NEXT-FIXES.md §0: Settings preview plays once and stops on the last frame (no hand-off)
      timersRef.current.push(
        window.setTimeout(() => {
          setPreviewSettled(true);
          fireDoneOnce();
        }, previewSettleMs)
      );
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      clearAllTimers();
    };
    // Intentionally depend ONLY on [isPreview, runId] so timer ticks & parent re-renders never restart load-in
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPreview, runId]);

  // ANIMATION.md §5c: Hand off to player once audio is actually playing AND minimum time has elapsed
  useEffect(() => {
    if (isPreview || handoffStarted || timedOutCode) return undefined;
    if (!effectiveAudioReady || !minTimeElapsed) return undefined;

    setHandoffStarted(true);
    setSlowWait(false);

    const handoffMs = isWide ? 400 : 300;
    handoffTimerRef.current = window.setTimeout(() => {
      handoffTimerRef.current = null;
      fireDoneOnce();
    }, handoffMs);

    return undefined;
  }, [isPreview, handoffStarted, timedOutCode, effectiveAudioReady, minTimeElapsed, isWide, fireDoneOnce]);

  // ANIMATION.md §5c: Waiting for slow audio — animated dots every 0.4s, Cancel at 8s, Error at 20s
  useEffect(() => {
    if (isPreview || !spinPhaseReached || effectiveAudioReady || timedOutCode) {
      return undefined;
    }

    const dotInterval = window.setInterval(() => {
      setDotIdx((prev) => (prev + 1) % DOT_STEPS.length);
    }, 400);

    const slowTimer = window.setTimeout(() => {
      setSlowWait(true);
    }, 8000);

    const failTimer = window.setTimeout(() => {
      setTimedOutCode(isOfflineCandidateRef.current ? 'CANT_PLAY_OFFLINE' : 'STREAM_OFFLINE');
    }, 20000);

    return () => {
      window.clearInterval(dotInterval);
      window.clearTimeout(slowTimer);
      window.clearTimeout(failTimer);
    };
  }, [isPreview, spinPhaseReached, effectiveAudioReady, timedOutCode, retryCount]);

  const handleSkip = useCallback(() => {
    if (isPreview || timedOutCode) return;
    fireAudioStartOnce();
    fireDoneOnce();
  }, [isPreview, timedOutCode, fireAudioStartOnce, fireDoneOnce]);

  const handleCancelClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    clearAllTimers();
    doneCalledRef.current = true;
    onCancelRef.current?.();
  };

  const handleRetryClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setTimedOutCode(null);
    setSlowWait(false);
    setRetryCount((prev) => prev + 1);
    if (onRetryRef.current) {
      onRetryRef.current();
    } else {
      onAudioStartRef.current();
    }
  };

  // Fullscreen keyboard skip (Enter / Space / Escape)
  useEffect(() => {
    if (isPreview) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && timedOutCode) {
        e.preventDefault();
        clearAllTimers();
        doneCalledRef.current = true;
        onCancelRef.current?.();
        return;
      }
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
        e.preventDefault();
        handleSkip();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPreview, timedOutCode, clearAllTimers, handleSkip]);

  const upperTitle = trackTitle.toUpperCase();
  const isWaitingForAudio = !isPreview && spinPhaseReached && !effectiveAudioReady && !timedOutCode;
  const isSpinningActive = spinPhaseReached && !timedOutCode && !previewSettled;

  let lcdStatus = 'LOADING';
  let lcdLine = `LOADING… ${channelLabel}`;

  if (timedOutCode) {
    lcdStatus = 'ERROR';
    lcdLine = timedOutCode === 'CANT_PLAY_OFFLINE' ? "CAN'T PLAY OFFLINE" : 'STREAM OFFLINE';
  } else if (isWaitingForAudio) {
    if (slowWait) {
      lcdStatus = 'WAIT';
      lcdLine = 'STILL LOADING…';
    } else {
      lcdStatus = media === 'cd' ? 'READING' : 'CUEING';
      lcdLine = `${media === 'cd' ? 'READING' : 'CUEING'}${DOT_STEPS[dotIdx]} ${channelLabel}`;
    }
  } else if (spinPhaseReached) {
    lcdStatus = 'PLAY';
    lcdLine = media === 'cd' ? `▶ ${channelLabel}  ${upperTitle}` : upperTitle;
  }

  const stateClasses = [
    running ? 'still-loadin-go' : '',
    isWide ? 'still-loadin-wide' : 'still-loadin-portrait',
    spinPhaseReached ? 'still-loadin-window-loaded' : '',
    isSpinningActive ? 'still-loadin-spinning' : '',
    isWaitingForAudio ? 'still-loadin-vu-buffering' : '',
    spinPhaseReached && effectiveAudioReady && !timedOutCode ? 'still-loadin-vu-playing' : '',
    handoffStarted ? 'still-loadin-handoff' : '',
    handoffStarted && !showClockHandoff ? 'still-loadin-fadeout' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const renderCdWide = () => (
    <div
      style={{ width: 788, height: 220, transform: `scale(${scale})` }}
      className="relative shrink-0 origin-center"
    >
      {/* Jewel Case (left: 0, top: 35) */}
      <div
        aria-hidden="true"
        style={{ left: 0, top: 35, width: 150, height: 150 }}
        className="still-loadin-case still-li-case absolute rounded-[10px]"
      />

      {/* Open Tray (left: 158, top: 40) */}
      <div
        aria-hidden="true"
        style={{ left: 158, top: 40, width: 180, height: 140, zIndex: 1 }}
        className="still-loadin-tray still-li-tray absolute flex items-center justify-center rounded-[14px]"
      >
        <div className="still-loadin-tray-well h-[128px] w-[128px] rounded-full" />
      </div>

      {/* Moving Disc (left: 11, top: 46) */}
      <div
        aria-hidden="true"
        style={{ left: 11, top: 46, zIndex: 2 }}
        className="still-li-mdisc absolute"
      >
        <DiscGraphicSvg />
      </div>

      {/* Slim Y2K CD Player Body (left: 322, top: 0) */}
      <div
        style={{ left: 322, top: 0, width: 466, height: 220, zIndex: 3 }}
        className="still-loadin-body absolute flex items-center gap-[22px] rounded-[28px] px-6"
      >
        <div className="still-loadin-window flex h-[150px] w-[150px] flex-none items-center justify-center overflow-hidden rounded-full">
          <div className="still-li-wdisc opacity-0">
            <div className="still-li-spin">
              <DiscGraphicSvg />
            </div>
          </div>
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="lcd flex flex-col gap-1.5 rounded-[12px] px-3.5 py-3">
            <div className="flex justify-between text-[12px] font-extrabold">
              <span>{channelLabel} · CD</span>
              <span>{lcdStatus}</span>
            </div>
            <div className="truncate text-[17px] font-extrabold leading-tight">
              {lcdLine}
            </div>
          </div>
          <div className="still-loadin-sublabel flex items-center gap-1.5 text-[12px] font-medium">
            <span className="still-loadin-led h-2 w-2 rounded-full" />
            <span>Slim Y2K CD player</span>
          </div>
        </div>
      </div>
    </div>
  );

  const renderCdPortrait = () => (
    <div
      style={{ width: 300, height: 590, transform: `scale(${scale})` }}
      className="relative shrink-0 origin-center"
    >
      {/* Top Jewel Case */}
      <div
        aria-hidden="true"
        style={{ left: 75, top: 0, width: 150, height: 150 }}
        className="still-loadin-case still-loadin-case-portrait still-li-case absolute rounded-[10px]"
      />

      {/* Open Top Tray */}
      <div
        aria-hidden="true"
        style={{ left: 60, top: 128, width: 180, height: 150, zIndex: 1 }}
        className="still-loadin-tray still-li-tray absolute flex items-center justify-center rounded-[14px]"
      >
        <div className="still-loadin-tray-well h-[128px] w-[128px] rounded-full" />
      </div>

      {/* Dropping Disc */}
      <div
        aria-hidden="true"
        style={{ left: 86, top: 11, zIndex: 2 }}
        className="still-li-mdisc absolute"
      >
        <DiscGraphicSvg />
      </div>

      {/* Vertical Y2K CD Player Body */}
      <div
        style={{ left: 0, top: 260, width: 300, height: 330, zIndex: 3 }}
        className="still-loadin-body absolute flex flex-col items-center gap-[18px] rounded-[30px] px-5 py-6"
      >
        <div className="still-loadin-window flex h-[150px] w-[150px] flex-none items-center justify-center overflow-hidden rounded-full">
          <div className="still-li-wdisc opacity-0">
            <div className="still-li-spin">
              <DiscGraphicSvg />
            </div>
          </div>
        </div>

        <div className="lcd flex w-full flex-col gap-1.5 rounded-[12px] px-3.5 py-3">
          <div className="flex justify-between text-[12px] font-extrabold">
            <span>{channelLabel} · CD</span>
            <span>{lcdStatus}</span>
          </div>
          <div className="truncate text-[16px] font-extrabold leading-tight">
            {lcdLine}
          </div>
        </div>
      </div>
    </div>
  );

  const renderCassetteShell = (leftPx: number) => (
    <div
      aria-hidden="true"
      style={{ left: leftPx, top: 22, width: 256, height: 152, transform: 'translateY(-230px)' }}
      className="still-loadin-cassette-shell still-li-tape absolute flex flex-col gap-2.5 rounded-[12px] p-3"
    >
      <div className="still-loadin-cassette-label flex h-[26px] items-center justify-between rounded-[5px] px-2.5 text-[12px] tracking-[0.06em]">
        <span>STILL · SIDE A</span>
        <span>{channelLabel}</span>
      </div>
      <div className="still-loadin-cassette-track relative flex flex-1 items-center justify-between rounded-[30px] px-[22px]">
        <div className="relative flex h-[52px] w-[52px] items-center justify-center">
          <div className="still-loadin-tape-pack still-li-tapel absolute inset-0 rounded-full" />
          <CassetteReelSvg className="still-li-reel" />
        </div>
        <div className="still-loadin-head-window h-[18px] w-[62px] rounded-[3px]" />
        <div className="relative flex h-[52px] w-[52px] items-center justify-center">
          <div className="still-loadin-tape-pack absolute inset-2 rounded-full" />
          <CassetteReelSvg className="still-li-reel" />
        </div>
      </div>
    </div>
  );

  const renderCassetteWide = () => (
    <div
      style={{ width: 788, height: 250, transform: `scale(${scale})` }}
      className="still-loadin-body relative flex shrink-0 origin-center items-center gap-6 rounded-[28px] px-[26px]"
    >
      <div className="still-loadin-cassette-well relative h-[196px] w-[300px] flex-none overflow-hidden rounded-[18px]">
        {renderCassetteShell(22)}
        <div
          aria-hidden="true"
          className="still-loadin-door still-li-door absolute inset-0 rounded-[18px]"
        />
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-3.5">
        <div className="lcd flex flex-col gap-1.5 rounded-[12px] px-3.5 py-3">
          <div className="flex justify-between text-[12px] font-extrabold">
            <span>{channelLabel} · TAPE</span>
            <span>{lcdStatus}</span>
          </div>
          <div className="truncate text-[16px] font-extrabold leading-tight">
            {lcdLine}
          </div>
        </div>
        <div aria-hidden="true" className="flex h-9 items-end gap-[5px] pl-0.5">
          <div
            style={{ transform: 'scaleY(0.1)' }}
            className="still-loadin-vu-1 still-li-vu h-[14px] w-2.5 origin-bottom rounded-[2px]"
          />
          <div
            style={{ transform: 'scaleY(0.1)' }}
            className="still-loadin-vu-2 still-li-vu h-[22px] w-2.5 origin-bottom rounded-[2px]"
          />
          <div
            style={{ transform: 'scaleY(0.1)' }}
            className="still-loadin-vu-3 still-li-vu h-[30px] w-2.5 origin-bottom rounded-[2px]"
          />
          <div
            style={{ transform: 'scaleY(0.1)' }}
            className="still-loadin-vu-2 still-li-vu h-[18px] w-2.5 origin-bottom rounded-[2px]"
          />
          <span className="still-loadin-sublabel ml-2 text-[12px] font-medium">
            Tape deck · Radio &amp; Stories
          </span>
        </div>
      </div>
    </div>
  );

  const renderCassettePortrait = () => (
    <div
      style={{ width: 330, height: 400, transform: `scale(${scale})` }}
      className="still-loadin-body relative flex shrink-0 origin-center flex-col gap-[18px] rounded-[30px] p-[22px]"
    >
      <div className="still-loadin-cassette-well relative h-[196px] flex-none overflow-hidden rounded-[18px]">
        {renderCassetteShell(15)}
        <div
          aria-hidden="true"
          className="still-loadin-door still-li-door absolute inset-0 rounded-[18px]"
        />
      </div>

      <div className="lcd flex flex-col gap-1.5 rounded-[12px] px-3.5 py-3">
        <div className="flex justify-between text-[12px] font-extrabold">
          <span>{channelLabel} · TAPE</span>
          <span>{lcdStatus}</span>
        </div>
        <div className="truncate text-[15px] font-extrabold leading-tight">
          {lcdLine}
        </div>
      </div>

      <div aria-hidden="true" className="flex h-[30px] items-end gap-[5px]">
        <div
          style={{ transform: 'scaleY(0.1)' }}
          className="still-loadin-vu-1 still-li-vu h-[12px] w-2.5 origin-bottom rounded-[2px]"
        />
        <div
          style={{ transform: 'scaleY(0.1)' }}
          className="still-loadin-vu-2 still-li-vu h-[20px] w-2.5 origin-bottom rounded-[2px]"
        />
        <div
          style={{ transform: 'scaleY(0.1)' }}
          className="still-loadin-vu-3 still-li-vu h-[28px] w-2.5 origin-bottom rounded-[2px]"
        />
        <div
          style={{ transform: 'scaleY(0.1)' }}
          className="still-loadin-vu-2 still-li-vu h-[16px] w-2.5 origin-bottom rounded-[2px]"
        />
        <span className="still-loadin-sublabel ml-2 text-[12px] font-medium">
          Tape deck · Radio &amp; Stories
        </span>
      </div>
    </div>
  );

  const stageMarkup =
    media === 'cd'
      ? isWide
        ? renderCdWide()
        : renderCdPortrait()
      : isWide
        ? renderCassetteWide()
        : renderCassettePortrait();

  return (
    <div
      ref={containerRef}
      role={isPreview ? undefined : 'status'}
      aria-live={isPreview ? undefined : 'polite'}
      aria-label={isPreview ? undefined : `Loading ${trackTitle}`}
      onClick={isPreview ? undefined : handleSkip}
      className={`${
        isPreview
          ? 'still-loadin-preview-frame relative h-full w-full overflow-hidden rounded-[20px]'
          : 'still-loadin-root fixed inset-0 z-50 cursor-pointer select-none overflow-hidden'
      } ${stateClasses}`}
    >
      {!isPreview ? <span className="sr-only">Loading {trackTitle}</span> : null}

      {/* Main animated player stage */}
      <div className="still-li-stage absolute inset-0 flex origin-center items-center justify-center">
        {stageMarkup}
      </div>

      {/* Crossfade into Bedside Clock at handoff (fullscreen with Open Bedside ON only) */}
      {!isPreview && showClockHandoff ? (
        <div
          aria-hidden="true"
          className="still-li-clock still-loadin-clock-veil pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 text-center opacity-0"
        >
          <div className="bedside-clock-digits bedside-clock-scale font-lcd font-extrabold leading-none">
            {clockDigits}
          </div>
          <div className="bedside-track-title max-w-full truncate font-lcd font-extrabold uppercase tracking-[0.06em]">
            {upperTitle}
          </div>
          <div className="bedside-timer-readout font-lcd font-extrabold uppercase tracking-[0.08em]">
            {timerLabel}
          </div>
        </div>
      ) : null}

      {/* Bottom controls: Cancel at 8s, Try again / Back at 20s, or Tap to skip */}
      {!isPreview ? (
        <div className="absolute inset-x-0 bottom-5 z-10 flex flex-col items-center gap-2.5 px-4">
          {timedOutCode ? (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleRetryClick}
                className="y2k-action-btn inline-flex min-h-[48px] cursor-pointer items-center px-5 text-sm font-semibold"
              >
                Try again
              </button>
              <button
                type="button"
                onClick={handleCancelClick}
                className="y2k-action-muted inline-flex min-h-[48px] cursor-pointer items-center px-5 text-sm font-semibold"
              >
                Back
              </button>
            </div>
          ) : slowWait ? (
            <button
              type="button"
              onClick={handleCancelClick}
              className="y2k-action-muted inline-flex min-h-[48px] cursor-pointer items-center px-5 text-sm font-semibold"
            >
              Cancel
            </button>
          ) : (
            <span className="still-loadin-sublabel pointer-events-none font-lcd text-[12px] font-extrabold uppercase tracking-[0.08em]">
              TAP TO SKIP
            </span>
          )}
        </div>
      ) : null}
    </div>
  );
};

export default LoadInOverlay;
