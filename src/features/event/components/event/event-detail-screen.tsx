'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import '@/styles/pages/event.css';
import { formatUniformDate } from '@/lib/date-utils';
import { parsePrizeTiers } from '../../utils/prize';
import { useLanguage } from '@/context/language-context';
import {
  getEventStatusLabel,
  normalizeEventStatus,
  type EventDetailDto,
  type EventLeaderboardItemDto,
  type EventSubmissionDto,
} from '../../types/event.types';
import { eventService } from '../../services/event.service';
import { eventSubmissionService } from '../../services/event-submission.service';
import { eventVoteService } from '../../services/event-vote.service';
import { ShieldAlert, Trophy, Lock, Heart, Award } from 'lucide-react';
import { EventSubmissionModal } from './event-submission-modal';
import { SubmissionWithdrawModal } from './detail/submission-withdraw-modal';
import { SubmissionDetailModal } from './detail/submission-detail-modal';
import { SubmissionDisputeModal } from './detail/submission-dispute-modal';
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
  const isVie = lang === 'VIE';

  const currentUser = useAuthStore((s) => s.user);
  const roles = useAuthStore((s) => s.roles);
  const effectiveUserId = userId || currentUser?.id || null;
  const isCreator = roles.some((r) => r.toLowerCase() === 'creator');

  const [event, setEvent] = useState<EventDetailDto | null>(null);
  const [submissions, setSubmissions] = useState<EventSubmissionDto[]>([]);
  const [leaderboard, setLeaderboard] = useState<EventLeaderboardItemDto[]>([]);
  const [wallSort, setWallSort] = useState<'score' | 'votes'>('score');
  const [loading, setLoading] = useState(true);
  const [votingId, setVotingId] = useState<string | null>(null);
  const [isSubmitOpen, setIsSubmitOpen] = useState(false);
  const [isWithdrawOpen, setIsWithdrawOpen] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<string | null>(null);
  const [disputeTarget, setDisputeTarget] = useState<EventSubmissionDto | null>(null);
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
    let ignore = false;
    if (!event || normalizeEventStatus(event.status) !== 'Ended') {
      setLeaderboard([]);
      return;
    }
    eventSubmissionService
      .getLeaderboard(id, wallSort)
      .then((items) => {
        if (!ignore) setLeaderboard(items || []);
      })
      .catch(() => {
        if (!ignore) setLeaderboard([]);
      });
    return () => {
      ignore = true;
    };
  }, [event, id, wallSort]);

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
      toast.error(isVie ? 'Vui lòng đăng nhập để bình chọn bài dự thi.' : 'Please log in to vote on submissions.');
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
        toast.success(isVie ? 'Đã bỏ bình chọn' : 'Vote removed');
      } else {
        await eventVoteService.voteSubmission(subId);
        setSubmissions((prev) =>
          prev.map((s) =>
            s.id === subId ? { ...s, voteCount: s.voteCount + 1, hasVoted: true } : s,
          ),
        );
        toast.success(isVie ? 'Đã bình chọn thành công!' : 'Voted successfully!');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : (isVie ? 'Không thể bình chọn lúc này.' : 'Unable to vote right now.'));
    } finally {
      setVotingId(null);
    }
  };

  const totalVotes = useMemo(
    () => submissions.reduce((sum, s) => sum + (s.voteCount ?? 0), 0),
    [submissions],
  );

  const mySubmission = useMemo(
    () =>
      effectiveUserId
        ? submissions.find((s) => s.submitterId?.toLowerCase() === effectiveUserId.toLowerCase()) ?? null
        : null,
    [submissions, effectiveUserId],
  );

  const selectedSubmission = useMemo(
    () =>
      selectedSubmissionId
        ? submissions.find((s) => s.id === selectedSubmissionId) ?? null
        : null,
    [submissions, selectedSubmissionId],
  );

  const handleConfirmWithdraw = async () => {
    if (!mySubmission) return;
    setWithdrawing(true);
    try {
      await eventSubmissionService.withdrawSubmission(mySubmission.id);
      toast.success(isVie ? 'Đã rút bài dự thi thành công.' : 'Submission withdrawn successfully.');
      setIsWithdrawOpen(false);
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : (isVie ? 'Không thể rút bài dự thi lúc này.' : 'Unable to withdraw submission right now.'));
    } finally {
      setWithdrawing(false);
    }
  };

  if (loading) {
    return (
      <div className="pg-event">
        <div className="container" style={{ padding: '80px 24px' }}>
          <p className="muted">{isVie ? 'Đang tải thông tin sự kiện…' : 'Loading event details…'}</p>
        </div>
      </div>
    );
  }

  if (!event) {
    return (
      <div className="pg-event">
        <div className="container" style={{ padding: '80px 24px', textAlign: 'center' }}>
          <h2>{isVie ? 'Không tìm thấy cuộc thi' : 'Contest not found'}</h2>
          <p className="muted" style={{ margin: '12px 0 24px' }}>
            {isVie ? 'Sự kiện không tồn tại hoặc đã bị gỡ.' : 'This event does not exist or has been removed.'}
          </p>
          <Link className="btn" href="/events">
            {isVie ? 'Tất cả cuộc thi' : 'All contests'} <ArrowIcon />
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
    { name: isVie ? 'Nộp bài' : 'Submissions', a: event.submissionStartAt, b: event.submissionEndAt },
    { name: isVie ? 'Chấm điểm' : 'Judging', a: event.submissionEndAt, b: event.judgingEndAt },
    { name: isVie ? 'Bình chọn' : 'Voting', a: event.judgingEndAt, b: event.votingEndAt },
    { name: isVie ? 'Công bố' : 'Results', a: event.resultAnnouncementAt, b: null },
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

  const prizeItems = parsePrizeTiers(event.prize).map((tier, idx, arr) => ({
    title: tier.amount
      ? tier.label.replace(/[:–-]\s*$/, '').trim() ||
        (arr.length === 1
          ? isVie ? 'Giải thưởng chính' : 'Main Prize'
          : isVie ? `Giải thưởng #${idx + 1}` : `Prize #${idx + 1}`)
      : arr.length === 1
        ? isVie ? 'Giải thưởng chính' : 'Main Prize'
        : isVie ? `Giải thưởng #${idx + 1}` : `Prize #${idx + 1}`,
    reward: tier.amount || tier.label,
  }));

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
            {isVie ? 'Tất cả cuộc thi' : 'All contests'}
          </Link>
          <div style={{ display: 'flex', gap: 8 }}>
            <a href="#rules">{isVie ? 'Thể lệ & quy chế' : 'Rules & guidelines'}</a>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(window.location.href);
                toast.success(isVie ? 'Đã sao chép liên kết' : 'Link copied');
              }}
            >
              {isVie ? 'Chia sẻ' : 'Share'}
            </button>
          </div>
        </div>

        <div className="container">
          <div className="meta intro" style={{ ['--d' as string]: 150 }}>
            <span className={`badge${canSubmit ? ' live' : ''}`}>
              {getEventStatusLabel(event.status, isVie)}
            </span>
            <span className="badge dark">
              {event.createdByAdminName || (isVie ? 'Ban tổ chức' : 'Organizers')}
            </span>
            <span className="badge dark">
              {isVie ? 'Bắt đầu' : 'Starts'} {formatUniformDate(event.submissionStartAt)}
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
                <span>{isVie ? 'bài dự thi' : 'entries'}</span>
              </div>
              <div>
                <b>{totalVotes}</b>
                <span>{isVie ? 'lượt bình chọn' : 'votes'}</span>
              </div>
              <div>
                <b>{prizeItems.length}</b>
                <span>{isVie ? 'giải thưởng' : 'prizes'}</span>
              </div>
            </div>

            {cd && (
              <div>
                <span className="lbl">
                  {canSubmit
                    ? isVie ? 'Hạn nộp bài còn' : 'Submissions close in'
                    : isVie ? 'Thời gian còn lại' : 'Time remaining'}
                </span>
                <div className="cd dark">
                  <div>
                    <b>{cd.d}</b>
                    <span>{isVie ? 'Ngày' : 'Days'}</span>
                  </div>
                  <div>
                    <b>{cd.h}</b>
                    <span>{isVie ? 'Giờ' : 'Hours'}</span>
                  </div>
                  <div>
                    <b>{cd.m}</b>
                    <span>{isVie ? 'Phút' : 'Mins'}</span>
                  </div>
                  <div>
                    <b>{cd.s}</b>
                    <span>{isVie ? 'Giây' : 'Secs'}</span>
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
              {isVie ? 'Cơ cấu giải thưởng & danh hiệu' : 'Prize structure & honors'}
            </span>
            {prizeItems.length > 0 ? (
              <div className="prizes">
                {prizeItems.map((p, i) => (
                  <div className="p reveal" key={i}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M18 2H6v7a6 6 0 0 0 12 0V2Z" />
                    </svg>
                    <div className="p-row">
                      <span>{p.title}</span>
                      <b>{p.reward}</b>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted" style={{ marginTop: 12 }}>
                {isVie ? 'Chưa công bố cơ cấu giải thưởng cho cuộc thi này.' : 'Prize details have not been announced yet.'}
              </p>
            )}

            <div
              className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-start"
              style={{ marginTop: 56, paddingBottom: 40, borderBottom: '1px solid var(--line)' }}
            >
              <div>
                <span className="tag reveal">
                  {isVie ? 'Lộ trình & giai đoạn cuộc thi' : 'Contest timeline & stages'}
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
                              ? isVie ? 'ĐÃ HOÀN THÀNH' : 'COMPLETED'
                              : state === 'now'
                                ? isVie ? 'ĐANG DIỄN RA' : 'IN PROGRESS'
                                : isVie ? 'SẮP DIỄN RA' : 'UPCOMING'}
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

              <div id="rules">
                <span className="tag reveal">{isVie ? 'Thể lệ' : 'Rules'}</span>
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
                    {isVie ? 'Chưa có thể lệ chi tiết cho cuộc thi này.' : 'Detailed contest rules have not been published yet.'}
                  </p>
                )}
              </div>
            </div>
          </div>

          <aside className="aside reveal">
            <div className="panel">
              <h3>
                {canSubmit
                  ? isVie ? 'Tham gia cuộc thi' : 'Enter contest'
                  : isVie ? 'Trạng thái hiện tại' : 'Current status'}
              </h3>
              <p className="muted" style={{ fontSize: 14 }}>
                {getEventStatusLabel(event.status, isVie)}
              </p>
              {cd ? (
                <div className="cd">
                  <div>
                    <b>{cd.d}</b>
                    <span>{isVie ? 'Ngày' : 'Days'}</span>
                  </div>
                  <div>
                    <b>{cd.h}</b>
                    <span>{isVie ? 'Giờ' : 'Hours'}</span>
                  </div>
                  <div>
                    <b>{cd.m}</b>
                    <span>{isVie ? 'Phút' : 'Mins'}</span>
                  </div>
                  <div>
                    <b>{cd.s}</b>
                    <span>{isVie ? 'Giây' : 'Secs'}</span>
                  </div>
                </div>
              ) : (
                <div style={{ height: 18 }} />
              )}
              <dl>
                <dt>{isVie ? 'Mở nộp bài' : 'Opens'}</dt>
                <dd>{formatUniformDate(event.submissionStartAt)}</dd>
                <dt>{isVie ? 'Hạn nộp' : 'Deadline'}</dt>
                <dd>{formatUniformDate(event.submissionEndAt)}</dd>
                <dt>{isVie ? 'Bình chọn' : 'Voting'}</dt>
                <dd>
                  {formatUniformDate(event.judgingEndAt)} – {formatUniformDate(event.votingEndAt)}
                </dd>
                <dt>{isVie ? 'Công bố' : 'Results'}</dt>
                <dd>{formatUniformDate(event.resultAnnouncementAt)}</dd>
              </dl>

              {canSubmit ? (
                effectiveUserId ? (
                  mySubmission ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <button
                        type="button"
                        className="btn block"
                        onClick={() => setIsSubmitOpen(true)}
                      >
                        {isVie ? 'Cập nhật bài nộp' : 'Update submission'} <ArrowIcon />
                      </button>
                      <button
                        type="button"
                        className="btn outline block"
                        style={{ color: '#D92D20', borderColor: '#FDA29B' }}
                        onClick={() => setIsWithdrawOpen(true)}
                      >
                        {isVie ? 'Rút bài dự thi' : 'Withdraw submission'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="btn block"
                      onClick={() => {
                        if (!isCreator) {
                          toast.error(isVie ? 'Chỉ có họa sĩ mới có thể nộp bài dự thi.' : 'Only registered creators can submit entries.');
                          return;
                        }
                        setIsSubmitOpen(true);
                      }}
                    >
                      {isVie ? 'Nộp bài dự thi' : 'Submit entry'} <ArrowIcon />
                    </button>
                  )
                ) : (
                  <Link className="btn block" href="/login">
                    {isVie ? 'Đăng nhập để nộp bài' : 'Log in to submit'} <ArrowIcon />
                  </Link>
                )
              ) : (
                <a className="btn outline block" href="#entries">
                  {isVie ? 'Xem tác phẩm dự thi' : 'View submissions'} <ArrowIcon />
                </a>
              )}
            </div>
          </aside>
        </div>

        <section className="entries" id="entries">
          <div className="sec-head">
            <div>
              <span className="tag reveal">
                {isVie ? 'Tác phẩm dự thi' : 'Contest entries'} · {submissions.length}
              </span>
              <h2 className="reveal">
                {isVie ? (
                  <>Những câu chuyện <em className="acc">được kể bằng màu</em></>
                ) : (
                  <>Stories <em className="acc">told in color</em></>
                )}
              </h2>
            </div>
            <p className="reveal">
              {normStatus === 'Ended'
                ? isVie ? 'Kết quả đã được công bố.' : 'Official results have been announced.'
                : isVie ? 'Bảng vinh danh sẽ hiển thị sau ngày công bố.' : 'The Wall of Fame will appear after results are announced.'}
            </p>
          </div>

          <div id="en">
            {submissions.length > 0 ? (
              <div className="en-grid">
                {submissions.map((x) => {
                  const isMine = Boolean(
                    effectiveUserId &&
                      x.submitterId?.toLowerCase() === effectiveUserId.toLowerCase(),
                  );
                  return (
                    <div
                      className="card hov en reveal cursor-pointer"
                      key={x.id}
                      onClick={() => setSelectedSubmissionId(x.id)}
                    >
                      <div className="im">
                        <img
                          src={x.artworkThumbnailUrl || x.artworkImageUrl || ''}
                          alt={x.title}
                          loading="lazy"
                        />
                      </div>
                      <div className="bd">
                        <span className="by">@{x.submitterName || x.submitterUsername || 'Artist'}</span>
                        <h3>{x.title}</h3>
                        <p>{x.description || (isVie ? 'Tác phẩm dự thi chính thức.' : 'Official contest entry.')}</p>
                        <div className="ft" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className={`vote${x.hasVoted ? ' on' : ''}`}
                            disabled={votingId === x.id}
                            onClick={() => void handleVote(x.id, x.hasVoted)}
                          >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                              <path d="M12 21s-7-4.5-9.5-9A5.5 5.5 0 0 1 12 6a5.5 5.5 0 0 1 9.5 6c-2.5 4.5-9.5 9-9.5 9Z" />
                            </svg>
                            <span>{x.voteCount}</span> {isVie ? 'bình chọn' : 'votes'}
                          </button>

                          {!isMine && (
                            <button
                              type="button"
                              onClick={() => {
                                if (!effectiveUserId) {
                                  toast.error(isVie ? 'Vui lòng đăng nhập để gửi khiếu nại.' : 'Please log in to raise a dispute.');
                                  return;
                                }
                                setDisputeTarget(x);
                              }}
                              title={isVie ? 'Gửi khiếu nại cho bài dự thi này' : 'Raise a dispute for this submission'}
                              className="inline-flex items-center gap-1 rounded-full border border-[#FDA29B] bg-[#FEF3F2] px-2.5 h-[30px] text-[12px] font-medium text-[#D92D20] hover:bg-[#FEE4E2] transition cursor-pointer"
                            >
                              <ShieldAlert size={12} />
                              <span>{isVie ? 'Khiếu nại' : 'Dispute'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="empty">
                <h3>{isVie ? 'Chưa có bài dự thi' : 'No submissions yet'}</h3>
                <p>
                  {canSubmit
                    ? isVie ? 'Hãy là người đầu tiên nộp bài cho chủ đề này.' : 'Be the first artist to submit an entry for this theme.'
                    : isVie ? 'Bài dự thi sẽ hiển thị khi hoàn tất kiểm duyệt.' : 'Submissions will appear once moderation is complete.'}
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Bảng vinh danh (Wall of Fame) */}
        <section className="entries" id="wall-of-fame" style={{ marginTop: 72 }}>
          <div className="sec-head">
            <div>
              <span className="tag reveal">
                {isVie ? 'Bảng vinh danh · Wall of Fame' : 'Wall of Fame'}
              </span>
              <h2 className="reveal">
                {isVie ? (
                  <>Tôn vinh <em className="acc">những tác phẩm xuất sắc</em></>
                ) : (
                  <>Honoring <em className="acc">outstanding works</em></>
                )}
              </h2>
            </div>
            {normStatus === 'Ended' && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setWallSort('score')}
                  className={`btn sm${wallSort === 'score' ? '' : ' outline'}`}
                >
                  {isVie ? 'Điểm giám khảo' : 'Jury Score'}
                </button>
                <button
                  type="button"
                  onClick={() => setWallSort('votes')}
                  className={`btn sm${wallSort === 'votes' ? '' : ' outline'}`}
                >
                  {isVie ? 'Bình chọn cộng đồng' : 'Community Votes'}
                </button>
              </div>
            )}
          </div>

          {normStatus !== 'Ended' ? (
            <div className="card" style={{ padding: '28px 24px', display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 12,
                  background: '#F7ECEC',
                  color: '#882221',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Lock size={20} />
              </div>
              <div style={{ flex: 1, minWidth: 220 }}>
                <h3 style={{ margin: 0, fontSize: 18 }}>
                  {isVie ? 'Bảng vinh danh đang được niêm phong' : 'Wall of Fame is sealed'}
                </h3>
                <p className="muted" style={{ margin: '4px 0 0', fontSize: 14 }}>
                  {isVie ? 'Kết quả chính thức và thứ hạng giải thưởng sẽ được công bố vào ' : 'Official results and award rankings will be announced on '}
                  <strong>{formatUniformDate(event.resultAnnouncementAt)}</strong>.
                </p>
              </div>
            </div>
          ) : leaderboard.length === 0 ? (
            <div className="empty">
              <Trophy size={32} style={{ margin: '0 auto 10px', color: '#882221' }} />
              <h3>{isVie ? 'Chưa có dữ liệu bảng vinh danh' : 'No Wall of Fame entries yet'}</h3>
              <p>
                {isVie
                  ? 'Các tác phẩm đạt giải sẽ hiển thị tại đây ngay khi kết quả được tổng hợp.'
                  : 'Winning artworks will be featured here once results are finalized.'}
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Top 3 Podium */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {leaderboard.slice(0, 3).map((item, idx) => {
                  const rank = item.rank || idx + 1;
                  const rankColors =
                    rank === 1
                      ? { bg: '#FEF3C7', border: '#F59E0B', text: '#B45309', label: isVie ? 'Hạng 1' : '1st Place' }
                      : rank === 2
                        ? { bg: '#F3F4F6', border: '#9CA3AF', text: '#374151', label: isVie ? 'Hạng 2' : '2nd Place' }
                        : { bg: '#FFEDD5', border: '#FB923C', text: '#C2410C', label: isVie ? 'Hạng 3' : '3rd Place' };
                  const img = item.artworkThumbnailUrl || item.artworkImageUrl || '';
                  const scoreVal = item.score ?? item.judgeScore;

                  return (
                    <Link
                      key={item.submissionId || idx}
                      href={item.artworkId ? `/artworks/${item.artworkId}` : '#'}
                      className="card hov overflow-hidden flex flex-col"
                      style={{ textDecoration: 'none' }}
                    >
                      <div style={{ position: 'relative', aspectRatio: '4/3', background: '#efe4d4', overflow: 'hidden' }}>
                        {img && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={img}
                            alt={item.title}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                        )}
                        <span
                          style={{
                            position: 'absolute',
                            top: 10,
                            left: 10,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '3px 10px',
                            borderRadius: 999,
                            fontSize: 12,
                            fontWeight: 600,
                            background: rankColors.bg,
                            color: rankColors.text,
                            border: `1px solid ${rankColors.border}`,
                          }}
                        >
                          <Award size={12} />
                          {rankColors.label}
                        </span>
                      </div>
                      <div style={{ padding: '14px 16px', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
                        <div>
                          <span style={{ fontSize: 12, color: 'var(--primary)' }}>@{item.submitterName}</span>
                          <h3 style={{ margin: '3px 0 0', fontSize: 17 }}>{item.title}</h3>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5, paddingTop: 10, borderTop: '1px solid var(--line)' }}>
                          <span style={{ fontWeight: 600, color: '#0B0D12' }}>
                            {scoreVal != null
                              ? `${Number(scoreVal).toFixed(1)} ${isVie ? 'điểm' : 'pts'}`
                              : isVie ? 'Đã chấm' : 'Scored'}
                          </span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#882221', fontWeight: 600 }}>
                            <Heart size={13} className="fill-[#882221]" />
                            {item.voteCount}
                          </span>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>

              {/* Honor Roll (#4+) */}
              {leaderboard.length > 3 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {leaderboard.slice(3).map((item, idx) => {
                    const rank = item.rank || idx + 4;
                    const img = item.artworkThumbnailUrl || item.artworkImageUrl || '';
                    const scoreVal = item.score ?? item.judgeScore;
                    return (
                      <Link
                        key={item.submissionId || rank}
                        href={item.artworkId ? `/artworks/${item.artworkId}` : '#'}
                        className="card hov flex items-center gap-3 p-3"
                        style={{ textDecoration: 'none' }}
                      >
                        <span
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: 999,
                            background: '#F7ECEC',
                            color: '#882221',
                            fontSize: 12,
                            fontWeight: 700,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          #{rank}
                        </span>
                        {img && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={img}
                            alt={item.title}
                            style={{ width: 48, height: 48, borderRadius: 8, objectFit: 'cover', flexShrink: 0 }}
                          />
                        )}
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontSize: 14, fontWeight: 600, color: '#0B0D12', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {item.title}
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                            @{item.submitterName}
                            {scoreVal != null ? ` · ${Number(scoreVal).toFixed(1)}${isVie ? 'đ' : ' pts'}` : ''} · ♥ {item.voteCount}
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      <div style={{ height: 120 }} />

      {selectedSubmission && (
        <SubmissionDetailModal
          submission={selectedSubmission}
          isOpen={Boolean(selectedSubmission)}
          onClose={() => setSelectedSubmissionId(null)}
          voting={votingId === selectedSubmission.id}
          onVote={(subId, hasVoted) => void handleVote(subId, hasVoted)}
          onZoomImage={(url, title) => setLightboxImg({ url, title })}
        />
      )}

      {disputeTarget && (
        <SubmissionDisputeModal
          submission={disputeTarget}
          onClose={() => setDisputeTarget(null)}
        />
      )}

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
          isCreator={isCreator}
          userId={effectiveUserId ?? undefined}
          existingSubmission={mySubmission}
          onClose={() => setIsSubmitOpen(false)}
          onSuccess={() => {
            setIsSubmitOpen(false);
            void loadData();
          }}
        />
      )}

      {isWithdrawOpen && mySubmission && (
        <SubmissionWithdrawModal
          isOpen={isWithdrawOpen}
          onClose={() => setIsWithdrawOpen(false)}
          onConfirm={() => void handleConfirmWithdraw()}
          isSubmitting={withdrawing}
          artworkTitle={mySubmission.title}
        />
      )}
    </div>
  );
}
