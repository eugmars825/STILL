import React from 'react';

interface ToggleSwitchProps {
  readonly checked: boolean;
  readonly onChange: () => void;
  readonly ariaLabel: string;
  readonly disabled?: boolean;
}

export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  checked,
  onChange,
  ariaLabel,
  disabled = false,
}) => {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={onChange}
      className={`inline-flex min-h-[48px] min-w-[52px] shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber ${
        disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
      }`}
    >
      <span
        aria-hidden="true"
        className={`y2k-switch inline-flex items-center px-[3px] ${
          checked ? 'y2k-switch-on' : ''
        }`}
      >
        <span
          className={`y2k-switch-knob ${checked ? 'translate-x-[22px]' : 'translate-x-0'}`}
        >
          <span className="y2k-switch-dot" />
        </span>
      </span>
    </button>
  );
};

export default ToggleSwitch;
