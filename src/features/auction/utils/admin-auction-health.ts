import type { AuctionListItemDto, PhysicalDeliveryListItemDto } from '../types/auction.types';

/**
 * "Sức khỏe vận hành" đấu giá toàn hệ thống cho /admin/auctions:
 * phiên ế (không ai đấu), phiên sắp hết hạn mà chưa có bid, phiên/đơn đang khiếu nại,
 * kết quả phân xử và số tiền ký quỹ đang bị đóng băng.
 */

const ENDED_STATUSES = new Set([
  'Ended',
  'Settled',
  'AwaitingPhysical',
  'InTransit',
  'Completed',
  'Disputed',
  'Expired',
]);

export const DELIVERY_STATUS_META: Record<string, { label: string; color: string }> = {
  AwaitingShipment: { label: 'Chờ người bán gửi hàng', color: '#8A6A1F' },
  InTransit: { label: 'Đang vận chuyển', color: '#2C6A86' },
  Delivered: { label: 'Đã giao thành công', color: '#2F6B63' },
  Disputed: { label: 'Đang khiếu nại', color: '#A8321C' },
  Resolved: { label: 'Khiếu nại đã đóng', color: '#5F3F86' },
  Cancelled: { label: 'Đã huỷ', color: '#9A9187' },
};

export interface DeliveryStatusCount {
  status: string;
  label: string;
  count: number;
  color: string;
}

export interface MonthlyNoBidPoint {
  key: string;
  label: string;
  ended: number;
  noBid: number;
}

export interface AdminAuctionHealth {
  /** Tất cả phiên có 0 lượt đặt giá. */
  noBidTotal: number;
  /** Phiên đã kết thúc (theo ENDED_STATUSES) mà không có lượt đặt giá nào. */
  noBidEnded: number;
  /** Phiên đang Active/Scheduled mà chưa có lượt đặt giá. */
  noBidOpen: number;
  /** % phiên ế trên tổng số phiên đã kết thúc. */
  noBidEndedPct: number;
  /** Phiên Active kết thúc trong 24 giờ tới mà chưa có lượt đặt giá. */
  endingSoonNoBid: number;
  /** Phiên không có lượt theo dõi nào. */
  zeroWatch: number;
  cancelledCount: number;
  expiredCount: number;
  /** Phiên đang ở trạng thái Disputed. */
  disputedAuctions: number;
  deliveryTotal: number;
  disputedDeliveries: number;
  resolvedDisputes: number;
  disputeOutcomes: { release: number; refund: number; paidOut: number };
  /** Tổng giá trị ký quỹ đang bị đóng băng do khiếu nại. */
  frozenEscrowAmount: number;
  deliveryStatusCounts: DeliveryStatusCount[];
  monthlyNoBid: MonthlyNoBidPoint[];
}

function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function monthLabel(date: Date) {
  return `T${date.getMonth() + 1}/${String(date.getFullYear()).slice(2)}`;
}

export function buildAdminAuctionHealth(
  auctions: AuctionListItemDto[],
  deliveries: PhysicalDeliveryListItemDto[],
  now: Date = new Date(),
  monthsBack = 12,
): AdminAuctionHealth {
  const nowMs = now.getTime();
  const in24h = nowMs + 24 * 3600 * 1000;

  let noBidTotal = 0;
  let noBidEnded = 0;
  let noBidOpen = 0;
  let endingSoonNoBid = 0;
  let zeroWatch = 0;
  let cancelledCount = 0;
  let expiredCount = 0;
  let disputedAuctions = 0;
  let endedTotal = 0;

  for (const a of auctions) {
    const bids = a.bidCount ?? 0;
    const status = a.auctionStatus;
    const isEnded = ENDED_STATUSES.has(status);

    if (bids === 0) {
      noBidTotal += 1;
      if (isEnded) noBidEnded += 1;
      if (status === 'Active' || status === 'Scheduled') noBidOpen += 1;
      if (status === 'Active') {
        const endMs = new Date(a.endAt).getTime();
        if (endMs > nowMs && endMs <= in24h) endingSoonNoBid += 1;
      }
    }
    if (isEnded) endedTotal += 1;
    if ((a.watchCount ?? 0) === 0) zeroWatch += 1;
    if (status === 'Cancelled') cancelledCount += 1;
    if (status === 'Expired') expiredCount += 1;
    if (status === 'Disputed') disputedAuctions += 1;
  }

  // Lượt đặt giá theo tháng: tổng phiên kết thúc vs phiên ế trong tháng
  const monthlyNoBid: MonthlyNoBidPoint[] = [];
  const monthIndex = new Map<string, number>();
  for (let i = monthsBack - 1; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    monthIndex.set(monthKey(d), monthlyNoBid.length);
    monthlyNoBid.push({ key: monthKey(d), label: monthLabel(d), ended: 0, noBid: 0 });
  }
  for (const a of auctions) {
    if (!ENDED_STATUSES.has(a.auctionStatus)) continue;
    const endedAt = new Date(a.endAt);
    if (Number.isNaN(endedAt.getTime())) continue;
    const idx = monthIndex.get(monthKey(endedAt));
    if (idx === undefined) continue;
    const bucket = monthlyNoBid[idx];
    bucket.ended += 1;
    if ((a.bidCount ?? 0) === 0) bucket.noBid += 1;
  }

  // Đơn giao hàng
  let disputedDeliveries = 0;
  let resolvedDisputes = 0;
  let frozenEscrowAmount = 0;
  const outcomes = { release: 0, refund: 0, paidOut: 0 };
  const statusCounts = new Map<string, number>();

  for (const item of deliveries) {
    const d = item.delivery;
    if (d?.status) {
      statusCounts.set(d.status, (statusCounts.get(d.status) ?? 0) + 1);
      if (d.status === 'Disputed') disputedDeliveries += 1;
    }
    if (d?.disputeResolution) {
      resolvedDisputes += 1;
      if (d.disputeResolution === 'release') outcomes.release += 1;
      else if (d.disputeResolution === 'refund') outcomes.refund += 1;
      else if (d.disputeResolution === 'paid-out') outcomes.paidOut += 1;
    }
    if (item.escrowStatus === 'Disputed') {
      frozenEscrowAmount += item.finalPrice ?? item.currentPrice ?? 0;
    }
  }

  const deliveryStatusCounts: DeliveryStatusCount[] = [...statusCounts.entries()]
    .map(([status, count]) => ({
      status,
      label: DELIVERY_STATUS_META[status]?.label ?? status,
      count,
      color: DELIVERY_STATUS_META[status]?.color ?? '#9A9187',
    }))
    .sort((a, b) => b.count - a.count);

  return {
    noBidTotal,
    noBidEnded,
    noBidOpen,
    noBidEndedPct: endedTotal > 0 ? noBidEnded / endedTotal : 0,
    endingSoonNoBid,
    zeroWatch,
    cancelledCount,
    expiredCount,
    disputedAuctions,
    deliveryTotal: deliveries.length,
    disputedDeliveries,
    resolvedDisputes,
    disputeOutcomes: outcomes,
    frozenEscrowAmount,
    deliveryStatusCounts,
    monthlyNoBid,
  };
}
