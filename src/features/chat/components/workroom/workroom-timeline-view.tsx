'use client';

import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Eye, History, Upload } from 'lucide-react';
import { formatUniformDateTime } from '@/lib/date-utils';
import type { Commission, Milestone } from '@/types/commission.types';
import { WorkroomProgressPanel } from '../workroom-progress-panel';
import { formatVnd, getMilestoneStatusMeta, resolveAttachmentUrl } from './workroom-utils';

interface WorkroomTimelineViewProps {
  commission: Commission | null;
  sortedMilestones: Milestone[];
  activeStageMilestone: Milestone | null;
  allMilestonesApproved: boolean;
  isCreator: boolean;
  onSelectMilestoneOnCanvas: (milestoneId: string) => void;
  onOpenSubmitForMilestone: (milestoneId: string) => void;
  onOpenCancelModal: () => void;
  onOpenLightbox?: (url: string, caption?: string) => void;
}

export function WorkroomTimelineView({
  commission,
  sortedMilestones,
  activeStageMilestone,
  allMilestonesApproved,
  isCreator,
  onSelectMilestoneOnCanvas,
  onOpenSubmitForMilestone,
  onOpenCancelModal,
  onOpenLightbox,
}: WorkroomTimelineViewProps) {
  const [expandedHistoryIds, setExpandedHistoryIds] = useState<Record<string, boolean>>({});

  const toggleHistory = (milestoneId: string) => {
    setExpandedHistoryIds((prev) => ({ ...prev, [milestoneId]: !prev[milestoneId] }));
  };
  if (!commission) {
    return (
      <div className="rview-scroll">
        <div className="box soft" style={{ color: 'var(--muted)', fontSize: 13 }}>
          Đang tải tiến độ dự án...
        </div>
      </div>
    );
  }

  const isCancelled = commission.status === 'Cancelled';
  const approvedCount = sortedMilestones.filter((m) => m.status === 'Approved').length;
  const totalRevisions = sortedMilestones.reduce((sum, m) => sum + (m.revisionCount ?? 0), 0);

  return (
    <div className="rview-scroll">
      <WorkroomProgressPanel
        commissionId={commission.id}
        onCancelClick={onOpenCancelModal}
        allApproved={allMilestonesApproved}
        isCancelled={isCancelled}
        totalMilestones={sortedMilestones.length}
        approvedMilestones={approvedCount}
        totalRevisions={totalRevisions}
      />

      <div className="box">
        <div className="sec-title-row">
          <h3>Lộ trình cột mốc ({sortedMilestones.length})</h3>
        </div>

        <div className="tl">
          {sortedMilestones.map((ms) => {
            const st = getMilestoneStatusMeta(ms.status);
            const isCurrent = activeStageMilestone?.id === ms.id;
            const hasWip = Boolean(ms.wipPreviewUrl || ms.watermarkedUrl || ms.originalWipUrl);

            let dotClass = 'dot';
            if (ms.status === 'Approved') dotClass = 'dot ok';
            else if (ms.status === 'RevisionRequested') dotClass = 'dot warn';
            else if (commission.status === 'Disputed') dotClass = 'dot bad';
            else if (isCurrent) dotClass = 'dot cur';

            return (
              <div key={ms.id} className="it">
                <span className={dotClass} aria-hidden="true" />
                <div className="tl-body">
                  <div className="tl-head">
                    <b>
                      Mốc #{ms.sequence}: {ms.title}
                    </b>
                    <span className={st.cls}>{st.label}</span>
                  </div>

                  <small className="tnum">
                    Giá trị: {formatVnd(ms.price)} · Sửa đổi đã dùng: {ms.revisionCount ?? 0}/
                    {ms.maxRevisions ?? 3}
                  </small>

                  {ms.revisionFeedback && (
                    <small style={{ color: 'var(--orange-ink)', marginTop: 4 }}>
                      Phản hồi sửa: &ldquo;{ms.revisionFeedback}&rdquo;
                    </small>
                  )}

                  <div className="tl-actions">
                    <button
                      type="button"
                      className="btn xs"
                      onClick={() => onSelectMilestoneOnCanvas(ms.id)}
                    >
                      <Eye className="ico xs" />
                      {hasWip ? 'Xem phác thảo trên khung vẽ' : 'Chọn mốc'}
                    </button>

                    {ms.submissions && ms.submissions.length > 0 && (
                      <button
                        type="button"
                        className="btn xs"
                        onClick={() => toggleHistory(ms.id)}
                        aria-expanded={Boolean(expandedHistoryIds[ms.id])}
                      >
                        {expandedHistoryIds[ms.id] ? (
                          <ChevronDown className="ico xs" />
                        ) : (
                          <ChevronRight className="ico xs" />
                        )}
                        <History className="ico xs" />
                        Lịch sử nộp ({ms.submissions.length})
                      </button>
                    )}

                    {isCreator &&
                      commission.status === 'InProgress' &&
                      ms.status !== 'Approved' &&
                      ms.status !== 'Submitted' &&
                      (isCurrent || ms.status === 'RevisionRequested') && (
                        <button
                          type="button"
                          className="btn xs soft"
                          disabled={commission.escrowStatus === 'Pending'}
                          title={
                            commission.escrowStatus === 'Pending'
                              ? 'Chờ khách hàng nạp ký quỹ cho mốc này'
                              : undefined
                          }
                          onClick={() => onOpenSubmitForMilestone(ms.id)}
                        >
                          <Upload className="ico xs" />
                          {commission.escrowStatus === 'Pending'
                            ? 'Chờ ký quỹ'
                            : 'Nộp phác thảo'}
                        </button>
                      )}
                  </div>

                  {expandedHistoryIds[ms.id] && ms.submissions && ms.submissions.length > 0 && (
                    <div
                      style={{
                        marginTop: 10,
                        padding: '10px 12px',
                        borderRadius: 10,
                        background: 'var(--bg-soft, #F7F8FA)',
                        border: '1px solid var(--border, #E5E7EB)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 10,
                      }}
                    >
                      {ms.submissions.map((sub) => {
                        const subMeta = getMilestoneStatusMeta(sub.status);
                        const previewSrc = resolveAttachmentUrl(
                          sub.watermarkedUrl || sub.wipPreviewUrl || '',
                        );
                        const redlineSrc = sub.revisionFeedbackImageUrl
                          ? resolveAttachmentUrl(sub.revisionFeedbackImageUrl)
                          : '';

                        return (
                          <div
                            key={sub.id}
                            style={{
                              display: 'flex',
                              gap: 10,
                              alignItems: 'flex-start',
                              paddingBottom: 8,
                              borderBottom: '1px dashed var(--border, #E5E7EB)',
                            }}
                          >
                            {previewSrc && (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenLightbox?.(
                                    previewSrc,
                                    `Mốc #${ms.sequence} · Phiên bản v${sub.version} (${subMeta.label})`,
                                  )
                                }
                                style={{
                                  width: 64,
                                  height: 48,
                                  borderRadius: 8,
                                  overflow: 'hidden',
                                  border: '1px solid var(--border, #D0D5DD)',
                                  padding: 0,
                                  cursor: onOpenLightbox ? 'zoom-in' : 'default',
                                  flexShrink: 0,
                                  background: '#fff',
                                }}
                                title="Xem bản phác thảo có watermark"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={previewSrc}
                                  alt={`Phiên bản v${sub.version}`}
                                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                />
                              </button>
                            )}

                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 8,
                                  flexWrap: 'wrap',
                                }}
                              >
                                <b style={{ fontSize: 12.5 }}>Phiên bản v{sub.version}</b>
                                <span className={subMeta.cls}>{subMeta.label}</span>
                                <small className="tnum" style={{ color: 'var(--muted)' }}>
                                  {formatUniformDateTime(sub.submittedAt)}
                                </small>
                              </div>

                              {sub.creatorNote && (
                                <small
                                  style={{
                                    display: 'block',
                                    marginTop: 3,
                                    color: 'var(--ink-soft, #475467)',
                                  }}
                                >
                                  Ghi chú họa sĩ: {sub.creatorNote}
                                </small>
                              )}

                              {sub.revisionFeedback && (
                                <small
                                  style={{
                                    display: 'block',
                                    marginTop: 3,
                                    color: 'var(--orange-ink, #B54708)',
                                  }}
                                >
                                  Phản hồi sửa: &ldquo;{sub.revisionFeedback}&rdquo;
                                </small>
                              )}

                              {redlineSrc && onOpenLightbox && (
                                <button
                                  type="button"
                                  className="btn xs"
                                  style={{ marginTop: 4 }}
                                  onClick={() =>
                                    onOpenLightbox(
                                      redlineSrc,
                                      `Ảnh khoanh vùng sửa · Mốc #${ms.sequence} v${sub.version}`,
                                    )
                                  }
                                >
                                  Xem ảnh khoanh vùng sửa
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
