import React from 'react';
import { Link } from 'react-router-dom';
import { sleepAudioEngine } from '../utils/audioEngine';
import type { LedTone } from './StatusLed';

interface MechanicalButtonProps {
  readonly children: React.ReactNode;
  readonly onClick?: () => void;
  readonly type?: 'button' | 'submit' | 'reset';
  readonly variant?: 'keycap' | 'primary' | 'tonal' | 'subtle' | 'danger';
  readonly shape?: 'pill' | 'rounded';
  readonly size?: 'xs' | 'sm' | 'md' | 'lg';
  readonly active?: boolean;
  readonly ledTone?: LedTone;
  readonly ledPulse?: boolean;
  readonly disabled?: boolean;
  readonly fullWidth?: boolean;
  readonly title?: string;
  readonly ariaLabel?: string;
  readonly className?: string;
}

export const MechanicalButton: React.FC<MechanicalButtonProps> = ({
  children,
  onClick,
  type = 'button',
  variant = 'keycap',
  shape = 'pill',
  size = 'md',
  active = false,
  ledTone: _ledTone,
  ledPulse: _ledPulse = false,
  disabled = false,
  fullWidth = false,
  title,
  ariaLabel,
  className = '',
}) => {
  const shapeClass = shape === 'rounded' ? 'rounded-2xl' : 'rounded-full';

  const sizeClasses =
    size === 'xs'
      ? 'min-h-[34px] px-3 py-1.5 text-xs font-semibold gap-1.5'
      : size === 'sm'
        ? 'min-h-[40px] px-3.5 py-2 text-xs font-semibold gap-2'
        : size === 'lg'
          ? 'min-h-[48px] px-5 py-2.5 text-sm font-semibold gap-2.5'
          : 'min-h-[44px] px-4 py-2 text-sm font-semibold gap-2';

  const variantClasses = active
    ? 'y2k-seg-btn-active !h-auto !font-sans !normal-case !tracking-normal'
    : variant === 'primary'
      ? 'y2k-start-btn !h-auto'
      : variant === 'danger'
        ? 'y2k-action-muted text-led-danger dark:text-night-led-danger'
        : variant === 'tonal'
          ? 'y2k-action-btn'
          : variant === 'subtle'
            ? 'y2k-action-muted'
            : 'y2k-tile y2k-text-primary';

  const handleClick = () => {
    if (disabled) return;
    if (!onClick) {
      sleepAudioEngine.playMechanicalClick('normal');
      return;
    }
    onClick();
  };

  return (
    <button
      type={type}
      onClick={handleClick}
      disabled={disabled}
      title={title}
      aria-label={ariaLabel}
      aria-pressed={active}
      className={`relative inline-flex select-none items-center justify-center font-sans transition-transform duration-150 active:translate-y-[1px] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber ${shapeClass} ${sizeClasses} ${variantClasses} ${
        fullWidth ? 'w-full' : ''
      } ${disabled ? 'cursor-not-allowed opacity-45' : 'cursor-pointer'} ${className}`}
    >
      <span className="relative z-10 inline-flex items-center justify-center gap-[inherit]">
        {children}
      </span>
    </button>
  );
};

export default MechanicalButton;

export const MechanicalLinkButton: React.FC<{
  readonly to: string;
  readonly children: React.ReactNode;
  readonly className?: string;
}> = ({ to, children, className = '' }) => {
  return (
    <Link
      to={to}
      onClick={() => sleepAudioEngine.playMechanicalClick('normal')}
      className={`transition-transform duration-150 active:scale-[0.98] ${className}`}
    >
      {children}
    </Link>
  );
};
