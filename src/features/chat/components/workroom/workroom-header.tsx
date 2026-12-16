'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Award,
  Check,
  ExternalLink,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  MoreHorizontal,
  Pencil,
  ShieldAlert,
  Sparkles,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import type { Commission, Milestone } from '@/types/commission.types';
import type { ChatRoomDto } from '../../types/chat.types';
import type { ChatHubStatus } from '../../hooks/use-chat-hub';
import { formatVnd, getCommissionStatusMeta } from './workroom-utils';

interface WorkroomHeaderProps {
  commission: Commission | null;
  room: ChatRoomDto | null;
  roomId: string;
  userId?: string | null;
  isCreator: boolean;
  hubStatus: ChatHubStatus;
  activeMilestone: Milestone | null;
  allMilestonesApproved: boolean;
  totalMilestones: number;
  deadlineText: string;
  isOverdue: boolean;
  mode: 'popup' | 'standalone';
  depositingEscrow: boolean;
  onRenameCommission: (newTitle: string) => Promise<void>;
  onSwitchToTimeline: () => void;
  onOpenPopupView?: () => void;
  onDepositEscrow: () => void;
  onOpenSubmitModal: () => void;
  onOpenApprovalModal: () => void;
  onOpenFinalDelivery: () => void;
  onOpenReviewModal: () => void;
  onOpenCreatorReply: () => void;
  onOpenDisputeDetails: () => void;
  onOpenRaiseDispute: () => void;
  onOpenCancelModal: () => void;
  onOpenQuickRef: () => void;
}

export function WorkroomHeader({
  commission,
  room,
  roomId,
  userId,
  isCreator,
  hubStatus,
  activeMilestone,
  allMilestonesApproved,
  totalMilestones,
  deadlineText,
  isOverdue,
  mode,
  depositingEscrow,
  onRenameCommission,
  onSwitchToTimeline,
  onOpenPopupView,
  onDepositEscrow,
  onOpenSubmitModal,
  onOpenApprovalModal,
  onOpenFinalDelivery,
  onOpenReviewModal,
  onOpenCreatorReply,
  onOpenDisputeDetails,
  onOpenRaiseDispute,
  onOpenCancelModal,
  onOpenQuickRef,
}: WorkroomHeaderProps) {
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [savingTitle, setSavingTitle] = useState(false);
  const [titleErr, setTitleErr] = useState<string | null>(null);
  const detailsRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      const details = detailsRef.current;
      if (details?.open && !details.contains(event.target as Node)) {
        details.open = false;
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const closeMenu = () => {
    if (detailsRef.current) {
      detailsRef.current.open = false;
    }
  };

  const partnerName = useMemo(() => {
    if (isCreator) {
      if (commission?.clientName) return commission.clientName;
    } else if (commission?.creatorName) {
      return commission.creatorName;
    }
    const partner = room?.members?.find(
      (m) => userId && m.userId.toLowerCase() !== userId.toLowerCase(),
    );
    return partner?.fullName || (isCreator ? 'Khách hàng' : 'Họa sĩ');
  }, [commission?.clientName, commission?.creatorName, isCreator, room?.members, userId]);

  const statusMeta = getCommissionStatusMeta(commission?.status);
  const orderCode = `#CMD-${(commission?.id || roomId).slice(0, 6).toUpperCase()}`;
  const titleText = room?.chatRoomTitle || commission?.title || `Phòng ${orderCode}`;
  const amountValue =
    commission?.finalPrice ?? commission?.totalPrice ?? commission?.price ?? 0;

  const liveDotClass =
    hubStatus === 'connected'
      ? 'live-dot'
      : hubStatus === 'connecting'
        ? 'live-dot warn'
        : 'live-dot off';

  const liveDotTitle =
    hubStatus === 'connected'
      ? 'Đã kết nối realtime'
      : hubStatus === 'connecting'
        ? 'Đang kết nối máy chủ...'
        : 'Chưa kết nối realtime';

  const awaitingEscrow =
    commission?.status === 'InProgress' && commission?.escrowStatus === 'Pending';
  const canEditTitle = Boolean(
    commission && !['Cancelled', 'Completed'].includes(commission.status),
  );

  const startRename = () => {
    setTitleDraft(titleText);
    setTitleErr(null);
    setEditingTitle(true);
  };

  const submitRename = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = titleDraft.trim();
    if (!trimmed) {
      setTitleErr('Tên đơn hàng không được để trống.');
      return;
    }
    if (trimmed.length > 200) {
      setTitleErr('Tối đa 200 ký tự.');
      return;
    }
    try {
      setSavingTitle(true);
      setTitleErr(null);
      await onRenameCommission(trimmed);
      setEditingTitle(false);
    } catch (err) {
      setTitleErr(err instanceof Error ? err.message : 'Không thể đổi tên phòng.');
    } finally {
      setSavingTitle(false);
    }
  };

  const renderPrimaryCta = () => {
    if (!commission) return null;

    if (commission.status === 'Disputed') {
      return (
        <button type="button" className="btn sm danger" onClick={onOpenDisputeDetails}>
          <ShieldAlert className="ico xs" />
          Xem tranh chấp
        </button>
      );
    }

    if (awaitingEscrow && !isCreator) {
      return (
        <button
          type="button"
          className="btn sm primary"
          onClick={onDepositEscrow}
          disabled={depositingEscrow}
        >
          <Wallet className="ico xs" />
          {depositingEscrow ? 'Đang xử lý...' : 'Nạp ký quỹ ngay'}
        </button>
      );
    }

    if (isCreator) {
      if (commission.status === 'InProgress') {
        if (allMilestonesApproved) {
          return (
            <button type="button" className="btn sm primary" onClick={onOpenFinalDelivery}>
              <FolderOpen className="ico xs" />
              Giao bản hoàn thiện
            </button>
          );
        }
        if (activeMilestone && activeMilestone.status !== 'Submitted') {
          const awaitingEscrow =
            commission?.escrowStatus === 'Pending' ||
            (commission?.escrowHeldAmount ?? 0) < activeMilestone.price;
          return (
            <button
              type="button"
              className="btn sm primary"
              disabled={awaitingEscrow}
              title={
                awaitingEscrow
                  ? 'Chờ khách hàng nạp ký quỹ cho mốc này trước khi nộp phác thảo'
                  : undefined
              }
              onClick={onOpenSubmitModal}
            >
              <Upload className="ico xs" />
              {awaitingEscrow
                ? `Chờ ký quỹ Mốc #${activeMilestone.sequence}`
                : `Nộp phác thảo Mốc #${activeMilestone.sequence}`}
            </button>
          );
        }
        if (activeMilestone?.status === 'Submitted') {
          return (
            <button type="button" className="btn sm soft" onClick={onOpenApprovalModal}>
              Chờ khách duyệt WIP #{activeMilestone.sequence}
            </button>
          );
        }
      }
      if (commission.status === 'SubmittedFinal' || commission.status === 'Delivered') {
        return (
          <button type="button" className="btn sm" onClick={onOpenFinalDelivery}>
            <FolderOpen className="ico xs" />
            Kho bàn giao cuối
          </button>
        );
      }
      if (
        commission.status === 'Completed' &&
        commission.review &&
        !commission.review.reviewerReply
      ) {
        return (
          <button type="button" className="btn sm primary" onClick={onOpenCreatorReply}>
            <Sparkles className="ico xs" />
            Phản hồi đánh giá
          </button>
        );
      }
      return null;
    }

    // Client primary CTAs
    if (commission.status === 'InProgress' && activeMilestone?.status === 'Submitted') {
      return (
        <button type="button" className="btn sm primary" onClick={onOpenApprovalModal}>
          <Check className="ico xs" />
          Duyệt Mốc #{activeMilestone.sequence}
        </button>
      );
    }
    if (commission.status === 'SubmittedFinal' || commission.status === 'Delivered') {
      return (
        <button type="button" className="btn sm primary" onClick={onOpenFinalDelivery}>
          <FolderOpen className="ico xs" />
          Nhận & Nghiệm thu
        </button>
      );
    }
    if (commission.status === 'Completed') {
      return (
        <button type="button" className="btn sm primary" onClick={onOpenReviewModal}>
          <Award className="ico xs" />
          {commission.review ? 'Gửi Tip cho Họa sĩ' : 'Đánh giá & Tip'}
        </button>
      );
    }
    return null;
  };

  const canDisputeOrCancel =
    Boolean(commission) && !['Completed', 'Cancelled'].includes(commission?.status || '');

  return (
    <header className="popup-head">
      <div className="wr-title-block">
        <div className="wr-title-row">
          <span className={liveDotClass} title={liveDotTitle} aria-label={liveDotTitle} />

          {editingTitle ? (
            <form className="title-edit-form" onSubmit={submitRename}>
              <input
                type="text"
                className="title-edit-input"
                maxLength={200}
                autoFocus
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                disabled={savingTitle}
              />
              <button type="submit" className="btn xs primary" disabled={savingTitle}>
                <Check className="ico xs" /> Lưu
              </button>
              <button
                type="button"
                className="btn xs"
                onClick={() => setEditingTitle(false)}
                disabled={savingTitle}
              >
                <X className="ico xs" />
              </button>
              {titleErr && <span className="title-err">{titleErr}</span>}
            </form>
          ) : (
            <>
              <h1
                className="wr-title"
                onClick={() => {
                  if (canEditTitle) startRename();
                }}
                title={canEditTitle ? 'Nhấn để đổi tên phòng' : titleText}
              >
                {titleText}
              </h1>
              {canEditTitle && (
                <button
                  type="button"
                  className="iconbtn"
                  style={{ width: 24, height: 24 }}
                  onClick={startRename}
                  aria-label="Đổi tên phòng"
                  title="Đổi tên phòng"
                >
                  <Pencil className="ico xs" />
                </button>
              )}
            </>
          )}

          {commission && <span className={statusMeta.cls}>{statusMeta.label}</span>}
        </div>

        <p className="wr-meta">
          <span className="mono">{orderCode}</span>
          <span>·</span>
          <span>
            {isCreator ? 'Khách hàng: ' : 'Họa sĩ: '}
            <strong>{partnerName}</strong>
          </span>
          {activeMilestone && (
            <>
              <span>·</span>
              <button type="button" className="meta-link" onClick={onSwitchToTimeline}>
                Mốc {activeMilestone.sequence}/{Math.max(1, totalMilestones)}:{' '}
                {activeMilestone.title}
              </button>
            </>
          )}
          <span>·</span>
          <span
            style={
              isOverdue
                ? { color: 'var(--red-ink)', fontWeight: 600 }
                : undefined
            }
          >
            {deadlineText}
          </span>
          {amountValue > 0 && (
            <>
              <span>·</span>
              <span className="tnum" style={{ fontWeight: 600, color: 'var(--ink-2)' }}>
                {formatVnd(amountValue)}
              </span>
            </>
          )}
        </p>
      </div>

      <div className="popup-head__actions">
        {renderPrimaryCta()}

        {mode === 'standalone' && onOpenPopupView && (
          <button type="button" className="btn sm soft" onClick={onOpenPopupView}>
            <Layers className="ico xs" />
            Mở dạng Popup nhiều tab
          </button>
        )}

        <details className="more-menu" ref={detailsRef}>
          <summary className="iconbtn bordered" aria-label="Tác vụ khác" title="Tác vụ khác">
            <MoreHorizontal className="ico sm" />
          </summary>

          <div className="more-list">
            <button
              type="button"
              className="more-item"
              onClick={() => {
                closeMenu();
                onOpenQuickRef();
              }}
            >
              <ImageIcon className="ico xs" />
              Ảnh tham khảo nhanh
            </button>

            {commission &&
              (allMilestonesApproved ||
                commission.status === 'SubmittedFinal' ||
                commission.status === 'Delivered' ||
                commission.status === 'Completed') && (
                <button
                  type="button"
                  className="more-item"
                  onClick={() => {
                    closeMenu();
                    onOpenFinalDelivery();
                  }}
                >
                  <FolderOpen className="ico xs" />
                  Kho bàn giao cuối
                </button>
              )}

            {commission?.status === 'Completed' && !isCreator && (
              <button
                type="button"
                className="more-item"
                onClick={() => {
                  closeMenu();
                  onOpenReviewModal();
                }}
              >
                <Award className="ico xs" />
                {commission.review ? 'Gửi Tip cho Họa sĩ' : 'Đánh giá & Tip'}
              </button>
            )}

            {commission?.status === 'Completed' &&
              isCreator &&
              commission.review &&
              !commission.review.reviewerReply && (
                <button
                  type="button"
                  className="more-item"
                  onClick={() => {
                    closeMenu();
                    onOpenCreatorReply();
                  }}
                >
                  <Sparkles className="ico xs" />
                  Phản hồi đánh giá
                </button>
              )}

            {mode === 'popup' && (
              <Link
                href={`/workroom/${roomId}`}
                className="more-item"
                onClick={closeMenu}
              >
                <ExternalLink className="ico xs" />
                Mở trang riêng
              </Link>
            )}

            {(commission?.dispute ||
              commission?.status === 'Disputed' ||
              canDisputeOrCancel) && <div className="more-sep" />}

            {(commission?.dispute ||
              commission?.status === 'Disputed' ||
              commission?.status === 'Cancelled') && (
              <button
                type="button"
                className="more-item"
                onClick={() => {
                  closeMenu();
                  onOpenDisputeDetails();
                }}
              >
                <ShieldAlert className="ico xs" />
                Hồ sơ tranh chấp
              </button>
            )}

            {canDisputeOrCancel && commission?.status !== 'Disputed' && (
              <button
                type="button"
                className="more-item"
                onClick={() => {
                  closeMenu();
                  onOpenRaiseDispute();
                }}
              >
                <AlertTriangle className="ico xs" />
                Khiếu nại tranh chấp
              </button>
            )}

            {canDisputeOrCancel && (
              <button
                type="button"
                className="more-item danger"
                onClick={() => {
                  closeMenu();
                  onOpenCancelModal();
                }}
              >
                <X className="ico xs" />
                Yêu cầu hủy đơn
              </button>
            )}
          </div>
        </details>
      </div>
    </header>
  );
}
