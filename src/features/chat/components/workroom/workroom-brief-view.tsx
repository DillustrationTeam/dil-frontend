'use client';

import React, { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import {
  BookmarkPlus,
  Check,
  Copy,
  Expand,
  ExternalLink,
  FileText,
  Image as ImageIcon,
} from 'lucide-react';
import { creatorProfileService } from '@/features/creator-studio/services/creator-profile.service';
import { extractErrorMessage } from '@/lib/api-client';
import type { Commission, Milestone } from '@/types/commission.types';
import {
  formatShortDate,
  formatVnd,
  getCommissionStatusMeta,
  getMilestoneStatusMeta,
  getReferenceItems,
  isRenderableImageUrl,
} from './workroom-utils';

interface WorkroomBriefViewProps {
  commission: Commission | null;
  sortedMilestones: Milestone[];
  isCreator: boolean;
  onOpenLightbox: (url: string, caption?: string) => void;
}

export function WorkroomBriefView({
  commission,
  sortedMilestones,
  isCreator,
  onOpenLightbox,
}: WorkroomBriefViewProps) {
  const [savingId, setSavingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const referenceItems = useMemo(() => getReferenceItems(commission), [commission]);

  if (!commission) {
    return (
      <div className="rview-scroll">
        <div className="box soft" style={{ color: 'var(--muted)', fontSize: 13 }}>
          Đang tải thông tin đề bài và hợp đồng...
        </div>
      </div>
    );
  }

  const statusMeta = getCommissionStatusMeta(commission.status);
  const totalValue =
    commission.finalPrice ?? commission.totalPrice ?? commission.price ?? 0;

  const handleCopyUrl = async (id: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1600);
    } catch {
      toast.error('Không sao chép được liên kết.');
    }
  };

  const handleSaveAsset = async (id: string, label: string, url: string, isAi: boolean) => {
    try {
      setSavingId(id);
      await creatorProfileService.saveAsset({
        assetType: 'Ref',
        name: label,
        assetUrl: url,
        metadataJson: JSON.stringify({
          commissionId: commission.id,
          source: isAi ? 'ai-moodboard' : 'client-ref',
        }),
      });
      toast.success('Đã lưu vào thư viện tài nguyên của bạn.');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không lưu được tài nguyên.'));
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="rview-scroll">
      <div className="box">
        <div className="sec-title-row">
          <h3>Thông tin hợp đồng</h3>
          <span className={statusMeta.cls}>{statusMeta.label}</span>
        </div>

        <dl className="kv">
          <dt>Mã đơn hàng</dt>
          <dd className="mono">#CMD-{commission.id.slice(0, 8).toUpperCase()}</dd>

          <dt>Khách hàng</dt>
          <dd>{commission.clientName || 'Khách hàng'}</dd>

          <dt>Họa sĩ thực hiện</dt>
          <dd>{commission.creatorName || 'Họa sĩ'}</dd>

          <dt>Giấy phép sử dụng</dt>
          <dd>
            {commission.licenseType === 'Commercial'
              ? 'Thương mại (Commercial)'
              : 'Cá nhân (Personal)'}
            {commission.isFreestyle ? ' · Sáng tác tự do' : ''}
          </dd>

          <dt>Tổng giá trị đơn</dt>
          <dd className="tnum">
            {formatVnd(totalValue)}
            {commission.discountAmount > 0 && (
              <span style={{ marginLeft: 6, color: 'var(--accent)', fontSize: 12 }}>
                (Đã giảm {formatVnd(commission.discountAmount)})
              </span>
            )}
          </dd>

          <dt>Ký quỹ đang giữ</dt>
          <dd className="tnum">
            {commission.escrowStatus === 'Released'
              ? 'Đã giải ngân (Hoàn tất)'
              : commission.escrowStatus === 'PartialReleased'
                ? commission.isStagedEscrow
                  ? `Đang giữ ${formatVnd(commission.escrowHeldAmount ?? 0)} (Đã trả ${formatVnd(commission.disbursedAmount ?? 0)})`
                  : 'Đã nạp (Đang giải ngân)'
                : commission.escrowStatus === 'Deposited'
                  ? commission.isStagedEscrow
                    ? `Đã nạp Mốc #${commission.currentStage ?? 1} (${formatVnd(commission.escrowHeldAmount ?? 0)})`
                    : `Đã nạp ký quỹ (${formatVnd(commission.escrowHeldAmount ?? 0)})`
                  : commission.escrowStatus === 'Refunded'
                    ? 'Đã hoàn tiền'
                    : 'Chờ nạp ký quỹ'}
          </dd>

          <dt>Hạn bàn giao</dt>
          <dd>{formatShortDate(commission.deadlineAt)}</dd>

          <dt>Ngày tạo đơn</dt>
          <dd>{formatShortDate(commission.createdAt)}</dd>
        </dl>
      </div>

      <div className="box">
        <div className="sec-title-row">
          <h3>Đề bài & Yêu cầu chi tiết</h3>
        </div>
        <p className="brief-prose">
          {commission.description?.trim() || 'Không có mô tả chi tiết bổ sung.'}
        </p>
        {commission.layoutHint && (
          <div
            className="box soft"
            style={{ marginTop: 10, padding: '8px 11px', fontSize: 12.5, color: 'var(--ink-2)' }}
          >
            <strong style={{ color: 'var(--ink)' }}>Gợi ý bố cục: </strong>
            {commission.layoutHint}
          </div>
        )}
      </div>

      <div className="box">
        <div className="sec-title-row">
          <h3>Ảnh tham khảo & Moodboard ({referenceItems.length})</h3>
        </div>

        {referenceItems.length === 0 ? (
          <div style={{ fontSize: 12.5, color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <ImageIcon className="ico sm" />
            Khách hàng chưa đính kèm ảnh tham khảo cho đơn này.
          </div>
        ) : (
          <div className="ref-grid">
            {referenceItems.map((item) => {
              const isImg = item.isAi || isRenderableImageUrl(item.url);
              return (
                <div key={item.id} className="ref-card">
                  {isImg ? (
                    <div
                      className="ref-thumb"
                      role="button"
                      tabIndex={0}
                      onClick={() => onOpenLightbox(item.url, item.label)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onOpenLightbox(item.url, item.label);
                        }
                      }}
                    >
                      {item.isAi && <span className="ref-ai-tag">AI Moodboard</span>}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={item.url} alt={item.label} />
                    </div>
                  ) : (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ref-thumb"
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        textDecoration: 'none',
                        color: 'var(--ink-2)',
                        padding: 12,
                      }}
                    >
                      <FileText className="ico lg" style={{ color: 'var(--accent)' }} />
                      <span style={{ fontSize: 11, fontWeight: 500, textAlign: 'center' }}>
                        Liên kết / Tài liệu
                      </span>
                    </a>
                  )}

                  <div className="ref-foot">
                    <span title={item.label}>{item.label}</span>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 2, flex: 'none' }}>
                      {isImg ? (
                        <button
                          type="button"
                          className="note-mini-btn"
                          onClick={() => onOpenLightbox(item.url, item.label)}
                          title="Phóng to ảnh"
                        >
                          <Expand className="ico xs" />
                        </button>
                      ) : (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="note-mini-btn"
                          title="Mở liên kết"
                        >
                          <ExternalLink className="ico xs" />
                        </a>
                      )}
                      <button
                        type="button"
                        className="note-mini-btn"
                        onClick={() => void handleCopyUrl(item.id, item.url)}
                        title="Sao chép đường dẫn"
                      >
                        {copiedId === item.id ? (
                          <Check className="ico xs" style={{ color: 'var(--green-ink)' }} />
                        ) : (
                          <Copy className="ico xs" />
                        )}
                      </button>
                      {isCreator && (
                        <button
                          type="button"
                          className="note-mini-btn"
                          disabled={savingId === item.id}
                          onClick={() => void handleSaveAsset(item.id, item.label, item.url, item.isAi)}
                          title="Lưu vào thư viện họa sĩ"
                        >
                          <BookmarkPlus className="ico xs" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="box" style={{ padding: 0, overflow: 'hidden' }}>
        <div
          className="sec-title-row"
          style={{ padding: '12px 14px 8px', marginBottom: 0, borderBottom: '1px solid var(--line-soft)' }}
        >
          <h3 style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <FileText className="ico xs" />
            Phân bổ cột mốc & Giải ngân ({sortedMilestones.length})
          </h3>
        </div>

        <table className="ms-table">
          <thead>
            <tr>
              <th>Mốc thực hiện</th>
              <th>Trạng thái</th>
              <th>Chỉnh sửa</th>
              <th className="num">Giá trị</th>
            </tr>
          </thead>
          <tbody>
            {sortedMilestones.map((ms) => {
              const st = getMilestoneStatusMeta(ms.status);
              return (
                <tr key={ms.id}>
                  <td>
                    <strong style={{ fontWeight: 600, color: 'var(--ink)' }}>
                      Mốc #{ms.sequence}: {ms.title}
                    </strong>
                  </td>
                  <td>
                    <span className={st.cls}>{st.label}</span>
                  </td>
                  <td className="tnum" style={{ color: 'var(--muted)' }}>
                    {ms.revisionCount ?? 0}/{ms.maxRevisions ?? 3}
                  </td>
                  <td className="num tnum">{formatVnd(ms.price)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
