'use client';

import React, { useState } from 'react';
import { Lock, Sliders, Unlock } from 'lucide-react';
import {
  UserAdminListItemDto,
  UserManagementMeta,
} from '@/features/admin/types/user-management.types';
import { useLanguage } from '@/context/language-context';
import { formatUniformDate } from '@/lib/date-utils';
import { AdminDataTable, AdminTableColumn } from '@/features/admin/components/shared/admin-data-table';
import { StatusBadge, StatusTone } from '@/features/admin/components/shared/status-badge';

export interface UserTableProps {
  items: UserAdminListItemDto[];
  meta: UserManagementMeta;
  selectedUserId: string | null;
  isLoading: boolean;
  error: string | null;
  onInspect: (userId: string, targetMode?: 'sanction' | 'roles') => void;
  onPageChange: (page: number) => void;
}

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')} ₫`;
}

function roleBadge(roles: string[], isVie: boolean) {
  const isCreator = roles.includes('Creator');
  const isClient = roles.includes('Client');
  const isAdmin = roles.includes('Administrator');
  const isMod = roles.includes('Moderator');

  let label: string;
  let tone: StatusTone;
  if (isAdmin) {
    label = isVie ? 'Quản trị viên' : 'Administrator';
    tone = 'r';
  } else if (isCreator && isClient) {
    label = isVie ? 'Hai vai trò' : 'Dual-Role';
    tone = 'o';
  } else if (isCreator) {
    label = isVie ? 'Họa sĩ' : 'Creator';
    tone = 'b';
  } else if (isMod) {
    label = isVie ? 'Kiểm duyệt viên' : 'Moderator';
    tone = 'n';
  } else {
    label = isVie ? 'Khách hàng' : 'Client';
    tone = 'g';
  }
  return <StatusBadge label={label} tone={tone} />;
}

function getUserInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const AVATAR_COLORS = ['#882221', '#0BA5EC', '#15B79E', '#F79009', '#EE46BC', '#7A5AF8'];
function avatarColor(seed: string): string {
  const code = seed.split('').reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  return AVATAR_COLORS[code % AVATAR_COLORS.length];
}

const API_ORIGIN = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1\/?$/, '');
function resolveAvatarUrl(url?: string | null): string | null {
  if (!url) return null;
  if (/^https?:\/\//i.test(url) || url.startsWith('data:')) return url;
  return `${API_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`;
}

function UserAvatar({ user }: { user: UserAdminListItemDto }) {
  const [failed, setFailed] = useState(false);
  const src = failed ? null : resolveAvatarUrl(user.avatarUrl);
  if (src) {
    return (
      <span className="av" style={{ background: avatarColor(user.userName), overflow: 'hidden', padding: 0 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={user.fullName || user.userName}
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          onError={() => setFailed(true)}
        />
      </span>
    );
  }
  return (
    <span className="av" style={{ background: avatarColor(user.userName) }}>
      {getUserInitials(user.fullName || user.userName)}
    </span>
  );
}

export function UserTable({ items, meta, isLoading, error, onInspect, onPageChange }: UserTableProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  if (error) {
    return (
      <div className="card empty" style={{ borderColor: 'var(--red)' }}>
        <b style={{ color: 'var(--red)' }}>
          {isVie ? 'Không thể tải danh sách tài khoản' : 'Failed to Load User Accounts'}
        </b>
        {error}
      </div>
    );
  }

  const columns: AdminTableColumn<UserAdminListItemDto>[] = [
    {
      key: 'user',
      label: isVie ? 'Tài khoản' : 'User',
      render: (user) => (
        <div className="who">
          <UserAvatar user={user} />
          <span>
            <b>@{user.userName}</b>
            <small>{user.fullName || (isVie ? 'Chưa đặt tên hiển thị' : 'No display name')}</small>
          </span>
        </div>
      ),
    },
    {
      key: 'email',
      label: 'Email',
      render: (user) => (
        <span>
          {user.email}
          <br />
          <small className="muted">
            {user.isVerified ? (isVie ? '✓ Đã xác thực' : '✓ Verified') : isVie ? 'Chưa xác thực' : 'Unverified'}
          </small>
        </span>
      ),
    },
    {
      key: 'roles',
      label: isVie ? 'Vai trò' : 'Roles',
      render: (user) => roleBadge(user.roles, isVie),
    },
    {
      key: 'wallet',
      label: isVie ? 'Số dư ví' : 'Wallet Balance',
      numeric: true,
      render: (user) => <span>{formatVnd(user.walletBalance)}</span>,
    },
    {
      key: 'trustScore',
      label: isVie ? 'Uy tín' : 'Trust',
      render: (user) => {
        const score = user.trustScore ?? 100;
        const tone: StatusTone = score >= 80 ? 'g' : score >= 50 ? 'o' : 'r';
        const label = user.trustTierLabel || (score >= 80 ? 'Tốt' : score >= 50 ? 'Cảnh báo' : score >= 20 ? 'Hạn chế' : 'Đình chỉ');
        return (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <b className="tnum" style={{ fontSize: 13 }}>{score}/100</b>
            <StatusBadge label={label} tone={tone} />
          </span>
        );
      },
    },
    {
      key: 'status',
      label: isVie ? 'Trạng thái' : 'Status',
      render: (user) => {
        if (!user.isLockedOut) {
          return <StatusBadge label={isVie ? 'Hoạt động' : 'Active'} tone="g" />;
        }
        const isPermanentBan = user.lockoutEnd && new Date(user.lockoutEnd).getFullYear() > 2050;
        return (
          <span>
            <StatusBadge
              label={isPermanentBan ? (isVie ? 'Đã khoá' : 'Locked') : isVie ? 'Bị hạn chế' : 'Suspended'}
              tone={isPermanentBan ? 'r' : 'o'}
            />
            {!isPermanentBan && user.lockoutEnd ? (
              <small className="muted" style={{ display: 'block', marginTop: 2 }}>
                {isVie ? `Đến ${formatUniformDate(user.lockoutEnd)}` : `until ${formatUniformDate(user.lockoutEnd)}`}
              </small>
            ) : null}
          </span>
        );
      },
    },
    {
      key: 'actions',
      label: isVie ? 'Thao tác' : 'Actions',
      numeric: true,
      render: (user) => (
        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
          <button
            type="button"
            className={`btn sm${user.isLockedOut ? '' : ' danger'}`}
            onClick={(e) => {
              e.stopPropagation();
              onInspect(user.id, 'sanction');
            }}
          >
            {user.isLockedOut ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            {user.isLockedOut ? (isVie ? 'Gỡ phạt' : 'Lift') : isVie ? 'Xử phạt' : 'Sanction'}
          </button>
          <button
            type="button"
            className="btn sm"
            title={isVie ? 'Phân quyền người dùng' : 'Edit User Permissions'}
            onClick={(e) => {
              e.stopPropagation();
              onInspect(user.id, 'roles');
            }}
          >
            <Sliders className="w-3.5 h-3.5" />
            {isVie ? 'Phân quyền' : 'Permissions'}
          </button>
        </div>
      ),
    },
  ];

  return (
    <AdminDataTable<UserAdminListItemDto>
      title={isVie ? 'Tài khoản người dùng' : 'User Accounts'}
      rows={items}
      rowKey={(user) => user.id}
      columns={columns}
      totalCount={meta.totalCount}
      page={Math.max(0, meta.page - 1)}
      pageSize={meta.pageSize}
      onPageChange={(page) => onPageChange(page + 1)}
      onRowClick={(user) => onInspect(user.id)}
      loading={isLoading}
      emptyTitle={isVie ? 'Không tìm thấy tài khoản người dùng' : 'No user accounts found'}
      emptyHint={isVie ? 'Thử điều chỉnh từ khóa tìm kiếm hoặc bộ lọc.' : 'Try adjusting your search keywords or filter criteria.'}
      labels={
        isVie
          ? undefined
          : {
              results: 'results',
              noResults: '0 results',
              selectedPrefix: 'Selected',
              clearSelection: 'Clear',
              loading: 'Loading…',
              prevPage: 'Previous page',
              nextPage: 'Next page',
              selectAll: 'Select all',
              selectRow: 'Select row',
              range: (from, to, total) => `${from}–${to} of ${total.toLocaleString('en-US')}`,
              page: (page, totalPages) => `Page ${page} of ${totalPages}`,
            }
      }
    />
  );
}

export default UserTable;
