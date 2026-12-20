'use client';

import React from 'react';
import Link from 'next/link';
import { useLanguage } from '@/context/language-context';
import type { AuctionListItemDto } from '../types/auction.types';
import type {
  MonthlyPoint,
  PriceBucket,
  StatusSlice,
  StyleBreakdown,
} from '../utils/auction-statistics';

const VND = new Intl.NumberFormat('vi-VN');

export function formatVnd(value: number): string {
  return `${VND.format(Math.round(value))} ₫`;
}

/** Nhãn trục tung rút gọn — đủ đọc xu hướng, số đầy đủ nằm ở tooltip từng cột. */
export function formatCompactVnd(value: number): string {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)} tỷ`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)} tr`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}k`;
  return String(Math.round(value));
}

/**
 * Biểu đồ cột doanh thu (tổng giá chốt) theo tháng của các phiên người dùng đã tạo.
 * Vẽ SVG trực tiếp như `RevenueChart` của module payment — repo không có thư viện chart.
 */
export function MonthlyRevenueChart({ points }: { points: MonthlyPoint[] }) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const W = 720;
  const H = 260;
  const PAD = { top: 18, right: 16, bottom: 38, left: 76 };

  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const maxValue = Math.max(1, ...points.map((p) => p.revenue));
  const step = innerW / Math.max(1, points.length);
  const barW = Math.max(8, Math.min(38, step * 0.56));
  const baseline = PAD.top + innerH;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
    ratio,
    value: maxValue * ratio,
    y: PAD.top + innerH - ratio * innerH,
  }));
  const labelStep = Math.max(1, Math.ceil(points.length / 8));

  if (points.every((p) => p.revenue === 0)) {
    return (
      <p className="muted" style={{ padding: '48px 0', textAlign: 'center', fontSize: 13 }}>
        {isVie ? 'Chưa có phiên nào chốt giá trong 12 tháng gần nhất.' : 'No settled auctions in the last 12 months.'}
      </p>
    );
  }

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={isVie ? 'Biểu đồ doanh thu theo tháng của các phiên đấu giá đã tạo' : 'Monthly auction revenue chart'}
        className="min-w-[560px] h-[260px] w-full"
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
            <text x={PAD.left - 10} y={tick.y + 4} textAnchor="end" fontSize="11" fill="#746A5F">
              {formatCompactVnd(tick.value)}
            </text>
          </g>
        ))}

        {points.map((point, index) => {
          const x = PAD.left + index * step + (step - barW) / 2;
          const h = (point.revenue / maxValue) * innerH;
          const y = baseline - h;
          return (
            <g key={point.key}>
              {point.revenue > 0 && (
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={h}
                  rx={4}
                  fill="#8A6A1F"
                  opacity={0.85}
                >
                  <title>{`${point.label}: ${formatVnd(point.revenue)} · ${point.sold}/${point.total} phiên bán được`}</title>
                </rect>
              )}
              {point.revenue === 0 && (
                <rect x={x} y={baseline - 1.5} width={barW} height={1.5} rx={1} fill="#C3B7A6" />
              )}
              {index % labelStep === 0 && (
                <text
                  x={x + barW / 2}
                  y={baseline + 18}
                  textAnchor="middle"
                  fontSize="11"
                  fill="#746A5F"
                >
                  {point.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/**
 * Biểu đồ vành khuyên phân bố phiên theo trạng thái + chú giải có số phiên và tỷ trọng.
 */
export function StatusDonutChart({ slices }: { slices: StatusSlice[] }) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const total = slices.reduce((sum, slice) => sum + slice.count, 0);
  const R = 54;
  const STROKE = 20;
  const C = 2 * Math.PI * R;
  let offset = 0;

  if (total === 0) {
    return (
      <p className="muted" style={{ padding: '32px 0', textAlign: 'center', fontSize: 13 }}>
        {isVie ? 'Chưa có phiên đấu giá nào để thống kê.' : 'No auctions to summarize yet.'}
      </p>
    );
  }

  return (
    <div className="flex flex-col items-center gap-5">
      <svg
        viewBox="0 0 140 140"
        role="img"
        aria-label={isVie ? 'Phân bố phiên đấu giá theo trạng thái' : 'Auction status distribution'}
        className="h-[168px] w-[168px] shrink-0"
      >
        <circle cx="70" cy="70" r={R} fill="none" stroke="#F0E7D8" strokeWidth={STROKE} />
        {slices.map((slice) => {
          const len = (slice.count / total) * C;
          const dash = `${len} ${C - len}`;
          const circle = (
            <circle
              key={slice.status}
              cx="70"
              cy="70"
              r={R}
              fill="none"
              stroke={slice.color}
              strokeWidth={STROKE}
              strokeDasharray={dash}
              strokeDashoffset={-offset}
              transform="rotate(-90 70 70)"
            >
              <title>{`${slice.label}: ${slice.count} phiên (${((slice.count / total) * 100).toFixed(1)}%)`}</title>
            </circle>
          );
          offset += len;
          return circle;
        })}
        <text x="70" y="68" textAnchor="middle" fontSize="24" fontWeight="600" fill="#241F1A">
          {total}
        </text>
        <text x="70" y="86" textAnchor="middle" fontSize="12" fill="#746A5F">
          {isVie ? 'phiên' : 'auctions'}
        </text>
      </svg>

      <ul className="flex w-full min-w-0 flex-col gap-2.5">
        {slices.map((slice) => (
          <li key={slice.status} className="flex items-center gap-2.5 text-[13px]">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ background: slice.color }}
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1 truncate text-[#241F1A]">{isVie ? slice.label : slice.status}</span>
            <span className="font-semibold tabular-nums text-[#241F1A]">{slice.count}</span>
            <span className="w-12 text-right tabular-nums text-[#746A5F]">
              {((slice.count / total) * 100).toFixed(0)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Top phiên theo một chỉ số (lượt đặt giá hoặc lượt theo dõi) — mỗi dòng bấm được
 * để sang trang chi tiết phiên.
 */
export function TopAuctionsBars({
  auctions,
  metric = 'bids',
}: {
  auctions: AuctionListItemDto[];
  metric?: 'bids' | 'watches';
}) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  if (auctions.length === 0) {
    return (
      <p className="muted" style={{ padding: '24px 0', textAlign: 'center', fontSize: 13 }}>
        {isVie ? 'Chưa có phiên đấu giá nào.' : 'No auctions yet.'}
      </p>
    );
  }

  const valueOf = (a: AuctionListItemDto) => (metric === 'bids' ? a.bidCount ?? 0 : a.watchCount ?? 0);
  const maxValue = Math.max(1, ...auctions.map(valueOf));

  return (
    <ul className="flex flex-col gap-1">
      {auctions.map((auction) => {
        const value = valueOf(auction);
        const pct = Math.max(4, Math.round((value / maxValue) * 100));
        return (
          <li key={auction.auctionId}>
            <Link
              href={`/auctions/${auction.auctionId}`}
              className="flex items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-[#F7F2E9]"
            >
              <span className="w-[38%] min-w-0 truncate text-[13px] font-medium text-[#241F1A]">
                {auction.artwork?.artworkTitle || (isVie ? 'Phiên đấu giá' : 'Auction')}
              </span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-[#F0E7D8]">
                <span
                  className="block h-full rounded-full"
                  style={{ width: `${pct}%`, background: metric === 'bids' ? '#8A6A1F' : '#2C6A86' }}
                />
              </span>
              <span className="w-24 text-right text-[13px] font-semibold tabular-nums text-[#241F1A]">
                {value} {isVie ? 'lượt' : metric === 'bids' ? 'bids' : 'watches'}
              </span>
              <span className="hidden w-24 text-right text-[12.5px] tabular-nums text-[#746A5F] sm:inline">
                {formatVnd(auction.finalPrice ?? auction.currentPrice)}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

const SESSION_SERIES = [
  { key: 'created', label: 'Mở mới', color: '#2C6A86' },
  { key: 'total', label: 'Kết thúc', color: '#8A6A1F' },
  { key: 'sold', label: 'Bán được', color: '#2F6B63' },
] as const;

/** Số phiên mở mới / kết thúc / bán được theo tháng — cột nhóm 3 chuỗi. */
export function MonthlySessionsChart({ points }: { points: MonthlyPoint[] }) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const sessionSeries = [
    { key: 'created', label: isVie ? 'Mở mới' : 'Created', color: '#2C6A86' },
    { key: 'total', label: isVie ? 'Kết thúc' : 'Ended', color: '#8A6A1F' },
    { key: 'sold', label: isVie ? 'Bán được' : 'Sold', color: '#2F6B63' },
  ] as const;
  const W = 720;
  const H = 240;
  const PAD = { top: 14, right: 16, bottom: 36, left: 40 };
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const maxValue = Math.max(1, ...points.map((p) => Math.max(p.created, p.total, p.sold)));
  const step = innerW / Math.max(1, points.length);
  const groupW = step * 0.72;
  const barW = Math.max(4, groupW / SESSION_SERIES.length - 2);
  const baseline = PAD.top + innerH;
  const labelStep = Math.max(1, Math.ceil(points.length / 8));
  const ticks = [0, 0.5, 1].map((ratio) => ({
    ratio,
    value: Math.round(maxValue * ratio),
    y: PAD.top + innerH - ratio * innerH,
  }));

  if (points.every((p) => p.created === 0 && p.total === 0 && p.sold === 0)) {
    return (
      <p className="muted" style={{ padding: '48px 0', textAlign: 'center', fontSize: 13 }}>
        {isVie ? 'Chưa có phiên nào trong 12 tháng gần nhất.' : 'No auctions in the last 12 months.'}
      </p>
    );
  }

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={isVie ? 'Biểu đồ số phiên mở mới, kết thúc và bán được theo tháng' : 'Monthly auctions chart'}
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
              {tick.value}
            </text>
          </g>
        ))}

        {points.map((point, index) => {
          const groupX = PAD.left + index * step + (step - groupW) / 2;
          return (
            <g key={point.key}>
              {sessionSeries.map((series, si) => {
                const value = point[series.key];
                if (value <= 0) return null;
                const h = (value / maxValue) * innerH;
                return (
                  <rect
                    key={series.key}
                    x={groupX + si * (barW + 2)}
                    y={baseline - h}
                    width={barW}
                    height={h}
                    rx={3}
                    fill={series.color}
                    opacity={0.9}
                  >
                    <title>{`${point.label} · ${series.label}: ${value} ${isVie ? 'phiên' : 'auctions'}`}</title>
                  </rect>
                );
              })}
              {index % labelStep === 0 && (
                <text
                  x={groupX + groupW / 2}
                  y={baseline + 16}
                  textAnchor="middle"
                  fontSize="11"
                  fill="#746A5F"
                >
                  {point.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-2 pt-1 text-[12px] text-[#746A5F]">
        {sessionSeries.map((series) => (
          <span key={series.key} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: series.color }} />
            {series.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Tỉ lệ bán được (%) theo tháng — đường gấp khúc trên các tháng có phiên kết thúc. */
export function MonthlySellThroughChart({ points }: { points: MonthlyPoint[] }) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const W = 720;
  const H = 240;
  const PAD = { top: 18, right: 16, bottom: 36, left: 48 };
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const step = innerW / Math.max(1, points.length);
  const baseline = PAD.top + innerH;
  const labelStep = Math.max(1, Math.ceil(points.length / 8));

  const coords = points
    .map((point, index) => {
      if (point.total <= 0) return null;
      const rate = point.sold / point.total;
      return {
        key: point.key,
        label: point.label,
        rate,
        sold: point.sold,
        total: point.total,
        x: PAD.left + index * step + step / 2,
        y: PAD.top + innerH - rate * innerH,
      };
    })
    .filter((c): c is NonNullable<typeof c> => c !== null);

  if (coords.length === 0) {
    return (
      <p className="muted" style={{ padding: '48px 0', textAlign: 'center', fontSize: 13 }}>
        {isVie ? 'Chưa có phiên nào kết thúc để tính tỉ lệ bán được.' : 'No ended auctions to compute sell-through rate.'}
      </p>
    );
  }

  let linePath = '';
  coords.forEach((c, i) => {
    linePath += `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)} `;
  });

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={isVie ? 'Biểu đồ tỉ lệ bán được theo tháng' : 'Monthly sell-through rate chart'}
        className="min-w-[560px] h-[240px] w-full"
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
                {Math.round(ratio * 100)}%
              </text>
            </g>
          );
        })}

        <path d={linePath} fill="none" stroke="#B24A26" strokeWidth="2" strokeLinejoin="round" />

        {coords.map((c, i) => (
          <g key={c.key}>
            <circle cx={c.x} cy={c.y} r="3.5" fill="#fff" stroke="#B24A26" strokeWidth="1.6">
              <title>{`${c.label}: ${Math.round(c.rate * 100)}% (${c.sold}/${c.total} phiên)`}</title>
            </circle>
            {i % labelStep === 0 && (
              <text x={c.x} y={baseline + 16} textAnchor="middle" fontSize="11" fill="#746A5F">
                {c.label}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}

/** Phân bố số phiên bán được theo khoảng giá chốt — cột dọc. */
export function PriceDistributionChart({ buckets }: { buckets: PriceBucket[] }) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const totalCount = buckets.reduce((sum, b) => sum + b.count, 0);
  if (totalCount === 0) {
    return (
      <p className="muted" style={{ padding: '48px 0', textAlign: 'center', fontSize: 13 }}>
        {isVie ? 'Chưa có phiên nào chốt giá để phân bố theo khoảng giá.' : 'No settled auctions to display price distribution.'}
      </p>
    );
  }

  const W = 720;
  const H = 240;
  const PAD = { top: 18, right: 16, bottom: 42, left: 40 };
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const maxCount = Math.max(1, ...buckets.map((b) => b.count));
  const step = innerW / buckets.length;
  const barW = Math.min(56, step * 0.56);
  const baseline = PAD.top + innerH;
  const ticks = [0, 0.5, 1].map((ratio) => ({
    ratio,
    value: Math.round(maxCount * ratio),
    y: PAD.top + innerH - ratio * innerH,
  }));

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Biểu đồ phân bố giá chốt theo khoảng giá"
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
              {tick.value}
            </text>
          </g>
        ))}

        {buckets.map((bucket, index) => {
          const x = PAD.left + index * step + (step - barW) / 2;
          const h = (bucket.count / maxCount) * innerH;
          return (
            <g key={bucket.label}>
              {bucket.count > 0 ? (
                <rect x={x} y={baseline - h} width={barW} height={h} rx={4} fill="#5F3F86" opacity={0.88}>
                  <title>{`${bucket.label}: ${bucket.count} phiên · ${formatVnd(bucket.revenue)}`}</title>
                </rect>
              ) : (
                <rect x={x} y={baseline - 1.5} width={barW} height={1.5} rx={1} fill="#C3B7A6" />
              )}
              {bucket.count > 0 && (
                <text
                  x={x + barW / 2}
                  y={baseline - h - 6}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="600"
                  fill="#241F1A"
                >
                  {bucket.count}
                </text>
              )}
              <text x={x + barW / 2} y={baseline + 16} textAnchor="middle" fontSize="10.5" fill="#746A5F">
                {bucket.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** Lượt đặt giá theo tháng (cột) — tooltip kèm lượt theo dõi. */
export function MonthlyBidsChart({ points }: { points: MonthlyPoint[] }) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const W = 720;
  const H = 240;
  const PAD = { top: 18, right: 16, bottom: 36, left: 44 };
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const maxValue = Math.max(1, ...points.map((p) => p.bids));
  const step = innerW / Math.max(1, points.length);
  const barW = Math.max(8, Math.min(38, step * 0.56));
  const baseline = PAD.top + innerH;
  const labelStep = Math.max(1, Math.ceil(points.length / 8));
  const ticks = [0, 0.5, 1].map((ratio) => ({
    ratio,
    value: Math.round(maxValue * ratio),
    y: PAD.top + innerH - ratio * innerH,
  }));

  if (points.every((p) => p.bids === 0)) {
    return (
      <p className="muted" style={{ padding: '48px 0', textAlign: 'center', fontSize: 13 }}>
        {isVie ? 'Chưa có lượt đặt giá nào trong 12 tháng gần nhất.' : 'No bids in the last 12 months.'}
      </p>
    );
  }

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={isVie ? 'Biểu đồ lượt đặt giá theo tháng' : 'Monthly bids chart'}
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
              {tick.value}
            </text>
          </g>
        ))}

        {points.map((point, index) => {
          const x = PAD.left + index * step + (step - barW) / 2;
          const h = (point.bids / maxValue) * innerH;
          return (
            <g key={point.key}>
              {point.bids > 0 ? (
                <rect x={x} y={baseline - h} width={barW} height={h} rx={4} fill="#5F3F86" opacity={0.85}>
                  <title>{`${point.label}: ${point.bids} lượt đặt giá · ${point.watches} lượt theo dõi`}</title>
                </rect>
              ) : (
                <rect x={x} y={baseline - 1.5} width={barW} height={1.5} rx={1} fill="#C3B7A6" />
              )}
              {index % labelStep === 0 && (
                <text
                  x={x + barW / 2}
                  y={baseline + 16}
                  textAnchor="middle"
                  fontSize="11"
                  fill="#746A5F"
                >
                  {point.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** Phân bố phiên theo phong cách tác phẩm — thanh ngang. */
export function StyleBreakdownBars({ styles }: { styles: StyleBreakdown[] }) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  if (styles.length === 0) {
    return (
      <p className="muted" style={{ padding: '24px 0', textAlign: 'center', fontSize: 13 }}>
        {isVie ? 'Chưa có dữ liệu phong cách.' : 'No style data yet.'}
      </p>
    );
  }

  const maxCount = Math.max(1, ...styles.map((s) => s.count));

  return (
    <ul className="flex flex-col gap-1">
      {styles.map((item) => {
        const pct = Math.max(4, Math.round((item.count / maxCount) * 100));
        return (
          <li key={item.style} className="flex items-center gap-3 px-2 py-2">
            <span
              className="w-[34%] min-w-0 truncate text-[13px] font-medium text-[#241F1A]"
              title={item.style}
            >
              {item.style}
            </span>
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-[#F0E7D8]">
              <span
                className="block h-full rounded-full bg-[#5F3F86]"
                style={{ width: `${pct}%` }}
              />
            </span>
            <span className="w-20 text-right text-[13px] font-semibold tabular-nums text-[#241F1A]">
              {item.count} phiên
            </span>
            <span className="hidden w-28 text-right text-[12.5px] tabular-nums text-[#746A5F] sm:inline">
              {item.sold} bán · {formatVnd(item.revenue)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

