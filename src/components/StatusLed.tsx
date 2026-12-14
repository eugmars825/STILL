import React from 'react';

export type LedTone = 'amber' | 'sage' | 'danger' | 'idle';

interface StatusLedProps {
  readonly tone: LedTone;
  readonly pulse?: boolean;
  readonly label?: string;
  readonly className?: string;
}

export const StatusLed: React.FC<StatusLedProps> = ({
  tone,
  pulse = false,
  label,
  className = '',
}) => {
  if (!label) {
    return null;
  }

  const chipClass = tone === 'idle' ? 'y2k-chip-idle' : 'y2k-chip';

  return (
    <span className={`${chipClass} ${pulse ? 'animate-pulse' : ''} ${className}`}>
      {label}
    </span>
  );
};

export default StatusLed;
