'use client';

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from '@/context/language-context';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { z } from 'zod';
import {
  ArrowLeft,
  BookOpen,
  BookmarkPlus,
  Check,
  CheckCheck,
  CheckCircle2,
  CircleAlert,
  Clock,
  Columns2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileArchive,
  FolderOpen,
  FileText,
  Globe,
  Image as ImageIcon,
  Lock,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelRightClose,
  Paperclip,
  Pencil,
  Pin,
  RefreshCw,
  RotateCcw,
  Send,
  Scale,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  UploadCloud,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

import { chatService } from '../services/chat.service';
import { WorkroomProgressPanel } from './workroom-progress-panel';
import { useChatHub } from '../hooks/use-chat-hub';
import { useAutoTranslate } from '../hooks/use-auto-translate';
import { WorkroomAddons } from './workroom-addons';
import { WorkroomStickyNotes } from './workroom-sticky-notes';
import type { ChatMessageDto, ChatRoomDto } from '../types/chat.types';
import { CreatorAssetPicker } from '@/features/creator-studio';
import { creatorProfileService } from '@/features/creator-studio/services/creator-profile.service';
import { isPortfolioImageUrl } from '@/lib/portfolio-link';
import { PageLoader } from '@/features/navigation';
import { useNotificationHub } from '@/features/notification/hooks/use-notification-hub';
import { commissionService } from '@/services/commission.service';
import { extractErrorMessage } from '@/lib/api-client';
import type { Commission, CommissionStatus, Milestone } from '@/types/commission.types';

import SubmitMilestoneModal from '@/components/modals/SubmitMilestoneModal';
import ApprovalRevisionModal from '@/components/modals/ApprovalRevisionModal';
import FinalDeliveryModal from '@/components/modals/FinalDeliveryModal';
import CreatorReplyModal from '@/components/modals/CreatorReplyModal';
import DisputeDetailsModal from '@/components/modals/DisputeDetailsModal';
import ReviewRatingModal from '@/components/modals/ReviewRatingModal';
import { ProtectedArtworkViewer } from '@/features/marketplace/components/protected-artwork-viewer';

function parseReviewComment(raw?: string | null) {
  if (!raw) return { userComment: '', tags: [] as string[] };
  const match = raw.match(/\[(?:Điểm|Đặc điểm) nổi bật:\s*([^\]]+)\]/i);
  if (!match) {
    return { userComment: raw.trim(), tags: [] as string[] };
  }
  const tags = match[1].split(',').map((t) => t.trim()).filter(Boolean);
  const userComment = raw.replace(match[0], '').trim();
  return { userComment, tags };
}

import CancelRefundModal from '@/components/modals/CancelRefundModal';
import RaiseDisputeModal from '@/components/modals/RaiseDisputeModal';
import WorkroomTermsModal from '@/components/modals/WorkroomTermsModal';

/** Tin nhắn đã hiện trên UI nhưng server chưa phát lại (chờ SignalR). */
interface PendingMessage {
  tempId: string;
  body: string;
}

const workroomMessageSchema = z.string().trim().max(4000, 'Tin nhắn tối đa 4000 ký tự.');

/** Trích xuất URL hoàn chỉnh cho attachment / WIP preview (ghép API host nếu url dạng tương đối). */
function resolveAttachmentUrl(url?: string | null): string {
  if (!url) return '';
  if (
    url.startsWith('http://') ||
    url.startsWith('https://') ||
    url.startsWith('blob:') ||
    url.startsWith('data:')
  ) {
    return url;
  }
  const baseUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5075/api/v1').trim();
  const origin = baseUrl.replace(/\/api\/v1\/?$/, '');
  return `${origin}${url.startsWith('/') ? '' : '/'}${url}`;
}

export function WorkroomScreen({ roomId, userId }: { roomId: string; userId: string | null }) {
  const { lang } = useLanguage();
  const isEng = lang === 'ENG';
  const [room, setRoom] = useState<ChatRoomDto | null>(null);
  const [messages, setMessages] = useState<ChatMessageDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [inputBody, setInputBody] = useState('');
  const [showAssetPicker, setShowAssetPicker] = useState(false);
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [depositingEscrow, setDepositingEscrow] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedFilePreview, setSelectedFilePreview] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingMessage[]>([]);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [autoTranslate, toggleAutoTranslate] = useAutoTranslate();
  const [translatingIds, setTranslatingIds] = useState<string[]>([]);
  const [failedTranslationIds, setFailedTranslationIds] = useState<string[]>([]);
  const [partnerReadAt, setPartnerReadAt] = useState<string | null>(null);

  // States cho Atelier Binder UI Right Page View & Zoom & Milestone Switcher
  const [rightPageView, setRightPageView] = useState<'canvas' | 'brief' | 'milestones'>('canvas');
  const [zoomScale, setZoomScale] = useState<number>(1);
  const [collapsedPanel, setCollapsedPanel] = useState<'none' | 'left' | 'right'>('none');
  const wipCanvasContainerRef = useRef<HTMLDivElement>(null);
  const [selectedMilestoneId, setSelectedMilestoneId] = useState<string | null>(null);

  // States cho các Modal Hợp đồng & Cột mốc
  const [commission, setCommission] = useState<Commission | null>(null);
  const [hasAddonMessages, setHasAddonMessages] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [showDeliveryModal, setShowDeliveryModal] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showDisputeModal, setShowDisputeModal] = useState(false);
  const [showReplyModal, setShowReplyModal] = useState(false);
  const [showDisputeDetailsModal, setShowDisputeDetailsModal] = useState(false);
  const [acceptingTerms, setAcceptingTerms] = useState(false);
  const [termsError, setTermsError] = useState<string | null>(null);
  const cancelToastShownRef = useRef(false);
  const [activeLightboxUrl, setActiveLightboxUrl] = useState<string | null>(null);
  const [showQuickRefDrawer, setShowQuickRefDrawer] = useState(false);

  // States & handlers cho tính năng đổi tên dự án (Workroom title)
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [editTitleInput, setEditTitleInput] = useState('');
  const [isSavingTitle, setIsSavingTitle] = useState(false);
  const [titleError, setTitleError] = useState<string | null>(null);

  const handleStartEditTitle = useCallback(() => {
    setEditTitleInput(room?.chatRoomTitle || commission?.title || '');
    setTitleError(null);
    setIsEditingTitle(true);
  }, [room, commission]);

  const handleCancelEditTitle = useCallback(() => {
    setIsEditingTitle(false);
    setTitleError(null);
  }, []);

  const handleSaveTitle = useCallback(async () => {
    const trimmed = editTitleInput.trim();
    if (!trimmed) {
      setTitleError('Tên dự án không được để trống.');
      return;
    }
    if (trimmed.length > 200) {
      setTitleError('Tên dự án tối đa 200 ký tự.');
      return;
    }
    if (!room?.commissionId) return;

    try {
      setIsSavingTitle(true);
      setTitleError(null);
      await commissionService.rename(room.commissionId, trimmed);

      // Cập nhật state phòng và đơn hàng ngay lập tức
      setRoom((prev) => (prev ? { ...prev, chatRoomTitle: trimmed } : prev));
      setCommission((prev) => (prev ? { ...prev, title: trimmed } : prev));
      setIsEditingTitle(false);
    } catch (err: unknown) {
      setTitleError(extractErrorMessage(err) || 'Không thể đổi tên dự án.');
    } finally {
      setIsSavingTitle(false);
    }
  }, [editTitleInput, room]);

  // Auto-detect clipping: Tự động nhận diện khoảng trống lề ngoài để thu gọn tab nếu bị khuất
  const binderRef = useRef<HTMLDivElement>(null);
  const [hasRightSpace, setHasRightSpace] = useState(true);
  const [hasLeftSpace, setHasLeftSpace] = useState(true);

  useEffect(() => {
    const checkSpace = () => {
      if (binderRef.current) {
        const parent = binderRef.current.parentElement || document.body;
        const parentRect = parent.getBoundingClientRect();
        const rect = binderRef.current.getBoundingClientRect();

        // Đo khoảng trống khả dụng tới viền khung chứa (main layout container)
        const rightClearance = parentRect.right - rect.right;
        const leftClearance = rect.left - parentRect.left;

        // Cần ít nhất 140px lề khả dụng để bung tab 135px mà không bị sát mép/khuất màn hình
        setHasRightSpace(rightClearance >= 140);
        setHasLeftSpace(leftClearance >= 140);
      }
    };

    checkSpace();
    window.addEventListener('resize', checkSpace);
    return () => window.removeEventListener('resize', checkSpace);
  }, []);

  const currentMemberRole = useMemo(() => {
    if (!userId) return undefined;
    const member = room?.members.find((m) => m.userId.toLowerCase() === userId.toLowerCase());
    return member?.memberRole?.toLowerCase();
  }, [room, userId]);

  const isCreator = currentMemberRole === 'creator';

  const partnerDisplayName = useMemo(() => {
    if (!room?.members || !userId) return isCreator ? 'Khách hàng' : 'Họa sĩ';
    const partner = room.members.find((m) => m.userId.toLowerCase() !== userId.toLowerCase());
    return partner?.fullName || (isCreator ? 'Khách hàng' : 'Họa sĩ');
  }, [room, userId, isCreator]);

  const isClient = currentMemberRole === 'client';
  const activeRole: 'client' | 'creator' = isCreator ? 'creator' : 'client';
  const commissionStatus: CommissionStatus = commission?.status ?? 'InProgress';

  // Kho tham khảo (Reference Board) — gộp ảnh khách tự upload/link VÀ ảnh AI phác thảo bố cục
  // mà khách đã chọn khi đặt đơn, để kho tham khảo trong workroom hiện đủ, không thiếu ảnh AI.
  const referenceItems = useMemo(() => {
    const uploaded = (commission?.referenceImages ?? []).map((url) => ({ url, label: null as string | null, isAi: false }));
    const ai = (commission?.aiReferenceImages ?? []).map((img) => ({ url: img.url, label: img.labelVi, isAi: true }));
    return [...uploaded, ...ai];
  }, [commission?.referenceImages, commission?.aiReferenceImages]);

  const acceptedTermsVersion = currentMemberRole === 'client'
    ? commission?.clientTermsVersion
    : currentMemberRole === 'creator'
      ? commission?.creatorTermsVersion
      : null;
  const currentTermsVersion = commission?.currentWorkroomTermsVersion ?? '1.0';
  const showTermsModal = Boolean(
    commission
    && commission.status !== 'Completed'
    && commission.status !== 'Cancelled'
    && (currentMemberRole === 'client' || currentMemberRole === 'creator')
    && acceptedTermsVersion !== currentTermsVersion,
  );

  const handleAcceptWorkroomTerms = useCallback(async () => {
    if (!commission || acceptingTerms) return;
    setAcceptingTerms(true);
    setTermsError(null);
    try {
      const updated = await commissionService.acceptWorkroomTerms(commission.id);
      setCommission(current => current ? { ...current, ...updated } : updated);
    } catch (err: unknown) {
      setTermsError(extractErrorMessage(err, 'Không thể ghi nhận xác nhận điều khoản.'));
    } finally {
      setAcceptingTerms(false);
    }
  }, [commission, acceptingTerms]);

  const isCommissionEnded = useMemo(() => {
    return (
      commissionStatus === 'Completed' ||
      commissionStatus === 'Cancelled'
    );
  }, [commissionStatus]);

  const isChatDisabled = Boolean(room?.isLocked || isCommissionEnded);

  const handleSelectFile = useCallback((file: File) => {
    setSelectedFile(file);
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const isImg = file.type.startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'].includes(ext);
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

  const activeStageMilestone = useMemo(() => {
    if (sortedMilestones.length === 0) return null;
    if (allMilestonesApproved || (commission?.currentStage && commission.currentStage > sortedMilestones.length)) {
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

  const totalMilestonesCount = sortedMilestones.length || 1;
  const approvedMilestonesCount = useMemo(() => {
    return sortedMilestones.filter((m) => m.status === 'Approved').length;
  }, [sortedMilestones]);

  const progressPercent = useMemo(() => {
    if (allMilestonesApproved) return 100;
    if (totalMilestonesCount === 0) return 0;
    return Math.round((approvedMilestonesCount / totalMilestonesCount) * 100) || 33;
  }, [allMilestonesApproved, totalMilestonesCount, approvedMilestonesCount]);

  const currentStageNum = displayedMilestone?.sequence ?? commission?.currentStage ?? 1;

  const deadlineText = useMemo(() => {
    if (commissionStatus === 'Cancelled') return 'Đã hủy đơn';
    if (allMilestonesApproved) return 'Hoàn tất';
    if (!commission?.deadlineAt) return 'Đang thực hiện';

    const diffMs = new Date(commission.deadlineAt).getTime() - new Date().getTime();
    if (diffMs < 0) {
      const overdueDays = Math.ceil(Math.abs(diffMs) / (1000 * 60 * 60 * 24));
      return `Quá hạn ${overdueDays} ngày`;
    }

    const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diffMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));

    if (days === 0 && hours === 0) {
      const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
      return `Còn ${minutes} phút`;
    }

    if (days === 0) {
      return `Còn ${hours} giờ`;
    }

    if (hours > 0) {
      return `Còn ${days} ngày ${hours} giờ`;
    }

    return `Còn ${days} ngày`;
  }, [commission, allMilestonesApproved, commissionStatus]);

  const rawWipUrl =
    displayedMilestone?.wipPreviewUrl ||
    displayedMilestone?.watermarkedUrl ||
    displayedMilestone?.originalWipUrl ||
    null;

  const currentWipPreviewUrl = resolveAttachmentUrl(rawWipUrl);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** Dịch một tin nhắn và cập nhật tại chỗ — không tải lại cả phòng. `force` = dịch lại bản cũ. */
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

  const handleIncoming = useCallback(
    (message: ChatMessageDto) => {
      setMessages((prev) => {
        if (prev.some((m) => m.messageId === message.messageId)) return prev;
        const last = prev[prev.length - 1];
        if (
          last &&
          last.senderId === message.senderId &&
          last.body.trim() === message.body.trim() &&
          Math.abs(new Date(message.sentAt).getTime() - new Date(last.sentAt).getTime()) < 15000
        ) {
          return prev;
        }
        return [...prev, message];
      });

      if (room?.commissionId) {
        void commissionService.getById(room.commissionId).then((c) => setCommission(c)).catch(() => null);
      }

      const isMyMessage = userId && message.senderId.toLowerCase() === userId.toLowerCase();

      if (isMyMessage) {
        setPending((prev) => {
          const index = prev.findIndex((p) => p.body === message.body);
          return index === -1 ? prev : [...prev.slice(0, index), ...prev.slice(index + 1)];
        });
        return;
      }

      // Xóa ngay trạng thái "đang nhập" khi nhận tin nhắn mới của đối tác
      setPartnerTyping(false);
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);

      if (autoTranslate && !message.translatedBody && message.body.trim()) {
        void translateOne(message.messageId);
      }
    },
    [userId, autoTranslate, translateOne, room],
  );

  const handleTyping = useCallback(
    () => {
      setPartnerTyping(true);
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      typingTimerRef.current = setTimeout(() => setPartnerTyping(false), 4000);
    },
    [],
  );

  const handleRead = useCallback(
    (readerId: string, lastReadAt: string) => {
      if (!userId || readerId.toLowerCase() === userId.toLowerCase()) return;
      setPartnerReadAt(lastReadAt);
    },
    [userId],
  );

  const chat = useChatHub(roomId, {
    onMessage: handleIncoming,
    onTyping: handleTyping,
    onRead: handleRead,
    onFailure: (reason) => setError(reason),
  });

  const handleToggleAutoTranslate = useCallback(() => {
    const turningOn = !autoTranslate;
    toggleAutoTranslate();
    if (!turningOn || !userId) return;

    const pendingMsgs = messages
      .filter((m) => m.senderId !== userId && !m.translatedBody && m.body.trim())
      .slice(-5);

    void (async () => {
      for (const message of pendingMsgs) {
        await translateOne(message.messageId);
      }
    })();
  }, [autoTranslate, toggleAutoTranslate, messages, userId, translateOne]);

  const markReadRef = useRef(chat.markRead);
  useEffect(() => {
    markReadRef.current = chat.markRead;
  }, [chat.markRead]);

  useEffect(
    () => () => {
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    },
    [],
  );

  const loadData = useCallback(async (isInitial = false) => {
    if (isInitial) setLoading(true);
    try {
      const [r, m] = await Promise.all([chatService.getRoom(roomId), chatService.getMessages(roomId)]);
      setRoom(r);
      if (r.commissionId) {
        try {
          const c = await commissionService.getById(r.commissionId);
          if (!c.dispute) {
            try {
              const d = await commissionService.getDispute(r.commissionId);
              if (d) c.dispute = d;
            } catch { }
          }
          setCommission(c);
        } catch { }
      }
      const rawList = [...m.items].reverse();
      const deduplicated: ChatMessageDto[] = [];
      for (const msg of rawList) {
        const last = deduplicated[deduplicated.length - 1];
        if (
          last &&
          last.senderId === msg.senderId &&
          last.body.trim() === msg.body.trim() &&
          Math.abs(new Date(msg.sentAt).getTime() - new Date(last.sentAt).getTime()) < 15000
        ) {
          continue;
        }
        deduplicated.push(msg);
      }
      setMessages(deduplicated);
      setPartnerReadAt(r.members.find((member) => member.userId !== userId)?.lastReadAt ?? null);
      setError(null);
      await chatService.markRead(roomId).catch(() => { });
    } catch (err: unknown) {
      setError(extractErrorMessage(err, 'Không tải được phòng làm việc.'));
    } finally {
      if (isInitial) setLoading(false);
    }
  }, [roomId, userId]);

  const refresh = useCallback(() => {
    setError(null);
    void loadData(false);
  }, [loadData]);

  useEffect(() => {
    void Promise.resolve().then(() => {
      void loadData(true);
    });
  }, [roomId, userId, loadData]);

  useNotificationHub((incoming) => {
    if (!room?.commissionId || incoming.refType !== 'Commission' || incoming.refId !== room.commissionId) {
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
    if (incoming.notificationType === 'DisputeStatusChanged' && titleLower.includes('yêu cầu hủy')) {
      toast(incoming.body || incoming.notificationTitle, { icon: '⏳', duration: 5000 });
      refresh();
    }
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, pending, partnerTyping]);

  useEffect(() => {
    if (loading || !userId) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    void markReadRef.current().catch(() => undefined);
  }, [messages.length, loading, userId]);

  async function handleSendFile(file: File) {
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
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (isChatDisabled || sending || uploading || !userId) return;

    const parsedBody = workroomMessageSchema.safeParse(inputBody);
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
        setInputBody('');
        setPending((prev) => [...prev, { tempId: `${Date.now()}-${prev.length}`, body }]);
        await chat.sendMessage(body);
      }
    } catch (err: unknown) {
      if (body) {
        setPending((prev) => prev.filter((p) => p.body !== body));
        setInputBody(body);
      }
      setError(extractErrorMessage(err, 'Không gửi được tin nhắn / tệp đính kèm.'));
    } finally {
      setSending(false);
    }
  }

  function formatEscrowDepositNotice(stage: number, isStaged: boolean, milestoneTitle?: string, amount?: number) {
    const amountText = amount && amount > 0 ? ` (${amount.toLocaleString('vi-VN')}đ)` : '';
    if (isStaged) {
      return `🛡️ Khách hàng đã nạp ký quỹ Escrow cho Mốc #${stage}${milestoneTitle ? ` (${milestoneTitle})` : ''}${amountText}. Creator có thể bắt đầu vẽ Mốc #${stage}!`;
    }
    return `🛡️ Khách hàng đã nạp đủ 100% ký quỹ Escrow${amountText} cho toàn bộ đơn hàng. Creator có thể bắt đầu vẽ từ Mốc #1!`;
  }

  const checkoutNoticeSentRef = useRef(false);
  useEffect(() => {
    if (chat.status !== 'connected' || !commission || checkoutNoticeSentRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const stageParam = params.get('depositedStage');
    if (!stageParam) return;
    checkoutNoticeSentRef.current = true;
    window.history.replaceState(null, '', window.location.pathname);

    const stage = Number(stageParam) || commission.currentStage || 1;
    const isStaged = params.get('staged') === '1';
    const amount = Number(params.get('depositAmount')) || 0;
    const dedupeKey = `workroom_escrow_notice_${commission.id}_${stage}`;
    const alreadyAnnounced = typeof window !== 'undefined' && sessionStorage.getItem(dedupeKey) === '1';
    const stageAlreadyDone = sortedMilestones.some((m) => m.sequence <= stage && m.status === 'Approved');
    if (alreadyAnnounced || stageAlreadyDone) return;

    if (typeof window !== 'undefined') sessionStorage.setItem(dedupeKey, '1');
    const milestoneTitle = sortedMilestones.find((m) => m.sequence === stage)?.title;
    void chat.sendMessage(formatEscrowDepositNotice(stage, isStaged, milestoneTitle, amount), 'SystemEvent').catch(() => null);
  }, [chat, commission, sortedMilestones]);

  async function handleDepositEscrow() {
    if (!room?.commissionId || depositingEscrow) return;
    const plannedAmount = (commission?.nextEscrowDepositAmount ?? 0) > 0
      ? (commission?.nextEscrowDepositAmount ?? 0)
      : (commission?.finalPrice ?? 0);
    setDepositingEscrow(true);
    setError(null);
    try {
      const updated = await commissionService.depositEscrow(room.commissionId);
      if (updated) {
        setCommission(current => current ? { ...current, ...updated } : updated);
      }
      refresh();
      const stage = updated?.currentStage ?? commission?.currentStage ?? 1;
      const isStaged = updated?.isStagedEscrow ?? commission?.isStagedEscrow ?? false;
      const milestoneTitle = (updated?.milestones ?? sortedMilestones).find((m) => m.sequence === stage)?.title;
      void chat.sendMessage(formatEscrowDepositNotice(stage, isStaged, milestoneTitle, plannedAmount), 'SystemEvent').catch(() => null);
    } catch (err: unknown) {
      setError(extractErrorMessage(err, 'Không thể nạp tiền ký quỹ.'));
    } finally {
      setDepositingEscrow(false);
    }
  }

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

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-5xl px-4 py-16 text-on-surface">
        <PageLoader label="Đang mở cuốn sổ Atelier Binder làm việc dự án đặt vẽ…" />
      </div>
    );
  }

  if (!room) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-16 text-center text-on-surface">
        <CircleAlert size={44} className="mx-auto mb-3 text-outline" />
        <h1 className="font-h1 text-xl font-bold">Không tìm thấy phòng trao đổi đơn đặt vẽ</h1>
        <p className="mt-2 text-sm text-on-surface-variant">Phòng trao đổi có thể chưa được tạo hoặc bạn không có quyền truy cập.</p>
        <Link href="/wallet" className="mt-6 inline-flex items-center gap-2 text-sm text-brand-periwinkle hover:underline">
          <ArrowLeft size={16} /> Quay lại trang cá nhân </Link>
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col items-center justify-center relative font-body pb-6">
      {/* Cảnh báo lỗi chung */}
      {error && (
        <div role="alert" className="w-full max-w-7xl z-10 mb-3 flex items-center gap-2 rounded-xl border border-[#A8321C]/40 bg-[#A8321C]/10 p-3 text-xs text-[#A8321C] [clip-path:polygon(10px_0,calc(100%-10px)_0,100%_10px,100%_calc(100%-10px),calc(100%-10px)_100%,10px_100%,0_calc(100%-10px),0_10px)]">
          <CircleAlert size={14} className="shrink-0 text-[#A8321C]" />
          <span>{error}</span>
        </div>
      )}

      {/* WRAPPER BÊN NGOÀI ĐỂ CÁC TAB BUNG BÊN NGOÀI BÌA SỔ KHÔNG BỊ CLIP-PATH CẮT */}
      <div ref={binderRef} className="relative w-full max-w-7xl z-10 my-auto pt-10 sm:pt-11">

            {/* TỜ NOTE TIẾN ĐỘ VÀ HẠN CHÓT Ở GÓC TRÊN BÊN TRÁI KHUNG SỔ (TUCKED BEHIND BINDER COVER AT Z-0) */}
            <div
              onClick={() => setRightPageView((prev) => (prev === 'milestones' ? 'canvas' : 'milestones'))}
              title="Xem chi tiết lộ trình tiến độ & hạn chót"
              className="hidden sm:block absolute top-1.5 sm:top-2 left-7 z-0 group cursor-pointer select-none transition-transform duration-300 hover:-translate-y-1.5"
            >
              {/* Thân mẩu Note (Cắt polygon 45 độ góc trái trên) */}
              <div
                className={`flex h-[46px] bg-[#FFFCF6] hover:bg-[#FFFCF6] transition-all duration-200 rounded-tr-xl rounded-tl-none px-4 items-center gap-3.5 shadow-xl [clip-path:polygon(12px_0,100%_0,100%_100%,0_100%,0_12px)] ${deadlineText.includes('Quá hạn')
                    ? 'group-hover:shadow-[0_-8px_20px_rgba(0,0,0,0.7),0_0_15px_rgba(248,113,113,0.3)]'
                    : 'group-hover:shadow-[0_-8px_20px_rgba(0,0,0,0.7),0_0_15px_rgba(0,229,153,0.35)]'
                  }`}
              >
                {/* Chấm Pin ghim sáng */}
                <div
                  className={`size-2 rounded-full shrink-0 ${deadlineText.includes('Quá hạn')
                      ? 'bg-[#A8321C]/10 shadow-[0_0_10px_#F87171]'
                      : 'bg-[#2F6B63] shadow-[0_0_10px_#2F6B63]'
                    }`}
                />

                {/* Tiêu đề & Icon */}
                <div className="flex items-center gap-2 text-xs font-bold text-[#241F1A] tracking-wide whitespace-nowrap">
                  <TrendingUp
                    size={15}
                    className={deadlineText.includes('Quá hạn') ? 'text-[#A8321C]' : 'text-[#2F6B63]'}
                  />
                  <span>Tiến độ &amp; Hạn chót</span>
                </div>

                {/* Chip 1: An toàn / Trạng thái */}
                <span
                  className={`text-[11px] font-bold px-3 py-1 rounded-lg whitespace-nowrap border ${deadlineText.includes('Quá hạn')
                      ? 'bg-[#A8321C]/15 border-[#A8321C]/40 text-[#A8321C]'
                      : 'bg-[#FFFCF6] border-[#2F6B63]/60 text-[#2F6B63]'
                    }`}
                >
                  {allMilestonesApproved
                    ? 'Hoàn thành 100%'
                    : deadlineText.includes('Quá hạn')
                      ? 'Cần chú ý'
                      : 'An toàn 100%'}
                </span>

                {/* Chip 2: Mốc hiện tại */}
                <span
                  className={`text-[11px] font-bold px-3 py-1 rounded-lg whitespace-nowrap border ${deadlineText.includes('Quá hạn')
                      ? 'bg-[#A8321C]/20 border-[#A8321C]/40 text-[#A8321C]'
                      : 'bg-[#FFFCF6] border-[#2F6B63]/60 text-[#2F6B63]'
                    }`}
                >
                  Mốc #{currentStageNum}
                </span>

                {/* Thời gian / Hạn chót */}
                <span
                  className={`text-xs whitespace-nowrap flex items-center gap-1.5 font-bold ${deadlineText.includes('Quá hạn') ? 'text-[#A8321C]' : 'text-[#2F6B63]'
                    }`}
                >
                  <Clock size={13} className="shrink-0" />
                  <span>{deadlineText}</span>
                </span>

                {/* Vạch tiến độ chạy ngầm ở đáy mẩu note */}
                <div className="absolute bottom-0 left-3 right-3 h-[3px] bg-[#FFFCF6] rounded-full overflow-hidden">
                  <div
                    style={{ width: `${progressPercent}%` }}
                    className={`h-full transition-all duration-500 ${deadlineText.includes('Quá hạn')
                        ? 'bg-[#A8321C]/10 shadow-[0_0_8px_rgba(248,113,113,0.9)]'
                        : 'bg-[#2F6B63] shadow-[0_0_10px_rgba(0,229,153,0.9)]'
                      }`}
                  />
                </div>
              </div>
            </div>

            {/* DẢI TAB CỐ ĐỊNH MÉP TRÁI (HỦY ĐƠN - TỰ ĐỘNG THU GỌN NẾU BỊ KHUẤT) */}
            <div className="hidden lg:flex absolute right-full bottom-20 flex-col gap-3 z-50 items-end">
              <button
                type="button"
                onClick={() => setShowCancelModal(true)}
                disabled={commissionStatus === 'Completed' || commissionStatus === 'Cancelled' || commissionStatus === 'Disputed'}
                title="Hủy đơn hàng thông thường"
                className={`group relative h-[44px] bg-[#FFFCF6] hover:bg-[#E5D8C2] border border-r-0 rounded-l-lg flex items-center justify-end pr-3.5 shadow-xl [clip-path:polygon(10px_0,100%_0,100%_100%,0_100%,0_10px)] [transition:width_0.3s_cubic-bezier(0.34,1.3,0.64,1),background-color_0.2s_ease,border-color_0.2s_ease] cursor-pointer ${!hasLeftSpace
                    ? showCancelModal
                      ? 'w-[46px] border-[#A8321C]/30 bg-[#E5D8C2] shadow-[0_0_12px_rgba(244,63,94,0.35)]'
                      : 'w-[46px] border-[#FFFCF6] hover:border-[#A8321C]/30'
                    : showCancelModal
                      ? 'w-[135px] border-[#A8321C]/30 bg-[#E5D8C2] shadow-[0_0_12px_rgba(244,63,94,0.35)] overflow-hidden'
                      : 'w-[46px] hover:w-[135px] border-[#FFFCF6] hover:border-[#A8321C]/30 overflow-hidden'
                  }`}
              >
                <span
                  className={`text-xs font-bold text-[#A8321C] mr-3 pl-3 transition-opacity duration-200 pointer-events-none select-none whitespace-nowrap ${hasLeftSpace
                      ? showCancelModal
                        ? 'opacity-100'
                        : 'opacity-0 group-hover:opacity-100'
                      : 'hidden'
                    }`}
                > Hủy đơn </span>
                <div className="flex items-center justify-center shrink-0 w-5">
                  <CircleAlert size={18} className="text-[#A8321C]" />
                </div>
                {!hasLeftSpace && (
                  <div className="absolute left-full ml-2 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none bg-[#FFFCF6]/95 border border-[#A8321C]/40 text-[#A8321C] text-xs font-bold px-2.5 py-1 rounded-lg shadow-2xl backdrop-blur-md whitespace-nowrap z-50"> Hủy đơn thông thường </div>
                )}
              </button>
            </div>

            {/* DẢI TAB CỐ ĐỊNH MÉP PHẢI (DUYỆT MỐC & KHO TỆP GỐC - TỰ ĐỘNG THU GỌN NẾU BỊ KHUẤT) */}
            <div className="hidden lg:flex absolute left-full top-[45%] -translate-y-1/2 flex-col gap-3 z-50 items-start">
              {/* Tab 1: Duyệt mốc */}
              <button
                type="button"
                onClick={() => setShowApprovalModal(true)}
                className={`group relative h-[44px] bg-[#FFFCF6] hover:bg-[#E5D8C2] border border-l-0 rounded-r-lg flex items-center pl-3.5 shadow-xl [clip-path:polygon(0_0,calc(100%-10px)_0,100%_10px,100%_100%,0_100%)] [transition:width_0.3s_cubic-bezier(0.34,1.3,0.64,1),background-color_0.2s_ease,border-color_0.2s_ease] cursor-pointer ${!hasRightSpace
                    ? showApprovalModal
                      ? 'w-[46px] border-[#2F6B63]/30 bg-[#E5D8C2] shadow-[0_0_12px_rgba(52,211,153,0.35)]'
                      : 'w-[46px] border-[#FFFCF6] hover:border-[#2F6B63]/30'
                    : showApprovalModal
                      ? 'w-[135px] border-[#2F6B63]/30 bg-[#E5D8C2] shadow-[0_0_12px_rgba(52,211,153,0.35)] overflow-hidden'
                      : 'w-[46px] hover:w-[135px] border-[#FFFCF6] hover:border-[#2F6B63]/30 overflow-hidden'
                  }`}
              >
                <div className="flex items-center justify-center shrink-0 w-5">
                  <Eye size={18} className="text-[#2F6B63]" />
                </div>
                <span
                  className={`text-xs font-bold text-[#2F6B63] ml-3 pr-3 transition-opacity duration-200 pointer-events-none select-none whitespace-nowrap ${hasRightSpace
                      ? showApprovalModal
                        ? 'opacity-100'
                        : 'opacity-0 group-hover:opacity-100'
                      : 'hidden'
                    }`}
                > Duyệt mốc </span>

                {/* Smart Tooltip khi ở dạng thu gọn (khi bị khuất/hẹp lề) */}
                {!hasRightSpace && (
                  <div className="absolute right-full mr-2 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none bg-[#FFFCF6]/95 border border-[#2F6B63]/40 text-[#2F6B63] text-xs font-bold px-2.5 py-1 rounded-lg shadow-2xl backdrop-blur-md whitespace-nowrap z-50"> Duyệt / Yêu cầu sửa mốc </div>
                )}
              </button>

              {/* Tab 2: Tài liệu & Ảnh Ref */}
              <button
                type="button"
                onClick={() => setShowQuickRefDrawer(true)}
                className={`group relative h-[44px] bg-[#FFFCF6] hover:bg-[#E5D8C2] border border-l-0 rounded-r-lg flex items-center pl-3.5 shadow-xl [clip-path:polygon(0_0,calc(100%-10px)_0,100%_10px,100%_100%,0_100%)] [transition:width_0.3s_cubic-bezier(0.34,1.3,0.64,1),background-color_0.2s_ease,border-color_0.25s_ease] cursor-pointer ${!hasRightSpace
                    ? showQuickRefDrawer
                      ? 'w-[46px] border-[#2C6A86]/30 bg-[#E5D8C2] shadow-[0_0_12px_rgba(56,189,248,0.35)]'
                      : 'w-[46px] border-[#FFFCF6] hover:border-[#2C6A86]/30'
                    : showQuickRefDrawer
                      ? 'w-[135px] border-[#2C6A86]/30 bg-[#E5D8C2] shadow-[0_0_12px_rgba(56,189,248,0.35)] overflow-hidden'
                      : 'w-[46px] hover:w-[135px] border-[#FFFCF6] hover:border-[#2C6A86]/30 overflow-hidden'
                  }`}
              >
                <div className="flex items-center justify-center shrink-0 w-5">
                  <ImageIcon size={18} className="text-[#2C6A86]" />
                </div>
                <span
                  className={`text-xs font-bold text-[#2C6A86] ml-3 pr-3 transition-opacity duration-200 pointer-events-none select-none whitespace-nowrap ${hasRightSpace
                      ? showQuickRefDrawer
                        ? 'opacity-100'
                        : 'opacity-0 group-hover:opacity-100'
                      : 'hidden'
                    }`}
                > Tài liệu mẫu </span>

                {/* Smart Tooltip khi ở dạng thu gọn (khi bị khuất/hẹp lề) */}
                {!hasRightSpace && (
                  <div className="absolute right-full mr-2 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none bg-[#FFFCF6]/95 border border-[#2C6A86]/40 text-[#2C6A86] text-xs font-bold px-2.5 py-1 rounded-lg shadow-2xl backdrop-blur-md whitespace-nowrap z-50">
                    Ảnh &amp; Tài liệu tham khảo ({referenceItems.length})
                  </div>
                )}
              </button>
            </div>

            {/* MAIN CONTAINER: BÌA SỔ (VIỀN NÉT LIỀN, MẢNH, BO 3 GÓC, CẮT CẠNH 1 GÓC PHẢI TRÊN) */}
            <div className="relative w-full bg-[#F7F2E9] border border-[#221E1A]/10 shadow-2xl flex flex-col lg:flex-row z-10 min-h-[720px] lg:h-[calc(100vh-8.5rem)] rounded-tl-3xl rounded-bl-3xl rounded-br-3xl [clip-path:polygon(0_0,calc(100%-24px)_0,100%_24px,100%_100%,0_100%)]">

              {/* GÁY SỔ LÒ XO KIM LOẠI Ở GIỮA */}
              <div className={`hidden lg:flex absolute left-1/2 top-0 bottom-0 -translate-x-1/2 w-8 z-30 flex-col justify-between py-6 pointer-events-none items-center transition-opacity duration-300 ease-in-out ${collapsedPanel === 'none' ? 'opacity-100' : 'opacity-0'}`}>
                {Array.from({ length: 14 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="w-10 h-3 bg-gradient-to-r from-[#E5D8C2] via-[#E5D8C2] to-[#E5D8C2] shadow-md border border-black transform -rotate-3"
                  />
                ))}
              </div>

              {/* ========================================================================= */}
              {/* TRANG TRÁI (LEFT PAGE): LOGBOOK SKETCH & SIGNALR LIVE CHAT */}
              {/* ========================================================================= */}
              <div
                className={`transition-[width,flex] duration-300 ease-in-out relative flex flex-col overflow-hidden rounded-tl-3xl rounded-bl-3xl ${
                  collapsedPanel === 'left'
                    ? 'w-full lg:w-14 shrink-0'
                    : collapsedPanel === 'right'
                      ? 'flex-1 w-full'
                      : 'flex-1 w-full lg:w-1/2'
                }`}
              >
                {collapsedPanel === 'left' ? (
                  <button
                    type="button"
                    onClick={() => setCollapsedPanel('none')}
                    title="Nhấn vào tờ ghim để khôi phục chia đôi hai trang (50/50)"
                    className="w-full h-full py-3 lg:py-6 px-3 lg:px-1 bg-[#FFFCF6] border-b lg:border-b-0 lg:border-r border-[#221E1A]/10 hover:border-[#221E1A]/20 transition-all duration-200 flex flex-row lg:flex-col items-center justify-between cursor-pointer group shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] select-none"
                  >
                    <div className="flex flex-row lg:flex-col items-center gap-1.5">
                      <div className="size-8 rounded-full bg-[#FFFCF6] border border-[#221E1A]/10 flex items-center justify-center shadow-md group-hover:scale-105 group-hover:bg-[#F0E7D8] group-hover:border-[#221E1A]/20 transition-all">
                        <Pin size={16} className="text-[#746A5F] group-hover:text-[#241F1A] transition-colors" />
                      </div>
                    </div>
                    <div className="my-auto flex items-center justify-center lg:[writing-mode:vertical-rl] lg:rotate-180">
                      <span className="text-xs font-bold tracking-widest text-[#746A5F] group-hover:text-[#241F1A] uppercase transition-colors whitespace-nowrap">
                        TRAO ĐỔI &amp; CHAT
                      </span>
                    </div>
                    <div className="flex items-center gap-1 text-[11px] font-semibold text-[#746A5F] group-hover:text-[#6E6459]">
                      <Columns2 size={14} className="group-hover:scale-110 transition-transform" />
                      <span className="text-[10px] font-bold tracking-wider lg:hidden">MỞ LẠI (50/50)</span>
                      <span className="hidden lg:block text-[9px] font-mono [writing-mode:vertical-rl] lg:rotate-180">50/50</span>
                    </div>
                  </button>
                ) : (
                  <div className="w-full h-full bg-[#FFFCF6] border-b lg:border-b-0 lg:border-r border-[#221E1A]/10 p-4 lg:p-6 flex flex-col justify-between relative overflow-hidden">

                {/* Nền Hoạ tiết Lưới Chấm Dot-Grid Paper Texture */}
                <div
                  className="absolute inset-0 opacity-[0.05] pointer-events-none"
                  style={{
                    backgroundImage: 'radial-gradient(#746A5F 1px, transparent 1px)',
                    backgroundSize: '16px 16px',
                  }}
                />

                {/* HEADER TRANG TRÁI */}
                <div className="relative z-10 shrink-0 pb-3 border-b border-[#221E1A]/10 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <Link href={activeRole === 'creator' ? '/creator/commissions' : '/client/commissions'} className="rounded-lg bg-[#FFFCF6] border border-[#221E1A]/10 p-2 text-outline hover:text-[#241F1A] transition" title="Quay lại danh sách">
                      <ArrowLeft size={16} />
                    </Link>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-brand-periwinkle/15 border border-brand-periwinkle/30 px-2 py-0.5 text-[10px] font-mono font-bold text-brand-periwinkle [clip-path:polygon(4px_0,100%_0,100%_calc(100%-4px),calc(100%-4px)_100%,0_100%,0_4px)]">
                          COMMISSION #CMD-{roomId.slice(0, 8).toUpperCase()}
                        </span>
                        {isEditingTitle ? (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <input
                              type="text"
                              value={editTitleInput}
                              onChange={(e) => {
                                setEditTitleInput(e.target.value);
                                if (titleError) setTitleError(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') void handleSaveTitle();
                                if (e.key === 'Escape') handleCancelEditTitle();
                              }}
                              maxLength={200}
                              disabled={isSavingTitle}
                              autoFocus
                              placeholder="Nhập tên dự án mới..."
                              className="bg-[#E5D8C2] border border-brand-periwinkle/80 rounded px-2.5 py-0.5 text-xs text-[#241F1A] focus:outline-none focus:ring-1 focus:ring-brand-periwinkle min-w-[200px] max-w-[340px]"
                            />
                            <button
                              type="button"
                              onClick={() => void handleSaveTitle()}
                              disabled={isSavingTitle || !editTitleInput.trim()}
                              className="px-2 py-1 rounded bg-brand-periwinkle text-[#FFFCF6] hover:bg-[#8C3718] transition disabled:opacity-50 text-xs font-bold inline-flex items-center gap-1 shadow"
                              title="Lưu tên mới (Enter)"
                            >
                              {isSavingTitle ? <RefreshCw size={12} className="animate-spin" /> : <Check size={12} />}
                              <span>Lưu</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleCancelEditTitle}
                              disabled={isSavingTitle}
                              className="px-2 py-1 rounded text-outline hover:text-[#241F1A] hover:bg-[#F0E7D8] transition text-xs inline-flex items-center gap-1"
                              title="Hủy (Esc)"
                            >
                              <X size={12} />
                              <span>Hủy</span>
                            </button>
                            {titleError && (
                              <span className="text-[10px] text-[#A8321C] font-normal">{titleError}</span>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <h1 className="font-h1 font-bold text-sm text-on-surface line-clamp-1">{room.chatRoomTitle || 'Phòng trao đổi dự án'}</h1>
                            <button
                              type="button"
                              onClick={handleStartEditTitle}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium text-brand-periwinkle bg-brand-periwinkle/10 hover:bg-brand-periwinkle/20 border border-brand-periwinkle/30 rounded transition"
                              title="Đổi tên dự án"
                            >
                              <Pencil size={11} />
                              <span>Đổi tên</span>
                            </button>
                          </div>
                        )}
                      </div>
                      <p className="text-[11px] text-on-surface-variant mt-0.5">
                        Thành viên: {room.members.map((m) => (m.userId === userId ? ("Bạn (" + (m.fullName || "You") + ")") : (m.fullName || "Người dùng"))).join(", ")}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCollapsedPanel((prev) => (prev === 'left' ? 'none' : 'left'))}
                      className="size-8 rounded-lg bg-[#FFFCF6] hover:bg-[#F0E7D8] border border-[#221E1A]/10 text-[#746A5F] hover:text-[#241F1A] transition flex items-center justify-center shadow cursor-pointer"
                      title="Thu gọn khung trò chuyện (Phóng to khung tranh)"
                    >
                      <PanelLeftClose size={15} />
                    </button>
                    {/* Thẻ Trạng Thái Kênh Trực Tiếp (100% dữ liệu thực SignalR, không giả lập Online) */}
                    <div
                      title={
                        chat.status === 'connected'
                          ? 'Kênh kết nối thời gian thực (SignalR) đang hoạt động ổn định.'
                          : 'Đang kết nối lại kênh truyền thời gian thực...'
                      }
                      className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-[11px] font-semibold transition [clip-path:polygon(6px_0,100%_0,100%_calc(100%-6px),calc(100%-6px)_100%,0_100%,0_6px)] ${chat.status === 'connected'
                          ? 'border-[#2F6B63]/40 bg-[#2F6B63]/10 text-[#2F6B63] shadow-[0_0_10px_rgba(52,211,153,0.15)]'
                          : 'border-[#8A6A1F]/40 bg-[#8A6A1F]/10 text-[#8A6A1F]'
                        }`}
                    >
                      {chat.status === 'connected' ? (
                        <>
                          <span className="size-2 rounded-full bg-[#2F6B63]/10 animate-pulse shrink-0" />
                          <span>{partnerTyping ? `${partnerDisplayName} đang nhập...` : 'Kênh trực tiếp'}</span>
                        </>
                      ) : (
                        <>
                          <span className="size-2 rounded-full bg-[#8A6A1F]/10 animate-ping shrink-0" />
                          <span>Đang kết nối lại...</span>
                        </>
                      )}
                    </div>

                    {/* Công tắc Auto Translate */}
                    <button
                      type="button"
                      onClick={handleToggleAutoTranslate}
                      aria-pressed={autoTranslate}
                      title="Tự động dịch tin nhắn đối tác"
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${autoTranslate
                        ? 'border-brand-periwinkle/50 bg-brand-periwinkle/20 text-brand-periwinkle'
                        : 'border-[#221E1A]/10 bg-[#FFFCF6] text-outline hover:text-[#241F1A]'
                        }`}
                    >
                      <Globe size={12} /> Dịch AI <span className={`inline-block size-2 rounded-full ${autoTranslate ? 'bg-brand-periwinkle animate-pulse' : 'bg-[#F0E7D8]'}`} />
                    </button>

                    {/* Nút Khiếu Nại / Xem Hồ Sơ Tranh Chấp */}
                    {(commission?.dispute || commissionStatus === 'Cancelled' || commissionStatus === 'Disputed' || (commissionStatus !== 'Completed')) && (
                      <button
                        type="button"
                        onClick={() => (commission?.dispute || commissionStatus === 'Cancelled' || commissionStatus === 'Disputed') ? setShowDisputeDetailsModal(true) : setShowDisputeModal(true)}
                        title={commission?.dispute || commissionStatus === 'Cancelled' ? 'Xem hồ sơ và kết quả giải quyết tranh chấp' : 'Gửi khiếu nại tranh chấp với Trọng tài sàn'}
                        className="group relative flex size-9 shrink-0 items-center justify-center border border-[#8A6A1F]/40 bg-[#FFFCF6] hover:bg-[#E5D8C2] hover:border-[#8A6A1F]/30 text-[#8A6A1F] transition shadow-md [clip-path:polygon(10px_0,100%_0,100%_100%,0_100%,0_10px)]"
                      >
                        <Scale size={18} className="text-[#8A6A1F] group-hover:scale-110 transition-transform" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={refresh}
                      className="rounded-lg bg-[#FFFCF6] border border-[#221E1A]/10 p-2 text-outline hover:text-[#241F1A] transition"
                      title="Tải lại tin nhắn"
                    >
                      <RefreshCw size={13} />
                    </button>
                  </div>
                </div>

                {/* BANNER TRANH CHẤP (ĐANG XỬ LÝ HOẶC ĐÃ CÓ PHÁN QUYẾT RESOLVED) */}
                {commission?.dispute && (
                  commission.dispute.status === 'Resolved' || commissionStatus !== 'Disputed' ? (
                    <div className="relative z-10 my-3 border border-[#2F6B63]/40 bg-[#2F6B63]/15 p-3.5 text-xs text-[#2F6B63] shadow-lg [clip-path:polygon(0_0,calc(100%-12px)_0,100%_12px,100%_100%,0_100%)]">
                      <div className="flex items-start gap-2.5">
                        <div className="shrink-0 p-1 bg-[#2F6B63]/20 rounded-md text-[#2F6B63] border border-[#2F6B63]/40">
                          <Scale size={16} />
                        </div>
                        <div className="flex-1 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-h1 font-bold text-[#2F6B63] text-xs uppercase tracking-wider">
                              Phán quyết tranh chấp trọng tài (Trạng thái: {commission.dispute.status})
                            </p>
                            <button
                              type="button"
                              onClick={() => setShowDisputeDetailsModal(true)}
                              className="px-2.5 py-1 rounded-lg bg-[#2F6B63]/20 hover:bg-[#2F6B63]/20 border border-[#2F6B63]/40 text-[#2F6B63] text-[11px] font-bold transition"
                            > Xem hồ sơ chi tiết </button>
                          </div>
                          <div className="space-y-1 text-[11px] text-[#2F6B63] border-t border-[#2F6B63]/30 pt-2">
                            {commission.dispute.resolution && (
                              <p><strong>Phán quyết xử lý:</strong> <span className="text-[#241F1A] font-semibold">{commission.dispute.resolution}</span></p>
                            )}
                            {commission.dispute.adminNote && (
                              <p><strong>Ghi chú quyết định:</strong> <span className="text-[#241F1A] italic">{commission.dispute.adminNote}</span></p>
                            )}
                            <div className="flex flex-wrap gap-4 pt-1">
                              {commission.dispute.clientRefundAmount != null && (
                                <span><strong>Hoàn khách:</strong> {new Intl.NumberFormat('vi-VN').format(commission.dispute.clientRefundAmount)} VND</span>
                              )}
                              {commission.dispute.artistPayAmount != null && (
                                <span><strong>Họa sĩ nhận:</strong> {new Intl.NumberFormat('vi-VN').format(commission.dispute.artistPayAmount)} VND</span>
                              )}
                              {commission.dispute.resolvedAt && (
                                <span className="text-[#2F6B63]"><strong>Ngày giải quyết:</strong> {new Date(commission.dispute.resolvedAt).toLocaleString('vi-VN')}</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="relative z-10 my-3 border border-[#8A6A1F]/40 bg-[#8A6A1F]/15 p-3.5 text-xs text-[#8A6A1F] flex items-start gap-2.5 shadow-lg [clip-path:polygon(0_0,calc(100%-12px)_0,100%_12px,100%_100%,0_100%)]">
                      <div className="shrink-0 p-1 bg-[#8A6A1F]/20 rounded-md text-[#8A6A1F] border border-[#8A6A1F]/40">
                        <ShieldAlert size={16} />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center justify-between">
                          <p className="font-h1 font-bold text-[#8A6A1F] text-xs uppercase tracking-wider">Đơn hàng đang trong quá trình khiếu nại tranh chấp (Disputed)</p>
                          <button
                            type="button"
                            onClick={() => setShowDisputeDetailsModal(true)}
                            className="px-2 py-0.5 rounded bg-[#8A6A1F]/20 hover:bg-[#8A6A1F]/20 border border-[#8A6A1F]/40 text-[#8A6A1F] text-[10px] font-bold"
                          > Chi tiết </button>
                        </div>
                        <p className="text-[11px] text-[#8A6A1F] leading-relaxed mt-0.5"> Hồ sơ khiếu nại đã được chuyển đến Ban Trọng tài sàn để thẩm định. Tiền ký quỹ được tạm khóa an toàn cho đến khi có phán quyết chính thức. </p>
                        <div className="mt-2 space-y-1 border-t border-[#8A6A1F]/30 pt-2 text-[11px]">
                          <p><strong>Lý do:</strong> {commission.dispute.reason}</p>
                          <p><strong>Ngày tạo:</strong> {new Date(commission.dispute.createdAt).toLocaleString('vi-VN')}</p>
                        </div>
                      </div>
                    </div>
                  )
                )}

                {/* CẢNH BÁO BẢO VỆ ESCROW */}
                <div className="relative z-10 my-3 border border-brand-periwinkle/30 bg-brand-periwinkle/10 p-3 text-xs text-on-surface flex items-start gap-2.5 shadow-lg [clip-path:polygon(0_0,calc(100%-12px)_0,100%_12px,100%_100%,0_100%)]">
                  <div className="shrink-0 p-1 bg-brand-periwinkle/20 rounded-md text-brand-periwinkle border border-brand-periwinkle/40">
                    <ShieldCheck size={16} />
                  </div>
                  <div className="flex-1">
                    <p className="font-h1 text-[0.75rem] font-semibold uppercase tracking-[0.12em] text-[#8F2916]">Bảo Vệ Thanh Toán ký quỹ An Toàn</p>
                    <p className="mt-1 text-[0.8125rem] leading-relaxed text-[#4A423A]"> Các bản phác thảo được xem thử trực quan ở khung bên phải. Tiền được bảo vệ an toàn trong ký quỹ và chỉ giải ngân khi bạn đồng ý duyệt từng mốc. </p>
                  </div>

                </div>

                {/* DANH SÁCH TIN NHẮN REAL-TIME */}
                <div className="relative z-10 flex-1 overflow-y-auto space-y-3 pr-1 my-2 min-h-[300px] lg:min-h-0">
                  {commission && <WorkroomAddons commission={commission} isCreator={isCreator} onUpdated={setCommission} onPresenceChanged={setHasAddonMessages} />}
                  {messages.length === 0 && pending.length === 0 && !hasAddonMessages ? (
                    <div className="flex h-full flex-col items-center justify-center text-center text-xs text-outline p-6 space-y-2">
                      <BookOpen size={32} className="text-outline/50" />
                      <p className="font-semibold text-on-surface">Chưa có tin nhắn nào trong phòng làm việc</p>
                      <p className="max-w-xs text-[11px] text-on-surface-variant">Hãy gửi lời chào hoặc đính kèm tệp phác thảo để bắt đầu trao đổi chi tiết dự án nha!</p>
                    </div>
                  ) : (
                    messages.map((msg) => {
                      const isMe = userId && msg.senderId === userId;
                      const isTranslating = translatingIds.includes(msg.messageId);
                      return (
                        <div key={msg.messageId} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                          <div className="mb-1 flex items-center gap-2 text-[10px] text-outline">
                            <span className="font-semibold text-on-surface">{isMe ? 'Bạn' : msg.senderFullName || 'Đối tác'}</span>
                            <span>{new Date(msg.sentAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</span>
                          </div>

                          <div
                            className={`max-w-[88%] min-w-0 overflow-hidden p-3 text-xs leading-relaxed shadow-md ${isMe
                              ? 'bg-brand-periwinkle text-[#FFFCF6] font-semibold rounded-2xl rounded-tr-none'
                              : 'border border-[#221E1A]/10 bg-[#FFFCF6] text-on-surface rounded-2xl rounded-tl-none'
                              }`}
                          >
                            {(() => {
                              const urlRegex = /(https?:\/\/[^\s]+)/gi;
                              const parts = msg.body.split(urlRegex);
                              const urls = msg.body.match(urlRegex) || [];
                              const textOnly = parts.filter((p) => !/^https?:\/\//i.test(p)).join('').trim();
                              return (
                                <div className="space-y-2">
                                  {textOnly && (
                                    <p className="whitespace-pre-wrap break-words">{textOnly}</p>
                                  )}
                                  {urls.map((rawUrl, i) => {
                                    const isPdf = /\.pdf(\?|$)/i.test(rawUrl);
                                    const isImg = !isPdf && (isPortfolioImageUrl(rawUrl) || /\.(png|jpe?g|webp|gif|avif)(\?|$)/i.test(rawUrl) || rawUrl.includes('commissions/references'));
                                    if (isImg) {
                                      const fullImg = resolveAttachmentUrl(rawUrl);
                                      return (
                                        <button
                                          key={i}
                                          type="button"
                                          onClick={() => setActiveLightboxUrl(fullImg)}
                                          className="block overflow-hidden rounded-xl border border-[#221E1A]/12 bg-[#F0E7D8] cursor-pointer hover:opacity-95 transition"
                                          title="Bấm để xem ảnh gốc"
                                        >
                                          {/* eslint-disable-next-line @next/next/no-img-element */}
                                          <img src={fullImg} alt="Ảnh đính kèm" className="max-h-48 w-full object-cover" />
                                        </button>
                                      );
                                    }
                                    return (
                                      <a
                                        key={i}
                                        href={isPdf ? resolveAttachmentUrl(rawUrl) : rawUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium break-all transition ${isMe
                                          ? 'border-brand-navy/20 bg-brand-navy/10 text-[#241F1A] hover:bg-brand-navy/20'
                                          : 'border-[#221E1A]/10 bg-[#F0E7D8] text-[#6E6459] hover:bg-[#F0E7D8]'
                                          }`}
                                      >
                                        {isPdf ? <FileText size={13} className="shrink-0" /> : <ExternalLink size={13} className="shrink-0" />}
                                        <span className="truncate">{rawUrl.replace(/^https?:\/\/(www\.)?/, '')}</span>
                                      </a>
                                    );
                                  })}
                                </div>
                              );
                            })()}

                            {msg.translatedBody && msg.translatedBody.trim() !== msg.body.trim() && (
                              <div className="mt-2 border-t border-[#221E1A]/12 pt-2 text-[11px] italic opacity-90">
                                <p className="flex items-center gap-1 font-semibold not-italic">
                                  <Globe size={11} /> Bản dịch: </p>
                                <p>{msg.translatedBody}</p>
                              </div>
                            )}

                            {msg.attachments && msg.attachments.length > 0 && (
                              <div className="mt-2.5 space-y-2">
                                {msg.attachments.map((att) => {
                                  const ext = att.fileName ? att.fileName.split('.').pop()?.toLowerCase() : '';
                                  const isImg = (att.mimeType && att.mimeType.startsWith('image/')) || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'].includes(ext || '');
                                  const fullAttUrl = resolveAttachmentUrl(att.fileUrl);
                                  return (
                                    <div key={att.messageAttachmentId} className="overflow-hidden rounded-xl border border-[#221E1A]/12 bg-[#F0E7D8]">
                                      {isImg ? (
                                        <button
                                          type="button"
                                          onClick={() => setActiveLightboxUrl(fullAttUrl)}
                                          className="group relative block w-full overflow-hidden rounded-xl bg-[#F0E7D8] cursor-pointer"
                                        >
                                          {/* eslint-disable-next-line @next/next/no-img-element */}
                                          <img
                                            src={fullAttUrl}
                                            alt={att.fileName || 'Ảnh'}
                                            className="max-h-56 w-full object-contain rounded-xl transition duration-200 group-hover:scale-[1.01]"
                                          />
                                          <div className="absolute inset-0 flex items-center justify-center bg-[#F0E7D8] opacity-0 transition duration-200 group-hover:opacity-100 text-[#241F1A] text-xs font-semibold gap-1.5">
                                            <Eye size={16} /> Xem ảnh gốc </div>
                                        </button>
                                      ) : (
                                        <div className="flex items-center justify-between p-2 text-[11px]">
                                          <span className="inline-flex items-center gap-1.5 truncate text-on-surface font-medium">
                                            <FileText size={14} className="text-brand-periwinkle shrink-0" /> {att.fileName || 'Tệp đính kèm'}
                                          </span>
                                          <a
                                            href={fullAttUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="ml-2 inline-flex items-center gap-1 rounded-lg bg-brand-periwinkle/20 px-2 py-1 font-semibold text-brand-periwinkle hover:bg-brand-periwinkle hover:text-[#FFFCF6] transition"
                                          >
                                            <Download size={12} /> Tải </a>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>

                          <div className="mt-1 flex items-center gap-2 text-[10px] text-outline">
                            {isTranslating && (
                              <span className="inline-flex items-center gap-1 text-brand-periwinkle">
                                <RefreshCw size={10} className="animate-spin" /> Đang dịch… </span>
                            )}

                            {!isMe && !msg.translatedBody && !isTranslating && (
                              failedTranslationIds.includes(msg.messageId) ? (
                                <button
                                  type="button"
                                  onClick={() => void translateOne(msg.messageId)}
                                  className="inline-flex items-center gap-1 text-[#A8321C] hover:underline"
                                >
                                  <CircleAlert size={10} /> Dịch lỗi </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => void translateOne(msg.messageId)}
                                  className="inline-flex items-center gap-1 hover:text-on-surface"
                                >
                                  <Globe size={10} /> Dịch </button>
                              )
                            )}

                            {isMe && msg.messageId === lastMineId && (
                              <span className="inline-flex items-center gap-1">
                                {partnerReadMine ? (
                                  <>
                                    <CheckCheck size={11} className="text-brand-periwinkle" /> Đã xem </>
                                ) : (
                                  <>
                                    <Check size={11} /> Đã gửi </>
                                )}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}

                  {pending.map((item) => (
                    <div key={item.tempId} className="flex flex-col items-end">
                      <div className="mb-1 flex items-center gap-2 text-[10px] text-outline">
                        <span>Bạn</span>
                        <span className="inline-flex items-center gap-1"><Clock size={10} /> đang gửi</span>
                      </div>
                      <div className="max-w-[85%] rounded-2xl rounded-tr-none bg-brand-periwinkle/60 p-3 text-xs leading-relaxed text-[#241F1A] font-semibold">
                        <p className="whitespace-pre-wrap">{item.body}</p>
                      </div>
                    </div>
                  ))}

                  {partnerTyping && (
                    <div className="flex items-center gap-2 text-[11px] text-outline" aria-live="polite">
                      <span className="flex gap-1">
                        <span className="size-1.5 animate-bounce rounded-full bg-brand-periwinkle [animation-delay:0ms]" />
                        <span className="size-1.5 animate-bounce rounded-full bg-brand-periwinkle [animation-delay:150ms]" />
                        <span className="size-1.5 animate-bounce rounded-full bg-brand-periwinkle [animation-delay:300ms]" />
                      </span> Đối tác đang nhập tin nhắn… </div>
                  )}

                  <div ref={bottomRef} />
                </div>

                {/* Ô NHẬP TIN NHẮN */}
                <div className="relative z-10 shrink-0 pt-3 border-t border-[#221E1A]/10">
                  {isCommissionEnded && (
                    <div className="mb-2 flex items-center justify-center gap-2 border border-[#8A6A1F]/40 bg-[#8A6A1F]/10 px-3 py-2 text-center text-xs font-semibold text-[#8A6A1F] [clip-path:polygon(6px_0,calc(100%-6px)_0,100%_6px,100%_calc(100%-6px),calc(100%-6px)_100%,6px_100%,0_calc(100%-6px),0_6px)]">
                      <Lock size={14} className="shrink-0" />
                      <span>Dự án đã kết thúc. Phòng trao đổi hiện đã khóa lưu trữ.</span>
                    </div>
                  )}

                  {selectedFile && (
                    <div className="mb-2 flex items-center justify-between gap-3 border border-brand-periwinkle/40 bg-brand-periwinkle/10 p-2 text-xs [clip-path:polygon(6px_0,calc(100%-6px)_0,100%_6px,100%_calc(100%-6px),calc(100%-6px)_100%,6px_100%,0_calc(100%-6px),0_6px)]">
                      <div className="flex items-center gap-2 overflow-hidden">
                        {selectedFilePreview ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={selectedFilePreview} alt="Xem thử" className="size-10 rounded-md object-cover border border-[#221E1A]/20 shrink-0" />
                        ) : (
                          <div className="flex size-10 items-center justify-center rounded-md bg-[#F0E7D8] text-brand-periwinkle shrink-0">
                            <FileText size={18} />
                          </div>
                        )}
                        <div className="truncate">
                          <p className="font-semibold text-on-surface truncate text-xs">{selectedFile.name}</p>
                          <p className="text-[10px] text-outline">{(selectedFile.size / 1024 / 1024).toFixed(2)} MB · {isEng ? 'ready to send' : 'Sẵn sàng gửi'}</p>
                        </div>
                      </div>
                      <button type="button" onClick={clearSelectedFile} className="rounded-full bg-[#F0E7D8] p-1 text-outline hover:text-[#241F1A] shrink-0">
                        <X size={14} />
                      </button>
                    </div>
                  )}

                  <input
                    type="file"
                    ref={fileInputRef}
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleSelectFile(file);
                      e.target.value = '';
                    }}
                  />

                  {showAssetPicker && isCreator && !isChatDisabled && <CreatorAssetPicker commissionId={room.commissionId} onClose={() => setShowAssetPicker(false)} onSelect={body => {
                    const combined = [inputBody, body].filter(Boolean).join('\n\n');
                    const parsed = workroomMessageSchema.safeParse(combined);
                    if (!parsed.success) { setError(
                isEng
                  ? 'Asset content plus your message exceeds 4000 characters. Shorten the note before inserting.'
                  : 'Nội dung tài nguyên và tin nhắn vượt 4000 ký tự. Hãy rút gọn ghi chú trước khi chèn.',
              ); setShowAssetPicker(false); return; }
                    setInputBody(parsed.data); setShowAssetPicker(false);
                  }} />}
                  <form onSubmit={handleSendMessage} className="flex items-center gap-2">
                    {/* Nút Khiếu Nại Tranh Chấp (Icon Scale Cái cân Trọng tài - Vị trí góc dưới bên trái) */}
                    <button
                      type="button"
                      onClick={() => setShowDisputeModal(true)}
                      title={isEng ? 'File a dispute with the platform arbitrator' : 'Gửi khiếu nại tranh chấp với Trọng tài sàn'}
                      className="group relative flex size-10 shrink-0 items-center justify-center border border-[#8A6A1F]/40 bg-[#FFFCF6] hover:bg-[#E5D8C2] hover:border-[#8A6A1F]/30 text-[#8A6A1F] transition shadow-md [clip-path:polygon(10px_0,100%_0,100%_100%,0_100%,0_10px)]"
                    >
                      <Scale size={18} className="text-[#8A6A1F] group-hover:scale-110 transition-transform" />
                    </button>

                    <button
                      type="button"
                      disabled={uploading || isChatDisabled}
                      onClick={() => fileInputRef.current?.click()}
                      className="flex size-10 shrink-0 items-center justify-center border border-[#221E1A]/10 bg-[#FFFCF6] text-outline hover:text-brand-periwinkle hover:border-brand-periwinkle/40 transition disabled:opacity-50 [clip-path:polygon(6px_0,100%_0,100%_calc(100%-6px),calc(100%-6px)_100%,0_100%,0_6px)]"
                      title={isEng ? 'Attach a draft file' : 'Đính kèm tệp phác thảo'}
                    >
                      <Paperclip size={16} className={uploading ? 'animate-spin' : ''} />
                    </button>

                    {isCreator && <button type="button" disabled={sending || uploading || isChatDisabled} onClick={() => setShowAssetPicker(true)}
                      title={isEng ? 'Asset library' : 'Thư viện tài nguyên'} aria-label={isEng ? 'Asset library' : 'Thư viện tài nguyên'} className="flex size-10 shrink-0 items-center justify-center border border-[#221E1A]/10 bg-[#FFFCF6] text-[#B24A26] disabled:opacity-50"><FolderOpen size={16} /></button>}

                    <textarea
                      rows={2}
                      aria-label={isEng ? 'Message content' : 'Nội dung tin nhắn'}
                      maxLength={4000}
                      disabled={isChatDisabled}
                      value={inputBody}
                      onChange={(e) => {
                        setInputBody(e.target.value);
                        chat.notifyTyping();
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                          event.preventDefault();
                          event.currentTarget.form?.requestSubmit();
                        }
                      }}
                      placeholder={
                        isChatDisabled
                          ? isEng
                            ? 'This room is closed.'
                            : 'Phòng trao đổi đã đóng.'
                          : isEng
                            ? 'Type a message or discuss with your partner…'
                            : 'Nhập tin nhắn hoặc trao đổi với đối tác...'
                      }
                      className="min-w-0 max-h-40 flex-1 resize-y border border-[#221E1A]/10 bg-[#F0E7D8] px-3.5 py-2.5 text-xs text-on-surface placeholder:text-outline focus:border-brand-periwinkle focus:outline-none disabled:opacity-50 [clip-path:polygon(8px_0,100%_0,100%_calc(100%-8px),calc(100%-8px)_100%,0_100%,0_8px)]"
                    />

                    <button
                      type="submit"
                      disabled={(!inputBody.trim() && !selectedFile) || sending || uploading || isChatDisabled}
                      className="commission-primary flex size-10 shrink-0 items-center justify-center font-bold shadow-md transition disabled:opacity-50 [clip-path:polygon(0_0,calc(100%-6px)_0,100%_6px,100%_100%,6px_100%,0_calc(100%-6px))]"
                      title={isEng ? 'Send message' : 'Gửi tin nhắn'}
                    >
                      {sending || uploading ? <RefreshCw size={15} className="animate-spin" /> : <Send size={15} />}
                    </button>
                  </form>
                  <p className="mt-1 text-right text-[10px] text-outline">
                    {isEng ? 'Enter to send · Shift+Enter for a new line' : 'Enter để gửi · Shift+Enter để xuống dòng'}
                  </p>
                </div>
                  </div>
                )}
              </div>

              {/* ========================================================================= */}
              {/* TRANG PHẢI (RIGHT PAGE): DYNAMIC TABBED VIEW (CANVAS / BRIEF / MILESTONES) */}
              {/* ========================================================================= */}
              <div
                className={`transition-[width,flex] duration-300 ease-in-out relative flex flex-col overflow-hidden rounded-tr-3xl rounded-br-3xl ${
                  collapsedPanel === 'right'
                    ? 'w-full lg:w-14 shrink-0'
                    : collapsedPanel === 'left'
                      ? 'flex-1 w-full'
                      : 'flex-1 w-full lg:w-1/2'
                }`}
              >
                {collapsedPanel === 'right' ? (
                  <button
                    type="button"
                    onClick={() => setCollapsedPanel('none')}
                    title="Nhấn vào tờ ghim để khôi phục chia đôi hai trang (50/50)"
                    className="w-full h-full py-3 lg:py-6 px-3 lg:px-1 bg-[#FFFCF6] border-t lg:border-t-0 lg:border-l border-[#221E1A]/10 hover:border-[#221E1A]/20 transition-all duration-200 flex flex-row lg:flex-col items-center justify-between cursor-pointer group shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] select-none"
                  >
                    <div className="flex flex-row lg:flex-col items-center gap-1.5">
                      <div className="size-8 rounded-full bg-[#FFFCF6] border border-[#221E1A]/10 flex items-center justify-center shadow-md group-hover:scale-105 group-hover:bg-[#F0E7D8] group-hover:border-[#221E1A]/20 transition-all">
                        <Pin size={16} className="text-[#746A5F] group-hover:text-[#241F1A] transition-colors" />
                      </div>
                    </div>
                    <div className="my-auto flex items-center justify-center lg:[writing-mode:vertical-rl] lg:rotate-180">
                      <span className="text-xs font-bold tracking-widest text-[#746A5F] group-hover:text-[#241F1A] uppercase transition-colors whitespace-nowrap">
                        TRANH MINH HỌA &amp; MỐC
                      </span>
                    </div>
                    <div className="flex items-center gap-1 text-[11px] font-semibold text-[#746A5F] group-hover:text-[#6E6459]">
                      <Columns2 size={14} className="group-hover:scale-110 transition-transform" />
                      <span className="text-[10px] font-bold tracking-wider lg:hidden">MỞ LẠI (50/50)</span>
                      <span className="hidden lg:block text-[9px] font-mono [writing-mode:vertical-rl] lg:rotate-180">50/50</span>
                    </div>
                  </button>
                ) : (
                  <div className="w-full h-full bg-[#F7F2E9] p-4 lg:p-6 flex flex-col justify-between relative overflow-hidden">
                    <div className="absolute top-3.5 sm:top-4 lg:top-5 right-3.5 sm:right-[130px] z-40 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setCollapsedPanel((prev) => (prev === 'right' ? 'none' : 'right'))}
                        className="size-8 sm:size-9 rounded-lg bg-[#FFFCF6] hover:bg-[#F0E7D8] border border-[#221E1A]/10 text-[#746A5F] hover:text-[#241F1A] transition flex items-center justify-center shadow-md backdrop-blur-sm cursor-pointer"
                        title="Thu gọn khung tranh (Mở rộng trò chuyện)"
                      >
                        <PanelRightClose size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setCollapsedPanel((prev) => (prev === 'left' ? 'none' : 'left'))}
                        className={`size-8 sm:size-9 rounded-lg border transition flex items-center justify-center shadow-md backdrop-blur-sm cursor-pointer ${
                          collapsedPanel === 'left'
                            ? 'bg-[#F0E7D8] border-[#221E1A]/20 text-[#241F1A]'
                            : 'bg-[#FFFCF6] hover:bg-[#F0E7D8] border-[#221E1A]/10 text-[#746A5F] hover:text-[#241F1A]'
                        }`}
                        title={collapsedPanel === 'left' ? 'Thu nhỏ về chia đôi (50/50)' : 'Phóng to khung tranh (Ẩn trò chuyện)'}
                      >
                        {collapsedPanel === 'left' ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                      </button>
                    </div>

                {/* CỤM THẺ RUY-BĂNG THẢ RỦ TỪ TRÊN XUỐNG (BRIEF & TIẾN ĐỘ TABS) */}
                <div className="hidden sm:flex absolute top-0 right-6 sm:right-8 items-start gap-2.5 z-40">
                  {/* Tab 1: BRIEF */}
                  <button
                    type="button"
                    onClick={() => setRightPageView((prev) => (prev === 'brief' ? 'canvas' : 'brief'))}
                    title="Xem đề bài yêu cầu hợp đồng"
                    className={`group relative w-[40px] sm:w-[42px] h-[52px] hover:h-[115px] bg-[#FFFCF6] hover:bg-[#E5D8C2] border border-t-0 cursor-pointer overflow-hidden flex flex-col items-center justify-end pb-3 shadow-lg [clip-path:polygon(0_0,100%_0,100%_calc(100%-10px),50%_100%,0_calc(100%-10px))] [transition:height_0.32s_cubic-bezier(0.34,1.45,0.7,1),background-color_0.25s_ease,border-color_0.25s_ease] ${rightPageView === 'brief'
                        ? 'bg-[#E5D8C2] border-brand-periwinkle shadow-[0_0_12px_rgba(167,172,217,0.35)]'
                        : 'border-[#FFFCF6] hover:border-[#F0E7D8]'
                      }`}
                  >
                    <span className={`[writing-mode:vertical-rl] [text-orientation:mixed] rotate-180 text-[10px] font-extrabold tracking-wider transition-opacity duration-200 mb-2 pointer-events-none whitespace-nowrap select-none ${rightPageView === 'brief' ? 'opacity-0 group-hover:opacity-100 text-brand-periwinkle' : 'opacity-0 group-hover:opacity-100 text-[#746A5F]'
                      }`}>
                      BRIEF
                    </span>
                    <div className="flex items-center justify-center shrink-0">
                      <FileText size={18} className={rightPageView === 'brief' ? 'text-brand-periwinkle' : 'text-[#746A5F] group-hover:text-[#241F1A]'} />
                    </div>
                  </button>

                  {/* Tab 2: TIẾN ĐỘ */}
                  <button
                    type="button"
                    onClick={() => setRightPageView((prev) => (prev === 'milestones' ? 'canvas' : 'milestones'))}
                    title="Chi tiết tiến độ các mốc"
                    className={`group relative w-[40px] sm:w-[42px] h-[72px] hover:h-[135px] bg-[#FFFCF6] hover:bg-[#E5D8C2] border border-t-0 cursor-pointer overflow-hidden flex flex-col items-center justify-end pb-3 shadow-lg [clip-path:polygon(0_0,100%_0,100%_calc(100%-10px),50%_100%,0_calc(100%-10px))] [transition:height_0.32s_cubic-bezier(0.34,1.45,0.7,1),background-color_0.25s_ease,border-color_0.25s_ease] ${rightPageView === 'milestones'
                        ? 'bg-[#E5D8C2] border-[#5F3F86]/30 shadow-[0_0_12px_rgba(167,139,250,0.35)]'
                        : 'border-[#FFFCF6] hover:border-[#F0E7D8]'
                      }`}
                  >
                    <span className={`[writing-mode:vertical-rl] [text-orientation:mixed] rotate-180 text-[10px] font-extrabold tracking-wider transition-opacity duration-200 mb-2 pointer-events-none whitespace-nowrap select-none ${rightPageView === 'milestones' ? 'opacity-0 group-hover:opacity-100 text-[#5F3F86]' : 'opacity-0 group-hover:opacity-100 text-[#5F3F86]'
                      }`}> TIẾN ĐỘ </span>
                    <div className="flex items-center justify-center shrink-0">
                      <Clock size={18} className={rightPageView === 'milestones' ? 'text-[#5F3F86]' : 'text-[#5F3F86] group-hover:text-[#5F3F86]'} />
                    </div>
                  </button>

                </div>

                {/* VIEW 1: DEFAULT STUDIO CANVAS VIEW */}
                {rightPageView === 'canvas' && (
                  <>
                    <div className="shrink-0 pb-3 border-b border-[#221E1A]/10 flex flex-col space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 sm:pr-64">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="border border-brand-periwinkle/30 bg-brand-periwinkle/15 px-2.5 py-0.5 text-[10px] font-bold text-brand-periwinkle rounded-full">
                              {allMilestonesApproved ? '✓ Đã hoàn thành toàn bộ mốc!' : `Đang ở Mốc #${displayedMilestone?.sequence ?? commission?.currentStage ?? 1}`}
                            </span>
                            <h3 className="font-h1 font-bold text-sm text-on-surface line-clamp-1">{displayedMilestone?.title || 'Bản phác thảo mốc hiện tại'}</h3>
                          </div>
                          <p className="text-[11px] text-on-surface-variant mt-0.5">Khung xem bản phác thảo — Nhấn vào ảnh để xem kích thước lớn &amp; phản hồi mốc</p>
                        </div>

                        {isCreator && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={!displayedMilestone || commission?.escrowStatus === 'Pending'}
                              title={commission?.escrowStatus === 'Pending' ? 'Chờ khách hàng nạp ký quỹ cho mốc này' : undefined}
                              onClick={() => setShowSubmitModal(true)}
                              className="commission-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold shadow transition disabled:cursor-not-allowed disabled:opacity-40 [clip-path:polygon(0_0,calc(100%-6px)_0,100%_6px,100%_100%,6px_100%,0_calc(100%-6px))]"
                            >
                              <UploadCloud size={14} /> Nộp phác thảo </button>
                          </div>
                        )}
                      </div>

                      {sortedMilestones.length > 0 && (
                        <div className="flex items-center gap-2 overflow-x-auto pt-1 pb-0.5 scrollbar-none">
                          <span className="text-[11px] font-bold text-outline shrink-0 mr-1">Lộ trình mốc:</span>
                          {sortedMilestones.map((ms, idx) => {
                            const maxUnlockedSeq = allMilestonesApproved ? Infinity : (activeStageMilestone?.sequence ?? 1);
                            const isReached = ms.status === 'Approved' || ms.sequence <= maxUnlockedSeq;
                            const isLocked = !isReached;
                            const isSelected = displayedMilestone?.id === ms.id;
                            const isActiveStage = activeStageMilestone?.id === ms.id;
                            const isApproved = ms.status === 'Approved';
                            const isRevision = ms.status === 'RevisionRequested';
                            const prevApproved = idx > 0 && sortedMilestones[idx - 1].status === 'Approved';

                            return (
                              <Fragment key={ms.id}>
                                {idx > 0 && (
                                  <div
                                    className={`h-[2px] w-5 sm:w-8 shrink-0 transition-all duration-300 ${prevApproved
                                        ? 'bg-[#2F6B63]/10 shadow-[0_0_8px_rgba(52,211,153,0.6)]'
                                        : isReached
                                          ? 'bg-gradient-to-r from-[#2F6B63] to-white/20'
                                          : 'bg-[#F0E7D8]'
                                      }`}
                                  />
                                )}
                                <button
                                  type="button"
                                  disabled={isLocked}
                                  onClick={() => !isLocked && setSelectedMilestoneId(ms.id)}
                                  title={
                                    isLocked
                                      ? `Mốc #${ms.sequence}: ${ms.title} (Chưa mở khóa)`
                                      : `Xem phác thảo mốc #${ms.sequence}: ${ms.title}`
                                  }
                                  className={`group relative flex items-center gap-1.5 px-2.5 py-1 rounded-full transition-all shrink-0 border ${isLocked
                                      ? 'bg-[#FFFCF6] text-[#746A5F] border-[#221E1A]/10 opacity-40 cursor-not-allowed'
                                      : isSelected
                                        ? isApproved
                                          ? 'bg-[#2F6B63]/20 text-[#2F6B63] border-[#2F6B63]/30 shadow-[0_0_12px_rgba(52,211,153,0.3)]'
                                          : isRevision
                                            ? 'bg-[#8A6A1F]/20 text-[#8A6A1F] border-[#8A6A1F]/30 shadow-[0_0_12px_rgba(251,191,36,0.3)]'
                                            : 'bg-brand-periwinkle/20 text-brand-periwinkle border-brand-periwinkle shadow-[0_0_12px_rgba(167,172,217,0.35)]'
                                        : isApproved
                                          ? 'bg-[#2F6B63]/10 text-[#2F6B63] border-[#2F6B63]/40 hover:bg-[#2F6B63]/20'
                                          : isRevision
                                            ? 'bg-[#8A6A1F]/10 text-[#8A6A1F] border-[#8A6A1F]/40 hover:bg-[#8A6A1F]/20'
                                            : 'bg-[#FFFCF6] text-[#6E6459] border-[#221E1A]/10 hover:bg-[#F0E7D8]'
                                    }`}
                                >
                                  {/* Circle Node Icon/Badge */}
                                  <div
                                    className={`w-5 h-5 rounded-full flex items-center justify-center font-bold text-[11px] shrink-0 transition-transform group-hover:scale-105 ${isSelected
                                        ? isApproved
                                          ? 'bg-[#2F6B63]/10 text-[#241F1A] font-extrabold'
                                          : isRevision
                                            ? 'bg-[#8A6A1F]/10 text-[#241F1A] font-extrabold'
                                            : 'bg-brand-periwinkle text-[#241F1A] font-extrabold'
                                        : isApproved
                                          ? 'bg-[#2F6B63]/20 text-[#2F6B63] border border-[#2F6B63]/40'
                                          : isRevision
                                            ? 'bg-[#8A6A1F]/20 text-[#8A6A1F] border border-[#8A6A1F]/40'
                                            : isLocked
                                              ? 'bg-[#FFFCF6] text-[#746A5F] border border-[#221E1A]/10'
                                              : 'bg-[#F0E7D8] text-[#6E6459] border border-[#221E1A]/10'
                                      }`}
                                  >
                                    {isLocked ? <Lock size={10} /> : isApproved ? <CheckCircle2 size={11} /> : ms.sequence}
                                  </div>

                                  {/* Label gọn */}
                                  <span className="text-[11px] font-bold">
                                    Mốc #{ms.sequence}
                                  </span>

                                  {/* Pulsing indicator if active stage */}
                                  {isActiveStage && !isApproved && (
                                    <span className="size-1.5 rounded-full bg-[#2F6B63]/10 animate-pulse ml-0.5" title="Đang ở mốc này" />
                                  )}
                                </button>
                              </Fragment>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {isClient && commission?.escrowStatus === 'Pending' && (
                      <div className="my-3 flex flex-wrap items-center justify-between gap-3 border border-[#8A6A1F]/40 bg-[#8A6A1F]/10 p-3.5 text-xs text-[#8A6A1F] shadow-lg [clip-path:polygon(10px_0,calc(100%-10px)_0,100%_10px,100%_calc(100%-10px),calc(100%-10px)_100%,10px_100%,0_calc(100%-10px),0_10px)]">
                        <div className="flex items-center gap-3">
                          <div className="flex size-9 shrink-0 items-center justify-center bg-[#8A6A1F]/20 text-[#8A6A1F] border border-[#8A6A1F]/40 [clip-path:polygon(4px_0,100%_0,100%_calc(100%-4px),calc(100%-4px)_100%,0_100%,0_4px)]">
                            <ShieldCheck size={18} />
                          </div>
                          <div>
                            <p className="font-h1 font-bold text-[#8A6A1F] text-xs">
                              {commission.isStagedEscrow
                                ? `Nạp tiền Escrow Mốc #${commission.currentStage ?? 1} (${((commission.nextEscrowDepositAmount ?? 0) > 0 ? (commission.nextEscrowDepositAmount ?? 0) : (commission.finalPrice ?? 0)).toLocaleString('vi-VN')}đ)`
                                : `Nạp tiền Escrow bảo đảm đơn hàng (${(commission.finalPrice ?? 0).toLocaleString('vi-VN')}đ)`}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#8A6A1F]"> Khoản tiền sẽ được giữ an toàn bởi hệ thống và chỉ giải ngân cho họa sĩ sau khi bạn nghiệm thu từng mốc. </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={handleDepositEscrow}
                          disabled={depositingEscrow}
                          className="commission-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold shadow-md transition disabled:opacity-50 shrink-0 [clip-path:polygon(0_0,calc(100%-6px)_0,100%_6px,100%_100%,6px_100%,0_calc(100%-6px))]"
                        >
                          {depositingEscrow ? <RefreshCw size={13} className="animate-spin" /> : <ShieldCheck size={13} />}
                          Nạp ký quỹ ngay
                        </button>
                      </div>
                    )}

                    <div
                      ref={wipCanvasContainerRef}
                      className="flex-1 flex flex-col justify-center items-center my-3 relative overflow-hidden border border-[#221E1A]/10 bg-[#FFFCF6] p-4 min-h-[320px] [clip-path:polygon(14px_0,calc(100%-14px)_0,100%_14px,100%_calc(100%-14px),calc(100%-14px)_100%,14px_100%,0_calc(100%-14px),0_14px)]"
                    >
                      {/* Floating Cute Sticky Notes on Canvas WIP */}
                      {commission && (
                        <WorkroomStickyNotes
                          commissionId={commission.id}
                          displayedMilestone={displayedMilestone}
                          isCreator={isCreator}
                          containerRef={wipCanvasContainerRef}
                          onOpenApprovalModal={() => setShowApprovalModal(true)}
                        />
                      )}
                      {currentWipPreviewUrl ? (
                        <div className="w-full h-full flex flex-col items-center justify-center relative space-y-3">
                          <div className="relative flex items-center justify-center max-h-[380px] w-full overflow-auto rounded-xl border border-[#221E1A]/10 bg-[#FFFCF6] p-2">
                            <div
                              onClick={() => setShowApprovalModal(true)}
                              style={{ transform: `scale(${zoomScale})`, transformOrigin: 'center center' }}
                              className="group relative cursor-pointer flex items-center justify-center w-full transition-transform duration-150"
                            >
                            <ProtectedArtworkViewer
                              artworkId={displayedMilestone?.id || commission?.id || roomId}
                              fallbackImageUrl={currentWipPreviewUrl}
                              alt={displayedMilestone?.title || 'Bản vẽ phác thảo'}
                              fitMode="contain"
                              skipViewSession
                              showWatermarkBadge={false}
                              onOpenLightbox={() => setShowApprovalModal(true)}
                              className="h-[340px] w-full rounded-lg bg-[#FFFCF6]"
                            />

                            <div className="pointer-events-none absolute top-3 left-3 z-10 flex items-center gap-1.5 rounded-md border border-[#2F6B63]/40 bg-[#E5D8C2] px-2.5 py-1 text-[10px] font-bold text-[#2F6B63]">
                              <ShieldCheck size={12} className="text-[#2F6B63]" /> Bản phác thảo xem thử </div>

                            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#F0E7D8]/55 opacity-0 transition duration-200 group-hover:opacity-100">
                              <span className="commission-primary inline-flex items-center gap-2 px-4 py-2 text-xs font-bold shadow-lg [clip-path:polygon(0_0,calc(100%-8px)_0,100%_8px,100%_100%,8px_100%,0_calc(100%-8px))]">
                                <Maximize2 size={16} /> Xem chi tiết &amp; Phản hồi Mốc #{displayedMilestone?.sequence}
                              </span>
                            </div>
                          </div>

                            {/* Zoom controls */}
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="absolute bottom-3 left-3 z-30 flex items-center gap-1 rounded-lg border border-[#221E1A]/10 bg-[#E5D8C2] p-1 backdrop-blur-md shadow-lg"
                            >
                              <button
                                type="button"
                                onClick={() => setZoomScale((prev) => Math.max(1, Math.round((prev - 0.25) * 100) / 100))}
                                disabled={zoomScale <= 1}
                                className="p-1 rounded text-[#746A5F] hover:text-[#241F1A] hover:bg-[#F0E7D8] transition disabled:opacity-30"
                                title="Thu nhỏ"
                              >
                                <ZoomOut size={14} />
                              </button>
                              <span className="px-1.5 text-[10px] font-mono font-bold text-[#6E6459] min-w-[38px] text-center">
                                {Math.round(zoomScale * 100)}%
                              </span>
                              <button
                                type="button"
                                onClick={() => setZoomScale((prev) => Math.min(2.5, Math.round((prev + 0.25) * 100) / 100))}
                                disabled={zoomScale >= 2.5}
                                className="p-1 rounded text-[#746A5F] hover:text-[#241F1A] hover:bg-[#F0E7D8] transition disabled:opacity-30"
                                title="Phóng to tranh"
                              >
                                <ZoomIn size={14} />
                              </button>
                              {zoomScale > 1 && (
                                <button
                                  type="button"
                                  onClick={() => setZoomScale(1)}
                                  className="p-1 rounded text-[#746A5F] hover:text-[#241F1A] hover:bg-[#F0E7D8] transition"
                                  title="Đặt lại 100%"
                                >
                                  <RotateCcw size={14} />
                                </button>
                              )}
                            </div>
                          </div>

                          {displayedMilestone?.status === 'RevisionRequested' && (
                            <div className="w-full border border-[#8A6A1F]/40 bg-[#8A6A1F]/10 p-3 text-xs text-[#8A6A1F] space-y-1 [clip-path:polygon(6px_0,calc(100%-6px)_0,100%_6px,100%_calc(100%-6px),calc(100%-6px)_100%,6px_100%,0_calc(100%-6px),0_6px)]">
                              <div className="flex items-center justify-between font-bold text-[#8A6A1F]">
                                <span className="flex items-center gap-1.5 uppercase text-[10px] tracking-wider">
                                  <CircleAlert size={14} className="text-[#8A6A1F]" /> Yêu cầu điều chỉnh từ khách hàng: </span>
                                <span className="text-[10px] bg-[#8A6A1F]/20 px-2 py-0.5 border border-[#8A6A1F]/40">
                                  {displayedMilestone.revisionCount}/{displayedMilestone.maxRevisions}
                                </span>
                              </div>
                              {displayedMilestone.revisionFeedback && (
                                <p className="italic bg-[#F0E7D8] p-2.5 border border-[#8A6A1F]/30 text-[#8A6A1F] text-[11px]">
                                  &ldquo;{displayedMilestone.revisionFeedback}&rdquo;
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="flex flex-col items-center justify-center text-center space-y-3 p-6">
                          <div className="bg-brand-periwinkle/10 p-4 text-brand-periwinkle border border-brand-periwinkle/20 [clip-path:polygon(8px_0,100%_0,100%_calc(100%-8px),calc(100%-8px)_100%,0_100%,0_8px)]">
                            <UploadCloud size={32} className="animate-pulse" />
                          </div>
                          <div>
                            <p className="text-xs font-bold text-on-surface">Đang chờ bản phác thảo Mốc #{displayedMilestone?.sequence ?? 1}</p>
                            <p className="mt-1 max-w-sm text-[11px] text-on-surface-variant leading-relaxed"> Họa sĩ đang thực hiện công đoạn vẽ cho mốc này. Hình ảnh sẽ tự động hiển thị ngay khi họa sĩ tải lên! </p>
                          </div>
                          {isCreator && (
                            <button
                              type="button"
                            disabled={!displayedMilestone || commission?.escrowStatus === 'Pending'}
                              title={commission?.escrowStatus === 'Pending' ? 'Chờ khách hàng nạp ký quỹ cho mốc này' : undefined}
                              onClick={() => setShowSubmitModal(true)}
                            className="commission-primary inline-flex items-center gap-2 px-4 py-2 text-xs font-bold shadow-md transition disabled:cursor-not-allowed disabled:opacity-40 [clip-path:polygon(0_0,calc(100%-6px)_0,100%_6px,100%_100%,6px_100%,0_calc(100%-6px))]"
                            >
                              <UploadCloud size={15} /> {commission?.escrowStatus === 'Pending' ? `Chờ ký quỹ Mốc #${displayedMilestone?.sequence ?? 1}` : `Tải phác thảo Mốc #${displayedMilestone?.sequence ?? 1}`}
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="shrink-0 pt-3 border-t border-[#221E1A]/10">
                      <div className="glass-container p-3.5 space-y-2.5 [clip-path:polygon(10px_0,calc(100%-10px)_0,100%_10px,100%_calc(100%-10px),calc(100%-10px)_100%,10px_100%,0_calc(100%-10px),0_10px)]">
                        <div className="flex items-center justify-between">
                          <div>
                            <h4 className="font-h1 font-bold text-xs text-on-surface">Bàn giao Sản Phẩm Hoàn Chỉnh</h4>
                            <p className="text-[10px] text-outline">Tải trọn bộ tệp vẽ gốc HD sắc nét (.PSD,.PNG,.ZIP)</p>
                          </div>
                          <span className={`px-2.5 py-0.5 text-[10px] font-bold border [clip-path:polygon(4px_0,100%_0,100%_calc(100%-4px),calc(100%-4px)_100%,0_100%,0_4px)] ${allMilestonesApproved
                            ? 'border-[#2F6B63]/40 bg-[#2F6B63]/10 text-[#2F6B63]'
                            : 'border-[#221E1A]/10 bg-[#FFFCF6] text-outline'
                            }`}>
                            {allMilestonesApproved ? 'Sẵn sàng nhận tệp' : 'Chưa mở khóa'}
                          </span>
                        </div>

                        {commissionStatus === 'SubmittedFinal' || commissionStatus === 'Delivered' || commissionStatus === 'Completed' ? (
                          <div
                            onClick={() => setShowDeliveryModal(true)}
                            className="flex items-center justify-between border border-[#2F6B63]/40 bg-[#2F6B63]/10 p-3 cursor-pointer transition hover:bg-[#2F6B63]/20 [clip-path:polygon(8px_0,calc(100%-8px)_0,100%_8px,100%_calc(100%-8px),calc(100%-8px)_100%,8px_100%,0_calc(100%-8px),0_8px)]"
                          >
                            <div className="flex items-center gap-3">
                              <FileArchive size={24} className="text-[#2F6B63]" />
                              <div>
                                <p className="text-xs font-bold text-[#2F6B63]">
                                  {commissionStatus === 'Completed'
                                    ? 'Sản phẩm gốc HD đã nghiệm thu!'
                                    : isCreator
                                      ? 'Đã tải tệp lên Kho Bàn giao (chờ khách nghiệm thu)'
                                      : 'Tệp gốc HD đã được bàn giao!'}
                                </p>
                                <p className="text-[10px] text-[#2F6B63]">
                                  {commissionStatus === 'Completed'
                                    ? 'Bấm để mở lại Kho Tệp Gốc & Chứng thư.'
                                    : isCreator
                                      ? 'Bấm để xem, thêm hoặc gỡ tệp trước khi khách hàng xác nhận hoàn tất.'
                                      : 'Bấm để tải kiểm tra kỹ từng tệp & xác nhận hoàn tất đơn hàng.'}
                                </p>
                              </div>
                            </div>
                            <Download size={16} className="text-[#2F6B63]" />
                          </div>
                        ) : isCreator && allMilestonesApproved ? (
                          <button
                            type="button"
                            onClick={() => setShowDeliveryModal(true)}
                            className="w-full flex items-center justify-center gap-2 bg-[#2F6B63]/12 px-4 py-2.5 text-xs font-bold text-[#241F1A] shadow-md transition hover:bg-[#2F6B63]/10 [clip-path:polygon(0_0,calc(100%-8px)_0,100%_8px,100%_100%,8px_100%,0_calc(100%-8px))]"
                          >
                            <UploadCloud size={16} /> Bàn giao tệp gốc HD (.PSD,.ZIP) </button>
                        ) : (
                          <div className="flex items-center gap-2.5 border border-[#221E1A]/10 bg-[#FFFCF6] p-2.5 text-xs text-outline [clip-path:polygon(6px_0,calc(100%-6px)_0,100%_6px,100%_calc(100%-6px),calc(100%-6px)_100%,6px_100%,0_calc(100%-6px),0_6px)]">
                            <Lock size={16} className="shrink-0 text-outline" />
                            <span className="text-[11px]">Tệp vẽ gốc HD sẽ tự động mở khóa sau khi tất cả các mốc phác thảo được duyệt.</span>
                          </div>
                        )}

                        {commissionStatus === 'Completed' && (
                          <p className="text-[11px] text-[#2F6B63]"> Chứng thư Bản quyền Số đã được gửi qua Gmail và đính kèm ngay trong Kho Tệp Bàn giao ở trên. </p>
                        )}
                        
                        {commission?.review && (() => {
                          const { userComment, tags } = parseReviewComment(commission.review.comment);
                          return (
                            <div className="mt-3 border border-[#221E1A]/10 bg-[#FFFCF6]/80 p-4 rounded-2xl space-y-3 text-xs text-[#746A5F] shadow-lg">
                              <div className="flex items-center justify-between pb-2.5 border-b border-[#221E1A]/10">
                                <div className="flex items-center gap-2">
                                  <span className="text-[#8A6A1F] font-bold text-sm">★ {commission.review.rating}/5</span>
                                  <span className="font-semibold text-[#241F1A]">Đánh giá từ khách hàng</span>
                                </div>
                                {commission.review.createdAt && (
                                  <span className="text-[11px] text-[#746A5F] font-medium">
                                    {new Date(commission.review.createdAt).toLocaleDateString('vi-VN')}
                                  </span>
                                )}
                              </div>

                              {/* Highlight Tags Badges */}
                              {tags.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                  {tags.map((tag, idx) => (
                                    <span
                                      key={idx}
                                      className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#B24A26]/15 border border-[#B24A26]/30 text-[11px] font-medium text-[#8C3718]"
                                    >
                                      {tag}
                                    </span>
                                  ))}
                                </div>
                              )}

                              {/* Clean User Comment */}
                              {userComment && (
                                <p className="text-[#241F1A]/95 text-xs leading-relaxed bg-[#F0E7D8] p-3 rounded-xl border border-[#221E1A]/10">
                                  &ldquo;{userComment}&rdquo;
                                </p>
                              )}

                              {/* Creator Response */}
                              {commission.review.reviewerReply ? (
                                <div className="border-l-2 border-[#B24A26] pl-3 py-1 space-y-1 bg-[#FFFCF6] rounded-r-xl">
                                  <p className="text-[11px] font-semibold text-[#B24A26]">Phản hồi từ họa sĩ:</p>
                                  <p className="text-[#241F1A]/90 text-xs leading-relaxed">{commission.review.reviewerReply}</p>
                                </div>
                              ) : isCreator ? (
                                <button
                                  type="button"
                                  onClick={() => setShowReplyModal(true)}
                                  className="w-full py-2 px-3 rounded-xl bg-[#B24A26]/20 hover:bg-[#B24A26]/30 border border-[#B24A26]/40 text-[#8C3718] font-semibold text-xs transition active:scale-98"
                                >
                                  💬 Trả lời đánh giá này
                                </button>
                              ) : null}
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  </>
                )}

                {/* VIEW 2: BRIEF PAGE */}
                {rightPageView === 'brief' && (
                  <div className="flex-1 flex flex-col justify-between overflow-y-auto space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#221E1A]/10 pb-3 sm:pr-64">
                      <div className="flex items-center gap-2">
                        <FileText size={18} className="text-brand-periwinkle" />
                        <h3 className="font-h1 text-sm font-bold text-on-surface">Đề bài yêu cầu dự án đặt vẽ</h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setRightPageView('canvas')}
                        className="rounded-lg bg-[#FFFCF6] border border-[#221E1A]/10 px-3 py-1.5 text-xs font-semibold text-outline hover:text-[#241F1A] transition"
                      >
                        ← Quay lại Canvas
                      </button>
                    </div>

                    <div className="space-y-3 overflow-y-auto pr-1 flex-1">
                      <div className="glass-container p-4 space-y-2 [clip-path:polygon(10px_0,calc(100%-10px)_0,100%_10px,100%_calc(100%-10px),calc(100%-10px)_100%,10px_100%,0_calc(100%-10px),0_10px)]">
                        <span className="text-[10px] font-mono font-bold text-brand-periwinkle">MÃ ĐƠN HÀNG: #CMD-{roomId.slice(0, 8).toUpperCase()}</span>
                        <h2 className="font-h1 text-base font-bold text-on-surface">{room.chatRoomTitle || 'Thiết kế tranh Minh hoạ đặt vẽ'}</h2>
                        <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-[#221E1A]/10">
                          <div>
                            <span className="text-outline text-[11px]">Giá hợp đồng:</span>
                            <p className="font-bold text-on-surface text-sm">{(commission?.finalPrice ?? commission?.totalPrice ?? 0).toLocaleString('vi-VN')}đ</p>
                          </div>
                          <div>
                            <span className="text-outline text-[11px]">Trạng thái ký quỹ:</span>
                            <p className="font-bold text-brand-periwinkle text-sm">
                              {commission?.escrowStatus === 'Released'
                                ? 'Đã giải ngân (Hoàn tất)'
                                : commission?.escrowStatus === 'PartialReleased'

                                    ? (commission.isStagedEscrow ? `Đang giữ ${(commission.escrowHeldAmount ?? 0).toLocaleString('vi-VN')}đ (Đã trả ${(commission.disbursedAmount ?? 0).toLocaleString('vi-VN')}đ)` : 'Đã nạp (Đang giải ngân)')
                                  : commission?.escrowStatus === 'Deposited'
                                    ? (commission.isStagedEscrow ? `Đã nạp Mốc #${commission.currentStage ?? 1} (${(commission.escrowHeldAmount ?? 0).toLocaleString('vi-VN')}đ)` : 'Đã nạp ký quỹ')
                                    : commission?.escrowStatus === 'Refunded'
                                      ? 'Đã hoàn tiền'
                                      : 'Chờ nạp ký quỹ'}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="glass-container p-4 space-y-2 [clip-path:polygon(10px_0,calc(100%-10px)_0,100%_10px,100%_calc(100%-10px),calc(100%-10px)_100%,10px_100%,0_calc(100%-10px),0_10px)]">
                        <h4 className="font-h1 text-xs font-bold text-brand-periwinkle">Mô tả &amp; Yêu cầu phong cách nghệ thuật</h4>
                        <p className="text-xs text-on-surface-variant leading-relaxed whitespace-pre-wrap">
                          {commission?.description || 'Chi tiết thỏa thuận mô tả nhân vật, bối cảnh, màu sắc và phong cách nghệ thuật theo hợp đồng đặt vẽ.'}
                        </p>
                      </div>

                      {/* ========================================================================= */}
                      {/* MỤC THAM CHIẾU & TÀI LIỆU REF (REFERENCE BOARD) */}
                      {/* ========================================================================= */}
                      <div className="glass-container p-4 space-y-3 [clip-path:polygon(10px_0,calc(100%-10px)_0,100%_10px,100%_calc(100%-10px),calc(100%-10px)_100%,10px_100%,0_calc(100%-10px),0_10px)]">
                        <div className="flex items-center justify-between border-b border-[#221E1A]/10 pb-2">
                          <div className="flex items-center gap-2">
                            <ImageIcon size={16} className="text-brand-periwinkle" />
                            <h4 className="font-h1 text-xs font-bold text-brand-periwinkle">
                              Tài Liệu &amp; Hình Ảnh Tham Khảo
                            </h4>
                          </div>
                          <span className="text-[10px] font-mono text-outline">
                            {referenceItems.length} tài liệu
                          </span>
                        </div>

                        {referenceItems.length > 0 ? (
                          <div className="space-y-3">
                            <p className="text-[11px] text-on-surface-variant">
                              Ảnh mẫu &amp; tài liệu tham khảo đính kèm cho dự án.
                            </p>

                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                              {referenceItems.map((item, idx) => {
                                const { url, label, isAi } = item;
                                const isImg = isPortfolioImageUrl(url) || /\.(png|jpe?g|webp|gif|avif)(\?|$)/i.test(url);
                                const isPdf = /\.pdf(\?|$)/i.test(url);
                                const isDrive = url.includes('drive.google.com') || url.includes('docs.google.com');
                                const isPinterest = url.includes('pinterest.com') || url.includes('pin.it');

                                if (isAi) {
                                  return (
                                    <div
                                      key={idx}
                                      onClick={() => setActiveLightboxUrl(resolveAttachmentUrl(url))}
                                      className="group relative h-28 w-full overflow-hidden rounded-md bg-[#F0E7D8] cursor-pointer"
                                    >
                                      <span className="absolute left-1.5 top-1.5 z-10 rounded-full bg-brand-periwinkle px-1.5 py-0.5 text-[9px] font-bold text-[#FFFCF6] shadow">
                                        AI
                                      </span>
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img
                                        src={resolveAttachmentUrl(url)}
                                        alt={label || `AI Ref #${idx + 1}`}
                                        className="h-full w-full object-cover group-hover:scale-[1.02] transition-transform"
                                      />
                                    </div>
                                  );
                                }

                                return (
                                  <div
                                    key={idx}
                                    className="group relative rounded-xl border border-[#221E1A]/10 bg-[#FFFCF6] p-2 flex flex-col justify-between hover:border-brand-periwinkle/40 transition-all shadow-md"
                                  >
                                    {isImg ? (
                                      <div
                                        onClick={() => setActiveLightboxUrl(resolveAttachmentUrl(url))}
                                        className="relative h-28 w-full rounded-lg bg-[#F0E7D8] overflow-hidden cursor-pointer group-hover:scale-[1.02] transition-transform"
                                      >
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img
                                          src={resolveAttachmentUrl(url)}
                                          alt={`Ref #${idx + 1}`}
                                          className="w-full h-full object-cover"
                                        />
                                        <div className="absolute inset-0 bg-[#F0E7D8] opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-[#241F1A] text-xs font-bold gap-1">
                                          <Maximize2 size={14} /> Phóng to </div>
                                      </div>
                                    ) : (
                                      <a
                                        href={isPdf ? resolveAttachmentUrl(url) : url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="h-28 w-full overflow-hidden rounded-lg bg-[#FFFCF6] border border-[#221E1A]/10 flex flex-col items-center justify-center p-3 text-center hover:bg-[#F0E7D8] transition text-[#746A5F] hover:text-[#241F1A]"
                                      >
                                        {isPdf ? (
                                          <FileText size={28} className="text-[#A8321C] mb-1" />
                                        ) : isDrive ? (
                                          <FolderOpen size={28} className="text-[#8A6A1F] mb-1" />
                                        ) : isPinterest ? (
                                          <Pin size={28} className="text-[#A8321C] mb-1" />
                                        ) : (
                                          <ExternalLink size={28} className="text-brand-periwinkle mb-1" />
                                        )}
                                        <span className="text-[11px] font-bold truncate w-full">
                                          {isPdf ? 'Tài liệu PDF' : isDrive ? 'Google Drive' : isPinterest ? 'Pinterest' : 'Tài liệu ngoài'}
                                        </span>
                                        <span className="text-[10px] text-outline mt-0.5 truncate w-full">
                                          {url.replace(/^https?:\/\/(www\.)?/, '')}
                                        </span>
                                      </a>
                                    )}

                                    <div className="flex items-center justify-between mt-2 pt-1 border-t border-[#221E1A]/10 text-[10px]">
                                      <span className="font-mono text-outline font-bold">#{idx + 1}</span>
                                      <div className="flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            void navigator.clipboard.writeText(url);
                                            toast.success('Đã sao chép liên kết.');
                                          }}
                                          title="Sao chép liên kết"
                                          className="p-1 rounded text-[#746A5F] hover:text-[#241F1A] hover:bg-[#F0E7D8] transition"
                                        >
                                          <Copy size={12} />
                                        </button>

                                        {(isImg || isPdf) && (
                                          <a
                                            href={resolveAttachmentUrl(url)}
                                            download
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            title="Mở tệp gốc / Tải về"
                                            className="p-1 rounded text-[#746A5F] hover:text-[#241F1A] hover:bg-[#F0E7D8] transition"
                                          >
                                            <Download size={12} />
                                          </a>
                                        )}

                                        {isCreator && isImg && (
                                          <button
                                            type="button"
                                            onClick={async () => {
                                              try {
                                                await creatorProfileService.saveAsset({
                                                  assetType: 'Ref',
                                                  name: `Ref đơn ${commission?.title || ''} (#${idx + 1})`,
                                                  assetUrl: url,
                                                  metadataJson: JSON.stringify({ notes: `Lưu từ đơn đặt vẽ #${roomId}`, commissionId: room?.commissionId }),
                                                });
                                                toast.success('Đã lưu ảnh vào Thư viện tài nguyên của bạn!');
                                              } catch (e: unknown) {
                                                toast.error(extractErrorMessage(e, 'Không thể lưu vào thư viện.'));
                                              }
                                            }}
                                            title="Lưu vào Thư viện tài nguyên"
                                            className="p-1 rounded text-brand-periwinkle hover:bg-brand-periwinkle/20 transition"
                                          >
                                            <BookmarkPlus size={12} />
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ) : (
                          <div className="p-3 text-center rounded-xl bg-[#FFFCF6] border border-[#221E1A]/10">
                            <p className="text-xs text-outline"> Khách hàng không đính kèm tệp tham khảo khi tạo yêu cầu. </p>
                          </div>
                        )}
                      </div>

                      <div className="glass-container p-4 space-y-2 [clip-path:polygon(10px_0,calc(100%-10px)_0,100%_10px,100%_calc(100%-10px),calc(100%-10px)_100%,10px_100%,0_calc(100%-10px),0_10px)]">
                        <h4 className="font-h1 text-xs font-bold text-brand-periwinkle">Tóm tắt các mốc thanh toán ký quỹ</h4>
                        <div className="space-y-1.5 pt-1">
                          {sortedMilestones.map((ms) => (
                            <div key={ms.id} className="flex items-center justify-between text-xs p-2 rounded bg-[#FFFCF6] border border-[#221E1A]/10">
                              <span className="font-medium text-on-surface">Mốc #{ms.sequence}: {ms.title}</span>
                              <span className="font-bold text-brand-periwinkle">{ms.price.toLocaleString('vi-VN')}đ</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* VIEW 3: MILESTONES PAGE */}
                {rightPageView === 'milestones' && (
                  <div className="flex-1 flex flex-col justify-between overflow-y-auto space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#221E1A]/10 pb-3 sm:pr-64">
                      <div className="flex items-center gap-2">
                        <Clock size={18} className="text-brand-periwinkle" />
                        <h3 className="font-h1 text-sm font-bold text-on-surface">Chi Tiết Danh Sách Mốc Tiến Độ</h3>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setRightPageView('canvas')}
                          className="rounded-lg bg-[#FFFCF6] border border-[#221E1A]/10 px-3 py-1.5 text-xs font-semibold text-outline hover:text-[#241F1A] transition"
                        >
                          ← Quay lại Canvas
                        </button>
                      </div>
                    </div>

                    {commission && (
                      <WorkroomProgressPanel
                        commissionId={commission.id}
                        allApproved={allMilestonesApproved}
                        isCancelled={commissionStatus === 'Cancelled'}
                        totalMilestones={sortedMilestones.length}
                        onCancelClick={!isCommissionEnded ? () => setShowCancelModal(true) : undefined}
                      />
                    )}

                    <div className="space-y-3 overflow-y-auto pr-1 flex-1">
                      {sortedMilestones.map((ms) => {
                        const isCurrent = ms.id === activeStageMilestone?.id;
                        const isApproved = ms.status === 'Approved';
                        const isRevision = ms.status === 'RevisionRequested';

                        return (
                          <div
                            key={ms.id}
                            className={`glass-container p-4 space-y-2 border transition [clip-path:polygon(10px_0,calc(100%-10px)_0,100%_10px,100%_calc(100%-10px),calc(100%-10px)_100%,10px_100%,0_calc(100%-10px),0_10px)] ${isCurrent ? 'border-brand-periwinkle bg-brand-periwinkle/10' : 'border-[#221E1A]/10'
                              }`}
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span className="font-h1 font-bold text-xs text-brand-periwinkle">Mốc #{ms.sequence}</span>
                                <h4 className="font-bold text-xs text-on-surface">{ms.title}</h4>
                              </div>
                              <span className={`px-2 py-0.5 text-[10px] font-bold border [clip-path:polygon(4px_0,100%_0,100%_calc(100%-4px),calc(100%-4px)_100%,0_100%,0_4px)] ${isApproved ? 'border-[#2F6B63]/40 bg-[#2F6B63]/10 text-[#2F6B63]' : isRevision ? 'border-[#8A6A1F]/40 bg-[#8A6A1F]/10 text-[#8A6A1F]' : 'border-[#221E1A]/10 bg-[#FFFCF6] text-outline'
                                }`}>
                                {isApproved ? 'Đã duyệt' : isRevision ? 'Yêu cầu sửa' : isCurrent ? 'Đang thực hiện' : 'Chờ xử lý'}
                              </span>
                            </div>

                            <div className="flex items-center justify-between text-xs text-outline pt-1 border-t border-[#221E1A]/10">
                              <span>Giá mốc: <strong className="text-on-surface">{ms.price.toLocaleString('vi-VN')}đ</strong></span>
                              <span>Số lần sửa: <strong className="text-[#8A6A1F]">{ms.revisionCount ?? 0}/{ms.maxRevisions ?? 3}</strong></span>
                            </div>

                            {ms.revisionFeedback && (
                              <p className="text-[11px] italic bg-[#F0E7D8] p-2 rounded border border-[#8A6A1F]/30 text-[#8A6A1F]">
                                &ldquo;{ms.revisionFeedback}&rdquo;
                              </p>
                            )}

                            <div className="flex justify-end pt-1 gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedMilestoneId(ms.id);
                                  setRightPageView('canvas');
                                }}
                                className="px-3 py-1 rounded text-[11px] font-semibold bg-[#FFFCF6] border border-[#221E1A]/10 text-on-surface hover:bg-[#F0E7D8]"
                              >
                                <Eye size={12} className="inline mr-1" /> Xem phác thảo mốc </button>

                              {isCreator && isCurrent && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedMilestoneId(ms.id);
                                    setShowSubmitModal(true);
                                  }}
                                  className="commission-primary px-3 py-1 rounded text-[11px] font-bold shadow"
                                >
                                  <UploadCloud size={12} className="inline mr-1" /> Nộp phác thảo </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                  </div>
                )}
              </div>
            </div>
          </div>
      {/* MODALS NGHIỆP VỤ HỢP ĐỒNG (CÁC MODAL HIỆN CÓ KHÔNG SỬA ĐỔI PROTOCOL) */}
      {room.commissionId && (
        <>
          {displayedMilestone && <SubmitMilestoneModal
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
              const msg = action === 'resubmitted'
                ? `🎨 Creator đã gửi lại bản phác thảo chỉnh sửa cho Mốc #${seq} (${title}). Khách hàng vui lòng kiểm tra & phản hồi (tự động duyệt sau 72h nếu chưa có phản hồi).`
                : `🎨 Creator đã nộp bản phác thảo Mốc #${seq} (${title}). Khách hàng vui lòng kiểm tra & phản hồi (tự động duyệt sau 72h nếu chưa có phản hồi).`;
              void chat.sendMessage(msg, 'SystemEvent').catch(() => null);
            }}
          />}

          <ApprovalRevisionModal
            isOpen={showApprovalModal}
            onClose={() => setShowApprovalModal(false)}
            commissionId={room.commissionId}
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
                const preview = cleanNote ? (cleanNote.length > 160 ? `${cleanNote.slice(0, 157)}...` : cleanNote) : '';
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

          <FinalDeliveryModal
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
              const msg = action === 'completed'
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

          <ReviewRatingModal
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
                cancelled_immediately: '🚫 Đơn hàng đã được hủy theo chính sách và hoàn trả phần ký quỹ còn lại.',
                cancel_requested: '⏳ Đã gửi yêu cầu hủy đơn. Đối tác có 48 giờ để đồng ý hoặc từ chối.',
                cancel_approved: '✅ Yêu cầu hủy đơn đã được chấp thuận — đơn hàng đã hủy và hoàn trả phần ký quỹ còn lại.',
                cancel_rejected: '↩️ Yêu cầu hủy đơn đã bị từ chối — đơn hàng tiếp tục được thực hiện.',
              } as const;
              if (action === 'cancelled_immediately' || action === 'cancel_approved') {
                cancelToastShownRef.current = true;
                toast('Đơn hàng đã được hủy và hoàn phần ký quỹ còn lại. Phòng làm việc sẽ khóa lưu trữ.', {
                  icon: '🚫',
                  duration: 6000,
                });
              } else if (action === 'cancel_requested') {
                toast('Đã gửi yêu cầu hủy đơn. Đối tác có 48 giờ để phản hồi.', { icon: '⏳', duration: 5000 });
              } else if (action === 'cancel_rejected') {
                toast('Yêu cầu hủy đơn đã bị từ chối — đơn hàng tiếp tục được thực hiện.', { icon: '↩️', duration: 5000 });
              }
              void chat.sendMessage(msgMap[action], 'SystemEvent').catch(() => null);
            }}
          />

          <RaiseDisputeModal
            isOpen={showDisputeModal}
            onClose={() => setShowDisputeModal(false)}
            commissionId={room.commissionId}
            onSuccess={() => {
              setShowDisputeModal(false);
              refresh();
              void chat.sendMessage('⚖️ Đã gửi yêu cầu khiếu nại tranh chấp tới Trọng tài sàn.', 'SystemEvent').catch(() => null);
            }}
          />

          {commission && (currentMemberRole === 'client' || currentMemberRole === 'creator') && (
            (commission.dispute || commission.status === 'Cancelled' || commission.status === 'Disputed') ? (
              <section className="mt-4 space-y-3 rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-4">
                <button type="button" onClick={() => setShowDisputeDetailsModal(true)} className="rounded-xl border border-[#B24A26]/40 px-4 py-2 text-sm text-[#8C3718] hover:bg-[#F0E7D8] transition">
                  Xem hồ sơ &amp; kết quả tranh chấp
                </button>
              </section>
            ) : null
          )}
          {showDisputeDetailsModal && <DisputeDetailsModal key={room.commissionId} isOpen commissionId={room.commissionId} initialDispute={commission?.dispute} commission={commission} onClose={() => setShowDisputeDetailsModal(false)} />}
          {showReplyModal && <CreatorReplyModal isOpen commissionId={room.commissionId} reviewComment={commission?.review?.comment} reviewRating={commission?.review?.rating} onClose={() => setShowReplyModal(false)} onSuccess={() => { setShowReplyModal(false); refresh(); }} />}
          {commission && (currentMemberRole === 'client' || currentMemberRole === 'creator') && (
            <WorkroomTermsModal
              isOpen={showTermsModal}
              role={currentMemberRole}
              commission={commission}
              isSubmitting={acceptingTerms}
              error={termsError}
              onConfirm={handleAcceptWorkroomTerms}
            />
          )}

          {/* QUICK REF DRAWER / MODAL */}
          {showQuickRefDrawer && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-[#E5D8C2] p-3 sm:p-4 backdrop-blur-sm"
              onClick={() => setShowQuickRefDrawer(false)}
            >
              <div
                className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-5 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between border-b border-[#221E1A]/10 pb-3">
                  <div className="flex items-center gap-2">
                    <ImageIcon className="h-5 w-5 text-brand-periwinkle" />
                    <h3 className="font-h1 text-sm font-bold text-[#241F1A]"> Tài Liệu Tham Khảo Của Khách Hàng </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowQuickRefDrawer(false)}
                    className="rounded-full p-1 text-[#746A5F] hover:bg-[#F0E7D8] hover:text-[#241F1A]"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="mt-4 flex-1 overflow-y-auto pr-1">
                  {referenceItems.length === 0 ? (
                    <div className="flex flex-col items-center justify-center rounded-xl border border-[#221E1A]/10 bg-[#FFFCF6] p-8 text-center">
                      <ImageIcon className="mb-2 h-8 w-8 text-[#746A5F]" />
                      <p className="text-xs font-semibold text-[#746A5F]"> Đơn hàng này chưa có ảnh hoặc tài liệu tham khảo. </p>
                    </div>
                  ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {referenceItems.map((item, idx) => {
                      const { url, label, isAi } = item;
                      const isPdf = /\.pdf(\?|$)/i.test(url);
                      const isImg = !isPdf && (isPortfolioImageUrl(url) || /\.(png|jpe?g|webp|gif|avif)(\?|$)/i.test(url));

                      if (isAi) {
                        return (
                          <div
                            key={idx}
                            onClick={() => {
                              setShowQuickRefDrawer(false);
                              setActiveLightboxUrl(resolveAttachmentUrl(url));
                            }}
                            className="group relative h-32 w-full overflow-hidden rounded-md bg-[#F0E7D8] cursor-pointer"
                          >
                            <span className="absolute left-1.5 top-1.5 z-10 rounded-full bg-brand-periwinkle px-1.5 py-0.5 text-[9px] font-bold text-[#FFFCF6] shadow">
                              AI
                            </span>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={resolveAttachmentUrl(url)}
                              alt={label || `AI Ref #${idx + 1}`}
                              className="h-full w-full object-cover transition-transform group-hover:scale-105"
                            />
                          </div>
                        );
                      }

                      return (
                        <div
                          key={idx}
                          className="group relative flex flex-col justify-between overflow-hidden rounded-xl border border-[#221E1A]/10 bg-[#F0E7D8] p-2"
                        >
                          {isImg ? (
                            <div
                              onClick={() => {
                                setShowQuickRefDrawer(false);
                                setActiveLightboxUrl(resolveAttachmentUrl(url));
                              }}
                              className="relative h-32 w-full cursor-pointer overflow-hidden rounded-lg"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={resolveAttachmentUrl(url)}
                                alt={`Ref #${idx + 1}`}
                                className="h-full w-full object-cover transition-transform group-hover:scale-105"
                              />
                              <div className="absolute inset-0 flex items-center justify-center bg-[#F0E7D8] opacity-0 transition-opacity group-hover:opacity-100">
                                <Maximize2 className="h-4 w-4 text-[#241F1A]" />
                              </div>
                            </div>
                          ) : (
                            <a
                              href={isPdf ? resolveAttachmentUrl(url) : url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex h-32 w-full flex-col items-center justify-center overflow-hidden rounded-lg bg-[#FFFCF6] p-3 text-center text-xs text-[#746A5F] hover:text-[#241F1A]"
                            >
                              {isPdf ? (
                                <FileText className="mb-1.5 h-6 w-6 shrink-0 text-[#A8321C]" />
                              ) : (
                                <ExternalLink className="mb-1.5 h-6 w-6 shrink-0 text-brand-periwinkle" />
                              )}
                              <span className="w-full line-clamp-2 break-all text-[11px] font-bold">
                                {isPdf ? 'Tài liệu PDF' : url.replace(/^https?:\/\/(www\.)?/, '')}
                              </span>
                            </a>
                          )}
                          <div className="mt-2 flex items-center justify-between text-[10px]">
                            <span className="font-mono font-bold text-outline">#{idx + 1}</span>
                            <div className="flex gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  void navigator.clipboard.writeText(url);
                                  toast.success('Đã sao chép liên kết.');
                                }}
                                className="p-1 text-[#746A5F] hover:text-[#241F1A]"
                                title="Sao chép liên kết"
                              >
                                <Copy className="h-3 w-3" />
                              </button>
                              {(isImg || isPdf) && (
                                <a
                                  href={resolveAttachmentUrl(url)}
                                  download
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-1 text-[#746A5F] hover:text-[#241F1A]"
                                  title="Tải tệp"
                                >
                                  <Download className="h-3 w-3" />
                                </a>
                              )}
                            </div>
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

          {/* LIGHTBOX PREVIEW MODAL */}
          {activeLightboxUrl && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-[#F0E7D8]/90 p-4 backdrop-blur-md"
              onClick={() => setActiveLightboxUrl(null)}
            >
              <div
                className="relative flex max-h-[92vh] max-w-[92vw] flex-col items-center justify-center"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="absolute right-0 top-0 -mt-10 flex items-center gap-3">
                  <a
                    href={activeLightboxUrl}
                    download
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1.5 rounded-lg bg-[#F0E7D8] px-3 py-1.5 text-xs font-semibold text-[#241F1A] hover:bg-[#F0E7D8] transition"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Tải ảnh gốc</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setActiveLightboxUrl(null)}
                    className="rounded-full bg-[#F0E7D8] p-1.5 text-[#241F1A] hover:bg-[#F0E7D8] transition"
                    title="Đóng (Esc)"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activeLightboxUrl}
                  alt="Ảnh tham khảo phóng to"
                  className="max-h-[85vh] max-w-full rounded-xl object-contain shadow-2xl border border-[#221E1A]/10"
                />
              </div>
            </div>
          )}

        </>
      )}
    </div>
  );
}
