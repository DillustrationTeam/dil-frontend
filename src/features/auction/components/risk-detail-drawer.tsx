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
  const { t } = useLanguage();
  const [noteTouched, setNoteTouched] = useState(false);

  const groups = useMemo(() => groupSignals(assessment?.signals ?? []), [assessment]);
  const status = assessment?.status ?? 'Open';
  const isDismissed = status === 'Dismissed';
  const isConfirmed = status === 'Confirmed';
  const isReviewing = status === 'UnderReview';
  const decided = isDismissed || isConfirmed;

  const tone = isConfirmed ? 'confirmed' : isDismissed ? 'dismissed' : isReviewing ? 'reviewing' : 'open';
  const statusLabel = isConfirmed
    ? t('Đã xác nhận gian lận')
    : isDismissed
      ? t('Đã bỏ qua')
      : isReviewing
        ? t('Đang xem')
        : t('Chờ xem');

  const claimedByMe =
    isReviewing &&
    Boolean(currentUserId) &&
    assessment?.claimedByUserId === currentUserId;

  const noteTooShort = note.trim().length < MIN_NOTE_LENGTH;
  const showNoteError = noteTooShort && noteTouched;
  const reviewer = assessment?.reviewedByName?.trim() || t('Người kiểm duyệt');

  const actions: AdminDrawerAction[] = [];
  if (assessment && !loading) {
    if (!decided) {
      if (!isReviewing && onClaim) {
        actions.push({
          label: claiming ? t('Đang nhận…') : t('Nhận phiếu'),
          icon: <Hand size={14} />,
          disabled: claiming || rescanning,
          onClick: onClaim,
        });
      }
      if (claimedByMe && onRelease) {
        actions.push({
          label: claiming ? t('Đang nhả…') : t('Nhả phiếu'),
          icon: <RotateCcw size={14} />,
          disabled: claiming,
          onClick: onRelease,
        });
      }
      actions.push({
        label: t('Bỏ qua phiên này'),
        disabled: rescanning,
        onClick: () => onReview('Dismissed'),
      });
      actions.push({
        label: t('Xác nhận gian lận'),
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
      title={t('Phiếu kiểm duyệt rủi ro')}
      badge={assessment && !loading ? <StatusBadge label={statusLabel} tone={STATUS_TONE[tone]} /> : undefined}
      actions={actions}
    >
      {loading && (
        <div aria-busy="true">
          <span role="status" aria-live="polite">
            {t('Đang tải phiếu rủi ro')}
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
            title={t('Quét lại phiên này')}
            style={{ alignSelf: 'flex-start' }}
          >
            <RefreshCw size={14} className={rescanning ? 'animate-spin' : ''} />
            {t('Quét lại phiên này')}
          </button>

          {/* Kết luận quyết định đứng TRƯỚC bằng chứng khi phiếu đã đóng */}
          {decided && (
            <div className="box soft" style={{ display: 'flex', gap: 10 }}>
              <div>{isConfirmed ? <ShieldAlert size={18} /> : <Ban size={18} />}</div>
              <div>
                <b style={{ display: 'block' }}>{isConfirmed ? t('Đã xác nhận gian lận') : t('Đã bỏ qua cảnh báo')}</b>
                <small className="muted" style={{ display: 'block' }}>
                  {reviewer} · {formatDateTime(assessment.reviewedAt)}
                </small>
                <p style={{ margin: '6px 0 0' }}>{assessment.decisionNote || t('Không có ghi chú.')}</p>
                {isConfirmed && (
                  <p className="muted" style={{ margin: '6px 0 0' }}>
                    {assessment.auctionStatus === 'Cancelled'
                      ? t('Phiên đã bị huỷ và toàn bộ tiền cọc đã hoàn về ví người tham gia.')
                      : t('Phiên đã kết thúc trước quyết định này nên không huỷ lại; cọc xử lý theo quy trình khiếu nại.')}
                  </p>
                )}
                {isDismissed && (
                  <p className="muted" style={{ margin: '6px 0 0' }}>
                    {t('Người bán đã được thông báo phiên tiếp tục bình thường và không có vi phạm.')}
                  </p>
                )}
              </div>
            </div>
          )}

          {isReviewing && (
            <div className="box soft" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div>
                <b style={{ display: 'block' }}>
                  {claimedByMe ? t('Bạn đang xem phiếu này') : `${t('Đang xem bởi')} ${assessment.claimedByName?.trim() || t('một kiểm duyệt viên')}`}
                </b>
                <small className="muted">
                  {t('Phiếu tự nhả về hàng chờ nếu không có quyết định trong 30 phút')}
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

          <div className="sec">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <RiskScore score={assessment.score} />
              <RiskBadge level={assessment.riskLevel} label={assessment.riskLevelLabel} />
              <span className="muted" style={{ fontSize: 12.5 }}>
                {assessment.signalCount} {t('dấu hiệu')}
              </span>
            </div>
            <p style={{ fontWeight: 600, marginTop: 10 }} title={assessment.auctionTitle}>
              {assessment.auctionTitle}
            </p>
            <p className="muted">{assessment.summary}</p>
          </div>

          <div className="sec">
            <h4>{decided ? t('Bằng chứng đã ghi nhận') : t('Vì sao bị gắn cờ')}</h4>
            {groups.length === 0 ? (
              <p className="muted">{t('Chưa ghi nhận dấu hiệu nào.')}</p>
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
              <h4>{t('Diễn biến đặt giá')}</h4>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {bids.slice(0, 12).map((bid) => (
                  <div
                    key={bid.bidId}
                    className="li"
                    style={{ gridTemplateColumns: '1fr auto auto', fontWeight: bid.bidStatus === 'Leading' ? 600 : 500 }}
                  >
                    <span>{bid.bidder?.fullName || t('Người đấu giá')}</span>
                    <span>{formatVnd(bid.amount)}</span>
                    <span className="muted">{formatTime(bid.placedAt)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="sec">
            <h4>{t('Dấu thời gian')}</h4>
            <dl className="kv">
              <dt>{t('Phát hiện')}</dt>
              <dd>{formatDateTime(assessment.detectedAt)}</dd>
              <dt>{t('Quét gần nhất')}</dt>
              <dd>{formatDateTime(assessment.lastRiskScanAt)}</dd>
              {decided && (
                <>
                  <dt>{t('Xử lý')}</dt>
                  <dd>{formatDateTime(assessment.reviewedAt)}</dd>
                </>
              )}
            </dl>
          </div>

          {decided ? (
            <p className="muted" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Clock3 size={14} />
              {t('Phiếu đã đóng. Mở lại phiên sẽ tạo phiếu mới nếu có dấu hiệu mới.')}
            </p>
          ) : (
            <div className="field">
              <label htmlFor="risk-note">{t('Ghi chú kiểm duyệt')}</label>
              <textarea
                id="risk-note"
                className="inp"
                value={note}
                onChange={(event) => onNoteChange(event.target.value)}
                onBlur={() => setNoteTouched(true)}
                placeholder={t('Ví dụ: hai tài khoản dùng chung IP văn phòng, đã xác minh với người bán.')}
                aria-invalid={showNoteError}
                aria-describedby="risk-note-hint"
              />
              <p id="risk-note-hint" style={{ color: showNoteError ? 'var(--red)' : 'var(--muted)', fontSize: 12.5, margin: 0 }} role={showNoteError ? 'alert' : undefined}>
                {showNoteError
                  ? t(`Ghi chú cần ít nhất ${MIN_NOTE_LENGTH} ký tự — còn thiếu ${MIN_NOTE_LENGTH - note.trim().length}.`)
                  : t('Bắt buộc khi xác nhận gian lận (ít nhất 10 ký tự).')}
              </p>
            </div>
          )}
        </>
      )}
    </AdminDrawer>
  );
}
