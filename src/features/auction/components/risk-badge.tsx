'use client';

import { useLanguage } from '@/context/language-context';
import { StatusBadge, StatusTone } from '@/features/admin/components/shared/status-badge';
import { riskLevelLabels } from '../types/auction-risk.types';

const LEVEL_TONE: Record<string, StatusTone> = {
  Critical: 'r',
  High: 'o',
  Medium: 'b',
  Low: 'n',
};

function levelLabel(level: string, label: string | undefined, isVie: boolean): string {
  if (isVie) return label ?? riskLevelLabels[level] ?? level;
  switch (level) {
    case 'Critical':
      return 'Critical';
    case 'High':
      return 'High';
    case 'Medium':
      return 'Medium';
    case 'Low':
      return 'Low';
    default:
      return label ?? level;
  }
}

export function RiskBadge({
  level,
  label,
}: {
  level: string;
  label?: string;
  className?: string;
}) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  return (
    <StatusBadge
      label={levelLabel(level, label, isVie)}
      tone={LEVEL_TONE[level] ?? 'n'}
    />
  );
}

/**
 * Score block matching `.artora-admin .score` + `.bar` from `admin.html`.
 */
export function RiskScore({ score }: { score: number }) {
  const display = score % 1 === 0 ? score.toFixed(0) : score.toFixed(1);
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const textColor =
    clamped >= 80 ? 'var(--red)' : clamped >= 65 ? '#DC6803' : 'var(--ink)';
  const barColor =
    clamped >= 80 ? 'var(--red)' : clamped >= 65 ? 'var(--orange, #DC6803)' : 'var(--accent)';

  return (
    <span className="score" style={{ color: textColor }}>
      {display}
      <span className="bar">
        <i style={{ width: `${clamped}%`, background: barColor }} />
      </span>
    </span>
  );
}
