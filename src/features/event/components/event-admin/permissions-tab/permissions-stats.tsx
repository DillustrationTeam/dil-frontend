'use client';

import React from 'react';
import { Crown, Users, MailCheck, FileSpreadsheet } from 'lucide-react';
import { useLanguage } from '@/context/language-context';
import { StatCards, type StatCardItem } from '@/features/admin/components/shared';

interface PermissionsStatsProps {
  headJuryCount?: number;
  juryCount?: number;
  pendingInvitesCount?: number;
  assignedCount?: number;
}

export function PermissionsStats({
  headJuryCount = 0,
  juryCount = 0,
  pendingInvitesCount = 0,
  assignedCount = 0,
}: PermissionsStatsProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  const items: StatCardItem[] = [
    {
      label: isVie ? 'Trưởng ban' : 'Head Jury',
      value: headJuryCount,
      icon: <Crown size={14} />,
      tone: 'orange',
    },
    {
      label: isVie ? 'Thành viên BGK' : 'Jury Members',
      value: juryCount,
      icon: <Users size={14} />,
      tone: 'gray',
    },
    {
      label: isVie ? 'Lời mời đang chờ' : 'Pending Invites',
      value: pendingInvitesCount,
      icon: <MailCheck size={14} />,
      tone: 'gray',
    },
    {
      label: isVie ? 'Bài thi đã giao' : 'Assigned Submissions',
      value: assignedCount,
      icon: <FileSpreadsheet size={14} />,
      tone: 'green',
    },
  ];

  return <StatCards items={items} />;
}
