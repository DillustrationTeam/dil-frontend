'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { formatUniformDate } from '@/lib/date-utils';
import { useLanguage } from '@/context/language-context';
import { commissionService } from '@/services/commission.service';
import type { Commission } from '@/types/commission.types';

type RequestFilter = 'All' | 'PendingAcceptance' | 'Negotiating' | 'AwaitingEscrow' | 'Cancelled';

const isAwaitingEscrow = (item: Commission) =>
  item.status === 'InProgress' &&
  item.escrowStatus === 'Pending' &&
  !(item.disbursedAmount && item.disbursedAmount > 0);

const isSentRequestItem = (item: Commission) => {
  const hasDisputeOrEscrow = Boolean(
    item.dispute || (item.escrowHeldAmount && item.escrowHeldAmount > 0),
  );
  return (
    item.status === 'PendingAcceptance' ||
    item.status === 'Negotiating' ||
    isAwaitingEscrow(item) ||
    (item.status === 'Cancelled' && !hasDisputeOrEscrow)
  );
};

function fmtVnd(value?: number) {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(value ?? 0))} ₫`;
}

function initialsOf(name?: string | null) {
  return (
    (name || 'DL')
      .trim()
      .split(/\s+/)
      .map((w) => w[0] || '')
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'DL'
  );
}

export default function ClientRequestsPage() {
  const router = useRouter();
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [requests, setRequests] = useState<Commission[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<RequestFilter>('All');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Commission | null>(null);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    try {
      const items = await commissionService.getByClient();
      setRequests(
        items
          .filter(isSentRequestItem)
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
      );
    } catch {
      toast.error(isVie ? 'Không thể tải danh sách yêu cầu đã gửi.' : 'Failed to load sent requests.');
    } finally {
      setLoading(false);
    }
  }, [isVie]);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const countOf = (k: RequestFilter) =>
    requests.filter((q) =>
      k === 'All' ? true : k === 'AwaitingEscrow' ? isAwaitingEscrow(q) : q.status === k,
    ).length;

  const filtered = useMemo(
    () =>
      requests.filter((q) =>
        tab === 'All' ? true : tab === 'AwaitingEscrow' ? isAwaitingEscrow(q) : q.status === tab,
      ),
    [requests, tab],
  );

  const handleCounteroffer = async (id: string, accept: boolean) => {
    setBusyId(id);
    try {
      const updated = await commissionService.respondToCounteroffer(id, accept);
      setRequests((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
      if (accept) {
        toast.success(
          isVie ? 'Đã chấp nhận giá · chuyển tới ký quỹ' : 'Offer accepted · redirecting to escrow',
        );
        router.push(`/payment/checkout/${id}`);
      } else {
        toast.success(isVie ? 'Đã từ chối đề xuất giá' : 'Counter-offer declined');
      }
    } catch {
      toast.error(
        isVie ? 'Không thể phản hồi đề xuất giá.' : 'Failed to respond to counter-offer.',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setBusyId(cancelTarget.id);
    try {
      const updated = await commissionService.cancelWithPolicy(cancelTarget.id, {
        cancellationReason: isVie
          ? 'Khách hàng rút lại yêu cầu đặt vẽ'
          : 'Client withdrew commission request',
      });
      setRequests((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
      toast.success(isVie ? 'Đã hủy yêu cầu' : 'Request cancelled');
      setCancelTarget(null);
    } catch {
      toast.error(isVie ? 'Không thể hủy yêu cầu này.' : 'Unable to cancel this request.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>
            {isVie ? 'Yêu cầu đặt vẽ đã gửi' : 'Sent Commission Requests'}{' '}
            <span className="muted" style={{ fontWeight: 500 }}>
              ({requests.length})
            </span>
          </h1>
        </div>
        <div className="tools">
          <Link className="btn primary" href="/creators">
            {isVie ? '+ Đặt vẽ mới' : '+ New Request'}
          </Link>
        </div>
      </div>

      <section className="card tcard">
        <div className="thead">
          <div className="tabs">
            {(
              [
                ['All', isVie ? 'Tất cả' : 'All'],
                ['PendingAcceptance', isVie ? 'Chờ phản hồi' : 'Pending'],
                ['Negotiating', isVie ? 'Đề xuất giá' : 'Counter-offer'],
                ['AwaitingEscrow', isVie ? 'Chờ ký quỹ' : 'Awaiting Escrow'],
                ['Cancelled', isVie ? 'Đã hủy' : 'Cancelled'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                className={tab === k ? 'on' : undefined}
                onClick={() => setTab(k)}
              >
                {label}
                <span>{countOf(k)}</span>
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="empty sm">
            <b>{isVie ? 'Đang tải yêu cầu…' : 'Loading requests…'}</b>
          </div>
        ) : filtered.length > 0 ? (
          <div className="rows">
            {filtered.map((q) => {
              const awaiting = isAwaitingEscrow(q);
              const statusBadge =
                q.status === 'PendingAcceptance' ? (
                  <span className="st n">{isVie ? 'Chờ phản hồi' : 'Pending'}</span>
                ) : q.status === 'Negotiating' ? (
                  <span className="st o">{isVie ? 'Đề xuất giá' : 'Counter-offer'}</span>
                ) : awaiting ? (
                  <span className="st b">{isVie ? 'Chờ ký quỹ' : 'Awaiting Escrow'}</span>
                ) : (
                  <span className="st n">{isVie ? 'Đã hủy' : 'Cancelled'}</span>
                );
              const priceVal = q.finalPrice ?? q.totalPrice ?? q.price ?? 0;

              return (
                <div
                  className="tg"
                  key={q.id}
                  style={{ padding: '16px 20px', borderTop: '1px solid var(--line)' }}
                >
                  <div style={{ display: 'flex', gap: 12, alignItems: 'center', minWidth: 0 }}>
                    <span
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: '50%',
                        background: 'var(--accent)',
                        color: '#fff',
                        display: 'grid',
                        placeItems: 'center',
                        fontSize: 12,
                        fontWeight: 600,
                        flexShrink: 0,
                      }}
                    >
                      {initialsOf(q.creatorName)}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <b>{q.title}</b>
                      <small>
                        {q.creatorName || (isVie ? 'Họa sĩ' : 'Creator')} ·{' '}
                        <span className="mono">REQ-{q.id.slice(0, 6).toUpperCase()}</span> ·{' '}
                        {isVie ? 'gửi' : 'sent'} {formatUniformDate(q.createdAt)} ·{' '}
                        {isVie ? 'ngân sách' : 'budget'} {fmtVnd(priceVal)}
                      </small>
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      gap: 8,
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      justifyContent: 'flex-end',
                    }}
                  >
                    {statusBadge}
                    {q.status === 'PendingAcceptance' && (
                      <button
                        type="button"
                        className="btn sm danger"
                        disabled={busyId === q.id}
                        onClick={() => setCancelTarget(q)}
                      >
                        {isVie ? 'Hủy yêu cầu' : 'Cancel'}
                      </button>
                    )}
                    {q.status === 'Negotiating' && (
                      <>
                        <button
                          type="button"
                          className="btn sm"
                          disabled={busyId === q.id}
                          onClick={() => void handleCounteroffer(q.id, false)}
                        >
                          {isVie ? 'Từ chối' : 'Decline'}
                        </button>
                        <button
                          type="button"
                          className="btn sm primary"
                          disabled={busyId === q.id}
                          onClick={() => void handleCounteroffer(q.id, true)}
                        >
                          {isVie ? 'Chấp nhận giá' : 'Accept Offer'}
                        </button>
                      </>
                    )}
                    {awaiting && (
                      <Link className="btn sm primary" href={`/payment/checkout/${q.id}`}>
                        {isVie ? 'Ký quỹ' : 'Pay Escrow'} {fmtVnd(q.nextEscrowDepositAmount ?? priceVal)}
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="empty">
            <b>{isVie ? 'Bạn chưa gửi yêu cầu đặt vẽ nào' : 'No sent requests yet'}</b>
            <span>
              {isVie
                ? 'Khám phá họa sĩ để gửi yêu cầu đặt vẽ đầu tiên.'
                : 'Explore creators to send your first commission request.'}
            </span>
            <div className="eb">
              <Link className="btn primary" href="/creators">
                {isVie ? 'Khám phá họa sĩ' : 'Explore Creators'}
              </Link>
            </div>
          </div>
        )}
      </section>

      {cancelTarget && (
        <div
          className="mbg open"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCancelTarget(null);
          }}
        >
          <div className="modal" role="dialog" aria-modal="true">
            <div className="mh" style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <h3>
                  {isVie ? `Hủy yêu cầu ${cancelTarget.title}?` : `Cancel request ${cancelTarget.title}?`}
                </h3>
                <p className="muted" style={{ fontSize: 13 }}>
                  {isVie
                    ? 'Họa sĩ sẽ nhận thông báo yêu cầu đã bị hủy.'
                    : 'The creator will be notified that the request was cancelled.'}
                </p>
              </div>
              <button type="button" className="iconbtn" onClick={() => setCancelTarget(null)}>
                ✕
              </button>
            </div>
            <div className="mf">
              <button type="button" className="btn" onClick={() => setCancelTarget(null)}>
                {isVie ? 'Giữ lại' : 'Keep'}
              </button>
              <button
                type="button"
                className="btn danger"
                disabled={busyId === cancelTarget.id}
                onClick={() => void handleConfirmCancel()}
              >
                {busyId === cancelTarget.id
                  ? isVie
                    ? 'Đang hủy…'
                    : 'Cancelling…'
                  : isVie
                    ? 'Hủy yêu cầu'
                    : 'Cancel Request'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
