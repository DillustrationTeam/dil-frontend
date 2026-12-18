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
    <em className="wave" data-no-translate="true">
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

const PHASE_LABEL_VI: Record<'Active' | 'Upcoming' | 'Ended', string> = {
  Active: 'Đang diễn ra',
  Upcoming: 'Sắp diễn ra',
  Ended: 'Đã kết thúc',
};

const PHASE_LABEL_EN: Record<'Active' | 'Upcoming' | 'Ended', string> = {
  Active: 'Live',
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
  'Authenticated originals',
  '100% escrow via payOS',
  'Instant deposit refund on outbid',
  'Insured physical artwork delivery',
  'Capped auto-bid support',
];

export function AuctionListScreen({ userId }: { userId?: string | null }) {
  const { lang } = useLanguage();
  const isEng = lang === 'ENG';
  const PHASE_LABEL = isEng ? PHASE_LABEL_EN : PHASE_LABEL_VI;
  const TICKER_WORDS = isEng ? TICKER_WORDS_EN : TICKER_WORDS_VI;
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
              {isEng ? 'Curated auctions' : 'Đấu giá tuyển chọn'}
            </span>
            <h1 className="intro" style={{ ['--d' as string]: 200 }}>
              {isEng ? (
                <>
                  Own a <WaveText text="one-of-a-kind" /> artwork
                </>
              ) : (
                <>
                  Sở hữu tác phẩm <WaveText text="chỉ có một" />
                </>
              )}
            </h1>
            <p className="sub intro" style={{ ['--d' as string]: 320 }}>
              {isEng
                ? 'Follow live auctions, place bids in real time, and collect authenticated originals — every payment is held in escrow.'
                : 'Theo dõi phiên đấu giá, đặt giá thời gian thực và sở hữu bản gốc được xác thực — mọi khoản thanh toán đều được ký quỹ.'}
            </p>

            {spotlight && (
              <div id="spotInfo">
                <div className="plaque intro" style={{ ['--d' as string]: 440 }}>
                  <div>
                    <small>
                      {isEng ? 'Featured lot' : 'Phiên nổi bật'} · {spotlight.artwork?.style || 'Original Art'}
                    </small>
                    <h3>{spotlight.artwork?.artworkTitle || (isEng ? 'Auction' : 'Phiên đấu giá')}</h3>
                    <small>dillustration</small>
                  </div>
                  <div className="p">
                    <span>{isEng ? 'Current bid' : 'Giá hiện tại'}</span>
                    <b>{fmtVnd(spotlight.currentPrice)}</b>
                  </div>
                </div>

                <div className="cd dark intro" style={{ ['--d' as string]: 520 }}>
                  <div>
                    <b>{spotCd.d}</b>
                    <span>{isEng ? 'Days' : 'Ngày'}</span>
                  </div>
                  <div>
                    <b>{spotCd.h}</b>
                    <span>{isEng ? 'Hrs' : 'Giờ'}</span>
                  </div>
                  <div>
                    <b>{spotCd.m}</b>
                    <span>{isEng ? 'Min' : 'Phút'}</span>
                  </div>
                  <div>
                    <b>{spotCd.s}</b>
                    <span>{isEng ? 'Sec' : 'Giây'}</span>
                  </div>
                </div>

                <div className="acts intro" style={{ ['--d' as string]: 600 }}>
                  <Link className="btn light" href={`/auctions/${spotlight.auctionId}`}>
                    {isEng ? 'Enter auction' : 'Vào phiên đấu giá'} <ArrowIcon />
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
                    {isEng ? 'View upcoming lots' : 'Xem tác phẩm sắp lên sàn'}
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
                  {spotlight.hasPhysicalCopy && (
                    <span className="badge">{isEng ? 'Physical copy' : 'Bản vật lý'}</span>
                  )}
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
            <span className="tag reveal">{isEng ? 'All auctions' : 'Tất cả phiên'}</span>
            <h2 className="reveal" id="ttl">
              {tab === 'all' ? (isEng ? 'All auctions' : 'Tất cả phiên') : PHASE_LABEL[tab]}
            </h2>
            <p className="muted reveal" id="cnt">
              {loading
                ? isEng
                  ? 'Loading auctions…'
                  : 'Đang tải phiên đấu giá…'
                : isEng
                  ? `${filtered.length} auctions`
                  : `${filtered.length} phiên`}
            </p>
          </div>
          <select
            className="select reveal"
            id="sort"
            value={sort}
            onChange={(e) => setSort(e.target.value as 'end' | 'hi' | 'lo' | 'new')}
          >
            <option value="end">{isEng ? 'Ending soon' : 'Sắp kết thúc'}</option>
            <option value="hi">{isEng ? 'Highest price' : 'Giá cao nhất'}</option>
            <option value="lo">{isEng ? 'Lowest price' : 'Giá thấp nhất'}</option>
            <option value="new">{isEng ? 'Newest' : 'Mới nhất'}</option>
          </select>
        </div>

        <div className="tabs reveal" id="tb" style={{ marginBottom: 34 }}>
          {(['Active', 'Upcoming', 'Ended', 'all'] as const).map((k) => (
            <button
              key={k}
              type="button"
              className={tab === k ? 'on' : undefined}
              onClick={() => setTab(k)}
            >
              {k === 'all' ? (isEng ? 'All' : 'Tất cả') : PHASE_LABEL[k]}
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
                    {a.hasPhysicalCopy && (
                      <span className="badge dark">{isEng ? 'Physical copy' : 'Bản vật lý'}</span>
                    )}
                  </div>
                  {phase === 'Ended' && (
                    <span className="sold">
                      {isEng ? (
                        <>
                          Auction
                          <br />
                          closed
                        </>
                      ) : (
                        <>
                          Phiên
                          <br />
                          đã khép
                        </>
                      )}
                    </span>
                  )}
                  <div className="bd">
                    <span className="st">
                      {a.artwork?.style || (isEng ? 'Artwork' : 'Tác phẩm')} ·{' '}
                      {isEng ? 'Authenticated original' : 'Bản gốc được xác thực'}
                    </span>
                    <h3>{a.artwork?.artworkTitle || (isEng ? 'Auction' : 'Phiên đấu giá')}</h3>
                    <div className="tl">
                      <i style={{ ['--w' as string]: `${prog}%` }} />
                    </div>
                    <div className="time">
                      <span>
                        {phase === 'Active' ? (isEng ? 'Remaining' : 'Còn lại') : isEng ? 'Ends' : 'Kết thúc'}
                      </span>
                      <b>{phase === 'Active' ? cd.leftText : formatUniformDate(a.endAt)}</b>
                    </div>
                    <div className="row">
                      <div>
                        <span>
                          {phase === 'Ended'
                            ? isEng
                              ? 'Final price'
                              : 'Giá chốt'
                            : isEng
                              ? 'Current price'
                              : 'Giá hiện tại'}
                        </span>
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
                      {phase === 'Active'
                        ? isEng
                          ? 'Place bid now'
                          : 'Đặt giá ngay'
                        : isEng
                          ? 'View auction'
                          : 'Xem phiên'}{' '}
                      <ArrowIcon />
                    </span>
                  </div>
                </Link>
              );
            })
          ) : (
            !loading && (
              <div className="empty" style={{ gridColumn: '1/-1' }}>
                <h3>{isEng ? 'No auctions yet' : 'Chưa có phiên nào'}</h3>
                <p>
                  {isEng
                    ? 'Check out the upcoming lots below.'
                    : 'Xem bộ sưu tập sắp lên sàn ngay bên dưới.'}
                </p>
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
                <span className="tag reveal">{isEng ? 'Coming soon' : 'Sắp lên sàn'}</span>
                <h2 className="reveal">
                  {isEng ? (
                    <>
                      Artworks <em>coming up</em> for auction
                    </>
                  ) : (
                    <>
                      Bộ sưu tập <em>sắp lên sàn</em> đấu giá
                    </>
                  )}
                </h2>
                <p className="reveal">
                  {isEng
                    ? 'Preview upcoming lots and ring the bell to get notified the moment bidding opens — never miss a piece you love.'
                    : 'Xem trước từng tác phẩm, bấm chuông để được báo ngay khi phiên mở — không bỏ lỡ bức tranh bạn đã thương.'}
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
                            {isEng ? 'Opens in' : 'Mở sau'} <b>{cd.leftText}</b>
                          </span>
                          <button
                            type="button"
                            className={`bell${isOn ? ' on' : ''}`}
                            aria-label={isEng ? 'Remind me' : 'Nhắc tôi'}
                            onClick={() => {
                              const next = !isOn;
                              setRemindedIds((prev) => ({ ...prev, [x.auctionId]: next }));
                              toast.success(
                                next
                                  ? isEng
                                    ? `Reminder enabled for “${x.artwork?.artworkTitle || 'Auction'}”`
                                    : `Đã bật nhắc cho “${x.artwork?.artworkTitle || 'Phiên đấu giá'}”`
                                  : isEng
                                    ? 'Reminder disabled'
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
                          <h3>{x.artwork?.artworkTitle || (isEng ? 'Upcoming artwork' : 'Tác phẩm sắp đấu giá')}</h3>
                        </Link>
                        <div className="by">
                          <span>dillustration</span>
                        </div>
                        <p className="md">{x.artwork?.style || 'Digital Original'}</p>
                        <div className="est">
                          <span>{isEng ? 'Starting price' : 'Giá khởi điểm'}</span>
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
              <h4>{isEng ? 'Real-time bidding' : 'Đặt giá thời gian thực'}</h4>
              <p>
                {isEng
                  ? 'Prices update live; each bid must exceed the current price by at least one bid increment.'
                  : 'Giá cập nhật tức thì; mỗi lượt phải cao hơn giá hiện tại ít nhất một bước giá.'}
              </p>
            </div>
            <div className="panel reveal">
              <b>02</b>
              <h4>{isEng ? 'Capped auto-bid' : 'Auto-bid có giá trần'}</h4>
              <p>
                {isEng
                  ? 'Set your maximum cap and the system automatically outbids rivals step-by-step up to your limit.'
                  : 'Đặt mức trần, hệ thống tự tăng theo bước giá mỗi khi có người vượt giá bạn.'}
              </p>
            </div>
            <div className="panel reveal">
              <b>03</b>
              <h4>{isEng ? 'Escrow-protected delivery' : 'Bàn giao có ký quỹ'}</h4>
              <p>
                {isEng
                  ? 'Funds stay locked until you confirm receipt; deposits are refunded immediately when outbid.'
                  : 'Tiền được giữ đến khi bạn xác nhận đã nhận tranh; cọc được hoàn ngay khi bị vượt giá.'}
              </p>
            </div>
          </section>
        </div>
      </section>
    </div>
  );
}
