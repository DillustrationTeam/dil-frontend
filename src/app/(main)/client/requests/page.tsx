'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { useLanguage } from '@/context/language-context';
import { formatUniformDate } from '@/lib/date-utils';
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

function fmtVnd(value?: number, isEng = false) {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(value ?? 0))} ${isEng ? 'VND' : '₫'}`;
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
  const isEng = lang === 'ENG';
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
      toast.error(isEng ? 'Unable to load sent requests.' : 'Không thể tải danh sách yêu cầu đã gửi.');
    } finally {
      setLoading(false);
    }
  }, [isEng]);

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
          isEng ? 'Offer accepted · proceeding to escrow' : 'Đã chấp nhận giá · chuyển tới ký quỹ',
        );
        router.push(`/payment/checkout/${id}`);
      } else {
        toast.success(isEng ? 'Price offer declined' : 'Đã từ chối đề xuất giá');
      }
    } catch {
      toast.error(isEng ? 'Unable to respond to price offer.' : 'Không thể phản hồi đề xuất giá.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setBusyId(cancelTarget.id);
    try {
      const updated = await commissionService.cancelWithPolicy(cancelTarget.id, {
        cancellationReason: isEng
          ? 'Client withdrew the commission request'
          : 'Khách hàng rút lại yêu cầu đặt vẽ',
      });
      setRequests((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
      toast.success(isEng ? 'Request cancelled' : 'Đã hủy yêu cầu');
      setCancelTarget(null);
    } catch {
      toast.error(isEng ? 'Unable to cancel this request.' : 'Không thể hủy yêu cầu này.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div data-no-translate="true" style={{ display: 'contents' }}>
      <div className="pagehead">
        <div>
          <h1>
            {isEng ? 'Sent Commission Requests' : 'Yêu cầu đặt vẽ đã gửi'}{' '}
            <span className="muted" style={{ fontWeight: 500 }}>
              ({requests.length})
            </span>
          </h1>
        </div>
        <div className="tools">
          <Link className="btn primary" href="/creators">
            {isEng ? '+ New Commission' : '+ Đặt vẽ mới'}
          </Link>
        </div>
      </div>

      <section className="card tcard">
        <div className="thead">
          <div className="tabs">
            {(
              [
                ['All', isEng ? 'All' : 'Tất cả'],
                ['PendingAcceptance', isEng ? 'Pending Response' : 'Chờ phản hồi'],
                ['Negotiating', isEng ? 'Price Offer' : 'Đề xuất giá'],
                ['AwaitingEscrow', isEng ? 'Awaiting Escrow' : 'Chờ ký quỹ'],
                ['Cancelled', isEng ? 'Cancelled' : 'Đã hủy'],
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
            <b>{isEng ? 'Loading requests…' : 'Đang tải yêu cầu…'}</b>
          </div>
        ) : filtered.length > 0 ? (
          <div className="rows">
            {filtered.map((q) => {
              const awaiting = isAwaitingEscrow(q);
              const statusBadge =
                q.status === 'PendingAcceptance' ? (
                  <span className="st n">{isEng ? 'Pending Response' : 'Chờ phản hồi'}</span>
                ) : q.status === 'Negotiating' ? (
                  <span className="st o">{isEng ? 'Price Offer' : 'Đề xuất giá'}</span>
                ) : awaiting ? (
                  <span className="st b">{isEng ? 'Awaiting Escrow' : 'Chờ ký quỹ'}</span>
                ) : (
                  <span className="st n">{isEng ? 'Cancelled' : 'Đã hủy'}</span>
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
                        {q.creatorName || (isEng ? 'Artist' : 'Họa sĩ')} ·{' '}
                        <span className="mono">REQ-{q.id.slice(0, 6).toUpperCase()}</span> ·{' '}
                        {isEng ? 'sent' : 'gửi'} {formatUniformDate(q.createdAt)} ·{' '}
                        {isEng ? 'budget' : 'ngân sách'} {fmtVnd(priceVal, isEng)}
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
                        {isEng ? 'Cancel Request' : 'Hủy yêu cầu'}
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
                          {isEng ? 'Decline' : 'Từ chối'}
                        </button>
                        <button
                          type="button"
                          className="btn sm primary"
                          disabled={busyId === q.id}
                          onClick={() => void handleCounteroffer(q.id, true)}
                        >
                          {isEng ? 'Accept Offer' : 'Chấp nhận giá'}
                        </button>
                      </>
                    )}
                    {awaiting && (
                      <Link className="btn sm primary" href={`/payment/checkout/${q.id}`}>
                        {isEng ? 'Fund Escrow' : 'Ký quỹ'}{' '}
                        {fmtVnd(q.nextEscrowDepositAmount ?? priceVal, isEng)}
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="empty">
            <b>
              {isEng ? 'You have not sent any commission requests yet' : 'Bạn chưa gửi yêu cầu đặt vẽ nào'}
            </b>
            <span>
              {isEng
                ? 'Explore artists to send your first commission request.'
                : 'Khám phá họa sĩ để gửi yêu cầu đặt vẽ đầu tiên.'}
            </span>
            <div className="eb">
              <Link className="btn primary" href="/creators">
                {isEng ? 'Explore Artists' : 'Khám phá họa sĩ'}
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
            <div className="mhd">
              <div>
                <h3>
                  {isEng ? `Cancel request ${cancelTarget.title}?` : `Hủy yêu cầu ${cancelTarget.title}?`}
                </h3>
                <p className="muted" style={{ fontSize: 13 }}>
                  {isEng
                    ? 'The artist will be notified that the request was cancelled.'
                    : 'Họa sĩ sẽ nhận thông báo yêu cầu đã bị hủy.'}
                </p>
              </div>
              <button type="button" className="iconbtn" onClick={() => setCancelTarget(null)}>
                ✕
              </button>
            </div>
            <div className="mft">
              <button type="button" className="btn" onClick={() => setCancelTarget(null)}>
                {isEng ? 'Keep Request' : 'Giữ lại'}
              </button>
              <button
                type="button"
                className="btn danger"
                disabled={busyId === cancelTarget.id}
                onClick={() => void handleConfirmCancel()}
              >
                {busyId === cancelTarget.id
                  ? isEng
                    ? 'Cancelling…'
                    : 'Đang hủy…'
                  : isEng
                    ? 'Cancel Request'
                    : 'Hủy yêu cầu'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
