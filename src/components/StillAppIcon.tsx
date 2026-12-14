import React from 'react';

interface StillAppIconProps {
  readonly size?: 'sm' | 'md' | 'lg';
  readonly className?: string;
}

export const StillAppIcon: React.FC<StillAppIconProps> = ({
  size = 'md',
  className = '',
}) => {
  const boxClass =
    size === 'sm'
      ? 'h-[38px] w-[38px] rounded-[12px]'
      : size === 'lg'
        ? 'h-12 w-12 rounded-2xl'
        : 'h-10 w-10 rounded-[13px]';
  const svgSize = size === 'lg' ? 28 : 22;

  return (
    <span
      aria-hidden="true"
      className={`y2k-tile inline-flex shrink-0 items-center justify-center ${boxClass} ${className}`}
    >
      <svg width={svgSize} height={svgSize} viewBox="0 0 24 24" fill="none">
        <circle
          cx="12"
          cy="12"
          r="10"
          strokeWidth="1.6"
          className="stroke-led-sage dark:stroke-night-ink-muted"
        />
        <circle
          cx="12"
          cy="12"
          r="4"
          strokeWidth="1.6"
          className="stroke-led-sage dark:stroke-night-led-amber"
        />
        <circle
          cx="12"
          cy="12"
          r="1.2"
          className="fill-led-sage dark:fill-night-ink-muted"
        />
      </svg>
    </span>
  );
};

export default StillAppIcon;
