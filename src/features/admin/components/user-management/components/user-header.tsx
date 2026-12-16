'use client';

import React, { useState } from 'react';
import { RotateCw, ShieldAlert, Users } from 'lucide-react';
import { UserAccountStatus } from '@/features/admin/types/user-management.types';
import { useLanguage } from '@/context/language-context';
import { StatCards } from '@/features/admin/components/shared/stat-cards';
import { SearchIcon } from '@/features/admin/components/shared/admin-icons';

export interface UserHeaderProps {
  activeCount: number;
  lockedCount: number;
  totalCount: number;
  activeStatus: UserAccountStatus;
  activeRole: string;
  searchQuery: string;
  isLoading: boolean;
  onStatusChange: (status: UserAccountStatus) => void;
  onRoleChange: (role: string) => void;
  onSearchChange: (query: string) => void;
  onRefresh: () => void;
}

export function UserHeader({
  activeCount,
  lockedCount,
  totalCount,
  activeStatus,
  activeRole,
  searchQuery,
  isLoading,
  onStatusChange,
  onRoleChange,
  onSearchChange,
  onRefresh,
}: UserHeaderProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [prevSearchQuery, setPrevSearchQuery] = useState(searchQuery);
  const [localSearch, setLocalSearch] = useState(searchQuery);

  if (searchQuery !== prevSearchQuery) {
    setPrevSearchQuery(searchQuery);
    setLocalSearch(searchQuery);
  }

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      onSearchChange(localSearch);
    }
  };

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>{isVie ? 'Quản lý Tài khoản & Xử lý Vi phạm' : 'User Account Management & Sanctions'}</h1>
          <p className="desc">
            {isVie
              ? 'Tìm kiếm tài khoản người dùng, chỉnh sửa phân quyền và áp dụng tạm khóa hoặc cấm vĩnh viễn.'
              : 'Search registered user accounts, edit permissions, and apply temporary suspensions or permanent bans.'}
          </p>
        </div>
        <button type="button" className="btn" onClick={onRefresh} disabled={isLoading}>
          <RotateCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          {isVie ? 'Làm mới' : 'Refresh'}
        </button>
      </div>

      <StatCards
        items={[
          { label: isVie ? 'Hoạt động' : 'Active', value: activeCount, tone: 'green' },
          {
            label: isVie ? 'Tạm khóa / Bị cấm' : 'Locked / Suspended',
            value: lockedCount,
            icon: <ShieldAlert className="w-3.5 h-3.5" />,
            tone: 'red',
          },
          { label: isVie ? 'Tổng tài khoản' : 'Total', value: totalCount, icon: <Users className="w-3.5 h-3.5" />, tone: 'gray' },
        ]}
      />

      <div className="card" style={{ padding: 16, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <label className="search" style={{ width: 280 }}>
          <SearchIcon />
          <input
            type="text"
            placeholder={isVie ? 'Tìm theo username hoặc email...' : 'Search by username or email...'}
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            onKeyDown={handleSearchKeyDown}
            onBlur={() => {
              if (localSearch !== searchQuery) onSearchChange(localSearch);
            }}
          />
        </label>

        <select value={activeRole} onChange={(e) => onRoleChange(e.target.value)} className="inp" style={{ width: 'auto' }}>
          <option value="All">{isVie ? 'Tất cả vai trò' : 'All Roles'}</option>
          <option value="Client">{isVie ? 'Chỉ khách hàng' : 'Client Only'}</option>
          <option value="Creator">{isVie ? 'Chỉ họa sĩ' : 'Creator Only'}</option>
          <option value="Dual-Role">{isVie ? 'Cả hai vai trò' : 'Dual-Role'}</option>
          <option value="Moderator">Moderator</option>
          <option value="Administrator">Administrator</option>
        </select>

        <select
          value={activeStatus}
          onChange={(e) => onStatusChange(e.target.value as UserAccountStatus)}
          className="inp"
          style={{ width: 'auto' }}
        >
          <option value="All">{isVie ? 'Tất cả trạng thái' : 'All Statuses'}</option>
          <option value="Active">{isVie ? 'Đang hoạt động' : 'Active Accounts'}</option>
          <option value="LockedOut">{isVie ? 'Tạm khóa / Bị cấm' : 'Suspended / Locked'}</option>
        </select>
      </div>
    </>
  );
}

export default UserHeader;
