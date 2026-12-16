'use client';

import React, { useState } from 'react';
import {
  ShieldAlert,
  CheckCircle2,
  Lock,
  FileText,
} from 'lucide-react';
import {
  DisputeArbitrationDetailDto,
  ResolveDisputeArbitrationRequest,
} from '@/features/admin/types/dispute-arbitration.types';
import { useLanguage } from '@/context/language-context';
import { formatUniformDateTime } from '@/lib/date-utils';
import { AdminModal } from '@/features/admin/components/shared/admin-modal';

export interface DisputeSettlementModalProps {
  open: boolean;
  onClose: () => void;
  dispute: DisputeArbitrationDetailDto | null;
  isSubmitting: boolean;
  onResolve: (disputeId: string, req: ResolveDisputeArbitrationRequest) => Promise<boolean>;
}

function formatCurrency(amount: number, isVie: boolean): string {
  return `${Math.round(amount).toLocaleString(isVie ? 'vi-VN' : 'en-US')} ₫`;
}

export function DisputeSettlementModal({
  open,
  onClose,
  dispute,
  isSubmitting,
  onResolve,
}: DisputeSettlementModalProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  const isResolved = dispute?.status === 'Resolved';
  const totalEscrow = dispute ? (dispute.escrowHeldAmount ?? dispute.finalPrice) : 0;
  const totalSettledAmount = dispute
    ? (dispute.clientRefundAmount ?? 0) + (dispute.artistPayAmount ?? 0)
    : 0;
  const effectiveTotal = totalSettledAmount > 0 ? totalSettledAmount : totalEscrow;
  const split = /^Split_([\d.]+)_([\d.]+)$/.exec(dispute?.resolution ?? '');

  const resolvedClientPercent = dispute
    ? (dispute.clientRefundPercent ??
      (split
        ? Number(split[1])
        : dispute.resolution === 'ClientWin100'
          ? 100
          : dispute.resolution === 'ArtistWin100'
            ? 0
            : dispute.clientRefundAmount != null && effectiveTotal > 0
              ? Math.round((dispute.clientRefundAmount / effectiveTotal) * 100)
              : 50))
    : 50;

  const resolvedCreatorPercent = 100 - resolvedClientPercent;

  // Pattern: Render-time state synchronization when inspected dispute changes
  const [prevDisputeId, setPrevDisputeId] = useState(dispute?.disputeId ?? '');
  const [clientRefundPercent, setClientRefundPercent] = useState<number>(
    dispute?.clientRefundPercent ?? resolvedClientPercent
  );
  const [adminNote, setAdminNote] = useState<string>(dispute?.adminNote ?? '');

  if (dispute && prevDisputeId !== dispute.disputeId) {
    setPrevDisputeId(dispute.disputeId);
    setClientRefundPercent(dispute.clientRefundPercent ?? resolvedClientPercent);
    setAdminNote(dispute.adminNote ?? '');
  }

  if (!dispute) return null;

  const clientAmount = isResolved
    ? (dispute.clientRefundAmount ?? 0)
    : Math.round((totalEscrow * clientRefundPercent) / 100);
  const creatorGross = totalEscrow - clientAmount;
  const platformFee = isResolved ? 0 : Math.round(creatorGross * 0.1);
  const creatorAmount = isResolved
    ? (dispute.artistPayAmount ?? 0)
    : Math.max(0, creatorGross - platformFee);

  const handleConfirmExecution = async () => {
    if (isResolved || isSubmitting || !adminNote.trim()) return;
    const success = await onResolve(dispute.disputeId, {
      clientRefundPercent,
      adminNote: adminNote.trim(),
      resolution:
        clientRefundPercent === 100
          ? 'ClientWin100'
          : clientRefundPercent === 0
            ? 'ArtistWin100'
            : 'SplitCustom',
    });

    if (success) {
      onClose();
    }
  };

  return (
    <AdminModal
      open={open}
      onClose={() => {
        if (!isSubmitting) onClose();
      }}
      wide
      title={isVie ? 'Phân xử & Chia ký quỹ' : 'Arbitration & Escrow Split'}
      description={`#DSP-${dispute.disputeId.substring(0, 8).toUpperCase()} · ${dispute.commissionTitle}`}
      cancelLabel={isResolved ? (isVie ? 'Đóng' : 'Close') : isVie ? 'Hủy' : 'Cancel'}
      confirmLabel={
        isVie ? 'Thực thi quyết toán & Giải ngân' : 'Execute Settlement & Disburse'
      }
      loadingLabel={isVie ? 'Đang thực thi…' : 'Executing…'}
      confirmTone="dangerfill"
      confirmDisabled={!adminNote.trim()}
      confirmLoading={isSubmitting}
      onConfirm={isResolved ? undefined : () => void handleConfirmExecution()}
    >
      <div className="form" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {/* Resolved Banner */}
        {isResolved && (
          <div
            className="box soft"
            style={{
              borderColor: 'rgba(47, 107, 99, 0.35)',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--green)', fontSize: 12.5 }}>
              <CheckCircle2 className="w-4 h-4" />
              <b>{isVie ? 'Hồ sơ tranh chấp đã được đóng' : 'Dispute Dossier Closed & Arbitrated'}</b>
            </div>
            <div className="muted" style={{ fontSize: 12, lineHeight: 1.45 }}>
              {isVie ? 'Giải quyết lúc' : 'Resolved on'}{' '}
              {dispute.resolvedAt ? formatUniformDateTime(dispute.resolvedAt) : 'N/A'}{' '}
              {isVie ? 'bởi' : 'by'}{' '}
              <b style={{ color: 'var(--ink)' }}>@{dispute.moderatorName || 'Admin'}</b>.
            </div>
            <div
              style={{
                borderTop: '1px solid rgba(47, 107, 99, 0.25)',
                paddingTop: 6,
                display: 'flex',
                justifyContent: 'space-between',
                gap: 8,
                fontSize: 12,
                flexWrap: 'wrap',
              }}
            >
              <span style={{ color: 'var(--green)' }}>
                {isVie ? 'Hoàn khách:' : 'Client Refund:'} {resolvedClientPercent}% (
                {formatCurrency(dispute.clientRefundAmount ?? clientAmount, isVie)})
              </span>
              <span style={{ color: 'var(--accent)' }}>
                {isVie ? 'Trả họa sĩ:' : 'Creator Payout:'} {resolvedCreatorPercent}% (
                {formatCurrency(dispute.artistPayAmount ?? creatorAmount, isVie)})
              </span>
            </div>
          </div>
        )}

        {/* Escrow Pool Summary */}
        <div className="box soft" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5 }}>
            <span className="muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Lock className="w-3.5 h-3.5" style={{ color: '#8A6A1F' }} />
              {isVie ? 'Số dư ký quỹ đang khóa' : 'Locked Escrow Pool'}
            </span>
            <b style={{ fontSize: 14 }}>{formatCurrency(totalEscrow, isVie)}</b>
          </div>

          <div
            className="muted"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: 11.5,
              borderTop: '1px solid var(--line)',
              paddingTop: 6,
              gap: 8,
              flexWrap: 'wrap',
            }}
          >
            <span>
              {isVie ? 'Tổng giá trị đơn:' : 'Commission Total:'} {formatCurrency(dispute.finalPrice, isVie)}
            </span>
            <span>
              {isVie ? 'Đã giải ngân:' : 'Disbursed:'} {formatCurrency(dispute.disbursedAmount, isVie)}
            </span>
          </div>
        </div>

        {/* Escrow Split Allocation & Slider */}
        <div className="box soft" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <b style={{ fontSize: 13 }}>
              {isResolved
                ? isVie
                  ? 'Kết quả phân chia'
                  : 'Settlement Split'
                : isVie
                  ? 'Tỷ lệ phân chia ký quỹ'
                  : 'Escrow Refund Split'}
            </b>
            <span className="tag">
              {clientRefundPercent}% / {100 - clientRefundPercent}%
            </span>
          </div>

          <div className="alloc">
            <div>
              <small style={{ color: 'var(--green)' }}>
                {isVie ? `Hoàn khách (${clientRefundPercent}%)` : `Client (${clientRefundPercent}%)`}
              </small>
              <b>{formatCurrency(clientAmount, isVie)}</b>
            </div>
            <div>
              <small style={{ color: 'var(--accent)' }}>
                {isVie ? `Họa sĩ (${100 - clientRefundPercent}%)` : `Creator (${100 - clientRefundPercent}%)`}
              </small>
              <b>{formatCurrency(creatorAmount, isVie)}</b>
            </div>
            <div>
              <small>{isVie ? 'Phí sàn (10%)' : 'Fee (10%)'}</small>
              <b>{formatCurrency(platformFee, isVie)}</b>
            </div>
          </div>

          <div>
            <input
              type="range"
              min="0"
              max="100"
              step="5"
              disabled={isResolved || isSubmitting}
              value={clientRefundPercent}
              onChange={(e) => setClientRefundPercent(Number(e.target.value))}
              className="slider"
              style={{ width: '100%' }}
            />
            <div
              className="muted"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: 11,
                marginTop: 6,
              }}
            >
              <span>{isVie ? '0% (100% Họa sĩ)' : '0% (100% Creator)'}</span>
              <span>50 / 50</span>
              <span>{isVie ? '100% (100% Khách)' : '100% (100% Client)'}</span>
            </div>
          </div>

          {!isResolved && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                flexWrap: 'wrap',
                paddingTop: 10,
                borderTop: '1px solid var(--line)',
              }}
            >
              <span className="muted" style={{ fontSize: 11.5, whiteSpace: 'nowrap' }}>
                {isVie ? 'Chọn nhanh:' : 'Presets:'}
              </span>
              <button
                type="button"
                className={`btn sm ${clientRefundPercent === 100 ? 'primary' : ''}`}
                disabled={isSubmitting}
                onClick={() => setClientRefundPercent(100)}
              >
                {isVie ? '100% Khách' : '100% Client'}
              </button>
              <button
                type="button"
                className={`btn sm ${clientRefundPercent === 50 ? 'primary' : ''}`}
                disabled={isSubmitting}
                onClick={() => setClientRefundPercent(50)}
              >
                {isVie ? 'Chia 50 / 50' : '50 / 50 Split'}
              </button>
              <button
                type="button"
                className={`btn sm ${clientRefundPercent === 0 ? 'primary' : ''}`}
                disabled={isSubmitting}
                onClick={() => setClientRefundPercent(0)}
              >
                {isVie ? '100% Họa sĩ' : '100% Creator'}
              </button>
            </div>
          )}
        </div>

        {/* Arbitration Note */}
        <div className="field">
          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <FileText className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              {isVie ? 'Lý do phân xử & Ghi chú kiểm duyệt' : 'Arbitration Reason & Audit Note'}
            </span>
            {!isResolved && (
              <span className="muted" style={{ fontSize: 11, fontWeight: 400 }}>
                {isVie ? 'Bắt buộc' : 'Required'}
              </span>
            )}
          </label>
          <textarea
            className="inp"
            rows={3}
            required
            disabled={isResolved || isSubmitting}
            value={adminNote}
            onChange={(e) => setAdminNote(e.target.value)}
            placeholder={
              isVie
                ? 'Ví dụ: Chia ký quỹ 50/50 do sản phẩm hoàn thành một phần và hai bên thiếu trao đổi…'
                : 'e.g. Partitioning escrow 50/50 based on partial deliverable completion…'
            }
          />
        </div>

        {!isResolved && (
          <div
            className="box soft"
            style={{
              borderColor: 'rgba(138, 106, 31, 0.35)',
              display: 'flex',
              alignItems: 'flex-start',
              gap: 8,
              fontSize: 11.5,
              lineHeight: 1.5,
              color: '#8A6A1F',
            }}
          >
            <ShieldAlert className="w-4 h-4 shrink-0" style={{ marginTop: 2 }} />
            <span>
              <b>{isVie ? 'Quyết toán nguyên tử:' : 'Atomic Settlement:'}</b>{' '}
              {isVie
                ? 'Khi thực thi, tiền ký quỹ sẽ được chuyển ngay vào ví các bên và không thể hoàn tác.'
                : 'Upon execution, locked escrow funds are immediately distributed to user wallets and cannot be reverted.'}
            </span>
          </div>
        )}
      </div>
    </AdminModal>
  );
}

export default DisputeSettlementModal;
