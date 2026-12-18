'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { formatUniformDate, formatUniformDateTime } from '@/lib/date-utils';
import { useLanguage } from '@/context/language-context';
import { apiClient } from '@/lib/api-client';
import { useAuthStore } from '@/store/use-auth-store';
import { commissionService } from '@/services/commission.service';
import type { Commission } from '@/types/commission.types';
import { clientProfileService } from '../services/client-profile.service';
import type {
  ClientProfileDto,
  ClientReviewDto,
  ClientStatisticsDto,
} from '../types/client-profile.types';
import { Collections } from './collections';

const ORDER_STATUS_LABELS: Record<string, { vi: string; en: string }> = {
  PendingAcceptance: { vi: 'Chờ xác nhận', en: 'Pending' },
  Negotiating: { vi: 'Đang thương lượng', en: 'Negotiating' },
  InProgress: { vi: 'Đang thực hiện', en: 'In Progress' },
  SubmittedFinal: { vi: 'Đã nộp bản cuối', en: 'Submitted Final' },
  Delivered: { vi: 'Đã bàn giao', en: 'Delivered' },
  Completed: { vi: 'Hoàn tất', en: 'Completed' },
  Cancelled: { vi: 'Đã hủy', en: 'Cancelled' },
  Disputed: { vi: 'Đang tranh chấp', en: 'Disputed' },
};

const DEFAULT_COVER =
  'https://i.pinimg.com/736x/cd/10/51/cd10512a439a834e558e6e9908fa769a.jpg';

function fmtVnd(value?: number) {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(value ?? 0))} ₫`;
}

function initialsOf(name?: string | null) {
  return (
    (name || 'DL')
      .trim()
      .split(/\s+/)
      .map((w) => w[0] || '')
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'DL'
  );
}

export function PersonalProfileScreen() {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const user = useAuthStore((s) => s.user);
  const authenticated = useAuthStore((s) => s.isAuthenticated);
  const isCreator = useAuthStore((s) => s.roles.some((r) => r.toLowerCase() === 'creator'));

  const [tab, setTab] = useState<'rep' | 'ord' | 'saved' | 'fav'>('rep');
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [profile, setProfile] = useState<ClientProfileDto | null>(null);
  const [stats, setStats] = useState<ClientStatisticsDto | null>(null);
  const [reviews, setReviews] = useState<ClientReviewDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [followingCount, setFollowingCount] = useState(0);
  const [followersCount, setFollowersCount] = useState(0);
  const [myTrust, setMyTrust] = useState<{
    trustScore: number;
    tier: string;
    tierLabel: string;
    logs: {
      id: string;
      delta: number;
      scoreBefore: number;
      scoreAfter: number;
      reason: string;
      autoPenaltyAction?: string | null;
      createdAt: string;
    }[];
  } | null>(null);

  useEffect(() => {
    if (!authenticated || !user) return;
    let active = true;
    setLoading(true);
    Promise.allSettled([
      commissionService.getByClient(),
      clientProfileService.getClientById(user.id),
      clientProfileService.getClientStatistics(user.id),
      clientProfileService.getClientReviews(user.id),
      clientProfileService.getClientFollowing(user.id),
      clientProfileService.getClientFollowers(user.id),
      apiClient.get('/forensic/my-trust-score'),
    ])
      .then(([cRes, pRes, sRes, rRes, fgRes, frRes, tRes]) => {
        if (!active) return;
        if (cRes.status === 'fulfilled') setCommissions(cRes.value);
        if (pRes.status === 'fulfilled') setProfile(pRes.value);
        if (sRes.status === 'fulfilled') setStats(sRes.value);
        if (rRes.status === 'fulfilled') setReviews(rRes.value);
        if (fgRes.status === 'fulfilled') setFollowingCount(fgRes.value.length);
        if (frRes.status === 'fulfilled') setFollowersCount(frRes.value.length);
        if (tRes.status === 'fulfilled') {
          const d = tRes.value.data?.data;
          if (d) setMyTrust(d);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authenticated, user]);

  const displayName = profile?.fullName || user?.fullName || user?.email || (isVie ? 'Thành viên' : 'Member');
  const avatarUrl = profile?.avatarUrl || user?.avatarUrl || null;
  const coverUrl = profile?.coverUrl || DEFAULT_COVER;
  const joined = formatUniformDate(profile?.joinedAt, { fallback: '2026' });
  const doneCount = stats?.completedCommissionCount ?? commissions.filter((c) => c.status === 'Completed').length;
  const disputeCount = stats?.disputeCount ?? commissions.filter((c) => c.status === 'Disputed').length;
  const avgRating =
    reviews.length > 0
      ? reviews.reduce((s, r) => s + (r.rating || 5), 0) / reviews.length
      : null;

  const metaRows = [
    { k: isVie ? 'Tham gia từ' : 'Joined', v: joined },
    { k: isVie ? 'Quốc gia' : 'Country', v: profile?.country },
    { k: isVie ? 'Múi giờ' : 'Timezone', v: profile?.timezone },
    { k: isVie ? 'Ngôn ngữ' : 'Languages', v: profile?.preferredLanguages?.join(', ') },
  ].filter((m) => Boolean(m.v));

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>{isVie ? 'Hồ sơ của tôi' : 'My Profile'}</h1>
        </div>
        <div className="tools">
          <Link className="btn" href="/settings">
            {isVie ? 'Sửa trang cá nhân' : 'Edit Profile'}
          </Link>
        </div>
      </div>

      <section className="card pcard">
        <div
          className="pcover"
          style={{
            backgroundImage: `url('${coverUrl}'), linear-gradient(120deg,#882221,#C2557A 55%,#E9B44C)`,
          }}
        >
          <Link className="btn sm pcbtn" href="/settings">
            {isVie ? 'Đổi ảnh bìa' : 'Change Cover'}
          </Link>
        </div>

        <div className="phead">
          <div className="pav">
            {avatarUrl ? (
              <img
                className="avimg"
                src={avatarUrl}
                alt={displayName}
                style={{ width: 112, height: 112, objectFit: 'cover' }}
              />
            ) : (
              <div
                style={{
                  width: 112,
                  height: 112,
                  borderRadius: '50%',
                  background: 'var(--accent)',
                  color: '#fff',
                  display: 'grid',
                  placeItems: 'center',
                  fontSize: 34,
                  fontWeight: 600,
                }}
              >
                {initialsOf(displayName)}
              </div>
            )}
          </div>

          <div className="pinfo">
            <h1>{displayName}</h1>
            <div className="psub">
              {isCreator
                ? isVie
                  ? 'Họa sĩ đã xác thực'
                  : 'Verified Creator'
                : isVie
                  ? 'Thành viên Dillustration'
                  : 'Dillustration Member'}{' '}
              · {isVie ? 'tham gia từ' : 'joined'} {joined}
            </div>
            <div className="pstats">
              <div>
                <b>{followingCount}</b>
                <small>{isVie ? 'Đang theo dõi' : 'Following'}</small>
              </div>
              <div>
                <b>{followersCount}</b>
                <small>{isVie ? 'Người theo dõi' : 'Followers'}</small>
              </div>
              <div>
                <b>{doneCount}</b>
                <small>{isVie ? 'Đơn hoàn thành' : 'Completed'}</small>
              </div>
            </div>
          </div>

          <div className="tools">
            <Link className="btn" href="/client/commissions">
              {isVie ? 'Quản lý đơn đặt tranh' : 'Manage Commissions'}
            </Link>
            {!isCreator && (
              <Link className="btn primary" href="/become-creator">
                {isVie ? 'Trở thành nghệ sĩ' : 'Become a Creator'}
              </Link>
            )}
          </div>
        </div>
      </section>

      <div className="cols2 cprof">
        <section className="card panel">
          <h3>{isVie ? 'Thông tin cơ bản' : 'Basic Information'}</h3>
          <p className="pbio">
            {profile?.bio ||
              (isVie
                ? 'Không gian của bạn để theo dõi các dự án, lưu cảm hứng và tìm lại tác phẩm yêu thích.'
                : 'Your personal space to track projects, save inspiration, and revisit favorite works.')}
          </p>

          <div className="pmeta">
            {metaRows.map((m) => (
              <div key={m.k}>
                <span>{m.k}</span>
                <b>{m.v}</b>
              </div>
            ))}
          </div>

          <div className="sec" style={{ marginTop: 16 }}>
            <h4>{isVie ? 'Phong cách quan tâm' : 'Interested Styles'}</h4>
            {profile?.interestTags && profile.interestTags.length > 0 ? (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {profile.interestTags.map((s) => (
                  <span key={s} className="chipt on" style={{ display: 'inline-flex', alignItems: 'center' }}>
                    {s}
                  </span>
                ))}
              </div>
            ) : (
              <div className="muted" style={{ fontSize: 13 }}>
                {isVie ? 'Chưa chọn phong cách.' : 'No styles selected.'}
              </div>
            )}
          </div>
        </section>

        <section className="card panel">
          <div className="subtabs" style={{ marginBottom: 16 }}>
            {(
              [
                ['rep', isVie ? 'Độ uy tín' : 'Reputation'],
                ['ord', isVie ? 'Đơn đã đặt' : 'Orders'],
                ['saved', isVie ? 'Đã lưu' : 'Saved'],
                ['fav', isVie ? 'Yêu thích' : 'Liked'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                className={tab === k ? 'on' : undefined}
                onClick={() => setTab(k)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="muted" style={{ fontSize: 12, margin: '-6px 0 12px' }}>
            {isVie
              ? 'Chỉ bạn xem được nội dung hồ sơ cá nhân này.'
              : 'Only you can view the contents of this personal profile.'}
          </div>

          {loading ? (
            <div className="empty sm">
              <b>{isVie ? 'Đang tải dữ liệu hồ sơ…' : 'Loading profile data…'}</b>
            </div>
          ) : tab === 'rep' ? (
            <>
              <div className="stats">
                <div className="card stat">
                  <div className="l">{isVie ? 'Điểm uy tín' : 'Trust Score'}</div>
                  <div className="v">{myTrust?.trustScore ?? profile?.trustScore ?? 100}/100</div>
                  <div className="s">{myTrust?.tierLabel || profile?.trustTierLabel || (isVie ? 'Tốt' : 'Good')}</div>
                </div>
                <div className="card stat">
                  <div className="l">{isVie ? 'Đơn hoàn thành' : 'Completed'}</div>
                  <div className="v">{doneCount}</div>
                </div>
                <div className="card stat">
                  <div className="l">{isVie ? 'Tranh chấp' : 'Disputes'}</div>
                  <div className="v">{disputeCount}</div>
                </div>
                <div className="card stat">
                  <div className="l">{isVie ? 'Đánh giá từ họa sĩ' : 'Creator Reviews'}</div>
                  <div className="v">{avgRating ? `${avgRating.toFixed(1)} ★` : '—'}</div>
                  <div className="s">
                    {reviews.length} {isVie ? 'đánh giá' : reviews.length === 1 ? 'review' : 'reviews'}
                  </div>
                </div>
              </div>
              <div className="card" style={{ marginTop: 14, padding: '14px 16px', fontSize: 13 }}>
                <b style={{ display: 'block', marginBottom: 6 }}>
                  {isVie ? 'Quy tắc điểm uy tín & ngưỡng xử phạt' : 'Trust Score Rules & Penalty Thresholds'}
                </b>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px', color: 'var(--ink-2)' }}>
                  {isVie ? (
                    <>
                      <span>• Hoàn thành đơn: <b style={{ color: '#067647' }}>+3đ</b> (Họa sĩ) / <b style={{ color: '#067647' }}>+2đ</b> (Khách)</span>
                      <span>• Thua tranh chấp: <b style={{ color: '#B42318' }}>-15đ</b></span>
                      <span>• Tranh chấp chia trách nhiệm: <b style={{ color: '#B54708' }}>-5đ</b></span>
                      <span>• Vi phạm giao hàng đấu giá: <b style={{ color: '#B42318' }}>-15đ</b></span>
                      <span>• Chụp / Lưu / DevTools tranh bảo vệ: <b style={{ color: '#B42318' }}>-5đ / -3đ / -1đ</b></span>
                    </>
                  ) : (
                    <>
                      <span>• Completed order: <b style={{ color: '#067647' }}>+3</b> (Creator) / <b style={{ color: '#067647' }}>+2</b> (Client)</span>
                      <span>• Lost dispute: <b style={{ color: '#B42318' }}>-15</b></span>
                      <span>• Shared-fault dispute: <b style={{ color: '#B54708' }}>-5</b></span>
                      <span>• Auction delivery violation: <b style={{ color: '#B42318' }}>-15</b></span>
                      <span>• Protected artwork capture / save / DevTools: <b style={{ color: '#B42318' }}>-5 / -3 / -1</b></span>
                    </>
                  )}
                </div>
                <div style={{ marginTop: 6, fontSize: 12, color: 'var(--ink-3)' }}>
                  {isVie ? (
                    <>Ngưỡng: <b>80–100</b> Tốt · <b>50–79</b> Cảnh báo · <b>20–49</b> Hạn chế xem tranh · <b>&lt;20</b> Tự động đình chỉ 7 ngày.</>
                  ) : (
                    <>Thresholds: <b>80–100</b> Good · <b>50–79</b> Warning · <b>20–49</b> Restricted viewing · <b>&lt;20</b> Auto-suspended 7 days.</>
                  )}
                </div>
              </div>
              {myTrust && myTrust.logs && myTrust.logs.length > 0 && (
                <div className="sec" style={{ marginTop: 18 }}>
                  <h4>{isVie ? 'Lịch sử biến động điểm uy tín' : 'Trust Score History'}</h4>
                  {myTrust.logs.map((log) => (
                    <div className="tg" key={log.id}>
                      <div>
                        <b>{log.reason}</b>
                        <small>
                          {log.scoreBefore} → {log.scoreAfter}/100 · {formatUniformDateTime(log.createdAt)}
                        </small>
                      </div>
                      <span
                        style={{
                          fontWeight: 700,
                          color: log.delta > 0 ? '#067647' : '#B42318',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {log.delta > 0 ? `+${log.delta}` : `${log.delta}`}
                        {isVie ? 'đ' : ' pts'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {reviews.length > 0 ? (
                <div className="sec" style={{ marginTop: 18 }}>
                  <h4>{isVie ? 'Đánh giá gần đây' : 'Recent Reviews'}</h4>
                  {reviews.map((r) => (
                    <div className="tg" key={r.id}>
                      <div>
                        <b>{isVie ? 'Họa sĩ' : 'Creator'}</b>
                        <small>
                          {r.comment || (isVie ? 'Hoàn tất giao dịch đúng hạn.' : 'Completed transaction on time.')}
                        </small>
                      </div>
                      <span style={{ color: '#E9B44C', whiteSpace: 'nowrap' }}>
                        {'★'.repeat(Math.max(1, Math.round(r.rating || 5)))}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty sm">
                  <b>{isVie ? 'Chưa có đánh giá nào' : 'No reviews yet'}</b>
                  <span>
                    {isVie
                      ? 'Đánh giá từ họa sĩ xuất hiện sau khi đơn đặt vẽ hoàn tất.'
                      : 'Creator reviews appear after a commission is completed.'}
                  </span>
                </div>
              )}
            </>
          ) : tab === 'ord' ? (
            commissions.length > 0 ? (
              commissions.map((c) => (
                <Link className="tg" href={`/workroom/${c.id}`} key={c.id}>
                  <div>
                    <b>{c.title}</b>
                    <small>
                      {c.creatorName || (isVie ? 'Họa sĩ' : 'Creator')} · {fmtVnd(c.finalPrice ?? c.totalPrice ?? c.price)}
                    </small>
                  </div>
                  <span className="st b">
                    {ORDER_STATUS_LABELS[c.status]?.[isVie ? 'vi' : 'en'] ?? c.status}
                  </span>
                </Link>
              ))
            ) : (
              <div className="empty sm">
                <b>{isVie ? 'Chưa có đơn nào' : 'No orders yet'}</b>
                <span>
                  {isVie
                    ? 'Các đơn đặt vẽ của bạn sẽ hiển thị ở đây.'
                    : 'Your commission orders will appear here.'}
                </span>
                <div className="eb">
                  <Link className="btn primary" href="/creators">
                    {isVie ? 'Tìm họa sĩ' : 'Find Creators'}
                  </Link>
                </div>
              </div>
            )
          ) : (
            <Collections mode={tab === 'saved' ? 'saved' : 'liked'} embedded />
          )}
        </section>
      </div>
    </>
  );
}
