'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import '@/styles/pages/auctions.css';
import { useLanguage } from '@/context/language-context';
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

function fmtVnd(value?: number | null, isVie = true) {
  return `${new Intl.NumberFormat(isVie ? 'vi-VN' : 'en-US').format(Math.round(value ?? 0))} ${isVie ? '₫' : 'VND'}`;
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

const PHASE_LABEL_VI: Record<'Active' | 'Upcoming' | 'Ended', string> = {
  Active: 'Đang diễn ra',
  Upcoming: 'Sắp diễn ra',
  Ended: 'Đã kết thúc',
};

const PHASE_LABEL_EN: Record<'Active' | 'Upcoming' | 'Ended', string> = {
  Active: 'Live Now',
  Upcoming: 'Upcoming',
  Ended: 'Ended',
};

const TICKER_WORDS_VI = [
  'Bản gốc được xác thực',
  'Ký quỹ 100% qua payOS',
  'Hoàn cọc tức thì khi bị vượt giá',
  'Giao tranh vật lý an toàn',
  'Auto-bid có giá trần',
];

const TICKER_WORDS_EN = [
  'Verified Original Art',
  '100% Escrowed via payOS',
  'Instant Outbid Refunds',
  'Safe Physical Art Delivery',
  'Capped Auto-Bid Support',
];

const GRID_PAGE_SIZE = 12;
/** 20 trang × 100 = 2000 phiên; chặn vòng lặp vô hạn nếu API trả cursor lỗi. */
const MAX_ACTIVE_PAGES = 20;
const ACTIVE_FILTERS: AuctionFilters = { status: 'Active,Scheduled', sort: 'ending_soon' };
const CANCELLED_FILTERS: AuctionFilters = { status: 'Cancelled', sort: 'newest' };
const HISTORY_FILTERS: AuctionFilters = {
  status: 'Ended,Settled,Completed,AwaitingPhysical,InTransit,Disputed,Expired',
  sort: 'newest',
};

export function AuctionListScreen({
  userId,
}: {
  userId?: string | null;
}) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const phaseLabel = isVie ? PHASE_LABEL_VI : PHASE_LABEL_EN;
  const tickerWords = isVie ? TICKER_WORDS_VI : TICKER_WORDS_EN;
  const [auctions, setAuctions] = useState<AuctionListItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'all' | 'Active' | 'Upcoming' | 'Ended'>('all');
  const [sort, setSort] = useState<'end' | 'hi' | 'lo' | 'new'>('end');
  const [page, setPage] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [remindedIds, setRemindedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);

    // Danh sách trang chủ gồm 3 nhóm, đúng thứ tự:
    // 1) TẤT CẢ phiên đang hoạt động (Active/Scheduled) — lặp cursor để lấy đủ;
    // 2) 12 phiên bị huỷ TẠO gần đây nhất (sort=newest);
    // 3) 12 phiên đã kết thúc TẠO gần đây nhất (Ended/Settled/Completed/...).
    // Phân trang ở client, 12 phiên/trang.
    const empty = { items: [] as AuctionListItemDto[], nextCursor: null, total: null };

    const loadActive = async () => {
      const acc: AuctionListItemDto[] = [];
      let cursor: string | undefined;
      for (let i = 0; i < MAX_ACTIVE_PAGES; i += 1) {
        const res = await auctionService.list(ACTIVE_FILTERS, cursor, undefined, 100);
        acc.push(...(res.items ?? []));
        if (!res.nextCursor) break;
        cursor = res.nextCursor ?? undefined;
      }
      return acc;
    };

    const activePromise = loadActive().catch(() => [] as AuctionListItemDto[]);
    const cancelledPromise = auctionService
      .list(CANCELLED_FILTERS, undefined, undefined, 12)
      .catch(() => empty);
    const historyPromise = auctionService
      .list(HISTORY_FILTERS, undefined, undefined, 12)
      .catch(() => empty);

    Promise.all([activePromise, cancelledPromise, historyPromise])
      .then(([activeItems, cancelledRes, historyRes]) => {
        if (!active) return;
        setAuctions([...activeItems, ...cancelledRes.items, ...historyRes.items]);
      })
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
    // Thứ tự mặc định ('end'): đang hoạt động → phiên bị huỷ mới nhất → phiên đã kết thúc mới nhất.
    // Trong từng nhóm giữ nguyên thứ tự API trả về (sort ổn định của JS).
    const groupRank = (a: AuctionListItemDto) => {
      const phase = derivePhase(a, nowMs);
      if (phase === 'Active') return 0;
      if (phase === 'Upcoming') return 1;
      return a.auctionStatus === 'Cancelled' ? 2 : 3;
    };
    return auctions
      .filter((a) => tab === 'all' || derivePhase(a, nowMs) === tab)
      .sort((a, b) => {
        if (sort === 'hi') return b.currentPrice - a.currentPrice;
        if (sort === 'lo') return a.currentPrice - b.currentPrice;
        if (sort === 'new') return new Date(b.startAt).getTime() - new Date(a.startAt).getTime();
        return groupRank(a) - groupRank(b);
      });
  }, [auctions, tab, sort, nowMs]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / GRID_PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const visibleAuctions = useMemo(
    () => filtered.slice(safePage * GRID_PAGE_SIZE, (safePage + 1) * GRID_PAGE_SIZE),
    [filtered, safePage],
  );
  const pageNumbers = useMemo(() => {
    if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i);
    const set = new Set<number>([0, totalPages - 1, safePage - 1, safePage, safePage + 1]);
    return [...set].filter((n) => n >= 0 && n < totalPages).sort((a, b) => a - b);
  }, [totalPages, safePage]);
  const goPage = (next: number) => {
    setPage(Math.max(0, Math.min(totalPages - 1, next)));
    document.getElementById('grid')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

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
              {isVie ? 'Đấu giá tuyển chọn' : 'Curated Auctions'}
            </span>
            <h1 className="intro" style={{ ['--d' as string]: 200 }}>
              {isVie ? (
                <>
                  Sở hữu tác phẩm <WaveText text="chỉ có một" />
                </>
              ) : (
                <>
                  Own an artwork <WaveText text="of a kind" />
                </>
              )}
            </h1>
            <p className="sub intro" style={{ ['--d' as string]: 320 }}>
              {isVie
                ? 'Theo dõi phiên đấu giá, đặt giá thời gian thực và sở hữu bản gốc được xác thực — mọi khoản thanh toán đều được ký quỹ.'
                : 'Follow live auctions, bid in real time, and own verified originals — all payments are safely escrowed.'}
            </p>

            {spotlight && (
              <div id="spotInfo">
                <div className="plaque intro" style={{ ['--d' as string]: 440 }}>
                  <div>
                    <small>
                      {isVie ? 'Phiên nổi bật' : 'Featured Lot'} · {spotlight.artwork?.style || 'Original Art'}
                    </small>
                    <h3>{spotlight.artwork?.artworkTitle || (isVie ? 'Phiên đấu giá' : 'Auction Lot')}</h3>
                    <small>dillustration</small>
                  </div>
                  <div className="p">
                    <span>{isVie ? 'Giá hiện tại' : 'Current Bid'}</span>
                    <b>{fmtVnd(spotlight.currentPrice, isVie)}</b>
                  </div>
                </div>

                <div className="cd dark intro" style={{ ['--d' as string]: 520 }}>
                  <div>
                    <b>{spotCd.d}</b>
                    <span>{isVie ? 'Ngày' : 'Days'}</span>
                  </div>
                  <div>
                    <b>{spotCd.h}</b>
                    <span>{isVie ? 'Giờ' : 'Hours'}</span>
                  </div>
                  <div>
                    <b>{spotCd.m}</b>
                    <span>{isVie ? 'Phút' : 'Mins'}</span>
                  </div>
                  <div>
                    <b>{spotCd.s}</b>
                    <span>{isVie ? 'Giây' : 'Secs'}</span>
                  </div>
                </div>

                <div className="acts intro" style={{ ['--d' as string]: 600 }}>
                  <Link className="btn light" href={`/auctions/${spotlight.auctionId}`}>
                    {isVie ? 'Vào phiên đấu giá' : 'Enter Auction'} <ArrowIcon />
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
                    {isVie ? 'Xem tác phẩm sắp lên sàn' : 'View upcoming lots'}
                  </a>
                </div>
              </div>
            )}
          </div>

          {spotlight && (
            <Link className="intro" style={{ ['--d' as string]: 420, display: 'block' }} href={`/auctions/${spotlight.auctionId}`}>
              <div className="frame">
                <div className="badges">
                  <span className="badge live">{phaseLabel[derivePhase(spotlight, nowMs)]}</span>
                  {spotlight.hasPhysicalCopy && <span className="badge">{isVie ? 'Bản vật lý' : 'Physical Copy'}</span>}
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
            tickerWords.map((w, i) => <span key={`${dup}-${i}`}>{w}</span>),
          )}
        </div>
      </div>

      {/* ================= AUCTIONS GRID ================= */}
      <main className="container">
        <div className="bar">
          <div>
            <span className="tag reveal">{isVie ? 'Tất cả phiên' : 'All Lots'}</span>
            <h2 className="reveal" id="ttl">
              {tab === 'all' ? (isVie ? 'Tất cả phiên' : 'All Auctions') : phaseLabel[tab]}
            </h2>
            <p className="muted reveal" id="cnt">
              {loading ? (isVie ? 'Đang tải phiên đấu giá…' : 'Loading auctions…') : `${filtered.length} ${isVie ? 'phiên' : 'lots'}`}
            </p>
          </div>
          <div className="reveal" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            {/* Khách chưa đăng nhập không thấy nút; mọi tài khoản đã đăng nhập đều mở được phiên
                (backend kiểm tra quyền sở hữu tranh + kiểm duyệt). */}
            {userId && (
              <Link className="btn" href="/auctions/create">
                {isVie ? 'Tạo phiên đấu giá' : 'Create Auction'} <ArrowIcon />
              </Link>
            )}
            <select
              className="select"
              id="sort"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as 'end' | 'hi' | 'lo' | 'new');
                setPage(0);
              }}
            >
              <option value="end">{isVie ? 'Sắp kết thúc' : 'Ending soon'}</option>
              <option value="hi">{isVie ? 'Giá cao nhất' : 'Highest price'}</option>
              <option value="lo">{isVie ? 'Giá thấp nhất' : 'Lowest price'}</option>
              <option value="new">{isVie ? 'Mới nhất' : 'Newest'}</option>
            </select>
          </div>
        </div>

        <div className="tabs reveal" id="tb" style={{ marginBottom: 34 }}>
          {(['Active', 'Upcoming', 'Ended', 'all'] as const).map((k) => (
            <button
              key={k}
              type="button"
              className={tab === k ? 'on' : undefined}
              onClick={() => {
                setTab(k);
                setPage(0);
              }}
            >
              {k === 'all' ? (isVie ? 'Tất cả' : 'All') : phaseLabel[k]}
            </button>
          ))}
        </div>

        <div className="ac-grid" id="grid">
          {visibleAuctions.length > 0 ? (
            visibleAuctions.map((a) => {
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
                      {phaseLabel[phase]}
                    </span>
                    {a.hasPhysicalCopy && <span className="badge dark">{isVie ? 'Bản vật lý' : 'Physical Copy'}</span>}
                  </div>
                  {phase === 'Ended' && (
                    <span className="sold">
                      {isVie ? (
                        <>
                          Phiên
                          <br />
                          đã khép
                        </>
                      ) : (
                        <>
                          Lot
                          <br />
                          Closed
                        </>
                      )}
                    </span>
                  )}
                  <div className="bd">
                    <span className="st">
                      {a.artwork?.style || (isVie ? 'Tác phẩm' : 'Artwork')} · {isVie ? 'Bản gốc được xác thực' : 'Verified Original'}
                    </span>
                    <h3>{a.artwork?.artworkTitle || (isVie ? 'Phiên đấu giá' : 'Auction Lot')}</h3>
                    <div className="tl">
                      <i style={{ ['--w' as string]: `${prog}%` }} />
                    </div>
                    <div className="time">
                      <span>{phase === 'Active' ? (isVie ? 'Còn lại' : 'Time left') : (isVie ? 'Kết thúc' : 'Ended')}</span>
                      <b>{phase === 'Active' ? cd.leftText : formatUniformDate(a.endAt)}</b>
                    </div>
                    <div className="row">
                      <div>
                        <span>{phase === 'Ended' ? (isVie ? 'Giá chốt' : 'Final Price') : (isVie ? 'Giá hiện tại' : 'Current Bid')}</span>
                        <b>{fmtVnd(a.finalPrice ?? a.currentPrice, isVie)}</b>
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
                      {phase === 'Active' ? (isVie ? 'Đặt giá ngay' : 'Place Bid') : (isVie ? 'Xem phiên' : 'View Lot')} <ArrowIcon />
                    </span>
                  </div>
                </Link>
              );
            })
          ) : (
            !loading && (
              <div className="empty" style={{ gridColumn: '1/-1' }}>
                <h3>{isVie ? 'Chưa có phiên nào' : 'No auction lots yet'}</h3>
                <p>{isVie ? 'Xem bộ sưu tập sắp lên sàn ngay bên dưới.' : 'Browse the upcoming collection below.'}</p>
              </div>
            )
          )}
        </div>

        {!loading && totalPages > 1 && (
          <div className="tabs reveal" style={{ marginTop: 28, justifyContent: 'center' }}>
            <button type="button" onClick={() => goPage(safePage - 1)} disabled={safePage === 0}>
              ‹ {isVie ? 'Trước' : 'Previous'}
            </button>
            {pageNumbers.map((n, idx) => (
              <span key={n} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                {idx > 0 && n - pageNumbers[idx - 1] > 1 && <span aria-hidden="true">…</span>}
                <button
                  type="button"
                  className={n === safePage ? 'on' : undefined}
                  aria-current={n === safePage ? 'page' : undefined}
                  onClick={() => goPage(n)}
                >
                  {n + 1}
                </button>
              </span>
            ))}
            <button
              type="button"
              onClick={() => goPage(safePage + 1)}
              disabled={safePage >= totalPages - 1}
            >
              {isVie ? 'Sau' : 'Next'} ›
            </button>
          </div>
        )}
      </main>

      {/* ================= UPCOMING LOTS & HOW IT WORKS ================= */}
      <section className="lots-sec" id="lots">
        <div className="container">
          {upcomingLots.length > 0 && (
            <>
              <div className="lots-head">
                <span className="tag reveal">{isVie ? 'Sắp lên sàn' : 'Coming Soon'}</span>
                <h2 className="reveal">
                  {isVie ? (
                    <>
                      Bộ sưu tập <em>sắp lên sàn</em> đấu giá
                    </>
                  ) : (
                    <>
                      Upcoming <em>auction</em> collection
                    </>
                  )}
                </h2>
                <p className="reveal">
                  {isVie
                    ? 'Xem trước từng tác phẩm, bấm chuông để được báo ngay khi phiên mở — không bỏ lỡ bức tranh bạn đã thương.'
                    : 'Preview upcoming works and tap the bell to get notified the moment bidding opens.'}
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
                            {isVie ? 'Mở sau' : 'Opens in'} <b>{cd.leftText}</b>
                          </span>
                          <button
                            type="button"
                            className={`bell${isOn ? ' on' : ''}`}
                            aria-label={isVie ? 'Nhắc tôi' : 'Remind me'}
                            onClick={() => {
                              const next = !isOn;
                              setRemindedIds((prev) => ({ ...prev, [x.auctionId]: next }));
                              toast.success(
                                next
                                  ? (isVie
                                    ? `Đã bật nhắc cho “${x.artwork?.artworkTitle || 'Phiên đấu giá'}”`
                                    : `Reminder enabled for “${x.artwork?.artworkTitle || 'Auction Lot'}”`)
                                  : (isVie ? 'Đã tắt nhắc' : 'Reminder disabled'),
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
                          <h3>{x.artwork?.artworkTitle || (isVie ? 'Tác phẩm sắp đấu giá' : 'Upcoming Lot')}</h3>
                        </Link>
                        <div className="by">
                          <span>dillustration</span>
                        </div>
                        <p className="md">{x.artwork?.style || 'Digital Original'}</p>
                        <div className="est">
                          <span>{isVie ? 'Giá khởi điểm' : 'Starting Price'}</span>
                          <b>{fmtVnd(x.currentPrice, isVie)}</b>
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
              <h4>{isVie ? 'Đặt giá thời gian thực' : 'Real-time bidding'}</h4>
              <p>{isVie ? 'Giá cập nhật tức thì; mỗi lượt phải cao hơn giá hiện tại ít nhất một bước giá.' : 'Prices update instantly; each bid must exceed the current bid by at least one increment.'}</p>
            </div>
            <div className="panel reveal">
              <b>02</b>
              <h4>{isVie ? 'Auto-bid có giá trần' : 'Capped auto-bidding'}</h4>
              <p>{isVie ? 'Đặt mức trần, hệ thống tự tăng theo bước giá mỗi khi có người vượt giá bạn.' : 'Set your maximum bid and the system automatically raises by one increment when outbid.'}</p>
            </div>
            <div className="panel reveal">
              <b>03</b>
              <h4>{isVie ? 'Bàn giao có ký quỹ' : 'Escrow-protected delivery'}</h4>
              <p>{isVie ? 'Tiền được giữ đến khi bạn xác nhận đã nhận tranh; cọc được hoàn ngay khi bị vượt giá.' : 'Funds stay in escrow until delivery is confirmed; deposits refund immediately if outbid.'}</p>
            </div>
          </section>
        </div>
      </section>
    </div>
  );
}
