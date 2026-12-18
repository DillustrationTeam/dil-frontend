'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, CircleDollarSign, CreditCard, ListChecks, LoaderCircle, Send, Wallet } from 'lucide-react';
import { useLanguage } from '@/context/language-context';
import { commissionService } from '@/services/commission.service';
import { RevenueChart, paymentService, walletService } from '@/features/payment';
import { creatorProfileService } from '@/features/creator-studio/services/creator-profile.service';
import { Commission, CommissionStatus } from '@/types/commission.types';
import { formatUniformDate } from '@/lib/date-utils';

const money = (value?: number, isEng = false) =>
  `${Math.round(value ?? 0).toLocaleString('vi-VN')} ${isEng ? 'VND' : '₫'}`;

function useDashboardResource<T>(load: () => Promise<T>, failure: string) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void (async () => {
      await Promise.resolve();
      if (!active) return;
      setLoading(true);
      setError(null);
      setData(null);
      try {
        const result = await load();
        if (active) setData(result);
      } catch {
        if (active) setError(failure);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [load, failure, attempt]);
  return { data, loading, error, retry: () => setAttempt((value) => value + 1) };
}

function LoadError({ message, retry, isEng }: { message: string; retry: () => void; isEng: boolean }) {
  return (
    <div role="alert" style={{ marginTop: 8, fontSize: 12.5, color: '#D92D20' }}>
      <span>{message} </span>
      <button type="button" onClick={retry} className="lnk" style={{ border: 0, background: 'none', padding: 0 }}>
        {isEng ? 'Retry' : 'Thử lại'}
      </button>
    </div>
  );
}

const STATUS_BADGE_VI: Record<string, [string, string]> = {
  PendingAcceptance: ['Chờ chấp nhận', 'o'],
  Negotiating: ['Đang thương lượng', 'o'],
  InProgress: ['Đang thực hiện', 'b'],
  SubmittedFinal: ['Đã nộp bản cuối', 'o'],
  Delivered: ['Đã bàn giao', 'g'],
  Completed: ['Hoàn tất', 'g'],
  Disputed: ['Đang tranh chấp', 'r'],
  Cancelled: ['Đã hủy', 'n'],
};

const STATUS_BADGE_EN: Record<string, [string, string]> = {
  PendingAcceptance: ['Pending Acceptance', 'o'],
  Negotiating: ['Negotiating', 'o'],
  InProgress: ['In Progress', 'b'],
  SubmittedFinal: ['Final Submitted', 'o'],
  Delivered: ['Delivered', 'g'],
  Completed: ['Completed', 'g'],
  Disputed: ['Disputed', 'r'],
  Cancelled: ['Cancelled', 'n'],
};

const emptyCommissions: Commission[] = [];
const loadBalance = () => walletService.getOverview().then((value) => value.wallet.balance);
const loadProfile = () => creatorProfileService.getMyProfile();
const loadCommissions = () => commissionService.getByCreator();
const loadRequests = () => commissionService.getCreatorRequests();

export function CreatorDashboardScreen() {
  const { lang } = useLanguage();
  const isEng = lang === 'ENG';
  const STATUS_BADGE = isEng ? STATUS_BADGE_EN : STATUS_BADGE_VI;
  const [range, setRange] = useState(30);
  const [showAll, setShowAll] = useState(false);

  const loadRevenue = useCallback(async () => {
    const to = new Date().toISOString().slice(0, 10);
    const from = new Date(Date.now() - range * 86400000).toISOString().slice(0, 10);
    const [summary, points, sources] = await Promise.all([
      paymentService.summary(from, to),
      paymentService.timeseries(from, to, range > 60 ? 'month' : 'day'),
      paymentService.breakdown(from, to),
    ]);
    return { net: summary.netAmount, points, sources };
  }, [range]);

  const revenueState = useDashboardResource(
    loadRevenue,
    isEng ? 'Unable to load revenue.' : 'Không tải được doanh thu.',
  );
  const balanceState = useDashboardResource(
    loadBalance,
    isEng ? 'Unable to load wallet balance.' : 'Không tải được số dư ví.',
  );
  const profileState = useDashboardResource(
    loadProfile,
    isEng ? 'Unable to load slot count.' : 'Không tải được số lượt.',
  );
  const ordersState = useDashboardResource(
    loadCommissions,
    isEng ? 'Unable to load orders.' : 'Không tải được danh sách đơn hàng.',
  );
  const requestsState = useDashboardResource(
    loadRequests,
    isEng ? 'Unable to load commission requests.' : 'Không tải được yêu cầu đặt vẽ.',
  );

  const revenue = revenueState.data;
  const balance = balanceState.data;
  const profile = profileState.data;
  const commissions = ordersState.data ?? emptyCommissions;
  const requests = requestsState.data ?? [];
  const loading = ordersState.loading;
  const error = ordersState.error;
  const [statusFilter, setStatusFilter] = useState<CommissionStatus | 'All'>('All');

  const workrooms = useMemo(
    () => commissions.filter((item) => !['PendingAcceptance', 'Negotiating'].includes(item.status)),
    [commissions],
  );
  const visibleWorkrooms = useMemo(
    () => (statusFilter === 'All' ? workrooms : workrooms.filter((item) => item.status === statusFilter)),
    [workrooms, statusFilter],
  );
  const counteroffers = useMemo(
    () => commissions.filter((item) => item.status === 'Negotiating'),
    [commissions],
  );
  const metrics = useMemo(
    () => ({
      active: commissions.filter(
        (commission) => commission.status === 'InProgress' && commission.escrowStatus !== 'Pending',
      ).length,
      escrow: commissions.reduce((total, commission) => total + (commission.escrowHeldAmount ?? 0), 0),
    }),
    [commissions],
  );

  const totalSourceNet = Math.max(
    1,
    (revenue?.sources ?? []).reduce((acc, s) => acc + Math.max(0, s.netAmount), 0),
  );

  const slotsTotal = profile?.availableSlots ?? 0;
  const slotsAvailable = profile?.availableSlots ?? 0;

  return (
    <div data-no-translate="true" style={{ display: 'contents' }}>
      <div className="pagehead">
        <div>
          <h1>{isEng ? 'Studio Overview' : 'Tổng quan xưởng vẽ'}</h1>
        </div>
        <div className="tools">
          <Link href="/creator/profile/edit" className="btn">
            {isEng ? 'Creator Profile' : 'Hồ sơ họa sĩ'}
          </Link>
          <Link href="/creator/services" className="btn">
            {isEng ? 'Rate Card & Services' : 'Bảng giá & Dịch vụ'}
          </Link>
          <Link href="/creator/requests" className="btn primary">
            {isEng ? 'View New Requests' : 'Xem yêu cầu mới'}
          </Link>
        </div>
      </div>

      {/* 4 KPI cards (2x2 grid) */}
      <div className="stats" style={{ gridTemplateColumns: 'repeat(2,minmax(0,1fr))' }}>
        <div className="card stat">
          <div className="l" style={{ justifyContent: 'space-between' }}>
            <span>{isEng ? `Net income · ${range} days` : `Thu nhập ròng · ${range} ngày`}</span>
            <span style={{ color: 'var(--accent)' }}>
              <CircleDollarSign className="ico" />
            </span>
          </div>
          <div className="v">{revenue ? money(revenue.net, isEng) : '—'}</div>
          {revenueState.error && <LoadError message={revenueState.error} retry={revenueState.retry} isEng={isEng} />}
        </div>

        <div className="card stat">
          <div className="l" style={{ justifyContent: 'space-between' }}>
            <span>{isEng ? 'Held in escrow' : 'Đang giữ trong ký quỹ'}</span>
            <span style={{ color: 'var(--accent)' }}>
              <Wallet className="ico" />
            </span>
          </div>
          <div className="v">{loading || error ? '—' : money(metrics.escrow, isEng)}</div>
          {error && <LoadError message={error} retry={ordersState.retry} isEng={isEng} />}
        </div>

        <div className="card stat">
          <div className="l" style={{ justifyContent: 'space-between' }}>
            <span>{isEng ? 'Available wallet balance' : 'Số dư ví khả dụng'}</span>
            <span style={{ color: 'var(--accent)' }}>
              <CreditCard className="ico" />
            </span>
          </div>
          <div className="v">{balance === null ? '—' : money(balance, isEng)}</div>
          {balanceState.error && <LoadError message={balanceState.error} retry={balanceState.retry} isEng={isEng} />}
          <div className="s">
            <Link href="/payout" className="lnk">
              {isEng ? 'Withdraw →' : 'Rút tiền →'}
            </Link>
          </div>
        </div>

        <div className="card stat">
          <div className="l" style={{ justifyContent: 'space-between' }}>
            <span>{isEng ? 'Available commission slots' : 'Lượt nhận đơn còn trống'}</span>
            <span style={{ color: 'var(--accent)' }}>
              <ListChecks className="ico" />
            </span>
          </div>
          <div className="v">
            {profile ? (
              <>
                {slotsAvailable}{' '}
                <small style={{ fontSize: 14, fontWeight: 500, color: 'var(--muted)' }}>
                  / {slotsTotal} {isEng ? 'open slots' : 'lượt nhận đơn'}
                </small>
              </>
            ) : (
              '—'
            )}
          </div>
          {profileState.error && <LoadError message={profileState.error} retry={profileState.retry} isEng={isEng} />}
          <div className="s">
            <Link href="/creator/services" className="lnk">
              {isEng ? 'Adjust slot limits →' : 'Điều chỉnh số lượt →'}
            </Link>
          </div>
        </div>
      </div>

      {/* Revenue chart + Source breakdown */}
      <div className="cols2">
        <section className="card panel">
          <h3>{isEng ? 'Revenue Trend Over Time' : 'Biến động doanh thu theo thời gian'}</h3>
          <p className="muted" style={{ margin: '4px 0 12px', fontSize: 13 }}>
            {isEng
              ? 'Net income · hover data points for details'
              : 'Thu nhập ròng · rê chuột lên điểm để xem chi tiết'}
          </p>
          <div className="cpills">
            {[7, 30, 90].map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setRange(days)}
                aria-pressed={range === days}
                className={range === days ? 'on' : ''}
              >
                {days} {isEng ? 'days' : 'ngày'}
              </button>
            ))}
          </div>
          <div style={{ marginTop: 14 }}>
            {revenueState.error ? (
              <LoadError message={revenueState.error} retry={revenueState.retry} isEng={isEng} />
            ) : revenue ? (
              <RevenueChart points={revenue.points} />
            ) : (
              <p className="muted" style={{ padding: '40px 0', textAlign: 'center' }}>
                {isEng ? 'Loading revenue…' : 'Đang tải doanh thu…'}
              </p>
            )}
          </div>
        </section>

        <section className="card panel">
          <h3>{isEng ? 'Revenue Structure' : 'Cơ cấu nguồn thu'}</h3>
          <div className="rsrc">
            {revenue?.sources.map((source) => {
              const label =
                source.label === 'Commission'
                  ? isEng
                    ? 'Commission Orders'
                    : 'Đơn đặt vẽ'
                  : source.label === 'Auction'
                    ? isEng
                      ? 'Auctions'
                      : 'Đấu giá'
                    : source.label;
              const pct = Math.min(100, Math.round((Math.max(0, source.netAmount) / totalSourceNet) * 100));
              return (
                <div key={source.key} className="box">
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                    <b>{label}</b>
                    <span className="muted">
                      {source.orderCount} {isEng ? 'orders' : 'đơn'}
                    </span>
                  </div>
                  <div className="rv">{money(source.netAmount, isEng)}</div>
                  <div className="muted" style={{ fontSize: 12.5 }}>
                    {isEng ? 'Gross Revenue:' : 'Doanh thu gộp:'} {money(source.grossAmount, isEng)}
                  </div>
                  <div className="bar">
                    <i style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
            {revenue && revenue.sources.length === 0 && (
              <div className="muted" style={{ fontSize: 13, padding: '20px 0' }}>
                {isEng ? 'No revenue in this period.' : 'Chưa có nguồn thu trong kỳ.'}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Latest incoming requests */}
      <section className="card panel">
        <div className="sechd">
          <h3>{isEng ? 'Latest Commission Requests' : 'Yêu cầu đặt vẽ mới nhất'}</h3>
          <Link href="/creator/requests" className="lnk">
            {isEng ? 'View all' : 'Xem tất cả'}
            {!requestsState.loading && !requestsState.error ? ` (${requests.length})` : ''} →
          </Link>
        </div>

        {requestsState.loading && (
          <p className="muted" style={{ padding: '24px 0', textAlign: 'center' }}>
            {isEng ? 'Loading requests…' : 'Đang tải yêu cầu…'}
          </p>
        )}
        {requestsState.error && <LoadError message={requestsState.error} retry={requestsState.retry} isEng={isEng} />}
        {!requestsState.loading && !requestsState.error && requests.length === 0 && (
          <div className="empty sm">
            <Send className="ico" style={{ width: 28, height: 28, color: 'var(--accent)' }} />
            <b>{isEng ? 'No new requests' : 'Chưa có yêu cầu mới'}</b>
            <span>
              {isEng
                ? 'Incoming client commission requests will appear here.'
                : 'Yêu cầu đặt vẽ của khách sẽ hiện ở đây.'}
            </span>
          </div>
        )}
        {requests.length > 0 && (
          <div className="rlist">
            {requests.slice(0, 3).map((item) => (
              <Link key={item.id} href="/creator/requests" className="ritem">
                <div style={{ minWidth: 0 }}>
                  <b>{item.title}</b>
                  <small>
                    {item.clientName || item.clientId.slice(0, 8)} · {money(item.finalPrice ?? item.totalPrice, isEng)} ·{' '}
                    {item.deadlineAt
                      ? `${isEng ? 'due' : 'hạn'} ${formatUniformDate(item.deadlineAt)}`
                      : isEng
                        ? 'no deadline'
                        : 'chưa đặt hạn'}
                  </small>
                </div>
                <ChevronRight className="ico" style={{ color: '#98A2B3' }} />
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Counter-offers awaiting Client */}
      {counteroffers.length > 0 && (
        <section className="card panel" style={{ borderColor: '#FEC84B', background: '#FFFAEB' }}>
          <div className="sechd">
            <h3>
              {isEng
                ? `Price offers awaiting client response (${counteroffers.length})`
                : `Đề xuất giá đang chờ khách hàng phản hồi (${counteroffers.length})`}
            </h3>
          </div>
          <div className="rlist">
            {counteroffers.map((item) => (
              <div key={item.id} className="ritem" style={{ background: '#fff' }}>
                <div style={{ minWidth: 0 }}>
                  <b>{item.title}</b>
                  <small>
                    @{item.clientName || item.clientId} · {money(item.finalPrice ?? item.totalPrice, isEng)} ·{' '}
                    {isEng ? 'Awaiting client confirmation' : 'Chờ khách hàng xác nhận'}
                  </small>
                </div>
                <span className="st o">{isEng ? 'Negotiating' : 'Thương lượng'}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recent commissions */}
      <section className="card tcard" id="workrooms">
        <div className="thead">
          <div className="r">
            <h2>{isEng ? 'Recent Commissions' : 'Đơn đang vẽ gần nhất'}</h2>
            <div className="tools">
              <select
                aria-label={isEng ? 'Filter by status' : 'Lọc theo trạng thái'}
                className="inp"
                style={{ width: 'auto', height: 34, fontSize: 13 }}
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value as CommissionStatus | 'All')}
              >
                <option value="All">{isEng ? 'All statuses' : 'Tất cả trạng thái'}</option>
                {(
                  ['InProgress', 'SubmittedFinal', 'Delivered', 'Completed', 'Disputed', 'Cancelled'] as CommissionStatus[]
                ).map((status) => (
                  <option key={status} value={status}>
                    {STATUS_BADGE[status]?.[0] ?? status}
                  </option>
                ))}
              </select>
              <span className="muted" style={{ fontSize: 13 }}>
                {loading || error ? '—' : `${visibleWorkrooms.length} ${isEng ? 'orders' : 'đơn'}`}
              </span>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="empty sm">
            <LoaderCircle className="ico animate-spin" style={{ width: 24, height: 24, color: 'var(--accent)' }} />
            <span>{isEng ? 'Loading orders…' : 'Đang tải đơn hàng…'}</span>
          </div>
        ) : error ? (
          <div className="panel">
            <LoadError message={error} retry={ordersState.retry} isEng={isEng} />
          </div>
        ) : visibleWorkrooms.length === 0 ? (
          <div className="empty sm">
            <CircleDollarSign className="ico" style={{ width: 28, height: 28, color: 'var(--accent)' }} />
            <b>{isEng ? 'No orders yet' : 'Chưa có đơn hàng nào'}</b>
            <span>
              {isEng
                ? 'Accepted commissions will appear here.'
                : 'Các đơn đặt vẽ đã chấp nhận sẽ hiển thị tại đây.'}
            </span>
          </div>
        ) : (
          <div className="rows">
            {(showAll ? visibleWorkrooms : visibleWorkrooms.slice(0, 5)).map((commission) => {
              const value = commission.finalPrice ?? commission.totalPrice ?? commission.price;
              const awaitingInitialEscrow =
                commission.status === 'InProgress' &&
                commission.escrowStatus === 'Pending' &&
                (commission.disbursedAmount ?? 0) === 0;
              const awaitingNextStageEscrow =
                commission.status === 'InProgress' &&
                commission.escrowStatus === 'Pending' &&
                (commission.disbursedAmount ?? 0) > 0;
              const badge = awaitingInitialEscrow
                ? [isEng ? 'Awaiting client escrow deposit' : 'Chờ khách hàng nạp ký quỹ', 'o']
                : awaitingNextStageEscrow
                  ? [
                      isEng
                        ? `Awaiting milestone #${commission.currentStage ?? 1} escrow`
                        : `Chờ ký quỹ mốc #${commission.currentStage ?? 1}`,
                      'o',
                    ]
                  : STATUS_BADGE[commission.status] ?? [commission.status, 'n'];
              return (
                <div key={commission.id} className="tg" style={{ padding: '14px 20px' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <span className="mono" style={{ color: 'var(--accent)', fontSize: 12.5, fontWeight: 600 }}>
                        #CMD-{commission.id.slice(0, 8).toUpperCase()}
                      </span>
                      <span className={`st ${badge[1]}`}>{badge[0]}</span>
                    </div>
                    <b style={{ marginTop: 3 }}>{commission.title}</b>
                    <small>
                      @{commission.clientName || commission.clientId} · {isEng ? 'Escrow' : 'Ký quỹ'}{' '}
                      {money(commission.escrowHeldAmount, isEng)} · {isEng ? 'Total' : 'Tổng'}{' '}
                      {money(value, isEng)}
                    </small>
                  </div>
                  {!awaitingInitialEscrow ? (
                    <Link
                      href={`/workroom/${commission.id}`}
                      className={`btn sm ${commission.status === 'Disputed' ? '' : 'primary'}`}
                    >
                      {commission.status === 'Cancelled' || commission.status === 'Disputed'
                        ? isEng
                          ? 'Dispute & workroom'
                          : 'Tranh chấp & phòng làm việc'
                        : isEng
                          ? 'Open workroom'
                          : 'Mở phòng làm việc'}{' '}
                      <ChevronRight className="ico" />
                    </Link>
                  ) : (
                    <span className="muted" style={{ fontSize: 12.5 }}>
                      {isEng ? 'Awaiting client escrow' : 'Chờ khách ký quỹ'}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div
          style={{
            padding: '14px 20px',
            borderTop: '1px solid var(--line-soft)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <Link href="/creator/waitlist" className="lnk">
            {isEng ? 'View all orders →' : 'Xem tất cả đơn hàng →'}
          </Link>
          {visibleWorkrooms.length > 5 && (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="lnk"
              style={{ border: 0, background: 'none', padding: 0 }}
            >
              {showAll
                ? isEng
                  ? 'Collapse'
                  : 'Thu gọn'
                : isEng
                  ? `Show more (${visibleWorkrooms.length - 5})`
                  : `Hiện thêm (${visibleWorkrooms.length - 5})`}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
