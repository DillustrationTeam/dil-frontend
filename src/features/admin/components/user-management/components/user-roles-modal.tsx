'use client';

import React, { useState } from 'react';
import { AdminModal } from '@/features/admin/components/shared/admin-modal';
import { UserAdminDetailDto } from '@/features/admin/types/user-management.types';
import { useLanguage } from '@/context/language-context';

const ROLE_OPTIONS = ['Client', 'Creator', 'Moderator', 'Administrator'];

export interface UserRolesModalProps {
  user: UserAdminDetailDto | null;
  open: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (userId: string, roles: string[]) => Promise<boolean>;
}

/** Footer-button-triggered confirm dialog — opened from `UserManagementConsole`'s `AdminDrawer` actions. */
export function UserRolesModal({ user, open, isSubmitting, onClose, onSubmit }: UserRolesModalProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  const [selected, setSelected] = useState<string[]>([]);
  const [wasOpen, setWasOpen] = useState(false);

  if (open && !wasOpen) {
    setWasOpen(true);
    setSelected(user ? [...user.roles] : []);
  } else if (!open && wasOpen) {
    setWasOpen(false);
  }

  if (!user) return null;

  const toggle = (role: string) => {
    setSelected((prev) => {
      if (prev.includes(role)) {
        return prev.length === 1 ? prev : prev.filter((r) => r !== role);
      }
      return [...prev, role];
    });
  };

  const handleConfirm = async () => {
    if (selected.length === 0) return;
    const ok = await onSubmit(user.id, selected);
    if (ok) onClose();
  };

  return (
    <AdminModal
      open={open}
      onClose={onClose}
      title={isVie ? 'Chỉnh sửa phân quyền' : 'Edit roles'}
      description={`@${user.userName}`}
      confirmLabel={isVie ? 'Lưu phân quyền' : 'Save roles'}
      confirmDisabled={selected.length === 0}
      confirmLoading={isSubmitting}
      loadingLabel={isVie ? 'Đang lưu…' : 'Saving…'}
      onConfirm={handleConfirm}
    >
      <div className="form">
        {ROLE_OPTIONS.map((role) => (
          <label className="chk-row" key={role}>
            <input type="checkbox" className="cbx" checked={selected.includes(role)} onChange={() => toggle(role)} />
            <span className="tag">{role}</span>
          </label>
        ))}
        <p className="muted" style={{ fontSize: 12 }}>
          {isVie ? '* Mỗi tài khoản phải giữ ít nhất một vai trò.' : '* Every account must hold at least one role.'}
        </p>
      </div>
    </AdminModal>
  );
}

export default UserRolesModal;
