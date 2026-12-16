'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { createPortal } from 'react-dom';
import {
  ShieldAlert,
  X,
  ExternalLink,
  CheckCircle2,
  XCircle,
  Maximize2,
  Scale,
  FileText,
} from 'lucide-react';
import { useLanguage } from '@/context/language-context';
import { formatUniformDateTime } from '@/lib/date-utils';
import type { SubmissionDisputeDto } from '@/features/admin/types/dispute-arbitration.types';
import { StatusBadge } from '@/features/admin/components/shared';
import { formatDisputeCategory } from './dispute-queue-table';
import {
  getDisputeSource,
  getDisputeSourceLabel,
  isScoreRelatedDispute,
} from '../../../utils/dispute-source';

interface DisputeInspectionPanelProps {
  dispute: SubmissionDisputeDto | null;
  isLoading: boolean;
  isSubmitting: boolean;
  onExecuteRuling: (
    disputeId: string,
    resolution: 'Dismiss' | 'Disqualify' | 'RequestReEvaluation',
    note: string
  ) => Promise<void>;
  onClose?: () => void;
}

export function DisputeInspectionPanel({
  dispute,
  isLoading,
  isSubmitting,
  onExecuteRuling,
  onClose,
}: DisputeInspectionPanelProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [selectedResolution, setSelectedResolution] = useState<
    'Dismiss' | 'Disqualify' | 'RequestReEvaluation'
  >('Dismiss');
  const [moderatorNote, setModeratorNote] = useState(
    isVie
      ? 'Dựa trên dữ liệu đối chiếu, thông tin tệp và phản hồi từ ban giám khảo, hội đồng xác nhận phán quyết chính thức.'
      : 'Based on cross-referenced telemetry data, metadata inspection, and jury feedback, the committee confirms the official ruling.'
  );

  if (isLoading && !dispute) {
    return (
      <div className="py-12 flex flex-col items-center justify-center text-center space-y-2">
        <div
          className="w-7 h-7 border-2 border-t-transparent rounded-full animate-spin"
          style={{ borderColor: 'var(--accent)', borderTopColor: 'transparent' }}
        />
        <p className="font-semibold text-sm m-0" style={{ color: 'var(--ink)' }}>
          {isVie ? 'Đang tải hồ sơ tranh chấp…' : 'Loading Dispute Dossier…'}
        </p>
      </div>
    );
  }

  if (!dispute) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onExecuteRuling(dispute.id, selectedResolution, moderatorNote);
  };

  const source = getDisputeSource({
    id: dispute.id,
    submissionId: dispute.submissionId,
    category: dispute.category,
    reason: dispute.reason,
    source: dispute.source,
  });

  const isResolved = dispute.status === 'Resolved' || dispute.status === 'Rejected';
  const effectiveResolution = dispute.resolution || selectedResolution;
  const isScoreRelatedCase = isScoreRelatedDispute({
    id: dispute.id,
    submissionId: dispute.submissionId,
    category: dispute.category,
    reason: dispute.reason,
    source: dispute.source,
  });

  const evidenceList =
    dispute.evidenceUrlList && dispute.evidenceUrlList.length > 0
      ? dispute.evidenceUrlList
      : dispute.evidenceUrls
      ? [dispute.evidenceUrls]
      : [];

  const isImage = (url: string) =>
    /\.(jpg|jpeg|png|webp|gif|svg|avif)(\?.*)?$/i.test(url) ||
    url.includes('images.unsplash.com') ||
    url.includes('cloudinary') ||
    url.includes('imgur') ||
    url.startsWith('data:image') ||
    url.startsWith('blob:');

  const imageEvidence = evidenceList.filter(isImage);
  const otherEvidence = evidenceList.filter((url) => !isImage(url));

  return (
    <div className="space-y-5">
      {/* Section 1: Artwork Preview & Dispute Details */}
      <div className="sec">
        <div className="flex items-center justify-between mb-3" style={{ gap: 8, flexWrap: 'wrap' }}>
          <h4 className="m-0">{isVie ? 'Bằng chứng tác phẩm dự thi' : 'Contest Artwork Evidence'}</h4>
          <div className="flex items-center gap-1.5 flex-wrap">
            {dispute.category && <StatusBadge tone="b" label={formatDisputeCategory(dispute.category)} />}
            <StatusBadge tone="n" label={getDisputeSourceLabel(source, isVie)} />
            <StatusBadge
              tone={dispute.priority === 'High' ? 'r' : 'o'}
              label={
                dispute.priority === 'High'
                  ? isVie
                    ? 'Ưu tiên cao'
                    : 'High Priority'
                  : isVie
                  ? 'Ưu tiên thường'
                  : `${dispute.priority} Priority`
              }
            />
          </div>
        </div>

        {/* Artwork Image Container */}
        <div
          className="relative aspect-video w-full rounded-xl overflow-hidden group mb-3"
          style={{ border: '1px solid var(--line)', background: 'var(--bg)' }}
        >
          {dispute.artworkImageUrl ? (
            <>
              <Image
                src={dispute.artworkImageUrl}
                alt={dispute.submissionTitle || 'Artwork'}
                fill
                unoptimized
                sizes="640px"
                className="object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <button
                type="button"
                onClick={() => setPreviewImageUrl(dispute.artworkImageUrl || null)}
                className="btn sm opacity-0 group-hover:opacity-100 transition-opacity"
                style={{ position: 'absolute', bottom: 10, right: 10 }}
              >
                <Maximize2 size={13} />
                <span>{isVie ? 'Xem ảnh gốc' : 'View Fullsize'}</span>
              </button>
            </>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2" style={{ color: 'var(--muted)' }}>
              <FileText size={30} />
              <span className="text-xs">{isVie ? 'Không có hình ảnh bài thi' : 'No artwork image available'}</span>
            </div>
          )}
        </div>

        {/* Submission & Event Info */}
        <div className="box soft">
          <div className="kv">
            <span>{isVie ? 'Tên bài thi' : 'Submission Title'}</span>
            <strong>{dispute.submissionTitle || (isVie ? 'Chưa đặt tên' : 'Untitled Artwork')}</strong>
          </div>
          <div className="kv">
            <span>{isVie ? 'Cuộc thi' : 'Target Contest'}</span>
            <strong>{dispute.eventTitle || (isVie ? 'Cuộc thi' : 'Contest Event')}</strong>
          </div>
          <div className="kv">
            <span>{isVie ? 'Người báo cáo' : 'Reported By'}</span>
            <strong>{dispute.raisedByName || (isVie ? 'Thí sinh' : 'Participant')}</strong>
          </div>
        </div>
      </div>

      {/* Section 1b: Reported Violation Rationale */}
      <div className="sec">
        <h4>{isVie ? 'Lý do khiếu nại' : 'Claim Justification'}</h4>
        <div
          className="box soft"
          style={{
            fontSize: 13.5,
            lineHeight: 1.6,
            color: 'var(--ink)',
            whiteSpace: 'pre-wrap',
          }}
        >
          {dispute.reason}
        </div>

        {/* Attached Evidence Gallery & References */}
        {evidenceList.length > 0 && (
          <div className="space-y-2.5 mt-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>
                {isVie ? 'Bằng chứng đính kèm' : 'Attached Evidence'}
              </span>
              <span className="text-xs" style={{ color: 'var(--muted)' }}>
                {evidenceList.length} {isVie ? 'mục' : `item${evidenceList.length > 1 ? 's' : ''}`}
              </span>
            </div>

            {imageEvidence.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {imageEvidence.map((url, idx) => (
                  <div
                    key={idx}
                    onClick={() => setPreviewImageUrl(url)}
                    className="group relative aspect-video rounded-xl overflow-hidden cursor-pointer transition-all"
                    style={{ border: '1px solid var(--line)', background: 'var(--bg)' }}
                    title={isVie ? 'Bấm để phóng to bằng chứng' : 'Click to view fullsize evidence'}
                  >
                    <Image
                      src={url}
                      alt={`Evidence reference ${idx + 1}`}
                      fill
                      unoptimized
                      sizes="200px"
                      className="object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                ))}
              </div>
            )}

            {otherEvidence.length > 0 && (
              <div className="flex flex-col gap-1.5">
                {otherEvidence.map((url: string, idx: number) => (
                  <a
                    key={idx}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="box soft flex items-center justify-between text-xs hover:opacity-80 transition-opacity"
                    style={{ color: 'var(--accent)', padding: '8px 10px' }}
                  >
                    <span className="truncate pr-2 text-xs">{url}</span>
                    <ExternalLink size={13} className="shrink-0" />
                  </a>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Section 2: Moderator Ruling Form */}
      <div className="sec">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-center justify-between" style={{ gap: 8 }}>
            <h4 className="m-0">{isVie ? 'Phán quyết trọng tài' : 'Arbitration Judgment'}</h4>
            {isResolved && (
              <StatusBadge
                tone={dispute.status === 'Rejected' ? 'n' : 'g'}
                label={
                  dispute.resolution === 'Dismiss'
                    ? isVie
                      ? 'Bác bỏ (Từ chối báo cáo)'
                      : 'Dismissed (Report Rejected)'
                    : dispute.resolution === 'Disqualify'
                    ? isVie
                      ? 'Loại bài thi'
                      : 'Disqualified (Ruling Applied)'
                    : dispute.resolution === 'RequestReEvaluation'
                    ? isVie
                      ? 'Yêu cầu chấm lại'
                      : 'Re-evaluation Requested'
                    : `${dispute.status} · ${dispute.resolution || 'Concluded'}`
                }
              />
            )}
          </div>

          {/* Already Resolved Notice Banner */}
          {isResolved && (
            <div className="box soft text-xs space-y-1.5">
              <div className="flex items-center gap-2 font-semibold">
                {dispute.status === 'Rejected' ? (
                  <>
                    <XCircle size={15} style={{ color: 'var(--muted)', flexShrink: 0 }} />
                    <span style={{ color: 'var(--ink)' }}>
                      {isVie ? 'Tranh chấp đã bị bác bỏ (Từ chối báo cáo)' : 'Dispute Dismissed (Report Rejected)'}
                    </span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={15} style={{ color: 'var(--green)', flexShrink: 0 }} />
                    <span style={{ color: 'var(--green)' }}>
                      {isVie ? `Đã chấp thuận tranh chấp: ${dispute.resolution || 'Đã giải quyết'}` : `Dispute Upheld: ${dispute.resolution || 'Resolved'}`}
                    </span>
                  </>
                )}
              </div>
              {dispute.note && (
                <p className="text-xs leading-relaxed pl-6 mb-0" style={{ color: 'var(--ink)' }}>
                  <strong>{isVie ? 'Ghi chú chính thức:' : 'Official Note:'}</strong> {dispute.note}
                </p>
              )}
              {dispute.resolvedAt && (
                <p className="text-[11px] pl-6 mb-0" style={{ color: 'var(--muted)' }}>
                  {isVie ? 'Giải quyết lúc' : 'Resolved on'} {formatUniformDateTime(dispute.resolvedAt)}
                </p>
              )}
            </div>
          )}

          {/* Ruling Actions Grid */}
          <div
            className={`grid grid-cols-1 gap-2.5 sm:grid-cols-3 ${
              isScoreRelatedCase ? 'sm:grid-cols-2' : ''
            } ${isResolved ? 'pointer-events-none opacity-75' : ''}`}
          >
            {/* Option 1: Dismiss Appeal */}
            <button
              type="button"
              disabled={isResolved}
              onClick={() => !isResolved && setSelectedResolution('Dismiss')}
              className="box text-left transition-all flex flex-col justify-between gap-1.5 cursor-pointer"
              style={{
                borderColor: effectiveResolution === 'Dismiss' ? 'var(--green)' : 'var(--line)',
                background: effectiveResolution === 'Dismiss' ? 'var(--green-soft)' : 'var(--card)',
              }}
            >
              <div className="flex items-center justify-between w-full">
                <span className="font-semibold text-xs" style={{ color: 'var(--green)' }}>
                  {isVie ? 'Bác bỏ khiếu nại' : 'Dismiss Appeal'}
                </span>
                <CheckCircle2 size={15} style={{ color: 'var(--green)' }} />
              </div>
              <p className="text-[11px] mb-0" style={{ color: 'var(--muted)', lineHeight: 1.4 }}>
                {isVie ? 'Từ chối báo cáo và giữ nguyên tư cách bài dự thi.' : 'Reject the report and retain submission eligibility.'}
              </p>
            </button>

            {/* Option 2: Disqualify Artwork */}
            {!isScoreRelatedCase && (
              <button
                type="button"
                disabled={isResolved}
                onClick={() => !isResolved && setSelectedResolution('Disqualify')}
                className="box text-left transition-all flex flex-col justify-between gap-1.5 cursor-pointer"
                style={{
                  borderColor: effectiveResolution === 'Disqualify' ? 'var(--red)' : 'var(--line)',
                  background: effectiveResolution === 'Disqualify' ? 'var(--red-soft)' : 'var(--card)',
                }}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="font-semibold text-xs" style={{ color: 'var(--red)' }}>
                    {isVie ? 'Loại bài thi' : 'Disqualify Artwork'}
                  </span>
                  <XCircle size={15} style={{ color: 'var(--red)' }} />
                </div>
                <p className="text-[11px] mb-0" style={{ color: 'var(--muted)', lineHeight: 1.4 }}>
                  {isVie ? 'Hủy bỏ tư cách bài thi do vi phạm thể lệ đã xác minh.' : 'Strip submission eligibility for verified rules violation.'}
                </p>
              </button>
            )}

            {/* Option 3: Request Panel Re-evaluation */}
            <button
              type="button"
              disabled={isResolved}
              onClick={() => !isResolved && setSelectedResolution('RequestReEvaluation')}
              className="box text-left transition-all flex flex-col justify-between gap-1.5 cursor-pointer"
              style={{
                borderColor: effectiveResolution === 'RequestReEvaluation' ? 'var(--accent)' : 'var(--line)',
                background: effectiveResolution === 'RequestReEvaluation' ? 'var(--accent-soft)' : 'var(--card)',
              }}
            >
              <div className="flex items-center justify-between w-full">
                <span className="font-semibold text-xs" style={{ color: 'var(--accent)' }}>
                  {isVie ? 'Yêu cầu chấm lại' : 'Request Re-evaluation'}
                </span>
                <Scale size={15} style={{ color: 'var(--accent)' }} />
              </div>
              <p className="text-[11px] mb-0" style={{ color: 'var(--muted)', lineHeight: 1.4 }}>
                {isVie ? 'Yêu cầu Ban giám khảo mở bảng điểm và đánh giá lại.' : 'Instruct Jury Panel to unlock scoresheet & re-evaluate.'}
              </p>
            </button>
          </div>

          {/* Decision Notes Textarea */}
          <div className="field" style={{ marginBottom: 0 }}>
            <label>
              {isVie ? 'Căn cứ phán quyết & Ghi chú kiểm toán' : 'Ruling Rationale & Audit Evidence Notes'}
            </label>
            <textarea
              rows={4}
              disabled={isResolved}
              value={isResolved ? dispute.note || '' : moderatorNote}
              onChange={(e) => setModeratorNote(e.target.value)}
              placeholder={isVie ? 'Nhập kết quả xác minh, trích dẫn thể lệ và giải trình chính thức…' : 'Enter verified findings, citation of rules, and official justification…'}
              className="inp"
              style={{ width: '100%', height: 'auto', padding: '10px 12px', resize: 'vertical' }}
              required={!isResolved}
            />
          </div>

          {/* Audit Compliance Disclaimer */}
          <div className="box soft flex items-start gap-2.5 text-xs" style={{ color: 'var(--muted)' }}>
            <ShieldAlert size={15} style={{ color: 'var(--accent)', flexShrink: 0, marginTop: 2 }} />
            <span>
              {isVie
                ? 'Tất cả các phán quyết đều được ghi lại vĩnh viễn trong sổ cái kiểm toán cuộc thi cùng danh tính người xử lý và dấu thời gian.'
                : 'All rulings are permanently recorded in the immutable contest audit ledger with handler identity and timestamp.'}
            </span>
          </div>

          {/* Submit Action Controls */}
          <div className="flex items-center justify-end gap-2.5 pt-1">
            {onClose && (
              <button type="button" onClick={onClose} className="btn">
                {isResolved ? (isVie ? 'Đóng' : 'Close') : (isVie ? 'Hủy' : 'Cancel')}
              </button>
            )}
            {!isResolved && (
              <button
                type="submit"
                disabled={isSubmitting || !moderatorNote.trim()}
                className="btn primary"
              >
                {isSubmitting ? (
                  <span>{isVie ? 'Đang thực thi…' : 'Executing Ruling…'}</span>
                ) : (
                  <span>
                    {isVie ? 'Thực thi phán quyết · ' : 'Execute Ruling · '}
                    {selectedResolution === 'RequestReEvaluation'
                      ? isVie
                        ? 'Chấm lại'
                        : 'Re-evaluate'
                      : selectedResolution === 'Dismiss'
                      ? isVie
                        ? 'Bác bỏ'
                        : 'Dismiss'
                      : isVie
                      ? 'Loại'
                      : 'Disqualify'}
                  </span>
                )}
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Lightbox Modal */}
      {previewImageUrl &&
        createPortal(
          <div className="mbg open" onClick={() => setPreviewImageUrl(null)}>
            <button
              type="button"
              onClick={() => setPreviewImageUrl(null)}
              className="btn sm"
              style={{ position: 'fixed', top: 18, right: 18, zIndex: 10 }}
              title={isVie ? 'Đóng xem trước' : 'Close fullsize preview'}
            >
              <X size={16} />
            </button>
            <div
              className="relative max-w-4xl max-h-[85vh] w-full h-[75vh]"
              onClick={(e) => e.stopPropagation()}
            >
              <Image
                src={previewImageUrl}
                alt={dispute.submissionTitle || 'Evidence Preview'}
                fill
                unoptimized
                className="object-contain"
              />
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
