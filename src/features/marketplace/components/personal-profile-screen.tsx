'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { formatUniformDate, formatUniformDateTime } from '@/lib/date-utils';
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

  const displayName = profile?.fullName || user?.fullName || user?.email || 'Thành viên';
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
    { k: 'Tham gia từ', v: joined },
    { k: 'Quốc gia', v: profile?.country },
    { k: 'Múi giờ', v: profile?.timezone },
    { k: 'Ngôn ngữ', v: profile?.preferredLanguages?.join(', ') },
  ].filter((m) => Boolean(m.v));

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Hồ sơ của tôi</h1>
        </div>
        <div className="tools">
          <Link className="btn" href="/settings">
            Sửa trang cá nhân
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
            Đổi ảnh bìa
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
              {isCreator ? 'Họa sĩ đã xác thực' : 'Thành viên Dillustration'} · tham gia từ {joined}
            </div>
            <div className="pstats">
              <div>
                <b>{followingCount}</b>
                <small>Đang theo dõi</small>
              </div>
              <div>
                <b>{followersCount}</b>
                <small>Người theo dõi</small>
              </div>
              <div>
                <b>{doneCount}</b>
                <small>Đơn hoàn thành</small>
              </div>
            </div>
          </div>

          <div className="tools">
            <Link className="btn" href="/client/commissions">
              Quản lý đơn đặt tranh
            </Link>
            {!isCreator && (
              <Link className="btn primary" href="/become-creator">
                Trở thành nghệ sĩ
              </Link>
            )}
          </div>
        </div>
      </section>

      <div className="cols2 cprof">
        <section className="card panel">
          <h3>Thông tin cơ bản</h3>
          <p className="pbio">
            {profile?.bio ||
              'Không gian của bạn để theo dõi các dự án, lưu cảm hứng và tìm lại tác phẩm yêu thích.'}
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
            <h4>Phong cách quan tâm</h4>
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
                Chưa chọn phong cách.
              </div>
            )}
          </div>
        </section>

        <section className="card panel">
          <div className="subtabs" style={{ marginBottom: 16 }}>
            {(
              [
                ['rep', 'Độ uy tín'],
                ['ord', 'Đơn đã đặt'],
                ['saved', 'Đã lưu'],
                ['fav', 'Yêu thích'],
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
            Chỉ bạn xem được nội dung hồ sơ cá nhân này.
          </div>

          {loading ? (
            <div className="empty sm">
              <b>Đang tải dữ liệu hồ sơ…</b>
            </div>
          ) : tab === 'rep' ? (
            <>
              <div className="stats">
                <div className="card stat">
                  <div className="l">Điểm uy tín</div>
                  <div className="v">{myTrust?.trustScore ?? profile?.trustScore ?? 100}/100</div>
                  <div className="s">{myTrust?.tierLabel || profile?.trustTierLabel || 'Tốt'}</div>
                </div>
                <div className="card stat">
                  <div className="l">Đơn hoàn thành</div>
                  <div className="v">{doneCount}</div>
                </div>
                <div className="card stat">
                  <div className="l">Tranh chấp</div>
                  <div className="v">{disputeCount}</div>
                </div>
                <div className="card stat">
                  <div className="l">Đánh giá từ họa sĩ</div>
                  <div className="v">{avgRating ? `${avgRating.toFixed(1)} ★` : '—'}</div>
                  <div className="s">{reviews.length} đánh giá</div>
                </div>
              </div>
              <div className="card" style={{ marginTop: 14, padding: '14px 16px', fontSize: 13 }}>
                <b style={{ display: 'block', marginBottom: 6 }}>Quy tắc điểm uy tín &amp; ngưỡng xử phạt</b>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px', color: 'var(--ink-2)' }}>
                  <span>• Hoàn thành đơn: <b style={{ color: '#067647' }}>+3đ</b> (Họa sĩ) / <b style={{ color: '#067647' }}>+2đ</b> (Khách)</span>
                  <span>• Thua tranh chấp: <b style={{ color: '#B42318' }}>-15đ</b></span>
                  <span>• Tranh chấp chia trách nhiệm: <b style={{ color: '#B54708' }}>-5đ</b></span>
                  <span>• Vi phạm giao hàng đấu giá: <b style={{ color: '#B42318' }}>-15đ</b></span>
                  <span>• Chụp / Lưu / DevTools tranh bảo vệ: <b style={{ color: '#B42318' }}>-5đ / -3đ / -1đ</b></span>
                </div>
                <div style={{ marginTop: 6, fontSize: 12, color: 'var(--ink-3)' }}>
                  Ngưỡng: <b>80–100</b> Tốt · <b>50–79</b> Cảnh báo · <b>20–49</b> Hạn chế xem tranh · <b>&lt;20</b> Tự động đình chỉ 7 ngày.
                </div>
              </div>
              {myTrust && myTrust.logs && myTrust.logs.length > 0 && (
                <div className="sec" style={{ marginTop: 18 }}>
                  <h4>Lịch sử biến động điểm uy tín</h4>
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
                        {log.delta > 0 ? `+${log.delta}đ` : `${log.delta}đ`}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {reviews.length > 0 ? (
                <div className="sec" style={{ marginTop: 18 }}>
                  <h4>Đánh giá gần đây</h4>
                  {reviews.map((r) => (
                    <div className="tg" key={r.id}>
                      <div>
                        <b>Họa sĩ</b>
                        <small>{r.comment || 'Hoàn tất giao dịch đúng hạn.'}</small>
                      </div>
                      <span style={{ color: '#E9B44C', whiteSpace: 'nowrap' }}>
                        {'★'.repeat(Math.max(1, Math.round(r.rating || 5)))}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty sm">
                  <b>Chưa có đánh giá nào</b>
                  <span>Đánh giá từ họa sĩ xuất hiện sau khi đơn đặt vẽ hoàn tất.</span>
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
                      {c.creatorName || 'Họa sĩ'} · {fmtVnd(c.finalPrice ?? c.totalPrice ?? c.price)}
                    </small>
                  </div>
                  <span className="st b">{c.status}</span>
                </Link>
              ))
            ) : (
              <div className="empty sm">
                <b>Chưa có đơn nào</b>
                <span>Các đơn đặt vẽ của bạn sẽ hiển thị ở đây.</span>
                <div className="eb">
                  <Link className="btn primary" href="/creators">
                    Tìm họa sĩ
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
