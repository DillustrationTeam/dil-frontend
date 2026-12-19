'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, CircleDollarSign, CreditCard, ListChecks, LoaderCircle, Send, Wallet } from 'lucide-react';
import { commissionService } from '@/services/commission.service';
import { RevenueChart, paymentService, walletService } from '@/features/payment';
import { creatorProfileService } from '@/features/creator-studio/services/creator-profile.service';
import { Commission, CommissionStatus } from '@/types/commission.types';
import { formatUniformDate } from '@/lib/date-utils';
import { useLanguage } from '@/context/language-context';
import { useWorkroomTabsStore } from '@/features/chat/store/use-workroom-tabs-store';

const money = (value?: number) =>
  `${Math.round(value ?? 0).toLocaleString('vi-VN')} ₫`;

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

function LoadError({
  message,
  retry,
  isVie,
}: {
  message: string;
  retry: () => void;
  isVie: boolean;
}) {
  return (
    <div role="alert" style={{ marginTop: 8, fontSize: 12.5, color: '#D92D20' }}>
      <span>{message} </span>
      <button type="button" onClick={retry} className="lnk" style={{ border: 0, background: 'none', padding: 0 }}>
        {isVie ? 'Thử lại' : 'Retry'}
      </button>
    </div>
  );
}

const STATUS_BADGE: Record<string, { vi: string; en: string; cls: string }> = {
  PendingAcceptance: { vi: 'Chờ chấp nhận', en: 'Pending', cls: 'o' },
  Negotiating: { vi: 'Đang thương lượng', en: 'Negotiating', cls: 'o' },
  InProgress: { vi: 'Đang thực hiện', en: 'In Progress', cls: 'b' },
  SubmittedFinal: { vi: 'Đã nộp bản cuối', en: 'Submitted Final', cls: 'o' },
  Delivered: { vi: 'Đã bàn giao', en: 'Delivered', cls: 'g' },
  Completed: { vi: 'Hoàn tất', en: 'Completed', cls: 'g' },
  Disputed: { vi: 'Đang tranh chấp', en: 'Disputed', cls: 'r' },
  Cancelled: { vi: 'Đã hủy', en: 'Cancelled', cls: 'n' },
};

const emptyCommissions: Commission[] = [];
const loadBalance = () => walletService.getOverview().then((value) => value.wallet.balance);
const loadProfile = () => creatorProfileService.getMyProfile();
const loadCommissions = () => commissionService.getByCreator();
const loadRequests = () => commissionService.getCreatorRequests();

export function CreatorDashboardScreen() {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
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
    isVie ? 'Không tải được doanh thu.' : 'Failed to load revenue.',
  );
  const balanceState = useDashboardResource(
    loadBalance,
    isVie ? 'Không tải được số dư ví.' : 'Failed to load wallet balance.',
  );
  const profileState = useDashboardResource(
    loadProfile,
    isVie ? 'Không tải được số lượt.' : 'Failed to load commission slots.',
  );
  const ordersState = useDashboardResource(
    loadCommissions,
    isVie ? 'Không tải được danh sách đơn hàng.' : 'Failed to load commissions.',
  );
  const requestsState = useDashboardResource(
    loadRequests,
    isVie ? 'Không tải được yêu cầu đặt vẽ.' : 'Failed to load incoming requests.',
  );

  const revenue = revenueState.data;
  const balance = balanceState.data;
  const profile = profileState.data;
  const commissions = ordersState.data ?? emptyCommissions;
  const requests = requestsState.data ?? [];
  const loading = ordersState.loading;
  const error = ordersState.error;
  const [statusFilter, setStatusFilter] = useState<CommissionStatus | 'Active' | 'All'>('Active');

  const workrooms = useMemo(
    () => commissions.filter((item) => !['PendingAcceptance', 'Negotiating'].includes(item.status)),
    [commissions],
  );
  const visibleWorkrooms = useMemo(
    () =>
      statusFilter === 'Active'
        ? workrooms.filter((item) => ['InProgress', 'SubmittedFinal', 'Delivered', 'Disputed'].includes(item.status))
        : statusFilter === 'All'
          ? workrooms
          : workrooms.filter((item) => item.status === statusFilter),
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

  const slotsTotal = profile?.commissionSlots || profile?.availableSlots || 0;
  const slotsAvailable = profile?.availableSlots ?? 0;

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>{isVie ? 'Tổng quan xưởng vẽ' : 'Studio Overview'}</h1>
        </div>
        <div className="tools">
          <Link href="/creator/profile/edit" className="btn">
            {isVie ? 'Hồ sơ họa sĩ' : 'Creator Profile'}
          </Link>
          <Link href="/creator/services" className="btn">
            {isVie ? 'Bảng giá & Dịch vụ' : 'Rate Card & Services'}
          </Link>
          <Link href="/creator/requests" className="btn primary">
            {isVie ? 'Xem yêu cầu mới' : 'View Incoming Requests'}
          </Link>
        </div>
      </div>

      {/* 4 KPI cards (2x2 grid) */}
      <div className="stats" style={{ gridTemplateColumns: 'repeat(2,minmax(0,1fr))' }}>
        <div className="card stat">
          <div className="l" style={{ justifyContent: 'space-between' }}>
            <span>
              {isVie ? `Thu nhập ròng · ${range} ngày` : `Net Income · ${range} days`}
            </span>
            <span style={{ color: 'var(--accent)' }}>
              <CircleDollarSign className="ico" />
            </span>
          </div>
          <div className="v">{revenue ? money(revenue.net) : '—'}</div>
          {revenueState.error && (
            <LoadError message={revenueState.error} retry={revenueState.retry} isVie={isVie} />
          )}
        </div>

        <div className="card stat">
          <div className="l" style={{ justifyContent: 'space-between' }}>
            <span>{isVie ? 'Đang giữ trong ký quỹ' : 'Held in Escrow'}</span>
            <span style={{ color: 'var(--accent)' }}>
              <Wallet className="ico" />
            </span>
          </div>
          <div className="v">{loading || error ? '—' : money(metrics.escrow)}</div>
          {error && <LoadError message={error} retry={ordersState.retry} isVie={isVie} />}
        </div>

        <div className="card stat">
          <div className="l" style={{ justifyContent: 'space-between' }}>
            <span>{isVie ? 'Số dư ví khả dụng' : 'Available Wallet Balance'}</span>
            <span style={{ color: 'var(--accent)' }}>
              <CreditCard className="ico" />
            </span>
          </div>
          <div className="v">{balance === null ? '—' : money(balance)}</div>
          {balanceState.error && (
            <LoadError message={balanceState.error} retry={balanceState.retry} isVie={isVie} />
          )}
          <div className="s">
            <Link href="/payout" className="lnk">
              {isVie ? 'Rút tiền →' : 'Request Payout →'}
            </Link>
          </div>
        </div>

        <div className="card stat">
          <div className="l" style={{ justifyContent: 'space-between' }}>
            <span>{isVie ? 'Lượt nhận đơn còn trống' : 'Available Commission Slots'}</span>
            <span style={{ color: 'var(--accent)' }}>
              <ListChecks className="ico" />
            </span>
          </div>
          <div className="v">
            {profile ? (
              <>
                {slotsAvailable}{' '}
                <small style={{ fontSize: 14, fontWeight: 500, color: 'var(--muted)' }}>
                  / {slotsTotal} {isVie ? 'lượt nhận đơn' : 'slots'}
                </small>
              </>
            ) : (
              '—'
            )}
          </div>
          {profileState.error && (
            <LoadError message={profileState.error} retry={profileState.retry} isVie={isVie} />
          )}
          <div className="s">
            <Link href="/creator/services" className="lnk">
              {isVie ? 'Điều chỉnh số lượt →' : 'Adjust slots →'}
            </Link>
          </div>
        </div>
      </div>

      {/* Revenue chart + Source breakdown */}
      <div className="cols2">
        <section className="card panel">
          <h3>{isVie ? 'Biến động doanh thu theo thời gian' : 'Revenue Over Time'}</h3>
          <p className="muted" style={{ margin: '4px 0 12px', fontSize: 13 }}>
            {isVie
              ? 'Thu nhập ròng · rê chuột lên điểm để xem chi tiết'
              : 'Net income · hover over points for details'}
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
                {days} {isVie ? 'ngày' : 'days'}
              </button>
            ))}
          </div>
          <div style={{ marginTop: 14 }}>
            {revenueState.error ? (
              <LoadError message={revenueState.error} retry={revenueState.retry} isVie={isVie} />
            ) : revenue ? (
              <RevenueChart points={revenue.points} />
            ) : (
              <p className="muted" style={{ padding: '40px 0', textAlign: 'center' }}>
                {isVie ? 'Đang tải doanh thu…' : 'Loading revenue…'}
              </p>
            )}
          </div>
        </section>

        <section className="card panel">
          <h3>{isVie ? 'Cơ cấu nguồn thu' : 'Revenue Breakdown'}</h3>
          <div className="rsrc">
            {revenue?.sources.map((source) => {
              const label =
                source.label === 'Commission'
                  ? isVie
                    ? 'Đơn đặt vẽ'
                    : 'Commissions'
                  : source.label === 'Auction'
                    ? isVie
                      ? 'Đấu giá'
                      : 'Auctions'
                    : source.label;
              const pct = Math.min(100, Math.round((Math.max(0, source.netAmount) / totalSourceNet) * 100));
              return (
                <div key={source.key} className="box">
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                    <b>{label}</b>
                    <span className="muted">
                      {source.orderCount} {isVie ? 'đơn' : source.orderCount === 1 ? 'order' : 'orders'}
                    </span>
                  </div>
                  <div className="rv">{money(source.netAmount)}</div>
                  <div className="muted" style={{ fontSize: 12.5 }}>
                    {isVie ? 'Doanh thu gộp:' : 'Gross:'} {money(source.grossAmount)}
                  </div>
                  <div className="bar">
                    <i style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
            {revenue && revenue.sources.length === 0 && (
              <div className="muted" style={{ fontSize: 13, padding: '20px 0' }}>
                {isVie ? 'Chưa có nguồn thu trong kỳ.' : 'No revenue sources in this period.'}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Latest incoming requests */}
      <section className="card panel">
        <div className="sechd">
          <h3>{isVie ? 'Yêu cầu đặt vẽ mới nhất' : 'Latest Incoming Requests'}</h3>
          <Link href="/creator/requests" className="lnk">
            {isVie ? 'Xem tất cả' : 'View all'}
            {!requestsState.loading && !requestsState.error ? ` (${requests.length})` : ''} →
          </Link>
        </div>

        {requestsState.loading && (
          <p className="muted" style={{ padding: '24px 0', textAlign: 'center' }}>
            {isVie ? 'Đang tải yêu cầu…' : 'Loading requests…'}
          </p>
        )}
        {requestsState.error && (
          <LoadError message={requestsState.error} retry={requestsState.retry} isVie={isVie} />
        )}
        {!requestsState.loading && !requestsState.error && requests.length === 0 && (
          <div className="empty sm">
            <Send className="ico" style={{ width: 28, height: 28, color: 'var(--accent)' }} />
            <b>{isVie ? 'Chưa có yêu cầu mới' : 'No new requests'}</b>
            <span>
              {isVie ? 'Yêu cầu đặt vẽ của khách sẽ hiện ở đây.' : 'Client commission requests will appear here.'}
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
                    {item.clientName || item.clientId.slice(0, 8)} · {money(item.finalPrice ?? item.totalPrice)} ·{' '}
                    {item.deadlineAt
                      ? `${isVie ? 'hạn' : 'due'} ${formatUniformDate(item.deadlineAt)}`
                      : isVie
                        ? 'chưa đặt hạn'
                        : 'no deadline'}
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
              {isVie
                ? `Đề xuất giá đang chờ khách hàng phản hồi (${counteroffers.length})`
                : `Counter-offers awaiting client response (${counteroffers.length})`}
            </h3>
          </div>
          <div className="rlist">
            {counteroffers.map((item) => (
              <div key={item.id} className="ritem" style={{ background: '#fff' }}>
                <div style={{ minWidth: 0 }}>
                  <b>{item.title}</b>
                  <small>
                    @{item.clientName || item.clientId} · {money(item.finalPrice ?? item.totalPrice)} ·{' '}
                    {isVie ? 'Chờ khách hàng xác nhận' : 'Awaiting client confirmation'}
                  </small>
                </div>
                <span className="st o">{isVie ? 'Thương lượng' : 'Negotiating'}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recent commissions */}
      <section className="card tcard" id="workrooms">
        <div className="thead">
          <div className="r">
            <h2>{isVie ? 'Đơn đang vẽ gần nhất' : 'Recent Commissions'}</h2>
            <div className="tools">
              <select
                aria-label={isVie ? 'Lọc theo trạng thái' : 'Filter by status'}
                className="inp"
                style={{ width: 'auto', height: 34, fontSize: 13 }}
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value as CommissionStatus | 'Active' | 'All')}
              >
                <option value="Active">{isVie ? 'Đang vẽ' : 'Active'}</option>
                <option value="All">{isVie ? 'Tất cả trạng thái' : 'All statuses'}</option>
                {(
                  ['InProgress', 'SubmittedFinal', 'Delivered', 'Completed', 'Disputed', 'Cancelled'] as CommissionStatus[]
                ).map((status) => (
                  <option key={status} value={status}>
                    {STATUS_BADGE[status]?.[isVie ? 'vi' : 'en'] ?? status}
                  </option>
                ))}
              </select>
              <span className="muted" style={{ fontSize: 13 }}>
                {loading || error
                  ? '—'
                  : `${visibleWorkrooms.length} ${isVie ? 'đơn' : visibleWorkrooms.length === 1 ? 'order' : 'orders'}`}
              </span>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="empty sm">
            <LoaderCircle className="ico animate-spin" style={{ width: 24, height: 24, color: 'var(--accent)' }} />
            <span>{isVie ? 'Đang tải đơn hàng…' : 'Loading commissions…'}</span>
          </div>
        ) : error ? (
          <div className="panel">
            <LoadError message={error} retry={ordersState.retry} isVie={isVie} />
          </div>
        ) : visibleWorkrooms.length === 0 ? (
          <div className="empty sm">
            <CircleDollarSign className="ico" style={{ width: 28, height: 28, color: 'var(--accent)' }} />
            <b>{isVie ? 'Chưa có đơn hàng nào' : 'No commissions yet'}</b>
            <span>
              {isVie
                ? 'Các đơn đặt vẽ đã chấp nhận sẽ hiển thị tại đây.'
                : 'Accepted commission orders will appear here.'}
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
              const statusMeta = STATUS_BADGE[commission.status];
              const badge: [string, string] = awaitingInitialEscrow
                ? [isVie ? 'Chờ khách hàng nạp ký quỹ' : 'Awaiting client escrow', 'o']
                : awaitingNextStageEscrow
                  ? [
                      isVie
                        ? `Chờ ký quỹ mốc #${commission.currentStage ?? 1}`
                        : `Awaiting milestone #${commission.currentStage ?? 1} escrow`,
                      'o',
                    ]
                  : statusMeta
                    ? [isVie ? statusMeta.vi : statusMeta.en, statusMeta.cls]
                    : [commission.status, 'n'];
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
                      @{commission.clientName || commission.clientId} · {isVie ? 'Ký quỹ' : 'Escrow'}{' '}
                      {money(commission.escrowHeldAmount)} · {isVie ? 'Tổng' : 'Total'} {money(value)}
                    </small>
                  </div>
                  {commission.status === 'Cancelled' ? (
                    <span className="muted" style={{ fontSize: 12.5 }}>
                      {isVie ? 'Đơn đã hủy' : 'Cancelled'}
                    </span>
                  ) : !awaitingInitialEscrow ? (
                    <Link
                      href={`/workroom/${commission.id}`}
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
                          return;
                        }
                        e.preventDefault();
                        useWorkroomTabsStore.getState().openRoomTab(commission.id, {
                          title: commission.title,
                          code: `#CMD-${commission.id.slice(0, 6).toUpperCase()}`,
                          partnerName: commission.clientName || (isVie ? 'Khách hàng' : 'Client'),
                          isCreator: true,
                          status: commission.status,
                        });
                      }}
                      className={`btn sm ${commission.status === 'Disputed' ? '' : 'primary'}`}
                    >
                      {commission.status === 'Disputed'
                        ? isVie
                          ? 'Tranh chấp & phòng làm việc'
                          : 'Dispute & Workroom'
                        : isVie
                          ? 'Mở phòng làm việc'
                          : 'Open Workroom'}{' '}
                      <ChevronRight className="ico" />
                    </Link>
                  ) : (
                    <span className="muted" style={{ fontSize: 12.5 }}>
                      {isVie ? 'Chờ khách ký quỹ' : 'Awaiting escrow'}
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
            {isVie ? 'Xem tất cả đơn hàng →' : 'View all orders →'}
          </Link>
          {visibleWorkrooms.length > 5 && (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="lnk"
              style={{ border: 0, background: 'none', padding: 0 }}
            >
              {showAll
                ? isVie
                  ? 'Thu gọn'
                  : 'Show less'
                : isVie
                  ? `Hiện thêm (${visibleWorkrooms.length - 5})`
                  : `Show more (${visibleWorkrooms.length - 5})`}
            </button>
          )}
        </div>
      </section>
    </>
  );
}
