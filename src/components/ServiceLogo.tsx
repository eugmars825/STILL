import React from 'react';
import type { PlatformSource } from '../types/sleep';

interface ServiceLogoProps {
  readonly source: PlatformSource;
  readonly className?: string;
}

export const ServiceLogo: React.FC<ServiceLogoProps> = ({
  source,
  className = 'h-5 w-5',
}) => {
  if (source === 'spotify') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className={className}
      >
        <circle cx="12" cy="12" r="10" className="fill-current opacity-15" />
        <path
          d="M7.4 9.6c3.2-.9 6.7-.7 9.5.7"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <path
          d="M8.3 12.7c2.6-.7 5.5-.5 7.8.6"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
        <path
          d="M9.3 15.6c2-.5 4.2-.3 6 .5"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (source === 'youtube') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className={className}
      >
        <rect
          x="2.5"
          y="5.5"
          width="19"
          height="13"
          rx="4"
          className="fill-current opacity-15"
        />
        <rect
          x="2.5"
          y="5.5"
          width="19"
          height="13"
          rx="4"
          stroke="currentColor"
          strokeWidth="1.7"
        />
        <path d="M10.2 9.4l5.2 2.6-5.2 2.6V9.4z" fill="currentColor" />
      </svg>
    );
  }

  if (source === 'radio') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className={className}
      >
        <circle cx="12" cy="12" r="2.2" fill="currentColor" />
        <path
          d="M8.5 15.5a5 5 0 0 1 0-7M15.5 8.5a5 5 0 0 1 0 7"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
        <path
          d="M5.6 18.4a9 9 0 0 1 0-12.8M18.4 5.6a9 9 0 0 1 0 12.8"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle cx="12" cy="12" r="10" className="fill-current opacity-15" />
      <path
        d="M10.5 15.2V8.4l6.5-1.4v6.8"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="8.8" cy="15.5" r="2" fill="currentColor" />
      <circle cx="15.3" cy="14.1" r="2" fill="currentColor" />
    </svg>
  );
};

export default ServiceLogo;
