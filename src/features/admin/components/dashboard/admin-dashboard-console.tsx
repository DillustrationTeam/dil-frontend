'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useAdminDashboard } from '@/features/admin/hooks/use-admin-dashboard';
import { adminDashboardService } from '@/features/admin/services/dashboard.service';
import { useLanguage } from '@/context/language-context';
import { formatUniformDateTime } from '@/lib/date-utils';
import { AdminDataTable, AdminTableColumn } from '@/features/admin/components/shared/admin-data-table';
import { AdminDrawer } from '@/features/admin/components/shared/admin-drawer';
import { StatusBadge } from '@/features/admin/components/shared/status-badge';
import { ChevronLeftIcon, ChevronRightIcon } from '@/features/admin/components/shared/admin-icons';
import type { AdminDailyRevenueDto, AdminRecentTransactionDto } from '@/features/admin/types/admin.types';

function formatMoney(v: number, isVie: boolean): string {
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(2).replace('.', isVie ? ',' : '.')} ${isVie ? 'tỷ' : 'B'} ₫`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace('.', isVie ? ',' : '.')} ${isVie ? 'tr' : 'M'} ₫`;
  return `${v.toLocaleString(isVie ? 'vi-VN' : 'en-US')} ₫`;
}

/** No relative-time field from the API — approximate from `createdAt` for the live feed. */
function timeAgo(iso: string, isVie: boolean): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return isVie ? 'vừa xong' : 'just now';
  if (minutes < 60) return isVie ? `${minutes} phút trước` : `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return isVie ? `${hours} giờ trước` : `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return isVie ? `${days} ngày trước` : `${days}d ago`;
}

const AVATAR_COLORS = ['#882221', '#0BA5EC', '#15B79E', '#F79009', '#EE46BC', '#7A5AF8'];
function avatarColor(seed: string): string {
  const code = seed.split('').reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  return AVATAR_COLORS[code % AVATAR_COLORS.length];
}
function getUserInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (!parts[0]) return '?';
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatAxisShort(v: number, isVie: boolean): string {
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(v % 1_000_000_000 === 0 ? 0 : 1).replace('.', isVie ? ',' : '.')} ${isVie ? 'tỷ' : 'B'}`;
  if (v >= 1_000_000) return `${Math.round(v / 1_000_000)}${isVie ? 'tr' : 'M'}`;
  if (v >= 1_000) return `${Math.round(v / 1_000)}k`;
  return `${Math.round(v)}`;
}

function formatMonthLabel(iso: string, isVie: boolean): string {
  const d = new Date(iso);
  if (isVie) return `Th${d.getMonth() + 1} ${d.getFullYear()}`;
  const monthsEn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${monthsEn[d.getMonth()]} ${d.getFullYear()}`;
}

const GMV_CHART_WINDOW_MONTHS = 4;

/**
 * Sparkline thật từ dữ liệu theo ngày (tổng dồn trong khoảng đã chọn), lấy mẫu tối đa 8 điểm cho
 * gọn — đây chỉ là biểu tượng xu hướng, không cần trục chi tiết. Trước đây 4 KPI dùng chung một
 * path SVG viết cứng, không đổi theo bộ lọc 7N/30N/90N/12T.
 */
function buildSparklinePath(dailyValues: number[]): { area: string; line: string } {
  const w = 240;
  const h = 36;
  const flat = { area: `M0 30 L${w} 30 L${w} ${h} L0 ${h} Z`, line: `M0 30 L${w} 30` };
  if (dailyValues.length === 0) return flat;

  const cumulative: number[] = [];
  let running = 0;
  for (const v of dailyValues) {
    running += v;
    cumulative.push(running);
  }

  const sampleCount = Math.min(8, cumulative.length);
  const sampled: number[] = [];
  for (let i = 0; i < sampleCount; i++) {
    const idx = Math.round((i * (cumulative.length - 1)) / Math.max(1, sampleCount - 1));
    sampled.push(cumulative[idx]);
  }

  const max = Math.max(...sampled, 1);
  const bottom = h - 6;
  const usableHeight = bottom - 4;
  const points = sampled.map((v, i) => ({
    x: (i / Math.max(1, sampleCount - 1)) * w,
    y: bottom - (v / max) * usableHeight,
  }));
  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const area = `${line} L${w} ${h} L0 ${h} Z`;
  return { area, line };
}

function Sparkline({ data }: { data: { area: string; line: string } }) {
  return (
    <svg className="spark" viewBox="0 0 240 36" preserveAspectRatio="none" aria-hidden="true">
      <path d={data.area} fill="rgba(18,183,106,0.14)" />
      <path d={data.line} fill="none" stroke="#12B76A" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

const TX_PAGE_SIZE = 8;

export function AdminDashboardConsole() {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const {
    financialKpis,
    userMetrics,
    commissionMetrics,
    actionRequiredQueue,
    revenueTrend,
    recentTransactions,
    auctionMetrics,
    tradeMetrics,
    days,
    setDays,
    loading,
    error,
    refresh,
  } = useAdminDashboard();

  const [txQuery, setTxQuery] = useState('');
  const [txTab, setTxTab] = useState<'all' | 'in' | 'out'>('all');
  const [txPage, setTxPage] = useState(0);
  const [selectedTx, setSelectedTx] = useState<AdminRecentTransactionDto | null>(null);

  const isCredit = (t: AdminRecentTransactionDto) => {
    const d = t.direction?.toLowerCase();
    return d === 'credit' || d === 'in';
  };

  const filteredTx = useMemo(() => {
    const q = txQuery.trim().toLowerCase();
    return recentTransactions.filter((t) => {
      if (txTab === 'in' && !isCredit(t)) return false;
      if (txTab === 'out' && isCredit(t)) return false;
      if (!q) return true;
      return (
        t.userName?.toLowerCase().includes(q) ||
        t.userEmail?.toLowerCase().includes(q) ||
        t.type?.toLowerCase().includes(q) ||
        t.note?.toLowerCase().includes(q)
      );
    });
  }, [recentTransactions, txQuery, txTab]);

  const pagedTx = useMemo(
    () => filteredTx.slice(txPage * TX_PAGE_SIZE, txPage * TX_PAGE_SIZE + TX_PAGE_SIZE),
    [filteredTx, txPage],
  );

  const txColumns: AdminTableColumn<AdminRecentTransactionDto>[] = [
    {
      key: 'user',
      label: isVie ? 'Người dùng' : 'User',
      render: (tx) => (
        <div className="who">
          <span className="av" style={{ background: avatarColor(tx.userName || tx.userEmail || '?') }}>
            {getUserInitials(tx.userName || tx.userEmail || '?')}
          </span>
          <div>
            <b>{tx.userName || (isVie ? 'Thành viên' : 'Member')}</b>
            <small>{tx.userEmail}</small>
          </div>
        </div>
      ),
    },
    {
      key: 'type',
      label: isVie ? 'Loại' : 'Type',
      render: (tx) => <StatusBadge label={tx.type} tone={isCredit(tx) ? 'g' : 'n'} />,
    },
    {
      key: 'amount',
      label: isVie ? 'Số tiền' : 'Amount',
      numeric: true,
      render: (tx) => (
        <b style={{ color: isCredit(tx) ? 'var(--green)' : 'var(--ink)' }}>
          {isCredit(tx) ? '+' : '-'}
          {tx.amount.toLocaleString(isVie ? 'vi-VN' : 'en-US')} ₫
        </b>
      ),
    },
    {
      key: 'createdAt',
      label: isVie ? 'Thời gian' : 'Time',
      render: (tx) => <span className="muted">{formatUniformDateTime(tx.createdAt)}</span>,
    },
  ];

  const [hoverPoint, setHoverPoint] = useState<number | null>(null);

  // Biểu đồ GMV có bộ lọc khoảng tháng riêng (nút lùi/tiến + nhãn "ThX YYYY - ThY YYYY"),
  // độc lập với bộ lọc 7N/30N/90N/12T ở trên (bộ đó chỉ ảnh hưởng các thẻ KPI). Vì vậy tự tải
  // 12 tháng dữ liệu riêng cho biểu đồ này thay vì dùng chung `revenueTrend` của bộ lọc trên.
  const [chartHistory, setChartHistory] = useState<AdminDailyRevenueDto[]>([]);
  useEffect(() => {
    let active = true;
    adminDashboardService
      .getOverview(365)
      .then((data) => {
        if (active) setChartHistory(data.revenueTrend);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  // Gộp theo tháng (cộng dồn GMV các ngày cùng tháng) — tính thuần client-side.
  const monthlyTrend = useMemo(() => {
    const buckets = new Map<string, { date: string; gmv: number }>();
    for (const d of chartHistory) {
      const key = d.date.slice(0, 7); // "YYYY-MM"
      const existing = buckets.get(key);
      if (existing) {
        existing.gmv += d.gmv;
        if (d.date > existing.date) existing.date = d.date;
      } else {
        buckets.set(key, { date: d.date, gmv: d.gmv });
      }
    }
    return [...buckets.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, v]) => v);
  }, [chartHistory]);

  // windowOffset = 0 nghĩa là cửa sổ mới nhất hiện có; tăng dần khi lùi về quá khứ.
  const [monthWindowOffset, setMonthWindowOffset] = useState(0);
  const totalMonths = monthlyTrend.length;
  const windowEndIndex = Math.max(
    0,
    Math.min(totalMonths - 1, totalMonths - 1 - monthWindowOffset * GMV_CHART_WINDOW_MONTHS),
  );
  const windowStartIndex = Math.max(0, windowEndIndex - GMV_CHART_WINDOW_MONTHS + 1);
  const monthWindow = monthlyTrend.slice(windowStartIndex, windowEndIndex + 1);
  const canGoPrevMonths = windowStartIndex > 0;
  const canGoNextMonths = monthWindowOffset > 0;
  const monthWindowLabel =
    monthWindow.length === 0
      ? ''
      : monthWindow.length === 1
        ? formatMonthLabel(monthWindow[0].date, isVie)
        : `${formatMonthLabel(monthWindow[0].date, isVie)} - ${formatMonthLabel(monthWindow[monthWindow.length - 1].date, isVie)}`;
  // Tổng GMV hiển thị ngay dưới tiêu đề phải khớp với khoảng tháng đang xem trên biểu đồ —
  // trước đây bị gắn cứng vào `financialKpis.totalGmv` (theo bộ lọc 7N/30N/90N/12T phía trên),
  // nên bấm nút lùi/tiến tháng không làm số này đổi theo, trông như bị "fix cứng".
  const monthWindowTotal = monthWindow.reduce((sum, d) => sum + d.gmv, 0);

  const gmvChart = useMemo(() => {
    if (!monthWindow.length) return null;
    const w = 800;
    const h = 220;
    // Giá trị thật (không ép sàn về 1) — nếu toàn bộ chuỗi bằng 0 thì coi như chưa có dữ liệu
    // thay vì vẽ một trục giả "1/1/0/0" gây hiểu nhầm.
    const realMax = Math.max(0, ...monthWindow.map((d) => d.gmv));
    if (realMax <= 0) return null;
    const magnitude = Math.pow(10, Math.max(0, Math.floor(Math.log10(realMax)) - 1));
    const niceMax = Math.ceil(realMax / magnitude) * magnitude;
    const step = monthWindow.length > 1 ? w / (monthWindow.length - 1) : w;
    const points = monthWindow.map((d, idx) => ({
      x: idx * step,
      y: h - (d.gmv / niceMax) * (h - 10) - 10,
      date: d.date,
      gmv: d.gmv,
    }));
    const linePath = points
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
    const areaPath = `${linePath} L${w} ${h} L0 ${h} Z`;
    const first = monthWindow[0]?.gmv ?? 0;
    const last = monthWindow[monthWindow.length - 1]?.gmv ?? 0;
    const trendPct = first > 0 ? ((last - first) / first) * 100 : last > 0 ? 100 : 0;
    const yTicks = [niceMax, (niceMax * 2) / 3, niceMax / 3, 0];
    const xLabels = points.map((p, idx) => ({ idx, label: formatMonthLabel(p.date, isVie) }));
    return { points, linePath, areaPath, trendPct, yTicks, xLabels };
  }, [monthWindow, isVie]);

  const rangeLabel = days === 7 ? '7N' : days === 90 ? '90N' : days === 365 ? '12T' : '30N';

  // Sparkline thật cho 4 thẻ KPI — theo đúng khoảng ngày đang chọn ở trên (revenueTrend).
  const gmvSpark = useMemo(() => buildSparklinePath(revenueTrend.map((d) => d.gmv)), [revenueTrend]);
  const feeSpark = useMemo(() => buildSparklinePath(revenueTrend.map((d) => d.platformRevenue)), [revenueTrend]);
  const completedSpark = useMemo(() => buildSparklinePath(revenueTrend.map((d) => d.completedCount)), [revenueTrend]);
  const newUsersSpark = useMemo(() => buildSparklinePath(revenueTrend.map((d) => d.newUsersCount)), [revenueTrend]);

  // "Vòng đời giao dịch": tổng hợp trạng thái HIỆN TẠI theo từng nghiệp vụ (commission/auction/
  // arttrade) — mỗi nghiệp vụ có bộ trạng thái riêng, không dùng chung một taxonomy. Đây là
  // snapshot hiện tại (giống inProgressCount/totalCommissions ở các thẻ KPI), không lọc theo
  // bộ lọc 7N/30N/90N/12T phía trên.
  const lifecycleGroups = useMemo(() => {
    const colors = {
      pending: '#98A2B3',
      active: '#0BA5EC',
      completed: '#12B76A',
      disputed: '#D92D20',
      cancelled: '#667085',
    };
    const groups = [
      {
        key: 'commission',
        label: isVie ? 'Đặt vẽ' : 'Commissions',
        total: commissionMetrics?.totalCommissions ?? 0,
        statuses: [
          { key: 'pending', label: isVie ? 'Chờ nhận' : 'Pending acceptance', value: commissionMetrics?.pendingAcceptanceCount ?? 0, color: colors.pending },
          { key: 'active', label: isVie ? 'Đang thực hiện' : 'In progress', value: commissionMetrics?.inProgressCount ?? 0, color: colors.active },
          { key: 'completed', label: isVie ? 'Hoàn tất' : 'Completed', value: commissionMetrics?.completedCount ?? 0, color: colors.completed },
          { key: 'disputed', label: isVie ? 'Tranh chấp' : 'Disputed', value: commissionMetrics?.disputedCount ?? 0, color: colors.disputed },
          { key: 'cancelled', label: isVie ? 'Đã huỷ' : 'Cancelled', value: commissionMetrics?.cancelledCount ?? 0, color: colors.cancelled },
        ],
      },
      {
        key: 'auction',
        label: isVie ? 'Đấu giá' : 'Auctions',
        total: auctionMetrics?.totalAuctions ?? 0,
        statuses: [
          { key: 'pending', label: isVie ? 'Đã lên lịch' : 'Scheduled', value: auctionMetrics?.scheduledCount ?? 0, color: colors.pending },
          { key: 'active', label: isVie ? 'Đang diễn ra' : 'Active', value: auctionMetrics?.activeCount ?? 0, color: colors.active },
          { key: 'completed', label: isVie ? 'Đã giải quyết' : 'Settled', value: auctionMetrics?.completedSettledCount ?? 0, color: colors.completed },
          { key: 'disputed', label: isVie ? 'Tranh chấp' : 'Disputed', value: auctionMetrics?.disputedCount ?? 0, color: colors.disputed },
          { key: 'cancelled', label: isVie ? 'Huỷ / hết hạn' : 'Cancelled / expired', value: auctionMetrics?.cancelledExpiredCount ?? 0, color: colors.cancelled },
        ],
      },
      {
        key: 'trade',
        label: isVie ? 'Đổi tranh' : 'Art trades',
        total: tradeMetrics?.totalTrades ?? 0,
        statuses: [
          { key: 'pending', label: isVie ? 'Đề xuất' : 'Proposed', value: tradeMetrics?.proposedCount ?? 0, color: colors.pending },
          { key: 'active', label: isVie ? 'Đang thực hiện' : 'In progress', value: tradeMetrics?.inProgressCount ?? 0, color: colors.active },
          { key: 'completed', label: isVie ? 'Hoàn tất' : 'Completed', value: tradeMetrics?.completedCount ?? 0, color: colors.completed },
          { key: 'disputed', label: isVie ? 'Tranh chấp' : 'Disputed', value: tradeMetrics?.disputedCount ?? 0, color: colors.disputed },
          { key: 'cancelled', label: isVie ? 'Huỷ / từ chối' : 'Cancelled / rejected', value: tradeMetrics?.cancelledRejectedCount ?? 0, color: colors.cancelled },
        ],
      },
    ];
    return groups.map((g) => ({
      ...g,
      statuses: g.statuses.map((s) => ({ ...s, pct: g.total > 0 ? s.value / g.total : 0 })),
    }));
  }, [commissionMetrics, auctionMetrics, tradeMetrics, isVie]);

  const queueTotal =
    (actionRequiredQueue?.pendingCreatorApplicationsCount ?? 0) +
    (actionRequiredQueue?.flaggedArtworksCount ?? 0) +
    (actionRequiredQueue?.pendingDisputesCount ?? 0) +
    (actionRequiredQueue?.pendingPayoutsCount ?? 0);

  return (
    <>
      <div className="head">
        <div>
          <h1>{isVie ? 'Chào buổi sáng, Admin' : 'Good morning, Admin'}</h1>
          {error ? <p className="crumb" style={{ color: 'var(--red)' }}>{error}</p> : null}
        </div>
        <div className="tools">
          <label className="search">
            <svg className="ico" viewBox="0 0 24 24">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <input
              type="search"
              placeholder={isVie ? 'Tìm giao dịch...' : 'Search transactions...'}
              aria-label={isVie ? 'Tìm giao dịch' : 'Search transactions'}
              value={txQuery}
              onChange={(e) => setTxQuery(e.target.value)}
            />
          </label>
          <Link href="/admin/moderation" className="btn bell" aria-label={isVie ? 'Việc cần xử lý' : 'Action required'}>
            <svg className="ico" viewBox="0 0 24 24">
              <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0" />
            </svg>
            {queueTotal > 0 ? <span className="dot">{queueTotal}</span> : null}
          </Link>
          <button type="button" className="btn primary" onClick={refresh} disabled={loading}>
            <svg className="ico" viewBox="0 0 24 24">
              <path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6" />
            </svg>
            {loading ? (isVie ? 'Đang tải...' : 'Loading...') : isVie ? 'Làm mới dữ liệu' : 'Refresh data'}
          </button>
        </div>
      </div>

      <div className="filters">
        <div className="seg" role="group" aria-label={isVie ? 'Khoảng thời gian' : 'Time range'}>
          {[
            { d: 7, l: '7N' },
            { d: 30, l: '30N' },
            { d: 90, l: '90N' },
            { d: 365, l: '12T' },
          ].map((opt) => (
            <button
              key={opt.d}
              type="button"
              className={days === opt.d ? 'on' : undefined}
              onClick={() => setDays(opt.d)}
            >
              {opt.l}
            </button>
          ))}
        </div>
      </div>

      {/* KPI */}
      <div className="kpis">
        <div className="card kpi">
          <div className="top">
            <span className="chipico">
              <svg className="ico" viewBox="0 0 24 24">
                <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
              </svg>
            </span>
            {isVie ? 'Tổng GMV' : 'Total GMV'}
            <span className="per">{rangeLabel}</span>
          </div>
          <div className="val">{formatMoney(financialKpis?.totalGmv ?? 0, isVie)}</div>
          <div className="delta">
            {isVie ? 'Đang giữ Escrow:' : 'Escrow held:'} {formatMoney(financialKpis?.activeEscrowLocked ?? 0, isVie)}
          </div>
          <Sparkline data={gmvSpark} />
        </div>

        <div className="card kpi">
          <div className="top">
            <span className="chipico">
              <svg className="ico" viewBox="0 0 24 24">
                <rect x="2" y="5" width="20" height="14" rx="2" />
                <path d="M2 10h20M6 15h4" />
              </svg>
            </span>
            {isVie ? 'Doanh thu phí nền tảng' : 'Platform fee revenue'}
            <span className="per">{rangeLabel}</span>
          </div>
          <div className="val">{formatMoney(financialKpis?.netPlatformRevenue ?? 0, isVie)}</div>
          <div className="delta">
            {isVie ? 'Đã chi rút tiền:' : 'Payouts processed:'} {formatMoney(financialKpis?.totalPayoutsProcessed ?? 0, isVie)}
          </div>
          <Sparkline data={feeSpark} />
        </div>

        <div className="card kpi">
          <div className="top">
            <span className="chipico">
              <svg className="ico" viewBox="0 0 24 24">
                <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
              </svg>
            </span>
            {isVie ? 'Đơn đặt vẽ hoàn tất' : 'Commissions completed'}
            <span className="per">{rangeLabel}</span>
          </div>
          <div className="val">{(commissionMetrics?.completedCount ?? 0).toLocaleString(isVie ? 'vi-VN' : 'en-US')}</div>
          <div className="delta">
            {isVie
              ? `${commissionMetrics?.inProgressCount ?? 0} đang thực hiện · ${commissionMetrics?.totalCommissions ?? 0} tổng đơn`
              : `${commissionMetrics?.inProgressCount ?? 0} in progress · ${commissionMetrics?.totalCommissions ?? 0} total`}
          </div>
          <Sparkline data={completedSpark} />
        </div>

        <div className="card kpi">
          <div className="top">
            <span className="chipico">
              <svg className="ico" viewBox="0 0 24 24">
                <circle cx="9" cy="8" r="4" />
                <path d="M2 21a7 7 0 0 1 14 0M16 3.1a4 4 0 0 1 0 7.8M22 21a7 7 0 0 0-4-6.3" />
              </svg>
            </span>
            {isVie ? 'Người dùng mới' : 'New users'}
            <span className="per">{rangeLabel}</span>
          </div>
          <div className="val">{(userMetrics?.newUsersInWindow ?? 0).toLocaleString(isVie ? 'vi-VN' : 'en-US')}</div>
          <div className="delta">
            {isVie ? 'Tổng' : 'Total'} {(userMetrics?.totalUsers ?? 0).toLocaleString(isVie ? 'vi-VN' : 'en-US')} · {userMetrics?.totalCreators ?? 0} Creator ·{' '}
            {userMetrics?.totalClients ?? 0} {isVie ? 'Khách hàng' : 'Clients'}
          </div>
          <Sparkline data={newUsersSpark} />
        </div>
      </div>

      {/* Action Queue */}
      <div className="card queue">
        <Link href="/admin/creator-verifications" className="q">
          <span className="chipico">
            <svg className="ico" viewBox="0 0 24 24">
              <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" />
              <path d="M9 12l2 2 4-4" />
            </svg>
          </span>
          <span>
            <b>{actionRequiredQueue?.pendingCreatorApplicationsCount ?? 0}</b>
            <small>{isVie ? 'Creator chờ duyệt' : 'Creators pending review'}</small>
          </span>
          <svg className="ico go" viewBox="0 0 24 24">
            <path d="M9 18l6-6-6-6" />
          </svg>
        </Link>

        <Link href="/admin/moderation" className="q">
          <span className="chipico gray">
            <svg className="ico" viewBox="0 0 24 24">
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <circle cx="9" cy="9" r="2" />
              <path d="M21 15l-3.1-3.1a2 2 0 0 0-2.8 0L6 21" />
            </svg>
          </span>
          <span>
            <b>{actionRequiredQueue?.flaggedArtworksCount ?? 0}</b>
            <small>{isVie ? 'Tác phẩm chờ duyệt' : 'Artworks pending review'}</small>
          </span>
          <svg className="ico go" viewBox="0 0 24 24">
            <path d="M9 18l6-6-6-6" />
          </svg>
        </Link>

        <Link href="/admin/disputes" className="q">
          <span className="chipico red">
            <svg className="ico" viewBox="0 0 24 24">
              <path d="M12 9v4M12 17h.01M10.3 3.9L2 18a2 2 0 0 0 1.7 3h16.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
            </svg>
          </span>
          <span>
            <b>{actionRequiredQueue?.pendingDisputesCount ?? 0}</b>
            <small>{isVie ? 'Tranh chấp đang mở' : 'Open disputes'}</small>
          </span>
          <svg className="ico go" viewBox="0 0 24 24">
            <path d="M9 18l6-6-6-6" />
          </svg>
        </Link>

        <Link href="/admin/payouts" className="q">
          <span className="chipico green">
            <svg className="ico" viewBox="0 0 24 24">
              <rect x="2" y="5" width="20" height="14" rx="2" />
              <path d="M2 10h20" />
            </svg>
          </span>
          <span>
            <b>{actionRequiredQueue?.pendingPayoutsCount ?? 0}</b>
            <small>{isVie ? 'Yêu cầu rút tiền chờ duyệt' : 'Payouts pending review'}</small>
          </span>
          <svg className="ico go" viewBox="0 0 24 24">
            <path d="M9 18l6-6-6-6" />
          </svg>
        </Link>
      </div>

      {/* Chart + Breakdown */}
      <div className="row2">
        <section className="card panel">
          <div className="ph">
            <div>
              <h2>{isVie ? 'GMV theo thời gian' : 'GMV over time'}</h2>
              <div className="big">
                <b>{formatMoney(monthWindowTotal, isVie)}</b>
                {gmvChart ? (
                  <span className={`trend ${gmvChart.trendPct >= 0 ? 'up' : 'down'}`}>
                    <svg className="ico" viewBox="0 0 24 24" style={{ width: 13, height: 13, strokeWidth: 2.4 }}>
                      <path d={gmvChart.trendPct >= 0 ? 'M7 17L17 7M7 7h10v10' : 'M7 7L17 17M17 7v10H7'} />
                    </svg>
                    {Math.abs(gmvChart.trendPct).toFixed(1).replace('.', isVie ? ',' : '.')}%
                  </span>
                ) : null}
                <span className="sub">{monthWindowLabel || '—'}</span>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div className="legend">
                <span className="on">
                  <i className="d" />
                  GMV
                </span>
              </div>
              <div
                className="seg"
                role="group"
                aria-label={isVie ? 'Khoảng tháng hiển thị' : 'Month range shown'}
                style={{ borderRadius: 999, gap: 2 }}
              >
                <button
                  type="button"
                  onClick={() => setMonthWindowOffset((o) => o + 1)}
                  disabled={!canGoPrevMonths}
                  aria-label={isVie ? 'Kỳ trước' : 'Previous period'}
                  style={{ borderRadius: 999, width: 26, padding: 0 }}
                >
                  <ChevronLeftIcon />
                </button>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '0 6px',
                    fontSize: 13,
                    fontWeight: 600,
                    color: 'var(--ink)',
                    whiteSpace: 'nowrap',
                  }}
                >
                  <svg className="ico" viewBox="0 0 24 24" style={{ width: 14, height: 14, color: 'var(--accent)' }}>
                    <rect x="3" y="4" width="18" height="18" rx="2" />
                    <path d="M16 2v4M8 2v4M3 10h18" />
                  </svg>
                  {monthWindowLabel || '—'}
                </span>
                <button
                  type="button"
                  onClick={() => setMonthWindowOffset((o) => Math.max(0, o - 1))}
                  disabled={!canGoNextMonths}
                  aria-label={isVie ? 'Kỳ sau' : 'Next period'}
                  style={{ borderRadius: 999, width: 26, padding: 0 }}
                >
                  <ChevronRightIcon />
                </button>
              </div>
            </div>
          </div>

          <div className="chart">
            <div className="yax">
              {gmvChart ? gmvChart.yTicks.map((t, i) => <span key={i}>{formatAxisShort(t, isVie)}</span>) : null}
            </div>
            <div
              className="plot"
              onMouseMove={(e) => {
                if (!gmvChart) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const frac = (e.clientX - rect.left) / rect.width;
                const idx = Math.round(frac * (gmvChart.points.length - 1));
                setHoverPoint(Math.max(0, Math.min(gmvChart.points.length - 1, idx)));
              }}
              onMouseLeave={() => setHoverPoint(null)}
            >
              {gmvChart ? (
                <svg viewBox="0 0 800 220" preserveAspectRatio="none" role="img" aria-label={isVie ? 'Biểu đồ GMV theo thời gian' : 'GMV over time chart'}>
                  <defs>
                    <linearGradient id="gmvArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0" stopColor="#882221" stopOpacity=".18" />
                      <stop offset="1" stopColor="#882221" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M0 0.5H800M0 73.5H800M0 146.5H800"
                    stroke="#F0F1F4"
                    strokeDasharray="4 4"
                    vectorEffect="non-scaling-stroke"
                  />
                  <path d="M0 219.5H800" stroke="#E7E9EE" vectorEffect="non-scaling-stroke" />
                  <path d={gmvChart.areaPath} fill="url(#gmvArea)" />
                  <path
                    d={gmvChart.linePath}
                    fill="none"
                    stroke="#882221"
                    strokeWidth="2.2"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
              ) : (
                <div className="empty sm">
                  <span>{isVie ? 'Chưa có dữ liệu biểu đồ trong khoảng thời gian đã chọn.' : 'No chart data for the selected time range.'}</span>
                </div>
              )}
              {gmvChart && hoverPoint !== null
                ? (() => {
                    const p = gmvChart.points[hoverPoint];
                    const leftPct = (p.x / 800) * 100;
                    const topPct = (p.y / 220) * 100;
                    const flip = leftPct > 70;
                    return (
                      <>
                        <span className="marker" style={{ left: `${leftPct}%`, top: `${topPct}%` }} />
                        <div
                          className="tip"
                          style={
                            flip
                              ? { right: `calc(${100 - leftPct}% + 14px)`, top: 4 }
                              : { left: `calc(${leftPct}% + 14px)`, top: 4 }
                          }
                        >
                          {formatMonthLabel(p.date, isVie)}
                          <b>{formatMoney(p.gmv, isVie)}</b>
                        </div>
                      </>
                    );
                  })()
                : null}
            </div>
          </div>
          {gmvChart ? (
            <div className="xax">
              {gmvChart.xLabels.map((x) => (
                <span key={x.idx}>{x.label}</span>
              ))}
            </div>
          ) : null}
        </section>

        <section className="card panel">
          <div className="ph">
            <h2>{isVie ? 'Vòng đời giao dịch' : 'Transaction lifecycle'}</h2>
            <span className="sub">{isVie ? 'theo nghiệp vụ · trạng thái hiện tại' : 'by business line · current status'}</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18, marginTop: 16 }}>
            {lifecycleGroups.map((g) => (
              <div key={g.key}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <b style={{ fontSize: 13.5 }}>{g.label}</b>
                  <span className="muted" style={{ fontSize: 12.5 }}>
                    {g.total.toLocaleString(isVie ? 'vi-VN' : 'en-US')} {isVie ? 'tổng' : 'total'}
                  </span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    height: 6,
                    borderRadius: 99,
                    overflow: 'hidden',
                    background: 'var(--line-soft)',
                    marginTop: 8,
                  }}
                >
                  {g.total > 0 ? (
                    g.statuses
                      .filter((s) => s.value > 0)
                      .map((s) => <span key={s.key} style={{ flex: s.value, background: s.color }} />)
                  ) : (
                    <span style={{ flex: 1 }} />
                  )}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', marginTop: 4 }}>
                  {g.statuses.map((s) => (
                    <div className="li" key={s.key}>
                      <i style={{ background: s.color }} />
                      <span>{s.label}</span>
                      <span className="p">{g.total > 0 ? `${Math.round(s.pct * 100)}%` : '—'}</span>
                      <span className="n">{s.value.toLocaleString(isVie ? 'vi-VN' : 'en-US')}</span>
                      <span className="c">—</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            <div className="li" style={{ borderTop: '1px solid var(--line)', paddingTop: 10 }}>
              <i style={{ background: '#12B76A' }} />
              <span>{isVie ? 'Tổng số dư ví nền tảng' : 'Total platform wallet balance'}</span>
              <span className="n">{formatMoney(financialKpis?.totalPlatformBalance ?? 0, isVie)}</span>
            </div>
          </div>
        </section>
      </div>

      {/* Recent Transactions + Live Feed */}
      <div className="row2">
        <AdminDataTable<AdminRecentTransactionDto>
          title={isVie ? 'Nhật ký giao dịch gần đây' : 'Recent transaction log'}
          rows={pagedTx}
          rowKey={(tx) => tx.id}
          columns={txColumns}
          totalCount={filteredTx.length}
          tabs={[
            { key: 'all', label: isVie ? 'Tất cả' : 'All', count: recentTransactions.length },
            { key: 'in', label: isVie ? 'Tiền vào' : 'Incoming', count: recentTransactions.filter(isCredit).length },
            { key: 'out', label: isVie ? 'Tiền ra' : 'Outgoing', count: recentTransactions.filter((t) => !isCredit(t)).length },
          ]}
          activeTab={txTab}
          onTabChange={(key) => {
            setTxTab(key as typeof txTab);
            setTxPage(0);
          }}
          searchValue={txQuery}
          onSearchChange={(v) => {
            setTxQuery(v);
            setTxPage(0);
          }}
          searchPlaceholder={isVie ? 'Tìm người dùng, loại, ghi chú' : 'Search user, type, note'}
          onRowClick={setSelectedTx}
          page={txPage}
          pageSize={TX_PAGE_SIZE}
          onPageChange={setTxPage}
          emptyTitle={isVie ? 'Chưa có giao dịch phù hợp' : 'No matching transactions'}
          emptyHint={
            isVie
              ? 'Thử xóa từ khóa tìm kiếm hoặc chọn khoảng thời gian dài hơn.'
              : 'Try clearing your search or choosing a longer time range.'
          }
        />

        <section className="card feed">
          <div className="ph" style={{ marginBottom: 6 }}>
            <h2>{isVie ? 'Hoạt động trực tiếp' : 'Live activity'}</h2>
            <span className="live">Live</span>
          </div>
          {recentTransactions.length === 0 ? (
            <div className="empty sm">
              <span>{isVie ? 'Chưa có hoạt động nào.' : 'No activity yet.'}</span>
            </div>
          ) : (
            recentTransactions.slice(0, 7).map((tx) => (
              <div className="ev" key={tx.id}>
                <span className="chipico">
                  <svg className="ico" viewBox="0 0 24 24">
                    <rect x="2" y="5" width="20" height="14" rx="2" />
                    <path d="M2 10h20" />
                  </svg>
                </span>
                <div className="tx">
                  <b>{tx.userName || (isVie ? 'Thành viên' : 'Member')}</b> {tx.type}
                  <small>
                    {tx.note || (isVie ? 'Ví giao dịch' : 'Wallet transaction')} · {timeAgo(tx.createdAt, isVie)}
                  </small>
                </div>
                <span className={`amt${isCredit(tx) ? '' : ' a'}`}>
                  {isCredit(tx) ? '+' : '-'}
                  {tx.amount.toLocaleString(isVie ? 'vi-VN' : 'en-US')} ₫
                </span>
              </div>
            ))
          )}
        </section>
      </div>

      <AdminDrawer
        open={!!selectedTx}
        onClose={() => setSelectedTx(null)}
        title={selectedTx ? formatMoney(selectedTx.amount, isVie) : ''}
        subtitle={selectedTx ? `${selectedTx.userName} · ${formatUniformDateTime(selectedTx.createdAt)}` : ''}
        badge={
          selectedTx ? <StatusBadge label={selectedTx.type} tone={isCredit(selectedTx) ? 'g' : 'n'} /> : undefined
        }
      >
        {selectedTx ? (
          <div className="sec">
            <h4>{isVie ? 'Chi tiết giao dịch' : 'Transaction details'}</h4>
            <dl className="kv">
              <dt>{isVie ? 'Người dùng' : 'User'}</dt>
              <dd>
                {selectedTx.userName} ({selectedTx.userEmail})
              </dd>
              <dt>{isVie ? 'Loại' : 'Type'}</dt>
              <dd>{selectedTx.type}</dd>
              <dt>{isVie ? 'Chiều' : 'Direction'}</dt>
              <dd>{isCredit(selectedTx) ? (isVie ? 'Tiền vào' : 'Incoming') : isVie ? 'Tiền ra' : 'Outgoing'}</dd>
              <dt>{isVie ? 'Số tiền' : 'Amount'}</dt>
              <dd>{selectedTx.amount.toLocaleString(isVie ? 'vi-VN' : 'en-US')} ₫</dd>
              <dt>{isVie ? 'Số dư sau' : 'Balance after'}</dt>
              <dd>{selectedTx.balanceAfter.toLocaleString(isVie ? 'vi-VN' : 'en-US')} ₫</dd>
              <dt>{isVie ? 'Ghi chú' : 'Note'}</dt>
              <dd>{selectedTx.note || '—'}</dd>
              <dt>{isVie ? 'Thời gian' : 'Time'}</dt>
              <dd>{formatUniformDateTime(selectedTx.createdAt)}</dd>
            </dl>
          </div>
        ) : null}
      </AdminDrawer>
    </>
  );
}

export default AdminDashboardConsole;
