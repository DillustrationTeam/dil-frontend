'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  AlertTriangle,
  ArrowRight,
  ExternalLink,
  Package,
  RefreshCw,
  Search,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { useAuthStore } from '@/store/use-auth-store';
import { useNotificationHub } from '@/features/notification/hooks/use-notification-hub';
import { auctionService, auctionError } from '../services/auction.service';
import type { PhysicalDeliveryListItemDto } from '../types/auction.types';

function formatVnd(value?: number | null) {
  if (value === null || value === undefined) return '0 ₫';
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(value);
}

const statusBadgeConfig: Record<
  string,
  { label: string; bg: string; text: string; border: string }
> = {
  AwaitingPhysical: {
    label: 'Chờ người mua chọn',
    bg: 'bg-[#8A6A1F]/10',
    text: 'text-[#8A6A1F]',
    border: 'border-[#8A6A1F]/40',
  },
  AwaitingShipment: {
    label: 'Chờ gửi hàng',
    bg: 'bg-[#B24A26]/10',
    text: 'text-[#B24A26]',
    border: 'border-[#B24A26]/40',
  },
  InTransit: {
    label: 'Đang vận chuyển',
    bg: 'bg-[#2C5A86]/10',
    text: 'text-[#2C5A86]',
    border: 'border-[#2C5A86]/40',
  },
  Delivered: {
    label: 'Đã giao thành công',
    bg: 'bg-[#2F6B63]/10',
    text: 'text-[#2F6B63]',
    border: 'border-[#2F6B63]/40',
  },
  Completed: {
    label: 'Hoàn tất & Giải ngân',
    bg: 'bg-[#2F6B63]/10',
    text: 'text-[#2F6B63]',
    border: 'border-[#2F6B63]/40',
  },
  Disputed: {
    label: 'Đang khiếu nại',
    bg: 'bg-[#A8321C]/10',
    text: 'text-[#A8321C]',
    border: 'border-[#A8321C]/40',
  },
  DigitalAccepted: {
    label: 'Đã nhận bản điện tử',
    bg: 'bg-[#2F6B63]/10',
    text: 'text-[#2F6B63]',
    border: 'border-[#2F6B63]/40',
  },
  Active: {
    label: 'Đang đấu giá (Có bản vật lý)',
    bg: 'bg-[#5F3F86]/10',
    text: 'text-[#5F3F86]',
    border: 'border-[#5F3F86]/40',
  },
  // Hai trạng thái còn thiếu trước đây nên badge rơi về nhánh mặc định và in raw enum.
  Resolved: {
    label: 'Khiếu nại đã đóng',
    bg: 'bg-[#E5D8C2]',
    text: 'text-[#746A5F]',
    border: 'border-[#221E1A]/12',
  },
  Cancelled: {
    label: 'Đã huỷ',
    bg: 'bg-[#E5D8C2]',
    text: 'text-[#746A5F]',
    border: 'border-[#221E1A]/12',
  },
  Settled: {
    label: 'Đã chốt — chờ chọn hình thức',
    bg: 'bg-[#8A6A1F]/10',
    text: 'text-[#8A6A1F]',
    border: 'border-[#8A6A1F]/40',
  },
  Expired: {
    label: 'Quá hạn',
    bg: 'bg-[#E5D8C2]',
    text: 'text-[#746A5F]',
    border: 'border-[#221E1A]/12',
  },
};

/** Nhãn tiếng Việt cho trạng thái ký quỹ của phiên (backend trả enum dạng chuỗi). */
function escrowLabel(status?: string | null) {
  switch (status) {
    case 'Deposited':
      return 'Đang giữ tiền chờ giao hàng';
    case 'Released':
      return 'Đã chuyển cho người bán';
    case 'Refunded':
      return 'Đã hoàn cho người mua';
    case 'Disputed':
      return 'Đang đóng băng do khiếu nại';
    case 'Split':
      return 'Đã chia theo phân xử';
    case 'Pending':
      return 'Chưa nạp';
    default:
      return status ?? '—';
  }
}

export function PhysicalDeliveryManager() {  const currentUserId = useAuthStore((s) => s.user?.id);
  const [items, setItems] = useState<PhysicalDeliveryListItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [roleFilter, setRoleFilter] = useState<'all' | 'seller' | 'winner'>('all');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const fetchDeliveries = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const data = await auctionService.getPhysicalDeliveries({
        role: roleFilter === 'all' ? undefined : roleFilter,
        status: statusFilter === 'ALL' ? undefined : statusFilter,
      });
      setItems(data);
    } catch (err) {
      setError(auctionError(err) || 'Không thể tải danh sách đơn giao nhận.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [roleFilter, statusFilter]);

  // Một nguồn tải duy nhất: effect gọi lại `fetchDeliveries` (đã bật loading) thay vì tự
  // gọi API lần thứ hai. Trước đây effect tự fetch song song với fetchDeliveries nên mỗi lần
  // đổi bộ lọc có 2 request trùng và danh sách cũ đứng yên không có spinner.
  useEffect(() => {
    void fetchDeliveries();
  }, [fetchDeliveries]);

  // Realtime: bên kia vừa gửi địa chỉ nhận / cập nhật vận đơn / báo đến nơi / xác nhận →
  // tải lại danh sách im lặng, không cần bấm "Làm mới" và không nháy spinner.
  const refreshDeliveriesSilently = useCallback(() => {
    void fetchDeliveries(true);
  }, [fetchDeliveries]);

  useNotificationHub(() => {}, undefined, undefined, refreshDeliveriesSilently);

  const filteredItems = items.filter((item) => {
    if (!searchQuery.trim()) return true;
    const query = searchQuery.toLowerCase();
    return (
      item.artworkTitle.toLowerCase().includes(query) ||
      item.sellerName.toLowerCase().includes(query) ||
      (item.winnerName && item.winnerName.toLowerCase().includes(query)) ||
      (item.delivery?.trackingCode && item.delivery.trackingCode.toLowerCase().includes(query)) ||
      (item.delivery?.carrierName && item.delivery.carrierName.toLowerCase().includes(query))
    );
  });

  return (
    <div className="space-y-6">
      {/* Header & Bộ lọc tổng quan */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold text-[#241F1A] font-h1">
            <Truck className="text-[#8A6A1F]" size={24} /> Quản lý Giao nhận Tranh vật lý </h2>
          <p className="text-xs text-outline mt-1"> Theo dõi tiến độ bưu cục, mã vận đơn và tiền tạm giữ ký quỹ sàn cho các tác phẩm có bản vật lý. </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchDeliveries()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl border border-[#221E1A]/10 bg-[#FFFCF6] px-3.5 py-2 text-xs font-semibold text-[#241F1A] hover:bg-[#F0E7D8] transition disabled:opacity-50 self-start sm:self-auto"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Làm mới </button>
      </div>

      {/* Tabs vai trò */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#221E1A]/10 pb-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setRoleFilter('all')}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
              roleFilter === 'all'
                ? 'bg-brand-periwinkle text-[#FFFCF6] shadow-sm'
                : 'text-outline hover:text-[#241F1A] hover:bg-[#FFFCF6]'
            }`}
          > Tất cả vai trò </button>
          <button
            type="button"
            onClick={() => setRoleFilter('seller')}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
              roleFilter === 'seller'
                ? 'bg-[#8A6A1F]/10 text-[#241F1A] shadow-sm'
                : 'text-outline hover:text-[#241F1A] hover:bg-[#FFFCF6]'
            }`}
          > Đơn tôi bán </button>
          <button
            type="button"
            onClick={() => setRoleFilter('winner')}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
              roleFilter === 'winner'
                ? 'bg-[#2F6B63]/10 text-[#241F1A] shadow-sm'
                : 'text-outline hover:text-[#241F1A] hover:bg-[#FFFCF6]'
            }`}
          > Đơn tôi thắng (Người nhận) </button>
        </div>

        {/* Ô tìm kiếm */}
        <div className="relative min-w-[240px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-outline" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo tác phẩm, mã vận đơn..."
            className="w-full rounded-xl border border-[#221E1A]/10 bg-[#FFFCF6] py-1.5 pl-8 pr-3 text-xs text-[#241F1A] placeholder:text-[#746A5F] focus:border-brand-periwinkle focus:outline-none"
          />
        </div>
      </div>

      {/* Status pills */}
      <div className="flex flex-wrap gap-2 pt-1">
        {[
          { key: 'ALL', label: 'Tất cả trạng thái' },
          { key: 'Active', label: 'Đang đấu giá' },
          { key: 'AwaitingShipment', label: 'Chờ gửi hàng' },
          { key: 'InTransit', label: 'Đang vận chuyển' },
          { key: 'Delivered', label: 'Đã nhận hàng' },
          { key: 'Disputed', label: 'Khiếu nại' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setStatusFilter(tab.key)}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
              statusFilter === tab.key
                ? 'border border-brand-periwinkle/50 bg-brand-periwinkle/20 text-brand-periwinkle'
                : 'border border-[#221E1A]/10 bg-[#FFFCF6] text-outline hover:text-[#241F1A]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Error state */}
      {error && (
        <div className="rounded-2xl border border-[#A8321C]/40 bg-[#A8321C]/10 p-4 text-xs text-[#A8321C] flex items-center gap-2">
          <AlertTriangle size={16} />
          {error}
        </div>
      )}

      {/* Loading state */}
      {loading && (
        <div className="py-16 text-center">
          <RefreshCw size={24} className="mx-auto animate-spin text-brand-periwinkle" />
          <p className="mt-3 text-xs text-outline">Đang tải danh sách đơn giao nhận...</p>
        </div>
      )}

      {/* Empty state */}
      {!loading && filteredItems.length === 0 && (
        <div className="rounded-3xl border border-[#221E1A]/10 bg-[#FFFCF6] py-16 text-center">
          <Package size={40} className="mx-auto text-outline/50" />
          <h3 className="mt-3 text-sm font-semibold text-[#241F1A]">Chưa có đơn giao nhận nào</h3>
          <p className="mt-1 text-xs text-outline max-w-sm mx-auto"> Khi bạn tạo hoặc trúng đấu giá phiên có tuỳ chọn tranh vật lý, tiến độ bưu phẩm và ký quỹ sẽ xuất hiện tại đây. </p>
          <div className="mt-5 flex justify-center gap-3">
            <Link
              href="/auctions"
              className="rounded-xl bg-brand-periwinkle px-4 py-2 text-xs font-bold text-[#FFFCF6] hover:brightness-110 transition"
            > Khám phá phiên đấu giá </Link>
          </div>
        </div>
      )}

      {/* Danh sách thẻ đơn giao nhận */}
      {!loading && filteredItems.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredItems.map((item) => {
            const isSeller = currentUserId === item.sellerId;
            const isWinner = Boolean(currentUserId && item.winnerId && currentUserId === item.winnerId);
            const delivery = item.delivery;
            // Người mua nhận bản điện tử (tiền đã giải ngân) nhưng vẫn có thể yêu cầu giao tranh:
            // trạng thái hiển thị theo bưu phẩm, chỉ thêm ghi chú "đã giải ngân trước".
            const statusKey = delivery?.status ?? item.auctionStatus;
            const paidEarly =
              item.auctionStatus === 'Completed' &&
              delivery?.status !== 'Delivered' &&
              delivery?.status !== 'Cancelled';
            const badge = statusBadgeConfig[statusKey] ?? {
              label: statusKey,
              bg: 'bg-[#F0E7D8]',
              text: 'text-[#241F1A]',
              border: 'border-[#221E1A]/20',
            };

            return (
              <article
                key={item.auctionId}
                className="overflow-hidden rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-5 transition hover:border-brand-periwinkle/40 flex flex-col justify-between"
              >
                <div>
                  {/* Header thẻ: Status badge + Role badge */}
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${badge.bg} ${badge.text} ${badge.border}`}
                    >
                      <Truck size={12} />
                      {badge.label}
                      {paidEarly && <span className="text-[10px] font-normal text-[#8A6A1F]"> · đã giải ngân trước</span>}
                    </span>

                    <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#F0E7D8] text-on-surface-variant">
                      {isSeller ? 'Tôi là Người bán' : isWinner ? 'Tôi là Người thắng' : 'Người xem'}
                    </span>
                  </div>

                  {/* Thông tin tác phẩm */}
                  <div className="flex gap-4">
                    <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[#F0E7D8] border border-[#221E1A]/10">
                      <Image
                        src={item.artworkImageUrl || '/weblogo.png'}
                        alt={item.artworkTitle}
                        fill
                        unoptimized
                        className="object-cover"
                      />
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <h3 className="truncate font-semibold text-[#241F1A] text-sm hover:text-brand-periwinkle transition">
                        <Link href={`/auctions/${item.auctionId}`}>{item.artworkTitle}</Link>
                      </h3>
                      {item.artworkStyle && (
                        <p className="text-[11px] text-outline">Phong cách: {item.artworkStyle}</p>
                      )}
                      <p className="text-xs font-bold text-[#8A6A1F]">
                        {formatVnd(item.finalPrice ?? item.currentPrice)}
                      </p>
                    </div>
                  </div>

                  {/* Chi tiết người nhận / người gửi */}
                  <div className="mt-4 rounded-xl border border-[#221E1A]/10 bg-[#F0E7D8] p-3 space-y-1.5 text-xs">
                    <div className="flex justify-between text-outline text-[11px]">
                      <span>Họa sĩ: <strong className="text-[#241F1A]">{item.sellerName}</strong></span>
                      <span>Người thắng: <strong className="text-[#241F1A]">{item.winnerName || 'Chưa chốt'}</strong></span>
                    </div>

                    {delivery?.shippingAddress && (
                      <p className="text-on-surface-variant truncate"> Địa chỉ nhận: <span className="text-[#241F1A]">{delivery.shippingAddress}</span>
                      </p>
                    )}

                    {delivery?.trackingCode && (
                      <div className="flex items-center justify-between text-[11px] pt-1 border-t border-[#221E1A]/10">
                        <span className="text-outline"> Bưu cục: <strong className="text-[#8A6A1F]">{delivery.carrierName}</strong> ({delivery.trackingCode})
                        </span>
                        {delivery.trackingUrl && (
                          <a
                            href={delivery.trackingUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-brand-periwinkle underline hover:text-[#241F1A]"
                          > Tra cứu <ExternalLink size={10} />
                          </a>
                        )}
                      </div>
                    )}

                    {/* Escrow badge — map sang tiếng Việt, trước đây in raw enum (Deposited/Released) */}
                    <div className="flex items-center gap-1.5 text-[11px] text-outline pt-1">
                      <ShieldCheck size={13} className="text-[#2F6B63]" />
                      <span>Ký quỹ sàn: </span>
                      <strong className="text-[#241F1A]">{escrowLabel(item.escrowStatus)}</strong>
                    </div>
                  </div>
                </div>

                {/* Footer action button */}
                <div className="mt-4 pt-3 border-t border-[#221E1A]/10 flex items-center justify-between">
                  <span className="text-[11px] text-outline">
                    {item.auctionStatus === 'Active' ? 'Phiên đang nhận giá' : item.auctionStatus === 'Completed' ? 'Giao dịch đã hoàn tất' : item.auctionStatus === 'Disputed' ? 'Đang khiếu nại' : 'Đang xử lý giao nhận'}
                  </span>

                  <Link
                    href={`/auctions/${item.auctionId}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#F0E7D8] px-3.5 py-1.5 text-xs font-semibold text-[#241F1A] hover:bg-brand-periwinkle hover:text-[#FFFCF6] transition"
                  >
                    Xem chi tiết &amp; Thao tác
                    <ArrowRight size={14} />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
