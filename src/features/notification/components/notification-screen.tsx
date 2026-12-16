'use client';

import {
  useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeftRight,
  Award,
  Bell,
  BriefcaseBusiness,
  Bug,
  Check,
  CheckCheck,
  CircleAlert,
  Clock,
  ExternalLink,
  Eye,
  Gavel,
  Info,
  LockKeyhole,
  Megaphone,
  MessageSquare,
  RefreshCw,
  Scale,
  ShieldAlert,
  Wallet,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { getApiErrorMessage } from '@/lib/api-error';
import { formatUniformDateTime } from '@/lib/date-utils';
import { notificationService } from '../services/notification.service';
import { useNotificationHub } from '../hooks/use-notification-hub';
import { useLanguage } from '@/context/language-context';
import { notificationCategories, notificationTypeLabels, notificationTypeLabelsEn, type NotificationDto } from '../types/notification.types';
import { InvitationDetailModal } from './invitation-detail-modal';

function getIcon(type: string) {
  switch (type) {
    case 'OutbidAlert':
    case 'AuctionLifecycle':
      return <Gavel size={18} className="text-[#8A6A1F]" />;
    case 'AuctionEndingSoon':
      return <Clock size={18} className="text-[#8A6A1F]" />;
    case 'AuctionWon':
    case 'AuctionRiskDismissed':
      return <Gavel size={18} className="text-[#2F6B63]" />;
    case 'AuctionFraudAlert':
    case 'AuctionFraudConfirmed':
      return <ShieldAlert size={18} className="text-[#A8321C]" />;
    case 'AuctionRiskFlagged':
      return <ShieldAlert size={18} className="text-[#8A6A1F]" />;
    case 'CreatorApplicationStatusChanged':
      return <Award size={18} className="text-brand-periwinkle" />;
    case 'SubmissionDisputeCreated':
      return <Scale size={18} className="text-[#8A6A1F]" />;
    case 'DeadlineRiskWarning':
      return <Clock size={18} className="text-[#A8321C]" />;
    case 'PaymentSucceeded':
      return <Wallet size={18} className="text-brand-periwinkle" />;
    case 'PayoutStatusChanged':
      return <Wallet size={18} className="text-[#2C6A86]" />;
    case 'UserSanctionAlert':
      return <ShieldAlert size={18} className="text-[#A8321C]" />;
    case 'BugReportReplied':
      return <Bug size={18} className="text-brand-periwinkle" />;
    case 'PromotionAnnouncement':
      return <Megaphone size={18} className="text-brand-periwinkle" />;
    case 'CommissionStatusChanged':
      return <BriefcaseBusiness size={18} className="text-brand-periwinkle" />;
    case 'WorkroomMessage':
      return <MessageSquare size={18} className="text-brand-periwinkle" />;
    case 'EscrowStatusChanged':
      return <LockKeyhole size={18} className="text-[#2F6B63]" />;
    case 'DisputeStatusChanged':
      return <Scale size={18} className="text-[#8A6A1F]" />;
    case 'InvitationReceived':
      return <Award size={18} className="text-[#8A6A1F]" />;
    case 'InvitationAccepted':
      return <Award size={18} className="text-[#2F6B63]" />;
    case 'InvitationDeclined':
      return <Award size={18} className="text-[#A8321C]" />;
    case 'InvitationCanceled':
        case 'InvitationExpired':
      return <Award size={18} className="text-outline" />;
    case 'JuryJudgingPhaseStarted':
      return <Gavel size={18} className="text-[#B24A26]" />;
    case 'ArtTradeProposed':
      return <ArrowLeftRight size={18} className="text-[#8A6A1F]" />;
    case 'ArtTradeAccepted':
      return <ArrowLeftRight size={18} className="text-[#2F6B63]" />;
    case 'ArtTradeDeclined':
    case 'ArtTradeCancelled':
      return <ArrowLeftRight size={18} className="text-[#A8321C]" />;
    case 'ArtTradeArtworkSubmitted':
      return <ArrowLeftRight size={18} className="text-brand-periwinkle" />;
    case 'ArtTradeCompleted':
      return <ArrowLeftRight size={18} className="text-[#2F6B63]" />;
    case 'TradeDisputeCreated':
    case 'TradeDisputeResolved':
      return <Scale size={18} className="text-[#8A6A1F]" />;
    default:
      return <Info size={18} className="text-outline" />;
  }
}

/** RefType backend ghi theo tên entity (VD: "Auction", "PaymentOrder", "PayoutRequest", "Invitation"). */
function getRefLink({ refType, refId, notificationType, notificationTitle, body }: NotificationDto, isEng: boolean) {
  if (!refType) return null;
  const key = refType.toLowerCase();
  if (key === 'auction' && refId) return { url: `/auctions/${refId}`, label: isEng ? 'View auction' : 'Xem phiên đấu giá' };
  if (key === 'paymentorder') return { url: '/wallet', label: isEng ? 'View wallet' : 'Xem ví cá nhân' };
  if (key === 'payoutrequest') return { url: '/payout', label: isEng ? 'View payout request' : 'Xem yêu cầu rút tiền' };
  if (key === 'creatorcommissionrequests') return { url: '/creator/requests', label: isEng ? 'View commission requests' : 'Xem yêu cầu đặt vẽ' };
  if (key === 'clientcommissionrequest' && refId) return { url: `/client/requests/${refId}`, label: isEng ? 'View commission request' : 'Xem yêu cầu đặt vẽ' };
  if (key === 'commissioncheckout' && refId) return { url: `/payment/checkout/${refId}`, label: isEng ? 'Proceed to escrow' : 'Tiến hành ký quỹ' };
  if (key === 'commission' && refId && notificationType === 'CommissionStatusChanged') {
    if (notificationTitle === 'Bạn có yêu cầu đặt vẽ mới' || notificationTitle === 'Khách hàng đã phản hồi đề nghị giá') {
      return { url: '/creator/requests', label: isEng ? 'View commission requests' : 'Xem yêu cầu đặt vẽ' };
    }
    return body.toLowerCase().includes('accept')
      ? { url: `/payment/checkout/${refId}`, label: isEng ? 'Proceed to escrow' : 'Tiến hành ký quỹ' }
      : { url: `/client/requests/${refId}`, label: isEng ? 'View commission request' : 'Xem yêu cầu đặt vẽ' };
  }
  if (key === 'commission' && refId) return { url: `/workroom/${refId}`, label: isEng ? 'Open workroom' : 'Mở phòng làm việc' };
  if (key === 'chatroom' && refId) return { url: `/workroom/${refId}`, label: isEng ? 'Open chat' : 'Mở cuộc trò chuyện' };
  if (key === 'invitation' && refId) return { url: `/notifications?invitationId=${refId}`, label: isEng ? 'View invitation details' : 'Xem chi tiết lời mời' };
  if (key === 'arttrade' && refId) return { url: `/art-trades/${refId}`, label: isEng ? 'View art trade' : 'Xem chi tiết trao đổi' };
  if (key === 'tradedispute' && refId) return { url: `/art-trades/${refId}`, label: isEng ? 'View art trade' : 'Xem chi tiết trao đổi' };
  if (key === 'event' && refId) return { url: `/events/${refId}`, label: isEng ? 'View event' : 'Xem sự kiện' };
  if (key === 'eventjury' && refId) return { url: `/creator/events/${refId}/jury`, label: isEng ? 'Go to scoring' : 'Vào chấm điểm' };
  return null;
}

export function NotificationScreen({ userId }: { userId: string | null }) {
  const { lang, t } = useLanguage();
  const isEng = lang === 'ENG';
  const typeLabels = isEng ? notificationTypeLabelsEn : notificationTypeLabels;
  const [notifications, setNotifications] = useState<NotificationDto[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  // Lời mời sự kiện (Invitations)
  const [selectedInvitationId, setSelectedInvitationId] = useState<string | null>(null);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [confirmDeclineId, setConfirmDeclineId] = useState<string | null>(null);
  const [respondedInvitations, setRespondedInvitations] = useState<Record<string, 'Accepted' | 'Declined'>>({});

  // Bộ lọc (SCR-45): tab phân loại (Tất cả + 4 nhóm) và công tắc "chỉ chưa đọc".
  const [activeTab, setActiveTab] = useState<string>('all');
  const [unreadOnly, setUnreadOnly] = useState(false);

  async function loadData(reset = true) {
    if (!userId) return;
    if (reset) setLoading(true);
    setError(null);
    try {
      const isRead = unreadOnly ? false : undefined;
      const res = await notificationService.list({
        isRead,
        category: activeTab === 'all' ? undefined : activeTab,
        cursor: reset ? undefined : nextCursor ?? undefined,
      });

      if (reset) {
        setNotifications(res.items);
      } else {
        setNotifications((prev) => [...prev, ...res.items]);
      }
      setUnreadCount(res.unreadCount);
      setNextCursor(res.nextCursor);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : (isEng ? 'Unable to load notifications.' : 'Không tải được danh sách thông báo.'));
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }

  // Badge và danh sách cập nhật tức thời qua SignalR (UC45); polling 60s ở chuông vẫn giữ làm lưới an toàn.
  useNotificationHub((incoming) => {
    setUnreadCount((count) => count + (incoming.isRead ? 0 : 1));
    setNotifications((prev) => {
      if (prev.some((n) => n.notificationId === incoming.notificationId)) return prev;
      return [incoming, ...prev];
    });
  });

  // Giữ loader trong ref: effect chỉ chạy lại theo bộ lọc, không phụ thuộc
  // identity của hàm (tránh react-hooks/exhaustive-deps).
  const loadDataRef = useRef(loadData);
  useEffect(() => {
    loadDataRef.current = loadData;
  });

  useEffect(() => {
    // Chờ 1 microtask: tránh setState đồng bộ trong effect (react-hooks/set-state-in-effect).
    void (async () => {
      await Promise.resolve();
      await loadDataRef.current(true);
    })();
  }, [activeTab, unreadOnly, userId]);

  async function handleMarkRead(id: string) {
    try {
      await notificationService.markRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.notificationId === id ? { ...n, isRead: true, readAt: new Date().toISOString() } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      // Ignored
    }
  }

  async function handleMarkAllRead() {
    try {
      await notificationService.markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true, readAt: new Date().toISOString() })));
      setUnreadCount(0);
      toast.success(isEng ? 'Marked all notifications as read.' : 'Đã đánh dấu tất cả là đã đọc.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : (isEng ? 'Unable to mark all as read.' : 'Không thể đánh dấu tất cả đã đọc.');
      setError(msg);
      toast.error(msg);
    }
  }

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const invId = params.get('invitationId');
      if (invId) {
        void Promise.resolve().then(() => {
          setSelectedInvitationId(invId);
        });
      }
    }
  }, []);

  async function handleAcceptInvitation(invitationId: string, notificationId: string) {
    setActionLoadingId(invitationId);
    try {
      await notificationService.acceptInvitation(invitationId);
      toast.success(isEng ? 'Event jury invitation accepted!' : 'Bạn đã chấp nhận lời mời tham gia Ban giám khảo sự kiện!');
      setRespondedInvitations((prev) => ({ ...prev, [invitationId]: 'Accepted' }));
      await handleMarkRead(notificationId);
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, isEng ? 'Unable to accept invitation.' : 'Không thể chấp nhận lời mời.'));
    } finally {
      setActionLoadingId(null);
    }
  }

  async function handleDeclineInvitation(invitationId: string, notificationId: string) {
    setActionLoadingId(invitationId);
    try {
      await notificationService.declineInvitation(invitationId);
      toast.success(isEng ? 'Event jury invitation declined.' : 'Đã từ chối lời mời tham gia Ban giám khảo sự kiện.');
      setRespondedInvitations((prev) => ({ ...prev, [invitationId]: 'Declined' }));
      setConfirmDeclineId(null);
      await handleMarkRead(notificationId);
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, isEng ? 'Unable to decline invitation.' : 'Không thể từ chối lời mời.'));
    } finally {
      setActionLoadingId(null);
    }
  }

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 text-on-surface">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-h1 text-2xl font-bold">{isEng ? 'Notification Center' : 'Trung tâm thông báo'}</h1>
            {unreadCount > 0 && (
              <span className="rounded-full bg-brand-periwinkle px-2.5 py-0.5 font-mono text-xs font-bold text-[#FFFCF6]">
                {unreadCount} {isEng ? 'new' : 'mới'}
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-on-surface-variant">
            {isEng ? 'Stay updated on commission progress, wallet activity, auctions, and support replies.' : 'Cập nhật hoạt động đặt vẽ tranh, biến động số dư và diễn biến các phiên đấu giá.'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#221E1A]/10 bg-[#FFFCF6] px-4 py-2 text-xs font-semibold text-brand-periwinkle hover:bg-[#F0E7D8]"
            >
              <CheckCheck size={15} /> {isEng ? 'Mark all as read' : 'Đánh dấu đã đọc tất cả'}
            </button>
          )}
          <button
            type="button"
            onClick={() => loadData(true)}
            disabled={loading}
            className="rounded-full border border-[#221E1A]/10 bg-[#FFFCF6] p-2 text-outline hover:text-[#241F1A]"
            title={isEng ? 'Refresh' : 'Làm mới'}
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Tab phân loại (SCR-45): Tất cả + Tài chính / Đơn hàng / Hệ thống / Khuyến mãi */}
      <div className="glass-container mb-6 flex flex-wrap items-center gap-2 rounded-2xl border border-[#221E1A]/10 p-2 text-xs">
        {[{ id: 'all', label: 'Tất cả', labelEn: 'All' }, ...notificationCategories].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            aria-pressed={activeTab === tab.id}
            className={`rounded-full px-4 py-1.5 font-semibold transition ${
              activeTab === tab.id
                ? 'bg-brand-periwinkle text-[#FFFCF6]'
                : 'text-on-surface-variant hover:bg-[#FFFCF6] hover:text-on-surface'
            }`}
          >
            {isEng ? tab.labelEn : tab.label}
          </button>
        ))}

        <button
          type="button"
          onClick={() => setUnreadOnly((prev) => !prev)}
          aria-pressed={unreadOnly}
          className={`ml-auto inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 font-semibold transition ${
            unreadOnly
              ? 'border-brand-periwinkle/40 bg-brand-periwinkle/15 text-brand-periwinkle'
              : 'border-[#221E1A]/10 text-on-surface-variant hover:bg-[#FFFCF6]'
          }`}
        >
          <span className={`size-2 rounded-full ${unreadOnly ? 'bg-brand-periwinkle' : 'bg-outline'}`} />
          {isEng ? 'Unread only' : 'Chỉ chưa đọc'}
        </button>
      </div>

      {error && (
        <div role="alert" className="mb-6 flex items-center gap-2 rounded-2xl border border-[#A8321C]/40 bg-[#A8321C]/10 p-4 text-sm text-[#A8321C]">
          <CircleAlert size={18} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="glass-container h-24 animate-pulse rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6]" />
          ))}
        </div>
      ) : (!Array.isArray(notifications) || notifications.length === 0) ? (
        <div className="glass-container rounded-3xl border border-[#221E1A]/10 p-16 text-center">
          <Bell size={40} className="mx-auto mb-3 text-outline" />
          <h2 className="font-h1 text-base font-bold text-on-surface">{isEng ? 'No notifications' : 'Không có thông báo nào'}</h2>
          <p className="mt-1 text-xs text-on-surface-variant">{isEng ? 'You are all caught up!' : 'Bạn đã xem hết tất cả thông báo hiện có.'}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {notifications.map((n) => {
            const refLink = getRefLink(n, isEng);
            return (
              <div
                key={n.notificationId}
                className={`glass-container relative flex items-start gap-4 rounded-2xl border p-4 transition ${
                  n.isRead
                    ? 'border-[#221E1A]/10 bg-[#FFFCF6] text-on-surface-variant'
                    : 'border-brand-periwinkle/30 bg-brand-periwinkle/5 text-on-surface'
                }`}
              >
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#FFFCF6]">
                  {getIcon(n.notificationType)}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">{t(n.notificationTitle)}</span>
                    <span className="flex items-center gap-1 font-mono text-[11px] text-outline">
                      <Clock size={12} /> {formatUniformDateTime(n.createdAt)}
                    </span>
                  </div>

                  <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">{t(n.body)}</p>

                  {/* Lời mời tham gia Ban giám khảo sự kiện (Invitation Event Reply) */}
                  {n.refType?.toLowerCase() === 'invitation' && n.refId && (
                    <div className="mt-3 rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-3 text-xs">
                      {respondedInvitations[n.refId] === 'Accepted' || n.notificationType === 'InvitationAccepted' ? (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[#2F6B63]">
                            <Check size={14} /> {isEng ? 'You accepted this invitation' : 'Bạn đã chấp nhận lời mời này'} </span>
                          <button
                            type="button"
                            onClick={() => setSelectedInvitationId(n.refId!)}
                            className="inline-flex items-center gap-1 rounded-xl border border-[#221E1A]/10 bg-[#FFFCF6] px-3 py-1 text-[11px] font-medium text-outline hover:text-[#241F1A] transition"
                          >
                            <Eye size={12} /> {isEng ? 'Event details' : 'Chi tiết sự kiện'} </button>
                        </div>
                      ) : respondedInvitations[n.refId] === 'Declined' || n.notificationType === 'InvitationDeclined' ? (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[#A8321C]">
                            <X size={14} /> {isEng ? 'You declined this invitation' : 'Bạn đã từ chối lời mời này'} </span>
                          <button
                            type="button"
                            onClick={() => setSelectedInvitationId(n.refId!)}
                            className="inline-flex items-center gap-1 rounded-xl border border-[#221E1A]/10 bg-[#FFFCF6] px-3 py-1 text-[11px] font-medium text-outline hover:text-[#241F1A] transition"
                          >
                            <Eye size={12} /> {isEng ? 'Details' : 'Chi tiết'} </button>
                        </div>
                      ) : n.notificationType === 'InvitationCanceled' ? (
                        <span className="text-[11px] text-outline"> {isEng ? 'This invitation was canceled by the organizer.' : 'Lời mời đã bị Ban tổ chức hủy bỏ.'} </span>
                      ) : n.notificationType === 'InvitationExpired' ? (
                        <span className="text-[11px] text-outline"> {isEng ? 'This invitation has expired.' : 'Lời mời đã hết hạn phản hồi.'} </span>
                      ) : (
                        <div>
                          {confirmDeclineId === n.refId ? (
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] font-medium text-[#A8321C]"> {isEng ? 'Confirm declining this event invitation?' : 'Xác nhận từ chối lời mời tham gia sự kiện?'} </span>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={actionLoadingId === n.refId}
                                  onClick={() => handleDeclineInvitation(n.refId!, n.notificationId)}
                                  className="inline-flex items-center gap-1 rounded-xl bg-[#A8321C]/12 px-3 py-1 text-[11px] font-bold text-[#241F1A] transition hover:bg-[#A8321C]/12 disabled:opacity-50"
                                >
                                  {actionLoadingId === n.refId ? (
                                    <RefreshCw size={11} className="animate-spin" />
                                  ) : (
                                    <X size={12} />
                                  )}
                                  {isEng ? 'Confirm decline' : 'Xác nhận từ chối'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeclineId(null)}
                                  className="rounded-xl border border-[#221E1A]/10 bg-[#FFFCF6] px-2.5 py-1 text-[11px] text-on-surface-variant hover:text-[#241F1A]"
                                > {isEng ? 'Cancel' : 'Hủy'} </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2.5">
                              <button
                                type="button"
                                disabled={actionLoadingId === n.refId}
                                onClick={() => handleAcceptInvitation(n.refId!, n.notificationId)}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-[#2F6B63]/40 bg-[#2F6B63]/20 px-3.5 py-1.5 text-xs font-bold text-[#2F6B63] shadow-sm transition hover:bg-[#2F6B63]/20 active:scale-95 disabled:opacity-50"
                              >
                                {actionLoadingId === n.refId ? (
                                  <RefreshCw size={13} className="animate-spin" />
                                ) : (
                                  <Check size={14} />
                                )}
                                {isEng ? 'Accept invitation' : 'Chấp nhận tham gia'}
                              </button>
                              <button
                                type="button"
                                disabled={actionLoadingId === n.refId}
                                onClick={() => setConfirmDeclineId(n.refId!)}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-[#A8321C]/40 bg-[#A8321C]/10 px-3 py-1.5 text-xs font-medium text-[#A8321C] transition hover:bg-[#A8321C]/20 active:scale-95 disabled:opacity-50"
                              >
                                <X size={13} /> {isEng ? 'Decline' : 'Từ chối'} </button>
                              <button
                                type="button"
                                onClick={() => setSelectedInvitationId(n.refId!)}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-[#221E1A]/10 bg-[#FFFCF6] px-3 py-1.5 text-xs font-medium text-on-surface-variant hover:bg-[#F0E7D8] hover:text-[#241F1A] transition"
                              >
                                <Eye size={13} /> {isEng ? 'Invitation details' : 'Chi tiết lời mời'} </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <span className="rounded-full border border-[#221E1A]/10 px-2.5 py-0.5 text-[10px] text-outline">
                      {typeLabels[n.notificationType] || n.notificationType}
                    </span>

                    <div className="flex items-center gap-3">
                      {refLink && n.refType?.toLowerCase() !== 'invitation' && (
                        <Link
                          href={refLink.url}
                          className="inline-flex items-center gap-1 font-semibold text-brand-periwinkle hover:underline"
                        >
                          {refLink.label} <ExternalLink size={12} />
                        </Link>
                      )}
                      {!n.isRead && (
                        <button
                          type="button"
                          onClick={() => handleMarkRead(n.notificationId)}
                          className="inline-flex items-center gap-1 text-[11px] text-outline hover:text-[#241F1A]"
                        >
                          <Check size={13} /> {isEng ? 'Mark read' : 'Đã đọc'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {!n.isRead && (
                  <span className="size-2 shrink-0 rounded-full bg-brand-periwinkle" title={isEng ? 'Unread' : 'Chưa đọc'} />
                )}
              </div>
            );
          })}
        </div>
      )}

      {nextCursor && (
        <div className="mt-8 text-center">
          <button
            type="button"
            disabled={loadingMore}
            onClick={() => {
              setLoadingMore(true);
              loadData(false);
            }}
            className="rounded-full border border-[#221E1A]/10 px-6 py-2 text-xs font-semibold hover:bg-[#F0E7D8] disabled:opacity-50"
          >
            {loadingMore ? (isEng ? 'Loading...' : 'Đang tải...') : (isEng ? 'Load older notifications' : 'Xem các thông báo cũ hơn')}
          </button>
        </div>
      )}

      {/* Modal chi tiết & phản hồi lời mời */}
      <InvitationDetailModal
        invitationId={selectedInvitationId}
        isOpen={selectedInvitationId !== null}
        onClose={() => setSelectedInvitationId(null)}
        onResponded={(id, status) => {
          setRespondedInvitations((prev) => ({ ...prev, [id]: status }));
        }}
      />
    </div>
  );
}
