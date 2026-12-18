'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import '@/styles/pages/event.css';
import { useLanguage } from '@/context/language-context';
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
  const { lang } = useLanguage();
  const isEng = lang === 'ENG';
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
      toast.error(isEng ? 'Please sign in to vote for entries.' : 'Vui lòng đăng nhập để bình chọn bài dự thi.');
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
        toast.success(isEng ? 'Vote removed' : 'Đã bỏ bình chọn');
      } else {
        await eventVoteService.voteSubmission(subId);
        setSubmissions((prev) =>
          prev.map((s) =>
            s.id === subId ? { ...s, voteCount: s.voteCount + 1, hasVoted: true } : s,
          ),
        );
        toast.success(isEng ? 'Voted successfully!' : 'Đã bình chọn thành công!');
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : isEng
            ? 'Unable to vote right now.'
            : 'Không thể bình chọn lúc này.',
      );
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
      <div className="pg-event" data-no-translate="true">
        <div className="container" style={{ padding: '80px 24px' }}>
          <p className="muted">{isEng ? 'Loading event details…' : 'Đang tải thông tin sự kiện…'}</p>
        </div>
      </div>
    );
  }

  if (!event) {
    return (
      <div className="pg-event" data-no-translate="true">
        <div className="container" style={{ padding: '80px 24px', textAlign: 'center' }}>
          <h2>{isEng ? 'Contest not found' : 'Không tìm thấy cuộc thi'}</h2>
          <p className="muted" style={{ margin: '12px 0 24px' }}>
            {isEng ? 'This event does not exist or has been removed.' : 'Sự kiện không tồn tại hoặc đã bị gỡ.'}
          </p>
          <Link className="btn" href="/events">
            {isEng ? 'All contests' : 'Tất cả cuộc thi'} <ArrowIcon />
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
    { name: isEng ? 'Submissions' : 'Nộp bài', a: event.submissionStartAt, b: event.submissionEndAt },
    { name: isEng ? 'Judging' : 'Chấm điểm', a: event.submissionEndAt, b: event.judgingEndAt },
    { name: isEng ? 'Voting' : 'Bình chọn', a: event.judgingEndAt, b: event.votingEndAt },
    { name: isEng ? 'Results' : 'Công bố', a: event.resultAnnouncementAt, b: null },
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
    : isEng
      ? [
          'Artwork must be 100% original work created by the artist.',
          'Do not use copyrighted imagery or unauthorized copies.',
          'Organizers reserve the right to verify the creation process when needed.',
        ]
      : [
          'Tác phẩm phải là 100% nguyên bản do chính họa sĩ sáng tác.',
          'Không sử dụng hình ảnh vi phạm bản quyền hoặc sao chép trái phép.',
          'Ban tổ chức có quyền xác minh quy trình thực hiện khi cần thiết.',
        ];

  return (
    <div className="pg-event" data-no-translate="true">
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
            {isEng ? 'All contests' : 'Tất cả cuộc thi'}
          </Link>
          <div style={{ display: 'flex', gap: 8 }}>
            <a href="#rules">{isEng ? 'Rules & guidelines' : 'Thể lệ & quy chế'}</a>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(window.location.href);
                toast.success(isEng ? 'Link copied' : 'Đã sao chép liên kết');
              }}
            >
              {isEng ? 'Share' : 'Chia sẻ'}
            </button>
          </div>
        </div>

        <div className="container">
          <div className="meta intro" style={{ ['--d' as string]: 150 }}>
            <span className={`badge${canSubmit ? ' live' : ''}`}>
              {getEventStatusLabel(event.status, !isEng)}
            </span>
            <span className="badge dark">{isEng ? 'Platform Admin' : 'Hệ Thống Quản Trị'}</span>
            <span className="badge dark">
              {isEng ? 'Starts' : 'Bắt đầu'} {formatUniformDate(event.submissionStartAt)}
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
                <span>{isEng ? 'entries' : 'bài dự thi'}</span>
              </div>
              <div>
                <b>{totalVotes}</b>
                <span>{isEng ? 'votes' : 'lượt bình chọn'}</span>
              </div>
              <div>
                <b>{event.prize ? 1 : 3}</b>
                <span>{isEng ? 'prizes' : 'giải thưởng'}</span>
              </div>
            </div>

            {cd && (
              <div>
                <span className="lbl">
                  {canSubmit
                    ? isEng
                      ? 'Time left to submit'
                      : 'Hạn nộp bài còn'
                    : isEng
                      ? 'Time remaining'
                      : 'Thời gian còn lại'}
                </span>
                <div className="cd dark">
                  <div>
                    <b>{cd.d}</b>
                    <span>{isEng ? 'Days' : 'Ngày'}</span>
                  </div>
                  <div>
                    <b>{cd.h}</b>
                    <span>{isEng ? 'Hrs' : 'Giờ'}</span>
                  </div>
                  <div>
                    <b>{cd.m}</b>
                    <span>{isEng ? 'Min' : 'Phút'}</span>
                  </div>
                  <div>
                    <b>{cd.s}</b>
                    <span>{isEng ? 'Sec' : 'Giây'}</span>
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
            <span className="tag reveal">
              {isEng ? 'Prizes & Awards Structure' : 'Cơ cấu giải thưởng & danh hiệu'}
            </span>
            <div className="prizes">
              {(event.prize
                ? [{ title: isEng ? 'Grand Prize' : 'Giải thưởng chính', reward: event.prize }]
                : [
                    {
                      title: isEng ? 'First Prize' : 'Giải Nhất',
                      reward: isEng ? 'Cash & Certificate' : 'Tiền mặt & Chứng nhận',
                    },
                    {
                      title: isEng ? 'Second Prize' : 'Giải Nhì',
                      reward: isEng ? 'Cash & Certificate' : 'Tiền mặt & Chứng nhận',
                    },
                    {
                      title: isEng ? 'Community Choice' : 'Bình chọn Cộng đồng',
                      reward: isEng ? 'Gifts & Recognition' : 'Quà tặng & Vinh danh',
                    },
                  ]
              ).map((p, i) => (
                <div className="p reveal" key={i}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M18 2H6v7a6 6 0 0 0 12 0V2Z" />
                  </svg>
                  <span>{p.title}</span>
                  <b>{p.reward}</b>
                </div>
              ))}
            </div>

            <div style={{ marginTop: 72 }}>
              <span className="tag reveal">
                {isEng ? 'Contest Roadmap & Phases' : 'Lộ trình & giai đoạn cuộc thi'}
              </span>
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
                            ? isEng
                              ? 'COMPLETED'
                              : 'ĐÃ HOÀN THÀNH'
                            : state === 'now'
                              ? isEng
                                ? 'IN PROGRESS'
                                : 'ĐANG DIỄN RA'
                              : isEng
                                ? 'UPCOMING'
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
              <span className="tag reveal">{isEng ? 'Rules' : 'Thể lệ'}</span>
              <ol className="rules">
                {rulesList.map((r, i) => (
                  <li className="reveal" key={i}>
                    {r}
                  </li>
                ))}
              </ol>
            </div>
          </div>

          <aside className="aside reveal">
            <div className="panel">
              <h3>
                {canSubmit
                  ? isEng
                    ? 'Join Contest'
                    : 'Tham gia cuộc thi'
                  : isEng
                    ? 'Current Status'
                    : 'Trạng thái hiện tại'}
              </h3>
              <p className="muted" style={{ fontSize: 14 }}>
                {getEventStatusLabel(event.status, !isEng)}
              </p>
              {cd ? (
                <div className="cd">
                  <div>
                    <b>{cd.d}</b>
                    <span>{isEng ? 'Days' : 'Ngày'}</span>
                  </div>
                  <div>
                    <b>{cd.h}</b>
                    <span>{isEng ? 'Hrs' : 'Giờ'}</span>
                  </div>
                  <div>
                    <b>{cd.m}</b>
                    <span>{isEng ? 'Min' : 'Phút'}</span>
                  </div>
                  <div>
                    <b>{cd.s}</b>
                    <span>{isEng ? 'Sec' : 'Giây'}</span>
                  </div>
                </div>
              ) : (
                <div style={{ height: 18 }} />
              )}
              <dl>
                <dt>{isEng ? 'Submissions Open' : 'Mở nộp bài'}</dt>
                <dd>{formatUniformDate(event.submissionStartAt)}</dd>
                <dt>{isEng ? 'Submission Deadline' : 'Hạn nộp'}</dt>
                <dd>{formatUniformDate(event.submissionEndAt)}</dd>
                <dt>{isEng ? 'Voting' : 'Bình chọn'}</dt>
                <dd>
                  {formatUniformDate(event.judgingEndAt)} – {formatUniformDate(event.votingEndAt)}
                </dd>
                <dt>{isEng ? 'Results' : 'Công bố'}</dt>
                <dd>{formatUniformDate(event.resultAnnouncementAt)}</dd>
              </dl>

              {canSubmit ? (
                effectiveUserId ? (
                  <button
                    type="button"
                    className="btn block"
                    onClick={() => {
                      if (!isCreator) {
                        toast.error(
                          isEng
                            ? 'Only verified artists can submit contest entries.'
                            : 'Chỉ có họa sĩ mới có thể nộp bài dự thi.',
                        );
                        return;
                      }
                      setIsSubmitOpen(true);
                    }}
                  >
                    {isEng ? 'Submit Entry' : 'Nộp bài dự thi'} <ArrowIcon />
                  </button>
                ) : (
                  <Link className="btn block" href="/login">
                    {isEng ? 'Sign in to submit' : 'Đăng nhập để nộp bài'} <ArrowIcon />
                  </Link>
                )
              ) : (
                <a className="btn outline block" href="#entries">
                  {isEng ? 'View contest entries' : 'Xem tác phẩm dự thi'} <ArrowIcon />
                </a>
              )}
            </div>
          </aside>
        </div>

        <section className="entries" id="entries">
          <div className="sec-head">
            <div>
              <span className="tag reveal">
                {isEng ? `Contest entries · ${submissions.length}` : `Tác phẩm dự thi · ${submissions.length}`}
              </span>
              <h2 className="reveal">
                {isEng ? (
                  <>
                    Stories <em className="acc">told in color</em>
                  </>
                ) : (
                  <>
                    Những câu chuyện <em className="acc">được kể bằng màu</em>
                  </>
                )}
              </h2>
            </div>
            <p className="reveal">
              {normStatus === 'Ended'
                ? isEng
                  ? 'Final results have been announced.'
                  : 'Kết quả đã được công bố.'
                : isEng
                  ? 'The Wall of Fame will appear after results are announced.'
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
                      <p>
                        {x.description ||
                          (isEng ? 'Official contest submission.' : 'Tác phẩm dự thi chính thức.')}
                      </p>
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
                          <span>{x.voteCount}</span> {isEng ? 'votes' : 'bình chọn'}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty">
                <h3>{isEng ? 'No entries yet' : 'Chưa có bài dự thi'}</h3>
                <p>
                  {canSubmit
                    ? isEng
                      ? 'Be the first to submit an entry for this theme.'
                      : 'Hãy là người đầu tiên nộp bài cho chủ đề này.'
                    : isEng
                      ? 'Entries will appear once moderation is complete.'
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
