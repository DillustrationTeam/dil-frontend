'use client';

import React, { useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Lock,
  Maximize2,
  Minimize2,
  Plus,
  RotateCcw,
  Shield,
  ShieldOff,
  Sparkles,
  Star,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ProtectedArtworkViewer } from '@/features/marketplace/components/protected-artwork-viewer';
import type { Commission, Milestone } from '@/types/commission.types';
import {
  WorkroomStickyNotes,
  type WorkroomStickyNoteActions,
  type WorkroomStickyNoteSummary,
} from '../workroom-sticky-notes';
import { parseReviewComment } from './workroom-utils';

interface WorkroomCanvasViewProps {
  commission: Commission | null;
  sortedMilestones: Milestone[];
  displayedMilestone: Milestone | null;
  wipPreviewUrl: string;
  isCreator: boolean;
  privacyShield: boolean;
  notesVisible: boolean;
  onSelectMilestone: (milestoneId: string) => void;
  onTogglePrivacyShield: () => void;
  onToggleNotesVisible: () => void;
  onOpenSubmitModal: () => void;
  onOpenApprovalModal: () => void;
  onOpenFinalDelivery: () => void;
  onOpenReviewModal: () => void;
  onOpenCreatorReply: () => void;
  onOpenQuickRef: () => void;
  onOpenLightbox: (url: string, caption?: string) => void;
}

export function WorkroomCanvasView({
  commission,
  sortedMilestones,
  displayedMilestone,
  wipPreviewUrl,
  isCreator,
  privacyShield,
  notesVisible,
  onSelectMilestone,
  onTogglePrivacyShield,
  onToggleNotesVisible,
  onOpenSubmitModal,
  onOpenApprovalModal,
  onOpenFinalDelivery,
  onOpenReviewModal,
  onOpenCreatorReply,
  onOpenQuickRef,
  onOpenLightbox,
}: WorkroomCanvasViewProps) {
  const [zoom, setZoom] = useState(100);
  const [stickySummary, setStickySummary] = useState<WorkroomStickyNoteSummary>({
    total: 0,
    done: 0,
    allCollapsed: false,
  });

  const wipContainerRef = useRef<HTMLDivElement>(null);
  const stickyActionsRef = useRef<WorkroomStickyNoteActions | null>(null);

  if (!commission) {
    return (
      <div className="canvas-stage">
        <div className="empty-wip" style={{ margin: 'auto' }}>
          <b>Đang tải không gian phác thảo...</b>
        </div>
      </div>
    );
  }

  const parsedReview = commission.review
    ? parseReviewComment(commission.review.comment)
    : null;

  const isCurrentStage = Boolean(
    displayedMilestone &&
      (commission.currentStage == null || displayedMilestone.sequence === commission.currentStage),
  );

  const canCreatorSubmitCurrent = Boolean(
    isCreator &&
      commission.status === 'InProgress' &&
      isCurrentStage &&
      displayedMilestone &&
      displayedMilestone.status !== 'Approved',
  );
  const awaitingEscrowForStage = Boolean(
    commission.escrowStatus === 'Pending' ||
      (commission.escrowHeldAmount ?? 0) < (displayedMilestone?.price ?? 0),
  );

  const canClientReviewCurrent = Boolean(
    !isCreator &&
      commission.status === 'InProgress' &&
      isCurrentStage &&
      displayedMilestone &&
      displayedMilestone.status === 'Submitted',
  );

  const isFinalStageAvailable =
    commission.status === 'SubmittedFinal' ||
    commission.status === 'Delivered' ||
    commission.status === 'Completed' ||
    (sortedMilestones.length > 0 && sortedMilestones.every((m) => m.status === 'Approved'));

  return (
    <div className="canvas-stage">
      <div className="canvas-bar">
        <div className="roadmap-steps" role="tablist" aria-label="Cột mốc sản phẩm">
          {sortedMilestones.map((ms, index) => {
            const isSelected = displayedMilestone?.id === ms.id;
            const stepCls =
              ms.status === 'Approved'
                ? 'ms-step done'
                : ms.status === 'RevisionRequested'
                  ? 'ms-step rev'
                  : isSelected
                    ? 'ms-step on'
                    : 'ms-step';

            return (
              <React.Fragment key={ms.id}>
                {index > 0 && (
                  <span
                    className={`ms-line ${sortedMilestones[index - 1]?.status === 'Approved' ? 'done' : ''}`}
                    aria-hidden="true"
                  />
                )}
                <button
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className={stepCls}
                  onClick={() => onSelectMilestone(ms.id)}
                >
                  <span className="ms-step__num">
                    {ms.status === 'Approved' ? <Check className="ico xs" /> : ms.sequence}
                  </span>
                  <span>{ms.title}</span>
                </button>
              </React.Fragment>
            );
          })}
        </div>

        <div className="canvas-tools">
          {isCreator && (
            <button
              type="button"
              className="stage-btn"
              onClick={() => stickyActionsRef.current?.openCreateModal()}
              title="Thêm ghi chú lên khung phác thảo"
            >
              <Plus className="ico xs" /> Ghi chú
            </button>
          )}

          <button
            type="button"
            className={`stage-btn ${notesVisible ? 'active' : ''}`}
            onClick={onToggleNotesVisible}
            title="Hiện / ẩn các ghi chú WIP"
          >
            {notesVisible ? <Eye className="ico xs" /> : <EyeOff className="ico xs" />}
            <span>{stickySummary.total}</span>
          </button>

          {stickySummary.total > 0 && (
            <>
              <button
                type="button"
                className="stage-btn"
                onClick={() => stickyActionsRef.current?.toggleAllCollapse()}
                title={stickySummary.allCollapsed ? 'Mở rộng ghi chú' : 'Thu gọn thành ghim'}
              >
                {stickySummary.allCollapsed ? (
                  <Maximize2 className="ico xs" />
                ) : (
                  <Minimize2 className="ico xs" />
                )}
              </button>
              {isCreator && (
                <button
                  type="button"
                  className="stage-btn"
                  onClick={() => stickyActionsRef.current?.resetNotes()}
                  title="Đặt lại ghi chú mặc định"
                >
                  <RotateCcw className="ico xs" />
                </button>
              )}
            </>
          )}
        </div>
      </div>

      <div ref={wipContainerRef} className="art-viewport">
        {wipPreviewUrl && displayedMilestone ? (
          <div
            className="art-frame"
            style={{
              transform: `scale(${zoom / 100})`,
              transformOrigin: 'center center',
            }}
          >
            <ProtectedArtworkViewer
              artworkId={displayedMilestone.id}
              fallbackImageUrl={wipPreviewUrl}
              alt={`Bản phác thảo Mốc #${displayedMilestone.sequence}: ${displayedMilestone.title}`}
              fitMode="contain"
              skipViewSession={true}
              showWatermarkBadge={true}
              className="h-full w-full rounded-xl"
              onOpenLightbox={() => onOpenApprovalModal()}
            />
          </div>
        ) : (
          <div className="empty-wip">
            <Layers className="ico lg" style={{ color: 'var(--accent)' }} />
            <b>
              {displayedMilestone
                ? `Mốc #${displayedMilestone.sequence} (${displayedMilestone.title}) chưa có bản phác thảo`
                : 'Chưa có dữ liệu phác thảo'}
            </b>
            <p>
              {isCreator
                ? 'Tải lên ảnh WIP để khách hàng xem trước với lớp bảo vệ watermark và phản hồi.'
                : 'Họa sĩ chưa gửi ảnh WIP cho mốc này. Bạn có thể ghim ghi chú hoặc trao đổi ở khung chat.'}
            </p>
            {canCreatorSubmitCurrent && (
              <button
                type="button"
                className="btn sm primary"
                style={{ marginTop: 6 }}
                disabled={awaitingEscrowForStage}
                title={
                  awaitingEscrowForStage
                    ? 'Chờ khách hàng nạp ký quỹ cho mốc này trước khi nộp phác thảo'
                    : undefined
                }
                onClick={onOpenSubmitModal}
              >
                <Upload className="ico xs" />
                {awaitingEscrowForStage
                  ? `Chờ ký quỹ Mốc #${displayedMilestone?.sequence}`
                  : `Nộp phác thảo Mốc #${displayedMilestone?.sequence}`}
              </button>
            )}
          </div>
        )}

        <WorkroomStickyNotes
          commissionId={commission.id}
          displayedMilestone={displayedMilestone}
          isCreator={isCreator}
          containerRef={wipContainerRef}
          onOpenApprovalModal={onOpenApprovalModal}
          externalVisible={notesVisible}
          onSummaryChange={setStickySummary}
          actionsRef={stickyActionsRef}
        />

        {privacyShield && (
          <div
            className="privacy-shield"
            role="button"
            tabIndex={0}
            onClick={onTogglePrivacyShield}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onTogglePrivacyShield();
              }
            }}
          >
            <div className="shield-notice">
              <Shield className="ico sm" style={{ flex: 'none' }} />
              <span>Che chắn bảo mật đang bật để hạn chế chụp lén màn hình khi ở nơi công cộng.</span>
            </div>
            <h3>Bản xem trước tạm thời được làm mờ</h3>
            <p>Nhấn vào màn hình này bất cứ lúc nào để mở lại chế độ xem phác thảo.</p>
          </div>
        )}

        <div className="stage-dock">
          <button
            type="button"
            className="stage-btn"
            disabled={zoom <= 100}
            onClick={() => setZoom((z) => Math.max(100, z - 25))}
            aria-label="Thu nhỏ"
          >
            <ZoomOut className="ico xs" />
          </button>
          <span className="zoom-val tnum">{zoom}%</span>
          <button
            type="button"
            className="stage-btn"
            disabled={zoom >= 225}
            onClick={() => setZoom((z) => Math.min(225, z + 25))}
            aria-label="Phóng to"
          >
            <ZoomIn className="ico xs" />
          </button>
          {zoom !== 100 && (
            <button
              type="button"
              className="stage-btn"
              onClick={() => setZoom(100)}
              title="Đưa về 100%"
            >
              1:1
            </button>
          )}

          <span className="stage-dock__sep" aria-hidden="true" />

          <button
            type="button"
            className={`stage-btn ${privacyShield ? 'active' : ''}`}
            onClick={onTogglePrivacyShield}
            title="Che màn hình bảo mật"
          >
            {privacyShield ? <ShieldOff className="ico xs" /> : <Shield className="ico xs" />}
            {privacyShield ? 'Hiện ảnh' : 'Che màn'}
          </button>

          <button
            type="button"
            className="stage-btn"
            onClick={onOpenQuickRef}
            title="Xem nhanh ảnh tham khảo"
          >
            <ImageIcon className="ico xs" />
            Ref
          </button>

          {wipPreviewUrl && (
            <button
              type="button"
              className="stage-btn"
              onClick={() =>
                onOpenLightbox(
                  wipPreviewUrl,
                  displayedMilestone
                    ? `Mốc #${displayedMilestone.sequence}: ${displayedMilestone.title}`
                    : 'Bản phác thảo',
                )
              }
              title="Mở toàn màn hình"
            >
              <Maximize2 className="ico xs" />
            </button>
          )}

          {(canClientReviewCurrent || canCreatorSubmitCurrent) && (
            <>
              <span className="stage-dock__sep" aria-hidden="true" />
              {canClientReviewCurrent ? (
                <button
                  type="button"
                  className="stage-btn primary"
                  onClick={onOpenApprovalModal}
                >
                  <CheckCircle2 className="ico xs" />
                  Duyệt / Yêu cầu sửa
                </button>
              ) : (
                <button
                  type="button"
                  className="stage-btn primary"
                  disabled={awaitingEscrowForStage}
                  title={
                    awaitingEscrowForStage
                      ? 'Chờ khách hàng nạp ký quỹ cho mốc này trước khi nộp phác thảo'
                      : undefined
                  }
                  onClick={onOpenSubmitModal}
                >
                  <Upload className="ico xs" />
                  {awaitingEscrowForStage
                    ? 'Chờ ký quỹ'
                    : wipPreviewUrl
                      ? 'Cập nhật WIP'
                      : 'Nộp WIP'}
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {displayedMilestone?.revisionFeedback && (
        <div className="revision-box">
          <div className="revision-box__top">
            <span>
              Yêu cầu chỉnh sửa Mốc #{displayedMilestone.sequence} (
              {displayedMilestone.revisionCount ?? 0}/{displayedMilestone.maxRevisions ?? 3} lượt)
            </span>
            {(displayedMilestone.revisionFeedbackImageUrl || displayedMilestone.revisionAnnotationsJson) && (
              <button
                type="button"
                className="btn xs"
                onClick={onOpenApprovalModal}
              >
                Xem redline chi tiết
              </button>
            )}
          </div>
          <p>&ldquo;{displayedMilestone.revisionFeedback}&rdquo;</p>
        </div>
      )}

      {isFinalStageAvailable ? (
        <div className="delivery-wrap">
          <div className="delivery-dock">
            <div className="delivery-info">
              <div
                className={`delivery-ico ${
                  commission.status === 'Completed' || commission.status === 'Delivered'
                    ? 'unlocked'
                    : ''
                }`}
              >
                <FolderOpen className="ico sm" />
              </div>
              <div className="delivery-text">
                <b>
                  {commission.status === 'Completed'
                    ? 'Bàn giao hoàn tất · Đã cấp chứng thư bản quyền'
                    : commission.status === 'Delivered' ||
                        commission.status === 'SubmittedFinal'
                      ? 'Kho tệp hoàn thiện (HD / PSD) đã sẵn sàng'
                      : 'Tất cả cột mốc WIP đã được duyệt'}
                </b>
                <small>
                  {isCreator
                    ? 'Tải lên hoặc quản lý các tệp giao cuối để khách hàng nghiệm thu.'
                    : 'Mở kho bàn giao để kiểm tra, tải file gốc và nghiệm thu đơn hàng.'}
                </small>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button type="button" className="btn sm primary" onClick={onOpenFinalDelivery}>
                <FolderOpen className="ico xs" />
                {isCreator ? 'Kho bàn giao cuối' : 'Nhận & Nghiệm thu'}
              </button>

              {commission.status === 'Completed' && !isCreator && (
                <button type="button" className="btn sm" onClick={onOpenReviewModal}>
                  <Star className="ico xs" />
                  {commission.review ? 'Gửi Tip' : 'Đánh giá'}
                </button>
              )}
            </div>
          </div>

          {commission.review && (
            <div className="review-card">
              <div className="review-top">
                <span style={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Star className="ico xs" style={{ color: 'var(--orange)', fill: 'var(--orange)' }} />
                  Đánh giá {commission.review.rating}/5 từ khách hàng
                </span>

                {isCreator && !commission.review.reviewerReply && (
                  <button type="button" className="btn xs soft" onClick={onOpenCreatorReply}>
                    <Sparkles className="ico xs" />
                    Phản hồi đánh giá
                  </button>
                )}
              </div>

              {parsedReview && parsedReview.tags.length > 0 && (
                <div className="review-tags">
                  {parsedReview.tags.map((tag) => (
                    <span key={tag} className="rtag">
                      {tag}
                    </span>
                  ))}
                </div>
              )}

              {parsedReview?.body && (
                <div style={{ color: 'var(--ink-2)' }}>&ldquo;{parsedReview.body}&rdquo;</div>
              )}

              {commission.review.reviewerReply && (
                <div
                  style={{
                    marginTop: 2,
                    paddingTop: 5,
                    borderTop: '1px solid var(--line-soft)',
                    color: 'var(--ink-3)',
                  }}
                >
                  <strong style={{ color: 'var(--ink)' }}>Phản hồi của họa sĩ: </strong>
                  {commission.review.reviewerReply}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="delivery-strip">
          <div className="delivery-strip__l">
            <Lock className="ico xs" />
            <span>
              Kho bàn giao cuối sẽ mở sau khi duyệt đủ {sortedMilestones.length} cột mốc.
            </span>
          </div>
          <span
            className="btn xs"
            style={{ opacity: 0.72, cursor: 'default', pointerEvents: 'none' }}
          >
            <Lock className="ico xs" />
            Chưa mở khóa
          </span>
        </div>
      )}
    </div>
  );
}
