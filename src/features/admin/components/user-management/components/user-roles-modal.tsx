'use client';

import React, { useState } from 'react';
import { Check, Palette, Shield, ShieldCheck, ShoppingBag } from 'lucide-react';
import { AdminModal } from '@/features/admin/components/shared/admin-modal';
import { StatusBadge, StatusTone } from '@/features/admin/components/shared/status-badge';
import { UserAdminDetailDto } from '@/features/admin/types/user-management.types';
import { useLanguage } from '@/context/language-context';

interface RoleOptionDef {
  id: 'Client' | 'Creator' | 'Moderator' | 'Administrator';
  tone: StatusTone;
  labelVi: string;
  labelEn: string;
  descVi: string;
  descEn: string;
}

const ROLE_OPTIONS: RoleOptionDef[] = [
  {
    id: 'Client',
    tone: 'g',
    labelVi: 'Khách hàng',
    labelEn: 'Client',
    descVi: 'Xem tác phẩm, đặt vẽ tranh, nạp tiền ký quỹ.',
    descEn: 'Browse artworks, request commissions, deposit escrow funds.',
  },
  {
    id: 'Creator',
    tone: 'b',
    labelVi: 'Họa sĩ',
    labelEn: 'Creator',
    descVi: 'Đăng tác phẩm, nhận đơn đặt vẽ, quản lý rút tiền.',
    descEn: 'Publish illustrations, accept commission orders, manage payouts.',
  },
  {
    id: 'Moderator',
    tone: 'o',
    labelVi: 'Kiểm duyệt viên',
    labelEn: 'Moderator',
    descVi: 'Kiểm duyệt nội dung, đánh giá chỉ số AI, phân xử tranh chấp.',
    descEn: 'Review flagged content, evaluate AI moderation scores, arbitrate disputes.',
  },
  {
    id: 'Administrator',
    tone: 'r',
    labelVi: 'Quản trị viên',
    labelEn: 'Administrator',
    descVi: 'Toàn quyền quản trị: chính sách phí, xử phạt tài khoản, thống kê hệ thống.',
    descEn: 'Full governance: fee policies, user sanctions, system overview KPIs.',
  },
];

function RoleIcon({ id }: { id: RoleOptionDef['id'] }) {
  if (id === 'Client') return <ShoppingBag className="w-4 h-4" style={{ color: 'var(--green)' }} />;
  if (id === 'Creator') return <Palette className="w-4 h-4" style={{ color: '#0BA5EC' }} />;
  if (id === 'Moderator') return <Shield className="w-4 h-4" style={{ color: 'var(--orange)' }} />;
  return <ShieldCheck className="w-4 h-4" style={{ color: 'var(--red)' }} />;
}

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
      title={isVie ? 'Chỉnh sửa phân quyền' : 'Edit Role'}
      description={`@${user.userName}`}
      confirmLabel={isVie ? 'Lưu phân quyền' : 'Save Role Assignment'}
      confirmDisabled={selected.length === 0}
      confirmLoading={isSubmitting}
      loadingLabel={isVie ? 'Đang lưu…' : 'Saving…'}
      onConfirm={handleConfirm}
    >
      <div className="form" style={{ gap: 10 }}>
        {ROLE_OPTIONS.map((opt) => {
          const isChecked = selected.includes(opt.id);
          return (
            <button
              key={opt.id}
              type="button"
              role="checkbox"
              aria-checked={isChecked}
              onClick={() => toggle(opt.id)}
              style={{
                width: '100%',
                textAlign: 'left',
                padding: '12px 14px',
                borderRadius: 12,
                border: isChecked ? '1.5px solid var(--accent)' : '1px solid var(--line)',
                background: isChecked ? 'var(--accent-soft)' : '#fff',
                cursor: 'pointer',
                transition: 'border-color .15s, background .15s',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span
                    style={{
                      width: 18,
                      height: 18,
                      borderRadius: '50%',
                      display: 'grid',
                      placeItems: 'center',
                      border: isChecked ? '1.5px solid var(--accent)' : '1.5px solid #D0D5DD',
                      background: isChecked ? 'var(--accent)' : '#fff',
                      color: '#fff',
                      flexShrink: 0,
                    }}
                  >
                    {isChecked ? <Check className="w-3 h-3" strokeWidth={2.5} /> : null}
                  </span>
                  <RoleIcon id={opt.id} />
                  <b style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--ink)' }}>
                    {isVie ? opt.labelVi : opt.labelEn}
                  </b>
                </div>
                <StatusBadge label={opt.id} tone={opt.tone} />
              </div>
              <div className="muted" style={{ fontSize: 12.5, marginTop: 4, paddingLeft: 28 }}>
                {isVie ? opt.descVi : opt.descEn}
              </div>
            </button>
          );
        })}
        <p className="muted" style={{ fontSize: 12, marginTop: 2 }}>
          {isVie ? '* Mỗi tài khoản phải giữ ít nhất một vai trò.' : '* Every account must hold at least one role.'}
        </p>
      </div>
    </AdminModal>
  );
}

export default UserRolesModal;
