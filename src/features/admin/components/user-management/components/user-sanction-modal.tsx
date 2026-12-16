'use client';

import React, { useState } from 'react';
import { AdminModal } from '@/features/admin/components/shared/admin-modal';
import {
  ApplyUserSanctionRequest,
  UserAdminDetailDto,
  UserSanctionActionType,
} from '@/features/admin/types/user-management.types';
import { useLanguage } from '@/context/language-context';

const DURATION_PRESETS = [3, 7, 14, 30];
const ACTION_TYPES: UserSanctionActionType[] = ['Warn', 'Suspend', 'Ban', 'Unban'];

export interface UserSanctionModalProps {
  user: UserAdminDetailDto | null;
  open: boolean;
  initialActionType: UserSanctionActionType;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (userId: string, payload: ApplyUserSanctionRequest) => Promise<boolean>;
}

/** Footer-button-triggered confirm dialog — opened from `UserManagementConsole`'s `AdminDrawer` actions. */
export function UserSanctionModal({
  user,
  open,
  initialActionType,
  isSubmitting,
  onClose,
  onSubmit,
}: UserSanctionModalProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  const [actionType, setActionType] = useState<UserSanctionActionType>(initialActionType);
  const [durationDays, setDurationDays] = useState(7);
  const [customDays, setCustomDays] = useState('');
  const [reason, setReason] = useState('');
  const [wasOpen, setWasOpen] = useState(false);

  // Reset the form each time the dialog transitions from closed to open.
  if (open && !wasOpen) {
    setWasOpen(true);
    setActionType(initialActionType);
    setDurationDays(7);
    setCustomDays('');
    setReason(
      initialActionType === 'Unban'
        ? isVie
          ? 'Người dùng đã hoàn thành xem xét / chấp thuận khiếu nại.'
          : 'User completed review / appeal granted.'
        : '',
    );
  } else if (!open && wasOpen) {
    setWasOpen(false);
  }

  if (!user) return null;

  const actionLabel = (type: UserSanctionActionType) => {
    switch (type) {
      case 'Warn':
        return isVie ? 'Cảnh cáo' : 'Warn';
      case 'Suspend':
        return isVie ? 'Tạm khoá' : 'Suspend';
      case 'Ban':
        return isVie ? 'Cấm vĩnh viễn' : 'Ban';
      case 'Unban':
        return isVie ? 'Gỡ phạt' : 'Unban';
    }
  };

  const titleByType: Record<UserSanctionActionType, string> = {
    Warn: isVie ? 'Gửi cảnh báo vi phạm' : 'Send violation warning',
    Suspend: isVie ? 'Hạn chế chức năng tài khoản' : 'Restrict account functionality',
    Ban: isVie ? 'Khoá tài khoản' : 'Lock account',
    Unban: isVie ? 'Mở khoá tài khoản' : 'Unlock account',
  };

  const handleDurationPreset = (days: number) => {
    setDurationDays(days);
    setCustomDays('');
  };

  const handleCustomDaysChange = (value: string) => {
    setCustomDays(value);
    const parsed = parseInt(value, 10);
    if (!Number.isNaN(parsed) && parsed > 0) setDurationDays(parsed);
  };

  const handleConfirm = async () => {
    const effectiveDays = actionType === 'Suspend' ? durationDays : null;
    const ok = await onSubmit(user.id, { actionType, reason, durationDays: effectiveDays });
    if (ok) onClose();
  };

  return (
    <AdminModal
      open={open}
      onClose={onClose}
      title={titleByType[actionType]}
      description={`@${user.userName} (${user.email})`}
      confirmLabel={isVie ? 'Xác nhận' : 'Confirm'}
      confirmTone={actionType === 'Ban' ? 'dangerfill' : 'primary'}
      confirmDisabled={!reason.trim() || (actionType === 'Suspend' && (!durationDays || durationDays <= 0))}
      confirmLoading={isSubmitting}
      loadingLabel={isVie ? 'Đang xử lý…' : 'Processing…'}
      onConfirm={handleConfirm}
    >
      <div className="form">
        <div className="field">
          <label>{isVie ? 'Hình thức xử lý' : 'Action type'}</label>
          <div className="seg">
            {ACTION_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                className={actionType === type ? 'on' : undefined}
                disabled={type === 'Unban' && !user.isLockedOut}
                onClick={() => setActionType(type)}
              >
                {actionLabel(type)}
              </button>
            ))}
          </div>
        </div>

        {actionType === 'Suspend' ? (
          <div className="field">
            <label>{isVie ? 'Thời hạn tạm khoá' : 'Suspension length'}</label>
            <div className="seg">
              {DURATION_PRESETS.map((d) => (
                <button
                  key={d}
                  type="button"
                  className={durationDays === d && !customDays ? 'on' : undefined}
                  onClick={() => handleDurationPreset(d)}
                >
                  {isVie ? `${d} ngày` : `${d}d`}
                </button>
              ))}
            </div>
            <input
              type="number"
              min={1}
              max={365}
              className="inp"
              placeholder={isVie ? 'Số ngày tuỳ chỉnh' : 'Custom days'}
              value={customDays}
              onChange={(e) => handleCustomDaysChange(e.target.value)}
            />
          </div>
        ) : null}

        <div className="field">
          <label>
            {isVie ? 'Lý do' : 'Reason'} ({reason.length}/300)
          </label>
          <textarea
            className="inp"
            rows={3}
            maxLength={300}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={
              isVie
                ? 'Nêu rõ điều khoản vi phạm hoặc căn cứ áp dụng biện pháp này...'
                : 'State the policy clause violated or the rationale for this action...'
            }
          />
        </div>
      </div>
    </AdminModal>
  );
}

export default UserSanctionModal;
