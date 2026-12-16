'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import '@/styles/pages/event.css';
import { formatUniformDate } from '@/lib/date-utils';
import {
  getEventStatusLabel,
  normalizeEventStatus,
  type EventDetailDto,
  type EventSubmissionDto,
} from '../../types/event.types';
import { eventService } from '../../services/event.service';
import { eventSubmissionService } from '../../services/event-submission.service';
import { eventVoteService } from '../../services/event-vote.service';
import { EventSubmissionModal } from './event-submission-modal';
import { useAuthStore } from '@/store/use-auth-store';
import { ProtectedArtworkLightbox } from '@/features/marketplace/components/protected-artwork-viewer';

function ArrowIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M3 8h10M9 4l4 4-4 4" />
    </svg>
  );
}

function getCountdownParts(targetIso?: string | null, nowMs = Date.now()) {
  if (!targetIso) return null;
  const diff = new Date(targetIso).getTime() - nowMs;
  if (diff <= 0) return null;
  const totalSec = Math.floor(diff / 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    d: pad(Math.floor(totalSec / 86400)),
    h: pad(Math.floor((totalSec % 86400) / 3600)),
    m: pad(Math.floor((totalSec % 3600) / 60)),
    s: pad(totalSec % 60),
  };
}

export function EventDetailScreen({
  id,
  userId,
}: {
  id: string;
  userId?: string | null;
  isAdmin?: boolean;
}) {
  const currentUser = useAuthStore((s) => s.user);
  const roles = useAuthStore((s) => s.roles);
  const effectiveUserId = userId || currentUser?.id || null;
  const isCreator = roles.some((r) => r.toLowerCase() === 'creator');

  const [event, setEvent] = useState<EventDetailDto | null>(null);
  const [submissions, setSubmissions] = useState<EventSubmissionDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [votingId, setVotingId] = useState<string | null>(null);
  const [isSubmitOpen, setIsSubmitOpen] = useState(false);
  const [lightboxImg, setLightboxImg] = useState<{ url: string; title: string } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [ev, subRes] = await Promise.all([
        eventService.detail(id),
        eventSubmissionService.getSubmissions(id).catch(() => ({ items: [], totalCount: 0 })),
      ]);
      setEvent(ev);
      setSubmissions(subRes.items || []);
    } catch {
      setEvent(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!event?.title || typeof document === 'undefined') return;
    const prev = document.title;
    document.title = `${event.title} | dillustration`;
    return () => {
      document.title = prev;
    };
  }, [event?.title]);

  const handleVote = async (subId: string, hasVoted?: boolean) => {
    if (!effectiveUserId) {
      toast.error('Vui lòng đăng nhập để bình chọn bài dự thi.');
      return;
    }
    setVotingId(subId);
    try {
      if (hasVoted) {
        await eventVoteService.unvoteSubmission(subId);
        setSubmissions((prev) =>
          prev.map((s) =>
            s.id === subId
              ? { ...s, voteCount: Math.max(0, s.voteCount - 1), hasVoted: false }
              : s,
          ),
        );
        toast.success('Đã bỏ bình chọn');
      } else {
        await eventVoteService.voteSubmission(subId);
        setSubmissions((prev) =>
          prev.map((s) =>
            s.id === subId ? { ...s, voteCount: s.voteCount + 1, hasVoted: true } : s,
          ),
        );
        toast.success('Đã bình chọn thành công!');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể bình chọn lúc này.');
    } finally {
      setVotingId(null);
    }
  };

  const totalVotes = useMemo(
    () => submissions.reduce((sum, s) => sum + (s.voteCount ?? 0), 0),
    [submissions],
  );

  if (loading) {
    return (
      <div className="pg-event">
        <div className="container" style={{ padding: '80px 24px' }}>
          <p className="muted">Đang tải thông tin sự kiện…</p>
        </div>
      </div>
    );
  }

  if (!event) {
    return (
      <div className="pg-event">
        <div className="container" style={{ padding: '80px 24px', textAlign: 'center' }}>
          <h2>Không tìm thấy cuộc thi</h2>
          <p className="muted" style={{ margin: '12px 0 24px' }}>
            Sự kiện không tồn tại hoặc đã bị gỡ.
          </p>
          <Link className="btn" href="/events">
            Tất cả cuộc thi <ArrowIcon />
          </Link>
        </div>
      </div>
    );
  }

  const normStatus = normalizeEventStatus(event.status);
  const canSubmit = normStatus === 'Open';
  const targetDate =
    normStatus === 'Upcoming'
      ? event.submissionStartAt
      : normStatus === 'Open'
        ? event.submissionEndAt
        : event.votingEndAt || event.judgingEndAt || event.resultAnnouncementAt;
  const cd = getCountdownParts(targetDate, nowMs);

  const phases = [
    { name: 'Nộp bài', a: event.submissionStartAt, b: event.submissionEndAt },
    { name: 'Chấm điểm', a: event.submissionEndAt, b: event.judgingEndAt },
    { name: 'Bình chọn', a: event.judgingEndAt, b: event.votingEndAt },
    { name: 'Công bố', a: event.resultAnnouncementAt, b: null },
  ];
  const currentPhaseIdx =
    normStatus === 'Upcoming'
      ? 0
      : normStatus === 'Open'
        ? 0
        : normStatus === 'Judging'
          ? event.status === 'Voting'
            ? 2
            : 1
          : 3;

  const rulesList = event.rules
    ? event.rules.split('\n').map((s) => s.trim()).filter(Boolean)
    : [];

  const prizeItems = event.prize
    ? event.prize
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((reward, idx, arr) => ({
          title: arr.length === 1 ? 'Giải thưởng chính' : `Giải thưởng #${idx + 1}`,
          reward,
        }))
    : [];

  return (
    <div className="pg-event">
      <header className="hero">
        <img
          src={
            event.bannerUrl ||
            'https://i.pinimg.com/736x/3e/f9/f9/3ef9f958ab2a6734663f1df5944d682b.jpg'
          }
          alt={event.title}
        />
        <div className="bar">
          <Link href="/events">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="m15 6-6 6 6 6" />
            </svg>
            Tất cả cuộc thi
          </Link>
          <div style={{ display: 'flex', gap: 8 }}>
            <a href="#rules">Thể lệ &amp; quy chế</a>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(window.location.href);
                toast.success('Đã sao chép liên kết');
              }}
            >
              Chia sẻ
            </button>
          </div>
        </div>

        <div className="container">
          <div className="meta intro" style={{ ['--d' as string]: 150 }}>
            <span className={`badge${canSubmit ? ' live' : ''}`}>
              {getEventStatusLabel(event.status)}
            </span>
            <span className="badge dark">{event.createdByAdminName || 'Ban tổ chức'}</span>
            <span className="badge dark">
              Bắt đầu {formatUniformDate(event.submissionStartAt)}
            </span>
          </div>
          <h1 className="intro" style={{ ['--d' as string]: 260 }}>
            {event.title}
          </h1>
          <p className="intro" style={{ ['--d' as string]: 380 }}>
            {event.description}
          </p>
          <div className="low intro" style={{ ['--d' as string]: 500 }}>
            <div className="nums">
              <div>
                <b>{submissions.length || event.submissionCount || 0}</b>
                <span>bài dự thi</span>
              </div>
              <div>
                <b>{totalVotes}</b>
                <span>lượt bình chọn</span>
              </div>
              <div>
                <b>{prizeItems.length}</b>
                <span>giải thưởng</span>
              </div>
            </div>

            {cd && (
              <div>
                <span className="lbl">
                  {canSubmit ? 'Hạn nộp bài còn' : 'Thời gian còn lại'}
                </span>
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
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="container">
        <div className="wrap">
          <div>
            <span className="tag reveal">Cơ cấu giải thưởng &amp; danh hiệu</span>
            {prizeItems.length > 0 ? (
              <div className="prizes">
                {prizeItems.map((p, i) => (
                  <div className="p reveal" key={i}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M18 2H6v7a6 6 0 0 0 12 0V2Z" />
                    </svg>
                    <span>{p.title}</span>
                    <b>{p.reward}</b>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted" style={{ marginTop: 12 }}>
                Chưa công bố cơ cấu giải thưởng cho cuộc thi này.
              </p>
            )}

            <div style={{ marginTop: 72 }}>
              <span className="tag reveal">Lộ trình &amp; giai đoạn cuộc thi</span>
              <ol className="tl">
                {phases.map((ph, i) => {
                  const state =
                    normStatus === 'Ended' || i < currentPhaseIdx
                      ? 'done'
                      : i === currentPhaseIdx
                        ? 'now'
                        : '';
                  return (
                    <li className={`reveal ${state}`} key={ph.name}>
                      <h4>
                        {ph.name}
                        <em>
                          {state === 'done'
                            ? 'ĐÃ HOÀN THÀNH'
                            : state === 'now'
                              ? 'ĐANG DIỄN RA'
                              : 'SẮP DIỄN RA'}
                        </em>
                      </h4>
                      <small>
                        {formatUniformDate(ph.a)}
                        {ph.b ? ` – ${formatUniformDate(ph.b)}` : ''}
                      </small>
                    </li>
                  );
                })}
              </ol>
            </div>

            <div id="rules" style={{ marginTop: 40 }}>
              <span className="tag reveal">Thể lệ</span>
              {rulesList.length > 0 ? (
                <ol className="rules">
                  {rulesList.map((r, i) => (
                    <li className="reveal" key={i}>
                      {r}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="muted" style={{ marginTop: 12 }}>
                  Chưa có thể lệ chi tiết cho cuộc thi này.
                </p>
              )}
            </div>
          </div>

          <aside className="aside reveal">
            <div className="panel">
              <h3>{canSubmit ? 'Tham gia cuộc thi' : 'Trạng thái hiện tại'}</h3>
              <p className="muted" style={{ fontSize: 14 }}>
                {getEventStatusLabel(event.status)}
              </p>
              {cd ? (
                <div className="cd">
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
              ) : (
                <div style={{ height: 18 }} />
              )}
              <dl>
                <dt>Mở nộp bài</dt>
                <dd>{formatUniformDate(event.submissionStartAt)}</dd>
                <dt>Hạn nộp</dt>
                <dd>{formatUniformDate(event.submissionEndAt)}</dd>
                <dt>Bình chọn</dt>
                <dd>
                  {formatUniformDate(event.judgingEndAt)} – {formatUniformDate(event.votingEndAt)}
                </dd>
                <dt>Công bố</dt>
                <dd>{formatUniformDate(event.resultAnnouncementAt)}</dd>
              </dl>

              {canSubmit ? (
                effectiveUserId ? (
                  <button
                    type="button"
                    className="btn block"
                    onClick={() => {
                      if (!isCreator) {
                        toast.error('Chỉ có họa sĩ mới có thể nộp bài dự thi.');
                        return;
                      }
                      setIsSubmitOpen(true);
                    }}
                  >
                    Nộp bài dự thi <ArrowIcon />
                  </button>
                ) : (
                  <Link className="btn block" href="/login">
                    Đăng nhập để nộp bài <ArrowIcon />
                  </Link>
                )
              ) : (
                <a className="btn outline block" href="#entries">
                  Xem tác phẩm dự thi <ArrowIcon />
                </a>
              )}
            </div>
          </aside>
        </div>

        <section className="entries" id="entries">
          <div className="sec-head">
            <div>
              <span className="tag reveal">Tác phẩm dự thi · {submissions.length}</span>
              <h2 className="reveal">
                Những câu chuyện <em className="acc">được kể bằng màu</em>
              </h2>
            </div>
            <p className="reveal">
              {normStatus === 'Ended'
                ? 'Kết quả đã được công bố.'
                : 'Bảng vinh danh sẽ hiển thị sau ngày công bố.'}
            </p>
          </div>

          <div id="en">
            {submissions.length > 0 ? (
              <div className="en-grid">
                {submissions.map((x) => (
                  <div className="card hov en reveal" key={x.id}>
                    <div
                      className="im"
                      onClick={() =>
                        setLightboxImg({
                          url: x.artworkImageUrl || x.artworkThumbnailUrl || '',
                          title: x.title,
                        })
                      }
                    >
                      <img
                        src={x.artworkThumbnailUrl || x.artworkImageUrl || ''}
                        alt={x.title}
                        loading="lazy"
                      />
                    </div>
                    <div className="bd">
                      <span className="by">@{x.submitterName || x.submitterUsername || 'Artist'}</span>
                      <h3>{x.title}</h3>
                      <p>{x.description || 'Tác phẩm dự thi chính thức.'}</p>
                      <div className="ft">
                        <button
                          type="button"
                          className={`vote${x.hasVoted ? ' on' : ''}`}
                          disabled={votingId === x.id}
                          onClick={() => void handleVote(x.id, x.hasVoted)}
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                            <path d="M12 21s-7-4.5-9.5-9A5.5 5.5 0 0 1 12 6a5.5 5.5 0 0 1 9.5 6c-2.5 4.5-9.5 9-9.5 9Z" />
                          </svg>
                          <span>{x.voteCount}</span> bình chọn
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty">
                <h3>Chưa có bài dự thi</h3>
                <p>
                  {canSubmit
                    ? 'Hãy là người đầu tiên nộp bài cho chủ đề này.'
                    : 'Bài dự thi sẽ hiển thị khi hoàn tất kiểm duyệt.'}
                </p>
              </div>
            )}
          </div>
        </section>
      </div>

      <div style={{ height: 120 }} />

      {lightboxImg && (
        <ProtectedArtworkLightbox
          artworkId={id}
          imageUrl={lightboxImg.url}
          alt={lightboxImg.title}
          onClose={() => setLightboxImg(null)}
        />
      )}

      {isSubmitOpen && (
        <EventSubmissionModal
          eventId={id}
          eventTitle={event.title}
          isOpen={isSubmitOpen}
          onClose={() => setIsSubmitOpen(false)}
          onSuccess={() => {
            setIsSubmitOpen(false);
            void loadData();
          }}
        />
      )}
    </div>
  );
}
