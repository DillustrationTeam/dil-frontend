'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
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

function formatMonthLabel(iso: string, isVie: boolean, short = false): string {
  const d = new Date(iso);
  if (isVie) return short ? `Th${d.getMonth() + 1}` : `Th${d.getMonth() + 1} ${d.getFullYear()}`;
  const monthsEn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return short ? monthsEn[d.getMonth()] : `${monthsEn[d.getMonth()]} ${d.getFullYear()}`;
}

function formatDayMonth(iso: string): string {
  const d = new Date(iso);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}`;
}

function aggregateChartSeries(
  trend: AdminDailyRevenueDto[],
  days: number,
  isVie: boolean,
): Array<{ date: string; label: string; tipLabel: string; gmv: number }> {
  const sorted = [...trend].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  if (sorted.length === 0) return [];

  if (days >= 180) {
    const buckets = new Map<string, { date: string; gmv: number }>();
    for (const d of sorted) {
      const key = d.date.slice(0, 7);
      const existing = buckets.get(key);
      if (existing) {
        existing.gmv += toNum(d.gmv);
        if (d.date > existing.date) existing.date = d.date;
      } else {
        buckets.set(key, { date: d.date, gmv: toNum(d.gmv) });
      }
    }
    const list = [...buckets.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, v]) => v);
    const short = list.length > 6;
    return list.map((b) => ({
      date: b.date,
      label: formatMonthLabel(b.date, isVie, short),
      tipLabel: formatMonthLabel(b.date, isVie, false),
      gmv: b.gmv,
    }));
  }

  const chunkSize = days >= 60 ? 7 : days >= 14 ? 4 : 1;
  if (chunkSize === 1) {
    return sorted.map((d) => ({
      date: d.date,
      label: formatDayMonth(d.date),
      tipLabel: formatDayMonth(d.date),
      gmv: toNum(d.gmv),
    }));
  }

  const out: Array<{ date: string; label: string; tipLabel: string; gmv: number }> = [];
  for (let i = 0; i < sorted.length; i += chunkSize) {
    const chunk = sorted.slice(i, i + chunkSize);
    const gmv = chunk.reduce((sum, item) => sum + toNum(item.gmv), 0);
    const start = chunk[0].date;
    const end = chunk[chunk.length - 1].date;
    out.push({
      date: end,
      label: formatDayMonth(start),
      tipLabel: start === end ? formatDayMonth(start) : `${formatDayMonth(start)} - ${formatDayMonth(end)}`,
      gmv,
    });
  }
  return out;
}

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

const toNum = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

function BarSparkline({ values }: { values: number[] }) {
  const pts = (values.length > 0 ? values : [0, 0, 0, 0, 0, 0, 0]).map(toNum);
  const max = Math.max(...pts, 1);
  const n = pts.length;
  const slot = 240 / n;
  const barW = Math.max(2, Math.min(8, slot * 0.56));
  return (
    <svg className="spark" viewBox="0 0 240 36" preserveAspectRatio="none" aria-hidden="true">
      {pts.map((v, i) => {
        const h = Math.max(2, (v / max) * 30);
        const x = i * slot + (slot - barW) / 2;
        const y = 36 - h;
        const isLast = i === n - 1;
        return (
          <rect
            key={i}
            x={x}
            y={y}
            width={barW}
            height={h}
            rx={Math.min(2, barW / 2)}
            fill="#12B76A"
            fillOpacity={isLast ? 1 : 0.55}
          />
        );
      })}
    </svg>
  );
}

function computePeriodDelta(values: number[]): { pct: number; up: boolean } {
  const safe = values.map(toNum);
  if (safe.length < 2) return { pct: 0, up: true };
  const mid = Math.floor(safe.length / 2);
  const prev = safe.slice(0, mid).reduce((a, b) => a + b, 0);
  const curr = safe.slice(mid).reduce((a, b) => a + b, 0);
  if (prev === 0 && curr === 0) return { pct: 0, up: true };
  if (prev === 0) return { pct: 100, up: curr >= 0 };
  const pct = ((curr - prev) / prev) * 100;
  return { pct: Number.isFinite(pct) ? pct : 0, up: pct >= 0 };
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
  const [lifecycleTab, setLifecycleTab] = useState<'commission' | 'auction' | 'trade'>('commission');
  const [lifecycleMenuOpen, setLifecycleMenuOpen] = useState(false);
  const lifecycleDdRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!lifecycleMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (lifecycleDdRef.current && !lifecycleDdRef.current.contains(e.target as Node)) {
        setLifecycleMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLifecycleMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [lifecycleMenuOpen]);

  const renderLifecycleIcon = (key: string) => {
    if (key === 'commission') {
      return (
        <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2a10 10 0 1 0 0 20 2 2 0 0 0 2-2v-.5a1.5 1.5 0 0 1 1.5-1.5H18a4 4 0 0 0 4-4c0-5.5-4.5-10-10-10z" />
        </svg>
      );
    }
    if (key === 'auction') {
      return (
        <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M14 13l-8.5 8.5a1.5 1.5 0 0 1-2.1-2.1L12 11" />
          <path d="M16 16l6-6-6-6-6 6z" />
        </svg>
      );
    }
    return (
      <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M7 16V4m0 0L3 8m4-4l4 4M17 8v12m0 0l4-4m-4 4l-4-4" />
      </svg>
    );
  };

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
  const [periodOffset, setPeriodOffset] = useState(0);

  const [chartHistory, setChartHistory] = useState<AdminDailyRevenueDto[]>([]);
  useEffect(() => {
    let active = true;
    adminDashboardService
      .getOverview(365)
      .then((data) => {
        if (active) setChartHistory(data.revenueTrend || []);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setPeriodOffset(0);
    setHoverPoint(null);
  }, [days]);

  const sortedHistory = useMemo(() => {
    const src = chartHistory.length > 0 ? chartHistory : revenueTrend;
    return [...src].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  }, [chartHistory, revenueTrend]);

  const { chartSlice, canGoPrev, canGoNext } = useMemo(() => {
    if (sortedHistory.length === 0) {
      return { chartSlice: [] as AdminDailyRevenueDto[], canGoPrev: false, canGoNext: false };
    }
    const winSize = Math.max(1, days);
    const total = sortedHistory.length;
    const endIdx = Math.max(0, total - periodOffset * winSize);
    const startIdx = Math.max(0, endIdx - winSize);
    return {
      chartSlice: sortedHistory.slice(startIdx, endIdx),
      canGoPrev: startIdx > 0,
      canGoNext: periodOffset > 0,
    };
  }, [sortedHistory, days, periodOffset]);

  const chartSeries = useMemo(
    () => aggregateChartSeries(chartSlice, days, isVie),
    [chartSlice, days, isVie],
  );

  const chartRangeLabel =
    chartSeries.length === 0
      ? ''
      : chartSeries.length === 1
        ? chartSeries[0].tipLabel
        : days === 365
          ? `${formatMonthLabel(chartSeries[0].date, isVie)} - ${formatMonthLabel(chartSeries[chartSeries.length - 1].date, isVie)}`
          : `${formatDayMonth(chartSeries[0].date)} - ${formatDayMonth(chartSeries[chartSeries.length - 1].date)}`;

  const periodTotal = chartSeries.reduce((sum, d) => sum + d.gmv, 0);

  const gmvChart = useMemo(() => {
    if (!chartSeries.length) return null;
    const w = 800;
    const h = 220;
    const realMax = Math.max(0, ...chartSeries.map((d) => d.gmv));
    const hasData = realMax > 0;
    const magnitude = hasData ? Math.pow(10, Math.max(0, Math.floor(Math.log10(realMax)) - 1)) : 1;
    const niceMax = hasData ? Math.ceil(realMax / magnitude) * magnitude : 0;
    const step = chartSeries.length > 1 ? w / (chartSeries.length - 1) : w;
    const points = hasData
      ? chartSeries.map((d, idx) => ({
          x: idx * step,
          y: h - (d.gmv / niceMax) * (h - 10) - 10,
          date: d.date,
          tipLabel: d.tipLabel,
          gmv: d.gmv,
        }))
      : [];
    const linePath = hasData
      ? points.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
      : '';
    const areaPath = hasData ? `${linePath} L${w} ${h} L0 ${h} Z` : '';
    const first = chartSeries[0]?.gmv ?? 0;
    const last = chartSeries[chartSeries.length - 1]?.gmv ?? 0;
    const trendPct = hasData ? (first > 0 ? ((last - first) / first) * 100 : last > 0 ? 100 : 0) : 0;
    const yTicks = hasData ? [niceMax, (niceMax * 2) / 3, niceMax / 3, 0] : [];
    const xLabels = chartSeries.map((d, idx) => ({ idx, label: d.label }));
    return { hasData, points, linePath, areaPath, trendPct, yTicks, xLabels };
  }, [chartSeries]);

  const rangeLabel =
    days === 7
      ? isVie ? '7N' : '7D'
      : days === 90
        ? isVie ? '90N' : '90D'
        : days === 365
          ? isVie ? '12T' : '12M'
          : isVie ? '30N' : '30D';
  const compareLabel =
    days === 7
      ? isVie ? 'so với tuần trước' : 'vs last week'
      : days === 90
        ? isVie ? 'so với quý trước' : 'vs last quarter'
        : days === 365
          ? isVie ? 'so với năm trước' : 'vs last year'
          : isVie ? 'so với tháng trước' : 'vs last month';

  // Sparkline thật cho 4 thẻ KPI — theo đúng khoảng ngày đang chọn ở trên (revenueTrend).
  const gmvValues = useMemo(() => revenueTrend.map((d) => toNum(d.gmv)), [revenueTrend]);
  const feeValues = useMemo(() => revenueTrend.map((d) => toNum(d.platformRevenue)), [revenueTrend]);
  const completedValues = useMemo(() => revenueTrend.map((d) => toNum(d.completedCount)), [revenueTrend]);
  const newUsersValues = useMemo(() => revenueTrend.map((d) => toNum(d.newUsersCount)), [revenueTrend]);

  const gmvSpark = useMemo(() => buildSparklinePath(gmvValues), [gmvValues]);
  const feeSpark = useMemo(() => buildSparklinePath(feeValues), [feeValues]);
  const newUsersSpark = useMemo(() => buildSparklinePath(newUsersValues), [newUsersValues]);

  const gmvDelta = useMemo(() => computePeriodDelta(gmvValues), [gmvValues]);
  const feeDelta = useMemo(() => computePeriodDelta(feeValues), [feeValues]);
  const completedDelta = useMemo(() => computePeriodDelta(completedValues), [completedValues]);
  const newUsersDelta = useMemo(() => computePeriodDelta(newUsersValues), [newUsersValues]);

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
    return groups.map((g) => {
      const statusSum = g.statuses.reduce((sum, s) => sum + toNum(s.value), 0);
      return {
        ...g,
        total: statusSum,
        statuses: g.statuses.map((s) => ({ ...s, pct: statusSum > 0 ? toNum(s.value) / statusSum : 0 })),
      };
    });
  }, [commissionMetrics, auctionMetrics, tradeMetrics, isVie]);

  const activeLifecycle = useMemo(
    () => lifecycleGroups.find((g) => g.key === lifecycleTab) ?? lifecycleGroups[0],
    [lifecycleGroups, lifecycleTab],
  );

  const lifecycleDonutSegments = useMemo(() => {
    const C = 2 * Math.PI * 56;
    const nonZero = activeLifecycle.statuses.filter((s) => s.value > 0);
    if (activeLifecycle.total <= 0 || nonZero.length === 0) return [];
    const gap = nonZero.length > 1 ? 3 : 0;
    let offset = 0;
    return nonZero.map((s) => {
      const segLen = (s.value / activeLifecycle.total) * C;
      const dash = Math.max(0, segLen - gap);
      const item = {
        key: s.key,
        color: s.color,
        dashArray: `${dash.toFixed(1)} ${(C - dash).toFixed(1)}`,
        dashOffset: -offset,
      };
      offset += segLen;
      return item;
    });
  }, [activeLifecycle]);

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
          <h1>{isVie ? 'Tổng quan Hệ thống & Chỉ số Tài chính' : 'System Overview & Financial KPIs'}</h1>
          <p className="crumb">
            {isVie
              ? 'Số liệu vận hành thời gian thực, tổng GMV, quỹ ký quỹ, doanh thu sàn và nhật ký hệ thống.'
              : 'Real-time operational metrics, total GMV, escrow liquidity, platform revenue, and live administrative audit trails.'}
          </p>
          {error ? <p className="crumb" style={{ color: 'var(--red)' }}>{error}</p> : null}
        </div>
        <div className="tools">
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
            { d: 7, l: isVie ? '7N' : '7D' },
            { d: 30, l: isVie ? '30N' : '30D' },
            { d: 90, l: isVie ? '90N' : '90D' },
            { d: 365, l: isVie ? '12T' : '12M' },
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
            GMV
            <span className="per">{rangeLabel}</span>
          </div>
          <div className="val">{formatMoney(financialKpis?.totalGmv ?? 0, isVie)}</div>
          <div className="delta">
            <span className={`pill ${gmvDelta.up ? 'up' : 'down'}`}>
              <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
                {gmvDelta.up ? <path d="M7 17L17 7M9 7h8v8" /> : <path d="M7 7l10 10M17 9v8H9" />}
              </svg>
              {Math.abs(gmvDelta.pct).toFixed(1).replace('.', isVie ? ',' : '.')}%
            </span>
            <span>{compareLabel}</span>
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
            <span className={`pill ${feeDelta.up ? 'up' : 'down'}`}>
              <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
                {feeDelta.up ? <path d="M7 17L17 7M9 7h8v8" /> : <path d="M7 7l10 10M17 9v8H9" />}
              </svg>
              {Math.abs(feeDelta.pct).toFixed(1).replace('.', isVie ? ',' : '.')}%
            </span>
            <span>{compareLabel}</span>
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
            {isVie ? 'Đơn hoàn tất' : 'Completed orders'}
            <span className="per">{rangeLabel}</span>
          </div>
          <div className="val">{(commissionMetrics?.completedCount ?? 0).toLocaleString(isVie ? 'vi-VN' : 'en-US')}</div>
          <div className="delta">
            <span className={`pill ${completedDelta.up ? 'up' : 'down'}`}>
              <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
                {completedDelta.up ? <path d="M7 17L17 7M9 7h8v8" /> : <path d="M7 7l10 10M17 9v8H9" />}
              </svg>
              {Math.abs(completedDelta.pct).toFixed(1).replace('.', isVie ? ',' : '.')}%
            </span>
            <span>{compareLabel}</span>
          </div>
          <BarSparkline values={completedValues} />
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
            <span className={`pill ${newUsersDelta.up ? 'up' : 'down'}`}>
              <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
                {newUsersDelta.up ? <path d="M7 17L17 7M9 7h8v8" /> : <path d="M7 7l10 10M17 9v8H9" />}
              </svg>
              {Math.abs(newUsersDelta.pct).toFixed(1).replace('.', isVie ? ',' : '.')}%
            </span>
            <span>
              {(userMetrics?.totalClients ?? 0).toLocaleString(isVie ? 'vi-VN' : 'en-US')} {isVie ? 'Khách hàng' : 'Client'} ·{' '}
              {(userMetrics?.totalCreators ?? 0).toLocaleString(isVie ? 'vi-VN' : 'en-US')} Creator
            </span>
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
                <b>{formatMoney(periodTotal, isVie)}</b>
                {gmvChart && gmvChart.hasData ? (
                  <span className={`trend ${gmvChart.trendPct >= 0 ? 'up' : 'down'}`}>
                    <svg className="ico" viewBox="0 0 24 24" style={{ width: 13, height: 13, strokeWidth: 2.4 }}>
                      <path d={gmvChart.trendPct >= 0 ? 'M7 17L17 7M7 7h10v10' : 'M7 7L17 17M17 7v10H7'} />
                    </svg>
                    {Math.abs(gmvChart.trendPct).toFixed(1).replace('.', isVie ? ',' : '.')}%
                  </span>
                ) : null}
                <span className="sub">{chartRangeLabel || '—'}</span>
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
                aria-label={isVie ? 'Khoảng thời gian hiển thị' : 'Time range shown'}
                style={{ borderRadius: 999, gap: 2 }}
              >
                <button
                  type="button"
                  onClick={() => setPeriodOffset((o) => o + 1)}
                  disabled={!canGoPrev}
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
                  {chartRangeLabel || rangeLabel}
                </span>
                <button
                  type="button"
                  onClick={() => setPeriodOffset((o) => Math.max(0, o - 1))}
                  disabled={!canGoNext}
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
                if (!gmvChart || !gmvChart.hasData || gmvChart.points.length === 0) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const frac = (e.clientX - rect.left) / rect.width;
                const idx = Math.round(frac * (gmvChart.points.length - 1));
                setHoverPoint(Math.max(0, Math.min(gmvChart.points.length - 1, idx)));
              }}
              onMouseLeave={() => setHoverPoint(null)}
            >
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
                {gmvChart && gmvChart.hasData ? (
                  <>
                    <path d={gmvChart.areaPath} fill="url(#gmvArea)" />
                    <path
                      d={gmvChart.linePath}
                      fill="none"
                      stroke="#882221"
                      strokeWidth="2.2"
                      vectorEffect="non-scaling-stroke"
                    />
                  </>
                ) : null}
              </svg>
              {gmvChart && gmvChart.hasData && hoverPoint !== null && gmvChart.points[hoverPoint]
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
                        {p.tipLabel}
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
          <div className="ph ph-center">
            <h2>{isVie ? 'Vòng đời giao dịch' : 'Transaction lifecycle'}</h2>
            <div className="lifecycle-dd" ref={lifecycleDdRef}>
              <button
                type="button"
                className="lifecycle-trigger"
                aria-haspopup="listbox"
                aria-expanded={lifecycleMenuOpen}
                onClick={() => setLifecycleMenuOpen((o) => !o)}
              >
                {renderLifecycleIcon(activeLifecycle.key)}
                <span>
                  {activeLifecycle.label} ({activeLifecycle.total.toLocaleString(isVie ? 'vi-VN' : 'en-US')})
                </span>
                <svg className="ico chev" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </button>
              {lifecycleMenuOpen ? (
                <div className="lifecycle-menu" role="listbox" aria-label={isVie ? 'Nghiệp vụ' : 'Business line'}>
                  {lifecycleGroups.map((g) => {
                    const isOn = g.key === activeLifecycle.key;
                    return (
                      <button
                        key={g.key}
                        type="button"
                        role="option"
                        aria-selected={isOn}
                        className={`lifecycle-opt${isOn ? ' on' : ''}`}
                        onClick={() => {
                          setLifecycleTab(g.key as 'commission' | 'auction' | 'trade');
                          setLifecycleMenuOpen(false);
                        }}
                      >
                        {renderLifecycleIcon(g.key)}
                        <span>
                          {g.label} ({g.total.toLocaleString(isVie ? 'vi-VN' : 'en-US')})
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </div>
          <div className="donut">
            <svg viewBox="0 0 150 150" aria-hidden="true">
              {lifecycleDonutSegments.length > 0 ? (
                lifecycleDonutSegments.map((seg) => (
                  <circle
                    key={seg.key}
                    cx="75"
                    cy="75"
                    r="56"
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="18"
                    strokeDasharray={seg.dashArray}
                    strokeDashoffset={seg.dashOffset}
                  />
                ))
              ) : (
                <circle cx="75" cy="75" r="56" fill="none" stroke="var(--line-soft)" strokeWidth="18" />
              )}
            </svg>
            <div className="c">
              <b>{activeLifecycle.total.toLocaleString(isVie ? 'vi-VN' : 'en-US')}</b>
              <small>{isVie ? 'Tổng' : 'Total'}</small>
            </div>
          </div>
          <div className="lst">
            {activeLifecycle.statuses.map((s) => (
              <div className="li li-4" key={s.key}>
                <i style={{ background: s.color }} />
                <span>{s.label}</span>
                <span className="p">{activeLifecycle.total > 0 ? `${Math.round(s.pct * 100)}%` : '0%'}</span>
                <span className="n">{s.value.toLocaleString(isVie ? 'vi-VN' : 'en-US')}</span>
              </div>
            ))}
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
