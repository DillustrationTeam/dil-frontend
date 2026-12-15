'use client';

import React from 'react';
import { Loader2, UserCheck } from 'lucide-react';
import {
  ApplyUserSanctionRequest,
  UserAdminDetailDto,
} from '@/features/admin/types/user-management.types';
import { useLanguage } from '@/context/language-context';
import { UserDetailCard } from './user-detail-card';
import { UserActionPanel } from './user-action-panel';

export interface UserInspectionSectionProps {
  user: UserAdminDetailDto | null;
  activeActionMode: 'sanction' | 'roles';
  onActionModeChange: (mode: 'sanction' | 'roles') => void;
  isLoading: boolean;
  isSanctionSubmitting: boolean;
  isRolesSubmitting: boolean;
  onApplySanction: (
    userId: string,
    payload: ApplyUserSanctionRequest
  ) => Promise<boolean>;
  onUpdateRoles: (userId: string, roles: string[]) => Promise<boolean>;
}

/** Rendered inside `AdminDrawer` (see `UserManagementConsole`) — the drawer owns title/close. */
export function UserInspectionSection({
  user,
  activeActionMode,
  onActionModeChange,
  isLoading,
  isSanctionSubmitting,
  isRolesSubmitting,
  onApplySanction,
  onUpdateRoles,
}: UserInspectionSectionProps) {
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

  return (
    <div className="space-y-4">
      {/* Grid: Left Column User Detail (7 cols), Right Column Actions (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* LEFT COLUMN: User Detail, Wallet, and Sanction History */}
        <div className="lg:col-span-7">
          <UserDetailCard user={user} />
        </div>

        {/* RIGHT COLUMN: Action Panel (Apply Sanction / Edit Roles) */}
        <div className="lg:col-span-5">
          <UserActionPanel
            user={user}
            activeMode={activeActionMode}
            onModeChange={onActionModeChange}
            isSanctionSubmitting={isSanctionSubmitting}
            isRolesSubmitting={isRolesSubmitting}
            onApplySanction={onApplySanction}
            onUpdateRoles={onUpdateRoles}
          />
        </div>
      </div>
    </div>
  );
}

export default UserInspectionSection;
