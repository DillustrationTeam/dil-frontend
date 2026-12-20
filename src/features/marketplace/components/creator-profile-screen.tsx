'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import '@/styles/pages/creator.css';
import { useLanguage } from '@/context/language-context';
import { formatUniformDate } from '@/lib/date-utils';
import { apiClient } from '@/lib/api-client';
import CreateCommissionModal from '@/components/modals/CreateCommissionModal';
import {
  creatorRateCardService,
  getPackageSlotInfo,
  type RateCardPackage,
} from '@/features/creator-studio/services/creator-rate-card.service';
import { creatorProfileService } from '@/features/creator-studio/services/creator-profile.service';
import type {
  ArtworkDto,
  CreatorProfileDto,
  CreatorTermsDto,
} from '@/features/creator-studio/types/creator-profile.types';
import {
  marketplaceService,
  type CreatorReviewDto,
} from '@/features/marketplace/services/marketplace.service';
import { useAuthStore } from '@/store/use-auth-store';
import { ProtectedArtworkLightbox } from './protected-artwork-viewer';

const FALLBACK_COVERS = [
  'https://i.pinimg.com/736x/5f/5a/7d/5f5a7dbb5e6ff15a99de43c6a2476c00.jpg',
  'https://i.pinimg.com/736x/63/18/0a/63180ae4ea26794e3047eab348136875.jpg',
  'https://i.pinimg.com/736x/56/60/14/566014bf244ce8e2067fce2d8f56c655.jpg',
  'https://i.pinimg.com/736x/57/cc/43/57cc438cf9de075d1a1af02bdf9b9926.jpg',
];

function ArrowIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M3 8h10M9 4l4 4-4 4" />
    </svg>
  );
}

function TabWorksIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="m3 16 5-5 4 4 3-3 6 6" />
      <circle cx="15.5" cy="8.5" r="1.5" />
    </svg>
  );
}

function TabCommissionIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5Z" />
    </svg>
  );
}

function TabReviewsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <path d="m12 3 2.75 5.58 6.16.9-4.46 4.34 1.05 6.13L12 17.05l-5.5 2.9 1.05-6.13-4.46-4.34 6.16-.9L12 3Z" />
    </svg>
  );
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

function formatVnd(value: number, isVie = true) {
  return `${new Intl.NumberFormat(isVie ? 'vi-VN' : 'en-US').format(Math.round(value))}${isVie ? 'đ' : ' VND'}`;
}

function translateTrustTier(label?: string | null, isVie = true): string {
  const raw = (label || 'Tốt').trim();
  if (isVie) return raw;
  const map: Record<string, string> = {
    'tốt': 'Good',
    'cảnh báo': 'Warning',
    'hạn chế': 'Restricted',
    'đình chỉ': 'Suspended',
  };
  return map[raw.toLowerCase()] ?? raw;
}

function parseReviewComment(raw?: string | null) {
  if (!raw) return '';
  return raw.replace(/\[(?:Điểm|Đặc điểm) nổi bật:\s*[^\]]+\]/gi, '').trim();
}

export function CreatorProfileScreen({ id }: { id: string }) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const currentUserId = useAuthStore((s) => s.user?.id);
  const authenticated = useAuthStore((s) => s.isAuthenticated);

  const [profile, setProfile] = useState<CreatorProfileDto | null>(null);
  const [artworks, setArtworks] = useState<ArtworkDto[]>([]);
  const [rates, setRates] = useState<RateCardPackage[]>([]);
  const [reviews, setReviews] = useState<CreatorReviewDto[]>([]);
  const [terms, setTerms] = useState<CreatorTermsDto | null>(null);
  const [deliveryStats, setDeliveryStats] = useState<{
    commissionCompletionRate: number;
    totalOrders: number;
    completedCount: number;
    cancelledCount: number;
    disputeCount: number;
    evaluatedWithDeadlineCount: number;
    onTimeCount: number;
    lateCount: number;
    onTimeRate: number;
    lateRate: number;
    disputeRate: number;
    averageTurnaroundDays: number;
    averageDelayHours: number;
  } | null>(null);
  const [following, setFollowing] = useState(false);
  const [busyFollow, setBusyFollow] = useState(false);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'works' | 'order' | 'rv'>('works');
  const [lightboxImg, setLightboxImg] = useState<string | null>(null);
  const [showCommissionModal, setShowCommissionModal] = useState(false);
  const [selectedPackageId, setSelectedPackageId] = useState<string | undefined>(undefined);
  const [avatarBroken, setAvatarBroken] = useState(false);
  const [pkgSampleIdx, setPkgSampleIdx] = useState<Record<string, number>>({});
  const tabsSentinelRef = useRef<HTMLDivElement | null>(null);
  const [tabsStuck, setTabsStuck] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      marketplaceService.getCreatorById(id),
      marketplaceService.getArtworks().catch(() => []),
      creatorRateCardService.get(id).catch(() => []),
      marketplaceService.getCreatorReviews(id).catch(() => []),
      creatorProfileService.getTerms(id).catch(() => null),
      apiClient.get(`/creator-profiles/${id}/statistics`).catch(() => null),
    ])
      .then(([nextProfile, allArtworks, nextRates, nextReviews, nextTerms, nextStatsRes]) => {
        if (!active) return;
        setProfile(nextProfile);
        setArtworks(
          allArtworks
            .filter((a) => a.creatorProfileId === id && a.moderationStatus === 'Approved')
            .sort((a, b) => (b.viewCount ?? 0) - (a.viewCount ?? 0)),
        );
        setRates(nextRates);
        setReviews(nextReviews);
        setTerms(nextTerms);
        setDeliveryStats(nextStatsRes?.data?.data ?? null);
      })
      .catch(() => {
        if (active) setProfile(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    if (!authenticated || !currentUserId || currentUserId === profile?.userId) return;
    let active = true;
    marketplaceService
      .getCreatorFollowStatus(id)
      .then((val) => {
        if (active) setFollowing(val);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [authenticated, currentUserId, id, profile?.userId]);

  useEffect(() => {
    if (!profile || typeof document === 'undefined') return;
    const prev = document.title;
    document.title = `${profile.displayName} — dillustration`;
    return () => {
      document.title = prev;
    };
  }, [profile]);

  useEffect(() => {
    const sentinel = tabsSentinelRef.current;
    if (!sentinel || loading || !profile) {
      setTabsStuck(false);
      return;
    }
    const updateStuck = () => {
      const navEl = document.getElementById('nav');
      const offset = navEl?.classList.contains('nav-floating') ? 88 : 0;
      setTabsStuck(sentinel.getBoundingClientRect().top <= offset + 1);
    };

    updateStuck();
    window.addEventListener('scroll', updateStuck, { passive: true });
    window.addEventListener('resize', updateStuck, { passive: true });

    const navEl = document.getElementById('nav');
    const navObserver = navEl ? new MutationObserver(updateStuck) : null;
    if (navEl && navObserver) {
      navObserver.observe(navEl, { attributes: true, attributeFilter: ['class'] });
    }

    return () => {
      window.removeEventListener('scroll', updateStuck);
      window.removeEventListener('resize', updateStuck);
      navObserver?.disconnect();
    };
  }, [loading, profile?.id]);

  const handleSelectTab = (nextTab: 'works' | 'order' | 'rv') => {
    setTab(nextTab);
    if (tabsStuck && tabsSentinelRef.current) {
      const sentinelDocTop = tabsSentinelRef.current.getBoundingClientRect().top + window.scrollY;
      const navFloating = document.getElementById('nav')?.classList.contains('nav-floating') ?? false;
      const reserveOffset = sentinelDocTop < window.scrollY ? 88 : (navFloating ? 88 : 0);
      window.scrollTo({ top: Math.max(0, sentinelDocTop - reserveOffset), behavior: 'smooth' });
    }
  };

  const toggleFollow = async () => {
    if (!authenticated) {
      toast.error(isVie ? 'Vui lòng đăng nhập để theo dõi họa sĩ.' : 'Please sign in to follow this creator.');
      return;
    }
    if (!profile || busyFollow || currentUserId === profile.userId) return;
    setBusyFollow(true);
    try {
      const res = following
        ? await marketplaceService.unfollowCreator(id)
        : await marketplaceService.followCreator(id);
      setFollowing(res.following);
      setProfile((cur) =>
        cur
          ? { ...cur, followerCount: Math.max(0, cur.followerCount + (res.following ? 1 : -1)) }
          : cur,
      );
      toast.success(
        res.following
          ? (isVie ? 'Đã theo dõi họa sĩ' : 'Following creator')
          : (isVie ? 'Đã hủy theo dõi' : 'Unfollowed creator'),
      );
    } catch {
      toast.error(isVie ? 'Không thể cập nhật trạng thái theo dõi.' : 'Could not update follow status.');
    } finally {
      setBusyFollow(false);
    }
  };

  const totalViews = useMemo(
    () => artworks.reduce((sum, a) => sum + (a.viewCount ?? 0), 0),
    [artworks],
  );

  const coverPhotos = useMemo(() => {
    const urls = artworks.map((a) => a.thumbnailUrl || a.imageUrl).filter(Boolean) as string[];
    if (profile?.bannerUrl) urls.unshift(profile.bannerUrl);
    const out: string[] = [];
    for (let i = 0; i < 4; i++) {
      out.push(urls[i] || FALLBACK_COVERS[i]);
    }
    return out;
  }, [artworks, profile?.bannerUrl]);

  const creatorArtworkPool = useMemo(
    () =>
      [...new Set(artworks.map((a) => a.thumbnailUrl || a.imageUrl).filter(Boolean) as string[])],
    [artworks],
  );

  const portfolioSamples = useMemo(() => {
    const fromRates = rates.flatMap((r) => r.sampleUrls || []);
    return [...new Set([...fromRates, ...creatorArtworkPool])].slice(0, 4);
  }, [rates, creatorArtworkPool]);

  const derivedCategories = useMemo(
    () => [...new Set(artworks.map((a) => a.categoryName).filter(Boolean) as string[])],
    [artworks],
  );
  if (loading) {
    return (
      <div className="pg-creator">
        <div className="container" style={{ padding: '80px 24px' }}>
          <p className="muted">{isVie ? 'Đang tải hồ sơ họa sĩ…' : 'Loading creator profile…'}</p>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="pg-creator">
        <div className="container" style={{ padding: '80px 24px', textAlign: 'center' }}>
          <h2>{isVie ? 'Không tìm thấy hồ sơ họa sĩ' : 'Creator profile not found'}</h2>
          <p className="muted" style={{ margin: '12px 0 24px' }}>
            {isVie ? 'Họa sĩ có thể chưa kích hoạt hồ sơ công khai.' : 'This creator may not have activated a public profile yet.'}
          </p>
          <Link className="btn" href="/creators">
            {isVie ? 'Xem tất cả họa sĩ' : 'Browse all creators'} <ArrowIcon />
          </Link>
        </div>
      </div>
    );
  }

  const isOwn = Boolean(currentUserId && currentUserId === profile.userId);
  const isOpenForOrder = Boolean(profile.isAcceptingOrders && profile.availableSlots > 0);
  const specialties = (profile.specialties || 'Digital Illustration')
    .split(/[,·]/)
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <div className="pg-creator">
      <div className={`cover${profile.bannerUrl ? ' single' : ''}`}>
        {profile.bannerUrl ? (
          <div>
            <img
              src={profile.bannerUrl}
              alt={profile.displayName}
              onError={(e) => {
                e.currentTarget.src = FALLBACK_COVERS[0];
              }}
            />
          </div>
        ) : (
          coverPhotos.map((u, idx) => (
            <div key={idx}>
              <img
                src={u}
                alt=""
                onError={(e) => {
                  e.currentTarget.src = FALLBACK_COVERS[idx % FALLBACK_COVERS.length];
                }}
              />
            </div>
          ))
        )}
        <p className="q intro" style={{ ['--d' as string]: 300 }}>
          {profile.bio || profile.headline || (isVie ? 'Mỗi nét vẽ đều có tên người vẽ.' : 'Every stroke carries its creator’s signature.')}
        </p>
      </div>

      <div className="container">
        <div className="prof">
          <div className="prof-av intro" style={{ ['--d' as string]: 150 }}>
            <span className="ring" style={{ display: 'block' }}>
              <span className="ava">
                {profile.avatarUrl && !avatarBroken ? (
                  <img
                    src={profile.avatarUrl}
                    alt={profile.displayName}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }}
                    onError={() => setAvatarBroken(true)}
                  />
                ) : (
                  initialsOf(profile.displayName)
                )}
              </span>
            </span>
          </div>

          <div className="prof-meta intro" style={{ ['--d' as string]: 250 }}>
            <span className="tag">{isVie ? 'Hồ sơ họa sĩ' : 'Creator Profile'}</span>
            <h1>{profile.displayName}</h1>
            <p className="hl">{profile.headline || 'Digital Illustrator'}</p>
          </div>

          <div className="acts intro" style={{ ['--d' as string]: 350 }}>
            {!isOwn && (
              <button
                type="button"
                className="btn outline"
                disabled={busyFollow}
                onClick={toggleFollow}
              >
                <svg viewBox="0 0 24 24" fill={following ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" style={{ width: 16 }}>
                  <path d="M12 21s-7-4.5-9.5-9A5.5 5.5 0 0 1 12 6a5.5 5.5 0 0 1 9.5 6c-2.5 4.5-9.5 9-9.5 9Z" />
                </svg>
                {following ? (isVie ? 'Đang theo dõi' : 'Following') : (isVie ? 'Theo dõi' : 'Follow')}
              </button>
            )}
            {!isOwn && (
              <Link
                className="btn outline"
                href={`/art-trades/create?receiverId=${id}&name=${encodeURIComponent(profile.displayName)}`}
              >
                {isVie ? 'Đề nghị trao đổi tranh' : 'Propose Art Trade'}
              </Link>
            )}
            {!isOwn && (
              <button
                type="button"
                className="btn"
                id="order"
                onClick={() => {
                  setTab('order');
                  document.getElementById('tb')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
              >
                {isVie ? 'Đặt vẽ' : 'Commission'} <ArrowIcon />
              </button>
            )}
          </div>
        </div>

        {deliveryStats && deliveryStats.totalOrders > 0 && (
          <div
            className="reveal"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px 24px',
              marginTop: 36,
              padding: '11px 18px',
              background: 'linear-gradient(90deg, #882221 0%, #6F1A19 100%)',
              color: 'rgba(255, 255, 255, 0.88)',
              fontSize: 13,
            }}
          >
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: '0.14em',
                textTransform: 'uppercase',
                color: '#FFFFFF',
              }}
            >
              {isVie ? 'Hiệu suất giao hàng' : 'Delivery Performance'}
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 18px' }}>
              <span>
                {isVie ? 'Đúng hạn:' : 'On time:'}{' '}
                <strong style={{ color: '#FFFFFF', fontWeight: 700 }}>
                  {deliveryStats.evaluatedWithDeadlineCount > 0
                    ? `${deliveryStats.onTimeRate}% (${deliveryStats.onTimeCount}/${deliveryStats.evaluatedWithDeadlineCount})`
                    : (isVie ? 'Chưa có hạn chót' : 'No deadline set')}
                </strong>
              </span>
              <span aria-hidden="true" style={{ opacity: 0.4 }}>·</span>
              <span>
                {isVie ? 'Trễ đơn:' : 'Late:'}{' '}
                <strong style={{ color: deliveryStats.lateRate > 0 ? '#FDE68A' : '#FFFFFF', fontWeight: 700 }}>
                  {deliveryStats.evaluatedWithDeadlineCount > 0
                    ? `${deliveryStats.lateRate}% (${deliveryStats.lateCount})`
                    : '0%'}
                </strong>
                {deliveryStats.averageDelayHours > 0 ? (isVie ? ` (TB ${deliveryStats.averageDelayHours}h)` : ` (avg ${deliveryStats.averageDelayHours}h)`) : ''}
              </span>
              <span aria-hidden="true" style={{ opacity: 0.4 }}>·</span>
              <span>
                {isVie ? 'Hoàn thành:' : 'Completion:'}{' '}
                <strong style={{ color: '#FFFFFF', fontWeight: 700 }}>
                  {Math.round(deliveryStats.commissionCompletionRate * 100)}%
                </strong>{' '}
                ({deliveryStats.completedCount} {isVie ? 'xong' : 'done'} / {deliveryStats.cancelledCount} {isVie ? 'hủy' : 'cancelled'})
              </span>
              {deliveryStats.averageTurnaroundDays > 0 && (
                <>
                  <span aria-hidden="true" style={{ opacity: 0.4 }}>·</span>
                  <span>
                    {isVie ? 'TB' : 'Avg'} <strong style={{ color: '#FFFFFF', fontWeight: 700 }}>{deliveryStats.averageTurnaroundDays} {isVie ? 'ngày' : 'days'}</strong>/{isVie ? 'đơn' : 'order'}
                  </span>
                </>
              )}
              <span aria-hidden="true" style={{ opacity: 0.4 }}>·</span>
              <span>
                {isVie ? 'Tranh chấp:' : 'Disputes:'}{' '}
                <strong style={{ color: deliveryStats.disputeRate > 0 ? '#FDE68A' : '#FFFFFF', fontWeight: 700 }}>
                  {deliveryStats.disputeRate}% ({deliveryStats.disputeCount})
                </strong>
              </span>
            </div>
          </div>
        )}

        <div
          className="kpis reveal"
          style={deliveryStats && deliveryStats.totalOrders > 0 ? { marginTop: 0, borderTop: 'none' } : undefined}
        >
          <div>
            <b>{profile.ratingAverage.toFixed(1)}</b>
            <span>★ {profile.ratingCount} {isVie ? 'đánh giá' : 'reviews'}</span>
          </div>
          <div>
            <b>{profile.followerCount}</b>
            <span>{isVie ? 'người theo dõi' : 'followers'}</span>
          </div>
          <div>
            <b>{artworks.length}</b>
            <span>{isVie ? 'tác phẩm' : 'artworks'}</span>
          </div>
          <div>
            <b>{new Intl.NumberFormat(isVie ? 'vi-VN' : 'en-US').format(totalViews)}</b>
            <span>{isVie ? 'lượt xem' : 'views'}</span>
          </div>
          <div>
            <b>{profile.availableSlots}</b>
            <span>{isVie ? 'slot còn trống' : 'open slots'}</span>
          </div>
          <div>
            <b>{profile.trustScore ?? 100}/100</b>
            <span>{isVie ? 'uy tín' : 'trust'} · {translateTrustTier(profile.trustTierLabel, isVie)}</span>
          </div>
        </div>

        <div className="bio">
          <div className="reveal">
            <h4>{isVie ? 'Giới thiệu' : 'About'}</h4>
            <p>
              {profile.bio ||
                (isVie
                  ? 'Họa sĩ chưa viết lời giới thiệu. Hãy xem tác phẩm và bảng giá để hiểu thêm về phong cách của họ.'
                  : 'This creator has not added a bio yet. Browse their artworks and rate card to learn more about their style.')}
            </p>
          </div>
          <div className="reveal">
            <h4>{isVie ? 'Chuyên môn' : 'Specialties'}</h4>
            <div className="mini-chips">
              {specialties.map((s) => (
                <span key={s}>{s}</span>
              ))}
            </div>
            {derivedCategories.length > 0 && (
              <>
                <h4 style={{ marginTop: 22 }}>{isVie ? 'Dòng tranh' : 'Categories'}</h4>
                <div className="mini-chips">
                  {derivedCategories.map((c) => (
                    <span key={c}>{c}</span>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

      </div>

      <div ref={tabsSentinelRef} className="tabs-sentinel" aria-hidden="true" />

      <div className={`tabs-bar${tabsStuck ? ' stuck' : ''}`} id="tb">
        <div className="container tabs-bar-inner">
          <div
            className="tabs"
            role="tablist"
            aria-label={isVie ? 'Các mục hồ sơ họa sĩ' : 'Artist profile sections'}
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'works'}
              aria-controls="pane"
              className={tab === 'works' ? 'on' : undefined}
              onClick={() => handleSelectTab('works')}
            >
              <TabWorksIcon />
              {isVie ? 'Tác phẩm' : 'Artworks'}
              <span className="tab-count">{artworks.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'order'}
              aria-controls="pane"
              className={tab === 'order' ? 'on' : undefined}
              onClick={() => handleSelectTab('order')}
            >
              <TabCommissionIcon />
              {isVie ? 'Đặt vẽ' : 'Commissions'}
              <span className="tab-count">{rates.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'rv'}
              aria-controls="pane"
              className={tab === 'rv' ? 'on' : undefined}
              onClick={() => handleSelectTab('rv')}
            >
              <TabReviewsIcon />
              {isVie ? 'Đánh giá' : 'Reviews'}
              <span className="tab-count">{reviews.length}</span>
            </button>
          </div>

          <div className="tabs-aside">
            <span className={`slot-status${isOpenForOrder ? ' open' : ' closed'}`}>
              <i aria-hidden="true" />
              {isOpenForOrder
                ? isVie
                  ? `Đang nhận vẽ · Còn ${profile.availableSlots} slot`
                  : `Open · ${profile.availableSlots} ${profile.availableSlots === 1 ? 'slot' : 'slots'} left`
                : isVie
                  ? 'Đang kín lịch'
                  : 'Currently booked'}
            </span>
            {!isOwn && tab !== 'order' && rates.length > 0 && (
              <button
                type="button"
                className="btn sm tabs-cta"
                onClick={() => handleSelectTab('order')}
              >
                {isVie ? 'Xem bảng giá' : 'View rate card'} <ArrowIcon />
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="container">
        <div className="pane" id="pane" role="tabpanel">
          {tab === 'works' && (
            <>
              {portfolioSamples.length > 0 && (
                <>
                  <div className="pf-h reveal">
                    <h3>{isVie ? 'Portfolio tuyển chọn' : 'Curated Portfolio'}</h3>
                    <span className="muted" style={{ fontSize: 14 }}>
                      {isVie ? 'Bấm để xem lớn' : 'Click to enlarge'}
                    </span>
                  </div>
                  <div className="pf">
                    {portfolioSamples.map((u, idx) => (
                      <a
                        key={idx}
                        className="reveal"
                        onClick={() => setLightboxImg(u)}
                        role="button"
                        tabIndex={0}
                      >
                        <img
                          src={u}
                          alt=""
                          loading="lazy"
                          onError={(e) => {
                            e.currentTarget.src = FALLBACK_COVERS[idx % FALLBACK_COVERS.length];
                          }}
                        />
                      </a>
                    ))}
                  </div>
                </>
              )}

              {artworks.length > 0 ? (
                <>
                  <div className="pf-h reveal">
                    <h3>{isVie ? 'Tác phẩm trên sàn' : 'Published Artworks'}</h3>
                    <span className="muted" style={{ fontSize: 14 }}>
                      {artworks.length}
                    </span>
                  </div>
                  <div className="masonry">
                    {artworks.map((a) => {
                      const extra = a as ArtworkDto & { startingPrice?: number | null; isAiGenerated?: boolean };
                      return (
                        <Link className="aw reveal" href={`/artworks/${a.id}`} key={a.id}>
                          <div className="im">
                            <img
                              className="fade-img"
                              src={a.thumbnailUrl || a.imageUrl}
                              alt={a.title}
                              loading="lazy"
                              onError={(e) => {
                                e.currentTarget.src = FALLBACK_COVERS[0];
                              }}
                            />
                            <div className="badges">
                              {extra.isAiGenerated && <span className="badge ai">AI</span>}
                              {typeof extra.startingPrice === 'number' && extra.startingPrice > 0 && (
                                <span className="badge dark">{isVie ? 'Từ' : 'From'} {formatVnd(extra.startingPrice, isVie)}</span>
                              )}
                            </div>
                            <span className="badge dark views">
                              <svg
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.8"
                                style={{ width: 14 }}
                              >
                                <path d="M2 12s3.8-7 10-7 10 7 10 7-3.8 7-10 7S2 12 2 12Z" />
                                <circle cx="12" cy="12" r="3" />
                              </svg>{' '}
                              {(a.viewCount ?? 0).toLocaleString('vi-VN')}
                            </span>
                          </div>
                          <div className="cap">
                            <div>
                              <h3>{a.title}</h3>
                              <small>{profile.displayName}</small>
                            </div>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </>
              ) : (
                <div className="empty">
                  <h3>{isVie ? 'Chưa có tác phẩm công khai' : 'No public artworks yet'}</h3>
                </div>
              )}
            </>
          )}

          {tab === 'order' && (
            <>
              {rates.length > 0 ? (
                <>
                  {(() => {
                    const hasAnySamples =
                      rates.some((r) => (r.sampleUrls?.filter(Boolean).length ?? 0) > 0) ||
                      creatorArtworkPool.length > 0;
                    return (
                      <div className="rate-h reveal">
                        <h3>{isVie ? 'Bảng giá đặt vẽ' : 'Commission Rate Card'}</h3>
                        {hasAnySamples && (
                          <span className="muted" style={{ fontSize: 14 }}>
                            {isVie ? 'Ảnh mẫu từ họa sĩ · bấm để xem lớn' : 'Creator sample works · click to enlarge'}
                          </span>
                        )}
                      </div>
                    );
                  })()}
                  <div className="rate">
                    {rates.map((r, i) => {
                      const slot = getPackageSlotInfo(r);
                      const isPick = i === 1 || (rates.length === 1 && i === 0);
                      const canBook = !isOwn && profile.isAcceptingOrders && !slot.isFull;
                      const ownSamples = r.sampleUrls?.filter(Boolean) ?? [];
                      const per = Math.min(3, creatorArtworkPool.length);
                      const samples =
                        ownSamples.length > 0
                          ? ownSamples
                          : per > 0
                            ? Array.from(
                                { length: per },
                                (_, k) =>
                                  creatorArtworkPool[(i * per + k) % creatorArtworkPool.length],
                              )
                            : [];
                      const sampleTag =
                        ownSamples.length > 0
                          ? r.categoryName
                            ? `${isVie ? 'Mẫu' : 'Sample'} · ${r.categoryName}`
                            : (isVie ? 'Ảnh mẫu' : 'Sample')
                          : r.categoryName
                            ? `Portfolio · ${r.categoryName}`
                            : (isVie ? 'Mẫu · Portfolio' : 'Sample · Portfolio');
                      const sampleCur =
                        samples.length > 0 ? (pkgSampleIdx[r.id] ?? 0) % samples.length : 0;
                      const activeSample = samples[sampleCur];
                      return (
                        <div className={`card hov reveal${isPick ? ' pick' : ''}`} key={r.id}>
                          {samples.length > 0 && (
                            <figure className="smp">
                              <div
                                className="smp-v"
                                onClick={() => activeSample && setLightboxImg(activeSample)}
                                role="button"
                                tabIndex={0}
                                onKeyDown={(e) => {
                                  if ((e.key === 'Enter' || e.key === ' ') && activeSample) {
                                    e.preventDefault();
                                    setLightboxImg(activeSample);
                                  }
                                }}
                                aria-label={isVie ? `Xem lớn ảnh mẫu ${r.name}` : `Enlarge sample for ${r.name}`}
                              >
                                {samples.map((u, k) => (
                                  <img
                                    key={`${r.id}-smp-${k}`}
                                    className={k === sampleCur ? 'on' : undefined}
                                    src={u}
                                    alt={`${r.name} — ${isVie ? 'mẫu' : 'sample'} ${k + 1}`}
                                    loading="lazy"
                                  />
                                ))}
                              </div>
                              <span className="smp-tag">
                                <i />
                                {sampleTag}
                              </span>
                              {samples.length > 1 && (
                                <div className="smp-th">
                                  {samples.map((u, k) => (
                                    <button
                                      key={`${r.id}-th-${k}`}
                                      type="button"
                                      className={k === sampleCur ? 'on' : undefined}
                                      aria-label={`${isVie ? 'Mẫu' : 'Sample'} ${k + 1}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setPkgSampleIdx((cur) => ({ ...cur, [r.id]: k }));
                                      }}
                                      onMouseEnter={() => {
                                        setPkgSampleIdx((cur) => ({ ...cur, [r.id]: k }));
                                      }}
                                    >
                                      <img src={u} alt="" loading="lazy" />
                                    </button>
                                  ))}
                                </div>
                              )}
                              <span className="smp-n">
                                {String(sampleCur + 1).padStart(2, '0')} /{' '}
                                {String(samples.length).padStart(2, '0')}
                              </span>
                            </figure>
                          )}
                          <span
                            className="muted"
                            style={{ fontSize: 13, letterSpacing: '.1em', textTransform: 'uppercase' }}
                          >
                            {isPick ? (isVie ? 'Phổ biến nhất' : 'Most Popular') : `${isVie ? 'Gói' : 'Package'} 0${i + 1}`}
                          </span>
                          <h3 style={{ marginTop: 10 }}>{r.name}</h3>
                          <div className="p">{isVie ? 'Từ' : 'From'} {formatVnd(r.price, isVie)}</div>
                          <ul>
                            <li>{r.description || (isVie ? 'Thực hiện theo yêu cầu chi tiết của bạn' : 'Illustrated according to your detailed brief')}</li>
                            <li>
                              {r.milestones?.length || 1} {isVie ? 'cột mốc' : 'milestones'} · {r.maxRevisions ?? 3} {isVie ? 'lần sửa' : 'revisions'}
                            </li>
                            <li>{isVie ? 'Bàn giao file gốc độ phân giải cao (PSD · PNG)' : 'High-resolution source file delivery (PSD · PNG)'}</li>
                          </ul>
                          {canBook ? (
                            <button
                              type="button"
                              className={`btn ${isPick ? 'light' : 'outline'}`}
                              onClick={() => {
                                setSelectedPackageId(r.id);
                                setShowCommissionModal(true);
                              }}
                            >
                              {isVie ? 'Gửi yêu cầu' : 'Request Commission'} <ArrowIcon />
                            </button>
                          ) : (
                            <button type="button" className="btn outline" disabled>
                              {isOwn ? (isVie ? 'Gói của bạn' : 'Your package') : (isVie ? 'Đang kín lịch' : 'Waitlist full')}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <div className="empty">
                  <h3>{isVie ? 'Họa sĩ chưa thiết lập bảng giá' : 'No rate card set up yet'}</h3>
                  <p>{isVie ? 'Bạn có thể quay lại sau hoặc theo dõi để nhận thông báo.' : 'Check back later or follow this creator for updates.'}</p>
                </div>
              )}

              <p className="muted reveal" style={{ marginTop: 14, fontSize: 14 }}>
                {isVie ? (
                  <>
                    Tiền cọc được giữ trung gian qua payOS và chỉ giải ngân khi bạn duyệt từng chặng.{' '}
                    <Link href="/guide" style={{ color: 'var(--primary)', textDecoration: 'underline' }}>
                      Xem quy chế
                    </Link>
                  </>
                ) : (
                  <>
                    Deposits are held securely in escrow via payOS and released only as you approve each milestone.{' '}
                    <Link href="/guide" style={{ color: 'var(--primary)', textDecoration: 'underline' }}>
                      View policy
                    </Link>
                  </>
                )}
              </p>
            </>
          )}

          {tab === 'rv' && (
            <>
              {reviews.length > 0 ? (
                <div className="rv-list">
                  {reviews.map((r) => (
                    <div className="rv-item reveal" key={r.id}>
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
                          <b>{r.reviewerName || (isVie ? 'Khách hàng' : 'Client')}</b>
                          <small>
                            {r.source?.toLowerCase() === 'auction'
                              ? (isVie ? 'Phiên đấu giá' : 'Auction Lot')
                              : r.commissionTitle || (isVie ? 'Đơn đặt vẽ' : 'Commission')}{' '}
                            · {formatUniformDate(r.createdAt, { fallback: '' })}
                          </small>
                        </div>
                        <span className="s">{'★'.repeat(Math.max(1, Math.round(r.rating || 5)))}</span>
                      </div>
                      {parseReviewComment(r.comment) && <q>{parseReviewComment(r.comment)}</q>}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty">
                  <h3>{isVie ? 'Chưa có đánh giá' : 'No reviews yet'}</h3>
                  <p>{isVie ? 'Đánh giá sẽ xuất hiện sau khi đơn đặt vẽ hoàn tất.' : 'Reviews will appear once commissions are completed.'}</p>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <div style={{ height: 120 }} />

      {lightboxImg && (
        <ProtectedArtworkLightbox
          artworkId={id}
          imageUrl={lightboxImg}
          alt={profile.displayName}
          onClose={() => setLightboxImg(null)}
        />
      )}

      {showCommissionModal && (
        <CreateCommissionModal
          creatorId={id}
          creatorName={profile.displayName}
          initialPackageId={selectedPackageId}
          initialTerms={terms}
          onClose={() => setShowCommissionModal(false)}
        />
      )}
    </div>
  );
}
