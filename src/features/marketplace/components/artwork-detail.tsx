'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { X } from 'lucide-react';
import '@/styles/pages/artwork.css';
import { useLanguage } from '@/context/language-context';
import { formatUniformDate } from '@/lib/date-utils';
import CreateCommissionModal from '@/components/modals/CreateCommissionModal';
import {
  creatorRateCardService,
  getPackageSlotInfo,
  type RateCardPackage,
} from '@/features/creator-studio/services/creator-rate-card.service';
import type { CreatorProfileDto } from '@/features/creator-studio/types/creator-profile.types';
import { auctionService } from '@/features/auction/services/auction.service';
import type { ArtworkProvenanceDto } from '@/features/auction/types/auction.types';
import {
  marketplaceService,
  type CreatorReviewDto,
  type MarketplaceArtwork,
} from '../services/marketplace.service';
import { ProtectedArtworkLightbox } from './protected-artwork-viewer';
import { useArtworkComments } from './use-artwork-comments';
import { useAuthStore } from '@/store/use-auth-store';

function ArrowIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M3 8h10M9 4l4 4-4 4" />
    </svg>
  );
}

function formatVnd(value: number, isEng = false) {
  return isEng
    ? `${new Intl.NumberFormat('vi-VN').format(Math.round(value))} VND`
    : `${new Intl.NumberFormat('vi-VN').format(Math.round(value))}đ`;
}

function initialsOf(name?: string | null) {
  const parts = (name || 'DL')
    .replace(/\(.*?\)/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'DL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function parseReviewTags(raw?: string | null) {
  if (!raw) return '';
  return raw.replace(/\[(?:Điểm|Đặc điểm) nổi bật:\s*[^\]]+\]/gi, '').trim();
}

function matchArtworkPackage(
  artwork: MarketplaceArtwork | null,
  rates: RateCardPackage[],
): { pkg: RateCardPackage | null } {
  if (!artwork || rates.length === 0) return { pkg: null };
  const urls = new Set([artwork.imageUrl, artwork.thumbnailUrl].filter(Boolean) as string[]);
  const sampleMatched = rates.find((r) => r.sampleUrls?.some((u) => urls.has(u)));
  if (sampleMatched) return { pkg: sampleMatched };
  if (typeof artwork.startingPrice === 'number' && artwork.startingPrice > 0) {
    const closest = [...rates].sort(
      (a, b) => Math.abs(a.price - artwork.startingPrice!) - Math.abs(b.price - artwork.startingPrice!),
    )[0];
    return { pkg: closest ?? rates[0] };
  }
  return { pkg: rates[0] };
}

function ArtworkDetailContent({
  id,
  mode,
  onClose,
}: {
  id: string;
  mode: 'page' | 'modal';
  onClose?: () => void;
}) {
  const { lang } = useLanguage();
  const isEng = lang === 'ENG';
  const currentUserId = useAuthStore((state) => state.user?.id);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const [artwork, setArtwork] = useState<MarketplaceArtwork | null>(null);
  const [creatorProfile, setCreatorProfile] = useState<CreatorProfileDto | null>(null);
  const [rates, setRates] = useState<RateCardPackage[]>([]);
  const [reviews, setReviews] = useState<CreatorReviewDto[]>([]);
  const [artistArtworks, setArtistArtworks] = useState<MarketplaceArtwork[]>([]);
  const [provenance, setProvenance] = useState<ArtworkProvenanceDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [bottomTab, setBottomTab] = useState<'reviews' | 'comments'>('reviews');
  const [isCommissionOpen, setIsCommissionOpen] = useState(false);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);

  const { comment, setComment, comments, submit, submitting } = useArtworkComments(id);

  useEffect(() => {
    let active = true;
    setLoading(true);
    marketplaceService
      .getArtworkDetail(id)
      .then(async (detail) => {
        if (!active) return;
        const art = detail.artwork;
        const creatorId = art.creatorProfileId;
        const [profileRes, ratesRes, reviewsRes, allArtworksRes, provRes] = await Promise.all([
          marketplaceService.getCreatorById(creatorId).catch(() => null),
          creatorRateCardService.get(creatorId).catch(() => []),
          marketplaceService.getCreatorReviews(creatorId).catch(() => []),
          marketplaceService.getArtworks().catch(() => []),
          auctionService.getProvenance(id).catch(() => null),
        ]);
        if (!active) return;
        setArtwork(art);
        setCreatorProfile(profileRes);
        setRates(ratesRes);
        setReviews(reviewsRes);
        if (reviewsRes.length === 0) setBottomTab('comments');
        setArtistArtworks(
          allArtworksRes
            .filter((item) => item.creatorProfileId === creatorId && item.moderationStatus === 'Approved' && item.id !== art.id)
            .slice(0, 4),
        );
        setProvenance(provRes);
      })
      .catch(() => {
        if (active) setArtwork(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    if (!artwork || typeof document === 'undefined') return;
    const prev = document.title;
    document.title = `${artwork.title} — dillustration`;
    return () => {
      document.title = prev;
    };
  }, [artwork]);

  const { pkg: matchedPkg } = useMemo(() => matchArtworkPackage(artwork, rates), [artwork, rates]);
  const pkgSlot = matchedPkg ? getPackageSlotInfo(matchedPkg) : null;
  const pkgRevisions = matchedPkg?.milestones?.[0]?.maxRevisions ?? matchedPkg?.maxRevisions ?? 3;
  const creatorDisplay =
    creatorProfile?.displayName ||
    artwork?.creatorName ||
    (isEng ? 'dillustration Artist' : 'Họa sĩ dillustration');
  const ratingAverage = creatorProfile?.ratingAverage ?? artwork?.creatorRating ?? 0;
  const ratingCount = creatorProfile?.ratingCount ?? reviews.length;
  const followerCount = creatorProfile?.followerCount ?? 0;
  const isOwnArtwork = Boolean(currentUserId && creatorProfile?.userId && currentUserId === creatorProfile.userId);
  const canCommission = !isOwnArtwork && creatorProfile?.isAcceptingOrders !== false && !(pkgSlot?.isFull ?? false);

  const handleShare = async () => {
    const shareUrl = typeof window !== 'undefined' ? `${window.location.origin}/artworks/${id}` : '';
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success(isEng ? 'Artwork link copied' : 'Đã sao chép liên kết tác phẩm');
    } catch {
      toast(shareUrl);
    }
  };

  if (loading) {
    return (
      <div className="pg-artwork" data-no-translate="true">
        <main className="container" style={{ padding: '60px 24px' }}>
          <p className="muted">{isEng ? 'Loading artwork details…' : 'Đang tải thông tin tác phẩm…'}</p>
        </main>
      </div>
    );
  }

  if (!artwork) {
    return (
      <div className="pg-artwork" data-no-translate="true">
        <main className="container" style={{ padding: '80px 24px', textAlign: 'center' }}>
          <h2>{isEng ? 'Artwork not found' : 'Không tìm thấy tác phẩm'}</h2>
          <p className="muted" style={{ margin: '12px 0 24px' }}>
            {isEng
              ? 'This artwork may have been removed or the URL does not exist.'
              : 'Tác phẩm có thể đã bị gỡ hoặc đường dẫn không tồn tại.'}
          </p>
          <Link className="btn" href="/explore">
            {isEng ? 'Back to Explore' : 'Quay lại khám phá'} <ArrowIcon />
          </Link>
        </main>
      </div>
    );
  }

  const displayImg = artwork.imageUrl || artwork.thumbnailUrl || '';
  const displayPrice = matchedPkg?.price || artwork.startingPrice || 500000;
  const remainingSlots = pkgSlot?.remaining ?? creatorProfile?.availableSlots ?? 0;

  return (
    <div className="pg-artwork" data-no-translate="true">
      <main className="container">
        <div className="top" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div className="crumb intro" style={{ ['--d' as string]: 60 }}>
            <Link href="/explore">{isEng ? 'Explore' : 'Khám phá'}</Link>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="m9 6 6 6-6 6" />
            </svg>
            <Link href={`/explore?category=${encodeURIComponent(artwork.categoryName || '')}`}>
              {artwork.categoryName || (isEng ? 'Uncategorized' : 'Chưa phân loại')}
            </Link>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="m9 6 6 6-6 6" />
            </svg>
            <span>{artwork.title}</span>
          </div>
          {mode === 'modal' && onClose && (
            <button
              type="button"
              className="btn outline sm"
              onClick={onClose}
              aria-label={isEng ? 'Close' : 'Đóng'}
            >
              <X size={16} /> {isEng ? 'Close' : 'Đóng'}
            </button>
          )}
        </div>

        <section className="art">
          <div className="stage intro" style={{ ['--d' as string]: 160 }}>
            <div className="frame" id="frame" onClick={() => setIsLightboxOpen(true)}>
              <div className="bl" style={{ backgroundImage: `url('${displayImg}')` }} />
              <img src={displayImg} alt={artwork.title} />
              <div className="bdg">
                <span className="badge gold">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" style={{ width: 14 }}>
                    <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" />
                    <path d="M9 12l2 2 4-4" />
                  </svg>
                  {isEng ? '1/1 Original Certificate' : 'Chứng nhận Độc bản 1/1'}
                </span>
                {artwork.isAiGenerated ? (
                  <span className="badge ai">{isEng ? 'AI-assisted' : 'Có hỗ trợ AI'}</span>
                ) : (
                  <span className="badge ok">{isEng ? '100% Hand-drawn' : '100% Vẽ tay'}</span>
                )}
              </div>
              <span className="zoom" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
                </svg>
              </span>
            </div>

            <div className="under">
              <span>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
                {new Intl.NumberFormat('vi-VN').format(artwork.viewCount ?? 0)}{' '}
                {isEng ? 'views' : 'lượt xem'}
              </span>
              <span>
                {isEng ? 'Click artwork to view fullscreen' : 'Bấm vào tranh để xem toàn màn hình'}
              </span>
              <button type="button" className="btn outline sm" id="share" onClick={handleShare}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" style={{ width: 16 }}>
                  <circle cx="18" cy="5" r="3" />
                  <circle cx="6" cy="12" r="3" />
                  <circle cx="18" cy="19" r="3" />
                  <path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" />
                </svg>
                {isEng ? 'Share' : 'Chia sẻ'}
              </button>
            </div>
          </div>

          <div className="side">
            <span className="tag intro" style={{ ['--d' as string]: 220 }}>
              {artwork.categoryName || (isEng ? 'Artwork' : 'Tác phẩm')}
            </span>
            <h1 className="intro" style={{ ['--d' as string]: 300 }}>
              {artwork.title}
            </h1>
            <div className="date intro" style={{ ['--d' as string]: 360 }}>
              {isEng
                ? `Posted ${formatUniformDate(artwork.createdAt, { fallback: 'Recently' })} · ${
                    artwork.licenseType === 'Commercial' ? 'Commercial license' : 'Personal license'
                  }`
                : `Đăng ngày ${formatUniformDate(artwork.createdAt, { fallback: 'Mới đây' })} · ${
                    artwork.licenseType === 'Commercial' ? 'Giấy phép thương mại' : 'Giấy phép cá nhân'
                  }`}
            </div>

            <Link className="who-card reveal" href={`/creators/${artwork.creatorProfileId}`}>
              <span
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: '50%',
                  background: 'var(--primary)',
                  color: '#fff',
                  display: 'grid',
                  placeItems: 'center',
                  fontFamily: 'var(--serif)',
                  fontSize: 18,
                  overflow: 'hidden',
                  flexShrink: 0,
                }}
              >
                {creatorProfile?.avatarUrl ? (
                  <img
                    src={creatorProfile.avatarUrl}
                    alt={creatorDisplay}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  initialsOf(creatorDisplay)
                )}
              </span>
              <div>
                <b>{creatorDisplay}</b>
                <small>
                  ★{' '}
                  {ratingCount > 0
                    ? `${ratingAverage.toFixed(1)} (${ratingCount})`
                    : isEng
                      ? 'No reviews yet'
                      : 'Chưa có đánh giá'}{' '}
                  · {followerCount} {isEng ? 'followers' : 'theo dõi'}
                </small>
              </div>
              <span className="circ go">
                <ArrowIcon />
              </span>
            </Link>

            <p className="desc reveal">
              {artwork.description ||
                (isEng
                  ? 'The artist has not added a description for this artwork yet.'
                  : 'Họa sĩ chưa thêm mô tả cho tác phẩm này.')}
            </p>

            {artwork.tags && artwork.tags.length > 0 && (
              <div className="tagz reveal">
                {artwork.tags.map((t) => (
                  <Link key={t} href={`/explore?tag=${encodeURIComponent(t)}`}>
                    #{t}
                  </Link>
                ))}
              </div>
            )}

            <div className="pkg reveal">
              <div className="hd">
                <h3>
                  {matchedPkg?.name ||
                    (isEng ? 'Commission in this style' : 'Đặt vẽ theo phong cách này')}
                </h3>
                <span className="p">
                  {isEng ? 'From' : 'Từ'} {formatVnd(displayPrice, isEng)}
                </span>
              </div>
              <ul>
                <li>
                  <b>{matchedPkg?.milestones?.length || 1}</b>
                  {isEng ? 'milestones' : 'cột mốc'}
                </li>
                <li>
                  <b>{pkgRevisions}</b>
                  {isEng ? 'revisions' : 'lần sửa'}
                </li>
                <li>
                  <b>PSD · PNG</b>
                  {isEng ? 'custom files' : 'tệp theo yêu cầu'}
                </li>
              </ul>
              <div className="ft hov">
                {canCommission ? (
                  <>
                    <button type="button" className="btn" onClick={() => setIsCommissionOpen(true)}>
                      {isEng ? 'Commission now' : 'Đặt vẽ ngay'} <ArrowIcon />
                    </button>
                    <span className="note">
                      {isEng
                        ? `${remainingSlots > 0 ? remainingSlots : 'Several'} commission slots open this month`
                        : `Còn ${remainingSlots > 0 ? remainingSlots : 'nhiều'} lượt nhận đơn tháng này`}
                    </span>
                  </>
                ) : (
                  <>
                    <button type="button" className="btn" disabled>
                      {isOwnArtwork
                        ? isEng
                          ? 'Your artwork'
                          : 'Tác phẩm của bạn'
                        : isEng
                          ? 'This package has no open slots'
                          : 'Gói này đã hết lượt'}
                    </button>
                    <span className="note">
                      {isOwnArtwork
                        ? isEng
                          ? 'You cannot commission yourself.'
                          : 'Bạn không thể tự đặt vẽ cho chính mình.'
                        : isEng
                          ? 'Follow this artist to get notified when new slots open.'
                          : 'Theo dõi họa sĩ để nhận thông báo khi mở lượt mới.'}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="own reveal">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" style={{ width: 18, color: 'var(--primary)' }}>
                <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" />
                <path d="M9 12l2 2 4-4" />
              </svg>
              <span>
                {isEng ? 'Created by:' : 'Sáng tác:'} <b>{creatorDisplay}</b> →{' '}
                {isEng ? 'Owned by:' : 'Sở hữu:'}{' '}
                <b>{provenance?.currentOwnerName || 'dillustration'}</b>
              </span>
            </div>

            <div className="faq reveal">
              <details>
                <summary>
                  {isEng ? 'Starting price' : 'Giá khởi điểm'} <i />
                </summary>
                <p>
                  {isEng
                    ? 'The base price to begin a commission; the artist may quote extra for more complex requests.'
                    : 'Mức thấp nhất để bắt đầu một đơn vẽ; họa sĩ có thể báo thêm nếu yêu cầu phức tạp hơn.'}
                </p>
              </details>
              <details>
                <summary>
                  {isEng ? 'Personal license' : 'Giấy phép cá nhân'} <i />
                </summary>
                <p>
                  {isEng
                    ? 'For non-commercial use: home prints, gifts, avatars, study projects. No resale or advertising use.'
                    : 'Dùng cho mục đích phi thương mại: in treo nhà, quà tặng, avatar, dự án học tập. Không bán lại, không dùng cho quảng cáo.'}
                </p>
              </details>
              <details>
                <summary>
                  {isEng ? 'Commercial license' : 'Giấy phép thương mại'} <i />
                </summary>
                <p>
                  {isEng
                    ? 'For monetized products or services (book covers, games, brands, ads) within the agreed scope.'
                    : 'Được dùng trong sản phẩm/dịch vụ có thu tiền (bìa sách, game, nhãn hàng, quảng cáo) theo phạm vi hai bên thỏa thuận.'}
                </p>
              </details>
              <details>
                <summary>
                  {isEng ? 'Commission slots' : 'Lượt nhận đơn'} <i />
                </summary>
                <p>
                  {isEng
                    ? 'Maximum additional orders the artist accepts this month; 0 means currently booked out.'
                    : 'Số đơn tối đa họa sĩ nhận thêm trong tháng; 0 nghĩa là đang kín lịch.'}
                </p>
              </details>
            </div>
          </div>
        </section>

        <section className="rv">
          <div className="sec-head">
            <div>
              <span className="tag reveal">{isEng ? 'Feedback' : 'Phản hồi'}</span>
              <h2 className="reveal">{isEng ? 'What clients say' : 'Khách hàng nói gì'}</h2>
            </div>
            {reviews.length > 0 && (
              <div className="score reveal">
                <b>{ratingAverage.toFixed(1)}</b>
                <span>
                  / 5.0 · {ratingCount} {isEng ? 'reviews' : 'lượt đánh giá'}
                </span>
              </div>
            )}
          </div>

          <div className="tabs reveal" id="rvTabs">
            <button
              type="button"
              className={bottomTab === 'reviews' ? 'on' : undefined}
              onClick={() => setBottomTab('reviews')}
            >
              {isEng ? 'Reviews' : 'Đánh giá'} <span>{reviews.length}</span>
            </button>
            <button
              type="button"
              className={bottomTab === 'comments' ? 'on' : undefined}
              onClick={() => setBottomTab('comments')}
            >
              {isEng ? 'Comments' : 'Bình luận'} <span>{comments.length}</span>
            </button>
          </div>

          <div id="rvBody">
            {bottomTab === 'reviews' ? (
              reviews.length > 0 ? (
                <div className="rv-grid">
                  {reviews.map((r, idx) => {
                    const sourceLabel =
                      r.source?.toLowerCase() === 'auction' || r.commissionTitle === 'Phiên đấu giá'
                        ? isEng
                          ? 'Auction'
                          : 'Phiên đấu giá'
                        : r.commissionTitle || (isEng ? 'Commission' : 'Đơn đặt vẽ');
                    return (
                      <div className="rv-item reveal" key={idx}>
                        <div className="h">
                          <span
                            style={{
                              width: 40,
                              height: 40,
                              borderRadius: '50%',
                              background: 'var(--primary)',
                              color: '#fff',
                              display: 'grid',
                              placeItems: 'center',
                              fontFamily: 'var(--serif)',
                              fontSize: 15,
                            }}
                          >
                            {initialsOf(r.reviewerName)}
                          </span>
                          <div>
                            <b>{r.reviewerName || (isEng ? 'Client' : 'Khách hàng')}</b>
                            <small>
                              {sourceLabel} · {formatUniformDate(r.createdAt, { fallback: '' })}
                            </small>
                          </div>
                          <span className="s">{'★'.repeat(Math.max(1, Math.round(r.rating || 5)))}</span>
                        </div>
                        {parseReviewTags(r.comment) && <q>{parseReviewTags(r.comment)}</q>}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="empty" style={{ marginTop: 24 }}>
                  <h3>{isEng ? 'No reviews yet' : 'Chưa có đánh giá'}</h3>
                  <p>
                    {isEng
                      ? 'Be the first to commission and leave a review.'
                      : 'Hãy là người đầu tiên đặt vẽ và để lại cảm nhận.'}
                  </p>
                </div>
              )
            ) : (
              <div style={{ marginTop: 24 }}>
                {isAuthenticated ? (
                  <form
                    onSubmit={(e) => {
                      void submit(e);
                    }}
                    style={{ display: 'flex', gap: 10, marginBottom: 20 }}
                  >
                    <input
                      className="input"
                      placeholder={
                        isEng ? 'Write your comment about this artwork…' : 'Viết bình luận của bạn về tác phẩm…'
                      }
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                    />
                    <button type="submit" className="btn sm" disabled={submitting}>
                      {submitting
                        ? isEng
                          ? 'Sending…'
                          : 'Đang gửi…'
                        : isEng
                          ? 'Post comment'
                          : 'Gửi bình luận'}
                    </button>
                  </form>
                ) : (
                  <div className="empty" style={{ marginBottom: 20 }}>
                    <p>
                      <Link className="btn sm" href="/login">
                        {isEng ? 'Sign in to comment' : 'Đăng nhập để bình luận'}
                      </Link>
                    </p>
                  </div>
                )}

                {comments.length > 0 ? (
                  <div className="rv-grid">
                    {comments.map((cm, idx) => (
                      <div className="rv-item" key={idx}>
                        <div className="h">
                          <div>
                            <b>{cm.name}</b>
                            <small>{cm.time}</small>
                          </div>
                        </div>
                        <p style={{ marginTop: 10 }}>{cm.text}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="empty">
                    <h3>{isEng ? 'No comments yet' : 'Chưa có bình luận'}</h3>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {artistArtworks.length > 0 && (
          <section className="more">
            <div className="sec-head">
              <div>
                <span className="tag reveal">{isEng ? 'More from this artist' : 'Cùng họa sĩ'}</span>
                <h2 className="reveal">
                  {isEng ? 'Other artworks by ' : 'Tranh khác của '}
                  <em className="acc">{creatorDisplay}</em>
                </h2>
              </div>
              <Link className="btn outline reveal" href={`/creators/${artwork.creatorProfileId}`}>
                {isEng ? 'View all' : 'Tất cả'} <ArrowIcon />
              </Link>
            </div>
            <div className="row">
              {artistArtworks.map((o) => (
                <Link className="aw" href={`/artworks/${o.id}`} key={o.id}>
                  <div className="im">
                    <img src={o.thumbnailUrl || o.imageUrl} alt={o.title} loading="lazy" />
                  </div>
                  <div className="bd">
                    <div className="t">{o.title}</div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        <div style={{ height: 120 }} />
      </main>

      {isLightboxOpen && (
        <ProtectedArtworkLightbox
          artworkId={id}
          imageUrl={displayImg}
          alt={artwork.title}
          onClose={() => setIsLightboxOpen(false)}
        />
      )}

      {isCommissionOpen && creatorProfile && (
        <CreateCommissionModal
          onClose={() => setIsCommissionOpen(false)}
          creatorId={artwork.creatorProfileId}
          creatorName={creatorDisplay}
          initialPackageId={matchedPkg?.id}
        />
      )}
    </div>
  );
}

export function ArtworkDetail({ id }: { id: string }) {
  return <ArtworkDetailContent id={id} mode="page" />;
}

export function ArtworkDetailModal({ id, onClose }: { id: string; onClose: () => void }) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div
      className="artora-public fixed inset-0 z-[120] overflow-y-auto bg-[#fffcf1]"
      role="dialog"
      aria-modal="true"
    >
      <ArtworkDetailContent id={id} mode="modal" onClose={onClose} />
    </div>
  );
}
