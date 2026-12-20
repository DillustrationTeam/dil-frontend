'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { auctionService } from '../services/auction.service';

/**
 * Danh sách trạng thái dùng để đếm phiên của người bán qua API danh sách công khai
 * (`GET /auctions?sellerId=...&status=...` trả `meta.total`):
 *  - ALL: mọi phiên người này từng tạo (kể cả đã huỷ / hết hạn / đang chạy).
 *  - SUCCESS: các phiên đã bán thành công, gồm cả nhánh giao tranh vật lý
 *    (Settled → AwaitingPhysical → InTransit → Completed).
 */
const ALL_AUCTION_STATUSES =
  'Scheduled,Active,Ended,Settled,Cancelled,Expired,AwaitingPhysical,InTransit,Completed,Disputed';
const SUCCESS_AUCTION_STATUSES = 'Settled,AwaitingPhysical,InTransit,Completed';

export interface SellerSummary {
  userId: string;
  fullName: string | null;
  creatorProfileId?: string | null;
}

interface SellerHoverInfo {
  createdCount: number | null;
  successCount: number | null;
  averageRating: number | null;
  reviewCount: number | null;
}

// Cache theo userId để rê chuột qua nhiều lần không gọi lại API.
const sellerInfoCache = new Map<string, SellerHoverInfo>();

function initialsOf(name?: string | null) {
  return (
    (name || 'DL')
      .replace(/\(.*?\)/g, '')
      .trim()
      .split(/\s+/)
      .map((w) => w[0] || '')
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'DL'
  );
}

async function fetchSellerInfo(seller: SellerSummary): Promise<SellerHoverInfo> {
  const [allRes, successRes, stats] = await Promise.all([
    auctionService
      .list({ sellerId: seller.userId, status: ALL_AUCTION_STATUSES }, undefined, undefined, 1)
      .catch(() => null),
    auctionService
      .list({ sellerId: seller.userId, status: SUCCESS_AUCTION_STATUSES }, undefined, undefined, 1)
      .catch(() => null),
    // Người bán có hồ sơ nghệ sĩ → thống kê creator; chủ tranh bình thường (không có hồ sơ
    // nghệ sĩ) → lấy điểm đánh giá theo userId để vẫn hiện số sao khi rê chuột.
    seller.creatorProfileId
      ? auctionService.getSellerStatistics(seller.creatorProfileId).catch(() => null)
      : auctionService.getSellerRating(seller.userId).catch(() => null),
  ]);

  return {
    createdCount: allRes?.total ?? null,
    successCount: successRes?.total ?? null,
    averageRating: stats?.averageRating ?? null,
    reviewCount: stats?.reviewCount ?? null,
  };
}

/**
 * Thẻ người tạo phiên đấu giá: rê chuột (hoặc focus) là hiện popover thống kê
 * số phiên đã tạo, số phiên thành công và đánh giá — dữ liệu lấy lười (lazy) và cache.
 */
export function SellerHoverCard({ seller }: { seller: SellerSummary | null }) {
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState<SellerHoverInfo | null>(() =>
    seller ? sellerInfoCache.get(seller.userId) ?? null : null,
  );
  const [loading, setLoading] = useState(false);
  const loadingRef = useRef(false);

  const displayName = seller?.fullName || 'Họa sĩ dillustration';

  const ensureInfo = () => {
    if (!seller) return;
    const cached = sellerInfoCache.get(seller.userId);
    if (cached) {
      setInfo(cached);
      return;
    }
    if (loadingRef.current) return;
    loadingRef.current = true;
    setLoading(true);
    void fetchSellerInfo(seller)
      .then((res) => {
        sellerInfoCache.set(seller.userId, res);
        setInfo(res);
      })
      .finally(() => {
        loadingRef.current = false;
        setLoading(false);
      });
  };

  const show = () => {
    setOpen(true);
    ensureInfo();
  };

  return (
    <div
      className="seller relative"
      onMouseEnter={show}
      onMouseLeave={() => setOpen(false)}
      onFocus={show}
      onBlur={() => setOpen(false)}
    >
      <span
        style={{
          width: 44,
          height: 44,
          borderRadius: '50%',
          background: 'var(--primary)',
          color: '#fff',
          display: 'grid',
          placeItems: 'center',
          fontFamily: 'var(--serif)',
          fontSize: 16,
          flexShrink: 0,
        }}
      >
        {initialsOf(seller?.fullName)}
      </span>
      <div>
        <b>{displayName}</b>
        <small>Người tạo phiên đấu giá</small>
      </div>
      {seller?.creatorProfileId && (
        <Link className="btn outline sm" href={`/creators/${seller.creatorProfileId}`}>
          Xem profile
        </Link>
      )}

      {open && (
        <div
          role="tooltip"
          className="pointer-events-none absolute left-0 top-full z-40 mt-2 w-[270px] rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-4 shadow-xl"
        >
          <p className="text-[13px] font-semibold text-[#241F1A]">{displayName}</p>
          {loading && !info ? (
            <p className="mt-2 text-[12px] text-outline">Đang tải thông tin người tạo phiên…</p>
          ) : (
            <dl className="mt-2.5 space-y-1.5 text-[12.5px] text-[#5D554B]">
              <div className="flex items-center justify-between gap-3">
                <dt>Số phiên đã tạo</dt>
                <dd className="font-semibold text-[#241F1A]">{info?.createdCount ?? '—'}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt>Số phiên thành công</dt>
                <dd className="font-semibold text-[#241F1A]">{info?.successCount ?? '—'}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt>Đánh giá</dt>
                <dd className="font-semibold text-[#8A6A1F]">
                  {info?.averageRating != null && (info.reviewCount ?? 0) > 0
                    ? `★ ${info.averageRating.toFixed(1)}/5 (${info.reviewCount} đánh giá)`
                    : 'Chưa có đánh giá'}
                </dd>
              </div>
            </dl>
          )}
        </div>
      )}
    </div>
  );
}
