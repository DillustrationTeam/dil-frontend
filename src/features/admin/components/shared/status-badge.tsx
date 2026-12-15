import React from 'react';

/** Matches `.st.g/.b/.r/.o/.n` in artora-admin.css — green/accent/red/orange/neutral pill tones. */
export type StatusTone = 'g' | 'b' | 'r' | 'o' | 'n';

export interface StatusBadgeProps {
  label: React.ReactNode;
  tone: StatusTone;
  className?: string;
}

export function StatusBadge({ label, tone, className = '' }: StatusBadgeProps) {
  return <span className={`st ${tone}${className ? ` ${className}` : ''}`}>{label}</span>;
}
