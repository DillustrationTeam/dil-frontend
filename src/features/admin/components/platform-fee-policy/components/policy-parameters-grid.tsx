'use client';

import React from 'react';
import { useLanguage } from '@/context/language-context';

interface PolicyParametersGridProps {
  milestoneDays: number;
  revisionLimit: number;
  presignedUrlMinutes: number;
  aiSketchLimit: number;
  onMilestoneDaysChange: (value: number) => void;
  onRevisionLimitChange: (value: number) => void;
  onPresignedUrlMinutesChange: (value: number) => void;
  onAiSketchLimitChange: (value: number) => void;
}

export function PolicyParametersGrid({
  milestoneDays,
  revisionLimit,
  presignedUrlMinutes,
  aiSketchLimit,
  onMilestoneDaysChange,
  onRevisionLimitChange,
  onPresignedUrlMinutesChange,
  onAiSketchLimitChange,
}: PolicyParametersGridProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  const milestoneTimelineOptions = [
    { value: 3, label: isVie ? '3 ngày (Rất nhanh)' : '3 days (Accelerated)' },
    { value: 5, label: isVie ? '5 ngày (Nhanh)' : '5 days (Fast)' },
    { value: 7, label: isVie ? '7 ngày (Mặc định)' : '7 days (Default)' },
    { value: 10, label: isVie ? '10 ngày (Tiêu chuẩn)' : '10 days (Standard)' },
    { value: 14, label: isVie ? '14 ngày (Mở rộng)' : '14 days (Extended)' },
  ];

  const presignedUrlOptions = [
    { value: 5, label: isVie ? '5 phút (DRM nghiêm ngặt)' : '5 minutes (Strict DRM)' },
    { value: 15, label: isVie ? '15 phút (Mặc định)' : '15 minutes (Default)' },
    { value: 30, label: isVie ? '30 phút' : '30 minutes' },
    { value: 60, label: isVie ? '60 phút (Tiêu chuẩn)' : '60 minutes (Standard)' },
    { value: 120, label: isVie ? '120 phút (Phiên dài)' : '120 minutes (Long session)' },
  ];

  return (
    <section className="card panel">
      <h3>{isVie ? 'Chính sách vận hành & bảo vệ' : 'Operational & Protection Policies'}</h3>
      <p className="muted" style={{ marginBottom: 14 }}>
        {isVie
          ? 'Thời hạn tự động giải ngân, giới hạn chỉnh sửa và bảo mật tệp bàn giao'
          : 'Auto-release timelines, revision limits, and deliverable link security'}
      </p>

      <div className="form" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="frow">
          <div className="field">
            <label htmlFor="auto-approval-timeline">
              {isVie ? 'Tự động duyệt giai đoạn' : 'Milestone Auto-Approval'}
            </label>
            <select
              id="auto-approval-timeline"
              className="inp"
              value={milestoneDays}
              onChange={(e) => onMilestoneDaysChange(parseInt(e.target.value, 10))}
            >
              {milestoneTimelineOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <span className="hint">
              {isVie
                ? 'Tự giải ngân ký quỹ nếu khách không phản hồi sau bàn giao.'
                : 'Auto-releases escrow if the client is inactive after delivery.'}
            </span>
          </div>

          <div className="field">
            <label htmlFor="presigned-url-expiration">
              {isVie ? 'Hạn liên kết tải an toàn' : 'Presigned URL Expiry'}
            </label>
            <select
              id="presigned-url-expiration"
              className="inp"
              value={presignedUrlMinutes}
              onChange={(e) => onPresignedUrlMinutesChange(parseInt(e.target.value, 10))}
            >
              {presignedUrlOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <span className="hint">
              {isVie
                ? 'Thời hạn hiệu lực liên kết tải tệp gốc chất lượng cao.'
                : 'Expiration window for temporary high-res download links.'}
            </span>
          </div>
        </div>

        <div className="frow">
          <div className="field">
            <label htmlFor="revision-limit-input">
              {isVie ? 'Chỉnh sửa miễn phí mặc định' : 'Default Free Revisions'}
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                className="btn"
                onClick={() => revisionLimit > 0 && onRevisionLimitChange(revisionLimit - 1)}
                disabled={revisionLimit <= 0}
              >
                −
              </button>
              <input
                id="revision-limit-input"
                type="number"
                min="0"
                max="20"
                className="inp"
                style={{ textAlign: 'center' }}
                value={revisionLimit}
                onChange={(e) =>
                  onRevisionLimitChange(
                    Math.max(0, Math.min(20, parseInt(e.target.value, 10) || 0)),
                  )
                }
              />
              <button
                type="button"
                className="btn"
                onClick={() => revisionLimit < 20 && onRevisionLimitChange(revisionLimit + 1)}
                disabled={revisionLimit >= 20}
              >
                +
              </button>
            </div>
            <span className="hint">
              {isVie
                ? 'Số lần chỉnh sửa miễn phí cho mỗi giai đoạn (0–20).'
                : 'Included free revisions per milestone (0–20).'}
            </span>
          </div>

          <div className="field">
            <label htmlFor="ai-sketch-limit-input">
              {isVie ? 'Giới hạn sketch AI (mỗi 24 giờ)' : 'AI Sketch Limit (per 24h)'}
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                className="btn"
                onClick={() => aiSketchLimit > 1 && onAiSketchLimitChange(aiSketchLimit - 1)}
                disabled={aiSketchLimit <= 1}
              >
                −
              </button>
              <input
                id="ai-sketch-limit-input"
                type="number"
                min="1"
                max="10"
                className="inp"
                style={{ textAlign: 'center' }}
                value={aiSketchLimit}
                onChange={(e) =>
                  onAiSketchLimitChange(
                    Math.max(1, Math.min(10, parseInt(e.target.value, 10) || 1)),
                  )
                }
              />
              <button
                type="button"
                className="btn"
                onClick={() => aiSketchLimit < 10 && onAiSketchLimitChange(aiSketchLimit + 1)}
                disabled={aiSketchLimit >= 10}
              >
                +
              </button>
            </div>
            <span className="hint">
              {isVie
                ? 'Số lượt sinh ảnh AI phác thảo mỗi cặp (khách, creator) / 24h.'
                : 'Generations allowed per (client, creator) pair per 24 hours.'}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
