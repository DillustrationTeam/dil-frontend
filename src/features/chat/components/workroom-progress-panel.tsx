'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Activity, AlertTriangle, Bell, CalendarClock, RefreshCw, ShieldAlert } from 'lucide-react';
import { formatUniformDateTime } from '@/lib/date-utils';
import { deadlineRiskService } from '../services/deadline-risk.service';
import type { DeadlineRiskDto, DeadlineRiskLevel } from '../types/deadline-risk.types';

interface WorkroomProgressPanelProps {
  commissionId: string;
  onCancelClick?: () => void;
  allApproved?: boolean;
  isCancelled?: boolean;
  totalMilestones?: number;
}

const RISK_LEVEL_META: Record<DeadlineRiskLevel, { label: string; cls: string; barCls: string }> = {
  low: { label: 'An toàn', cls: 'st g', barCls: '' },
  medium: { label: 'Trung bình', cls: 'st o', barCls: 'warn' },
  high: { label: 'Cao', cls: 'st o', barCls: 'warn' },
  critical: { label: 'Nghiêm trọng', cls: 'st r', barCls: 'danger' },
};

function formatRiskDateTime(value: string | null | undefined) {
  return formatUniformDateTime(value ?? null, { fallback: 'Chưa thiết lập' });
}

export function WorkroomProgressPanel({
  commissionId,
  onCancelClick,
  allApproved = false,
  isCancelled = false,
  totalMilestones = 1,
}: WorkroomProgressPanelProps) {
  const [risk, setRisk] = useState<DeadlineRiskDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [predicting, setPredicting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const scorePct = risk ? Math.min(100, Math.max(0, Math.round(risk.riskScore * 100))) : 0;
  const meta = risk ? RISK_LEVEL_META[risk.riskLevel] ?? RISK_LEVEL_META.low : RISK_LEVEL_META.low;
  const isDangerScore = risk?.riskLevel === 'high' || risk?.riskLevel === 'critical';
  const safeTotal = Math.max(1, totalMilestones);

  return (
    <div className="box soft">
      <div className="pred-top">
        <div>
          <p className="pred-sub" style={{ marginTop: 0, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Activity className="ico xs" />
            Dự báo tiến độ AI (Deadline Risk)
          </p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
            <h4 className="pred-big">
              {loading ? 'Đang tải...' : risk ? meta.label : 'Chưa chấm rủi ro'}
            </h4>
            {risk && <span className={meta.cls}>{meta.label}</span>}
          </div>
        </div>

        <div className={`pred-score ${isDangerScore ? 'danger' : ''}`}>
          <b className="tnum">{risk ? `${scorePct}%` : '—'}</b>
          <small>Mức rủi ro trễ hạn</small>
        </div>
      </div>

      <div className="pred-bar" role="progressbar" aria-valuenow={scorePct} aria-valuemin={0} aria-valuemax={100}>
        <i className={meta.barCls} style={{ width: `${risk ? Math.max(4, scorePct) : 0}%` }} />
      </div>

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

      <div className="pred-meta">
        <div>
          <span>Hạn chót: </span>
          <strong style={{ color: 'var(--ink)' }}>{formatRiskDateTime(risk?.deadline)}</strong>
        </div>
        <div>
          <span>Giai đoạn hiện tại: </span>
          <strong className="tnum" style={{ color: 'var(--ink)' }}>
            {risk ? `${Math.min(risk.currentStage, safeTotal)}/${safeTotal}` : `0/${safeTotal}`}
          </strong>
        </div>
        <div>
          <span>Lần chấm gần nhất: </span>
          <strong style={{ color: 'var(--ink)' }}>{formatRiskDateTime(risk?.predictedAt)}</strong>
        </div>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <Bell className="ico xs" />
          <span>Nhắc tiếp theo: </span>
          <strong style={{ color: 'var(--ink)' }}>{formatRiskDateTime(risk?.nextRemindAt)}</strong>
        </div>
      </div>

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
        <button type="button" className="btn sm" onClick={handlePredict} disabled={predicting}>
          <RefreshCw className={`ico xs ${predicting ? 'animate-spin' : ''}`} />
          {predicting ? 'Đang đánh giá...' : 'Chấm lại bằng AI'}
        </button>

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
