'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeftRight, ArrowRight, Award, Bell, BriefcaseBusiness, Bug, Check, CheckCheck, CircleAlert, Clock, Gavel, Info, LockKeyhole, Megaphone, MessageSquare, RefreshCw, Scale, ShieldAlert, Wallet, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { getApiErrorMessage } from '@/lib/api-error';
import { notificationService } from '../services/notification.service';
import { useNotificationHub } from '../hooks/use-notification-hub';
import { useLanguage } from '@/context/language-context';
import { formatUniformDate } from '@/lib/date-utils';
import { notificationTypeLabels, notificationTypeLabelsEn, type NotificationDto } from '../types/notification.types';

function getIcon(type: string, size = 15) {
  switch (type) {
    case 'OutbidAlert':
    case 'AuctionWon':
    case 'AuctionLifecycle':
      return <Gavel size={size} className="text-[#8A6A1F]" />;
    case 'AuctionEndingSoon':
      return <Clock size={size} className="text-[#8A6A1F]" />;
    case 'AuctionFraudAlert':
    case 'AuctionFraudConfirmed':
      return <ShieldAlert size={size} className="text-[#A8321C]" />;
    case 'AuctionRiskFlagged':
      return <ShieldAlert size={size} className="text-[#8A6A1F]" />;
    case 'AuctionRiskDismissed':
      return <Gavel size={size} className="text-[#2F6B63]" />;
    case 'CreatorApplicationStatusChanged':
      return <Award size={size} className="text-brand-periwinkle" />;
    case 'DeadlineRiskWarning':
      return <Clock size={size} className="text-[#A8321C]" />;
    case 'PaymentSucceeded':
      return <Wallet size={size} className="text-brand-periwinkle" />;
    case 'PayoutStatusChanged':
      return <Wallet size={size} className="text-[#2C6A86]" />;
    case 'UserSanctionAlert':
      return <ShieldAlert size={size} className="text-[#A8321C]" />;
    case 'BugReportReplied':
      return <Bug size={size} className="text-brand-periwinkle" />;
    case 'PromotionAnnouncement':
      return <Megaphone size={size} className="text-brand-periwinkle" />;
    case 'CommissionStatusChanged':
      return <BriefcaseBusiness size={size} className="text-brand-periwinkle" />;
    case 'WorkroomMessage':
      return <MessageSquare size={size} className="text-brand-periwinkle" />;
    case 'EscrowStatusChanged':
      return <LockKeyhole size={size} className="text-[#2F6B63]" />;
    case 'DisputeStatusChanged':
      return <Scale size={size} className="text-[#8A6A1F]" />;
    case 'TradeDisputeCreated':
      return <Scale size={size} className="text-[#A8321C]" />;
    case 'TradeDisputeResolved':
      return <Scale size={size} className="text-[#2F6B63]" />;
    case 'SubmissionDisputeCreated':
      return <Scale size={size} className="text-[#8A6A1F]" />;
    case 'ArtTradeProposed':
    case 'ArtTradeAccepted':
    case 'ArtTradeArtworkSubmitted':
    case 'ArtTradeCompleted':
      return <ArrowLeftRight size={size} className="text-brand-periwinkle" />;
    case 'ArtTradeDeclined':
    case 'ArtTradeCancelled':
      return <ArrowLeftRight size={size} className="text-[#A8321C]" />;
    case 'InvitationReceived':
      return <Award size={size} className="text-[#8A6A1F]" />;
    case 'InvitationAccepted':
      return <Award size={size} className="text-[#2F6B63]" />;
    case 'InvitationDeclined':
      return <Award size={size} className="text-[#A8321C]" />;
    case 'InvitationCanceled':
    case 'InvitationExpired':
      return <Award size={size} className="text-outline" />;
    case 'JuryJudgingPhaseStarted':
      return <Gavel size={size} className="text-[#B24A26]" />;
    default:
      return <Info size={size} className="text-outline" />;
  }
}

/** RefType backend ghi theo tên entity (VD: "Auction", "PaymentOrder", "PayoutRequest", "Invitation"). */
function getRefLink({ refType, refId, notificationType, notificationTitle, body }: NotificationDto): string | null {
  if (!refType) return null;
  const key = refType.toLowerCase();
  if (key === 'auction' && refId) return `/auctions/${refId}`;
  if (key === 'paymentorder') return '/wallet';
  if (key === 'payoutrequest') return '/payout';
  if (key === 'creatorcommissionrequests') return '/creator/requests';
  if (key === 'clientcommissionrequest' && refId) return `/client/requests/${refId}`;
  if (key === 'commissioncheckout' && refId) return `/payment/checkout/${refId}`;
  if (key === 'commission' && refId && notificationType === 'CommissionStatusChanged') {
    if (notificationTitle === 'Bạn có yêu cầu đặt vẽ mới' || notificationTitle === 'Khách hàng đã phản hồi đề nghị giá') {
      return '/creator/requests';
    }
    return body.toLowerCase().includes('accept') ? `/payment/checkout/${refId}` : `/client/requests/${refId}`;
  }
  if (key === 'commission' && refId) return `/workroom/${refId}`;
  if (key === 'chatroom' && refId) return `/workroom/${refId}`;
  if (key === 'invitation' && refId) return `/notifications?invitationId=${refId}`;
  if ((key === 'arttrade' || key === 'tradedispute') && refId) return `/art-trades/${refId}`;
  if (key === 'submissiondispute') return '/admin/events?tab=disputes';
  if (key === 'event' && refId) return `/events/${refId}`;
  if (key === 'eventjury' && refId) return `/creator/events/${refId}/jury`;
  if (key === 'bugreport') return '/notifications';
  return null;
}

function formatRelativeTime(iso: string, isEng: boolean) {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return isEng ? 'Just now' : 'Vừa xong';
  if (mins < 60) return isEng ? `${mins}m ago` : `${mins} phút trước`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return isEng ? `${hours}h ago` : `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  if (days < 30) return isEng ? `${days}d ago` : `${days} ngày trước`;
  return formatUniformDate(iso);
}

interface NotificationBellProps {
  userId: string | null;
  /** Kiểu icon nút chuông: 'lucide' (mặc định) hoặc 'material' để khớp header Marketplace. */
  iconSet?: 'lucide' | 'material';
  /** Class cho nút chuông, để hoà vào header chứa nó. */
  triggerClassName?: string;
  /** Class cho badge số chưa đọc, để khớp UI vỏ bọc bên ngoài. */
  badgeClassName?: string;
  /** Kích thước icon chuông (mặc định 20). */
  iconSize?: number;
  /** Số thông báo hiển thị trong dropdown. */
  previewLimit?: number;
  /** Căn lề panel: 'right' (mặc định) hoặc 'left'. */
  align?: 'left' | 'right';
}

export function NotificationBell({
  userId,
  iconSet = 'lucide',
  triggerClassName,
  badgeClassName,
  iconSize = 20,
  previewLimit = 6,
  align = 'right',
}: NotificationBellProps) {
  const { lang, t } = useLanguage();
  const isEng = lang === 'ENG';
  const typeLabels = isEng ? notificationTypeLabelsEn : notificationTypeLabels;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationDto[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [replyingInvId, setReplyingInvId] = useState<string | null>(null);

  const wrapRef = useRef<HTMLDivElement>(null);

  async function handleQuickAccept(e: React.MouseEvent, item: NotificationDto) {
    e.stopPropagation();
    if (!item.refId) return;
    setReplyingInvId(item.refId);
    try {
      await notificationService.acceptInvitation(item.refId);
      toast.success(isEng ? 'Event jury invitation accepted!' : 'Bạn đã chấp nhận lời mời tham gia sự kiện!');
      setItems((prev) =>
        prev.map((n) =>
          n.notificationId === item.notificationId
            ? { ...n, notificationType: 'InvitationAccepted', isRead: true }
            : n
        )
      );
      if (!item.isRead) {
        await notificationService.markRead(item.notificationId);
        setUnreadCount((c) => Math.max(0, c - 1));
      }
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, isEng ? 'Unable to accept invitation.' : 'Không thể chấp nhận lời mời.'));
    } finally {
      setReplyingInvId(null);
    }
  }

  async function handleQuickDecline(e: React.MouseEvent, item: NotificationDto) {
    e.stopPropagation();
    if (!item.refId) return;
    setReplyingInvId(item.refId);
    try {
      await notificationService.declineInvitation(item.refId);
      toast.success(isEng ? 'Event invitation declined.' : 'Đã từ chối lời mời tham gia sự kiện.');
      setItems((prev) =>
        prev.map((n) =>
          n.notificationId === item.notificationId
            ? { ...n, notificationType: 'InvitationDeclined', isRead: true }
            : n
        )
      );
      if (!item.isRead) {
        await notificationService.markRead(item.notificationId);
        setUnreadCount((c) => Math.max(0, c - 1));
      }
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, isEng ? 'Unable to decline invitation.' : 'Không thể từ chối lời mời.'));
    } finally {
      setReplyingInvId(null);
    }
  }

  /** Chỉ lấy badge số chưa đọc — nhẹ, gọi được cả khi panel đang đóng. */
  const refreshBadge = useCallback(async () => {
    if (!userId) {
      setUnreadCount(0);
      return;
    }
    try {
      setUnreadCount(await notificationService.unreadCount());
    } catch {
      // Giữ nguyên số cũ khi lỗi mạng — không làm phiền người dùng.
    }
  }, [userId]);

  const loadPreview = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await notificationService.list({ limit: previewLimit });
      setItems(res.items);
      setUnreadCount(res.unreadCount);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : (isEng ? 'Unable to load notifications.' : 'Không tải được thông báo.'));
    } finally {
      setLoading(false);
    }
  }, [userId, previewLimit, isEng]);

  // Real-time (UC45): thông báo mới hiện ngay, không phải chờ nhịp polling 60 giây.
  useNotificationHub((incoming) => {
    setUnreadCount((count) => count + (incoming.isRead ? 0 : 1));
    setItems((prev) => {
      if (prev.some((n) => n.notificationId === incoming.notificationId)) return prev;
      return [incoming, ...prev].slice(0, previewLimit);
    });

    // Chuông chỉ đổi số nếu panel đang đóng — thêm toast để người dùng biết ngay có tin mới,
    // không phải mở hộp thư ra mới thấy.
    const target = getRefLink(incoming);
    toast(
      (toastInstance) => (
        <span
          role="button"
          tabIndex={0}
          onClick={() => {
            toast.dismiss(toastInstance.id);
            if (target) router.push(target);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              toast.dismiss(toastInstance.id);
              if (target) router.push(target);
            }
          }}
          className="block cursor-pointer text-left"
        >
          <span className="block text-sm font-bold">{t(incoming.notificationTitle)}</span>
          <span className="mt-0.5 block text-xs leading-relaxed opacity-80 line-clamp-2">{t(incoming.body)}</span>
        </span>
      ),
      { icon: getIcon(incoming.notificationType, 18), duration: 5000 }
    );
  });

  // Badge làm mới mỗi 60 giây (lưới an toàn khi WebSocket bị chặn), và mỗi lần mở panel.
  useEffect(() => {
    // Chờ 1 microtask: tránh setState đồng bộ trong effect (react-hooks/set-state-in-effect).
    void (async () => {
      await Promise.resolve();
      await refreshBadge();
    })();
    if (!userId) return;
    const timer = setInterval(refreshBadge, 60000);
    return () => clearInterval(timer);
  }, [userId, refreshBadge]);

  useEffect(() => {
    void (async () => {
      await Promise.resolve();
      if (open) await loadPreview();
    })();
  }, [open, loadPreview]);

  // Đóng panel khi bấm ra ngoài hoặc nhấn Escape.
  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  async function handleOpenItem(item: NotificationDto) {
    const target = getRefLink(item);
    if (!item.isRead) {
      setBusyId(item.notificationId);
      try {
        await notificationService.markRead(item.notificationId);
        setItems((prev) =>
          prev.map((n) => (n.notificationId === item.notificationId ? { ...n, isRead: true } : n))
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      } catch {
        // Vẫn cho phép điều hướng dù đánh dấu đã đọc thất bại.
      } finally {
        setBusyId(null);
      }
    }
    setOpen(false);
    if (target) router.push(target);
  }

  async function handleMarkAllRead() {
    setMarkingAll(true);
    try {
      await notificationService.markAllRead();
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
      toast.success(isEng ? 'Marked all notifications as read.' : 'Đã đánh dấu tất cả là đã đọc.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : (isEng ? 'Unable to mark all as read.' : 'Không đánh dấu được tất cả là đã đọc.');
      setError(msg);
      toast.error(msg);
    } finally {
      setMarkingAll(false);
    }
  }

  const badge = unreadCount > 99 ? '99+' : String(unreadCount);

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={unreadCount > 0 ? (isEng ? `Notifications, ${unreadCount} unread` : `Thông báo, ${unreadCount} chưa đọc`) : (isEng ? 'Notifications' : 'Thông báo')}
        className={
          triggerClassName ??
          'relative rounded-full p-2 text-brand-periwinkle transition-all hover:bg-brand-periwinkle/10 active:scale-95'
        }
      >
        {iconSet === 'material' ? (
          <Bell size={iconSize} aria-hidden />
        ) : (
          <Bell size={iconSize} />
        )}

        {unreadCount > 0 && (
          /* Pill đặc màu nhấn + viền cùng màu nền trang để "khoét" khỏi nút tròn.
             `--lumen` đổi theo theme nên không còn quầng sáng sai màu như bản ring giấy cũ. */
          <span
            className={
              badgeClassName ??
              'absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-[var(--bg,#ffffff)] bg-[var(--lumen,#882221)] px-1 text-[10px] font-bold leading-none tabular-nums text-[var(--ink-2,#ffffff)]'
            }
          >
            {badge}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={isEng ? 'Notification list' : 'Danh sách thông báo'}
          className={`notif-panel absolute z-[100] mt-2 w-[22rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-lg border border-[#E7E9EE] bg-white shadow-xl ${align === 'right' ? 'right-0' : 'left-0'
            }`}
        >
          {/* Tiêu đề + hành động nhanh */}
          <div className="flex items-center justify-between border-b border-[#E7E9EE] bg-[#F9FAFB] px-4 py-3">
            <h2 className="text-sm font-bold text-[#0B0D12]">{isEng ? 'Notifications' : 'Thông báo'}</h2>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                disabled={markingAll}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#882221] hover:text-[#721C1B] hover:underline disabled:opacity-50"
              >
                {markingAll ? <RefreshCw size={12} className="animate-spin" /> : <CheckCheck size={12} />}
                {isEng ? 'Mark all as read' : 'Đánh dấu tất cả đã đọc'}
              </button>
            )}
          </div>

          {/* Nội dung */}
          <div className="max-h-[22rem] overflow-y-auto">
            {!userId ? (
              <div className="px-4 py-8 text-center text-xs text-[#5C6578]">
                {isEng ? 'Please sign in to view notifications.' : 'Vui lòng đăng nhập để xem thông báo.'}
              </div>
            ) : loading ? (
              <div className="space-y-2 p-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-16 animate-pulse rounded-lg border border-[#E7E9EE] bg-[#F9FAFB]" />
                ))}
              </div>
            ) : error ? (
              <div className="flex items-start gap-2 px-4 py-6 text-xs text-[#B42318]">
                <CircleAlert size={14} className="mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            ) : items.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <Bell size={28} className="mx-auto mb-2 text-[#98A2B3]" />
                <p className="text-xs text-[#5C6578]">{isEng ? 'You have no notifications yet.' : 'Bạn chưa có thông báo nào.'}</p>
              </div>
            ) : (
              <ul className="divide-y divide-[#E7E9EE]">
                {items.map((item) => {
                  const isInv = item.refType?.toLowerCase() === 'invitation' && !!item.refId;
                  const isInvReceived = item.notificationType === 'InvitationReceived';

                  return (
                    <li key={item.notificationId} className="group transition hover:bg-[#F9FAFB]">
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => handleOpenItem(item)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleOpenItem(item);
                          }
                        }}
                        className={`flex w-full cursor-pointer items-start gap-3 px-4 py-3 text-left ${item.isRead ? 'opacity-70' : ''
                          } ${busyId === item.notificationId ? 'opacity-60 pointer-events-none' : ''}`}
                      >
                        <span className="mt-0.5 shrink-0">{getIcon(item.notificationType)}</span>

                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className={`truncate text-xs ${item.isRead ? 'font-medium text-[#475467]' : 'font-bold text-[#0B0D12]'}`}>
                              {t(item.notificationTitle)}
                            </span>
                            {!item.isRead && <span className="size-1.5 shrink-0 rounded-full bg-[#882221]" />}
                          </span>
                          <span className="mt-0.5 line-clamp-2 block text-[11px] leading-relaxed text-[#475467]">
                            {t(item.body)}
                          </span>

                          {/* Phản hồi nhanh lời mời sự kiện trong dropdown */}
                          {isInv && isInvReceived && (
                            <div className="mt-2 flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                disabled={replyingInvId === item.refId}
                                onClick={(e) => handleQuickAccept(e, item)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#ABEFC6] bg-[#ECFDF3] px-2.5 py-1 text-[11px] font-semibold text-[#067647] transition hover:bg-[#D1FADF] active:scale-95 disabled:opacity-50"
                              >
                                {replyingInvId === item.refId ? (
                                  <RefreshCw size={10} className="animate-spin" />
                                ) : (
                                  <Check size={11} />
                                )}
                                {isEng ? 'Accept' : 'Chấp nhận'}
                              </button>
                              <button
                                type="button"
                                disabled={replyingInvId === item.refId}
                                onClick={(e) => handleQuickDecline(e, item)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#FECDCA] bg-[#FEF3F2] px-2 py-1 text-[11px] font-semibold text-[#B42318] transition hover:bg-[#FEE4E2] active:scale-95 disabled:opacity-50"
                              >
                                <X size={11} />
                                {isEng ? 'Decline' : 'Từ chối'}
                              </button>
                            </div>
                          )}

                          {isInv && item.notificationType === 'InvitationAccepted' && (
                            <span className="mt-1.5 inline-flex items-center gap-1 font-semibold text-[10px] text-[#067647]">
                              <Check size={11} /> {isEng ? 'Invitation accepted' : 'Đã chấp nhận lời mời'}
                            </span>
                          )}

                          {isInv && item.notificationType === 'InvitationDeclined' && (
                            <span className="mt-1.5 inline-flex items-center gap-1 font-semibold text-[10px] text-[#B42318]">
                              <X size={11} /> {isEng ? 'Invitation declined' : 'Đã từ chối lời mời'}
                            </span>
                          )}

                          <span className="mt-1.5 flex items-center gap-2 text-[10px] text-[#5C6578]">
                            <span className="rounded-full border border-[#E7E9EE] bg-[#F9FAFB] px-1.5 py-px">
                              {typeLabels[item.notificationType] ?? item.notificationType}
                            </span>
                            <span>{formatRelativeTime(item.createdAt, isEng)}</span>
                          </span>
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Xem tất cả */}
          <Link
            href="/notifications"
            onClick={() => setOpen(false)}
            className="flex items-center justify-center gap-1.5 border-t border-[#E7E9EE] bg-[#F9FAFB] px-4 py-3 text-xs font-semibold text-[#882221] transition hover:bg-[#F7ECEC] hover:text-[#721C1B]"
          >
            {isEng ? 'View all notifications' : 'Xem tất cả thông báo'} <ArrowRight size={14} />
          </Link>
        </div>
      )}
    </div>
  );
}
