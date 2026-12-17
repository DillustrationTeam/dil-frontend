'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import '@/styles/pages/events.css';
import {
  getEventStatusLabel,
  normalizeEventStatus,
  type EventListItemDto,
} from '../../types/event.types';
import { eventService } from '../../services/event.service';
import { useLanguage } from '@/context/language-context';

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
  const isVie = lang === 'VIE';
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
            {isVie ? 'Cuộc thi & sự kiện' : 'Contests & Events'}
          </span>
          <h1 className="intro" style={{ ['--d' as string]: 200 }}>
            {isVie ? <>Sân chơi <WaveText text="minh hoạ" /></> : <>Illustration <WaveText text="Arena" /></>}
          </h1>
          <p className="sub intro" style={{ ['--d' as string]: 340 }}>
            {isVie
              ? 'Nộp tác phẩm nguyên bản, nhận đánh giá từ hội đồng và tranh giải. Mỗi sự kiện là một căn phòng mở.'
              : 'Submit original artworks, receive jury feedback, and compete for prizes. Every event is an open gallery.'}
          </p>
        </div>
      </header>

      <main className="container">
        <div className="kpi" id="kpi">
          <div className="reveal">
            <span>{isVie ? 'Giải thưởng công bố' : 'Announced Prizes'}</span>
            <b>
              {featured?.prize?.trim() ||
                `${events.filter((e) => Boolean(e.prize?.trim())).length} ${isVie ? 'sự kiện' : 'events'}`}
            </b>
            <small>
              {events.filter((e) => Boolean(e.prize?.trim())).length > 0
                ? isVie
                  ? `${events.filter((e) => Boolean(e.prize?.trim())).length} cuộc thi có giải thưởng`
                  : `${events.filter((e) => Boolean(e.prize?.trim())).length} contests with prizes`
                : isVie
                  ? 'Theo thông báo từng cuộc thi'
                  : 'Per contest announcement'}
            </small>
          </div>
          <div className="reveal">
            <span>{isVie ? 'Đang mở nộp bài' : 'Open for Submissions'}</span>
            <b>
              {openCount} {isVie ? 'cuộc thi' : 'contests'}
            </b>
            <small>{isVie ? 'Trong thời hạn nhận bài' : 'Currently accepting entries'}</small>
          </div>
          <div className="reveal">
            <span>{isVie ? 'Bài dự thi' : 'Submissions'}</span>
            <b>
              {totalSubs} {isVie ? 'tác phẩm' : 'artworks'}
            </b>
            <small>{isVie ? 'Đã quét kiểm bản quyền AI' : 'AI & originality scanned'}</small>
          </div>
          <div className="reveal">
            <span>{isVie ? 'Minh bạch & công bằng' : 'Fair & Transparent'}</span>
            <b>{isVie ? '100% nguyên bản' : '100% original'}</b>
            <small>{isVie ? 'Giám khảo chấm + cộng đồng bình chọn' : 'Jury scoring + community voting'}</small>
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
                <span className="tag">{isVie ? 'Cuộc thi nổi bật' : 'Featured Contest'}</span>
                <h2>{featured.title}</h2>
                <p>
                  {featured.description?.slice(0, 180) ||
                    (isVie
                      ? 'Tham gia gửi bài dự thi và nhận đánh giá từ hội đồng giám khảo.'
                      : 'Submit your entry and receive evaluations from the expert jury panel.')}
                </p>
              </div>
              <div>
                <div className="meta">
                  <span className="badge live">{getEventStatusLabel(featured.status, isVie)}</span>
                  <span className="badge dark">
                    {featured.submissionCount ?? 0} {isVie ? 'bài dự thi' : 'entries'}
                  </span>
                  <span className="badge dark">
                    {isVie ? 'Tổ chức bởi' : 'Hosted by'}{' '}
                    {featured.createdByAdminName || (isVie ? 'Ban tổ chức' : 'Organizers')}
                  </span>
                </div>
                <div className="prz">
                  <div>
                    <span>{isVie ? 'Giải thưởng' : 'Prizes'}</span>
                    <b>
                      {featured.prize?.trim() ||
                        (isVie ? 'Chưa công bố giải thưởng' : 'Prizes to be announced')}
                    </b>
                  </div>
                </div>
                {featCd && (
                  <div className="cd dark" style={{ marginBottom: 22 }}>
                    <div>
                      <b>{featCd.d}</b>
                      <span>{isVie ? 'Ngày' : 'Days'}</span>
                    </div>
                    <div>
                      <b>{featCd.h}</b>
                      <span>{isVie ? 'Giờ' : 'Hours'}</span>
                    </div>
                    <div>
                      <b>{featCd.m}</b>
                      <span>{isVie ? 'Phút' : 'Mins'}</span>
                    </div>
                    <div>
                      <b>{featCd.s}</b>
                      <span>{isVie ? 'Giây' : 'Secs'}</span>
                    </div>
                  </div>
                )}
                <span className="btn light">
                  {isVie ? 'Xem chi tiết sự kiện' : 'View event details'} <ArrowIcon />
                </span>
              </div>
            </div>
          </Link>
        )}

        <div className="bar reveal">
          <div>
            <span className="tag">{isVie ? 'Tất cả cuộc thi' : 'All Contests'}</span>
            <h2 style={{ marginTop: 14 }}>
              {isVie ? 'Chọn chủ đề, bắt đầu vẽ' : 'Pick a theme, start creating'}
            </h2>
          </div>
          <select
            className="select"
            id="sort"
            value={sort}
            onChange={(e) => setSort(e.target.value as 'new' | 'az' | 'end' | 'subs')}
          >
            <option value="new">{isVie ? 'Mới nhất (Mặc định)' : 'Latest (Default)'}</option>
            <option value="az">{isVie ? 'Tên (A-Z)' : 'Title (A–Z)'}</option>
            <option value="end">{isVie ? 'Sắp kết thúc' : 'Ending soon'}</option>
            <option value="subs">{isVie ? 'Nhiều bài nộp nhất' : 'Most entries'}</option>
          </select>
        </div>

        <div className="chip-row reveal" id="flt" style={{ marginBottom: 28 }}>
          {(
            [
              ['all', isVie ? 'Tất cả' : 'All'],
              ['soon', isVie ? 'Chờ mở nộp bài' : 'Upcoming'],
              ['open', isVie ? 'Đang mở nộp bài' : 'Open for Submissions'],
              ['judging', isVie ? 'Đang chấm điểm & Bình chọn' : 'Judging & Voting'],
              ['ended', isVie ? 'Đã kết thúc' : 'Ended'],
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
                        {getEventStatusLabel(e.status, isVie)}
                      </span>
                      {cd ? (
                        <span className="badge dark">{cd.leftText}</span>
                      ) : g === 'ended' ? (
                        <span className="badge dark">{isVie ? 'Đã hết hạn' : 'Ended'}</span>
                      ) : null}
                    </div>
                  </div>

                  <div className="bd">
                    <span className="org">{e.createdByAdminName || (isVie ? 'Ban tổ chức' : 'Organizers')}</span>
                    <h3>{e.title}</h3>
                    <p>
                      {e.description ||
                        (isVie
                          ? 'Cuộc thi sáng tác nghệ thuật chính thức trên dillustration.'
                          : 'Official art contest hosted on dillustration.')}
                    </p>
                    <div className="pz">
                      <span>{e.prize?.trim() || getEventStatusLabel(e.status, isVie)}</span>
                    </div>
                    <div className="ft">
                      <span>
                        <b>{e.submissionCount ?? 0}</b> {isVie ? 'bài dự thi' : 'entries'}
                      </span>
                      <span style={{ color: 'var(--primary)' }}>
                        {isVie ? 'Chi tiết →' : 'Details →'}
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })
          ) : (
            !loading && (
              <div className="empty" style={{ gridColumn: '1/-1' }}>
                <h3>{isVie ? 'Chưa có cuộc thi nào' : 'No contests found'}</h3>
                <p>{isVie ? 'Cuộc thi mới sẽ sớm được công bố.' : 'New contests will be announced soon.'}</p>
              </div>
            )
          )}
        </div>

        <section className="rules">
          <div>
            <span className="tag reveal">
              {isVie ? 'Hướng dẫn tham gia cho họa sĩ' : 'Artist Participation Guide'}
            </span>
            <h2 className="reveal">
              {isVie ? 'Quy chế, Thể lệ & Hệ thống Đánh giá' : 'Rules, Guidelines & Evaluation System'}
            </h2>
            <p className="lead reveal">
              {isVie
                ? 'Các cuộc thi Dillustration được tổ chức thường xuyên nhằm tôn vinh sự sáng tạo, trao quyền cho họa sĩ và kết nối các nhà sáng tạo với nhà sưu tập và các dự án thương mại lớn.'
                : 'Dillustration contests are held regularly to celebrate creativity, empower illustrators, and connect creators with collectors and major commercial projects.'}
            </p>
          </div>
          <ol className="rl">
            <li className="reveal">
              <div>
                <h4>{isVie ? 'Chỉ chấp nhận tác phẩm nguyên bản' : 'Original Artworks Only'}</h4>
                <p>
                  {isVie
                    ? 'Bài dự thi phải là 100% tác phẩm do chính bạn sáng tác. Các tác phẩm được tự động xác minh tính xác thực bản quyền và ngưỡng can thiệp của AI.'
                    : 'Entries must be 100% created by you. All submissions are automatically screened for originality and AI-generation thresholds.'}
                </p>
              </div>
            </li>
            <li className="reveal">
              <div>
                <h4>{isVie ? 'Đánh giá chuyên môn BGK' : 'Expert Jury Evaluation'}</h4>
                <p>
                  {isVie
                    ? 'Hội đồng giám khảo chuyên môn chấm điểm bài thi dựa trên tính sáng tạo, kỹ thuật thực hiện, bố cục màu sắc và tính độc bản.'
                    : 'Our expert jury panel scores entries based on creativity, technical execution, color composition, and originality.'}
                </p>
              </div>
            </li>
            <li className="reveal">
              <div>
                <h4>{isVie ? 'Bình chọn cộng đồng' : 'Community Voting'}</h4>
                <p>
                  {isVie
                    ? 'Mỗi thành viên cộng đồng đã xác minh nhận được lượt bình chọn cố định để ủng hộ nghệ sĩ yêu thích cho giải thưởng Bình chọn Cộng đồng.'
                    : 'Each verified community member receives a set number of votes to support their favorite artists for the Community Choice award.'}
                </p>
              </div>
            </li>
            <li className="reveal">
              <div>
                <h4>{isVie ? 'Giải thưởng & Hợp đồng' : 'Prizes & Contracts'}</h4>
                <p>
                  {isVie
                    ? 'Giải thưởng được giải ngân trực tiếp vào ví Dillustration hoặc tài khoản ngân hàng liên kết của bạn, kèm chứng nhận bản quyền có thể xác thực.'
                    : 'Prizes are disbursed directly to your Dillustration wallet or linked bank account, accompanied by verifiable authorship certificates.'}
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
