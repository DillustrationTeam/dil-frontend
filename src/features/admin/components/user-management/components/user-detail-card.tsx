'use client';

import React from 'react';
import { UserAdminDetailDto } from '@/features/admin/types/user-management.types';
import { useLanguage } from '@/context/language-context';
import { formatUniformDate, formatUniformDateTime } from '@/lib/date-utils';
import { StatCards, StatCardItem } from '@/features/admin/components/shared/stat-cards';
import { StatusBadge, StatusTone } from '@/features/admin/components/shared/status-badge';

export interface UserDetailCardProps {
  user: UserAdminDetailDto;
}

function formatVnd(amount: number): string {
  return `${amount.toLocaleString('vi-VN')} ₫`;
}

const AVATAR_COLORS = ['#882221', '#0BA5EC', '#15B79E', '#F79009', '#EE46BC', '#7A5AF8'];
function avatarColor(seed: string): string {
  const code = seed.split('').reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  return AVATAR_COLORS[code % AVATAR_COLORS.length];
}

function sanctionTone(actionType: string): StatusTone {
  switch (actionType.toLowerCase()) {
    case 'ban':
      return 'r';
    case 'suspend':
    case 'warn':
      return 'o';
    case 'unban':
      return 'g';
    default:
      return 'n';
  }
}

function sanctionLabel(actionType: string, isVie: boolean): string {
  switch (actionType.toLowerCase()) {
    case 'ban':
      return isVie ? 'Cấm vĩnh viễn' : 'Permanent ban';
    case 'suspend':
      return isVie ? 'Tạm đình chỉ' : 'Suspension';
    case 'warn':
      return isVie ? 'Cảnh cáo' : 'Warning';
    case 'unban':
      return isVie ? 'Gỡ phạt' : 'Lift sanction';
    default:
      return actionType;
  }
}

/** Rendered inside `AdminDrawer`'s `.db` (already a gapped flex column) — no outer wrapper needed. */
export function UserDetailCard({ user }: UserDetailCardProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  const activeSanction = user.isLockedOut
    ? user.sanctionsHistory.find((s) => ['ban', 'suspend'].includes(s.actionType.toLowerCase()))
    : undefined;

  const trustScore = user.trustScore ?? 100;
  const trustLabel =
    user.trustTierLabel ||
    (trustScore >= 80 ? 'Tốt' : trustScore >= 50 ? 'Cảnh báo' : trustScore >= 20 ? 'Hạn chế' : 'Đình chỉ');

  const stats: StatCardItem[] = [
    { label: isVie ? 'Số dư khả dụng' : 'Available balance', value: formatVnd(user.wallet?.balance ?? 0) },
    { label: isVie ? 'Tạm giữ / Ký quỹ' : 'Locked / escrow', value: formatVnd(user.wallet?.lockedBalance ?? 0) },
    { label: isVie ? 'Điểm uy tín' : 'Trust score', value: `${trustScore}/100 (${trustLabel})` },
    { label: isVie ? 'Vi phạm ghi nhận' : 'Recorded incidents', value: user.sanctionsHistory.length },
  ];

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <span className="av" style={{ width: 48, height: 48, fontSize: 16, background: avatarColor(user.userName) }}>
          {user.userName.substring(0, 2).toUpperCase()}
        </span>
        <div style={{ minWidth: 0 }}>
          <b style={{ fontSize: 15, display: 'block' }}>{user.fullName || `@${user.userName}`}</b>
          <span className="muted" style={{ fontSize: 13 }}>
            @{user.userName} · {user.roles.join(', ')}
          </span>
        </div>
      </div>

      <StatCards items={stats} />

      {user.isLockedOut ? (
        <div className="box soft">
          <b>{isVie ? 'Đang bị khoá' : 'Account locked'}</b>
          {user.lockoutEnd
            ? ` ${isVie ? 'đến' : 'until'} ${formatUniformDateTime(user.lockoutEnd)}`
            : null}
          {activeSanction ? ` · ${isVie ? 'lý do' : 'reason'}: ${activeSanction.reason}` : null}
        </div>
      ) : null}

      <div className="sec">
        <h4>{isVie ? 'Thông tin' : 'Information'}</h4>
        <dl className="kv">
          <dt>{isVie ? 'Vai trò' : 'Roles'}</dt>
          <dd>{user.roles.join(', ')}</dd>
          <dt>{isVie ? 'Email đăng nhập' : 'Login email'}</dt>
          <dd>{user.email}</dd>
          <dt>{isVie ? 'Số điện thoại' : 'Phone number'}</dt>
          <dd>{user.phoneNumber || (isVie ? 'Chưa cung cấp' : 'Not provided')}</dd>
          <dt>{isVie ? 'Tham gia' : 'Joined'}</dt>
          <dd>{formatUniformDate(user.createdAt)}</dd>
          <dt>{isVie ? 'Escrow / cọc đang mở' : 'Open escrow / deposit'}</dt>
          <dd>
            {(user.wallet?.lockedBalance ?? 0) > 0 ? (
              <b style={{ color: '#B54708' }}>{formatVnd(user.wallet!.lockedBalance)}</b>
            ) : isVie ? (
              'Không có'
            ) : (
              'None'
            )}
          </dd>
          <dt>{isVie ? 'Báo cáo vi phạm' : 'Reported violations'}</dt>
          <dd>{isVie ? `${user.sanctionsHistory.length} lần` : `${user.sanctionsHistory.length} time(s)`}</dd>
        </dl>
      </div>

      <div className="sec">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <h4 style={{ margin: 0 }}>{isVie ? 'Lịch sử xử lý & vi phạm' : 'Sanctions & violation history'}</h4>
          <span className="muted" style={{ fontSize: 12.5 }}>
            {isVie ? `${user.sanctionsHistory.length} vi phạm` : `${user.sanctionsHistory.length} incident(s)`}
          </span>
        </div>

        {user.sanctionsHistory.length === 0 ? (
          <div className="empty sm">
            <span>
              {isVie
                ? 'Hồ sơ sạch. Tài khoản chưa có vi phạm hoặc cảnh cáo nào.'
                : 'Clean record. No prior sanctions or warnings on this account.'}
            </span>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {user.sanctionsHistory.map((sanc) => (
              <div className="box soft" key={sanc.id} style={{ fontSize: 13 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <StatusBadge label={sanctionLabel(sanc.actionType, isVie)} tone={sanctionTone(sanc.actionType)} />
                    {sanc.durationDays ? (
                      <span className="muted" style={{ fontSize: 12 }}>
                        ({isVie ? `${sanc.durationDays} ngày` : `${sanc.durationDays} days`})
                      </span>
                    ) : null}
                  </span>
                  <span className="muted" style={{ fontSize: 12 }}>
                    {formatUniformDate(sanc.createdAt)}
                  </span>
                </div>
                <p style={{ margin: '6px 0 0' }}>{sanc.reason}</p>
                <div
                  className="muted"
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: 12,
                    marginTop: 6,
                    paddingTop: 6,
                    borderTop: '1px solid var(--line-soft)',
                  }}
                >
                  <span>
                    {isVie
                      ? `Người xử lý: ${sanc.actionByAdminName || 'Quản trị viên'}`
                      : `Issued by: ${sanc.actionByAdminName || 'Administrator'}`}
                  </span>
                  {sanc.expiresAt ? (
                    <span>
                      {isVie ? `Hết hạn: ${formatUniformDate(sanc.expiresAt)}` : `Expires: ${formatUniformDate(sanc.expiresAt)}`}
                    </span>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="sec">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <h4 style={{ margin: 0 }}>{isVie ? 'Biến động điểm uy tín' : 'Trust score history'}</h4>
          <span className="muted" style={{ fontSize: 12.5 }}>
            {trustScore}/100 · {trustLabel}
          </span>
        </div>

        {!user.trustScoreLogs || user.trustScoreLogs.length === 0 ? (
          <div className="empty sm">
            <span>
              {isVie
                ? 'Chưa có biến động điểm uy tín nào (mặc định 100/100).'
                : 'No trust score changes yet (default 100/100).'}
            </span>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {user.trustScoreLogs.map((log) => (
              <div className="box soft" key={log.id} style={{ fontSize: 13 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <StatusBadge
                      label={log.delta > 0 ? `+${log.delta} điểm` : `${log.delta} điểm`}
                      tone={log.delta > 0 ? 'g' : 'r'}
                    />
                    <span className="muted" style={{ fontSize: 12 }}>
                      {log.scoreBefore} → <b>{log.scoreAfter}</b>
                    </span>
                  </span>
                  <span className="muted" style={{ fontSize: 12 }}>
                    {formatUniformDateTime(log.createdAt)}
                  </span>
                </div>
                <p style={{ margin: '6px 0 0' }}>{log.reason}</p>
                {log.autoPenaltyAction ? (
                  <div className="muted" style={{ fontSize: 11.5, marginTop: 4 }}>
                    {isVie ? 'Chế tài đi kèm' : 'Auto action'}: <b>{log.autoPenaltyAction}</b>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

export default UserDetailCard;
