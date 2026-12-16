'use client';

import React from 'react';
import { Megaphone, Lock, CheckCircle2, Clock, AlertTriangle, ShieldCheck } from 'lucide-react';
import { useLanguage } from '@/context/language-context';
import { formatUniformDate } from '@/lib/date-utils';
import { StatusBadge } from '@/features/admin/components/shared';

export interface PublishChecklistStatus {
  eventConcluded: boolean;
  juryEvaluationsDone: boolean;
  disputesResolved: boolean;
  headJurySignOff: boolean;
  headJurySignedOffAt?: string | null;
  openDisputesCount: number;
  juryCount: number;
  evaluatedJuryCount: number;
}

interface PublishChecklistAsideProps {
  checklist: PublishChecklistStatus;
  isAwardAllocationsConfirmed: boolean;
  isContestResultsPublished: boolean;
  handlePublishResults: () => void;
  isPublishing?: boolean;
}

export function PublishChecklistAside({
  checklist,
  isAwardAllocationsConfirmed,
  isContestResultsPublished,
  handlePublishResults,
  isPublishing = false,
}: PublishChecklistAsideProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  const canPublish =
    !isContestResultsPublished &&
    !isPublishing &&
    checklist.disputesResolved &&
    (checklist.headJurySignOff || isAwardAllocationsConfirmed);

  const verifiedCount = [
    checklist.eventConcluded,
    checklist.juryEvaluationsDone,
    checklist.disputesResolved,
    checklist.headJurySignOff || isAwardAllocationsConfirmed,
  ].filter(Boolean).length;

  return (
    <aside className="card panel space-y-4">
      <div className="flex items-center justify-between" style={{ gap: 8 }}>
        <h3 style={{ margin: 0 }}>{isVie ? 'Danh mục kiểm toán công bố' : 'Release Audit Checklist'}</h3>
        <span className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>
          {verifiedCount}/4 {isVie ? 'Đã xác minh' : 'Verified'}
        </span>
      </div>

      <div className="space-y-2 text-xs">
        {/* 1. Event Period Concluded */}
        <div className="box soft flex items-center justify-between" style={{ gap: 10 }}>
          <span className="font-medium" style={{ color: 'var(--ink)' }}>
            {isVie ? 'Thời gian sự kiện đã kết thúc' : 'Event Period Concluded'}
          </span>
          <StatusBadge
            tone={checklist.eventConcluded ? 'g' : 'o'}
            label={
              checklist.eventConcluded ? (
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 size={11} /> {isVie ? 'Hoàn thành' : 'Completed'}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  <Clock size={11} /> {isVie ? 'Đang diễn ra' : 'In Progress'}
                </span>
              )
            }
          />
        </div>

        {/* 2. Jury Evaluations Completed */}
        <div className="box soft flex items-center justify-between" style={{ gap: 10 }}>
          <span className="font-medium" style={{ color: 'var(--ink)' }}>
            {isVie ? 'Ban giám khảo đã chấm điểm xong' : 'All Jury Evaluations Completed'}
          </span>
          <StatusBadge
            tone={checklist.juryEvaluationsDone ? 'g' : 'o'}
            label={
              checklist.juryEvaluationsDone ? (
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck size={11} /> {isVie ? 'Hoàn thành' : 'Completed'}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  <Clock size={11} />{' '}
                  {checklist.juryCount > 0
                    ? isVie
                      ? `${checklist.juryCount} Giám khảo`
                      : `${checklist.juryCount} Juries`
                    : isVie
                    ? 'Chờ chấm'
                    : 'Pending'}
                </span>
              )
            }
          />
        </div>

        {/* 3. Disputes & Arbitrations Resolved */}
        <div className="box soft flex items-center justify-between" style={{ gap: 10 }}>
          <span className="font-medium" style={{ color: 'var(--ink)' }}>
            {isVie ? 'Tranh chấp & Khiếu nại đã giải quyết' : 'Disputes & Arbitrations Resolved'}
          </span>
          <StatusBadge
            tone={checklist.disputesResolved ? 'g' : 'r'}
            label={
              checklist.disputesResolved ? (
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 size={11} /> {isVie ? 'Hoàn thành' : 'Completed'}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  <AlertTriangle size={11} /> {checklist.openDisputesCount} {isVie ? 'Chưa xử lý' : 'Open'}
                </span>
              )
            }
          />
        </div>

        {/* 4. Head Jury Sign-Off Complete */}
        <div className="box soft flex items-center justify-between" style={{ gap: 10 }}>
          <span className="font-medium" style={{ color: 'var(--ink)' }}>
            {isVie ? 'Trưởng ban giám khảo đã ký duyệt' : 'Head Jury Sign-Off Complete'}
          </span>
          <StatusBadge
            tone={checklist.headJurySignOff || isAwardAllocationsConfirmed ? 'g' : 'o'}
            label={
              checklist.headJurySignOff || isAwardAllocationsConfirmed ? (
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 size={11} />{' '}
                  {checklist.headJurySignedOffAt
                    ? isVie
                      ? `Đã ký (${formatUniformDate(checklist.headJurySignedOffAt)})`
                      : `Signed Off (${formatUniformDate(checklist.headJurySignedOffAt)})`
                    : isVie
                    ? 'Đã ký duyệt'
                    : 'Signed Off'}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  <Clock size={11} /> {isVie ? 'Chờ ký duyệt' : 'Pending Sign-Off'}
                </span>
              )
            }
          />
        </div>
      </div>

      {/* Main Publish Action Button */}
      <button
        type="button"
        onClick={handlePublishResults}
        disabled={!canPublish}
        className="btn primary w-full"
        style={{ justifyContent: 'center' }}
      >
        <Megaphone size={15} />
        <span>
          {isContestResultsPublished
            ? isVie
              ? 'Kết quả đã công bố chính thức'
              : 'Results Officially Published'
            : isPublishing
            ? isVie
              ? 'Đang công bố kết quả…'
              : 'Publishing Results…'
            : isVie
            ? 'Công bố kết quả chính thức'
            : 'Publish Official Results'}
        </span>
      </button>

      <div className="box soft flex items-start gap-2 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
        <Lock size={14} style={{ color: 'var(--accent)', flexShrink: 0, marginTop: 2 }} />
        <span>
          {isVie
            ? 'Công bố sẽ tạo ảnh chụp bất biến kết quả cuộc thi và công bố người chiến thắng lên Bảng vinh danh và Bảng xếp hạng.'
            : 'Publishing generates an immutable snapshot of contest results and officially reveals winners on the public Wall of Fame and Leaderboard.'}
        </span>
      </div>
    </aside>
  );
}
