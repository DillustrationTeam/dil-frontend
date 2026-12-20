'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { useLanguage } from '@/context/language-context';
import { Package, Trophy, Users, Wallet } from 'lucide-react';
import '@/styles/pages/auction.css';
import { formatUniformDate, formatUniformDateTime, formatUniformTime } from '@/lib/date-utils';
import {
  AuctionConflictError,
  auctionError,
  auctionService,
  auctionStatusLabels,
  useAuctionHub,
  type AuctionCertificateDto,
  type AuctionDetailDto,
  type BidDto,
  type DeliverableDownloadDto,
  type WalletOverviewDto,
} from '@/features/auction';
import {
  ProtectedArtworkLightbox,
  ProtectedArtworkViewer,
} from '@/features/marketplace/components/protected-artwork-viewer';
import { PhysicalDeliveryCard } from './physical-delivery-card';
import { AuctionCertificateCard } from './auction-certificate-card';
import { DeliverablesDownloadModal } from './deliverables-download-modal';
import { AuctionSessionStats } from './auction-session-stats';
import { SellerDisputeAppealPanel } from './seller-appeal-panel';
import { SellerHoverCard } from './seller-hover-card';

function ArrowIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M3 8h10M9 4l4 4-4 4" />
    </svg>
  );
}

function formatVnd(value: number) {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(value))} ₫`;
}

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

function sortBids(bids: BidDto[]) {
  return [...bids].sort(
    (a, b) =>
      Date.parse(b.placedAt) - Date.parse(a.placedAt) ||
      Number(b.bidStatus === 'Leading') - Number(a.bidStatus === 'Leading') ||
      b.amount - a.amount,
  );
}

function getCountdownParts(targetIso?: string | null, nowMs = Date.now()) {
  if (!targetIso) return { d: '00', h: '00', m: '00', s: '00' };
  const diff = Math.max(0, new Date(targetIso).getTime() - nowMs);
  const totalSec = Math.floor(diff / 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    d: pad(Math.floor(totalSec / 86400)),
    h: pad(Math.floor((totalSec % 86400) / 3600)),
    m: pad(Math.floor((totalSec % 3600) / 60)),
    s: pad(totalSec % 60),
  };
}

export function AuctionDetailScreen({
  auctionId,
  userId,
}: {
  auctionId: string;
  userId: string | null;
}) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [auction, setAuction] = useState<AuctionDetailDto | null>(null);
  const [bids, setBids] = useState<BidDto[]>([]);
  const [wallet, setWallet] = useState<WalletOverviewDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [watching, setWatching] = useState(false);
  const [bidAmount, setBidAmount] = useState('');
  const [isAuto, setIsAuto] = useState(false);
  const [maxAutoBid, setMaxAutoBid] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [cancellingAutoBid, setCancellingAutoBid] = useState(false);
  const [buyingNow, setBuyingNow] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [deliverable, setDeliverable] = useState<DeliverableDownloadDto | null>(null);
  const [certificate, setCertificate] = useState<AuctionCertificateDto | null>(null);
  const [confirmBuyNow, setConfirmBuyNow] = useState(false);
  const [bidsCursor, setBidsCursor] = useState<string | null | undefined>(undefined);
  const [loadingMoreBids, setLoadingMoreBids] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const prevMinRef = useRef('');
  const refreshTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Đang có auto-bid hiệu lực: backend đã lưu trần và phiên còn nhận giá.
  const autoBidActive = Boolean(
    userId &&
      auction?.auctionStatus === 'Active' &&
      auction.myAutoBidMax != null &&
      new Date(auction.endAt).getTime() > nowMs,
  );

  // Auto-bid đang bật thì khoá khối bật auto trong form (muốn đổi trần → huỷ rồi bật lại).
  useEffect(() => {
    if (autoBidActive) {
      setIsAuto(false);
      setMaxAutoBid('');
    }
  }, [autoBidActive]);

  const loadDetail = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const [detailRes, walletRes] = await Promise.all([
          auctionService.detail(auctionId),
          userId ? auctionService.getWallet().catch(() => null) : Promise.resolve(null),
        ]);
        const detail = detailRes.auction;
        setAuction(detail);
        setBids((prev) => {
          const fresh = new Map(detailRes.recentBids.map((b) => [b.bidId, b]));
          const merged = prev.map((b) => fresh.get(b.bidId) ?? b);
          for (const b of fresh.values()) {
            if (!merged.some((m) => m.bidId === b.bidId)) merged.unshift(b);
          }
          return sortBids(merged);
        });
        setWatching(detail.isWatching);
        if (walletRes) setWallet(walletRes);
        const minNext =
          detail.bidCount === 0 ? detail.startPrice : detail.currentPrice + detail.bidStep;
        // Sau khi tự đặt giá (hoặc bị đè giá), mức tối thiểu tăng lên: ô nhập đang giữ
        // mức giá cũ thấp hơn tối thiểu nên lần đặt kế tiếp (kể cả auto-bid) bị từ chối
        // cho tới khi F5. Đẩy ô nhập lên mức hợp lệ mới mỗi khi tải lại chi tiết.
        setBidAmount((cur) => {
          const curNum = Number(cur.replace(/\D/g, '')) || 0;
          return cur.trim() === '' || curNum < minNext ? String(minNext) : cur;
        });
        prevMinRef.current = String(minNext);
      } catch (err) {
        if (!silent) toast.error(auctionError(err) || 'Không tải được phiên đấu giá.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [auctionId, userId],
  );

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  // Gộp nhiều sự kiện realtime dồn dập (1 lượt auto-bid có thể bắn 2 event) thành 1 lần
  // tải lại chi tiết duy nhất, để các số liệu dẫn xuất (người tham gia, bidCount, ví,
  // người thắng, trạng thái giao hàng) luôn khớp server mà không cần F5.
  const scheduleRefresh = useCallback(
    (delay = 300) => {
      if (typeof window === 'undefined') return;
      if (refreshTimerRef.current !== null) window.clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = window.setTimeout(() => {
        refreshTimerRef.current = null;
        void loadDetail(true);
      }, delay);
    },
    [loadDetail],
  );

  useEffect(
    () => () => {
      if (refreshTimerRef.current !== null) window.clearTimeout(refreshTimerRef.current);
    },
    [],
  );

  useEffect(() => {
    if (!auction?.artwork?.artworkTitle || typeof document === 'undefined') return;
    const prev = document.title;
    document.title = `${auction.artwork.artworkTitle} — Đấu giá | dillustration`;
    return () => {
      document.title = prev;
    };
  }, [auction?.artwork?.artworkTitle]);

  useAuctionHub(auctionId, {
    onBidPlaced: (payload) => {
      if (payload.bid.bidStatus === 'Outbid') {
        void loadDetail(true);
        return;
      }
      setAuction((prev) =>
        prev
          ? {
              ...prev,
              currentPrice: payload.currentPrice,
              endAt: payload.endAt,
              bidCount: prev.bidCount + 1,
              leadingBidderId: payload.bid.bidderId,
            }
          : prev,
      );
      const nextMin = payload.minimumNextBid;
      setBidAmount((cur) =>
        cur.trim() === '' || cur === prevMinRef.current ? String(nextMin) : cur,
      );
      prevMinRef.current = String(nextMin);
      setBids((prev) =>
        prev.some((b) => b.bidId === payload.bid.bidId) ? prev : sortBids([payload.bid, ...prev]),
      );
      scheduleRefresh();
    },
    onAuctionExtended: (payload) => {
      setAuction((prev) => (prev ? { ...prev, endAt: payload.endAt } : prev));
      toast(`Phiên được gia hạn tới ${formatUniformTime(payload.endAt)}`);
    },
    onStatusChanged: (payload) => {
      setAuction((prev) =>
        prev
          ? {
              ...prev,
              auctionStatus: payload.status,
              currentPrice: payload.currentPrice,
              endAt: payload.endAt,
            }
          : prev,
      );
      scheduleRefresh(400);
    },
    onAuctionStarted: () => scheduleRefresh(100),
    onAuctionEnded: () => scheduleRefresh(100),
    onAuctionSettled: () => scheduleRefresh(100),
    onDeliveryUpdated: () => scheduleRefresh(100),
    onReconnectedRefetch: () => void loadDetail(true),
  });

  // Background job đổi trạng thái phiên (Active → Ended → Settled) còn người xem có thể
  // mất event realtime khi đang mất mạng / hub chưa kịp join. Hễ đồng hồ đã qua mốc mở
  // phiên hoặc kết thúc phiên mà server vẫn trả trạng thái cũ, tự hỏi lại mỗi 5 giây cho
  // tới khi nhận trạng thái mới — không cần người dùng tải lại trang.
  const awaitingStatusChange = Boolean(
    auction &&
      ((auction.auctionStatus === 'Active' &&
        new Date(auction.endAt).getTime() <= nowMs) ||
        (auction.auctionStatus === 'Scheduled' &&
          new Date(auction.startAt).getTime() <= nowMs)),
  );

  useEffect(() => {
    if (!awaitingStatusChange) return;
    void loadDetail(true);
    const id = window.setInterval(() => void loadDetail(true), 5000);
    return () => window.clearInterval(id);
  }, [awaitingStatusChange, loadDetail]);

  // Giao nhận vật lý không có event realtime: lượt xác nhận gửi hàng / nhận hàng /
  // kháng cáo của đối phương chỉ thấy khi tải lại chi tiết → làm mới im lặng mỗi 15 giây
  // trong lúc đơn còn đang chạy (dừng ngay khi về đích/hoàn tất).
  const deliveryPending = Boolean(
    (auction?.delivery &&
      (['AwaitingShipment', 'InTransit', 'Disputed'].includes(auction.delivery.status) ||
        auction.delivery.sellerAppealStatus === 'Pending')) ||
      auction?.auctionStatus === 'AwaitingPhysical',
  );

  useEffect(() => {
    if (!deliveryPending) return;
    const id = window.setInterval(() => void loadDetail(true), 15000);
    return () => window.clearInterval(id);
  }, [deliveryPending, loadDetail]);

  const handleToggleWatch = async () => {
    if (!userId) {
      toast.error('Vui lòng đăng nhập để theo dõi phiên đấu giá.');
      return;
    }
    try {
      const res = await auctionService.watch(auctionId, !watching);
      setWatching(res.isWatching);
      setAuction((prev) =>
        prev ? { ...prev, watchCount: Math.max(0, prev.watchCount + (res.isWatching ? 1 : -1)) } : prev,
      );
      toast.success(
        res.isWatching ? 'Bạn sẽ nhận thông báo khi có giá mới.' : 'Đã bỏ theo dõi.',
      );
    } catch {
      toast.error('Không thể cập nhật trạng thái theo dõi.');
    }
  };

  if (loading) {
    return (
      <div className="pg-auction">
        <main className="container" style={{ padding: '80px 24px' }}>
          <p className="muted">Đang tải phiên đấu giá…</p>
        </main>
      </div>
    );
  }

  if (!auction) {
    return (
      <div className="pg-auction">
        <main className="container" style={{ padding: '80px 24px', textAlign: 'center' }}>
          <h2>Không tìm thấy phiên đấu giá</h2>
          <p className="muted" style={{ margin: '12px 0 24px' }}>
            Phiên đấu giá không tồn tại hoặc đã bị gỡ.
          </p>
          <Link className="btn" href="/auctions">
            Quay lại danh sách đấu giá <ArrowIcon />
          </Link>
        </main>
      </div>
    );
  }

  const art = auction.artwork;
  const imgUrl = art?.imageUrl || art?.thumbnailUrl || '';
  const live = auction.auctionStatus === 'Active' && new Date(auction.endAt).getTime() > nowMs;
  const upcoming = auction.auctionStatus === 'Scheduled' && new Date(auction.startAt).getTime() > nowMs;
  const isSeller = Boolean(userId && auction.seller?.userId === userId);
  const minimumNextBid =
    auction.bidCount === 0 ? auction.startPrice : auction.currentPrice + auction.bidStep;
  // Nhãn trạng thái tiếng Việt (API trả enum tiếng Anh: AwaitingPhysical, InTransit, ...).
  const statusText = auctionStatusLabels[auction.auctionStatus] ?? auction.auctionStatus;
  const statusTone = live
    ? 'live'
    : upcoming || auction.auctionStatus === 'AwaitingPhysical' || auction.auctionStatus === 'InTransit'
      ? 'gold'
      : auction.auctionStatus === 'Completed' || auction.auctionStatus === 'Settled'
        ? 'ok'
        : 'ghost';
  // Phiên chưa mở (Scheduled) đếm ngược tới lúc BẮT ĐẦU, không phải tới lúc kết thúc.
  const cd = getCountdownParts(upcoming ? auction.startAt : auction.endAt, nowMs);
  const parsedBid = Number(bidAmount.replace(/\D/g, '')) || 0;
  const parsedMaxAutoBid = Number(maxAutoBid.replace(/\D/g, '')) || 0;
  const participants = auction.participants ?? [];
  const bidderCount = participants.filter((p) => p.role === 'Bidder').length;
  // Người đấu giá (bỏ seller) — dùng cho bản tóm tắt gọn sau khi phiên chốt.
  const bidders = participants
    .filter((p) => p.role === 'Bidder' || (p.bidCount ?? 0) > 0)
    .sort((a, b) => (b.highestBid ?? 0) - (a.highestBid ?? 0));
  // Phiên đã khép lại (không còn đếm ngược / không nhận bid nữa).
  const ended = !live && !upcoming;
  const winnerParticipant = auction.winnerId
    ? participants.find((p) => p.userId === auction.winnerId) ?? null
    : null;
  const winnerName = winnerParticipant?.fullName || 'Người thắng cuộc';
  const isWinnerUser = Boolean(userId && auction.winnerId && auction.winnerId === userId);
  const finalPrice = auction.finalPrice ?? auction.currentPrice;
  // Chỉ được tải file gốc / xem chứng nhận khi phiên đã chốt quyền sở hữu và tiền đã giải ngân:
  // phiên không có tranh vật lý xong ngay khi "Settled"; phiên có tranh vật lý phải chờ người
  // thắng chọn nhận bản số hoặc xác nhận đã nhận hàng ("Completed"). Lúc còn AwaitingPhysical /
  // InTransit / Disputed, backend trả 409 nên ẩn 2 nút để khỏi bấm vào rồi báo lỗi.
  const canDownloadDeliverable =
    auction.auctionStatus === 'Settled' || auction.auctionStatus === 'Completed';
  // Watermark chìm cho tranh hiển thị trong phiên đấu giá (vẽ trong canvas của
  // ProtectedArtworkViewer nên nằm chìm vào ảnh, không phải lớp DOM che nổi).
  // Ghi tên tác giả + người đang sở hữu: trước khi chốt phiên chính là người bán,
  // sau khi chốt (có winnerId) là người thắng cuộc.
  const authorName = auction.seller?.fullName || 'Họa sĩ';
  const currentOwnerName = auction.winnerId
    ? winnerName
    : (auction.seller?.fullName || 'Người sở hữu');
  const auctionWatermarkText = `Dillustration • Đấu giá • Tác giả: ${authorName} • Chủ sở hữu: ${currentOwnerName} • ${auction.auctionId.slice(0, 8).toUpperCase()}`;

  // Card người tạo phiên: khi phiên đã chốt thì đưa lên đầu cột phải.
  const sellerCard = <SellerHoverCard seller={auction.seller} />;

  const handleSubmitBid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) {
      toast.error('Vui lòng đăng nhập để đặt giá.');
      return;
    }
    if (isSeller) {
      toast.error('Bạn là chủ sở hữu phiên này, không thể tự đặt giá.');
      return;
    }
    if (!live) {
      toast.error('Phiên đấu giá hiện không nhận đặt giá.');
      return;
    }
    if (isAuto) {
      // Bật auto-bid chỉ đăng ký trần, chưa tạo lượt đặt giá và chưa khoá cọc.
      const maxNum = Number(maxAutoBid.replace(/\D/g, '')) || 0;
      if (maxNum < minimumNextBid) {
        toast.error(`Giá trần tự động phải lớn hơn hoặc bằng mức giá đặt tối thiểu (${formatVnd(minimumNextBid)}).`);
        return;
      }
      if (auction.buyNowPrice && maxNum >= auction.buyNowPrice) {
        toast.error(`Giá trần tự động phải thấp hơn giá mua ngay (${formatVnd(auction.buyNowPrice)}).`);
        return;
      }
      setSubmitting(true);
      try {
        await auctionService.bid(auctionId, minimumNextBid, true, maxNum);
        toast.success(`Đã bật Auto-bid · Trần ${formatVnd(maxNum)}`);
        setIsAuto(false);
        setMaxAutoBid('');
        await loadDetail(true);
      } catch (err) {
        toast.error(auctionError(err) || 'Bật Auto-bid thất bại.');
      } finally {
        setSubmitting(false);
      }
      return;
    }
    if (parsedBid < minimumNextBid) {
      toast.error(`Giá tối thiểu là ${formatVnd(minimumNextBid)}`);
      return;
    }
    if (wallet && wallet.wallet.balance < parsedBid) {
      toast.error(`Số dư ví không đủ (hiện có ${formatVnd(wallet.wallet.balance)}).`);
      return;
    }

    setSubmitting(true);
    try {
      await auctionService.bid(auctionId, parsedBid, false);
      toast.success('Đặt giá thành công!');
      await loadDetail(true);
    } catch (err) {
      if (err instanceof AuctionConflictError) {
        // Giá vừa bị người khác đè (409): đồng bộ ngay mức giá mới, không bắt F5.
        const conflict = err.conflictData;
        setAuction((prev) =>
          prev ? { ...prev, currentPrice: conflict.currentPrice, endAt: conflict.endAt } : prev,
        );
        setBidAmount(String(conflict.minimumNextBid));
        prevMinRef.current = String(conflict.minimumNextBid);
        toast.error(auctionError(err) || 'Phiên vừa được cập nhật, vui lòng đặt lại.');
        scheduleRefresh(0);
      } else {
        toast.error(auctionError(err) || 'Đặt giá thất bại.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelAutoBid = async () => {
    setCancellingAutoBid(true);
    try {
      await auctionService.cancelAutoBid(auctionId);
      toast.success('Đã huỷ Auto-bid. Lượt đặt giá hiện tại của bạn vẫn được giữ nguyên.');
      await loadDetail(true);
    } catch (err) {
      toast.error(auctionError(err) || 'Huỷ Auto-bid thất bại.');
    } finally {
      setCancellingAutoBid(false);
    }
  };

  const handleBuyNow = async () => {
    if (!userId) {
      toast.error('Vui lòng đăng nhập để mua ngay.');
      return;
    }
    if (isSeller) {
      toast.error('Bạn là chủ sở hữu phiên này, không thể tự mua ngay.');
      return;
    }
    if (!live || !auction.buyNowPrice) return;
    if (wallet && wallet.wallet.balance < auction.buyNowPrice) {
      toast.error(`Số dư ví không đủ (hiện có ${formatVnd(wallet.wallet.balance)}).`);
      return;
    }

    setBuyingNow(true);
    try {
      await auctionService.buyNow(auctionId);
      toast.success('Mua ngay thành công! Phiên đấu giá đã kết thúc.');
      await loadDetail(true);
    } catch (err) {
      toast.error(auctionError(err) || 'Mua ngay thất bại.');
    } finally {
      setBuyingNow(false);
    }
  };

  const handleLoadMoreBids = async () => {
    setLoadingMoreBids(true);
    try {
      const page = await auctionService.bids(auctionId, bidsCursor ?? undefined);
      setBids((prev) => {
        const existing = new Set(prev.map((b) => b.bidId));
        const fresh = page.items.filter((b) => !existing.has(b.bidId));
        return sortBids([...prev, ...fresh]);
      });
      setBidsCursor(page.nextCursor);
    } catch {
      toast.error('Không tải thêm được lịch sử đặt giá.');
    } finally {
      setLoadingMoreBids(false);
    }
  };

  return (
    <div className="pg-auction">
      <main className="container">
        <div className="top">
          <Link className="back intro" style={{ ['--d' as string]: 60 }} href="/auctions">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="m15 6-6 6 6 6" />
            </svg>
            Quay lại danh sách đấu giá
          </Link>
        </div>

        <h1 className="title-center intro" style={{ ['--d' as string]: 240 }}>
          {art?.artworkTitle || 'Phiên đấu giá'}
        </h1>

        <div className="lay">
          <div className="pic intro" style={{ ['--d' as string]: 180 }}>
            <div className="fr" id="fr">
              <ProtectedArtworkViewer
                artworkId={art?.artworkId || auction.auctionId}
                fallbackImageUrl={imgUrl}
                alt={art?.artworkTitle || 'Artwork'}
                fitMode="cover"
                onOpenLightbox={() => setLightboxOpen(true)}
                overlayWatermark={auctionWatermarkText}
                showWatermarkBadge={false}
              />
            </div>

            {!ended && (
            <div className="hist reveal">
              <div className="hd">
                <h3>Lịch sử đặt giá</h3>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span className="muted" style={{ fontSize: 14 }}>
                    {auction.watchCount} theo dõi
                  </span>
                  <button
                    type="button"
                    className="btn outline sm"
                    onClick={handleToggleWatch}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" style={{ width: 16 }}>
                      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                    <span>{watching ? 'Đang theo dõi' : 'Theo dõi phiên'}</span>
                  </button>
                </div>
              </div>
              <ul id="hist" style={{ maxHeight: 420, overflowY: 'auto' }}>
                {bids.length > 0 ? (
                  bids.map((b) => {
                    const pinned = b.bidStatus === 'Leading' || b.bidStatus === 'Won';
                    return (
                      <li
                        key={b.bidId}
                        style={
                          pinned
                            ? { position: 'sticky', top: 0, zIndex: 1, background: 'var(--bg)' }
                            : undefined
                        }
                      >
                        <span
                          style={{
                            width: 36,
                            height: 36,
                            borderRadius: '50%',
                            background: 'var(--primary)',
                            color: '#fff',
                            display: 'grid',
                            placeItems: 'center',
                            fontFamily: 'var(--serif)',
                            fontSize: 13,
                            flexShrink: 0,
                          }}
                        >
                          {initialsOf(b.bidder?.fullName)}
                        </span>
                        <b
                          style={{
                            flexShrink: 0,
                            width: 160,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {b.bidder?.fullName || 'Người đấu giá'}
                        </b>
                        <div style={{ width: 100, flexShrink: 0 }}>
                          {b.bidStatus === 'Leading' && <span className="badge live">Dẫn đầu</span>}
                          {b.bidStatus === 'Won' && <span className="badge gold">Thắng cuộc</span>}
                        </div>
                        <span className="p" style={{ flex: 1, textAlign: 'center', marginLeft: 0 }}>
                          {formatVnd(b.amount)}
                        </span>
                        <small style={{ flexShrink: 0, textAlign: 'right', color: '#DC2626', fontWeight: 600 }}>
                          {formatUniformDateTime(b.placedAt)}
                        </small>
                      </li>
                    );
                  })
                ) : (
                  <li className="muted">Chưa có lượt đặt giá nào. Hãy là người đầu tiên!</li>
                )}
              </ul>
              {bidsCursor !== null && bids.length < auction.bidCount && (
                <button
                  type="button"
                  className="btn outline sm block"
                  disabled={loadingMoreBids}
                  onClick={handleLoadMoreBids}
                  style={{ marginTop: 12 }}
                >
                  {loadingMoreBids ? 'Đang tải…' : 'Tải thêm lượt đặt giá cũ hơn'}
                </button>
              )}
            </div>
            )}

            {ended ? (
              <div className="reveal mt-6 rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-h1 flex items-center gap-2 text-base font-bold text-[#241F1A]">
                    <Users size={18} className="text-[#B24A26]" /> Người tham gia
                  </h3>
                  <span className="rounded-full border border-[#B24A26]/25 bg-[#B24A26]/10 px-3 py-1 text-xs font-semibold text-[#A8321C]">
                    {bidderCount} người đã đặt giá
                  </span>
                </div>

                {bidders.length > 0 ? (
                  <div className="mt-3">
                    <div className="flex items-center gap-3 border-b border-[#221E1A]/10 pb-1.5 text-[11.5px] font-semibold uppercase tracking-wide text-outline">
                      <span className="min-w-0 flex-1">Người đấu giá</span>
                      <span className="w-20 text-right">Số lần đấu</span>
                      <span className="w-28 text-right">Giá cao nhất</span>
                    </div>
                    <ul>
                      {bidders.map((p) => (
                        <li
                          key={p.userId}
                          className="flex items-center gap-3 border-b border-[#221E1A]/10 py-2.5 text-sm last:border-b-0"
                        >
                          <b className="min-w-0 flex-1 truncate font-medium text-[#241F1A]">
                            {p.fullName || 'Thành viên'}
                          </b>
                          <span className="w-20 text-right tabular-nums text-[#241F1A]">
                            {p.bidCount ?? 0} lượt
                          </span>
                          <span className="w-28 text-right font-semibold tabular-nums text-[#8A6A1F]">
                            {p.highestBid ? formatVnd(p.highestBid) : '—'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="mt-4 text-xs text-outline">Chưa có lượt đặt giá nào.</p>
                )}
              </div>
            ) : (
            <div className="reveal mt-6 rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-h1 flex items-center gap-2 text-base font-bold text-[#241F1A]">
                  <Users size={18} className="text-[#B24A26]" /> Người tham gia
                </h3>
                <span className="rounded-full border border-[#B24A26]/25 bg-[#B24A26]/10 px-3 py-1 text-xs font-semibold text-[#A8321C]">
                  {bidderCount} người đã đặt giá
                </span>
              </div>

              {participants.length > 0 ? (
                <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                  {participants.map((p) => (
                    <li
                      key={p.userId}
                      className="flex items-center gap-3 rounded-xl border border-[#221E1A]/10 bg-[#FFFCF6] px-3.5 py-2.5"
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EFE6D8] text-[13px] font-semibold text-[#5D554B]">
                        {initialsOf(p.fullName)}
                      </span>
                      <span className="min-w-0">
                        <b className="block truncate text-sm font-semibold text-[#241F1A]">
                          {p.fullName || 'Thành viên'}
                        </b>
                        <small className="block text-xs text-outline">
                          {p.role === 'Seller'
                            ? 'Tác giả'
                            : (p.bidCount ?? 0) > 0
                              ? `Đã đặt ${p.bidCount} lượt`
                              : 'Người đấu giá'}
                        </small>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 text-xs text-outline">Chưa có người tham gia.</p>
              )}
            </div>
            )}
          </div>

          <div className="info">
            {ended && sellerCard}

            {!ended && (
            <div className="bidbox reveal">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 2 }}>
                <span className={`badge ${statusTone}`}>{statusText}</span>
                <span className="lbl">
                  {live ? 'Thời gian còn lại' : upcoming ? 'Bắt đầu sau' : 'Phiên đã đóng'}
                </span>
              </div>
              <div className="cd dark">
                <div>
                  <b key={cd.d}>{cd.d}</b>
                  <span>Ngày</span>
                </div>
                <div>
                  <b key={cd.h}>{cd.h}</b>
                  <span>Giờ</span>
                </div>
                <div>
                  <b key={cd.m}>{cd.m}</b>
                  <span>Phút</span>
                </div>
                <div>
                  <b key={cd.s}>{cd.s}</b>
                  <span>Giây</span>
                </div>
              </div>
              <div className={`cur${wallet ? ' has-wallet' : ''}`}>
                <div className="cur-main">
                  <span className="lbl">{live ? 'Giá đang dẫn đầu' : upcoming ? 'Giá khởi điểm' : 'Giá chốt'}</span>
                  <b id="cur">{formatVnd(auction.finalPrice ?? auction.currentPrice)}</b>
                  <small>Bước: +{formatVnd(auction.bidStep)}</small>
                </div>

                {wallet && (
                  <div className="wbox">
                    <span className="wlbl">
                      <Wallet size={15} /> Số dư ví khả dụng
                    </span>
                    <b className="bal">{formatVnd(wallet.wallet.balance)}</b>
                    <div className="lock">
                      <span>Tiền đang khóa cọc:</span>
                      <span>{formatVnd(wallet.wallet.lockedBalance)}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
            )}

            {!ended && sellerCard}

            {ended && (
              <div className="reveal mt-[18px] space-y-4 rounded-3xl border border-[#8A6A1F]/35 bg-[#8A6A1F]/5 p-5 md:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-h1 flex items-center gap-2 text-base font-bold text-[#241F1A]">
                    <Trophy size={18} className="text-[#8A6A1F]" /> Kết quả phiên đấu giá
                  </h3>
                  <span className={`badge ${statusTone}`}>{statusText}</span>
                </div>

                {auction.winnerId ? (
                  <div className="space-y-3 rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-4">
                    <div className="flex items-center gap-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#8A6A1F]/15 text-sm font-semibold text-[#8A6A1F]">
                        {initialsOf(winnerName)}
                      </span>
                      <div className="min-w-0">
                        <b className="block truncate text-base font-semibold text-[#241F1A]">
                          {isWinnerUser ? 'Chúc mừng bạn đã thắng cuộc!' : winnerName}
                        </b>
                        <small className="block text-xs text-outline">
                          {isWinnerUser
                            ? 'Bạn là người thắng cuộc phiên này'
                            : 'Người thắng cuộc phiên đấu giá'}
                        </small>
                      </div>
                    </div>
                    <div className="flex items-baseline justify-between gap-3 border-t border-[#221E1A]/10 pt-3">
                      <span className="text-xs text-outline">Giá chốt</span>
                      <b className="font-h1 text-2xl font-bold text-[#8A6A1F]">
                        {formatVnd(finalPrice)}
                      </b>
                    </div>
                    {isWinnerUser && canDownloadDeliverable && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          className="btn sm"
                          onClick={async () => {
                            try {
                              const d = await auctionService.download(auction.auctionId);
                              setDeliverable(d);
                            } catch {
                              toast.error('Chưa có tệp bàn giao.');
                            }
                          }}
                        >
                          Tải tệp bàn giao
                        </button>
                        <button
                          type="button"
                          className="btn outline sm"
                          onClick={async () => {
                            try {
                              const c = await auctionService.getCertificate(auction.auctionId);
                              setCertificate(c);
                            } catch {
                              toast.error('Chưa có chứng nhận sở hữu.');
                            }
                          }}
                        >
                          Xem chứng nhận
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-4">
                    <p className="text-sm font-semibold text-[#241F1A]">
                      Phiên khép lại không có người thắng
                    </p>
                    <p className="mt-1 text-xs text-outline">
                      {auction.auctionStatus === 'Cancelled'
                        ? 'Phiên đã bị huỷ.'
                        : auction.auctionStatus === 'Expired'
                          ? 'Người thắng quá hạn thanh toán.'
                          : 'Không có lượt đặt giá nào.'}
                    </p>
                  </div>
                )}

              </div>
            )}

            {/* Kháng cáo của người bán khi người mua mở khiếu nại giao nhận (gửi bằng chứng trong 24h) */}
            {isSeller &&
            auction.delivery &&
            (auction.delivery.status === 'Disputed' ||
              auction.delivery.disputeReason ||
              auction.delivery.sellerAppealStatus) ? (
              <SellerDisputeAppealPanel
                auctionId={auction.auctionId}
                delivery={auction.delivery}
                onUpdated={() => void loadDetail(true)}
              />
            ) : null}

            {!ended && auction.hasPhysicalCopy && (
              <div className="reveal mt-[18px] space-y-4 rounded-3xl border border-[#8A6A1F]/35 bg-[#8A6A1F]/5 p-5 md:p-6">
                <div className="flex items-center gap-2.5 border-b border-[#8A6A1F]/30 pb-4">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#8A6A1F]/15 text-[#8A6A1F]">
                    <Package size={20} />
                  </div>
                  <div>
                    <h3 className="font-h1 flex flex-wrap items-center gap-2 text-sm font-bold text-[#241F1A]">
                      Bản tranh vật lý &amp; Giao vận an toàn
                      <span className="rounded-full bg-[#8A6A1F]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#8A6A1F]">
                        P2P Escrow
                      </span>
                    </h3>
                    <p className="text-xs text-outline">
                      Sàn trung gian bảo chứng ký quỹ 100% · Nhả tiền sau khi người mua xác nhận đã nhận tranh
                    </p>
                  </div>
                </div>

                {auction.physicalDescription ? (
                  <div className="rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-3.5">
                    <p className="text-xs font-semibold text-[#B24A26]">
                      Chi tiết tranh vật lý từ người bán:
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-[#241F1A]">
                      {auction.physicalDescription}
                    </p>
                  </div>
                ) : null}
              </div>
            )}

            {live && isSeller ? (
              <div
                className="reveal mt-[22px] rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-5"
                id="bidForm"
              >
                <p className="text-sm font-semibold text-[#241F1A]">
                  Bạn không thể đặt giá cho phiên đấu giá do chính bạn tạo.
                </p>
              </div>
            ) : live ? (
              <form className="form reveal" id="bidForm" onSubmit={handleSubmitBid} noValidate>
                {autoBidActive ? (
                  <div className="reveal mb-4 rounded-2xl border border-[#A7ACD9]/50 bg-[#1F2335]/5 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-[#241F1A]">Auto-bid đang hoạt động</p>
                        <p className="mt-1 text-xs text-outline">
                          <span>Trần</span>{' '}
                          <strong className="text-[#241F1A]">
                            {formatVnd(auction.myAutoBidMax ?? 0)}
                          </strong>
                          {' — '}hệ thống chỉ tự đặt giá khi có người đặt giá cao hơn. Huỷ Auto-bid để đổi trần.
                        </p>
                      </div>
                      <button
                        type="button"
                        className="btn sm"
                        onClick={() => void handleCancelAutoBid()}
                        disabled={cancellingAutoBid}
                      >
                        {cancellingAutoBid ? 'Đang huỷ…' : 'Huỷ Auto-bid'}
                      </button>
                    </div>
                  </div>
                ) : null}
                <label className="field">
                  <span style={{ fontSize: 14, fontWeight: 500 }}>Mức giá bạn muốn đặt (₫)</span>
                  <div className="amt">
                    <input
                      className="input"
                      id="amt"
                      inputMode="numeric"
                      value={parsedBid ? new Intl.NumberFormat('vi-VN').format(parsedBid) : ''}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/\D/g, '');
                        setBidAmount(raw);
                      }}
                    />
                    <span>₫</span>
                  </div>
                </label>

                <div className="steps">
                  {[0, 1, 2, 5].map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setBidAmount(String(minimumNextBid + k * auction.bidStep))}
                    >
                      {k === 0 ? 'Giá tối thiểu' : `+${k} Step`}
                    </button>
                  ))}
                </div>

                <div className={`auto${isAuto ? ' on' : ''}`} id="auto">
                  <label className="switch">
                    <input
                      type="checkbox"
                      checked={isAuto}
                      disabled={autoBidActive}
                      onChange={(e) => setIsAuto(e.target.checked)}
                    />
                    <span>Đặt giá bằng Auto-bid</span>
                  </label>
                  <p>
                    Bật Auto-bid để đăng ký giá trần: nếu bạn chưa đặt giá trong phiên này, hệ thống đặt ngay một lượt (giá khởi điểm khi phiên trống, hoặc vượt giá đang dẫn đầu); nếu bạn đã đặt giá, hệ thống chỉ lưu trần và tự tăng theo bước (+{formatVnd(auction.bidStep)}) khi bị đè, không vượt quá trần.
                  </p>
                  <div className="cap">
                    <input
                      className="input"
                      inputMode="numeric"
                      placeholder="Giá trần tối đa (₫)"
                      disabled={autoBidActive}
                      value={
                        maxAutoBid
                          ? new Intl.NumberFormat('vi-VN').format(Number(maxAutoBid.replace(/\D/g, '')))
                          : ''
                      }
                      onChange={(e) => setMaxAutoBid(e.target.value.replace(/\D/g, ''))}
                    />
                  </div>
                </div>

                <button
                  className="btn block"
                  type="submit"
                  disabled={submitting}
                  style={{ ['--base' as string]: '#9a2b22', ['--hov' as string]: '#6b1a16' }}
                >
                  {submitting
                    ? 'Đang gửi…'
                    : isAuto
                      ? `Kích hoạt Auto-bid · Trần ${formatVnd(parsedMaxAutoBid)}`
                      : `Đặt giá ${formatVnd(parsedBid)}`}
                  <ArrowIcon />
                </button>

                {auction.buyNowPrice && auction.currentPrice < auction.buyNowPrice ? (
                  <button
                    className="btn block"
                    type="button"
                    disabled={buyingNow}
                    onClick={() => setConfirmBuyNow(true)}
                    style={{
                      ['--base' as string]: 'linear-gradient(90deg,#e7c07a,#d3a04b)',
                      ['--hov' as string]: '#b8862f',
                      ['--fg' as string]: '#3a2410',
                      ['--fgh' as string]: '#2e0206',
                      marginTop: 10,
                    }}
                  >
                    {buyingNow ? 'Đang xử lý…' : `Mua ngay ${formatVnd(auction.buyNowPrice)}`}
                    {!buyingNow && <ArrowIcon />}
                  </button>
                ) : null}

                <p className="fine">
                  {isVie
                    ? 'Bằng việc đặt giá, bạn đồng ý với Quy chế sàn đấu giá & Điều lệ bản quyền.'
                    : 'By placing a bid, you agree to the Auction House Rules & Copyright Charter.'}
                </p>
              </form>
            ) : upcoming ? (
              <div className="ended-note reveal">
                Phiên sẽ bắt đầu sau {cd.d} ngày {cd.h}:{cd.m}:{cd.s}. Khám phá các phiên khác đang diễn ra.
                <div style={{ marginTop: 14, display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
                  <Link className="btn sm" href="/auctions">
                    Phiên đang mở <ArrowIcon />
                  </Link>
                </div>
              </div>
            ) : null}

            {userId && (auction.winnerId === userId || isSeller) && auction.hasPhysicalCopy && (
              <div style={{ marginTop: 28, display: 'grid', gap: 16 }}>
                <PhysicalDeliveryCard
                  auction={auction}
                  userId={userId}
                  onReload={() => void loadDetail(true)}
                />
              </div>
            )}
          </div>
        </div>

        {isSeller && <AuctionSessionStats auction={auction} />}

        <div style={{ height: 120 }} />
      </main>

      {lightboxOpen && (
        <ProtectedArtworkLightbox
          artworkId={art?.artworkId || auction.auctionId}
          imageUrl={imgUrl}
          alt={art?.artworkTitle || 'Artwork'}
          onClose={() => setLightboxOpen(false)}
          overlayWatermark={auctionWatermarkText}
          showWatermarkBadge={false}
        />
      )}

      {deliverable && (
        <DeliverablesDownloadModal
          deliverable={deliverable}
          onClose={() => setDeliverable(null)}
        />
      )}

      {certificate && (
        <AuctionCertificateCard
          certificate={certificate}
          onClose={() => setCertificate(null)}
        />
      )}

      {confirmBuyNow && auction.buyNowPrice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#F0E7D8]/85 p-4 backdrop-blur-md">
          <div className="w-full max-w-lg rounded-3xl border border-[#B24A26]/40 bg-[#F7F2E9] p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#B24A26]/40 bg-[#B24A26]/15 text-[#B24A26]">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" style={{ width: 22, height: 22 }}>
                  <path d="m13 2-9 12h6l-1 8 9-12h-6z" />
                </svg>
              </div>
              <div>
                <h3 className="font-h1 text-base font-bold text-[#B24A26]">Xác nhận mua ngay?</h3>
                <p className="mt-1 text-xs text-on-surface-variant">
                  Số tiền sẽ bị trừ khỏi ví <strong className="text-[#241F1A]">ngay lập tức</strong> và phiên đấu giá sẽ{' '}
                  <strong className="text-[#241F1A]">kết thúc luôn cho mọi người</strong>. Thao tác này không thể hoàn tác.
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-1.5 rounded-2xl border border-[#221E1A]/10 bg-[#F0E7D8]/25 p-4 text-xs text-on-surface-variant">
              <p>
                Tác phẩm: <strong className="text-[#241F1A]">{art?.artworkTitle || 'Phiên đấu giá'}</strong>
              </p>
              <p>
                Giá mua ngay: <strong className="text-[#B24A26]">{formatVnd(auction.buyNowPrice)}</strong>
              </p>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-3 border-t border-[#221E1A]/10 pt-4">
              <button
                type="button"
                onClick={() => setConfirmBuyNow(false)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-outline hover:text-[#241F1A] transition"
              >
                Huỷ
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmBuyNow(false);
                  void handleBuyNow();
                }}
                className="rounded-xl bg-[#B24A26] px-5 py-2 text-xs font-bold text-white transition hover:opacity-90"
              >
                Xác nhận mua ngay
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
