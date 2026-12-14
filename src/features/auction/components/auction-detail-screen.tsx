'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import '@/styles/pages/auction.css';
import { formatUniformDate, formatUniformTime } from '@/lib/date-utils';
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
import { ProtectedArtworkLightbox } from '@/features/marketplace/components/protected-artwork-viewer';
import { PhysicalDeliveryCard } from './physical-delivery-card';
import { AuctionCertificateCard } from './auction-certificate-card';
import { DeliverablesDownloadModal } from './deliverables-download-modal';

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
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [deliverable, setDeliverable] = useState<DeliverableDownloadDto | null>(null);
  const [certificate, setCertificate] = useState<AuctionCertificateDto | null>(null);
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
        setBids(sortBids(detailRes.recentBids));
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
  const code = `#${auction.auctionId.slice(0, 8).toUpperCase()}`;
  const parsedBid = Number(bidAmount.replace(/\D/g, '')) || 0;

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
          <button
            type="button"
            className="btn outline sm intro"
            style={{ ['--d' as string]: 120 }}
            onClick={handleToggleWatch}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" style={{ width: 16 }}>
              <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
            <span>{watching ? 'Đang theo dõi' : 'Theo dõi phiên'}</span>
          </button>
        </div>

        <div className="lay">
          <div className="pic intro" style={{ ['--d' as string]: 180 }}>
            <div className="fr" id="fr" onClick={() => setLightboxOpen(true)}>
              <img src={imgUrl} alt={art?.artworkTitle || 'Artwork'} />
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
          </div>

          <div className="info">
            <div className="badges intro" style={{ ['--d' as string]: 240 }}>
              <span className={`badge ${live ? 'live' : 'ghost'}`}>
                {live ? 'Đang diễn ra' : auction.auctionStatus}
              </span>
              <span className="badge gold">Bản gốc duy nhất</span>
              {art?.style && <span className="badge ghost">{art.style}</span>}
            </div>

            <h1 className="intro" style={{ ['--d' as string]: 300 }}>
              {art?.artworkTitle || 'Phiên đấu giá'}
            </h1>
            <p className="lic intro" style={{ ['--d' as string]: 360 }}>
              Bản quyền thương mại kỹ thuật số · Mã phiên {code}
            </p>

            <div className="specs reveal">
              <div>
                Tác giả<b>{auction.seller?.fullName || 'dillustration'}</b>
              </div>
              <div>
                Ngày mở<b>{formatUniformDate(auction.startAt)}</b>
              </div>
              <div>
                Định dạng<b>{art?.fileFormat || 'PNG / PSD'}</b>
              </div>
              <div>
                Tệp bàn giao<b>{art?.deliverableCount ?? 1} tệp tranh gốc</b>
              </div>
            </div>

            <div className="bidbox reveal">
              <span className="lbl">{live ? 'Thời gian còn lại' : 'Phiên đã đóng'}</span>
              <div className="cd dark">
                <div>
                  <b>{cd.d}</b>
                  <span>Ngày</span>
                </div>
                <div>
                  <b>{cd.h}</b>
                  <span>Giờ</span>
                </div>
                <div>
                  <b>{cd.m}</b>
                  <span>Phút</span>
                </div>
                <div>
                  <b>{cd.s}</b>
                  <span>Giây</span>
                </div>
              </div>
              <div className="cur">
                <div>
                  <span className="lbl">{live ? 'Giá đang dẫn đầu' : 'Giá chốt'}</span>
                  <b id="cur">{formatVnd(auction.finalPrice ?? auction.currentPrice)}</b>
                </div>
                <small>
                  Bước: +{formatVnd(auction.bidStep)}
                  <br />
                  Khởi điểm: {formatVnd(auction.startPrice)}
                </small>
              </div>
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
                        Chi tiết: <b style={{ display: 'inline', color: 'var(--ink)' }}>{auction.physicalDescription}</b>
                      </>
                    ) : null}
                  </p>
                </div>
              </div>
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
                      {k === 0 ? 'Mặc định' : `+${k} Step`}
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
                      : `Đặt giá ${formatVnd(parsedBid)}`}
                  <ArrowIcon />
                </button>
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

            <div className="hist reveal">
              <div className="hd">
                <h3>
                  Lịch sử đặt giá (<span>{bids.length}</span>)
                </h3>
                <span className="muted" style={{ fontSize: 14 }}>
                  {auction.watchCount} theo dõi
                </span>
              </div>
              <ul id="hist">
                {bids.length > 0 ? (
                  bids.map((b) => (
                    <li key={b.bidId}>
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
                      <div>
                        <b>{b.bidder?.fullName || 'Người đấu giá'}</b>
                        <br />
                        <small className="muted">
                          {formatUniformTime(b.placedAt)}
                          {b.bidStatus === 'Leading' ? ' · Đang dẫn đầu' : ''}
                        </small>
                      </div>
                      <span className="p">{formatVnd(b.amount)}</span>
                    </li>
                  ))
                ) : (
                  <li className="muted">Chưa có lượt đặt giá nào. Hãy là người đầu tiên!</li>
                )}
              </ul>
            </div>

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
    </div>
  );
}
