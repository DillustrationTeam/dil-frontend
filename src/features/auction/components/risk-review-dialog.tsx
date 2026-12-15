'use client';

import { useLanguage } from '@/context/language-context';
import { AdminModal } from '@/features/admin/components/shared/admin-modal';

/**
 * Confirmation step for resolving a risk sheet.
 *
 * The note is written in the drawer (one place to type), so this dialog only echoes it back:
 * "you are about to confirm X with this note".
 */
export function RiskReviewDialog({
  open,
  mode,
  auctionTitle,
  score,
  signalCount,
  note,
  submitting,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  mode: 'Dismissed' | 'Confirmed';
  auctionTitle: string;
  score: number;
  signalCount: number;
  note: string;
  submitting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const { t } = useLanguage();
  const isConfirm = mode === 'Confirmed';

  return (
    <AdminModal
      open={open}
      onClose={onCancel}
      title={t(isConfirm ? 'Xác nhận gian lận cho phiên này?' : 'Bỏ qua cảnh báo của phiên này?')}
      description={t(
        isConfirm
          ? 'Phiên sẽ bị huỷ và toàn bộ tiền cọc đang giữ của người tham gia được hoàn về ví. Quyết định lưu kèm tên bạn.'
          : 'Cảnh báo sẽ đóng lại, phiên tiếp tục nhận đặt giá bình thường và người bán được thông báo. Lý do bạn ghi sẽ được lưu để người sau đọc.',
      )}
      cancelLabel={t('Đóng')}
      confirmLabel={t(isConfirm ? 'Xác nhận gian lận' : 'Bỏ qua cảnh báo')}
      confirmTone={isConfirm ? 'danger' : 'primary'}
      confirmDisabled={isConfirm && note.trim().length < 10}
      confirmLoading={submitting}
      loadingLabel={t('Đang lưu…')}
      onConfirm={onConfirm}
    >
      <dl className="kv">
        <dt>{t('Phiên')}</dt>
        <dd title={auctionTitle}>{auctionTitle}</dd>
        <dt>{t('Điểm rủi ro')}</dt>
        <dd className="mono">{score % 1 === 0 ? score.toFixed(0) : score.toFixed(1)}/100</dd>
        <dt>{t('Số dấu hiệu')}</dt>
        <dd>{signalCount}</dd>
        <dt>{t('Ghi chú')}</dt>
        <dd>{note.trim() || t('Không có ghi chú.')}</dd>
      </dl>
    </AdminModal>
  );
}
