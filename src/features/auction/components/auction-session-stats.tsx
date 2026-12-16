'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { ChartColumn, ChevronDown, Eye, Gavel, TrendingUp, Trophy, Users } from 'lucide-react';
import { formatUniformDateTime } from '@/lib/date-utils';
import { auctionService } from '../services/auction.service';
import type { AuctionDetailDto, BidDto } from '../types/auction.types';
import { buildSessionStatistics } from '../utils/session-statistics';
import { formatCompactVnd, formatVnd } from './auction-stat-charts';

/** 10 trang × 100 lượt = 1000 lượt; quá nữa thì biểu đồ vẫn đủ hình dáng xu hướng. */
const MAX_PAGES = 10;

/**
 * Thống kê chi tiết của MỘT phiên đấu giá — chỉ render cho người tạo phiên (seller).
 * Số liệu lấy từ auction detail (participants/highestBid/bidCount) + toàn bộ lượt đặt giá
 * (nối cursor từng trang 100) để vẽ biểu đồ diễn biến giá.
 */
export function AuctionSessionStats({ auction }: { auction: AuctionDetailDto }) {
  const [bids, setBids] = useState<BidDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setLoading(true);
    (async () => {
      const acc: BidDto[] = [];
      let cursor: string | undefined;
      try {
        for (let page = 0; page < MAX_PAGES; page += 1) {
          const res = await auctionService.bids(auction.auctionId, cursor, undefined, 100);
          acc.push(...res.items);
          if (!res.nextCursor) break;
          cursor = res.nextCursor;
        }
      } catch {
        // lỗi tải lượt đặt giá: vẫn hiển thị KPI từ auction detail
      } finally {
        if (alive) {
          setBids(acc);
          setLoading(false);
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [open, auction.auctionId, auction.bidCount]);

  const stats = useMemo(() => buildSessionStatistics(auction, bids), [auction, bids]);

  return (
    <section className="mt-10 space-y-4 rounded-3xl border border-[#882221]/20 bg-[#FFFCF6]/80 p-5 md:p-6">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-3 text-left"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#882221]/10 text-[#882221]">
            <ChartColumn size={18} />
          </div>
          <div>
            <h2 className="font-h1 text-lg font-bold text-[#241F1A]">
              Thống kê chi tiết phiên đấu giá
            </h2>
            <p className="text-xs text-outline">
              Chỉ người tạo phiên (bạn) nhìn thấy mục này · {formatUniformDateTime(auction.endAt)}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#882221]/25 bg-[#882221]/10 px-3 py-1 text-[11.5px] font-semibold text-[#882221]">
          {open ? 'Thu gọn' : 'Xem thống kê'}
          <ChevronDown
            size={14}
            className={open ? 'rotate-180 transition-transform' : 'transition-transform'}
          />
        </span>
      </button>

      {open && (
      <>
      {/* KPI */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-4">
          <div className="flex items-center justify-between text-xs text-outline">
            Tổng lượt đặt giá <Gavel size={15} className="text-[#882221]" />
          </div>
          <div className="font-h1 mt-1.5 text-2xl font-bold text-[#241F1A]">
            {stats.totalBids.toLocaleString('vi-VN')}
          </div>
          <div className="mt-0.5 text-[11.5px] text-outline">
            {stats.uniqueBidders} người đã đặt giá
          </div>
        </div>

        <div className="rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-4">
          <div className="flex items-center justify-between text-xs text-outline">
            {auction.finalPrice ? 'Giá chốt' : 'Giá hiện tại'}{' '}
            <TrendingUp size={15} className="text-[#2F6B63]" />
          </div>
          <div className="font-h1 mt-1.5 text-2xl font-bold text-[#241F1A]">
            {formatVnd(auction.finalPrice ?? auction.currentPrice)}
          </div>
          <div className="mt-0.5 text-[11.5px] text-outline">
            {stats.priceGrowthPct >= 0 ? '+' : ''}
            {stats.priceGrowthPct.toFixed(1)}% so với giá khởi điểm
          </div>
        </div>

        <div className="rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-4">
          <div className="flex items-center justify-between text-xs text-outline">
            Số bước giá đã tăng <ChartColumn size={15} className="text-[#8A6A1F]" />
          </div>
          <div className="font-h1 mt-1.5 text-2xl font-bold text-[#241F1A]">
            {stats.stepsClimbed} bước
          </div>
          <div className="mt-0.5 text-[11.5px] text-outline">
            Bước giá +{formatVnd(auction.bidStep)}
          </div>
        </div>

        <div className="rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-4">
          <div className="flex items-center justify-between text-xs text-outline">
            Giá đặt cao nhất <Trophy size={15} className="text-[#8A6A1F]" />
          </div>
          <div className="font-h1 mt-1.5 text-2xl font-bold text-[#241F1A]">
            {formatVnd(stats.highestBid)}
          </div>
          <div className="mt-0.5 text-[11.5px] text-outline">
            Thấp nhất {formatVnd(stats.lowestBid)}
          </div>
        </div>

        <div className="rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-4">
          <div className="flex items-center justify-between text-xs text-outline">
            Giá đặt trung bình <Users size={15} className="text-[#2C6A86]" />
          </div>
          <div className="font-h1 mt-1.5 text-2xl font-bold text-[#241F1A]">
            {stats.avgBid > 0 ? formatVnd(stats.avgBid) : '—'}
          </div>
          <div className="mt-0.5 text-[11.5px] text-outline">
            Trên {stats.totalBids} lượt đặt giá
          </div>
        </div>

        <div className="rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-4">
          <div className="flex items-center justify-between text-xs text-outline">
            Lượt theo dõi phiên <Eye size={15} className="text-[#2C6A86]" />
          </div>
          <div className="font-h1 mt-1.5 text-2xl font-bold text-[#241F1A]">
            {auction.watchCount.toLocaleString('vi-VN')}
          </div>
          <div className="mt-0.5 text-[11.5px] text-outline">
            Giá khởi điểm {formatVnd(auction.startPrice)}
          </div>
        </div>
      </div>

      {/* Diễn biến giá */}
      <div className="rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-4 md:p-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-h1 text-sm font-bold text-[#241F1A]">Diễn biến giá đặt</h3>
          <span className="text-[11.5px] text-outline">
            {loading ? 'Đang tải lượt đặt giá…' : `${stats.trend.length} lượt · theo thời gian`}
          </span>
        </div>
        <PriceTrendChart points={stats.trend} />
      </div>

      {/* Cùng hàng: theo ngày + phân bố giá */}
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-4 md:p-5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-h1 text-sm font-bold text-[#241F1A]">Lượt đặt giá theo ngày</h3>
            <span className="text-[11.5px] text-outline">{stats.byDay.length} ngày có lượt đặt</span>
          </div>
          <BidsByDayChart days={stats.byDay} />
        </div>

        <div className="rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-4 md:p-5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-h1 text-sm font-bold text-[#241F1A]">Phân bố mức giá đặt</h3>
            <span className="text-[11.5px] text-outline">6 khoảng đều nhau</span>
          </div>
          <BidAmountHistogram buckets={stats.buckets} />
        </div>
      </div>

      {/* Người đặt giá nhiều nhất */}
      <div className="rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-4 md:p-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-h1 text-sm font-bold text-[#241F1A]">
            Người đặt giá nhiều nhất
          </h3>
          <span className="text-[11.5px] text-outline">Số lượt · giá cao nhất</span>
        </div>
        <TopBiddersBars bidders={stats.topBidders} />
      </div>
      </>
      )}
    </section>
  );
}

/* ------------------------------ biểu đồ SVG ------------------------------ */

interface TrendPoint {
  t: number;
  amount: number;
}
interface DayPointLike {
  key: string;
  label: string;
  count: number;
  maxAmount: number;
}
interface BidderLike {
  userId: string;
  fullName: string;
  bidCount: number;
  highestBid: number;
}
interface BucketLike {
  label: string;
  count: number;
}

function PriceTrendChart({ points }: { points: TrendPoint[] }) {
  if (points.length === 0) {
    return (
      <p className="muted" style={{ padding: '40px 0', textAlign: 'center', fontSize: 13 }}>
        Chưa có lượt đặt giá nào để vẽ diễn biến giá.
      </p>
    );
  }

  const W = 760;
  const H = 240;
  const PAD = { top: 18, right: 16, bottom: 36, left: 70 };
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;

  const amounts = points.map((p) => p.amount);
  const minVal = Math.min(...amounts);
  const maxVal = Math.max(...amounts);
  const span = Math.max(1, maxVal - minVal);
  const pad = span * 0.08;
  const lo = Math.max(0, minVal - pad);
  const hi = maxVal + pad;

  const stepX = points.length > 1 ? innerW / (points.length - 1) : 0;
  const coords = points.map((p, i) => ({
    x: PAD.left + (points.length > 1 ? i * stepX : innerW / 2),
    y: PAD.top + innerH - ((p.amount - lo) / (hi - lo)) * innerH,
    amount: p.amount,
    t: p.t,
  }));

  const baseline = PAD.top + innerH;
  const linePath = coords
    .map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    coords.length > 1
      ? `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${baseline.toFixed(1)} L${coords[0].x.toFixed(1)},${baseline.toFixed(1)} Z`
      : '';
  const ticks = [0, 0.5, 1].map((ratio) => ({
    ratio,
    value: lo + (hi - lo) * ratio,
    y: PAD.top + innerH - ratio * innerH,
  }));
  const labelStep = Math.max(1, Math.ceil(points.length / 6));

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Biểu đồ diễn biến giá đặt theo thời gian"
        className="min-w-[560px] h-[240px] w-full"
      >
        {ticks.map((tick) => (
          <g key={tick.ratio}>
            <line
              x1={PAD.left}
              y1={tick.y}
              x2={W - PAD.right}
              y2={tick.y}
              stroke="#EDE4D6"
              strokeDasharray={tick.ratio === 0 ? undefined : '3 4'}
            />
            <text x={PAD.left - 8} y={tick.y + 4} textAnchor="end" fontSize="11" fill="#746A5F">
              {formatCompactVnd(tick.value)}
            </text>
          </g>
        ))}

        {areaPath && <path d={areaPath} fill="#882221" opacity="0.08" />}
        <path d={linePath} fill="none" stroke="#882221" strokeWidth="2" strokeLinejoin="round" />

        {coords.map((c, i) => (
          <g key={`${c.t}-${i}`}>
            <circle cx={c.x} cy={c.y} r="3.2" fill="#fff" stroke="#882221" strokeWidth="1.5">
              <title>{`${formatVnd(c.amount)} · ${formatUniformDateTime(c.t)}`}</title>
            </circle>
            {i % labelStep === 0 && (
              <text x={c.x} y={baseline + 16} textAnchor="middle" fontSize="10.5" fill="#746A5F">
                {formatUniformDateTime(c.t).replace(/^\d{2}\/\d{2}\/\d{4}\s/, '')}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}

function BidsByDayChart({ days }: { days: DayPointLike[] }) {
  if (days.length === 0) {
    return (
      <p className="muted" style={{ padding: '40px 0', textAlign: 'center', fontSize: 13 }}>
        Chưa có lượt đặt giá nào.
      </p>
    );
  }

  const W = 760;
  const H = 220;
  const PAD = { top: 16, right: 16, bottom: 34, left: 40 };
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const maxCount = Math.max(1, ...days.map((d) => d.count));
  const step = innerW / days.length;
  const barW = Math.min(46, step * 0.6);
  const baseline = PAD.top + innerH;
  const labelStep = Math.max(1, Math.ceil(days.length / 10));

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Biểu đồ lượt đặt giá theo ngày"
        className="min-w-[520px] h-[220px] w-full"
      >
        {[0, 1].map((ratio) => {
          const y = PAD.top + innerH - ratio * innerH;
          return (
            <g key={ratio}>
              <line
                x1={PAD.left}
                y1={y}
                x2={W - PAD.right}
                y2={y}
                stroke="#EDE4D6"
                strokeDasharray={ratio === 0 ? undefined : '3 4'}
              />
              <text x={PAD.left - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#746A5F">
                {Math.round(maxCount * ratio)}
              </text>
            </g>
          );
        })}

        {days.map((d, i) => {
          const x = PAD.left + i * step + (step - barW) / 2;
          const h = (d.count / maxCount) * innerH;
          return (
            <g key={d.key}>
              <rect x={x} y={baseline - h} width={barW} height={h} rx={4} fill="#2C6A86" opacity={0.85}>
                <title>{`${d.label}: ${d.count} lượt · cao nhất ${formatVnd(d.maxAmount)}`}</title>
              </rect>
              {i % labelStep === 0 && (
                <text x={x + barW / 2} y={baseline + 15} textAnchor="middle" fontSize="10.5" fill="#746A5F">
                  {d.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function BidAmountHistogram({ buckets }: { buckets: BucketLike[] }) {
  const total = buckets.reduce((s, b) => s + b.count, 0);
  if (total === 0) {
    return (
      <p className="muted" style={{ padding: '40px 0', textAlign: 'center', fontSize: 13 }}>
        Chưa có lượt đặt giá nào.
      </p>
    );
  }

  const W = 760;
  const H = 220;
  const PAD = { top: 18, right: 16, bottom: 36, left: 40 };
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const maxCount = Math.max(1, ...buckets.map((b) => b.count));
  const step = innerW / buckets.length;
  const barW = Math.min(64, step * 0.58);
  const baseline = PAD.top + innerH;

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Biểu đồ phân bố mức giá đặt"
        className="min-w-[520px] h-[220px] w-full"
      >
        {[0, 0.5, 1].map((ratio) => {
          const y = PAD.top + innerH - ratio * innerH;
          return (
            <g key={ratio}>
              <line
                x1={PAD.left}
                y1={y}
                x2={W - PAD.right}
                y2={y}
                stroke="#EDE4D6"
                strokeDasharray={ratio === 0 ? undefined : '3 4'}
              />
              <text x={PAD.left - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#746A5F">
                {Math.round(maxCount * ratio)}
              </text>
            </g>
          );
        })}

        {buckets.map((b, i) => {
          const x = PAD.left + i * step + (step - barW) / 2;
          const h = (b.count / maxCount) * innerH;
          return (
            <g key={`${b.label}-${i}`}>
              <rect x={x} y={baseline - h} width={barW} height={h} rx={4} fill="#8A6A1F" opacity={0.85}>
                <title>{`${b.label}: ${b.count} lượt`}</title>
              </rect>
              {b.count > 0 && (
                <text x={x + barW / 2} y={baseline - h - 6} textAnchor="middle" fontSize="11" fontWeight="600" fill="#241F1A">
                  {b.count}
                </text>
              )}
              <text x={x + barW / 2} y={baseline + 15} textAnchor="middle" fontSize="10" fill="#746A5F">
                {b.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function TopBiddersBars({ bidders }: { bidders: BidderLike[] }) {
  if (bidders.length === 0) {
    return (
      <p className="muted" style={{ padding: '24px 0', textAlign: 'center', fontSize: 13 }}>
        Chưa có người đặt giá.
      </p>
    );
  }
  const maxCount = Math.max(1, ...bidders.map((b) => b.bidCount));

  return (
    <ul className="flex flex-col gap-1">
      {bidders.map((b) => {
        const pct = Math.max(4, Math.round((b.bidCount / maxCount) * 100));
        return (
          <li key={b.userId} className="flex items-center gap-3 px-2 py-2.5">
            <span className="w-[30%] min-w-0 truncate text-[13px] font-medium text-[#241F1A]">
              {b.fullName}
            </span>
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-[#F0E7D8]">
              <span className="block h-full rounded-full bg-[#882221]" style={{ width: `${pct}%` }} />
            </span>
            <span className="w-20 text-right text-[13px] font-semibold tabular-nums text-[#241F1A]">
              {b.bidCount} lượt
            </span>
            <span className="hidden w-28 text-right text-[12.5px] tabular-nums text-[#746A5F] sm:inline">
              {formatVnd(b.highestBid)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
