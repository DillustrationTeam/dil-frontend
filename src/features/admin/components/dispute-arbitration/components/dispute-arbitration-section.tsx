'use client';

import React from 'react';
import { DisputeArbitrationDetailDto } from '@/features/admin/types/dispute-arbitration.types';
import { useLanguage } from '@/context/language-context';
import { DisputeEvidencePanel } from './dispute-evidence-panel';
import { StatusBadge } from '@/features/admin/components/shared/status-badge';
import {
  Gavel,
  Loader2,
  Lock,
  Calendar,
  Layers,
  CheckCircle2,
} from 'lucide-react';
import { formatUniformDate, formatUniformDateTime } from '@/lib/date-utils';

interface DisputeArbitrationSectionProps {
  dispute: DisputeArbitrationDetailDto | null;
  isLoading: boolean;
}

export function DisputeArbitrationSection({
  dispute,
  isLoading,
}: DisputeArbitrationSectionProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  if (isLoading) {
    return (
      <div className="empty">
        <Loader2
          className="w-7 h-7 animate-spin"
          style={{ margin: '0 auto 12px', color: 'var(--accent)' }}
        />
        <b>{isVie ? 'Đang tải hồ sơ phân xử…' : 'Loading arbitration dossier…'}</b>
        <span className="muted">
          {isVie
            ? 'Đang lấy mốc tiến độ hợp đồng, lịch sử trò chuyện và số dư ký quỹ.'
            : 'Fetching contract milestones, chat transcript, and escrow balances.'}
        </span>
      </div>
    );
  }

  if (!dispute) {
    return (
      <div className="empty">
        <Gavel className="w-7 h-7" style={{ margin: '0 auto 12px' }} />
        <b>{isVie ? 'Chưa chọn hồ sơ tranh chấp' : 'No dispute dossier selected'}</b>
        <span className="muted">
          {isVie
            ? 'Chọn một vụ tranh chấp trong bảng để xem bằng chứng và thực thi phân chia ký quỹ.'
            : 'Select a ticket from the queue to inspect evidence and execute escrow settlement.'}
        </span>
      </div>
    );
  }

  const isResolved = dispute.status === 'Resolved';
  const totalEscrow = dispute.escrowHeldAmount ?? dispute.finalPrice;
  const formattedEscrow = `${Math.round(totalEscrow).toLocaleString(isVie ? 'vi-VN' : 'en-US')} ₫`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Top Escrow & Context Banner */}
      <div
        className="box soft"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span
            style={{
              width: 34,
              height: 34,
              borderRadius: 10,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: isResolved ? 'rgba(47,107,99,.12)' : 'rgba(168,50,28,.1)',
              color: isResolved ? 'var(--green)' : 'var(--red)',
              flexShrink: 0,
            }}
          >
            <Lock className="w-4 h-4" />
          </span>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <b style={{ fontSize: 14 }}>{dispute.commissionTitle}</b>
              <StatusBadge
                label={
                  isResolved
                    ? isVie
                      ? 'Đã quyết toán'
                      : 'Settled'
                    : isVie
                      ? 'Đang khóa ký quỹ'
                      : 'Escrow Locked'
                }
                tone={isResolved ? 'g' : 'r'}
              />
            </div>
            <div className="muted" style={{ fontSize: 12, marginTop: 2, display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              <span>
                {isVie ? 'Số dư ký quỹ:' : 'Escrow:'} <b style={{ color: 'var(--ink)' }}>{formattedEscrow}</b>
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Layers className="w-3.5 h-3.5" />
                {dispute.milestones.length} {isVie ? 'giai đoạn' : 'milestones'}
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Calendar className="w-3.5 h-3.5" />
                {isVie ? 'Mở lúc' : 'Opened'} {formatUniformDate(dispute.createdAt)}
              </span>
            </div>
          </div>
        </div>

        <span className="tag">
          #DSP-{dispute.disputeId.substring(0, 8).toUpperCase()}
        </span>
      </div>

      {/* Resolved summary banner when already settled */}
      {isResolved && (
        <div
          className="box soft"
          style={{
            borderColor: 'rgba(47, 107, 99, 0.35)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            fontSize: 12,
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--green)' }}>
            <CheckCircle2 className="w-4 h-4" />
            <b>{isVie ? 'Đã quyết toán' : 'Settled'}</b>
            <span className="muted">
              · {dispute.resolvedAt ? formatUniformDateTime(dispute.resolvedAt) : 'N/A'} · @{dispute.moderatorName || 'Admin'}
            </span>
          </span>
          {dispute.adminNote && (
            <span className="muted" style={{ fontStyle: 'italic' }}>
              &ldquo;{dispute.adminNote}&rdquo;
            </span>
          )}
        </div>
      )}

      <DisputeEvidencePanel dispute={dispute} />
    </div>
  );
}

export default DisputeArbitrationSection;
