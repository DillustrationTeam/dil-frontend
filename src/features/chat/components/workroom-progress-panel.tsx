'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Activity, AlertTriangle, Bell, CalendarClock, HelpCircle, RefreshCw, ShieldAlert } from 'lucide-react';
import { formatUniformDateTime } from '@/lib/date-utils';
import { deadlineRiskService } from '../services/deadline-risk.service';
import type { DeadlineRiskDto, DeadlineRiskLevel } from '../types/deadline-risk.types';

interface WorkroomProgressPanelProps {
  commissionId: string;
  onCancelClick?: () => void;
  allApproved?: boolean;
  isCancelled?: boolean;
  totalMilestones?: number;
  approvedMilestones?: number;
  totalRevisions?: number;
}

const RISK_LEVEL_META: Record<
  DeadlineRiskLevel,
  { headline: string; label: string; cls: string; barCls: string }
> = {
  low: { headline: 'Đúng tiến độ', label: 'An toàn', cls: 'st g', barCls: '' },
  medium: { headline: 'Cần theo dõi', label: 'Trung bình', cls: 'st o', barCls: 'warn' },
  high: { headline: 'Nguy cơ trễ hạn', label: 'Rủi ro cao', cls: 'st o', barCls: 'warn' },
  critical: { headline: 'Cảnh báo trễ hạn', label: 'Nghiêm trọng', cls: 'st r', barCls: 'danger' },
};

function formatRiskDateTime(value: string | null | undefined) {
  return formatUniformDateTime(value ?? null, { fallback: 'Chưa thiết lập' });
}

function formatRemainingTime(deadlineIso: string | null | undefined): {
  label: string;
  isOverdue: boolean;
  isUrgent: boolean;
} {
  if (!deadlineIso) {
    return { label: 'Chưa đặt hạn', isOverdue: false, isUrgent: false };
  }
  const targetMs = new Date(deadlineIso).getTime();
  if (Number.isNaN(targetMs)) {
    return { label: 'Chưa đặt hạn', isOverdue: false, isUrgent: false };
  }
  const diffMs = targetMs - Date.now();
  const absHours = Math.round(Math.abs(diffMs) / (1000 * 60 * 60));
  const absDays = Math.ceil(Math.abs(diffMs) / (1000 * 60 * 60 * 24));
  if (diffMs < 0) {
    const overText = absHours < 48 ? `Quá hạn ${Math.max(1, absHours)} giờ` : `Quá hạn ${absDays} ngày`;
    return { label: overText, isOverdue: true, isUrgent: true };
  }
  if (absHours <= 48) {
    return { label: `Còn ${Math.max(1, absHours)} giờ`, isOverdue: false, isUrgent: true };
  }
  return { label: `Còn ${absDays} ngày`, isOverdue: false, isUrgent: absDays <= 3 };
}

function computeFactorBreakdown(
  deadlineIso: string | null | undefined,
  totalMilestones: number,
  unfinishedMilestones: number,
  totalRevisions: number,
): { timePts: number; milestonePts: number; revisionPts: number; lagPts: number } {
  if (!deadlineIso) {
    return { timePts: 10, milestonePts: 0, revisionPts: 0, lagPts: 0 };
  }
  const targetMs = new Date(deadlineIso).getTime();
  if (Number.isNaN(targetMs)) {
    return { timePts: 10, milestonePts: 0, revisionPts: 0, lagPts: 0 };
  }
  const daysLeft = (targetMs - Date.now()) / (1000 * 60 * 60 * 24);
  const timePts =
    daysLeft <= 0 ? 65 : daysLeft <= 1 ? 55 : daysLeft <= 3 ? 42 : daysLeft <= 7 ? 28 : daysLeft <= 14 ? 18 : 8;
  const milestonePts = Math.min(unfinishedMilestones * 4, 20);
  const revisionPts = Math.min(totalRevisions * 3, 20);
  const completedRatio = totalMilestones > 0 ? (totalMilestones - unfinishedMilestones) / totalMilestones : 1;
  const lagPts = totalMilestones > 0 && daysLeft <= 7 && completedRatio < 0.5 ? 10 : 0;
  return { timePts, milestonePts, revisionPts, lagPts };
}

export function WorkroomProgressPanel({
  commissionId,
  onCancelClick,
  allApproved = false,
  isCancelled = false,
  totalMilestones = 1,
  approvedMilestones,
  totalRevisions = 0,
}: WorkroomProgressPanelProps) {
  const [risk, setRisk] = useState<DeadlineRiskDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [predicting, setPredicting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCriteriaNote, setShowCriteriaNote] = useState(false);

  const loadRisk = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const data = await deadlineRiskService.get(commissionId, signal);
        if (signal?.aborted) return;
        setRisk(data);
        setError(null);
      } catch (err: unknown) {
        if (signal?.aborted) return;
        setRisk(null);
        setError(err instanceof Error ? err.message : 'Không tải được dữ liệu tiến độ.');
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [commissionId],
  );

  const retry = useCallback(() => {
    setLoading(true);
    setError(null);
    void loadRisk();
  }, [loadRisk]);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      await Promise.resolve();
      if (controller.signal.aborted) return;
      await loadRisk(controller.signal);
    })();
    return () => controller.abort();
  }, [loadRisk]);

  const handlePredict = async () => {
    try {
      setPredicting(true);
      setError(null);
      const updated = await deadlineRiskService.predict(commissionId);
      setRisk(updated);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Không thể chạy AI chấm rủi ro.');
    } finally {
      setPredicting(false);
    }
  };

  const rawScore = risk?.riskScore ?? 0;
  const normalizedScore =
    rawScore > 0 && rawScore <= 1 && (risk?.riskLevel === 'high' || risk?.riskLevel === 'critical')
      ? rawScore * 100
      : rawScore;
  const scorePct = risk ? Math.min(100, Math.max(0, Math.round(normalizedScore))) : 0;
  const meta = risk ? RISK_LEVEL_META[risk.riskLevel] ?? RISK_LEVEL_META.low : RISK_LEVEL_META.low;
  const isDangerScore = risk?.riskLevel === 'high' || risk?.riskLevel === 'critical';
  const safeTotal = Math.max(1, totalMilestones);
  const currentStageClamped = risk ? Math.min(risk.currentStage, safeTotal) : 0;
  const doneCount = approvedMilestones ?? Math.max(0, currentStageClamped - 1);
  const remainingCount = Math.max(0, safeTotal - doneCount);
  const remainingTime = formatRemainingTime(risk?.deadline);
  const factors = computeFactorBreakdown(risk?.deadline, safeTotal, remainingCount, totalRevisions);

  const ringColor =
    risk?.riskLevel === 'critical'
      ? '#B42318'
      : risk?.riskLevel === 'high' || risk?.riskLevel === 'medium'
        ? '#B54708'
        : '#067647';
  const ringRadius = 26;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - scorePct / 100);

  return (
    <div className="box soft">
      {/* Visual Header: SVG Ring Gauge + Milestone Dots + Countdown Pill */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3.5 min-w-0">
          {/* SVG Donut Gauge */}
          <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
            <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
              <circle cx="32" cy="32" r={ringRadius} fill="none" stroke="#E7E9EE" strokeWidth="6" />
              <circle
                cx="32"
                cy="32"
                r={ringRadius}
                fill="none"
                stroke={risk ? ringColor : '#D0D5DD'}
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={risk ? ringOffset : ringCircumference}
                className="transition-all duration-300"
              />
            </svg>
            <span className="absolute text-xs font-bold tnum text-[#0B0D12]">
              {risk ? `${scorePct}%` : '—'}
            </span>
          </div>

          <div className="min-w-0 space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <Activity className="ico xs text-[#5C6578]" />
              <h4 className="pred-big" style={{ margin: 0 }}>
                {loading ? 'Đang tải...' : risk ? meta.headline : 'Chưa chấm'}
              </h4>
              {risk && <span className={meta.cls}>{meta.label}</span>}
            </div>

            {/* Visual Milestone Dots + Countdown */}
            <div className="flex items-center gap-3 flex-wrap text-xs text-[#475467]">
              <span className="inline-flex items-center gap-1" title="Tiến độ cột mốc">
                {Array.from({ length: safeTotal }).map((_, idx) => {
                  const isDone = idx < doneCount;
                  const isCurrent = !allApproved && idx === doneCount;
                  return (
                    <span
                      key={idx}
                      className={`inline-block w-2.5 h-2.5 rounded-full border ${
                        isDone
                          ? 'bg-[#067647] border-[#067647]'
                          : isCurrent
                            ? 'bg-[#882221] border-[#882221]'
                            : 'bg-white border-[#D0D5DD]'
                      }`}
                    />
                  );
                })}
                <b className="ml-1 text-[#0B0D12] tnum">
                  {doneCount}/{safeTotal}
                </b>
              </span>

              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-[#E7E9EE] text-[11px] font-semibold text-[#0B0D12]">
                <CalendarClock className="w-3 h-3 text-[#5C6578]" />
                {remainingTime.label}
              </span>

              {risk?.deadline && (
                <span className="text-[11px] text-[#5C6578]">{formatRiskDateTime(risk.deadline)}</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Visual Breakdown Bars: how the risk % is computed */}
      {risk && !allApproved && !isCancelled && (
        <div className="grid grid-cols-3 gap-2 my-3">
          <div className="rounded-lg border border-[#E7E9EE] bg-white px-2.5 py-2">
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="text-[#5C6578]">Hạn chót</span>
              <b className="tnum text-[#0B0D12]">+{factors.timePts}đ</b>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#F2F4F7] overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.min(100, Math.round((factors.timePts / 65) * 100))}%`,
                  backgroundColor: factors.timePts >= 42 ? '#B42318' : factors.timePts >= 28 ? '#B54708' : '#067647',
                }}
              />
            </div>
          </div>

          <div className="rounded-lg border border-[#E7E9EE] bg-white px-2.5 py-2">
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="text-[#5C6578]">Mốc còn ({remainingCount})</span>
              <b className="tnum text-[#0B0D12]">+{factors.milestonePts}đ</b>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#F2F4F7] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#882221]"
                style={{ width: `${Math.min(100, Math.round((factors.milestonePts / 20) * 100))}%` }}
              />
            </div>
          </div>

          <div className="rounded-lg border border-[#E7E9EE] bg-white px-2.5 py-2">
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="text-[#5C6578]">Sửa ({totalRevisions})</span>
              <b className="tnum text-[#0B0D12]">+{factors.revisionPts}đ</b>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#F2F4F7] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#B54708]"
                style={{ width: `${Math.min(100, Math.round((factors.revisionPts / 20) * 100))}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="alert-card err" style={{ marginBottom: 10 }}>
          <div className="alert-head">
            <AlertTriangle className="ico sm" />
            <b>Không đọc được đánh giá tự động</b>
            <button type="button" className="btn xs" onClick={retry}>
              Thử lại
            </button>
          </div>
          <div style={{ marginTop: 3 }}>{error}</div>
        </div>
      )}

      {risk && risk.reminders.length > 0 && (
        <div style={{ marginTop: 10, paddingTop: 9, borderTop: '1px solid var(--line-soft)' }}>
          <div
            style={{
              fontSize: 11.5,
              fontWeight: 600,
              color: 'var(--muted)',
              marginBottom: 6,
              display: 'flex',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <CalendarClock className="ico xs" />
            Lịch nhắc hạn tự động ({risk.reminders.length})
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {risk.reminders.slice(0, 3).map((r) => (
              <div
                key={r.deadlineReminderId}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  fontSize: 11.5,
                  padding: '5px 8px',
                  borderRadius: 7,
                  background: '#FFFFFF',
                  border: '1px solid var(--line-soft)',
                }}
              >
                <span style={{ color: 'var(--ink-2)' }}>
                  {formatRiskDateTime(r.remindAt)} · {r.channel}
                </span>
                <span className={r.sentAt ? 'st g' : 'st n'}>{r.sentAt ? 'Đã gửi' : 'Đang chờ'}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {showCriteriaNote && (
        <div className="mb-3 rounded-lg border border-[#E7E9EE] bg-white p-3 text-xs text-[#475467] space-y-1.5">
          <p className="font-bold text-[#0B0D12]">Điểm càng thấp = tiến độ càng an toàn</p>
          <p>• <b>Càng gần hạn chót</b> (hoặc quá hạn), điểm rủi ro càng cao. Đơn chưa đặt hạn mặc định ở mức nền 10%.</p>
          <p>• <b>Càng nhiều mốc chưa xong</b> hoặc <b>phải sửa nhiều lần</b>, điểm càng tăng thêm.</p>
          <p className="pt-1 text-[11px] text-[#5C6578]">
            Ngưỡng: <span className="text-[#067647] font-semibold">0–34% An toàn</span> ·{' '}
            <span className="text-[#B54708] font-semibold">35–59% Cần chú ý</span> ·{' '}
            <span className="text-[#B42318] font-semibold">60%+ Nguy cơ trễ</span>
          </p>
        </div>
      )}

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexWrap: 'wrap',
          marginTop: 11,
        }}
      >
        <div className="flex items-center gap-2 flex-wrap">
          <button type="button" className="btn sm" onClick={handlePredict} disabled={predicting}>
            <RefreshCw className={`ico xs ${predicting ? 'animate-spin' : ''}`} />
            {predicting ? 'Đang đánh giá...' : 'Chấm lại bằng AI'}
          </button>
          <button
            type="button"
            className={`btn sm ${showCriteriaNote ? 'primary' : ''}`}
            onClick={() => setShowCriteriaNote((v) => !v)}
          >
            <HelpCircle className="ico xs" />
            Tiêu chí chấm
          </button>
        </div>

        {!allApproved && !isCancelled && onCancelClick && (
          <button type="button" className="btn sm danger" onClick={onCancelClick}>
            <ShieldAlert className="ico xs" />
            Yêu cầu hủy đơn
          </button>
        )}
      </div>
    </div>
  );
}
