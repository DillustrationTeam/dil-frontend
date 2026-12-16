import { z } from 'zod';
import { isPortfolioImageUrl } from '@/lib/portfolio-link';
import type { Commission, Milestone } from '@/types/commission.types';

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5075/api/v1'
).trim();

const BACKEND_ORIGIN = API_BASE_URL.replace(/\/api\/v\d+\/?$/i, '');

export const workroomMessageSchema = z
  .string()
  .trim()
  .max(4000, 'Tin nhắn tối đa 4.000 ký tự.');

export function resolveAttachmentUrl(url?: string | null): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('data:')
  ) {
    return trimmed;
  }
  return trimmed.startsWith('/')
    ? `${BACKEND_ORIGIN}${trimmed}`
    : `${BACKEND_ORIGIN}/${trimmed}`;
}

export function isImageUrl(url?: string | null, fileName?: string | null): boolean {
  const raw = (fileName || url || '').trim().toLowerCase();
  if (!raw) return false;
  if (raw.startsWith('data:image/')) return true;
  const clean = raw.split('#')[0].split('?')[0];
  return /\.(png|jpe?g|webp|gif|svg|avif|bmp)$/i.test(clean);
}

export function isPdfUrl(url?: string | null, fileName?: string | null): boolean {
  const raw = (fileName || url || '').trim().toLowerCase();
  if (!raw) return false;
  const clean = raw.split('#')[0].split('?')[0];
  return /\.pdf$/i.test(clean);
}

export function isRenderableImageUrl(
  url?: string | null,
  fileName?: string | null,
): boolean {
  if (isPdfUrl(url, fileName)) return false;
  if (isImageUrl(url, fileName)) return true;
  if (!url) return false;
  return isPortfolioImageUrl(url) || url.includes('commissions/references');
}

export function formatVnd(amount?: number | null): string {
  const safe = typeof amount === 'number' && Number.isFinite(amount) ? amount : 0;
  return `${Math.round(safe).toLocaleString('vi-VN')} đ`;
}

export function formatShortTime(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatShortDate(iso?: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function computeDeadlineText(
  deadlineAt?: string | null,
  status?: string,
  nowMs?: number,
): { text: string; isUrgent: boolean; isOverdue: boolean } {
  if (!deadlineAt) {
    return { text: 'Chưa đặt hạn', isUrgent: false, isOverdue: false };
  }
  if (status === 'Completed') {
    return { text: 'Đã hoàn thành', isUrgent: false, isOverdue: false };
  }
  if (status === 'Cancelled' || status === 'Rejected') {
    return { text: 'Đã đóng', isUrgent: false, isOverdue: false };
  }

  const targetMs = new Date(deadlineAt).getTime();
  if (Number.isNaN(targetMs)) {
    return { text: '—', isUrgent: false, isOverdue: false };
  }
  if (nowMs === undefined) {
    return { text: formatShortDate(deadlineAt), isUrgent: false, isOverdue: false };
  }

  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) {
    const overdueDays = Math.max(1, Math.ceil(Math.abs(diffMs) / (1000 * 60 * 60 * 24)));
    return {
      text: `Quá hạn ${overdueDays} ngày`,
      isUrgent: true,
      isOverdue: true,
    };
  }

  const hours = Math.ceil(diffMs / (1000 * 60 * 60));
  if (hours < 24) {
    return {
      text: `Còn ${hours} giờ`,
      isUrgent: true,
      isOverdue: false,
    };
  }
  const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  return {
    text: `Còn ${days} ngày`,
    isUrgent: days <= 2,
    isOverdue: false,
  };
}

export interface ParsedReviewComment {
  tags: string[];
  body: string;
}

export function parseReviewComment(raw?: string | null): ParsedReviewComment {
  if (!raw) return { tags: [], body: '' };
  const match = raw.match(/\[(?:Điểm|Đặc điểm) nổi bật:\s*([^\]]+)\]/i);
  if (!match) {
    return { tags: [], body: raw.trim() };
  }
  const tags = match[1]
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  const body = raw.replace(match[0], '').trim();
  return { tags, body };
}

export function formatEscrowDepositNotice(
  stage: number,
  isStaged: boolean,
  milestoneTitle?: string,
  amount?: number,
): string {
  const amountText = amount && amount > 0 ? ` (${amount.toLocaleString('vi-VN')}đ)` : '';
  if (isStaged) {
    return `🛡️ Khách hàng đã nạp ký quỹ Escrow cho Mốc #${stage}${milestoneTitle ? ` (${milestoneTitle})` : ''}${amountText}. Creator có thể bắt đầu vẽ Mốc #${stage}!`;
  }
  return `🛡️ Khách hàng đã nạp đủ 100% ký quỹ Escrow${amountText} cho toàn bộ đơn hàng. Creator có thể bắt đầu vẽ từ Mốc #1!`;
}

export function getCommissionStatusMeta(status?: string | null): {
  label: string;
  cls: string;
} {
  switch (status) {
    case 'PendingAcceptance':
      return { label: 'Chờ chấp nhận', cls: 'st b' };
    case 'Negotiating':
      return { label: 'Đang thương lượng', cls: 'st o' };
    case 'Pending':
      return { label: 'Chờ ký quỹ', cls: 'st o' };
    case 'EscrowFunded':
      return { label: 'Đã ký quỹ', cls: 'st g' };
    case 'InProgress':
      return { label: 'Đang thực hiện', cls: 'st b' };
    case 'SubmittedFinal':
      return { label: 'Đã nộp bản cuối', cls: 'st o' };
    case 'Delivered':
      return { label: 'Đã bàn giao', cls: 'st g' };
    case 'Completed':
      return { label: 'Hoàn thành', cls: 'st g' };
    case 'Disputed':
      return { label: 'Đang tranh chấp', cls: 'st r' };
    case 'Cancelled':
      return { label: 'Đã hủy', cls: 'st n' };
    case 'Rejected':
      return { label: 'Đã từ chối', cls: 'st r' };
    default:
      return { label: status || 'Không rõ', cls: 'st n' };
  }
}

export function getMilestoneStatusMeta(status?: string | null): {
  label: string;
  cls: string;
} {
  switch (status) {
    case 'Approved':
      return { label: 'Đã duyệt', cls: 'st g' };
    case 'Submitted':
      return { label: 'Chờ duyệt', cls: 'st o' };
    case 'RevisionRequested':
      return { label: 'Cần sửa', cls: 'st o' };
    case 'InProgress':
      return { label: 'Đang vẽ', cls: 'st b' };
    case 'Pending':
      return { label: 'Chưa mở', cls: 'st n' };
    default:
      return { label: status || 'Chưa mở', cls: 'st n' };
  }
}

export function findDefaultMilestoneIndex(milestones?: Milestone[] | null): number {
  if (!milestones || milestones.length === 0) return 0;
  const activeIdx = milestones.findIndex(
    (m) => m.status === 'Submitted' || m.status === 'RevisionRequested',
  );
  if (activeIdx >= 0) return activeIdx;
  const pendingIdx = milestones.findIndex((m) => m.status !== 'Approved');
  if (pendingIdx >= 0) return pendingIdx;
  return milestones.length - 1;
}

export interface UnifiedReferenceItem {
  id: string;
  url: string;
  label: string;
  isAi: boolean;
}

export function getReferenceItems(commission?: Commission | null): UnifiedReferenceItem[] {
  if (!commission) return [];
  const items: UnifiedReferenceItem[] = [];
  const seen = new Set<string>();

  if (Array.isArray(commission.referenceImages)) {
    commission.referenceImages.forEach((rawUrl, index) => {
      const resolved = resolveAttachmentUrl(rawUrl);
      if (!resolved || seen.has(resolved)) return;
      seen.add(resolved);
      items.push({
        id: `ref-${index}`,
        url: resolved,
        label: `Ảnh tham chiếu #${index + 1}`,
        isAi: false,
      });
    });
  }

  if (Array.isArray(commission.aiReferenceImages)) {
    commission.aiReferenceImages.forEach((aiRef, index) => {
      const resolved = resolveAttachmentUrl(aiRef.url);
      if (!resolved || seen.has(resolved)) return;
      seen.add(resolved);
      items.push({
        id: `ai-ref-${index}`,
        url: resolved,
        label: aiRef.labelVi?.trim() || `AI Moodboard #${index + 1}`,
        isAi: true,
      });
    });
  }

  return items;
}
