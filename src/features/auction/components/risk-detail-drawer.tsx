'use client';

import { useMemo, useState } from 'react';
import { Ban, Clock3, Hand, RefreshCw, RotateCcw, ShieldAlert } from 'lucide-react';
import { useLanguage } from '@/context/language-context';
import type { AuctionRiskAssessmentDto, RiskSignalDto } from '../types/auction-risk.types';
import type { BidDto } from '../types/auction.types';
import { RiskBadge, RiskScore } from './risk-badge';
import { formatVnd } from './auction-card';
import { AdminDrawer, AdminDrawerAction } from '@/features/admin/components/shared/admin-drawer';
import { StatusBadge, StatusTone } from '@/features/admin/components/shared/status-badge';

const MIN_NOTE_LENGTH = 10;

/** 26/11/2026 22:51 — one format everywhere in the sheet, tabular so rows line up. */
function formatDateTime(iso: string | null | undefined) {
  if (!iso) return '—';
  const value = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(value.getDate())}/${pad(value.getMonth() + 1)}/${value.getFullYear()} ${pad(value.getHours())}:${pad(value.getMinutes())}`;
}

function formatTime(iso: string) {
  const value = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(value.getHours())}:${pad(value.getMinutes())}:${pad(value.getSeconds())}`;
}

type SignalGroup = {
  code: string;
  label: string;
  weight: number;
  evidences: string[];
};

/** Same rule firing on several accounts is one finding with several pieces of evidence, not N rows. */
function groupSignals(signals: RiskSignalDto[]): SignalGroup[] {
  const groups = new Map<string, SignalGroup>();

  for (const signal of signals) {
    const key = `${signal.code}`;
    const existing = groups.get(key);
    if (existing) {
      existing.weight = Math.max(existing.weight, signal.weight);
      if (!existing.evidences.includes(signal.evidence)) existing.evidences.push(signal.evidence);
      continue;
    }

    groups.set(key, {
      code: key,
      label: signal.label,
      weight: signal.weight,
      evidences: [signal.evidence],
    });
  }

  return [...groups.values()].sort((a, b) => b.weight - a.weight);
}

const STATUS_TONE: Record<string, StatusTone> = {
  confirmed: 'r',
  dismissed: 'n',
  reviewing: 'o',
  open: 'b',
};

/**
 * Evidence sheet of one risky auction, rendered inside the shared `AdminDrawer` chrome
 * (scrim/close/escape/focus are owned by AdminDrawer; this component only supplies
 * title/subtitle/badge/body/footer-actions).
 *
 * The sheet is **state-aware**: an Open sheet is a decision form (note + actions), a dismissed or
 * confirmed sheet is a closed record (decision, reviewer, reason, evidence, no actions).
 */
export function RiskDetailDrawer({
  open,
  assessment,
  loading,
  error,
  note,
  bids = [],
  claimWarning = null,
  currentUserId = null,
  claiming = false,
  onNoteChange,
  onClose,
  onReview,
  onClaim,
  onRelease,
  onRescan,
  rescanning,
}: {
  open: boolean;
  assessment: AuctionRiskAssessmentDto | null;
  loading: boolean;
  error: string | null;
  note: string;
  bids?: BidDto[];
  claimWarning?: string | null;
  currentUserId?: string | null;
  claiming?: boolean;
  onClaim?: () => void;
  onNoteChange: (value: string) => void;
  onClose: () => void;
  onReview: (status: 'Dismissed' | 'Confirmed') => void;
  onRelease?: () => void;
  onRescan: () => void;
  rescanning: boolean;
}) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [noteTouched, setNoteTouched] = useState(false);

  const groups = useMemo(() => groupSignals(assessment?.signals ?? []), [assessment]);
  const status = assessment?.status ?? 'Open';
  const isDismissed = status === 'Dismissed';
  const isConfirmed = status === 'Confirmed';
  const isReviewing = status === 'UnderReview';
  const decided = isDismissed || isConfirmed;

  const tone = isConfirmed ? 'confirmed' : isDismissed ? 'dismissed' : isReviewing ? 'reviewing' : 'open';
  const statusLabel = isConfirmed
    ? isVie
      ? 'Đã xác nhận gian lận'
      : 'Fraud Confirmed'
    : isDismissed
      ? isVie
        ? 'Đã bỏ qua'
        : 'Dismissed'
      : isReviewing
        ? isVie
          ? 'Đang xem'
          : 'Under Review'
        : isVie
          ? 'Chờ xử lý'
          : 'Open';

  const claimedByMe =
    isReviewing &&
    Boolean(currentUserId) &&
    assessment?.claimedByUserId === currentUserId;

  const noteTooShort = note.trim().length < MIN_NOTE_LENGTH;
  const showNoteError = noteTooShort && noteTouched;
  const reviewer = assessment?.reviewedByName?.trim() || (isVie ? 'Người kiểm duyệt' : 'Moderator');

  const actions: AdminDrawerAction[] = [];
  if (assessment && !loading) {
    if (!decided) {
      if (!isReviewing && onClaim) {
        actions.push({
          label: claiming ? (isVie ? 'Đang nhận…' : 'Claiming…') : isVie ? 'Nhận phiếu' : 'Claim',
          icon: <Hand size={14} />,
          disabled: claiming || rescanning,
          onClick: onClaim,
        });
      }
      if (claimedByMe && onRelease) {
        actions.push({
          label: claiming ? (isVie ? 'Đang nhả…' : 'Releasing…') : isVie ? 'Nhả phiếu' : 'Release',
          icon: <RotateCcw size={14} />,
          disabled: claiming,
          onClick: onRelease,
        });
      }
      actions.push({
        label: isVie ? 'Đánh dấu an toàn' : 'Mark Safe',
        disabled: rescanning,
        onClick: () => onReview('Dismissed'),
      });
      actions.push({
        label: isVie ? 'Xác nhận gian lận' : 'Confirm Fraud',
        icon: <ShieldAlert size={14} />,
        tone: 'danger',
        disabled: rescanning,
        onClick: () => {
          if (noteTooShort) {
            setNoteTouched(true);
            return;
          }
          onReview('Confirmed');
        },
      });
    }
  }

  return (
    <AdminDrawer
      open={open}
      onClose={onClose}
      wide
      title={assessment?.auctionTitle || (isVie ? 'Phiếu kiểm duyệt rủi ro' : 'Fraud Risk Assessment')}
      subtitle={
        assessment
          ? `#AUC-${assessment.auctionId.slice(0, 8).toUpperCase()} · ${isVie ? 'điểm' : 'score'} ${Math.round(assessment.score)}/100`
          : undefined
      }
      badge={assessment && !loading ? <StatusBadge label={statusLabel} tone={STATUS_TONE[tone]} /> : undefined}
      actions={actions}
      closeLabel={isVie ? 'Đóng' : 'Close'}
    >
      {loading && (
        <div aria-busy="true" className="muted" style={{ padding: '20px 0' }}>
          <span role="status" aria-live="polite">
            {isVie ? 'Đang tải phiếu rủi ro…' : 'Loading risk assessment…'}
          </span>
        </div>
      )}

      {error && !loading && (
        <p role="alert" style={{ color: 'var(--red)' }}>
          {error}
        </p>
      )}

      {assessment && !loading && (
        <>
          <button
            type="button"
            className="btn sm"
            onClick={onRescan}
            disabled={rescanning}
            title={isVie ? 'Quét lại phiên này' : 'Rescan auction'}
            style={{ alignSelf: 'flex-start' }}
          >
            <RefreshCw size={14} className={rescanning ? 'animate-spin' : ''} />
            {isVie ? 'Quét lại phiên này' : 'Rescan auction'}
          </button>

          {/* Kết luận quyết định đứng TRƯỚC bằng chứng khi phiếu đã đóng */}
          {decided && (
            <div className="box soft" style={{ display: 'flex', gap: 10 }}>
              <div>{isConfirmed ? <ShieldAlert size={18} /> : <Ban size={18} />}</div>
              <div>
                <b style={{ display: 'block' }}>
                  {isConfirmed
                    ? isVie
                      ? 'Đã xác nhận gian lận'
                      : 'Fraud confirmed'
                    : isVie
                      ? 'Đã đánh dấu an toàn'
                      : 'Marked safe'}
                </b>
                <small className="muted" style={{ display: 'block' }}>
                  {reviewer} · {formatDateTime(assessment.reviewedAt)}
                </small>
                <p style={{ margin: '6px 0 0' }}>
                  {assessment.decisionNote || (isVie ? 'Không có ghi chú.' : 'No note provided.')}
                </p>
                {isConfirmed && (
                  <p className="muted" style={{ margin: '6px 0 0' }}>
                    {assessment.auctionStatus === 'Cancelled'
                      ? isVie
                        ? 'Phiên đã bị huỷ và toàn bộ tiền cọc đã hoàn về ví người tham gia.'
                        : 'The auction was cancelled and all deposits were refunded.'
                      : isVie
                        ? 'Phiên đã kết thúc trước quyết định này nên không huỷ lại; cọc xử lý theo quy trình khiếu nại.'
                        : 'The auction had already ended prior to this decision.'}
                  </p>
                )}
                {isDismissed && (
                  <p className="muted" style={{ margin: '6px 0 0' }}>
                    {isVie
                      ? 'Người bán đã được thông báo phiên tiếp tục bình thường và không có vi phạm.'
                      : 'The seller was notified that the auction continues normally.'}
                  </p>
                )}
              </div>
            </div>
          )}

          {isReviewing && (
            <div className="box soft" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div>
                <b style={{ display: 'block' }}>
                  {claimedByMe
                    ? isVie
                      ? 'Bạn đang xem phiếu này'
                      : 'You are reviewing this ticket'
                    : `${isVie ? 'Đang xem bởi' : 'Under review by'} ${assessment.claimedByName?.trim() || (isVie ? 'một kiểm duyệt viên' : 'a moderator')}`}
                </b>
                <small className="muted">
                  {isVie
                    ? 'Phiếu tự nhả về hàng chờ nếu không có quyết định trong 30 phút'
                    : 'Auto-releases after 30 minutes without a decision'}
                  {assessment.claimedAt ? ` · ${formatDateTime(assessment.claimedAt)}` : ''}
                </small>
              </div>
            </div>
          )}

          {claimWarning && (
            <p role="alert" style={{ color: 'var(--red)' }}>
              {claimWarning}
            </p>
          )}

          <div className="box soft" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <RiskScore score={assessment.score} />
              <RiskBadge level={assessment.riskLevel} label={assessment.riskLevelLabel} />
              <span className="muted" style={{ fontSize: 12.5 }}>
                {assessment.signalCount} {isVie ? 'dấu hiệu' : 'signals'}
              </span>
            </div>
            <div style={{ fontWeight: 600 }}>{assessment.summary}</div>
          </div>

          <div className="sec">
            <h4>{decided ? (isVie ? 'Bằng chứng đã ghi nhận' : 'Recorded evidence') : isVie ? 'Vì sao bị gắn cờ' : 'Flagged signals'}</h4>
            {groups.length === 0 ? (
              <p className="muted">{isVie ? 'Chưa ghi nhận dấu hiệu nào.' : 'No signals recorded.'}</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {groups.map((group) => (
                  <div className="box" key={group.code}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
                      <span>{group.label}</span>
                      <span style={{ color: 'var(--red)' }}>+{Math.round(group.weight)}</span>
                    </div>
                    <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 12.5, color: 'var(--muted)' }}>
                      {group.evidences.map((evidence, index) => (
                        <li key={index}>{evidence}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </div>

          {bids.length > 0 && (
            <div className="sec">
              <h4>{isVie ? 'Lượt đặt giá đáng ngờ' : 'Recent bid activity'}</h4>
              <div className="box" style={{ padding: 0, overflow: 'hidden' }}>
                <table style={{ width: '100%', minWidth: 0 }}>
                  <thead>
                    <tr>
                      <th>{isVie ? 'Tài khoản' : 'Account'}</th>
                      <th className="num">{isVie ? 'Giá' : 'Amount'}</th>
                      <th>{isVie ? 'Thời điểm' : 'Time'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bids.slice(0, 12).map((bid) => (
                      <tr key={bid.bidId} style={{ cursor: 'default' }}>
                        <td style={{ height: 44 }}>
                          <b>{bid.bidder?.fullName || (isVie ? 'Người đấu giá' : 'Bidder')}</b>
                        </td>
                        <td className="num" style={{ height: 44, fontWeight: 600 }}>
                          {formatVnd(bid.amount)}
                        </td>
                        <td className="muted" style={{ height: 44 }}>
                          {formatTime(bid.placedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="sec">
            <h4>{isVie ? 'Dấu thời gian' : 'Timestamps'}</h4>
            <dl className="kv">
              <dt>{isVie ? 'Phát hiện' : 'Detected'}</dt>
              <dd>{formatDateTime(assessment.detectedAt)}</dd>
              <dt>{isVie ? 'Quét gần nhất' : 'Last scan'}</dt>
              <dd>{formatDateTime(assessment.lastRiskScanAt)}</dd>
              {decided && (
                <>
                  <dt>{isVie ? 'Xử lý' : 'Reviewed'}</dt>
                  <dd>{formatDateTime(assessment.reviewedAt)}</dd>
                </>
              )}
            </dl>
          </div>

          {decided ? (
            <p className="muted" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Clock3 size={14} />
              {isVie
                ? 'Phiếu đã đóng. Mở lại phiên sẽ tạo phiếu mới nếu có dấu hiệu mới.'
                : 'This ticket is closed. Reopening the auction will create a new ticket if new signals appear.'}
            </p>
          ) : (
            <div className="field">
              <label htmlFor="risk-note">{isVie ? 'Ghi chú kiểm duyệt' : 'Moderation note'}</label>
              <textarea
                id="risk-note"
                className="inp"
                value={note}
                onChange={(event) => onNoteChange(event.target.value)}
                onBlur={() => setNoteTouched(true)}
                placeholder={
                  isVie
                    ? 'Ví dụ: hai tài khoản dùng chung IP văn phòng, đã xác minh với người bán.'
                    : 'e.g. Two accounts share an office IP, verified with the seller.'
                }
                aria-invalid={showNoteError}
                aria-describedby="risk-note-hint"
              />
              <p
                id="risk-note-hint"
                style={{ color: showNoteError ? 'var(--red)' : 'var(--muted)', fontSize: 12.5, margin: 0 }}
                role={showNoteError ? 'alert' : undefined}
              >
                {showNoteError
                  ? isVie
                    ? `Ghi chú cần ít nhất ${MIN_NOTE_LENGTH} ký tự — còn thiếu ${MIN_NOTE_LENGTH - note.trim().length}.`
                    : `Note requires at least ${MIN_NOTE_LENGTH} characters — ${MIN_NOTE_LENGTH - note.trim().length} more needed.`
                  : isVie
                    ? 'Bắt buộc khi xác nhận gian lận (ít nhất 10 ký tự).'
                    : 'Required when confirming fraud (at least 10 characters).'}
              </p>
            </div>
          )}
        </>
      )}
    </AdminDrawer>
  );
}
