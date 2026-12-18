'use client';

import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  FastForward,
  Clock,
  CheckCircle2,
  X,
  Loader2,
  FileText,
  Scale,
  Vote,
  Trophy,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import toast from 'react-hot-toast';
import type { EventListItemDto, EventDetailDto } from '../../types/event.types';
import { normalizeEventStatus, getEventStatusLabel } from '../../types/event.types';
import { useEventCountdown } from '../../hooks/use-event-countdown';
import { eventService } from '../../services/event.service';
import { useLanguage } from '@/context/language-context';
import { StatusBadge } from '@/features/admin/components/shared';

interface AdvancePeriodModalProps {
  event: EventListItemDto | EventDetailDto | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (updated: EventDetailDto) => void;
}

function formatDate(dateStr?: string | null): string {
  if (!dateStr) return 'TBD';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return 'TBD';
  return d.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function AdvancePeriodModal({
  event,
  isOpen,
  onClose,
  onSuccess,
}: AdvancePeriodModalProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const countdown = useEventCountdown(event);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen || !event) return null;

  const statusStr = normalizeEventStatus(event.status);
  const statusTone =
    statusStr === 'Open'
      ? 'g'
      : statusStr === 'Upcoming'
        ? 'b'
        : statusStr === 'Draft'
          ? 'o'
          : 'n';
  const statusLabel = getEventStatusLabel(statusStr, isVie);

  const currentPhaseName = countdown.phase;
  const isDraft = statusStr === 'Draft';
  const isEnded = statusStr === 'Ended' || currentPhaseName === 'Ended';

  const nextPhaseMap: Record<string, { id: string; label: string; labelVie: string; note: string; noteVie: string } | null> = {
    Upcoming: {
      id: 'submission',
      label: 'Submission Open',
      labelVie: 'Nhận bài thi (Submission)',
      note: 'Opens the submission window immediately so creators can submit entries.',
      noteVie: 'Mở cổng nhận bài ngay để họa sĩ có thể bắt đầu nộp tác phẩm.',
    },
    Submission: {
      id: 'judging',
      label: 'Jury Evaluation',
      labelVie: 'Giám khảo chấm điểm (Judging)',
      note: 'Closes the submission window early and opens rubric scoring for assigned juries.',
      noteVie: 'Đóng cổng nhận bài và chuyển ngay sang giai đoạn Ban giám khảo chấm điểm.',
    },
    Judging: {
      id: 'voting',
      label: 'Community Voting',
      labelVie: 'Cộng đồng bình chọn (Voting)',
      note: 'Requires all assigned juries to finish scoring (or Head Jury sign-off) before opening community voting.',
      noteVie: 'Yêu cầu Ban giám khảo hoàn tất chấm toàn bộ bài thi (hoặc Trưởng ban đã ký duyệt) trước khi mở bình chọn.',
    },
    Voting: {
      id: 'ended',
      label: 'Results & Ended',
      labelVie: 'Công bố & Kết thúc (Ended)',
      note: 'Closes community voting and finalizes the public leaderboard and results.',
      noteVie: 'Đóng bình chọn cộng đồng và cố định bảng xếp hạng công bố kết quả.',
    },
    Ended: null,
  };

  const nextPhase = isDraft || isEnded ? null : (nextPhaseMap[currentPhaseName] ?? null);

  const handleAdvance = async () => {
    if (!nextPhase) return;
    setIsSubmitting(true);
    try {
      const res = await eventService.advancePeriod(event.id, nextPhase.id);
      toast.success(res.message || (isVie ? 'Chuyển giai đoạn thành công!' : 'Phase advanced successfully!'));
      if (onSuccess) {
        onSuccess(res.data);
      }
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : (isVie ? 'Lỗi khi chuyển giai đoạn.' : 'Failed to advance phase.');
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const phaseOrder = ['Submission', 'Judging', 'Voting', 'Ended'] as const;
  const currentIdx = currentPhaseName === 'Upcoming' ? -1 : phaseOrder.indexOf(currentPhaseName as (typeof phaseOrder)[number]);

  const periodsList = [
    {
      id: 'submission',
      phaseKey: 'Submission',
      label: isVie ? '1. Nộp bài thi (Submission)' : '1. Submission Open',
      icon: <FileText className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />,
      range: `${formatDate(event.submissionStartAt)} → ${formatDate(event.submissionEndAt)}`,
    },
    {
      id: 'judging',
      phaseKey: 'Judging',
      label: isVie ? '2. Giám khảo chấm điểm' : '2. Jury Evaluation',
      icon: <Scale className="w-4 h-4 shrink-0" style={{ color: '#B54708' }} />,
      range: `${formatDate(event.judgingStartAt)} → ${formatDate(event.judgingEndAt)}`,
    },
    {
      id: 'voting',
      phaseKey: 'Voting',
      label: isVie ? '3. Cộng đồng bình chọn' : '3. Community Voting',
      icon: <Vote className="w-4 h-4 shrink-0" style={{ color: 'var(--green)' }} />,
      range: `${formatDate(event.votingStartAt)} → ${formatDate(event.votingEndAt)}`,
    },
    {
      id: 'ended',
      phaseKey: 'Ended',
      label: isVie ? '4. Công bố & Kết thúc' : '4. Results & Ended',
      icon: <Trophy className="w-4 h-4 shrink-0" style={{ color: 'var(--muted)' }} />,
      range: `${isVie ? 'Công bố' : 'Announcement'}: ${formatDate(event.resultAnnouncementAt)}`,
    },
  ];

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/45 backdrop-blur-xs p-4 overflow-y-auto">
      <div
        className="artora-admin w-full max-w-xl rounded-2xl p-6 relative animate-in fade-in zoom-in-95 duration-200 text-left space-y-5 m-auto"
        style={{
          background: 'var(--card)',
          border: '1px solid var(--line)',
          boxShadow: '0 20px 48px rgba(16, 24, 40, 0.16)',
        }}
      >
        {/* Header */}
        <div
          className="flex items-start justify-between gap-3 pb-4"
          style={{ borderBottom: '1px solid var(--line-soft)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="p-2.5 rounded-xl shrink-0"
              style={{
                background: 'var(--accent-soft)',
                color: 'var(--accent)',
                border: '1px solid rgba(136, 34, 33, 0.18)',
              }}
            >
              <FastForward className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <StatusBadge
                  tone="b"
                  label={
                    <span className="text-[11px] font-semibold">
                      {isVie ? 'Tiến trình giai đoạn' : 'Phase progression'}
                    </span>
                  }
                />
                <StatusBadge tone={statusTone} label={statusLabel} />
              </div>
              <h3
                className="m-0 text-lg font-semibold mt-1.5 line-clamp-1"
                style={{ color: 'var(--ink)' }}
              >
                {event.title}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="btn sm"
            style={{ width: 32, height: 32, padding: 0, justifyContent: 'center' }}
            aria-label={isVie ? 'Đóng' : 'Close'}
          >
            <X size={16} />
          </button>
        </div>

        {/* Current Period Status Banner */}
        <div className="box soft flex items-center justify-between gap-3">
          <div className="space-y-1">
            <span className="text-xs font-medium block" style={{ color: 'var(--muted)' }}>
              {isVie ? 'Giai đoạn hiện tại:' : 'Current Active Phase:'}
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-base" style={{ color: 'var(--ink)' }}>
                {isVie ? countdown.phaseLabelVie : countdown.phaseLabel}
              </span>
              <span
                className="font-mono text-xs font-semibold px-2 py-0.5 rounded-md"
                style={{
                  background: 'var(--accent-soft)',
                  color: 'var(--accent)',
                  border: '1px solid rgba(136, 34, 33, 0.2)',
                }}
              >
                {isVie ? countdown.formattedVie : countdown.formatted}
              </span>
            </div>
          </div>

          <Clock className="w-5 h-5 shrink-0" style={{ color: 'var(--accent)' }} />
        </div>

        {/* Read-Only Phase Stepper */}
        <div className="space-y-2.5">
          <span className="text-xs font-semibold uppercase tracking-wide block" style={{ color: 'var(--muted)' }}>
            {isVie ? 'Lộ trình sự kiện' : 'Event Timeline'}
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {periodsList.map((p, idx) => {
              const isCompleted = isEnded || idx < currentIdx;
              const isActive = !isEnded && idx === currentIdx;
              const isNext = nextPhase?.id === p.id;
              return (
                <div
                  key={p.id}
                  className="box text-left flex flex-col justify-between gap-2"
                  style={{
                    padding: '12px',
                    background: isActive
                      ? 'var(--accent-soft)'
                      : isNext
                        ? '#FFFFFF'
                        : isCompleted
                          ? '#F9FAFB'
                          : '#FFFFFF',
                    borderColor: isActive
                      ? 'rgba(136, 34, 33, 0.35)'
                      : isNext
                        ? 'rgba(18, 183, 106, 0.4)'
                        : 'var(--line)',
                    opacity: isCompleted ? 0.78 : !isActive && !isNext ? 0.72 : 1,
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {p.icon}
                      <span className="font-semibold text-xs leading-snug" style={{ color: 'var(--ink)' }}>
                        {p.label}
                      </span>
                    </div>
                    {isCompleted ? (
                      <StatusBadge
                        tone="g"
                        label={
                          <span className="inline-flex items-center gap-1 whitespace-nowrap">
                            <CheckCircle2 size={10} />
                            {isVie ? 'Đã qua' : 'Done'}
                          </span>
                        }
                      />
                    ) : isActive ? (
                      <StatusBadge
                        tone="b"
                        label={<span className="whitespace-nowrap">{isVie ? 'Hiện tại' : 'Active'}</span>}
                      />
                    ) : isNext ? (
                      <StatusBadge
                        tone="g"
                        label={<span className="whitespace-nowrap">{isVie ? 'Kế tiếp' : 'Next'}</span>}
                      />
                    ) : null}
                  </div>
                  <div className="text-[11px] font-mono" style={{ color: 'var(--muted)' }}>
                    {p.range}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Next Phase Note & Single Incremental Action */}
        {nextPhase ? (
          <div className="space-y-3 pt-3" style={{ borderTop: '1px solid var(--line-soft)' }}>
            <div className="box soft flex items-start gap-2.5 text-xs" style={{ padding: '11px 12px' }}>
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--green)' }} />
              <p className="m-0 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                {isVie ? nextPhase.noteVie : nextPhase.note}
              </p>
            </div>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleAdvance}
              className="btn primary block"
              style={{ height: 42, justifyContent: 'center', fontSize: 13.5 }}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{isVie ? 'Đang chuyển giai đoạn…' : 'Advancing Phase…'}</span>
                </>
              ) : (
                <>
                  <FastForward className="w-4 h-4" />
                  <span>
                    {isVie
                      ? `Chuyển sang: ${nextPhase.labelVie}`
                      : `Advance to: ${nextPhase.label}`}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        ) : (
          <div className="box soft text-center text-xs" style={{ color: 'var(--muted)' }}>
            {isDraft
              ? isVie
                ? 'Sự kiện đang ở trạng thái Nháp. Hãy xuất bản trước khi chuyển giai đoạn.'
                : 'Event is in Draft. Publish it before advancing phases.'
              : isVie
                ? 'Sự kiện đã kết thúc và công bố kết quả.'
                : 'This event has already ended.'}
          </div>
        )}

        {/* Modal Footer */}
        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="btn sm"
          >
            {isVie ? 'Đóng' : 'Close'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
