'use client';

import React from 'react';
import { Loader2, UserCheck } from 'lucide-react';
import { UserAdminDetailDto } from '@/features/admin/types/user-management.types';
import { useLanguage } from '@/context/language-context';
import { UserDetailCard } from './user-detail-card';

export interface UserInspectionSectionProps {
  user: UserAdminDetailDto | null;
  isLoading: boolean;
}

/** Rendered inside `AdminDrawer` (see `UserManagementConsole`) — the drawer owns title/badge/footer actions. */
export function UserInspectionSection({ user, isLoading }: UserInspectionSectionProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  if (isLoading && !user) {
    return (
      <div className="empty">
        <Loader2 className="w-8 h-8 animate-spin" style={{ margin: '0 auto 12px', color: 'var(--accent)' }} />
        <b>{isVie ? 'Đang tải thông tin tài khoản người dùng...' : 'Loading User Account Details...'}</b>
        {isVie
          ? 'Đang lấy số dư ví và lịch sử xử phạt vi phạm.'
          : 'Retrieving wallet balances and sanction history.'}
      </div>
    );
  }

  if (!user) {
    return (
      <div className="empty">
        <UserCheck className="w-8 h-8" style={{ margin: '0 auto 12px' }} />
        <b>{isVie ? 'Chưa chọn tài khoản người dùng' : 'No User Selected for Inspection'}</b>
      </div>
    );
  }

  return <UserDetailCard user={user} />;
}

export default UserInspectionSection;
