'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import {
  ChevronDown,
  ChevronRight,
  FileText,
  History,
  MessageSquare,
  Layers,
  Image as ImageIcon,
  ExternalLink,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { DisputeArbitrationDetailDto } from '@/features/admin/types/dispute-arbitration.types';
import { aiService } from '@/features/ai-assistant/services/ai.service';
import { useLanguage } from '@/context/language-context';
import { formatUniformDateTime, formatUniformTime } from '@/lib/date-utils';
import { StatusBadge } from '@/features/admin/components/shared/status-badge';

export interface DisputeEvidencePanelProps {
  dispute: DisputeArbitrationDetailDto;
}

function formatCurrency(amount: number, isVie: boolean): string {
  return `${Math.round(amount).toLocaleString(isVie ? 'vi-VN' : 'en-US')} ₫`;
}

export function DisputeEvidencePanel({ dispute }: DisputeEvidencePanelProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [expandedMilestoneIds, setExpandedMilestoneIds] = useState<Record<string, boolean>>({});

  const toggleMilestoneHistory = (id: string) => {
    setExpandedMilestoneIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleFetchAiSummary = async () => {
    setLoadingAi(true);
    setAiError(null);
    try {
      const res = await aiService.disputeSummary(dispute.disputeId);
      if (res?.summary) {
        setAiSummary(res.summary);
      }
    } catch (err) {
      console.error('Failed to get dispute summary', err);
      setAiError(
        isVie
          ? 'Không thể tạo bản tóm tắt tranh chấp lúc này. Vui lòng thử lại sau.'
          : 'Unable to generate the dispute summary right now. Please try again later.'
      );
    } finally {
      setLoadingAi(false);
    }
  };

  const isClientRaiser = dispute.raisedBy?.role === 'Client';
  const creatorDisplay =
    dispute.creator.fullName !== 'Unknown' && dispute.creator.fullName
      ? dispute.creator.fullName
      : dispute.chatSnapshot.find((m) => m.senderRole === 'Creator')?.senderName ||
        (dispute.raisedBy?.role === 'Creator' ? dispute.raisedBy.fullName : 'Creator');
  const creatorUserDisplay =
    dispute.creator.userName || creatorDisplay.toLowerCase().replace(/\s+/g, '');
  const creatorEmailDisplay =
    dispute.creator.email || (creatorUserDisplay ? `${creatorUserDisplay}@dillustration.vn` : 'N/A');

  return (
    <div className="box" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid var(--line)',
          paddingBottom: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <FileText className="w-4 h-4" style={{ color: 'var(--accent)' }} />
          <b style={{ fontSize: 14 }}>
            {isVie ? 'Điều tra tranh chấp & Bằng chứng' : 'Dispute Investigation & Evidence'}
          </b>
        </div>
        <span className="tag">
          #{dispute.disputeId.substring(0, 8).toUpperCase()}
        </span>
      </div>

      {/* AI Dispute Summarizer */}
      <div className="box soft" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <div>
              <b style={{ fontSize: 12.5 }}>
                {isVie ? 'Trợ lý phân tích tranh chấp AI' : 'AI Dispute Arbitration Assistant'}
              </b>
              <div className="muted" style={{ fontSize: 11.5 }}>
                {isVie
                  ? 'Tự động tổng hợp hồ sơ, mốc tiến độ và lịch sử trao đổi giữa hai bên'
                  : 'Automatically summarizes the dossier, milestones, and workroom chat history'}
              </div>
            </div>
          </div>

          <button
            type="button"
            className={aiSummary ? 'btn sm' : 'btn sm primary'}
            disabled={loadingAi}
            onClick={handleFetchAiSummary}
          >
            {loadingAi ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>
              {loadingAi
                ? isVie
                  ? 'Đang phân tích…'
                  : 'Analyzing…'
                : aiSummary
                  ? isVie
                    ? 'Phân tích lại'
                    : 'Re-analyze'
                  : isVie
                    ? 'Tóm tắt bằng AI'
                    : 'Summarize with AI'}
            </span>
          </button>
        </div>

        {aiError && (
          <div
            style={{
              fontSize: 12,
              color: 'var(--red)',
              background: 'rgba(168, 50, 28, 0.08)',
              padding: '8px 12px',
              borderRadius: 10,
              border: '1px solid rgba(168, 50, 28, 0.25)',
            }}
          >
            {aiError}
          </div>
        )}

        {aiSummary ? (
          <div
            className="box"
            style={{
              fontSize: 12.5,
              lineHeight: 1.55,
              whiteSpace: 'pre-line',
              padding: 12,
            }}
          >
            {aiSummary}
          </div>
        ) : !loadingAi ? (
          <div className="muted" style={{ fontSize: 12 }}>
            {isVie
              ? 'Bấm nút phía trên để AI trích xuất bằng chứng khách quan, hỗ trợ ra phán quyết nhanh chóng.'
              : 'Click the button above to extract objective evidence and assist with a faster ruling.'}
          </div>
        ) : null}
      </div>

      {/* 1. Party Statements */}
      <div className="sec">
        <h4>{isVie ? 'Trình bày của các bên' : 'Party Statements'}</h4>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* Client Claim */}
          <div
            className="box soft"
            style={{
              borderColor: 'rgba(47, 107, 99, 0.35)',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <b style={{ fontSize: 12.5, color: 'var(--green)' }}>
                  {isVie ? `Khách hàng (@${dispute.client.userName})` : `Client (@${dispute.client.userName})`}
                </b>
                {isClientRaiser && (
                  <StatusBadge label={isVie ? 'Người nộp' : 'Filer'} tone="g" />
                )}
              </div>
              <span className="muted" style={{ fontSize: 11.5 }}>
                {dispute.client.email}
              </span>
            </div>
            <p style={{ fontSize: 12.5, lineHeight: 1.5, margin: 0 }}>
              &ldquo;{dispute.reason}&rdquo;
            </p>
          </div>

          {/* Creator Claim */}
          <div
            className="box soft"
            style={{
              borderColor: 'rgba(138, 106, 31, 0.35)',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <b style={{ fontSize: 12.5, color: '#8A6A1F' }}>
                  {isVie ? `Họa sĩ (@${creatorUserDisplay})` : `Creator (@${creatorUserDisplay})`}
                </b>
                {!isClientRaiser && (
                  <StatusBadge label={isVie ? 'Người nộp' : 'Filer'} tone="o" />
                )}
              </div>
              <span className="muted" style={{ fontSize: 11.5 }}>
                {creatorEmailDisplay}
              </span>
            </div>
            <p style={{ fontSize: 12.5, lineHeight: 1.5, margin: 0 }}>
              {!isClientRaiser
                ? `\u201C${dispute.reason}\u201D`
                : isVie
                  ? 'Chưa có văn bản khiếu nại riêng từ họa sĩ. Xem trao đổi công việc trong lịch sử trò chuyện phòng làm việc bên dưới.'
                  : 'No separate written claim submitted by the creator. Review workroom chat history below.'}
            </p>
          </div>
        </div>
      </div>

      {/* 2. Workroom Chat History Snapshot */}
      <div className="sec">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <h4 style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <MessageSquare className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            {isVie ? 'Lịch sử trao đổi phòng làm việc' : 'Workroom Chat History'}
          </h4>
          <span className="muted" style={{ fontSize: 11.5 }}>
            {isVie ? `${dispute.chatSnapshot.length} tin nhắn` : `${dispute.chatSnapshot.length} messages`}
          </span>
        </div>

        <div
          className="box soft"
          style={{
            maxHeight: 220,
            overflowY: 'auto',
            padding: 12,
          }}
        >
          {dispute.chatSnapshot.length > 0 ? (
            <div className="chat">
              {dispute.chatSnapshot.map((msg) => {
                const isCreator = msg.senderRole === 'Creator';
                const isSystem = msg.senderRole === 'System';

                return (
                  <div
                    key={msg.messageId}
                    className={`msg ${isSystem ? 'note' : isCreator ? 'mine' : ''}`}
                  >
                    <div className="who" style={{ fontSize: 11.5, marginBottom: 3, display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <b>
                        @{msg.senderName}{' '}
                        <span className="muted" style={{ fontWeight: 400 }}>
                          ({msg.senderRole})
                        </span>
                      </b>
                      <span className="muted">{formatUniformTime(msg.sentAt)}</span>
                    </div>
                    <div style={{ fontSize: 12.5, lineHeight: 1.45 }}>{msg.body}</div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="muted" style={{ textAlign: 'center', padding: '20px 0', fontSize: 12 }}>
              {isVie
                ? 'Không có bản lưu lịch sử trò chuyện cho tranh chấp này.'
                : 'No chat history snapshot attached to this dispute.'}
            </div>
          )}
        </div>
      </div>

      {/* 3. Commission Milestones Breakdown */}
      {dispute.milestones.length > 0 && (
        <div className="sec">
          <h4 style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Layers className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            {isVie ? 'Các giai đoạn & Sản phẩm bàn giao' : 'Commission Milestones & Deliverables'}
          </h4>

          <div className="tl">
            {dispute.milestones.map((ms) => {
              const dotTone =
                ms.status === 'InDispute' ? 'bad' : ms.status === 'Approved' ? 'ok' : 'cur';
              const statusText =
                ms.status === 'InDispute'
                  ? isVie
                    ? 'Đang tranh chấp'
                    : 'In Dispute'
                  : ms.status === 'Approved'
                    ? isVie
                      ? 'Đã duyệt'
                      : 'Approved'
                    : ms.status;

              return (
                <div key={ms.id} className="it">
                  <span className={`dot ${dotTone}`} />
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                    <b style={{ fontSize: 12.5 }}>
                      {isVie ? `Giai đoạn ${ms.sequence}:` : `Stage ${ms.sequence}:`} {ms.title}
                    </b>
                    <b style={{ fontSize: 12.5 }}>{formatCurrency(ms.price, isVie)}</b>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                    <StatusBadge
                      label={statusText}
                      tone={ms.status === 'InDispute' ? 'r' : ms.status === 'Approved' ? 'g' : 'n'}
                    />
                    <span className="muted" style={{ fontSize: 11.5 }}>
                      {ms.revisionCount} {isVie ? 'lần chỉnh sửa' : 'revisions'}
                    </span>
                    {ms.submissions && ms.submissions.length > 0 && (
                      <button
                        type="button"
                        onClick={() => toggleMilestoneHistory(ms.id)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          fontSize: 11.5,
                          fontWeight: 600,
                          color: 'var(--accent)',
                          background: 'transparent',
                          border: 'none',
                          padding: 0,
                          cursor: 'pointer',
                        }}
                      >
                        {expandedMilestoneIds[ms.id] ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                        <History className="w-3 h-3" />
                        {isVie
                          ? `Lịch sử nộp (${ms.submissions.length})`
                          : `Submission history (${ms.submissions.length})`}
                      </button>
                    )}
                  </div>

                  {expandedMilestoneIds[ms.id] && ms.submissions && ms.submissions.length > 0 && (
                    <div
                      style={{
                        marginTop: 8,
                        padding: '8px 10px',
                        borderRadius: 10,
                        background: 'rgba(0,0,0,0.03)',
                        border: '1px solid rgba(0,0,0,0.08)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      {ms.submissions.map((sub) => {
                        const previewUrl = sub.watermarkedUrl || sub.wipPreviewUrl;
                        return (
                          <div
                            key={sub.id}
                            style={{
                              display: 'flex',
                              gap: 10,
                              alignItems: 'flex-start',
                              fontSize: 12,
                            }}
                          >
                            {previewUrl && (
                              <a
                                href={previewUrl}
                                target="_blank"
                                rel="noreferrer"
                                style={{
                                  width: 56,
                                  height: 42,
                                  borderRadius: 6,
                                  overflow: 'hidden',
                                  border: '1px solid rgba(0,0,0,0.12)',
                                  flexShrink: 0,
                                  display: 'block',
                                }}
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={previewUrl}
                                  alt={`v${sub.version}`}
                                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                />
                              </a>
                            )}
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                <b>v{sub.version}</b>
                                <StatusBadge
                                  label={sub.status}
                                  tone={
                                    sub.status === 'Approved'
                                      ? 'g'
                                      : sub.status === 'RevisionRequested'
                                        ? 'o'
                                        : 'n'
                                  }
                                />
                                <span className="muted" style={{ fontSize: 11 }}>
                                  {formatUniformDateTime(sub.submittedAt)}
                                </span>
                              </div>
                              {sub.creatorNote && (
                                <div className="muted" style={{ marginTop: 2 }}>
                                  {isVie ? 'Ghi chú:' : 'Note:'} {sub.creatorNote}
                                </div>
                              )}
                              {sub.revisionFeedback && (
                                <div style={{ marginTop: 2, color: '#B54708' }}>
                                  {isVie ? 'Yêu cầu sửa:' : 'Revision:'} &ldquo;{sub.revisionFeedback}&rdquo;
                                </div>
                              )}
                              {sub.revisionFeedbackImageUrl && (
                                <a
                                  href={sub.revisionFeedbackImageUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    marginTop: 2,
                                    fontSize: 11.5,
                                    color: 'var(--accent)',
                                  }}
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  {isVie ? 'Xem ảnh phản hồi sửa' : 'View redline image'}
                                </a>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. Evidence Attachments Gallery */}
      {dispute.evidenceUrls.length > 0 && (
        <div className="sec">
          <h4 style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <ImageIcon className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            {isVie ? 'Ảnh minh chứng & Tệp đính kèm' : 'Submitted Evidence & Attachments'}
          </h4>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {dispute.evidenceUrls.map((url, index) => (
              <a
                key={index}
                href={url}
                target="_blank"
                rel="noreferrer"
                className="group relative block aspect-video rounded-xl overflow-hidden border border-[#221E1A]/10 bg-[#F0E7D8] hover:border-[#A8321C]/40 transition-all"
              >
                <Image
                  src={url}
                  alt={isVie ? `Minh chứng ${index + 1}` : `Evidence item ${index + 1}`}
                  fill
                  sizes="(max-width: 768px) 50vw, 25vw"
                  className="object-cover group-hover:scale-105 transition-transform"
                />
                <div className="absolute inset-0 bg-[#F0E7D8]/75 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                  <ExternalLink className="w-4 h-4 text-[#241F1A]" />
                </div>
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default DisputeEvidencePanel;
