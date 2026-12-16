'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import '@/styles/pages/auction.css';
import { formatUniformDate, formatUniformDateTime, formatUniformTime } from '@/lib/date-utils';
import {
  auctionError,
  auctionService,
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
import { PhysicalDeliveryAgreementModal } from './physical-delivery-agreement-modal';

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
  const [auction, setAuction] = useState<AuctionDetailDto | null>(null);
  const [bids, setBids] = useState<BidDto[]>([]);
  const [wallet, setWallet] = useState<WalletOverviewDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [watching, setWatching] = useState(false);
  const [bidAmount, setBidAmount] = useState('');
  const [isAuto, setIsAuto] = useState(false);
  const [maxAutoBid, setMaxAutoBid] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [buyingNow, setBuyingNow] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [deliverable, setDeliverable] = useState<DeliverableDownloadDto | null>(null);
  const [certificate, setCertificate] = useState<AuctionCertificateDto | null>(null);
  const [showPhysicalAgreement, setShowPhysicalAgreement] = useState(false);
  const [confirmBuyNow, setConfirmBuyNow] = useState(false);
  const [bidsCursor, setBidsCursor] = useState<string | null | undefined>(undefined);
  const [loadingMoreBids, setLoadingMoreBids] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const prevMinRef = useRef('');

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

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
        setBidAmount((cur) => (cur.trim() === '' ? String(minNext) : cur));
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
    },
    onAuctionSettled: () => void loadDetail(true),
    onReconnectedRefetch: () => void loadDetail(true),
  });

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
  const isSeller = Boolean(userId && auction.seller?.userId === userId);
  const minimumNextBid =
    auction.bidCount === 0 ? auction.startPrice : auction.currentPrice + auction.bidStep;
  const cd = getCountdownParts(auction.endAt, nowMs);
  const parsedBid = Number(bidAmount.replace(/\D/g, '')) || 0;
  const parsedMaxAutoBid = Number(maxAutoBid.replace(/\D/g, '')) || 0;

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
    if (parsedBid < minimumNextBid) {
      toast.error(`Giá tối thiểu là ${formatVnd(minimumNextBid)}`);
      return;
    }
    const maxNum = isAuto ? Number(maxAutoBid.replace(/\D/g, '')) || 0 : undefined;
    if (isAuto && (!maxNum || maxNum < parsedBid)) {
      toast.error('Giá trần tự động phải lớn hơn hoặc bằng mức giá đặt.');
      return;
    }
    if (wallet && wallet.wallet.balance < parsedBid) {
      toast.error(`Số dư ví không đủ (hiện có ${formatVnd(wallet.wallet.balance)}).`);
      return;
    }

    setSubmitting(true);
    try {
      await auctionService.bid(auctionId, parsedBid, isAuto, maxNum);
      toast.success('Đặt giá thành công!');
      await loadDetail(true);
    } catch (err) {
      toast.error(auctionError(err) || 'Đặt giá thất bại.');
    } finally {
      setSubmitting(false);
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
              />
            </div>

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
                        <small className="muted" style={{ flexShrink: 0, textAlign: 'right' }}>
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
          </div>

          <div className="info">
            <div className="bidbox reveal">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 2 }}>
                <span className={`badge ${live ? 'live' : 'ghost'}`}>
                  {live ? 'Đang diễn ra' : auction.auctionStatus}
                </span>
                <span className="lbl">{live ? 'Thời gian còn lại' : 'Phiên đã đóng'}</span>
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
              <div className="cur">
                <div>
                  <span className="lbl">{live ? 'Giá đang dẫn đầu' : 'Giá chốt'}</span>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
                    <b id="cur">{formatVnd(auction.finalPrice ?? auction.currentPrice)}</b>
                    {auction.buyNowPrice ? (
                      <span className="buynow">Giá mua ngay: {formatVnd(auction.buyNowPrice)}</span>
                    ) : null}
                  </div>
                </div>
                <small>Bước: +{formatVnd(auction.bidStep)}</small>
              </div>
            </div>

            <div className="seller">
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
                {initialsOf(auction.seller?.fullName)}
              </span>
              <div>
                <b>{auction.seller?.fullName || 'Họa sĩ dillustration'}</b>
                <small>Người tạo phiên đấu giá</small>
              </div>
              {auction.seller?.creatorProfileId && (
                <Link
                  className="btn outline sm"
                  href={`/creators/${auction.seller.creatorProfileId}`}
                >
                  Xem profile
                </Link>
              )}
            </div>

            {auction.hasPhysicalCopy && (
              <div className="esc reveal">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" />
                  <path d="M9 12l2 2 4-4" />
                </svg>
                <div>
                  <b>Bản tranh vật lý &amp; Giao vận an toàn · P2P Escrow</b>
                  <p>
                    Sàn trung gian bảo chứng ký quỹ 100% · Nhả tiền sau khi người mua xác nhận đã nhận tranh
                    {auction.physicalDescription ? (
                      <>
                        <br />
                        <button
                          type="button"
                          onClick={() => setShowPhysicalAgreement(true)}
                          style={{
                            display: 'inline',
                            color: 'var(--primary)',
                            fontWeight: 500,
                            textDecoration: 'underline',
                            cursor: 'pointer',
                          }}
                        >
                          Chi tiết
                        </button>
                      </>
                    ) : null}
                  </p>
                </div>
              </div>
            )}

            {showPhysicalAgreement && (
              <PhysicalDeliveryAgreementModal
                auctionId={auction.auctionId}
                artworkTitle={art?.artworkTitle}
                sellerName={auction.seller?.fullName}
                physicalDescription={auction.physicalDescription}
                onClose={() => setShowPhysicalAgreement(false)}
              />
            )}

            {live ? (
              <form className="form reveal" id="bidForm" onSubmit={handleSubmitBid} noValidate>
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
                      onChange={(e) => setIsAuto(e.target.checked)}
                    />
                    <span>Đặt giá bằng Auto-bid</span>
                  </label>
                  <p>
                    Hệ thống tự tăng giá theo bước (+{formatVnd(auction.bidStep)}) mỗi khi có người đè giá, nhưng không vượt mức trần bạn cài đặt.
                  </p>
                  <div className="cap">
                    <input
                      className="input"
                      inputMode="numeric"
                      placeholder="Giá trần tối đa (₫)"
                      value={
                        maxAutoBid
                          ? new Intl.NumberFormat('vi-VN').format(Number(maxAutoBid.replace(/\D/g, '')))
                          : ''
                      }
                      onChange={(e) => setMaxAutoBid(e.target.value.replace(/\D/g, ''))}
                    />
                  </div>
                </div>

                <button className="btn block" type="submit" disabled={submitting || isSeller}>
                  {submitting
                    ? 'Đang gửi…'
                    : isSeller
                      ? 'Bạn là chủ phiên đấu giá'
                      : isAuto
                        ? `Auto-bid · Trần ${formatVnd(parsedMaxAutoBid)}`
                        : `Đặt giá ${formatVnd(parsedBid)}`}
                  <ArrowIcon />
                </button>

                {auction.buyNowPrice && auction.currentPrice < auction.buyNowPrice && !isSeller ? (
                  <button
                    className="btn block"
                    type="button"
                    disabled={buyingNow}
                    onClick={() => setConfirmBuyNow(true)}
                    style={{ ['--base' as string]: 'linear-gradient(90deg,#e9b44c,var(--primary))', marginTop: 10 }}
                  >
                    {buyingNow ? 'Đang xử lý…' : `Mua ngay ${formatVnd(auction.buyNowPrice)}`}
                    {!buyingNow && <ArrowIcon />}
                  </button>
                ) : null}

                <p className="fine">
                  Bằng việc đặt giá, bạn đồng ý với Quy chế sàn đấu giá &amp; Điều lệ bản quyền.
                </p>
              </form>
            ) : (
              <div className="ended-note reveal">
                Phiên này đã khép lại. Khám phá các phiên khác đang diễn ra.
                <div style={{ marginTop: 14, display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
                  <Link className="btn sm" href="/auctions">
                    Phiên đang mở <ArrowIcon />
                  </Link>
                  {userId && auction.winnerId === userId && (
                    <>
                      <button
                        type="button"
                        className="btn outline sm"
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
                    </>
                  )}
                </div>
              </div>
            )}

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

        <div style={{ height: 120 }} />
      </main>

      {lightboxOpen && (
        <ProtectedArtworkLightbox
          artworkId={art?.artworkId || auction.auctionId}
          imageUrl={imgUrl}
          alt={art?.artworkTitle || 'Artwork'}
          onClose={() => setLightboxOpen(false)}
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
