'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import '@/styles/pages/auctions.css';
import { formatUniformDate } from '@/lib/date-utils';
import { auctionService } from '../services/auction.service';
import type { AuctionFilters, AuctionListItemDto } from '../types/auction.types';

function ArrowIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M3 8h10M9 4l4 4-4 4" />
    </svg>
  );
}

function WaveText({ text }: { text: string }) {
  return (
    <em className="wave">
      {[...text].map((ch, i) =>
        ch === ' ' ? (
          ' '
        ) : (
          <span key={i} className="ch" style={{ ['--i' as string]: i }}>
            {ch}
          </span>
        ),
      )}
    </em>
  );
}

function fmtVnd(value?: number | null) {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(value ?? 0))} ₫`;
}

function getCountdownParts(targetIso?: string | null, nowMs = Date.now()) {
  if (!targetIso) return { d: '00', h: '00', m: '00', s: '00', leftText: '—' };
  const diff = Math.max(0, new Date(targetIso).getTime() - nowMs);
  const totalSec = Math.floor(diff / 1000);
  const d = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  const leftText = d > 0 ? `${d}d ${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(h)}:${pad(m)}:${pad(s)}`;
  return { d: pad(d), h: pad(h), m: pad(m), s: pad(s), leftText };
}

function derivePhase(a: AuctionListItemDto, nowMs: number): 'Active' | 'Upcoming' | 'Ended' {
  if (a.auctionStatus === 'Scheduled' || new Date(a.startAt).getTime() > nowMs) return 'Upcoming';
  if (a.auctionStatus === 'Active' && new Date(a.endAt).getTime() > nowMs) return 'Active';
  return 'Ended';
}

const PHASE_LABEL: Record<'Active' | 'Upcoming' | 'Ended', string> = {
  Active: 'Đang diễn ra',
  Upcoming: 'Sắp diễn ra',
  Ended: 'Đã kết thúc',
};

const TICKER_WORDS = [
  'Bản gốc được xác thực',
  'Ký quỹ 100% qua payOS',
  'Hoàn cọc tức thì khi bị vượt giá',
  'Giao tranh vật lý an toàn',
  'Auto-bid có giá trần',
];

export function AuctionListScreen({
  userId,
  isCreator,
}: {
  userId?: string | null;
  isCreator?: boolean;
}) {
  const [auctions, setAuctions] = useState<AuctionListItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'all' | 'Active' | 'Upcoming' | 'Ended'>('all');
  const [sort, setSort] = useState<'end' | 'hi' | 'lo' | 'new'>('end');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [remindedIds, setRemindedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const filters: AuctionFilters = {
      status:
        'Scheduled,Active,Ended,Settled,Completed,AwaitingPhysical,InTransit,Disputed,Expired',
      sort: 'ending_soon',
    };
    auctionService
      .list(filters)
      .then((res) => {
        if (!active) return;
        setAuctions(res.items);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  const spotlight = useMemo(() => {
    const activeOnes = auctions
      .filter((a) => derivePhase(a, nowMs) === 'Active')
      .sort((a, b) => new Date(a.endAt).getTime() - new Date(b.endAt).getTime());
    return activeOnes[0] ?? auctions[0] ?? null;
  }, [auctions, nowMs]);

  const filtered = useMemo(() => {
    const rank: Record<'Active' | 'Upcoming' | 'Ended', number> = {
      Active: 0,
      Upcoming: 1,
      Ended: 2,
    };
    return auctions
      .filter((a) => tab === 'all' || derivePhase(a, nowMs) === tab)
      .sort((a, b) => {
        const pa = derivePhase(a, nowMs);
        const pb = derivePhase(b, nowMs);
        if (sort === 'hi') return b.currentPrice - a.currentPrice;
        if (sort === 'lo') return a.currentPrice - b.currentPrice;
        if (sort === 'new') return new Date(b.startAt).getTime() - new Date(a.startAt).getTime();
        if (rank[pa] !== rank[pb]) return rank[pa] - rank[pb];
        return pa === 'Ended'
          ? new Date(b.endAt).getTime() - new Date(a.endAt).getTime()
          : new Date(a.endAt).getTime() - new Date(b.endAt).getTime();
      });
  }, [auctions, tab, sort, nowMs]);

  const upcomingLots = useMemo(
    () => auctions.filter((a) => derivePhase(a, nowMs) === 'Upcoming').slice(0, 4),
    [auctions, nowMs],
  );

  const spotCd = getCountdownParts(spotlight?.endAt, nowMs);

  return (
    <div className="pg-auctions">
      {/* ================= DARK GALLERY SPOTLIGHT ================= */}
      <section className="hall">
        <div className="container">
          <div>
            <span className="tag intro" style={{ ['--d' as string]: 80 }}>
              Đấu giá tuyển chọn
            </span>
            <h1 className="intro" style={{ ['--d' as string]: 200 }}>
              Sở hữu tác phẩm <WaveText text="chỉ có một" />
            </h1>
            <p className="sub intro" style={{ ['--d' as string]: 320 }}>
              Theo dõi phiên đấu giá, đặt giá thời gian thực và sở hữu bản gốc được xác thực — mọi khoản thanh toán đều được ký quỹ.
            </p>

            {spotlight && (
              <div id="spotInfo">
                <div className="plaque intro" style={{ ['--d' as string]: 440 }}>
                  <div>
                    <small>
                      Phiên nổi bật · {spotlight.artwork?.style || 'Original Art'}
                    </small>
                    <h3>{spotlight.artwork?.artworkTitle || 'Phiên đấu giá'}</h3>
                    <small>dillustration</small>
                  </div>
                  <div className="p">
                    <span>Giá hiện tại</span>
                    <b>{fmtVnd(spotlight.currentPrice)}</b>
                  </div>
                </div>

                <div className="cd dark intro" style={{ ['--d' as string]: 520 }}>
                  <div>
                    <b>{spotCd.d}</b>
                    <span>Ngày</span>
                  </div>
                  <div>
                    <b>{spotCd.h}</b>
                    <span>Giờ</span>
                  </div>
                  <div>
                    <b>{spotCd.m}</b>
                    <span>Phút</span>
                  </div>
                  <div>
                    <b>{spotCd.s}</b>
                    <span>Giây</span>
                  </div>
                </div>

                <div className="acts intro" style={{ ['--d' as string]: 600 }}>
                  <Link className="btn light" href={`/auctions/${spotlight.auctionId}`}>
                    Vào phiên đấu giá <ArrowIcon />
                  </Link>
                  <a
                    className="btn"
                    style={{
                      ['--base' as string]: '#2a1316',
                      ['--hov' as string]: 'var(--primary)',
                      borderColor: 'rgba(255,255,255,.22)',
                    }}
                    href="#lots"
                  >
                    Xem tác phẩm sắp lên sàn
                  </a>
                </div>
              </div>
            )}
          </div>

          {spotlight && (
            <Link className="intro" style={{ ['--d' as string]: 420, display: 'block' }} href={`/auctions/${spotlight.auctionId}`}>
              <div className="frame">
                <div className="badges">
                  <span className="badge live">{PHASE_LABEL[derivePhase(spotlight, nowMs)]}</span>
                  {spotlight.hasPhysicalCopy && <span className="badge">Bản vật lý</span>}
                </div>
                <div className="mat">
                  <div>
                    <img
                      src={spotlight.artwork?.thumbnailUrl || spotlight.artwork?.imageUrl || ''}
                      alt={spotlight.artwork?.artworkTitle || ''}
                    />
                  </div>
                </div>
              </div>
            </Link>
          )}
        </div>
      </section>

      {/* ================= TICKER ================= */}
      <div className="ticker" aria-hidden="true">
        <div>
          {[0, 1].map((dup) =>
            TICKER_WORDS.map((w, i) => <span key={`${dup}-${i}`}>{w}</span>),
          )}
        </div>
      </div>

      {/* ================= AUCTIONS GRID ================= */}
      <main className="container">
        <div className="bar">
          <div>
            <span className="tag reveal">Tất cả phiên</span>
            <h2 className="reveal" id="ttl">
              {tab === 'all' ? 'Tất cả phiên' : PHASE_LABEL[tab]}
            </h2>
            <p className="muted reveal" id="cnt">
              {loading ? 'Đang tải phiên đấu giá…' : `${filtered.length} phiên`}
            </p>
          </div>
          <div className="reveal" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            {isCreator ? (
              <Link className="btn" href="/auctions/create">
                Tạo phiên đấu giá <ArrowIcon />
              </Link>
            ) : (
              <button
                type="button"
                className="btn"
                onClick={() =>
                  toast.error('Bạn cần là họa sĩ (Creator) để tạo phiên đấu giá.')
                }
              >
                Tạo phiên đấu giá <ArrowIcon />
              </button>
            )}
            <select
              className="select"
              id="sort"
              value={sort}
              onChange={(e) => setSort(e.target.value as 'end' | 'hi' | 'lo' | 'new')}
            >
              <option value="end">Sắp kết thúc</option>
              <option value="hi">Giá cao nhất</option>
              <option value="lo">Giá thấp nhất</option>
              <option value="new">Mới nhất</option>
            </select>
          </div>
        </div>

        <div className="tabs reveal" id="tb" style={{ marginBottom: 34 }}>
          {(['Active', 'Upcoming', 'Ended', 'all'] as const).map((k) => (
            <button
              key={k}
              type="button"
              className={tab === k ? 'on' : undefined}
              onClick={() => setTab(k)}
            >
              {k === 'all' ? 'Tất cả' : PHASE_LABEL[k]}
            </button>
          ))}
        </div>

        <div className="ac-grid" id="grid">
          {filtered.length > 0 ? (
            filtered.map((a) => {
              const phase = derivePhase(a, nowMs);
              const startMs = new Date(a.startAt).getTime();
              const endMs = new Date(a.endAt).getTime();
              const prog =
                phase === 'Ended'
                  ? 100
                  : Math.max(0, Math.min(100, ((nowMs - startMs) / Math.max(1, endMs - startMs)) * 100));
              const cd = getCountdownParts(a.endAt, nowMs);
              return (
                <Link
                  className={`ac hov reveal${phase === 'Ended' ? ' ended' : ''}`}
                  href={`/auctions/${a.auctionId}`}
                  key={a.auctionId}
                >
                  <div className="fr">
                    <div>
                      <img
                        src={a.artwork?.thumbnailUrl || a.artwork?.imageUrl || ''}
                        alt={a.artwork?.artworkTitle || ''}
                        loading="lazy"
                      />
                    </div>
                  </div>
                  <div className="badges">
                    <span className={`badge ${phase === 'Active' ? 'live' : ''}`}>
                      {PHASE_LABEL[phase]}
                    </span>
                    {a.hasPhysicalCopy && <span className="badge dark">Bản vật lý</span>}
                  </div>
                  {phase === 'Ended' && (
                    <span className="sold">
                      Phiên
                      <br />
                      đã khép
                    </span>
                  )}
                  <div className="bd">
                    <span className="st">
                      {a.artwork?.style || 'Tác phẩm'} · Bản gốc được xác thực
                    </span>
                    <h3>{a.artwork?.artworkTitle || 'Phiên đấu giá'}</h3>
                    <div className="tl">
                      <i style={{ ['--w' as string]: `${prog}%` }} />
                    </div>
                    <div className="time">
                      <span>{phase === 'Active' ? 'Còn lại' : 'Kết thúc'}</span>
                      <b>{phase === 'Active' ? cd.leftText : formatUniformDate(a.endAt)}</b>
                    </div>
                    <div className="row">
                      <div>
                        <span>{phase === 'Ended' ? 'Giá chốt' : 'Giá hiện tại'}</span>
                        <b>{fmtVnd(a.finalPrice ?? a.currentPrice)}</b>
                      </div>
                      <small>
                        <span>
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" style={{ width: 14 }}>
                            <path d="m14 4 6 6M10 8l6 6M12 6l-8 8 4 4 8-8M3 21h10" />
                          </svg>
                          {a.bidCount}
                        </span>
                        <span>
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" style={{ width: 14 }}>
                            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
                            <circle cx="12" cy="12" r="3" />
                          </svg>
                          {a.watchCount ?? 0}
                        </span>
                      </small>
                    </div>
                    <span className={`btn ${phase === 'Active' ? '' : 'outline'}`}>
                      {phase === 'Active' ? 'Đặt giá ngay' : 'Xem phiên'} <ArrowIcon />
                    </span>
                  </div>
                </Link>
              );
            })
          ) : (
            !loading && (
              <div className="empty" style={{ gridColumn: '1/-1' }}>
                <h3>Chưa có phiên nào</h3>
                <p>Xem bộ sưu tập sắp lên sàn ngay bên dưới.</p>
              </div>
            )
          )}
        </div>
      </main>

      {/* ================= UPCOMING LOTS & HOW IT WORKS ================= */}
      <section className="lots-sec" id="lots">
        <div className="container">
          {upcomingLots.length > 0 && (
            <>
              <div className="lots-head">
                <span className="tag reveal">Sắp lên sàn</span>
                <h2 className="reveal">
                  Bộ sưu tập <em>sắp lên sàn</em> đấu giá
                </h2>
                <p className="reveal">
                  Xem trước từng tác phẩm, bấm chuông để được báo ngay khi phiên mở — không bỏ lỡ bức tranh bạn đã thương.
                </p>
              </div>

              <div className="lots">
                {upcomingLots.map((x, i) => {
                  const cd = getCountdownParts(x.startAt, nowMs);
                  const isOn = !!remindedIds[x.auctionId];
                  return (
                    <article className="lot reveal" key={x.auctionId}>
                      <div className="arch">
                        <img
                          src={x.artwork?.thumbnailUrl || x.artwork?.imageUrl || ''}
                          alt={x.artwork?.artworkTitle || ''}
                          loading="lazy"
                        />
                        <span className="no">Lot {String(i + 1).padStart(2, '0')}</span>
                        <div className="in">
                          <span>
                            Mở sau <b>{cd.leftText}</b>
                          </span>
                          <button
                            type="button"
                            className={`bell${isOn ? ' on' : ''}`}
                            aria-label="Nhắc tôi"
                            onClick={() => {
                              const next = !isOn;
                              setRemindedIds((prev) => ({ ...prev, [x.auctionId]: next }));
                              toast.success(
                                next
                                  ? `Đã bật nhắc cho “${x.artwork?.artworkTitle || 'Phiên đấu giá'}”`
                                  : 'Đã tắt nhắc',
                              );
                            }}
                          >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                              <path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0" />
                            </svg>
                          </button>
                        </div>
                      </div>
                      <div className="label">
                        <Link href={`/auctions/${x.auctionId}`}>
                          <h3>{x.artwork?.artworkTitle || 'Tác phẩm sắp đấu giá'}</h3>
                        </Link>
                        <div className="by">
                          <span>dillustration</span>
                        </div>
                        <p className="md">{x.artwork?.style || 'Digital Original'}</p>
                        <div className="est">
                          <span>Giá khởi điểm</span>
                          <b>{fmtVnd(x.currentPrice)}</b>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}

          <section className="how">
            <div className="panel reveal">
              <b>01</b>
              <h4>Đặt giá thời gian thực</h4>
              <p>Giá cập nhật tức thì; mỗi lượt phải cao hơn giá hiện tại ít nhất một bước giá.</p>
            </div>
            <div className="panel reveal">
              <b>02</b>
              <h4>Auto-bid có giá trần</h4>
              <p>Đặt mức trần, hệ thống tự tăng theo bước giá mỗi khi có người vượt giá bạn.</p>
            </div>
            <div className="panel reveal">
              <b>03</b>
              <h4>Bàn giao có ký quỹ</h4>
              <p>Tiền được giữ đến khi bạn xác nhận đã nhận tranh; cọc được hoàn ngay khi bị vượt giá.</p>
            </div>
          </section>
        </div>
      </section>
    </div>
  );
}
