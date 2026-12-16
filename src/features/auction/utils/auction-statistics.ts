import type { AuctionListItemDto } from '../types/auction.types';
import { auctionStatusLabels } from '../types/auction.types';

/**
 * Thống kê tổng hợp cho trang "Thống kê phiên đấu giá đã tạo".
 *
 * Toàn bộ số liệu tính ở client từ danh sách phiên người dùng đã tạo
 * (GET /auctions?sellerId=…&status=…) — backend chưa có endpoint thống kê riêng
 * cho người bán nên không thêm thứ gì mới ở API.
 */

/** Thứ tự hiển thị trạng thái trong biểu đồ phân bố (bán được trước, huỷ sau). */
export const AUCTION_STATUS_ORDER = [
  'Active',
  'Scheduled',
  'AwaitingPhysical',
  'InTransit',
  'Completed',
  'Settled',
  'Ended',
  'Disputed',
  'Expired',
  'Cancelled',
] as const;

/** Chuỗi `status` gửi lên API để lấy phiên ở MỌI trạng thái (mặc định API ẩn bản đã chốt/huỷ). */
export const AUCTION_STATUS_QUERY = [
  'Scheduled',
  'Active',
  'Ended',
  'Settled',
  'Cancelled',
  'Expired',
  'AwaitingPhysical',
  'InTransit',
  'Completed',
  'Disputed',
].join(',');

/** Phiên đã quá hạn đặt giá — dùng làm mẫu số cho tỉ lệ bán được. */
const ENDED_STATUSES = new Set([
  'Ended',
  'Settled',
  'AwaitingPhysical',
  'InTransit',
  'Completed',
  'Disputed',
  'Expired',
]);

const STATUS_COLORS: Record<string, string> = {
  Active: '#2F6B63',
  Scheduled: '#98A2B3',
  AwaitingPhysical: '#B24A26',
  InTransit: '#2C6A86',
  Completed: '#2E7D4F',
  Settled: '#5F3F86',
  Ended: '#8A6A1F',
  Disputed: '#A8321C',
  Expired: '#9A9187',
  Cancelled: '#C3B7A6',
};

/** Mốc chia khoảng giá chốt (VND) cho biểu đồ phân bố. */
const PRICE_BUCKETS: { label: string; from: number; to: number | null }[] = [
  { label: 'Dưới 500K', from: 0, to: 500_000 },
  { label: '500K – 1Tr', from: 500_000, to: 1_000_000 },
  { label: '1Tr – 2Tr', from: 1_000_000, to: 2_000_000 },
  { label: '2Tr – 5Tr', from: 2_000_000, to: 5_000_000 },
  { label: '5Tr – 10Tr', from: 5_000_000, to: 10_000_000 },
  { label: 'Trên 10Tr', from: 10_000_000, to: null },
];

export function statusColor(status: string): string {
  return STATUS_COLORS[status] ?? '#6E6459';
}

export function statusLabel(status: string): string {
  return auctionStatusLabels[status] ?? status;
}

export interface StatusSlice {
  status: string;
  label: string;
  count: number;
  color: string;
}

export interface MonthlyPoint {
  /** YYYY-MM */
  key: string;
  /** Nhãn ngắn trên trục hoành, ví dụ "T3/26". */
  label: string;
  /** Tổng giá chốt của các phiên bán được trong tháng. */
  revenue: number;
  /** Số phiên bán được (finalPrice > 0) trong tháng. */
  sold: number;
  /** Số phiên kết thúc trong tháng. */
  total: number;
  /** Số phiên mở (startAt) trong tháng. */
  created: number;
  /** Tổng lượt đặt giá của các phiên kết thúc trong tháng. */
  bids: number;
  /** Tổng lượt theo dõi của các phiên kết thúc trong tháng. */
  watches: number;
}

export interface PriceBucket {
  label: string;
  count: number;
  revenue: number;
}

export interface StyleBreakdown {
  style: string;
  /** Số phiên thuộc phong cách này. */
  count: number;
  /** Số phiên bán được. */
  sold: number;
  revenue: number;
}

export interface SellerAuctionStatistics {
  total: number;
  activeCount: number;
  upcomingCount: number;
  endedCount: number;
  soldCount: number;
  /** soldCount / endedCount, đơn vị 0..1 (endedCount = 0 ⇒ 0). */
  sellThroughRate: number;
  totalFinalValue: number;
  avgFinalPrice: number;
  maxFinalPrice: number;
  topAuction: AuctionListItemDto | null;
  totalBids: number;
  totalWatches: number;
  avgBidsPerAuction: number;
  avgWatchesPerAuction: number;
  /** Số phiên có bản tranh vật lý. */
  physicalCount: number;
  byStatus: StatusSlice[];
  monthly: MonthlyPoint[];
  topByBids: AuctionListItemDto[];
  topByWatches: AuctionListItemDto[];
  priceBuckets: PriceBucket[];
  styles: StyleBreakdown[];
}

function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function monthLabel(date: Date) {
  return `T${date.getMonth() + 1}/${String(date.getFullYear()).slice(2)}`;
}

function priceBucketIndex(price: number) {
  for (let i = 0; i < PRICE_BUCKETS.length; i += 1) {
    const bucket = PRICE_BUCKETS[i];
    if (price >= bucket.from && (bucket.to === null || price < bucket.to)) return i;
  }
  return PRICE_BUCKETS.length - 1;
}

/**
 * Tính toàn bộ số liệu tổng hợp từ danh sách phiên đã tạo.
 * `now` truyền vào được để test cố định mốc thời gian.
 */
export function buildSellerStatistics(
  auctions: AuctionListItemDto[],
  now: Date = new Date(),
  monthsBack = 12,
): SellerAuctionStatistics {
  const statusCounts = new Map<string, number>();
  let totalFinalValue = 0;
  let soldCount = 0;
  let maxFinalPrice = 0;
  let topAuction: AuctionListItemDto | null = null;
  let totalBids = 0;
  let totalWatches = 0;
  let activeCount = 0;
  let upcomingCount = 0;
  let endedCount = 0;
  let physicalCount = 0;

  const priceBuckets: PriceBucket[] = PRICE_BUCKETS.map((b) => ({
    label: b.label,
    count: 0,
    revenue: 0,
  }));

  const styleMap = new Map<string, StyleBreakdown>();

  for (const auction of auctions) {
    const status = auction.auctionStatus || 'Unknown';
    statusCounts.set(status, (statusCounts.get(status) ?? 0) + 1);
    totalBids += auction.bidCount ?? 0;
    totalWatches += auction.watchCount ?? 0;
    if (status === 'Active') activeCount += 1;
    if (status === 'Scheduled') upcomingCount += 1;
    if (ENDED_STATUSES.has(status)) endedCount += 1;
    if (auction.hasPhysicalCopy) physicalCount += 1;

    const style = auction.artwork?.style?.trim() || 'Chưa phân loại';
    const styleEntry = styleMap.get(style) ?? { style, count: 0, sold: 0, revenue: 0 };
    styleEntry.count += 1;

    const finalPrice = auction.finalPrice ?? 0;
    if (finalPrice > 0) {
      soldCount += 1;
      totalFinalValue += finalPrice;
      styleEntry.sold += 1;
      styleEntry.revenue += finalPrice;
      if (finalPrice > maxFinalPrice) {
        maxFinalPrice = finalPrice;
        topAuction = auction;
      }
      const bucket = priceBuckets[priceBucketIndex(finalPrice)];
      bucket.count += 1;
      bucket.revenue += finalPrice;
    }
    styleMap.set(style, styleEntry);
  }

  const byStatus: StatusSlice[] = [];
  const ordered = [
    ...AUCTION_STATUS_ORDER.filter((s) => statusCounts.has(s)),
    ...[...statusCounts.keys()].filter(
      (s) => !AUCTION_STATUS_ORDER.includes(s as (typeof AUCTION_STATUS_ORDER)[number]),
    ),
  ];
  for (const status of ordered) {
    byStatus.push({
      status,
      label: statusLabel(status),
      count: statusCounts.get(status) ?? 0,
      color: statusColor(status),
    });
  }

  const monthly: MonthlyPoint[] = [];
  const monthIndex = new Map<string, number>();
  for (let i = monthsBack - 1; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    monthIndex.set(monthKey(d), monthly.length);
    monthly.push({
      key: monthKey(d),
      label: monthLabel(d),
      revenue: 0,
      sold: 0,
      total: 0,
      created: 0,
      bids: 0,
      watches: 0,
    });
  }

  for (const auction of auctions) {
    // Phiên "mở mới" tính theo tháng bắt đầu.
    const startedAt = new Date(auction.startAt);
    if (!Number.isNaN(startedAt.getTime())) {
      const startedIdx = monthIndex.get(monthKey(startedAt));
      if (startedIdx !== undefined) monthly[startedIdx].created += 1;
    }

    const endedAt = new Date(auction.endAt);
    if (Number.isNaN(endedAt.getTime())) continue;
    const idx = monthIndex.get(monthKey(endedAt));
    if (idx === undefined) continue;
    const bucket = monthly[idx];
    bucket.total += 1;
    bucket.bids += auction.bidCount ?? 0;
    bucket.watches += auction.watchCount ?? 0;
    const finalPrice = auction.finalPrice ?? 0;
    if (finalPrice > 0) {
      bucket.revenue += finalPrice;
      bucket.sold += 1;
    }
  }

  const topByBids = [...auctions]
    .sort((a, b) => (b.bidCount ?? 0) - (a.bidCount ?? 0))
    .slice(0, 5);
  const topByWatches = [...auctions]
    .sort((a, b) => (b.watchCount ?? 0) - (a.watchCount ?? 0))
    .slice(0, 5);

  const styles = [...styleMap.values()]
    .sort((a, b) => b.count - a.count || b.revenue - a.revenue)
    .slice(0, 6);

  return {
    total: auctions.length,
    activeCount,
    upcomingCount,
    endedCount,
    soldCount,
    sellThroughRate: endedCount > 0 ? soldCount / endedCount : 0,
    totalFinalValue,
    avgFinalPrice: soldCount > 0 ? totalFinalValue / soldCount : 0,
    maxFinalPrice,
    topAuction,
    totalBids,
    totalWatches,
    avgBidsPerAuction: auctions.length > 0 ? totalBids / auctions.length : 0,
    avgWatchesPerAuction: auctions.length > 0 ? totalWatches / auctions.length : 0,
    physicalCount,
    byStatus,
    monthly,
    topByBids,
    topByWatches,
    priceBuckets,
    styles,
  };
}
