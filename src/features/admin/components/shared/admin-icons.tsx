import React from 'react';

type IconProps = { className?: string };

export function SortIcon({ className = 'ico' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24">
      <path d="M7 15l5 5 5-5M7 9l5-5 5 5" />
    </svg>
  );
}

export function ChevronLeftIcon({ className = 'ico' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24">
      <path d="M15 18l-6-6 6-6" />
    </svg>
  );
}

export function ChevronRightIcon({ className = 'ico' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24">
      <path d="M9 18l6-6-6-6" />
    </svg>
  );
}

export function DownloadIcon({ className = 'ico' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />
    </svg>
  );
}

export function CloseIcon({ className = 'ico' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24">
      <path d="M18 6L6 18M6 6l12 12" />
    </svg>
  );
}

export function CheckIcon({ className = 'ico' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24">
      <path d="M20 6L9 17l-5-5" />
    </svg>
  );
}

export function SearchIcon({ className = 'ico' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24">
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </svg>
  );
}
