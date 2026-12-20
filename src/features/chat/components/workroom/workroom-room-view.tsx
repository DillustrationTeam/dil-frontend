'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import {
  CircleAlert,
  Expand,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Loader2,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  X,
} from 'lucide-react';
import { extractErrorMessage } from '@/lib/api-client';
import { commissionService } from '@/services/commission.service';
import type { Commission, CommissionStatus, Milestone } from '@/types/commission.types';
import { CreatorAssetPicker } from '@/features/creator-studio/components/creator-asset-library';
import { useNotificationHub } from '@/features/notification/hooks/use-notification-hub';
import ApprovalRevisionModal from '@/components/modals/ApprovalRevisionModal';
import CancelRefundModal from '@/components/modals/CancelRefundModal';
import CreatorReplyModal from '@/components/modals/CreatorReplyModal';
import DisputeDetailsModal from '@/components/modals/DisputeDetailsModal';
import FinalDeliveryModal from '@/components/modals/FinalDeliveryModal';
import RaiseDisputeModal from '@/components/modals/RaiseDisputeModal';
import ReviewRatingModal from '@/components/modals/ReviewRatingModal';
import SubmitMilestoneModal from '@/components/modals/SubmitMilestoneModal';
import WorkroomTermsModal from '@/components/modals/WorkroomTermsModal';
import { useAutoTranslate } from '../../hooks/use-auto-translate';
import { useChatHub } from '../../hooks/use-chat-hub';
import { chatService } from '../../services/chat.service';
import {
  DEFAULT_WORKROOM_UI,
  useWorkroomTabsStore,
  type WorkroomPopupMode,
  type WorkroomTabMeta,
} from '../../store/use-workroom-tabs-store';
import type { ChatMessageDto, ChatRoomDto } from '../../types/chat.types';
import { isRenderableImageUrl } from './workroom-utils';
import { WorkroomBriefView } from './workroom-brief-view';
import { WorkroomCanvasView } from './workroom-canvas-view';
import { WorkroomChatPane, type PendingMessage } from './workroom-chat-pane';
import { WorkroomHeader } from './workroom-header';
import { WorkroomTimelineView } from './workroom-timeline-view';
import {
  computeDeadlineText,
  formatEscrowDepositNotice,
  getReferenceItems,
  resolveAttachmentUrl,
  workroomMessageSchema,
} from './workroom-utils';

interface WorkroomRoomViewProps {
  roomId: string;
  userId?: string | null;
  mode: 'popup' | 'standalone';
  popupMode?: WorkroomPopupMode;
  onOpenPopupView?: () => void;
  onDismissRoom?: () => void;
  onMetaSync?: (meta: Partial<WorkroomTabMeta>) => void;
}

export function WorkroomRoomView({
  roomId,
  userId,
  mode,
  popupMode = 'split',
  onOpenPopupView,
  onDismissRoom,
  onMetaSync,
}: WorkroomRoomViewProps) {
  const router = useRouter();
  const [autoTranslate, toggleAutoTranslate] = useAutoTranslate();

  const draft = useWorkroomTabsStore((s) => s.draftByRoom[roomId] ?? '');
  const setDraft = useWorkroomTabsStore((s) => s.setDraft);
  const roomUi = useWorkroomTabsStore((s) => s.uiByRoom[roomId] ?? DEFAULT_WORKROOM_UI);
  const patchRoomUi = useWorkroomTabsStore((s) => s.patchRoomUi);

  const [room, setRoom] = useState<ChatRoomDto | null>(null);
  const [commission, setCommission] = useState<Commission | null>(null);
  const [messages, setMessages] = useState<ChatMessageDto[]>([]);
  const [pending, setPending] = useState<PendingMessage[]>([]);
  const [partnerReadAt, setPartnerReadAt] = useState<string | null>(null);
  const [partnerTyping, setPartnerTyping] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [depositingEscrow, setDepositingEscrow] = useState(false);
  const [acceptingTerms, setAcceptingTerms] = useState(false);
  const [termsError, setTermsError] = useState<string | null>(null);

  const [translatingIds, setTranslatingIds] = useState<string[]>([]);
  const [failedTranslationIds, setFailedTranslationIds] = useState<string[]>([]);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedFilePreview, setSelectedFilePreview] = useState<string | null>(null);
  const [selectedMilestoneId, setSelectedMilestoneId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number | undefined>(undefined);

  // Modal & Overlay States
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [showDeliveryModal, setShowDeliveryModal] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showDisputeModal, setShowDisputeModal] = useState(false);
  const [showDisputeDetailsModal, setShowDisputeDetailsModal] = useState(false);
  const [showReplyModal, setShowReplyModal] = useState(false);
  const [showAssetPicker, setShowAssetPicker] = useState(false);
  const [showQuickRefModal, setShowQuickRefModal] = useState(false);
  const [lightboxState, setLightboxState] = useState<{ url: string; caption?: string } | null>(
    null,
  );

  const bottomRef = useRef<HTMLDivElement>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelToastShownRef = useRef(false);
  const checkoutNoticeSentRef = useRef(false);
  const autoTranslateRef = useRef(autoTranslate);
  const roomRef = useRef(room);

  useEffect(() => {
    autoTranslateRef.current = autoTranslate;
  }, [autoTranslate]);

  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  // Keep a client-only clock for deadline countdown rendering (avoids impure render calls)
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) setNowMs(Date.now());
    });
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const currentMemberRole = useMemo(() => {
    if (!userId) return undefined;
    const member = room?.members.find((m) => m.userId.toLowerCase() === userId.toLowerCase());
    return member?.memberRole?.toLowerCase();
  }, [room, userId]);

  const isCreator = currentMemberRole === 'creator';

  const partnerDisplayName = useMemo(() => {
    if (isCreator && commission?.clientName) return commission.clientName;
    if (!isCreator && commission?.creatorName) return commission.creatorName;
    if (!room?.members || !userId) return isCreator ? 'Khách hàng' : 'Họa sĩ';
    const partner = room.members.find((m) => m.userId.toLowerCase() !== userId.toLowerCase());
    return partner?.fullName || (isCreator ? 'Khách hàng' : 'Họa sĩ');
  }, [commission?.clientName, commission?.creatorName, room, userId, isCreator]);

  const commissionStatus: CommissionStatus = commission?.status ?? 'InProgress';

  const referenceItems = useMemo(() => getReferenceItems(commission), [commission]);

  const acceptedTermsVersion =
    currentMemberRole === 'client'
      ? commission?.clientTermsVersion
      : currentMemberRole === 'creator'
        ? commission?.creatorTermsVersion
        : null;
  const currentTermsVersion = commission?.currentWorkroomTermsVersion ?? '1.0';
  const showTermsModal = Boolean(
    commission &&
      commission.status !== 'Completed' &&
      commission.status !== 'Cancelled' &&
      (currentMemberRole === 'client' || currentMemberRole === 'creator') &&
      acceptedTermsVersion !== currentTermsVersion,
  );

  const isCommissionEnded =
    commissionStatus === 'Completed' || commissionStatus === 'Cancelled';
  const isChatDisabled = Boolean(room?.isLocked || isCommissionEnded);

  const sortedMilestones = useMemo(() => {
    if (!commission?.milestones) return [];
    return [...commission.milestones].sort((a, b) => a.sequence - b.sequence);
  }, [commission]);

  const allMilestonesApproved = useMemo(() => {
    if (
      commissionStatus === 'SubmittedFinal' ||
      commissionStatus === 'Delivered' ||
      commissionStatus === 'Completed'
    ) {
      return true;
    }
    if (sortedMilestones.length === 0) return false;
    return sortedMilestones.every((m) => m.status === 'Approved');
  }, [sortedMilestones, commissionStatus]);

  const activeStageMilestone: Milestone | null = useMemo(() => {
    if (sortedMilestones.length === 0) return null;
    if (
      allMilestonesApproved ||
      (commission?.currentStage && commission.currentStage > sortedMilestones.length)
    ) {
      return sortedMilestones[sortedMilestones.length - 1];
    }
    return (
      sortedMilestones.find((m) => m.sequence === commission?.currentStage) ??
      sortedMilestones.find((m) => m.status !== 'Approved') ??
      sortedMilestones[sortedMilestones.length - 1]
    );
  }, [sortedMilestones, commission, allMilestonesApproved]);

  const displayedMilestone: Milestone | null = useMemo(() => {
    if (selectedMilestoneId) {
      const found = sortedMilestones.find((m) => m.id === selectedMilestoneId);
      if (found) return found;
    }
    return activeStageMilestone;
  }, [selectedMilestoneId, sortedMilestones, activeStageMilestone]);

  const currentWipPreviewUrl = useMemo(() => {
    const rawWipUrl =
      displayedMilestone?.wipPreviewUrl ||
      displayedMilestone?.watermarkedUrl ||
      displayedMilestone?.originalWipUrl ||
      null;
    return resolveAttachmentUrl(rawWipUrl);
  }, [displayedMilestone]);

  const deadlineInfo = useMemo(() => {
    if (commissionStatus === 'Cancelled') {
      return { text: 'Đã hủy đơn', isUrgent: false, isOverdue: false };
    }
    if (allMilestonesApproved) {
      return { text: 'Hoàn tất WIP', isUrgent: false, isOverdue: false };
    }
    return computeDeadlineText(commission?.deadlineAt, commission?.status, nowMs);
  }, [allMilestonesApproved, commission?.deadlineAt, commission?.status, commissionStatus, nowMs]);

  // Translate single message in place
  const translateOne = useCallback(async (messageId: string, force = false) => {
    setTranslatingIds((prev) => (prev.includes(messageId) ? prev : [...prev, messageId]));
    try {
      const result = await chatService.translateMessage(messageId, 'vi', force);
      setMessages((prev) =>
        prev.map((m) =>
          m.messageId === messageId
            ? {
                ...m,
                translatedBody: result.translatedBody,
                targetLang: result.targetLang,
                translationStatus: 'Completed',
              }
            : m,
        ),
      );
      setFailedTranslationIds((prev) => prev.filter((id) => id !== messageId));
    } catch {
      setFailedTranslationIds((prev) => (prev.includes(messageId) ? prev : [...prev, messageId]));
    } finally {
      setTranslatingIds((prev) => prev.filter((id) => id !== messageId));
    }
  }, []);

  const handleToggleAutoTranslate = useCallback(() => {
    const next = !autoTranslate;
    toggleAutoTranslate();
    if (!next || !userId) return;
    const toTranslate = messages
      .filter(
        (m) =>
          m.senderId !== userId &&
          m.messageType !== 'SystemEvent' &&
          !m.translatedBody &&
          m.body.trim(),
      )
      .slice(-5);
    toTranslate.forEach((m) => {
      void translateOne(m.messageId);
    });
  }, [autoTranslate, toggleAutoTranslate, userId, messages, translateOne]);

  // Load room, messages, and commission details
  const loadData = useCallback(
    async (isInitial = false) => {
      if (!roomId || !userId) {
        if (isInitial) setLoading(false);
        return;
      }
      if (isInitial) setLoading(true);
      try {
        const [r, m] = await Promise.all([
          chatService.getRoom(roomId),
          chatService.getMessages(roomId),
        ]);
        setRoom(r);

        if (r.commissionId) {
          const c = await commissionService.getById(r.commissionId);
          if (!c.dispute) {
            try {
              const d = await commissionService.getDispute(r.commissionId);
              if (d) c.dispute = d;
            } catch {
              // No dispute attached to this commission
            }
          }
          setCommission(c);
        }

        const rawList = [...m.items].reverse();
        const deduplicated: ChatMessageDto[] = [];
        for (const msg of rawList) {
          const last = deduplicated[deduplicated.length - 1];
          if (
            last &&
            last.senderId === msg.senderId &&
            last.body.trim() === msg.body.trim() &&
            Math.abs(new Date(msg.sentAt).getTime() - new Date(last.sentAt).getTime()) < 15_000
          ) {
            continue;
          }
          deduplicated.push(msg);
        }
        setMessages(deduplicated);
        setPartnerReadAt(
          r.members.find((member) => member.userId.toLowerCase() !== userId.toLowerCase())
            ?.lastReadAt ?? null,
        );
        setError(null);
        await chatService.markRead(roomId).catch(() => undefined);
      } catch (err: unknown) {
        setError(extractErrorMessage(err, 'Không tải được phòng làm việc.'));
      } finally {
        if (isInitial) setLoading(false);
      }
    },
    [roomId, userId],
  );

  const refresh = useCallback(() => {
    setError(null);
    void loadData(false);
  }, [loadData]);

  useEffect(() => {
    void Promise.resolve().then(() => {
      void loadData(true);
    });
  }, [loadData]);

  // SignalR Chat Hub connection for active room
  const chat = useChatHub(roomId, {
    onMessage: (message) => {
      setMessages((prev) => {
        if (prev.some((m) => m.messageId === message.messageId)) return prev;
        const isNearDuplicate = prev.some(
          (m) =>
            m.senderId === message.senderId &&
            m.body.trim() === message.body.trim() &&
            Math.abs(new Date(m.sentAt).getTime() - new Date(message.sentAt).getTime()) < 15_000,
        );
        if (isNearDuplicate) return prev;
        return [...prev, message];
      });
      if (roomRef.current?.commissionId) {
        void commissionService
          .getById(roomRef.current.commissionId)
          .then((c) => setCommission(c))
          .catch(() => null);
      }
      if (message.senderId === userId) {
        setPending((prev) => {
          const idx = prev.findIndex((p) => p.body.trim() === message.body.trim());
          if (idx === -1) return prev;
          return [...prev.slice(0, idx), ...prev.slice(idx + 1)];
        });
      } else {
        setPartnerTyping(false);
        if (autoTranslateRef.current && !message.translatedBody && message.body.trim()) {
          void translateOne(message.messageId);
        }
      }
    },
    onRead: (readerId, lastReadAt) => {
      if (userId && readerId.toLowerCase() !== userId.toLowerCase()) {
        setPartnerReadAt(lastReadAt);
      }
    },
    onTyping: (typerId) => {
      if (!userId || typerId.toLowerCase() === userId.toLowerCase()) return;
      setPartnerTyping(true);
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      typingTimerRef.current = setTimeout(() => setPartnerTyping(false), 3000);
    },
    onFailure: (msg) => {
      if (msg) setError(msg);
    },
  });

  useEffect(() => {
    return () => {
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    };
  }, []);

  // Listen to commission/dispute status notifications for instant refresh + cancel toast
  useNotificationHub((incoming) => {
    if (
      !room?.commissionId ||
      incoming.refType !== 'Commission' ||
      incoming.refId !== room.commissionId
    ) {
      return;
    }
    const titleLower = (incoming.notificationTitle || '').toLowerCase();
    if (incoming.notificationType === 'CommissionStatusChanged' && titleLower.includes('hủy')) {
      if (!cancelToastShownRef.current) {
        cancelToastShownRef.current = true;
        toast(incoming.body || incoming.notificationTitle, { icon: '🚫', duration: 6000 });
      }
      refresh();
      return;
    }
    if (
      incoming.notificationType === 'DisputeStatusChanged' ||
      incoming.notificationType === 'CommissionStatusChanged'
    ) {
      refresh();
    }
  });

  // Scroll to bottom when messages change
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, pending.length, partnerTyping]);

  // Mark messages read when visible
  const markReadRef = useRef(chat.markRead);
  useEffect(() => {
    markReadRef.current = chat.markRead;
  }, [chat.markRead]);

  useEffect(() => {
    if (loading || !userId || chat.status !== 'connected') return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    void markReadRef.current().catch(() => undefined);
  }, [messages.length, loading, userId, chat.status]);

  // Post system event after checkout redirect query params
  useEffect(() => {
    if (chat.status !== 'connected' || !commission || checkoutNoticeSentRef.current) return;
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const stageParam = params.get('depositedStage');
    if (!stageParam) return;
    checkoutNoticeSentRef.current = true;
    window.history.replaceState(null, '', window.location.pathname);

    const stage = Number(stageParam) || commission.currentStage || 1;
    const isStaged = params.get('staged') === '1';
    const amount = Number(params.get('depositAmount')) || 0;
    const dedupeKey = `workroom_escrow_notice_${commission.id}_${stage}`;
    const alreadyAnnounced = sessionStorage.getItem(dedupeKey) === '1';
    const stageAlreadyDone = sortedMilestones.some(
      (m) => m.sequence <= stage && m.status === 'Approved',
    );
    if (alreadyAnnounced || stageAlreadyDone) return;

    sessionStorage.setItem(dedupeKey, '1');
    const milestoneTitle = sortedMilestones.find((m) => m.sequence === stage)?.title;
    void chat
      .sendMessage(
        formatEscrowDepositNotice(stage, isStaged, milestoneTitle, amount),
        'SystemEvent',
      )
      .catch(() => null);
  }, [chat, commission, sortedMilestones]);

  // Sync live metadata back to the Zustand popup tab store
  useEffect(() => {
    if (!onMetaSync || !commission) return;
    const hasActionNeeded =
      (!isCreator &&
        (activeStageMilestone?.status === 'Submitted' ||
          (commission.status === 'InProgress' && commission.escrowStatus === 'Pending') ||
          commission.status === 'SubmittedFinal' ||
          commission.status === 'Delivered')) ||
      commission.cancellationRequestStatus === 'Pending';

    onMetaSync({
      title: room?.chatRoomTitle || commission.title,
      code: `#CMD-${commission.id.slice(0, 6).toUpperCase()}`,
      partnerName: partnerDisplayName,
      isCreator,
      status: commission.status,
      milestoneLabel: activeStageMilestone
        ? `Mốc ${activeStageMilestone.sequence}/${Math.max(1, sortedMilestones.length)}`
        : undefined,
      dueText: deadlineInfo.text,
      unreadCount: 0,
      hasActionNeeded,
    });
  }, [
    activeStageMilestone,
    commission,
    deadlineInfo.text,
    isCreator,
    onMetaSync,
    partnerDisplayName,
    room?.chatRoomTitle,
    sortedMilestones.length,
  ]);

  const handleSelectFile = useCallback((file: File) => {
    setSelectedFile(file);
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const isImg =
      file.type.startsWith('image/') ||
      ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'].includes(ext);
    if (isImg) {
      setSelectedFilePreview(URL.createObjectURL(file));
    } else {
      setSelectedFilePreview(null);
    }
  }, []);

  const clearSelectedFile = useCallback(() => {
    setSelectedFile(null);
    if (selectedFilePreview) {
      URL.revokeObjectURL(selectedFilePreview);
      setSelectedFilePreview(null);
    }
  }, [selectedFilePreview]);

  const handleSendFile = async (file: File) => {
    if (!userId || !room || isChatDisabled) return;
    setUploading(true);
    setError(null);
    try {
      const attachment = await chatService.uploadAttachment(roomId, file);
      clearSelectedFile();
      if (attachment?.messageId) {
        if (chat.status === 'connected') {
          await chat.publishStoredMessage(attachment.messageId);
        } else {
          const page = await chatService.getMessages(roomId);
          setMessages([...page.items].reverse());
        }
      }
    } catch (err: unknown) {
      setError(extractErrorMessage(err, 'Tải tệp đính kèm thất bại.'));
    } finally {
      setUploading(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isChatDisabled || sending || uploading || !userId) return;

    const parsedBody = workroomMessageSchema.safeParse(draft);
    if (!parsedBody.success) {
      setError(parsedBody.error.issues[0]?.message ?? 'Tin nhắn không hợp lệ.');
      return;
    }

    const body = parsedBody.data;
    if (!body && !selectedFile) return;

    setSending(true);
    setError(null);
    try {
      if (selectedFile) {
        await handleSendFile(selectedFile);
      }
      if (body) {
        setDraft(roomId, '');
        setPending((prev) => [...prev, { tempId: `${Date.now()}-${prev.length}`, body }]);
        await chat.sendMessage(body);
      }
    } catch (err: unknown) {
      if (body) {
        setPending((prev) => prev.filter((p) => p.body !== body));
        setDraft(roomId, body);
      }
      setError(extractErrorMessage(err, 'Không gửi được tin nhắn / tệp đính kèm.'));
    } finally {
      setSending(false);
    }
  };

  const handleDepositEscrow = async () => {
    if (!room?.commissionId || depositingEscrow) return;
    const plannedAmount =
      (commission?.nextEscrowDepositAmount ?? 0) > 0
        ? (commission?.nextEscrowDepositAmount ?? 0)
        : (commission?.finalPrice ?? 0);
    setDepositingEscrow(true);
    setError(null);
    try {
      const updated = await commissionService.depositEscrow(room.commissionId);
      if (updated) {
        setCommission((current) => (current ? { ...current, ...updated } : updated));
      }
      refresh();
      const stage = updated?.currentStage ?? commission?.currentStage ?? 1;
      const isStaged = updated?.isStagedEscrow ?? commission?.isStagedEscrow ?? false;
      const milestoneTitle = (updated?.milestones ?? sortedMilestones).find(
        (m) => m.sequence === stage,
      )?.title;
      void chat
        .sendMessage(
          formatEscrowDepositNotice(stage, isStaged, milestoneTitle, plannedAmount),
          'SystemEvent',
        )
        .catch(() => null);
    } catch (err: unknown) {
      setError(extractErrorMessage(err, 'Không thể nạp tiền ký quỹ.'));
    } finally {
      setDepositingEscrow(false);
    }
  };

  const handleRenameCommission = async (newTitle: string) => {
    if (!commission) return;
    const res = await commissionService.rename(commission.id, newTitle);
    const updatedTitle = res?.newTitle || newTitle;
    setCommission((cur) => (cur ? { ...cur, title: updatedTitle } : cur));
    setRoom((cur) => (cur ? { ...cur, chatRoomTitle: updatedTitle } : cur));
    onMetaSync?.({ title: updatedTitle });
    toast.success('Đã cập nhật tên đơn hàng.');
  };

  const handleAcceptWorkroomTerms = useCallback(async () => {
    if (!commission || acceptingTerms) return;
    setAcceptingTerms(true);
    setTermsError(null);
    try {
      const updated = await commissionService.acceptWorkroomTerms(commission.id);
      setCommission((current) => (current ? { ...current, ...updated } : updated));
    } catch (err: unknown) {
      setTermsError(extractErrorMessage(err, 'Không thể ghi nhận xác nhận điều khoản.'));
    } finally {
      setAcceptingTerms(false);
    }
  }, [commission, acceptingTerms]);

  const lastMineId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].senderId === userId) return messages[i].messageId;
    }
    return null;
  }, [messages, userId]);

  const partnerReadMine =
    Boolean(partnerReadAt) &&
    Boolean(lastMineId) &&
    new Date(partnerReadAt as string).getTime() >=
      new Date(messages.find((m) => m.messageId === lastMineId)?.sentAt ?? 0).getTime();

  const openSubmitForMilestone = (milestoneId: string) => {
    setSelectedMilestoneId(milestoneId);
    setShowSubmitModal(true);
  };

  const openCanvasForMilestone = (milestoneId: string) => {
    setSelectedMilestoneId(milestoneId);
    if (mode === 'popup' && popupMode === 'compact') {
      patchRoomUi(roomId, { compactTab: 'canvas' });
    } else {
      patchRoomUi(roomId, { rightTab: 'canvas', collapse: 'split' });
    }
  };

  if (loading) {
    return (
      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
          padding: 36,
          color: 'var(--muted)',
        }}
      >
        <Loader2 className="ico lg animate-spin" style={{ color: 'var(--accent)' }} />
        <span>Đang mở phòng làm việc...</span>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="empty-wip" style={{ margin: 'auto', padding: 36 }}>
        <CircleAlert className="ico lg" style={{ color: 'var(--red-ink)' }} />
        <b>Không tìm thấy phòng trao đổi</b>
        <p>{error || 'Phòng làm việc này không tồn tại hoặc bạn không có quyền truy cập.'}</p>
        {mode === 'standalone' && (
          <button
            type="button"
            className="btn sm"
            style={{ marginTop: 8 }}
            onClick={() => router.push('/workroom')}
          >
            Về danh sách phòng
          </button>
        )}
      </div>
    );
  }

  const isCompactMode = mode === 'popup' && popupMode === 'compact';
  const splitCollapseCls =
    roomUi.collapse === 'full-right'
      ? 'collapse-left'
      : roomUi.collapse === 'full-chat'
        ? 'collapse-right'
        : '';

  const renderRightContent = (tabKey: 'canvas' | 'brief' | 'timeline') => {
    if (tabKey === 'brief') {
      return (
        <WorkroomBriefView
          commission={commission}
          sortedMilestones={sortedMilestones}
          isCreator={isCreator}
          onOpenLightbox={(url, caption) => setLightboxState({ url, caption })}
        />
      );
    }
    if (tabKey === 'timeline') {
      return (
        <WorkroomTimelineView
          commission={commission}
          sortedMilestones={sortedMilestones}
          activeStageMilestone={activeStageMilestone}
          allMilestonesApproved={allMilestonesApproved}
          isCreator={isCreator}
          onSelectMilestoneOnCanvas={openCanvasForMilestone}
          onOpenSubmitForMilestone={openSubmitForMilestone}
          onOpenCancelModal={() => setShowCancelModal(true)}
          onOpenLightbox={(url, caption) => setLightboxState({ url, caption })}
        />
      );
    }
    return (
      <WorkroomCanvasView
        commission={commission}
        sortedMilestones={sortedMilestones}
        displayedMilestone={displayedMilestone}
        wipPreviewUrl={currentWipPreviewUrl}
        isCreator={isCreator}
        privacyShield={roomUi.privacyShield}
        notesVisible={roomUi.notesVisible}
        onSelectMilestone={(id) => setSelectedMilestoneId(id)}
        onTogglePrivacyShield={() =>
          patchRoomUi(roomId, { privacyShield: !roomUi.privacyShield })
        }
        onToggleNotesVisible={() =>
          patchRoomUi(roomId, { notesVisible: !roomUi.notesVisible })
        }
        onOpenSubmitModal={() => setShowSubmitModal(true)}
        onOpenApprovalModal={() => setShowApprovalModal(true)}
        onOpenFinalDelivery={() => setShowDeliveryModal(true)}
        onOpenReviewModal={() => setShowReviewModal(true)}
        onOpenCreatorReply={() => setShowReplyModal(true)}
        onOpenQuickRef={() => setShowQuickRefModal(true)}
        onOpenLightbox={(url, caption) => setLightboxState({ url, caption })}
      />
    );
  };

  return (
    <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      <WorkroomHeader
        commission={commission}
        room={room}
        roomId={roomId}
        userId={userId}
        isCreator={isCreator}
        hubStatus={chat.status}
        activeMilestone={activeStageMilestone}
        allMilestonesApproved={allMilestonesApproved}
        totalMilestones={sortedMilestones.length}
        deadlineText={deadlineInfo.text}
        isOverdue={deadlineInfo.isOverdue}
        mode={mode}
        depositingEscrow={depositingEscrow}
        onRenameCommission={handleRenameCommission}
        onSwitchToTimeline={() => {
          if (isCompactMode) {
            patchRoomUi(roomId, { compactTab: 'timeline' });
          } else {
            patchRoomUi(roomId, { rightTab: 'timeline', collapse: 'split' });
          }
        }}
        onOpenPopupView={onOpenPopupView}
        onDepositEscrow={() => void handleDepositEscrow()}
        onOpenSubmitModal={() => {
          if (activeStageMilestone) setSelectedMilestoneId(activeStageMilestone.id);
          setShowSubmitModal(true);
        }}
        onOpenApprovalModal={() => {
          if (activeStageMilestone) setSelectedMilestoneId(activeStageMilestone.id);
          setShowApprovalModal(true);
        }}
        onOpenFinalDelivery={() => setShowDeliveryModal(true)}
        onOpenReviewModal={() => setShowReviewModal(true)}
        onOpenCreatorReply={() => setShowReplyModal(true)}
        onOpenDisputeDetails={() => setShowDisputeDetailsModal(true)}
        onOpenRaiseDispute={() => setShowDisputeModal(true)}
        onOpenCancelModal={() => setShowCancelModal(true)}
        onOpenQuickRef={() => setShowQuickRefModal(true)}
      />

      {isCompactMode ? (
        <>
          <div className="compact-tabs" role="tablist" aria-label="Phân khu phòng làm việc">
            {(
              [
                { id: 'chat', label: 'Trao đổi' },
                { id: 'canvas', label: 'Phác thảo WIP' },
                { id: 'brief', label: 'Đề bài & Ref', count: referenceItems.length },
                { id: 'timeline', label: 'Tiến độ', count: sortedMilestones.length },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={roomUi.compactTab === tab.id}
                className={`subtab ${roomUi.compactTab === tab.id ? 'on' : ''}`}
                onClick={() => patchRoomUi(roomId, { compactTab: tab.id })}
              >
                <span>{tab.label}</span>
                {'count' in tab && tab.count > 0 && (
                  <span className="subtab-cnt tnum">{tab.count}</span>
                )}
              </button>
            ))}
          </div>

          <div className="compact-body">
            {roomUi.compactTab === 'chat' ? (
              <WorkroomChatPane
                room={room}
                commission={commission}
                userId={userId}
                isCreator={isCreator}
                partnerDisplayName={partnerDisplayName}
                messages={messages}
                pending={pending}
                partnerTyping={partnerTyping}
                partnerReadMine={partnerReadMine}
                lastMineId={lastMineId}
                autoTranslate={autoTranslate}
                onToggleAutoTranslate={handleToggleAutoTranslate}
                translatingIds={translatingIds}
                failedTranslationIds={failedTranslationIds}
                onTranslateMessage={(id, force) => void translateOne(id, force)}
                draft={draft}
                onDraftChange={(text) => setDraft(roomId, text)}
                selectedFile={selectedFile}
                selectedFilePreview={selectedFilePreview}
                onSelectFile={handleSelectFile}
                onClearSelectedFile={clearSelectedFile}
                onSendMessage={(e) => void handleSendMessage(e)}
                onOpenAssetPicker={() => setShowAssetPicker(true)}
                sending={sending}
                uploading={uploading}
                isChatDisabled={isChatDisabled}
                error={error}
                depositingEscrow={depositingEscrow}
                onDepositEscrow={() => void handleDepositEscrow()}
                onOpenDisputeDetails={() => setShowDisputeDetailsModal(true)}
                onOpenCancelModal={() => setShowCancelModal(true)}
                onCommissionUpdated={setCommission}
                onOpenLightbox={(url, caption) => setLightboxState({ url, caption })}
                noticeFolded={roomUi.noticeFolded}
                onToggleNoticeFolded={() =>
                  patchRoomUi(roomId, { noticeFolded: !roomUi.noticeFolded })
                }
                onTyping={chat.notifyTyping}
                bottomRef={bottomRef}
                onRefresh={refresh}
                hidePaneHead={true}
              />
            ) : (
              renderRightContent(roomUi.compactTab)
            )}
          </div>
        </>
      ) : (
        <div className={`popup-split ${splitCollapseCls}`}>
          <section className="pane pane-left">
            <button
              type="button"
              className="pane-collapsed-rail"
              onClick={() => patchRoomUi(roomId, { collapse: 'split' })}
              title="Mở rộng khung trao đổi"
            >
              <PanelLeftOpen className="ico sm" />
              <span className="rail-label">Trao đổi ({messages.length})</span>
              <span style={{ fontSize: 10 }}>•••</span>
            </button>

            <div className="pane-body">
              <WorkroomChatPane
                room={room}
                commission={commission}
                userId={userId}
                isCreator={isCreator}
                partnerDisplayName={partnerDisplayName}
                messages={messages}
                pending={pending}
                partnerTyping={partnerTyping}
                partnerReadMine={partnerReadMine}
                lastMineId={lastMineId}
                autoTranslate={autoTranslate}
                onToggleAutoTranslate={handleToggleAutoTranslate}
                translatingIds={translatingIds}
                failedTranslationIds={failedTranslationIds}
                onTranslateMessage={(id, force) => void translateOne(id, force)}
                draft={draft}
                onDraftChange={(text) => setDraft(roomId, text)}
                selectedFile={selectedFile}
                selectedFilePreview={selectedFilePreview}
                onSelectFile={handleSelectFile}
                onClearSelectedFile={clearSelectedFile}
                onSendMessage={(e) => void handleSendMessage(e)}
                onOpenAssetPicker={() => setShowAssetPicker(true)}
                sending={sending}
                uploading={uploading}
                isChatDisabled={isChatDisabled}
                error={error}
                depositingEscrow={depositingEscrow}
                onDepositEscrow={() => void handleDepositEscrow()}
                onOpenDisputeDetails={() => setShowDisputeDetailsModal(true)}
                onOpenCancelModal={() => setShowCancelModal(true)}
                onCommissionUpdated={setCommission}
                onOpenLightbox={(url, caption) => setLightboxState({ url, caption })}
                noticeFolded={roomUi.noticeFolded}
                onToggleNoticeFolded={() =>
                  patchRoomUi(roomId, { noticeFolded: !roomUi.noticeFolded })
                }
                onTyping={chat.notifyTyping}
                bottomRef={bottomRef}
                onRefresh={refresh}
                showCollapseBtn={true}
                onCollapseLeft={() => patchRoomUi(roomId, { collapse: 'full-right' })}
              />
            </div>
          </section>

          <section className="pane pane-right">
            <button
              type="button"
              className="pane-collapsed-rail"
              onClick={() => patchRoomUi(roomId, { collapse: 'split' })}
              title="Mở rộng khung phác thảo & hồ sơ"
            >
              <PanelRightOpen className="ico sm" />
              <span className="rail-label">Phác thảo & Hồ sơ</span>
              <span style={{ fontSize: 10 }}>•••</span>
            </button>

            <div className="pane-body">
              <div className="pane-head">
                <div className="subtabs" role="tablist" aria-label="Nội dung dự án">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={roomUi.rightTab === 'canvas'}
                    className={`subtab ${roomUi.rightTab === 'canvas' ? 'on' : ''}`}
                    onClick={() => patchRoomUi(roomId, { rightTab: 'canvas' })}
                  >
                    Phác thảo WIP
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={roomUi.rightTab === 'brief'}
                    className={`subtab ${roomUi.rightTab === 'brief' ? 'on' : ''}`}
                    onClick={() => patchRoomUi(roomId, { rightTab: 'brief' })}
                  >
                    Đề bài & Ref
                    {referenceItems.length > 0 && (
                      <span className="subtab-cnt tnum">{referenceItems.length}</span>
                    )}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={roomUi.rightTab === 'timeline'}
                    className={`subtab ${roomUi.rightTab === 'timeline' ? 'on' : ''}`}
                    onClick={() => patchRoomUi(roomId, { rightTab: 'timeline' })}
                  >
                    Tiến độ
                    <span className="subtab-cnt tnum">{sortedMilestones.length}</span>
                  </button>
                </div>

                <div className="pane-tools">
                  <button
                    type="button"
                    className="iconbtn pane-collapse-btn"
                    onClick={() => patchRoomUi(roomId, { collapse: 'full-chat' })}
                    title="Thu gọn cột phải"
                    aria-label="Thu gọn cột phải"
                  >
                    <PanelRightClose className="ico sm" />
                  </button>
                </div>
              </div>

              {renderRightContent(roomUi.rightTab)}
            </div>
          </section>
        </div>
      )}

      {showAssetPicker && isCreator && !isChatDisabled && (
        <CreatorAssetPicker
          commissionId={room.commissionId ?? undefined}
          onClose={() => setShowAssetPicker(false)}
          onSelect={(body) => {
            const combined = [draft, body].filter(Boolean).join('\n\n');
            setDraft(roomId, combined);
            setShowAssetPicker(false);
          }}
        />
      )}

      {mode === 'popup' &&
        commission &&
        (currentMemberRole === 'client' || currentMemberRole === 'creator') && (
          <WorkroomTermsModal
            embedded
            isOpen={showTermsModal}
            role={currentMemberRole}
            commission={commission}
            isSubmitting={acceptingTerms}
            error={termsError}
            onConfirm={handleAcceptWorkroomTerms}
            onDismiss={onDismissRoom}
            dismissLabel="Đóng tab này"
          />
        )}

      {/* Business modals portaled to document.body so fixed overlays clear .wr-popup transform stacking */}
      {typeof document !== 'undefined' &&
        createPortal(
          <>
            {showSubmitModal && displayedMilestone && room.commissionId && (
              <SubmitMilestoneModal
                key={`${room.commissionId}-${displayedMilestone.id}`}
                isOpen={showSubmitModal}
                onClose={() => setShowSubmitModal(false)}
                commissionId={room.commissionId}
                milestoneId={displayedMilestone.id}
                milestoneTitle={displayedMilestone.title}
                isRevision={displayedMilestone.status === 'RevisionRequested'}
                onSuccess={(action) => {
                  const seq = displayedMilestone?.sequence ?? 1;
                  const title = displayedMilestone?.title || 'bản vẽ phác thảo';
                  setShowSubmitModal(false);
                  refresh();
                  const msg =
                    action === 'resubmitted'
                      ? `🎨 Creator đã gửi lại bản phác thảo chỉnh sửa cho Mốc #${seq} (${title}). Khách hàng vui lòng kiểm tra & phản hồi (tự động duyệt sau 72h nếu chưa có phản hồi).`
                      : `🎨 Creator đã nộp bản phác thảo Mốc #${seq} (${title}). Khách hàng vui lòng kiểm tra & phản hồi (tự động duyệt sau 72h nếu chưa có phản hồi).`;
                  void chat.sendMessage(msg, 'SystemEvent').catch(() => null);
                }}
              />
            )}

            {showApprovalModal && room.commissionId && (
              <ApprovalRevisionModal
                key={`${room.commissionId}-${displayedMilestone?.id ?? 'none'}`}
                isOpen={showApprovalModal}
                onClose={() => setShowApprovalModal(false)}
                commissionId={room.commissionId}
              commissionStatus={commissionStatus}
              milestoneId={displayedMilestone?.id || ''}
              wipPreviewUrl={currentWipPreviewUrl || ''}
              maxRevisions={displayedMilestone?.maxRevisions ?? 3}
              revisionCount={displayedMilestone?.revisionCount ?? 0}
              milestoneSequence={displayedMilestone?.sequence ?? 1}
              isCreator={isCreator}
              revisionFeedback={displayedMilestone?.revisionFeedback}
              revisionFeedbackImageUrl={displayedMilestone?.revisionFeedbackImageUrl}
              revisionAnnotationsJson={displayedMilestone?.revisionAnnotationsJson}
              milestoneStatus={displayedMilestone?.status}
              onOpenSubmitModal={() => setShowSubmitModal(true)}
              onSuccess={({ action, feedback }) => {
                const seq = displayedMilestone?.sequence ?? 1;
                const title = displayedMilestone?.title || `Mốc #${seq}`;
                const nextMilestone = sortedMilestones.find((m) => m.sequence === seq + 1);
                setShowApprovalModal(false);
                refresh();
                let msg: string;
                if (action === 'revision_requested') {
                  const cleanNote = feedback?.trim();
                  const preview = cleanNote
                    ? cleanNote.length > 160
                      ? `${cleanNote.slice(0, 157)}...`
                      : cleanNote
                    : '';
                  msg = `✏️ Khách hàng đã yêu cầu chỉnh sửa Mốc #${seq} (${title})${preview ? `: "${preview}"` : '.'}`;
                } else if (!nextMilestone) {
                  msg = `✅ Khách hàng đã duyệt Mốc #${seq} (${title}) — toàn bộ các mốc đã hoàn tất! Họa sĩ có thể gửi tệp hoàn chỉnh (HD) ngay.`;
                } else if (commission?.isStagedEscrow) {
                  msg = `✅ Khách hàng đã duyệt Mốc #${seq} (${title}) và giải ngân cho Creator. Sang Mốc #${nextMilestone.sequence} (${nextMilestone.title}) — khách hàng vui lòng nạp ký quỹ Mốc #${nextMilestone.sequence} để Creator tiếp tục.`;
                } else {
                  msg = `✅ Khách hàng đã duyệt Mốc #${seq} (${title}) và giải ngân cho Creator. Creator có thể tiếp tục thực hiện Mốc #${nextMilestone.sequence} (${nextMilestone.title}).`;
                }
                void chat.sendMessage(msg, 'SystemEvent').catch(() => null);
              }}
            />
            )}

            {showDeliveryModal && room.commissionId && (
              <FinalDeliveryModal
                key={room.commissionId}
                isOpen={showDeliveryModal}
                onClose={() => setShowDeliveryModal(false)}
                commissionId={room.commissionId}
              isCreator={isCreator}
              commissionStatus={commissionStatus}
              commission={commission}
              onOpenReviewModal={() => setShowReviewModal(true)}
              onSuccess={({ action, summary }) => {
                if (action !== 'deleted') setShowDeliveryModal(false);
                refresh();
                const msg =
                  action === 'completed'
                    ? '🎉 Khách hàng đã xác nhận nghiệm thu tệp hoàn chỉnh — đơn hàng đã hoàn tất và chứng thư bản quyền đã được cấp!'
                    : action === 'deleted'
                      ? `🗑️ Creator đã gỡ tệp "${summary || ''}" khỏi Kho Bàn giao. Khách hàng vui lòng kiểm tra lại danh sách tệp mới nhất trước khi xác nhận.`
                      : `📦 Creator đã cập nhật Kho Bàn giao${summary ? ` (${summary})` : ''}. Khách hàng vui lòng tải về và mở kiểm tra kỹ từng tệp trước khi xác nhận hoàn tất.`;
                void chat.sendMessage(msg, 'SystemEvent').catch(() => null);
                if (action === 'completed' && !isCreator && !commission?.review) {
                  setShowReviewModal(true);
                }
              }}
            />
            )}

            {showReviewModal && room.commissionId && (
              <ReviewRatingModal
                key={`${room.commissionId}-${commission?.review ? 'reviewed' : 'new'}`}
                isOpen={showReviewModal}
                onClose={() => setShowReviewModal(false)}
                commissionId={room.commissionId}
              creatorName={partnerDisplayName || commission?.creatorName || 'Creator'}
              existingReview={commission?.review}
              onReviewSubmitted={() => {
                setShowReviewModal(false);
                refresh();
              }}
            />
            )}

            {room.commissionId && (
              <CancelRefundModal
                isOpen={showCancelModal}
                onClose={() => setShowCancelModal(false)}
                commissionId={room.commissionId}
              commission={commission}
              currentUserId={userId}
              onSuccess={(action) => {
                setShowCancelModal(false);
                refresh();
                const msgMap = {
                  cancelled_immediately:
                    '🚫 Đơn hàng đã được hủy theo chính sách và hoàn trả phần ký quỹ còn lại.',
                  cancel_requested:
                    '⏳ Đã gửi yêu cầu hủy đơn. Đối tác có 48 giờ để đồng ý hoặc từ chối.',
                  cancel_approved:
                    '✅ Yêu cầu hủy đơn đã được chấp thuận — đơn hàng đã hủy và hoàn trả phần ký quỹ còn lại.',
                  cancel_rejected:
                    '↩️ Yêu cầu hủy đơn đã bị từ chối — đơn hàng tiếp tục được thực hiện.',
                } as const;
                if (action === 'cancelled_immediately' || action === 'cancel_approved') {
                  cancelToastShownRef.current = true;
                  toast(
                    'Đơn hàng đã được hủy và hoàn phần ký quỹ còn lại. Phòng làm việc sẽ khóa lưu trữ.',
                    { icon: '🚫', duration: 6000 },
                  );
                } else if (action === 'cancel_requested') {
                  toast('Đã gửi yêu cầu hủy đơn. Đối tác có 48 giờ để phản hồi.', {
                    icon: '⏳',
                    duration: 5000,
                  });
                } else if (action === 'cancel_rejected') {
                  toast('Yêu cầu hủy đơn đã bị từ chối — đơn hàng tiếp tục được thực hiện.', {
                    icon: '↩️',
                    duration: 5000,
                  });
                }
                void chat.sendMessage(msgMap[action], 'SystemEvent').catch(() => null);
              }}
            />
            )}

            {room.commissionId && (
              <RaiseDisputeModal
                isOpen={showDisputeModal}
                onClose={() => setShowDisputeModal(false)}
                commissionId={room.commissionId}
              onSuccess={() => {
                setShowDisputeModal(false);
                refresh();
                void chat
                  .sendMessage(
                    '⚖️ Đã gửi yêu cầu khiếu nại tranh chấp tới Trọng tài sàn.',
                    'SystemEvent',
                  )
                  .catch(() => null);
              }}
            />
            )}

            {showDisputeDetailsModal && room.commissionId && (
              <DisputeDetailsModal
                key={room.commissionId}
                isOpen
                commissionId={room.commissionId}
                initialDispute={commission?.dispute}
                commission={commission}
                onClose={() => setShowDisputeDetailsModal(false)}
              />
            )}

            {showReplyModal && room.commissionId && (
              <CreatorReplyModal
                key={room.commissionId}
                isOpen
                commissionId={room.commissionId}
                reviewComment={commission?.review?.comment}
                reviewRating={commission?.review?.rating}
                onClose={() => setShowReplyModal(false)}
                onSuccess={() => {
                  setShowReplyModal(false);
                  refresh();
                }}
              />
            )}

            {mode === 'standalone' &&
              commission &&
              (currentMemberRole === 'client' || currentMemberRole === 'creator') && (
                <WorkroomTermsModal
                  isOpen={showTermsModal}
                  role={currentMemberRole}
                  commission={commission}
                  isSubmitting={acceptingTerms}
                  error={termsError}
                  onConfirm={handleAcceptWorkroomTerms}
                  onDismiss={() => router.push('/workroom')}
                  dismissLabel="Quay lại danh sách"
                />
              )}

            {showQuickRefModal && (
              <div
                className="artora-wr fixed inset-0 z-[80] flex items-center justify-center p-4"
                style={{ background: 'rgba(11, 13, 18, 0.45)', backdropFilter: 'blur(4px)' }}
                onClick={() => setShowQuickRefModal(false)}
              >
                <div
                  className="relative flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border bg-white shadow-2xl"
                  style={{ borderColor: 'var(--line)' }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '13px 16px',
                      borderBottom: '1px solid var(--line)',
                      background: 'var(--subtle)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <ImageIcon className="ico sm" style={{ color: 'var(--accent)' }} />
                      <b style={{ fontSize: 14 }}>Ảnh tham khảo nhanh ({referenceItems.length})</b>
                    </div>
                    <button
                      type="button"
                      className="iconbtn"
                      onClick={() => setShowQuickRefModal(false)}
                      aria-label="Đóng"
                    >
                      <X className="ico sm" />
                    </button>
                  </div>

                  <div style={{ padding: 16, overflowY: 'auto' }}>
                    {referenceItems.length === 0 ? (
                      <div className="empty-wip">
                        <ImageIcon className="ico lg" />
                        <b>Chưa có ảnh tham khảo</b>
                        <p>Đơn hàng này không có tệp ảnh tham khảo đính kèm.</p>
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
                                  onClick={() =>
                                    setLightboxState({ url: item.url, caption: item.label })
                                  }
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
                                <span>{item.label}</span>
                                {isImg ? (
                                  <button
                                    type="button"
                                    className="note-mini-btn"
                                    onClick={() =>
                                      setLightboxState({ url: item.url, caption: item.label })
                                    }
                                    title="Phóng to"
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
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {lightboxState && (
              <div
                className="artora-wr"
                role="dialog"
                aria-modal="true"
                onClick={() => setLightboxState(null)}
              >
                <div className="wr-lightbox">
                  <div className="wr-lightbox-card" onClick={(e) => e.stopPropagation()}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={lightboxState.url}
                      alt={lightboxState.caption || 'Xem trước hình ảnh'}
                    />
                    <div className="wr-lightbox-bar">
                      {lightboxState.caption && <span>{lightboxState.caption}</span>}
                      <a
                        href={lightboxState.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn xs"
                      >
                        <ExternalLink className="ico xs" />
                        Mở tab mới
                      </a>
                      <button
                        type="button"
                        className="btn xs primary"
                        onClick={() => setLightboxState(null)}
                      >
                        <X className="ico xs" />
                        Đóng
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </>,
          document.body,
        )}
    </div>
  );
}
