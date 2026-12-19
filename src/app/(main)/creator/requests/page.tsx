'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { isAxiosError } from 'axios';
import toast from 'react-hot-toast';
import {
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  FileText,
  LoaderCircle,
  Maximize2,
  PanelLeftClose,
  PanelLeftOpen,
  Send,
  X,
} from 'lucide-react';
import { useLanguage } from '@/context/language-context';
import { formatUniformDate, formatUniformDateTime } from '@/lib/date-utils';
import ReferenceLightboxModal from '@/components/modals/ReferenceLightboxModal';
import { commissionService } from '@/services/commission.service';
import { useAuthStore } from '@/store/use-auth-store';
import { Commission, RespondToCommissionPayload } from '@/types/commission.types';
import { useNotificationHub } from '@/features/notification/hooks/use-notification-hub';
import type { NotificationDto } from '@/features/notification/types/notification.types';

type DeadlineFilter = 'all' | 'within7' | 'within14' | 'within30' | 'noDeadline';
type PrioritySort = 'recommended' | 'deadlineAsc' | 'budgetDesc' | 'newest';
type QueueTab = 'Pending' | 'AwaitingEscrow';

const isAwaitingEscrow = (item: Commission) =>
  item.status === 'InProgress' &&
  item.escrowStatus === 'Pending' &&
  !(item.disbursedAmount && item.disbursedAmount > 0);

const DAY_MS = 24 * 60 * 60 * 1000;

const formatMoney = (value?: number) =>
  `${Math.round(value ?? 0).toLocaleString('vi-VN')} ₫`;

const formatDate = (value?: string | null, isEng = false) =>
  value ? formatUniformDate(value) : isEng ? 'No delivery date set' : 'Chưa đặt hạn giao';

function getDaysUntilDeadline(deadlineAt?: string | null): number | null {
  if (!deadlineAt) return null;
  const diff = new Date(deadlineAt).getTime() - Date.now();
  return Math.ceil(diff / DAY_MS);
}

function getPriorityScore(request: Commission): number {
  const days = getDaysUntilDeadline(request.deadlineAt);
  const price = request.totalPrice ?? request.price ?? 0;
  const urgencyScore =
    days === null ? 0 : days <= 3 ? 60 : days <= 7 ? 45 : days <= 14 ? 25 : days <= 30 ? 10 : 0;
  const budgetScore = Math.min(30, Math.floor(price / 200_000) * 3);
  const commercialBonus = request.licenseType === 'Commercial' ? 15 : 0;
  return urgencyScore + budgetScore + commercialBonus;
}

function extractApiErrorMessage(cause: unknown, fallback: string): string {
  if (isAxiosError(cause)) {
    const apiError = cause.response?.data?.error;
    if (Array.isArray(apiError?.details) && apiError.details.length > 0) {
      return apiError.details.join(' ');
    }
    if (typeof apiError?.message === 'string' && apiError.message.trim()) {
      return apiError.message;
    }
    if (typeof cause.response?.data?.message === 'string' && cause.response.data.message.trim()) {
      return cause.response.data.message;
    }
  }
  return fallback;
}

export default function CreatorRequestsPage() {
  const { lang } = useLanguage();
  const isEng = lang === 'ENG';
  const hasHydrated = useAuthStore((state) => state.hasHydrated);

  const [requests, setRequests] = useState<Commission[]>([]);
  const [queueTab, setQueueTab] = useState<QueueTab>('Pending');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<Commission | null>(null);
  const [deadlineFilter, setDeadlineFilter] = useState<DeadlineFilter>('all');
  const [prioritySort, setPrioritySort] = useState<PrioritySort>('recommended');
  const [isQueueCollapsed, setIsQueueCollapsed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showNegotiate, setShowNegotiate] = useState(false);
  const [counterOffer, setCounterOffer] = useState('');
  const [negotiateNote, setNegotiateNote] = useState('');
  const [pendingConfirmOffer, setPendingConfirmOffer] = useState<{ price: number; note?: string } | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!hasHydrated) return;
    Promise.all([commissionService.getCreatorRequests(), commissionService.getByCreator()])
      .then(([pending, all]) => {
        const awaitingEscrow = all.filter(isAwaitingEscrow);
        const merged = [...pending, ...awaitingEscrow.filter((item) => !pending.some((p) => p.id === item.id))];
        setRequests(merged);
        setSelectedId(pending[0]?.id ?? awaitingEscrow[0]?.id ?? null);
      })
      .catch((cause) =>
        setFeedback({
          type: 'error',
          text: extractApiErrorMessage(
            cause,
            isEng
              ? 'Unable to load incoming requests. Please try again.'
              : 'Không thể tải danh sách yêu cầu mới. Vui lòng thử lại.',
          ),
        }),
      )
      .finally(() => setLoading(false));
  }, [hasHydrated, isEng]);

  // Real-time: khách ký quỹ (EscrowStatusChanged) hoặc đơn đổi trạng thái khác thì refetch
  // ngay item đó — nếu không, danh sách/tab ở đây sẽ đứng yên với dữ liệu cũ cho tới khi
  // người dùng tự tải lại trang, dù đơn đã rời khỏi "Chờ ký quỹ" để vào Workroom thật rồi.
  useNotificationHub((notification: NotificationDto) => {
    if (
      (notification.notificationType !== 'EscrowStatusChanged' &&
        notification.notificationType !== 'CommissionStatusChanged') ||
      !notification.refId
    )
      return;
    const refId = notification.refId;
    commissionService
      .getById(refId)
      .then((updated) => {
        setRequests((prev) => {
          if (!prev.some((item) => item.id === updated.id)) return prev;
          // Đơn đã chấp nhận HOẶC ký quỹ xong rồi thì rời khỏi cả 2 tab của trang này —
          // bộ lọc visibleRequests tự loại nó, không cần xoá thủ công ở đây.
          return prev.map((item) => (item.id === updated.id ? updated : item));
        });
      })
      .catch(() => undefined);
  });

  const visibleRequests = useMemo(() => {
    const filtered = requests.filter((request) => {
      if (queueTab === 'Pending' ? request.status !== 'PendingAcceptance' : !isAwaitingEscrow(request)) return false;
      const days = getDaysUntilDeadline(request.deadlineAt);
      if (deadlineFilter === 'within7') return days !== null && days <= 7;
      if (deadlineFilter === 'within14') return days !== null && days <= 14;
      if (deadlineFilter === 'within30') return days !== null && days <= 30;
      if (deadlineFilter === 'noDeadline') return days === null;
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (prioritySort === 'recommended') {
        const diff = getPriorityScore(b) - getPriorityScore(a);
        if (diff !== 0) return diff;
      }
      if (prioritySort === 'deadlineAsc') {
        const aTime = a.deadlineAt ? new Date(a.deadlineAt).getTime() : Number.MAX_SAFE_INTEGER;
        const bTime = b.deadlineAt ? new Date(b.deadlineAt).getTime() : Number.MAX_SAFE_INTEGER;
        if (aTime !== bTime) return aTime - bTime;
      }
      if (prioritySort === 'budgetDesc') {
        const aPrice = a.totalPrice ?? a.price ?? 0;
        const bPrice = b.totalPrice ?? b.price ?? 0;
        if (aPrice !== bPrice) return bPrice - aPrice;
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [requests, queueTab, deadlineFilter, prioritySort]);

  const selectedRequest = useMemo(
    () => visibleRequests.find((item) => item.id === selectedId) ?? visibleRequests[0] ?? null,
    [visibleRequests, selectedId],
  );

  useEffect(() => {
    if (!selectedRequest) {
      setSelectedDetail(null);
      return;
    }
    if (selectedRequest.milestones !== undefined) {
      setSelectedDetail(selectedRequest);
      return;
    }
    let cancelled = false;
    commissionService
      .getById(selectedRequest.id)
      .then((detail) => {
        if (cancelled) return;
        const merged: Commission = {
          ...selectedRequest,
          ...detail,
          clientName: detail.clientName || selectedRequest.clientName,
          creatorName: detail.creatorName || selectedRequest.creatorName,
        };
        setSelectedDetail(merged);
        setRequests((prev) =>
          prev.map((item) =>
            item.id === detail.id
              ? {
                  ...item,
                  ...detail,
                  clientName: detail.clientName || item.clientName,
                  creatorName: detail.creatorName || item.creatorName,
                }
              : item,
          ),
        );
      })
      .catch(() => {
        if (!cancelled) setSelectedDetail(selectedRequest);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedRequest]);

  const activeDetail = selectedDetail?.id === selectedRequest?.id ? selectedDetail : selectedRequest;

  const respond = async (payload: RespondToCommissionPayload) => {
    if (!selectedRequest) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const updated = await commissionService.respond(selectedRequest.id, payload);
      // Accept giữ lại item (đổi sang tab "Chờ ký quỹ" qua status mới) thay vì xoá khỏi
      // danh sách — nếu không, đơn vừa chấp nhận sẽ biến mất cho tới khi tải lại trang.
      const nextRequests =
        payload.action === 'Accept'
          ? requests.map((request) => (request.id === selectedRequest.id ? updated : request))
          : requests.filter((request) => request.id !== selectedRequest.id);
      setRequests(nextRequests);
      const stillVisible = nextRequests.filter((request) =>
        queueTab === 'Pending' ? request.status === 'PendingAcceptance' : isAwaitingEscrow(request),
      );
      setSelectedId(stillVisible[0]?.id ?? null);
      setShowNegotiate(false);
      setNegotiateNote('');
      setPendingConfirmOffer(null);
      setRejecting(false);
      const successText =
        payload.action === 'Accept'
          ? isEng
            ? 'Request accepted. The client can now secure the escrow deposit.'
            : 'Đã chấp nhận yêu cầu. Khách hàng có thể tiến hành ký quỹ.'
          : payload.action === 'Reject'
            ? isEng
              ? 'Request declined.'
              : 'Đã từ chối yêu cầu.'
            : isEng
              ? 'Counter-offer sent to the client.'
              : 'Đã gửi đề xuất giá mới tới khách hàng.';
      setFeedback({ type: 'success', text: successText });
      toast.success(successText);
    } catch (cause) {
      const errorText = extractApiErrorMessage(
        cause,
        isEng
          ? 'We could not update this request. Please try again.'
          : 'Không thể cập nhật yêu cầu này. Vui lòng thử lại.',
      );
      setFeedback({ type: 'error', text: errorText });
      toast.error(errorText);
    } finally {
      setSubmitting(false);
    }
  };

  const total = selectedRequest?.totalPrice ?? selectedRequest?.price;
  const selectedDays = selectedRequest ? getDaysUntilDeadline(selectedRequest.deadlineAt) : null;
  const isPendingResponse = selectedRequest?.status === 'PendingAcceptance';
  const requestStatusBadge = (() => {
    switch (selectedRequest?.status) {
      case 'InProgress':
        return { label: isEng ? 'Accepted · Awaiting escrow' : 'Đã chấp nhận · Chờ ký quỹ', cls: 'g' };
      case 'Negotiating':
        return { label: isEng ? 'Counter-offer sent · Awaiting client' : 'Đã gửi đề xuất giá · Chờ khách phản hồi', cls: 'b' };
      case 'Cancelled':
        return { label: isEng ? 'Declined' : 'Đã từ chối', cls: 'r' };
      default:
        return { label: isEng ? 'Ready for review' : 'Chờ bạn xem xét', cls: 'o' };
    }
  })();
  const minNegotiatePrice = useMemo(() => {
    if (!selectedRequest) return 1;
    const baseTotal = selectedRequest.totalPrice ?? selectedRequest.price ?? 0;
    const milestones = activeDetail?.milestones ?? [];
    const oldMilestoneSum = milestones.reduce((sum, m) => sum + m.price, 0);
    const milestoneFloor =
      milestones.length > 0 && oldMilestoneSum > 0
        ? Math.max(1, baseTotal - oldMilestoneSum + milestones.length)
        : 1;
    const discountFloor = (selectedRequest.discountAmount ?? 0) + 1;
    return Math.max(1, milestoneFloor, discountFloor);
  }, [selectedRequest, activeDetail]);

  const deadlineOptions: Array<{ key: DeadlineFilter; label: string }> = [
    { key: 'all', label: isEng ? 'All deadlines' : 'Tất cả hạn giao' },
    { key: 'within7', label: isEng ? 'Urgent (≤ 7d)' : 'Gấp (≤ 7 ngày)' },
    { key: 'within14', label: isEng ? 'Within 14d' : 'Trong 14 ngày' },
    { key: 'within30', label: isEng ? 'Within 30d' : 'Trong 30 ngày' },
    { key: 'noDeadline', label: isEng ? 'No deadline' : 'Chưa đặt hạn' },
  ];

  const sortOptions: Array<{ key: PrioritySort; label: string }> = [
    { key: 'recommended', label: isEng ? 'Recommended priority' : 'Ưu tiên đề xuất' },
    { key: 'deadlineAsc', label: isEng ? 'Earliest deadline' : 'Hạn chót gần nhất' },
    { key: 'budgetDesc', label: isEng ? 'Highest budget' : 'Ngân sách cao nhất' },
    { key: 'newest', label: isEng ? 'Newest first' : 'Mới nhất' },
  ];

  const pendingCount = requests.filter((r) => r.status === 'PendingAcceptance').length;
  const awaitingEscrowCount = requests.filter(isAwaitingEscrow).length;
  const tabIsEmpty =
    (queueTab === 'Pending' ? pendingCount : awaitingEscrowCount) === 0;

  return (
    <div data-no-translate="true" style={{ display: 'flex', flexDirection: 'column', gap: 20, flex: 1 }}>
      <div className="pagehead">
        <div>
          <h1>
            {isEng ? 'Incoming commission requests' : 'Yêu cầu đặt vẽ mới'}{' '}
            <span className="muted" style={{ fontSize: 15, fontWeight: 500 }}>
              {pendingCount} {isEng ? 'pending' : 'chờ xử lý'}
            </span>
          </h1>
        </div>
      </div>

      <div className="tabs">
        <button
          type="button"
          className={queueTab === 'Pending' ? 'on' : undefined}
          onClick={() => setQueueTab('Pending')}
        >
          {isEng ? 'Awaiting your response' : 'Chờ bạn phản hồi'}
          <span>{pendingCount}</span>
        </button>
        <button
          type="button"
          className={queueTab === 'AwaitingEscrow' ? 'on' : undefined}
          onClick={() => setQueueTab('AwaitingEscrow')}
        >
          {isEng ? 'Accepted · awaiting escrow' : 'Đã chấp nhận · Chờ ký quỹ'}
          <span>{awaitingEscrowCount}</span>
        </button>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className="box"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            borderColor: feedback.type === 'error' ? '#FDA29B' : '#E9CDCC',
            background: feedback.type === 'error' ? '#FEF3F2' : 'var(--accent-soft)',
            color: feedback.type === 'error' ? '#D92D20' : 'var(--accent)',
          }}
        >
          <span style={{ fontSize: 13.5, fontWeight: 500 }}>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="iconbtn"
            aria-label="Đóng thông báo"
          >
            <X className="ico" />
          </button>
        </div>
      )}

      {loading ? (
        <section className="card panel">
          <div className="empty">
            <LoaderCircle className="ico animate-spin" style={{ width: 28, height: 28, color: 'var(--accent)' }} />
            <b>{isEng ? 'Loading requests…' : 'Đang tải yêu cầu…'}</b>
          </div>
        </section>
      ) : requests.length === 0 ? (
        <section className="card">
          <div className="empty">
            <CheckCircle2 className="ico" style={{ width: 32, height: 32, color: 'var(--accent)' }} />
            <b>{isEng ? 'Your inbox is clear' : 'Không còn yêu cầu nào chờ xử lý'}</b>
            <span>
              {isEng
                ? 'New commission briefs for your studio will appear here.'
                : 'Khi khách gửi đề bài, yêu cầu sẽ xuất hiện trong hàng đợi này.'}
            </span>
            <div className="eb">
              <Link href="/creator/waitlist" className="btn">
                {isEng ? 'View Waitlist' : 'Xem danh sách chờ'}
              </Link>
            </div>
          </div>
        </section>
      ) : (
        <section className="card tcard">
          <div className="thead">
            <div className="r" style={{ flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span className="muted" style={{ fontSize: 13, display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                  <CalendarClock className="ico" />
                  {isEng ? 'Deadline:' : 'Hạn hoàn thành:'}
                </span>
                <div className="cpills">
                  {deadlineOptions.map((option) => (
                    <button
                      key={option.key}
                      type="button"
                      onClick={() => setDeadlineFilter(option.key)}
                      className={deadlineFilter === option.key ? 'on' : ''}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="tools">
                <label htmlFor="priority-sort" className="muted" style={{ fontSize: 13 }}>
                  {isEng ? 'Priority:' : 'Sắp xếp ưu tiên:'}
                </label>
                <select
                  id="priority-sort"
                  value={prioritySort}
                  onChange={(event) => setPrioritySort(event.target.value as PrioritySort)}
                  className="inp"
                  style={{ width: 'auto', height: 34, fontSize: 13 }}
                >
                  {sortOptions.map((option) => (
                    <option key={option.key} value={option.key}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {visibleRequests.length === 0 || !selectedRequest ? (
            <div className="empty">
              <CalendarClock className="ico" style={{ width: 28, height: 28, color: 'var(--accent)' }} />
              <b>
                {tabIsEmpty
                  ? queueTab === 'Pending'
                    ? isEng ? 'No requests awaiting your response' : 'Không có yêu cầu nào đang chờ bạn phản hồi'
                    : isEng ? 'No accepted orders awaiting escrow' : 'Không có đơn nào đang chờ khách ký quỹ'
                  : isEng ? 'No requests match this deadline filter' : 'Không có yêu cầu khớp bộ lọc'}
              </b>
              <span>
                {tabIsEmpty
                  ? isEng
                    ? 'New items will show up here automatically.'
                    : 'Mục mới sẽ tự động xuất hiện ở đây.'
                  : isEng ? 'Try another deadline range.' : 'Thử chọn khoảng hạn giao khác.'}
              </span>
              {!tabIsEmpty && (
                <div className="eb">
                  <button type="button" onClick={() => setDeadlineFilter('all')} className="btn">
                    {isEng ? 'Show all requests' : 'Hiển thị tất cả'}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div
              className="rqpane"
              style={isQueueCollapsed ? { gridTemplateColumns: 'minmax(0,1fr)' } : undefined}
            >
              {!isQueueCollapsed && (
                <div className="rqlist">
                  <div className="rqh" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      {isEng ? 'Request queue' : 'Hàng đợi yêu cầu'} <span>{visibleRequests.length}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsQueueCollapsed(true)}
                      title={isEng ? 'Collapse queue' : 'Thu gọn hàng đợi'}
                      aria-label={isEng ? 'Collapse queue' : 'Thu gọn hàng đợi'}
                      className="iconbtn"
                    >
                      <PanelLeftClose className="ico" />
                    </button>
                  </div>

                  {visibleRequests.map((request) => {
                    const isSelected = selectedRequest.id === request.id;
                    const days = getDaysUntilDeadline(request.deadlineAt);
                    const isUrgent = days !== null && days <= 7;
                    return (
                      <button
                        key={request.id}
                        type="button"
                        onClick={() => {
                          setSelectedId(request.id);
                          setShowNegotiate(false);
                          setRejecting(false);
                        }}
                        className={`rqi${isSelected ? ' on' : ''}`}
                      >
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                          <span className="mono">#{request.id.slice(0, 8).toUpperCase()}</span>
                          {isUrgent && (
                            <span className="flag" style={{ marginLeft: 0 }}>
                              {days <= 0 ? 'Sát hạn' : `Còn ${days} ngày`}
                            </span>
                          )}
                          {request.licenseType === 'Commercial' && (
                            <span className="chipt on sm">Commercial</span>
                          )}
                        </div>
                        <b>{request.title}</b>
                        <small>@{request.clientName || request.clientId.slice(0, 8)}</small>
                        <span className="rqf">
                          <em>{formatMoney(request.totalPrice ?? request.price)}</em>
                          <small>
                            {request.deadlineAt
                              ? `Hạn ${formatDate(request.deadlineAt, isEng)}`
                              : formatUniformDateTime(request.createdAt)}
                          </small>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="rqdet">
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      {isQueueCollapsed && (
                        <button
                          type="button"
                          onClick={() => setIsQueueCollapsed(false)}
                          className="btn sm"
                        >
                          <PanelLeftOpen className="ico" />
                          {isEng ? `Queue (${visibleRequests.length})` : `Hàng đợi (${visibleRequests.length})`}
                        </button>
                      )}
                      <span className="mono" style={{ color: 'var(--accent)', fontSize: 12.5, fontWeight: 600 }}>
                        #{selectedRequest.id.slice(0, 8).toUpperCase()}
                      </span>
                      {selectedDays !== null && selectedDays <= 7 && (
                        <span className="flag" style={{ marginLeft: 0 }}>
                          {selectedDays <= 0
                            ? isEng ? 'Urgent deadline' : 'Sát hạn chót'
                            : isEng ? `Urgent · ${selectedDays}d left` : `Ưu tiên gấp · Còn ${selectedDays} ngày`}
                        </span>
                      )}
                      {selectedRequest.licenseType === 'Commercial' && (
                        <span className="chipt on sm">Commercial</span>
                      )}
                    </div>
                    <h2 style={{ fontSize: 22, margin: '6px 0 4px' }}>{selectedRequest.title}</h2>
                    <div className="muted" style={{ fontSize: 13.5 }}>
                      {isEng ? 'Client:' : 'Khách hàng:'}{' '}
                      <b style={{ color: 'var(--ink)' }}>
                        @{selectedRequest.clientName || selectedRequest.clientId}
                      </b>{' '}
                      · {isEng ? 'Submitted' : 'Đã nộp'} {formatUniformDateTime(selectedRequest.createdAt)}
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                    <span className={`st ${requestStatusBadge.cls}`}>{requestStatusBadge.label}</span>
                    {selectedRequest.isFreestyle && (
                      <span className="st g">
                        {isEng ? 'Client lets you freestyle' : 'Khách để creator tự freestyle'}
                      </span>
                    )}
                  </div>
                </div>

                <div className="lbl">{isEng ? 'Project brief' : 'Mô tả yêu cầu'}</div>
                <div className="rqdesc">
                  <p style={{ whiteSpace: 'pre-wrap' }}>
                    {selectedRequest.description ||
                      (isEng
                        ? 'The client has not added a detailed brief yet.'
                        : 'Khách hàng chưa thêm mô tả chi tiết.')}
                  </p>
                </div>

                {(selectedRequest.referenceImages?.length ?? 0) > 0 && (
                  <>
                    <div className="lbl">
                      {isEng ? 'Reference materials' : 'Tài liệu & Hình ảnh tham khảo'} (
                      {selectedRequest.referenceImages?.length})
                    </div>
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                      {selectedRequest.referenceImages?.map((url, idx) => {
                        const isImg =
                          /\.(png|jpe?g|webp|gif|avif)(\?|$)/i.test(url) ||
                          url.includes('cloudinary.com') ||
                          (url.includes('commissions/references') && !/\.pdf(\?|$)/i.test(url));
                        const isPdf = /\.pdf(\?|$)/i.test(url);
                        const isDrive = url.includes('drive.google.com') || url.includes('docs.google.com');
                        const isPinterest = url.includes('pinterest.com') || url.includes('pin.it');
                        return (
                          <div key={idx} className="aithumb">
                            {isImg ? (
                              <button
                                type="button"
                                onClick={() => setLightboxUrl(url)}
                                className="art md"
                                style={{ border: 0, padding: 0, width: '100%' }}
                                title={isEng ? 'Preview original image' : 'Xem ảnh gốc'}
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={url} alt={`Ref #${idx + 1}`} />
                                <span
                                  style={{
                                    position: 'absolute',
                                    right: 6,
                                    bottom: 6,
                                    background: 'rgba(11,13,18,.65)',
                                    color: '#fff',
                                    borderRadius: 6,
                                    padding: 3,
                                    display: 'grid',
                                    placeItems: 'center',
                                  }}
                                >
                                  <Maximize2 style={{ width: 12, height: 12 }} />
                                </span>
                              </button>
                            ) : (
                              <a
                                href={url}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{
                                  display: 'flex',
                                  flexDirection: 'column',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  aspectRatio: '4/3',
                                  gap: 4,
                                  textAlign: 'center',
                                  padding: 6,
                                }}
                              >
                                {isPdf ? (
                                  <FileText className="ico" style={{ color: 'var(--accent)' }} />
                                ) : (
                                  <ExternalLink className="ico" style={{ color: 'var(--accent)' }} />
                                )}
                                <small style={{ marginTop: 0, fontWeight: 600, color: 'var(--ink)' }}>
                                  {isPdf ? 'PDF' : isDrive ? 'Drive' : isPinterest ? 'Pinterest' : 'Liên kết'}
                                </small>
                              </a>
                            )}
                            <small>Tham khảo #{idx + 1}</small>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}

                {(selectedRequest.aiReferenceImages?.length ?? 0) > 0 && (
                  <>
                    <div className="lbl">
                      {isEng ? 'AI layout suggestions' : 'AI gợi ý bố cục'} (
                      {selectedRequest.aiReferenceImages?.length})
                    </div>
                    {selectedRequest.layoutHint && (
                      <p className="muted" style={{ fontSize: 12.5, margin: '0 0 8px' }}>
                        {isEng ? 'Client layout hint:' : 'Gợi ý bố cục của khách:'}{' '}
                        <i>{selectedRequest.layoutHint}</i>
                      </p>
                    )}
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                      {selectedRequest.aiReferenceImages?.map((img, idx) => (
                        <div key={idx} className="aithumb">
                          <button
                            type="button"
                            onClick={() => setLightboxUrl(img.url)}
                            className="art md"
                            style={{ border: 0, padding: 0, width: '100%' }}
                            title={isEng ? 'Preview AI sketch' : 'Xem ảnh phác thảo AI'}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={img.url} alt={`AI #${idx + 1}`} />
                          </button>
                          <small>{isEng ? img.labelEn : img.labelVi}</small>
                        </div>
                      ))}
                    </div>
                  </>
                )}

                <div className="rqmeta">
                  <div>
                    <small>{isEng ? 'Proposed budget' : 'Ngân sách đề xuất'}</small>
                    <b>{formatMoney(total)}</b>
                  </div>
                  <div>
                    <small>{isEng ? 'Delivery target' : 'Hạn bàn giao dự kiến'}</small>
                    <b>
                      {formatDate(selectedRequest.deadlineAt, isEng)}
                      {selectedDays !== null && (
                        <span className="muted" style={{ fontWeight: 500 }}>
                          {' '}
                          (còn {selectedDays} ngày)
                        </span>
                      )}
                    </b>
                  </div>
                  <div>
                    <small>{isEng ? 'Milestones' : 'Các cột mốc'}</small>
                    <b>
                      {activeDetail?.milestones?.length ?? 0} {isEng ? 'proposed' : 'mốc'}
                    </b>
                  </div>
                </div>

                {!isPendingResponse ? (
                  <div className="box soft" style={{ marginTop: 18, fontSize: 13.5 }}>
                    <b>{requestStatusBadge.label}</b>
                    <p style={{ margin: '4px 0 0' }}>
                      {isAwaitingEscrow(selectedRequest)
                        ? isEng
                          ? 'You already accepted this request. The workroom opens automatically once the client deposits escrow — no action needed from you right now.'
                          : 'Bạn đã chấp nhận yêu cầu này. Phòng làm việc sẽ tự mở khi khách hàng hoàn tất ký quỹ — hiện chưa cần bạn thao tác gì thêm.'
                        : isEng
                          ? 'This request has already been responded to.'
                          : 'Yêu cầu này đã được phản hồi, không thể thao tác lại.'}
                    </p>
                  </div>
                ) : (
                  <>
                {showNegotiate && (
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      const price = Number(counterOffer);
                      if (!Number.isFinite(price) || price <= 0) {
                        setFeedback({
                          type: 'error',
                          text: isEng ? 'Please enter a valid positive price.' : 'Vui lòng nhập mức giá hợp lệ (> 0).',
                        });
                        return;
                      }
                      if (price < minNegotiatePrice) {
                        setFeedback({
                          type: 'error',
                          text: isEng
                            ? `Counter-offer must be at least ${formatMoney(minNegotiatePrice)} so milestones and discounts remain valid.`
                            : `Giá đề xuất tối thiểu phải từ ${formatMoney(minNegotiatePrice)} để không làm âm cột mốc cuối hoặc mã giảm giá.`,
                        });
                        return;
                      }
                      const note = negotiateNote.trim() || undefined;
                      const baseTotal = total ?? 0;
                      if (baseTotal > 0 && (price < baseTotal * 0.5 || price > baseTotal * 2)) {
                        setPendingConfirmOffer({ price, note });
                        return;
                      }
                      setPendingConfirmOffer(null);
                      void respond({
                        action: 'Negotiate',
                        negotiatePrice: price,
                        negotiateNote: note,
                      });
                    }}
                    className="box soft"
                    style={{ marginTop: 18, display: 'flex', flexDirection: 'column', gap: 10 }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}>
                      <label htmlFor="counter-offer" className="flabel">
                        {isEng ? 'Send a counter-offer' : 'Gửi đề xuất lại giá'}
                      </label>
                      {minNegotiatePrice > 1 && (
                        <span className="muted" style={{ fontSize: 12 }}>
                          {isEng ? 'Minimum:' : 'Tối thiểu:'} {formatMoney(minNegotiatePrice)}
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <div className="unit" style={{ flex: 1, minWidth: 200 }}>
                        <input
                          id="counter-offer"
                          type="text"
                          inputMode="numeric"
                          required
                          value={
                            counterOffer
                              ? new Intl.NumberFormat('vi-VN').format(Number(counterOffer))
                              : ''
                          }
                          onChange={(event) => {
                            const digits = event.target.value.replace(/\D/g, '');
                            setCounterOffer(digits);
                            setPendingConfirmOffer(null);
                          }}
                          placeholder={isEng ? 'Proposed price (VND)' : 'Nhập giá đề xuất (VD: 350.000)'}
                          className="inp"
                        />
                        <span>₫</span>
                      </div>
                      <button type="submit" disabled={submitting} className="btn primary">
                        <Send className="ico" />
                        {isEng ? 'Send offer' : 'Gửi đề xuất'}
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={negotiateNote}
                      onChange={(event) => setNegotiateNote(event.target.value)}
                      placeholder={
                        isEng
                          ? 'Note for client (e.g. Complex background / commercial usage)'
                          : 'Ghi chú cho khách hàng (VD: Chi tiết nền phức tạp, thêm phụ phí bản quyền…)'
                      }
                      className="inp"
                    />
                    {pendingConfirmOffer && (
                      <div className="box" style={{ borderColor: '#FEC84B', background: '#FFFAEB', fontSize: 13 }}>
                        <p style={{ margin: '0 0 8px', fontWeight: 600, color: '#B54708' }}>
                          {isEng
                            ? `Your counter-offer (${formatMoney(pendingConfirmOffer.price)}) differs sharply from the original budget (${formatMoney(total)}). Are you sure you want to send it?`
                            : `Giá đề xuất (${formatMoney(pendingConfirmOffer.price)}) chênh lệch lớn so với giá ban đầu (${formatMoney(total)}). Bạn chắc chắn muốn gửi?`}
                        </p>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => {
                              const offer = pendingConfirmOffer;
                              setPendingConfirmOffer(null);
                              void respond({
                                action: 'Negotiate',
                                negotiatePrice: offer.price,
                                negotiateNote: offer.note,
                              });
                            }}
                            className="btn sm primary"
                          >
                            {isEng ? 'Confirm & send' : 'Xác nhận gửi đề xuất'}
                          </button>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => setPendingConfirmOffer(null)}
                            className="btn sm"
                          >
                            {isEng ? 'Edit price' : 'Sửa lại'}
                          </button>
                        </div>
                      </div>
                    )}
                  </form>
                )}

                {rejecting && (
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      void respond({ action: 'Reject', rejectReason: rejectReason.trim() || undefined });
                    }}
                    className="box soft"
                    style={{ marginTop: 18, borderColor: '#FDA29B', background: '#FEF3F2' }}
                  >
                    <label htmlFor="decline-reason" className="flabel" style={{ color: '#D92D20' }}>
                      {isEng ? 'Reason for declining' : 'Lý do từ chối'}{' '}
                      <span className="muted" style={{ fontWeight: 400 }}>
                        {isEng ? '(optional)' : '(không bắt buộc)'}
                      </span>
                    </label>
                    <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                      <input
                        id="decline-reason"
                        value={rejectReason}
                        onChange={(event) => setRejectReason(event.target.value)}
                        placeholder={isEng ? 'e.g. My current queue is full' : 'VD: Lịch vẽ hiện tại đã kín'}
                        className="inp"
                        style={{ flex: 1, minWidth: 200 }}
                      />
                      <button type="submit" disabled={submitting} className="btn dangerfill">
                        {isEng ? 'Confirm decline' : 'Xác nhận từ chối'}
                      </button>
                    </div>
                  </form>
                )}

                <div className="rqact">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void respond({ action: 'Accept' })}
                    className="btn primary"
                  >
                    <CheckCircle2 className="ico" />
                    {submitting
                      ? isEng ? 'Updating…' : 'Đang cập nhật…'
                      : isEng ? 'Accept & await escrow' : 'Chấp nhận & chờ ký quỹ'}
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setShowNegotiate(!showNegotiate);
                      setRejecting(false);
                      setCounterOffer(String(total ?? ''));
                    }}
                    className="btn"
                  >
                    {isEng ? 'Counter-offer' : 'Đề xuất lại giá'}
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setRejecting(!rejecting);
                      setShowNegotiate(false);
                    }}
                    className="btn ghost danger"
                  >
                    {isEng ? 'Decline' : 'Từ chối'}
                  </button>
                </div>
                  </>
                )}
              </div>
            </div>
          )}
        </section>
      )}
      <ReferenceLightboxModal url={lightboxUrl} onClose={() => setLightboxUrl(null)} />
    </div>
  );
}
