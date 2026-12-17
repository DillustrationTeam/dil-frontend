import type { AuctionDetailDto, BidDto } from '../types/auction.types';

/**
 * Thống kê chi tiết của MỘT phiên đấu giá (chỉ người tạo phiên xem được).
 * Tính từ auction detail + toàn bộ lượt đặt giá của phiên.
 */

export interface BidTrendPoint {
  /** epoch ms của thời điểm đặt giá. */
  t: number;
  amount: number;
}

export interface DayPoint {
  key: string;
  /** Nhãn dd/MM. */
  label: string;
  count: number;
  maxAmount: number;
}

export interface BidderStat {
  userId: string;
  fullName: string;
  bidCount: number;
  highestBid: number;
}

export interface BidBucket {
  label: string;
  count: number;
}

export interface SessionStatistics {
  totalBids: number;
  uniqueBidders: number;
  highestBid: number;
  lowestBid: number;
  avgBid: number;
  /** Giá hiện tại (hoặc giá chốt) so với giá khởi điểm, đơn vị %. */
  priceGrowthPct: number;
  /** Số bước giá đã tăng được so với giá khởi điểm. */
  stepsClimbed: number;
  byDay: DayPoint[];
  topBidders: BidderStat[];
  trend: BidTrendPoint[];
  buckets: BidBucket[];
}

function dayKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function dayLabel(date: Date) {
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function buildSessionStatistics(
  auction: AuctionDetailDto,
  bids: BidDto[],
): SessionStatistics {
  const sorted = [...bids].sort(
    (a, b) => new Date(a.placedAt).getTime() - new Date(b.placedAt).getTime(),
  );
  const trend: BidTrendPoint[] = sorted.map((b) => ({
    t: new Date(b.placedAt).getTime(),
    amount: b.amount,
  }));

  const amounts = sorted.map((b) => b.amount);
  const refPrice = auction.finalPrice ?? auction.currentPrice;
  const totalBids = Math.max(auction.bidCount ?? 0, sorted.length);

  const highestBid = amounts.length > 0 ? Math.max(...amounts) : refPrice;
  const lowestBid = amounts.length > 0 ? Math.min(...amounts) : refPrice;
  const avgBid = amounts.length > 0 ? amounts.reduce((s, v) => s + v, 0) / amounts.length : 0;

  const priceGrowthPct =
    auction.startPrice > 0 ? ((refPrice - auction.startPrice) / auction.startPrice) * 100 : 0;
  const stepsClimbed =
    auction.bidStep > 0
      ? Math.max(0, Math.round((refPrice - auction.startPrice) / auction.bidStep))
      : 0;

  // Lượt đặt giá theo ngày
  const dayMap = new Map<string, DayPoint>();
  for (const b of sorted) {
    const d = new Date(b.placedAt);
    if (Number.isNaN(d.getTime())) continue;
    const key = dayKey(d);
    const cur = dayMap.get(key) ?? { key, label: dayLabel(d), count: 0, maxAmount: 0 };
    cur.count += 1;
    cur.maxAmount = Math.max(cur.maxAmount, b.amount);
    dayMap.set(key, cur);
  }
  const byDay = [...dayMap.values()].sort((a, b) => a.key.localeCompare(b.key));

  // Người đặt giá: ưu tiên participants (backend đã tổng hợp highestBid + bidCount)
  const fromParticipants: BidderStat[] = (auction.participants ?? [])
    .filter((p) => p.role === 'Bidder' || (p.bidCount ?? 0) > 0)
    .map((p) => ({
      userId: p.userId,
      fullName: p.fullName || 'Người đấu giá',
      bidCount: p.bidCount ?? 0,
      highestBid: p.highestBid ?? 0,
    }));
  let topBidders = fromParticipants;
  if (topBidders.length === 0 && sorted.length > 0) {
    const agg = new Map<string, BidderStat>();
    for (const b of sorted) {
      const key = b.bidderId || b.bidder?.userId || 'unknown';
      const cur = agg.get(key) ?? {
        userId: key,
        fullName: b.bidder?.fullName || b.bidderFullName || 'Người đấu giá',
        bidCount: 0,
        highestBid: 0,
      };
      cur.bidCount += 1;
      cur.highestBid = Math.max(cur.highestBid, b.amount);
      agg.set(key, cur);
    }
    topBidders = [...agg.values()];
  }
  topBidders = [...topBidders]
    .sort((a, b) => b.bidCount - a.bidCount || b.highestBid - a.highestBid)
    .slice(0, 5);

  // Phân bố mức giá đặt: chia đều khoảng [min, max] thành tối đa 6 khoảng
  const buckets: BidBucket[] = [];
  if (amounts.length > 0) {
    const min = Math.min(...amounts);
    const max = Math.max(...amounts);
    if (max === min) {
      buckets.push({ label: `${Math.round(min / 1000)}K`, count: amounts.length });
    } else {
      const binCount = 6;
      const step = (max - min) / binCount;
      for (let i = 0; i < binCount; i += 1) {
        const from = min + step * i;
        const to = i === binCount - 1 ? max + 1 : min + step * (i + 1);
        const label = `${Math.round(from / 1000)}–${Math.round(to / 1000)}K`;
        buckets.push({ label, count: 0 });
      }
      for (const amount of amounts) {
        const idx = Math.min(binCount - 1, Math.floor((amount - min) / step));
        buckets[idx].count += 1;
      }
    }
  }

  return {
    totalBids,
    uniqueBidders: fromParticipants.length,
    highestBid,
    lowestBid,
    avgBid,
    priceGrowthPct,
    stepsClimbed,
    byDay,
    topBidders,
    trend,
    buckets,
  };
}
