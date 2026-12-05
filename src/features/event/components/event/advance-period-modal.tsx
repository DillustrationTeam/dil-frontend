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
import { normalizeEventStatus, eventStatusBadgeStyles, getEventStatusLabel } from '../../types/event.types';
import { useEventCountdown } from '../../hooks/use-event-countdown';
import { eventService } from '../../services/event.service';
import { useLanguage } from '@/context/language-context';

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
  const statusColor = eventStatusBadgeStyles[statusStr] || 'border-[#221E1A]/10 bg-[#FFFCF6] text-outline';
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
      icon: <FileText className="w-4 h-4 text-[#2F6B63]" />,
      range: `${formatDate(event.submissionStartAt)} → ${formatDate(event.submissionEndAt)}`,
    },
    {
      id: 'judging',
      phaseKey: 'Judging',
      label: isVie ? '2. Giám khảo chấm điểm' : '2. Jury Evaluation',
      icon: <Scale className="w-4 h-4 text-[#8A6A1F]" />,
      range: `${formatDate(event.judgingStartAt)} → ${formatDate(event.judgingEndAt)}`,
    },
    {
      id: 'voting',
      phaseKey: 'Voting',
      label: isVie ? '3. Cộng đồng bình chọn' : '3. Community Voting',
      icon: <Vote className="w-4 h-4 text-[#2C6A86]" />,
      range: `${formatDate(event.votingStartAt)} → ${formatDate(event.votingEndAt)}`,
    },
    {
      id: 'ended',
      phaseKey: 'Ended',
      label: isVie ? '4. Công bố & Kết thúc' : '4. Results & Ended',
      icon: <Trophy className="w-4 h-4 text-[#5F3F86]" />,
      range: `${isVie ? 'Công bố' : 'Announcement'}: ${formatDate(event.resultAnnouncementAt)}`,
    },
  ];

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-[#F0E7D8]/75 backdrop-blur-md p-4 overflow-y-auto">
      <div className="w-full max-w-xl rounded-3xl border border-[#5F3F86]/40 bg-[#FFFCF6] p-6 shadow-2xl relative animate-in fade-in zoom-in-95 duration-200 text-left space-y-5 m-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#221E1A]/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-gradient-to-br from-[#5F3F86] to-brand-periwinkle/20 border border-[#5F3F86]/40 text-[#5F3F86] shadow-[0_0_15px_rgba(168,85,247,0.2)]">
              <FastForward className="w-6 h-6 text-[#5F3F86]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono uppercase font-bold tracking-wider text-[#5F3F86] bg-[#5F3F86]/15 border border-[#5F3F86]/40 px-2 py-0.5 rounded-full">
                  {isVie ? 'TIẾN TRÌNH GIAI ĐOẠN' : 'PHASE PROGRESSION'}
                </span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusColor}`}>
                  {statusLabel}
                </span>
              </div>
              <h3 className="text-lg font-bold text-[#241F1A] font-h1 mt-1 line-clamp-1">
                {event.title}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="flex size-8 items-center justify-center rounded-xl bg-[#FFFCF6] text-[#B24A26] hover:bg-[#F0E7D8] hover:text-[#241F1A] transition cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Current Period Status Banner */}
        <div className="p-4 rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <span className="text-[11px] text-[#6E6459] font-medium block">
              {isVie ? 'Giai đoạn hiện tại:' : 'Current Active Phase:'}
            </span>
            <div className="flex items-center gap-2">
              <span className="font-h1 font-bold text-base text-[#241F1A]">
                {isVie ? countdown.phaseLabelVie : countdown.phaseLabel}
              </span>
              <span className="font-mono text-xs text-[#5F3F86] bg-[#5F3F86]/10 border border-[#5F3F86]/30 px-2 py-0.5 rounded-md">
                {isVie ? countdown.formattedVie : countdown.formatted}
              </span>
            </div>
          </div>

          <Clock className="w-5 h-5 text-[#5F3F86] animate-pulse shrink-0" />
        </div>

        {/* Read-Only Phase Stepper */}
        <div className="space-y-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#6E6459] block">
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
                  className={`p-3 rounded-2xl border text-left flex flex-col justify-between gap-1.5 ${
                    isActive
                      ? 'border-[#5F3F86]/50 bg-[#5F3F86]/10 ring-1 ring-[#5F3F86]/30'
                      : isNext
                      ? 'border-[#2F6B63]/40 bg-[#2F6B63]/5'
                      : isCompleted
                      ? 'border-[#221E1A]/10 bg-[#F0E7D8]/40 opacity-75'
                      : 'border-[#221E1A]/10 bg-[#FFFCF6] opacity-70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {p.icon}
                      <span className="font-h1 font-bold text-xs text-[#241F1A]">
                        {p.label}
                      </span>
                    </div>
                    {isCompleted ? (
                      <span className="flex items-center gap-1 text-[10px] font-bold text-[#2F6B63] bg-[#2F6B63]/15 px-1.5 py-0.5 rounded-md">
                        <CheckCircle2 size={10} />
                        {isVie ? 'Đã qua' : 'Done'}
                      </span>
                    ) : isActive ? (
                      <span className="text-[10px] font-bold text-[#5F3F86] bg-[#5F3F86]/15 px-1.5 py-0.5 rounded-md">
                        {isVie ? 'Hiện tại' : 'Active'}
                      </span>
                    ) : isNext ? (
                      <span className="text-[10px] font-bold text-[#2F6B63] bg-[#2F6B63]/15 px-1.5 py-0.5 rounded-md">
                        {isVie ? 'Kế tiếp' : 'Next'}
                      </span>
                    ) : null}
                  </div>
                  <div className="text-[10px] font-mono text-[#6E6459]">
                    {p.range}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Next Phase Note & Single Incremental Action */}
        {nextPhase ? (
          <div className="space-y-3 pt-2 border-t border-[#221E1A]/10">
            <div className="flex items-start gap-2.5 p-3 rounded-xl border border-[#2F6B63]/25 bg-[#2F6B63]/5 text-xs text-[#241F1A]">
              <ShieldCheck className="w-4 h-4 text-[#2F6B63] shrink-0 mt-0.5" />
              <p className="text-[11px] text-[#5C5349] leading-relaxed">
                {isVie ? nextPhase.noteVie : nextPhase.note}
              </p>
            </div>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleAdvance}
              className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-[#5F3F86] via-[#3B4C86] to-[#2F6B63] text-[#FFFCF6] font-bold text-sm shadow-[0_0_20px_rgba(95,63,134,0.25)] hover:brightness-110 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{isVie ? 'Đang chuyển giai đoạn...' : 'Advancing Phase...'}</span>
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
          <div className="p-3 rounded-xl border border-[#221E1A]/10 bg-[#F0E7D8]/50 text-center text-xs text-[#6E6459]">
            {isDraft
              ? (isVie ? 'Sự kiện đang ở trạng thái Nháp. Hãy xuất bản trước khi chuyển giai đoạn.' : 'Event is in Draft. Publish it before advancing phases.')
              : (isVie ? 'Sự kiện đã kết thúc và công bố kết quả.' : 'This event has already ended.')}
          </div>
        )}

        {/* Modal Footer */}
        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2 rounded-xl border border-[#221E1A]/10 text-xs font-semibold text-[#746A5F] hover:bg-[#FFFCF6] transition-all cursor-pointer disabled:opacity-50"
          >
            {isVie ? 'Đóng' : 'Close'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
