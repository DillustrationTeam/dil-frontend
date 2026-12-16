'use client';

import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Clock } from 'lucide-react';
import { useLanguage } from '@/context/language-context';
import { StatCards, type StatCardItem } from '@/features/admin/components/shared';

interface DisputesStatsProps {
  openCount?: number;
  highPriorityCount?: number;
  resolvedCount?: number;
  overdueCount?: number;
}

export function DisputesStats({
  openCount = 0,
  highPriorityCount = 0,
  resolvedCount = 0,
  overdueCount = 0,
}: DisputesStatsProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  const items: StatCardItem[] = [
    {
      label: isVie ? 'Tranh chấp mở' : 'Open Disputes',
      value: openCount,
      icon: <AlertCircle size={14} />,
      tone: 'orange',
    },
    {
      label: isVie ? 'Ưu tiên cao' : 'High Priority',
      value: highPriorityCount,
      icon: <AlertTriangle size={14} />,
      tone: 'red',
    },
    {
      label: isVie ? 'Đã giải quyết' : 'Resolved',
      value: resolvedCount,
      icon: <CheckCircle2 size={14} />,
      tone: 'green',
    },
    {
      label: isVie ? 'Quá hạn' : 'Overdue',
      value: overdueCount,
      icon: <Clock size={14} />,
      tone: 'gray',
    },
  ];

  return <StatCards items={items} />;
}
