'use client';

import React from 'react';
import { Eye, Upload } from 'lucide-react';
import type { Commission, Milestone } from '@/types/commission.types';
import { WorkroomProgressPanel } from '../workroom-progress-panel';
import { formatVnd, getMilestoneStatusMeta } from './workroom-utils';

interface WorkroomTimelineViewProps {
  commission: Commission | null;
  sortedMilestones: Milestone[];
  activeStageMilestone: Milestone | null;
  allMilestonesApproved: boolean;
  isCreator: boolean;
  onSelectMilestoneOnCanvas: (milestoneId: string) => void;
  onOpenSubmitForMilestone: (milestoneId: string) => void;
  onOpenCancelModal: () => void;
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
}: WorkroomTimelineViewProps) {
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
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
