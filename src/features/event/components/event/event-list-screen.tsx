'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import '@/styles/pages/events.css';
import { useLanguage } from '@/context/language-context';
import {
  getEventStatusLabel,
  normalizeEventStatus,
  type EventListItemDto,
} from '../../types/event.types';
import { eventService } from '../../services/event.service';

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

function getCountdownParts(targetIso?: string | null, nowMs = Date.now()) {
  if (!targetIso) return null;
  const diff = new Date(targetIso).getTime() - nowMs;
  if (diff <= 0) return null;
  const totalSec = Math.floor(diff / 1000);
  const d = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    d: pad(d),
    h: pad(h),
    m: pad(m),
    s: pad(s),
    leftText: d > 0 ? `${d}d ${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(h)}:${pad(m)}:${pad(s)}`,
  };
}

function eventGroup(e: EventListItemDto): 'soon' | 'open' | 'judging' | 'ended' {
  const s = normalizeEventStatus(e.status);
  if (s === 'Upcoming' || s === 'Draft') return 'soon';
  if (s === 'Open') return 'open';
  if (s === 'Judging' || e.status === 'Voting') return 'judging';
  return 'ended';
}

function eventTargetDate(e: EventListItemDto): string | null {
  const g = eventGroup(e);
  if (g === 'soon') return e.submissionStartAt;
  if (g === 'open') return e.submissionEndAt;
  if (g === 'judging') return e.votingEndAt || e.judgingEndAt || e.resultAnnouncementAt;
  return null;
}

export function EventListScreen({}: { userId?: string | null }) {
  const { lang } = useLanguage();
  const isEng = lang === 'ENG';
  const [events, setEvents] = useState<EventListItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'soon' | 'open' | 'judging' | 'ended'>('all');
  const [sort, setSort] = useState<'new' | 'az' | 'end' | 'subs'>('new');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    eventService
      .list({ page: 1, pageSize: 48 })
      .then((res) => {
        if (!active) return;
        setEvents(res.items);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const openCount = useMemo(
    () => events.filter((e) => eventGroup(e) === 'open').length,
    [events],
  );
  const totalSubs = useMemo(
    () => events.reduce((sum, e) => sum + (e.submissionCount ?? 0), 0),
    [events],
  );
  const featured = useMemo(
    () => events.find((e) => eventGroup(e) === 'open') ?? events[0] ?? null,
    [events],
  );

  const filtered = useMemo(() => {
    return events
      .filter((e) => filter === 'all' || eventGroup(e) === filter)
      .sort((a, b) => {
        if (sort === 'az') return a.title.localeCompare(b.title, 'vi');
        if (sort === 'subs') return (b.submissionCount ?? 0) - (a.submissionCount ?? 0);
        if (sort === 'end') {
          const ta = eventTargetDate(a) ? new Date(eventTargetDate(a)!).getTime() : 9e15;
          const tb = eventTargetDate(b) ? new Date(eventTargetDate(b)!).getTime() : 9e15;
          return ta - tb;
        }
        return new Date(b.submissionStartAt || 0).getTime() - new Date(a.submissionStartAt || 0).getTime();
      });
  }, [events, filter, sort]);

  const featCd = featured ? getCountdownParts(eventTargetDate(featured), nowMs) : null;

  return (
    <div className="pg-events">
      <header className="phero">
        <div className="container">
          <span className="tag plain intro" style={{ ['--d' as string]: 80 }}>
            {isEng ? 'Contests & Events' : 'Cuộc thi & sự kiện'}
          </span>
          <h1 className="intro" style={{ ['--d' as string]: 200 }}>
            {isEng ? (
              <>
                An arena for <WaveText text="illustration" />
              </>
            ) : (
              <>
                Sân chơi <WaveText text="minh hoạ" />
              </>
            )}
          </h1>
          <p className="sub intro" style={{ ['--d' as string]: 340 }}>
            {isEng
              ? 'Submit original artworks, receive jury feedback, and compete for awards. Every event is an open gallery.'
              : 'Nộp tác phẩm nguyên bản, nhận đánh giá từ hội đồng và tranh giải. Mỗi sự kiện là một căn phòng mở.'}
          </p>
        </div>
      </header>

      <main className="container">
        <div className="kpi" id="kpi">
          <div className="reveal">
            <span>{isEng ? 'Total prize pool' : 'Tổng giải thưởng'}</span>
            <b>{isEng ? '388,000,000+ VND' : '388.000.000+ đ'}</b>
            <small>{isEng ? 'Cash & exclusive contracts' : 'Tiền mặt & hợp đồng độc quyền'}</small>
          </div>
          <div className="reveal">
            <span>{isEng ? 'Open for submissions' : 'Đang mở nộp bài'}</span>
            <b>
              {isEng
                ? `${openCount} ${openCount === 1 ? 'contest' : 'contests'}`
                : `${openCount} cuộc thi`}
            </b>
            <small>{isEng ? 'Currently accepting entries' : 'Trong thời hạn nhận bài'}</small>
          </div>
          <div className="reveal">
            <span>{isEng ? 'Entries' : 'Bài dự thi'}</span>
            <b>
              {isEng
                ? `${totalSubs} ${totalSubs === 1 ? 'artwork' : 'artworks'}`
                : `${totalSubs} tác phẩm`}
            </b>
            <small>{isEng ? 'AI & copyright screened' : 'Đã quét kiểm bản quyền AI'}</small>
          </div>
          <div className="reveal">
            <span>{isEng ? 'Transparent & fair' : 'Minh bạch & công bằng'}</span>
            <b>{isEng ? '100% original' : '100% nguyên bản'}</b>
            <small>{isEng ? 'Expert jury + community voting' : 'Giám khảo chấm + cộng đồng bình chọn'}</small>
          </div>
        </div>

        {featured && (
          <Link className="big hov reveal" id="big" href={`/events/${featured.id}`}>
            <img
              src={
                featured.bannerUrl ||
                'https://i.pinimg.com/736x/3e/f9/f9/3ef9f958ab2a6734663f1df5944d682b.jpg'
              }
              alt={featured.title}
            />
            <div className="in">
              <div>
                <span className="tag">{isEng ? 'Featured contest' : 'Cuộc thi nổi bật'}</span>
                <h2>{featured.title}</h2>
                <p>
                  {featured.description?.slice(0, 180) ||
                    (isEng
                      ? 'Submit your artwork and receive evaluation from the jury panel.'
                      : 'Tham gia gửi bài dự thi và nhận đánh giá từ hội đồng giám khảo.')}
                </p>
              </div>
              <div>
                <div className="meta">
                  <span className="badge live">{getEventStatusLabel(featured.status, !isEng)}</span>
                  <span className="badge dark">
                    {isEng
                      ? `${featured.submissionCount ?? 0} ${(featured.submissionCount ?? 0) === 1 ? 'entry' : 'entries'}`
                      : `${featured.submissionCount ?? 0} bài dự thi`}
                  </span>
                  <span className="badge dark">
                    {isEng ? 'Organized by Platform Admin' : 'Tổ chức bởi Hệ Thống Quản Trị'}
                  </span>
                </div>
                <div className="prz">
                  <div>
                    <span>{isEng ? 'Prizes' : 'Giải thưởng'}</span>
                    <b>{isEng ? 'Cash & Certificates' : 'Tiền mặt & Chứng nhận'}</b>
                  </div>
                </div>
                {featCd && (
                  <div className="cd dark" style={{ marginBottom: 22 }}>
                    <div>
                      <b>{featCd.d}</b>
                      <span>{isEng ? 'Days' : 'Ngày'}</span>
                    </div>
                    <div>
                      <b>{featCd.h}</b>
                      <span>{isEng ? 'Hrs' : 'Giờ'}</span>
                    </div>
                    <div>
                      <b>{featCd.m}</b>
                      <span>{isEng ? 'Min' : 'Phút'}</span>
                    </div>
                    <div>
                      <b>{featCd.s}</b>
                      <span>{isEng ? 'Sec' : 'Giây'}</span>
                    </div>
                  </div>
                )}
                <span className="btn light">
                  {isEng ? 'View event details' : 'Xem chi tiết sự kiện'} <ArrowIcon />
                </span>
              </div>
            </div>
          </Link>
        )}

        <div className="bar reveal">
          <div>
            <span className="tag">{isEng ? 'All contests' : 'Tất cả cuộc thi'}</span>
            <h2 style={{ marginTop: 14 }}>
              {isEng ? 'Pick a theme, start drawing' : 'Chọn chủ đề, bắt đầu vẽ'}
            </h2>
          </div>
          <select
            className="select"
            id="sort"
            value={sort}
            onChange={(e) => setSort(e.target.value as 'new' | 'az' | 'end' | 'subs')}
          >
            <option value="new">{isEng ? 'Newest (Default)' : 'Mới nhất (Mặc định)'}</option>
            <option value="az">{isEng ? 'Title (A–Z)' : 'Tên (A-Z)'}</option>
            <option value="end">{isEng ? 'Ending soon' : 'Sắp kết thúc'}</option>
            <option value="subs">{isEng ? 'Most entries' : 'Nhiều bài nộp nhất'}</option>
          </select>
        </div>

        <div className="chip-row reveal" id="flt" style={{ marginBottom: 28 }}>
          {(
            [
              ['all', isEng ? 'All' : 'Tất cả'],
              ['soon', isEng ? 'Opening soon' : 'Chờ mở nộp bài'],
              ['open', isEng ? 'Open for submission' : 'Đang mở nộp bài'],
              ['judging', isEng ? 'Judging & Voting' : 'Đang chấm điểm & Bình chọn'],
              ['ended', isEng ? 'Ended' : 'Đã kết thúc'],
            ] as const
          ).map(([k, label]) => {
            const cnt = k === 'all' ? events.length : events.filter((e) => eventGroup(e) === k).length;
            return (
              <button
                key={k}
                type="button"
                className={`chip${filter === k ? ' on' : ''}`}
                onClick={() => setFilter(k)}
              >
                {label} <b>{cnt}</b>
              </button>
            );
          })}
        </div>

        <div className="ev-grid" id="grid">
          {filtered.length > 0 ? (
            filtered.map((e) => {
              const g = eventGroup(e);
              const cd = getCountdownParts(eventTargetDate(e), nowMs);
              return (
                <Link
                  className={`card hov ev reveal${g === 'ended' ? ' ended' : ''}`}
                  href={`/events/${e.id}`}
                  key={e.id}
                >
                  <div className="im">
                    <img
                      src={
                        e.bannerUrl ||
                        'https://i.pinimg.com/736x/3e/f9/f9/3ef9f958ab2a6734663f1df5944d682b.jpg'
                      }
                      alt={e.title}
                      loading="lazy"
                    />
                    <div className="badges">
                      <span className={`badge${g === 'open' ? ' live' : ''}`}>
                        {getEventStatusLabel(e.status, !isEng)}
                      </span>
                      {cd ? (
                        <span className="badge dark">{cd.leftText}</span>
                      ) : g === 'ended' ? (
                        <span className="badge dark">{isEng ? 'Expired' : 'Đã hết hạn'}</span>
                      ) : null}
                    </div>
                  </div>

                  <div className="bd">
                    <span className="org">{isEng ? 'Platform Admin' : 'Hệ Thống Quản Trị'}</span>
                    <h3>{e.title}</h3>
                    <p>
                      {e.description ||
                        (isEng
                          ? 'Official creative art contest on dillustration.'
                          : 'Cuộc thi sáng tác nghệ thuật chính thức trên dillustration.')}
                    </p>
                    <div className="pz">
                      <span>{getEventStatusLabel(e.status, !isEng)}</span>
                    </div>
                    <div className="ft">
                      <span>
                        <b>{e.submissionCount ?? 0}</b>{' '}
                        {isEng
                          ? (e.submissionCount ?? 0) === 1
                            ? 'entry'
                            : 'entries'
                          : 'bài dự thi'}
                      </span>
                      <span style={{ color: 'var(--primary)' }}>{isEng ? 'Details →' : 'Chi tiết →'}</span>
                    </div>
                  </div>
                </Link>
              );
            })
          ) : (
            !loading && (
              <div className="empty" style={{ gridColumn: '1/-1' }}>
                <h3>{isEng ? 'No contests yet' : 'Chưa có cuộc thi nào'}</h3>
                <p>{isEng ? 'New contests will be announced soon.' : 'Cuộc thi mới sẽ sớm được công bố.'}</p>
              </div>
            )
          )}
        </div>

        <section className="rules">
          <div>
            <span className="tag reveal">{isEng ? 'Artist participation guide' : 'Hướng dẫn tham gia cho họa sĩ'}</span>
            <h2 className="reveal">
              {isEng ? 'Rules, Guidelines & Judging System' : 'Quy chế, Thể lệ & Hệ thống Đánh giá'}
            </h2>
            <p className="lead reveal">
              {isEng
                ? 'dillustration contests are held regularly to celebrate creativity, empower artists, and connect creators with collectors and major commercial projects.'
                : 'Các cuộc thi Dillustration được tổ chức thường xuyên nhằm tôn vinh sự sáng tạo, trao quyền cho họa sĩ và kết nối các nhà sáng tạo với nhà sưu tập và các dự án thương mại lớn.'}
            </p>
          </div>
          <ol className="rl">
            <li className="reveal">
              <div>
                <h4>{isEng ? 'Original artworks only' : 'Chỉ chấp nhận tác phẩm nguyên bản'}</h4>
                <p>
                  {isEng
                    ? 'Entries must be 100% created by you. Submissions are automatically screened for copyright authenticity and AI generation thresholds.'
                    : 'Bài dự thi phải là 100% tác phẩm do chính bạn sáng tác. Các tác phẩm được tự động xác minh tính xác thực bản quyền và ngưỡng can thiệp của AI.'}
                </p>
              </div>
            </li>
            <li className="reveal">
              <div>
                <h4>{isEng ? 'Expert jury evaluation' : 'Đánh giá chuyên môn BGK'}</h4>
                <p>
                  {isEng
                    ? 'Our panel of expert judges scores entries based on creativity, technical execution, color composition, and originality.'
                    : 'Hội đồng giám khảo chuyên môn chấm điểm bài thi dựa trên tính sáng tạo, kỹ thuật thực hiện, bố cục màu sắc và tính độc bản.'}
                </p>
              </div>
            </li>
            <li className="reveal">
              <div>
                <h4>{isEng ? 'Community voting' : 'Bình chọn cộng đồng'}</h4>
                <p>
                  {isEng
                    ? 'Each verified community member receives fixed votes to support their favorite artists for the Community Choice award.'
                    : 'Mỗi thành viên cộng đồng đã xác minh nhận được lượt bình chọn cố định để ủng hộ nghệ sĩ yêu thích cho giải thưởng Bình chọn Cộng đồng.'}
                </p>
              </div>
            </li>
            <li className="reveal">
              <div>
                <h4>{isEng ? 'Prizes & Contracts' : 'Giải thưởng & Hợp đồng'}</h4>
                <p>
                  {isEng
                    ? 'Prizes are paid out directly to your dillustration wallet or linked bank account, complete with a verifiable copyright certificate.'
                    : 'Giải thưởng được giải ngân trực tiếp vào ví Dillustration hoặc tài khoản ngân hàng liên kết của bạn, kèm chứng nhận bản quyền có thể xác thực.'}
                </p>
              </div>
            </li>
          </ol>
        </section>
      </main>

      <div style={{ height: 120 }} />
    </div>
  );
}
