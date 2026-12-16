'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  ExternalLink,
  FileText,
  Scale,
  ShieldAlert,
  UserCheck,
  X,
} from 'lucide-react';
import { commissionService } from '@/services/commission.service';
import { formatUniformDateTime } from '@/lib/date-utils';
import type { Commission, CommissionDispute } from '@/types/commission.types';

interface DisputeDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  commissionId: string;
  initialDispute?: CommissionDispute | null;
  commission?: Commission | null;
}

const formatMoney = (value?: number | null) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value ?? 0);

function getEvidenceUrls(value?: string | null): string[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed.filter((item): item is string => typeof item === 'string');
  } catch {
    return value
      .split(',')
      .map((url) => url.trim())
      .filter(Boolean);
  }
  return [];
}

function isImageUrl(url: string): boolean {
  return /\.(png|jpe?g|webp|gif|bmp)(\?.*)?$/i.test(url) || url.includes('/uploads/');
}

function parseReason(raw?: string | null): { category: string | null; detail: string } {
  if (!raw) return { category: null, detail: '' };
  const match = raw.match(/^\s*\[([^\]]+)\]\s*([\s\S]*)$/);
  if (!match) return { category: null, detail: raw.trim() };
  return { category: match[1].trim(), detail: match[2].trim() };
}

function getStatusMeta(status?: string) {
  const normalized = (status ?? '').toLowerCase();
  if (normalized === 'resolved') {
    return {
      label: 'Đã giải quyết',
      badgeClass: 'border-[#067647]/40 bg-[#067647]/15 text-[#067647]',
      isResolved: true,
    };
  }
  if (normalized === 'underreview' || normalized === 'investigating') {
    return {
      label: 'Đang xem xét',
      badgeClass: 'border-[#175CD3]/40 bg-[#175CD3]/15 text-[#175CD3]',
      isResolved: false,
    };
  }
  return {
    label: status === 'Open' ? 'Chờ xử lý' : status || 'Chờ xử lý',
    badgeClass: 'border-[#B54708]/40 bg-[#B54708]/15 text-[#B54708]',
    isResolved: false,
  };
}

export default function DisputeDetailsModal({
  isOpen,
  onClose,
  commissionId,
  initialDispute,
  commission,
}: DisputeDetailsModalProps) {
  const [dispute, setDispute] = useState<CommissionDispute | null>(initialDispute ?? null);
  const [loading, setLoading] = useState(!initialDispute);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    commissionService
      .getDispute(commissionId)
      .then((result) => {
        if (active) setDispute(result);
      })
      .catch(() => {
        if (active && !initialDispute) setError('Không tải được hồ sơ tranh chấp.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [commissionId, initialDispute, isOpen]);

  if (!isOpen) return null;

  const evidenceUrls = getEvidenceUrls(dispute?.evidenceUrls);
  const { category, detail } = parseReason(dispute?.reason);
  const statusMeta = getStatusMeta(dispute?.status);

  const raisedByLabel = (() => {
    if (!dispute?.raisedById) return 'Thành viên đơn hàng';
    if (commission?.clientId && dispute.raisedById === commission.clientId) {
      return `Khách hàng (@${commission.clientName || 'Client'})`;
    }
    if (commission) {
      return `Họa sĩ (${commission.creatorName || 'chưa rõ'})`;
    }
    return `ID #${dispute.raisedById.slice(0, 8).toUpperCase()}`;
  })();

  const steps = [
    { label: 'Tiếp nhận khiếu nại', done: true, active: false },
    { label: 'Trọng tài xem xét', done: statusMeta.isResolved, active: !statusMeta.isResolved },
    { label: 'Phán quyết & Giải ngân', done: statusMeta.isResolved, active: false },
  ];

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-[#F5F6F8]/75 p-4 backdrop-blur-sm"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="dispute-details-title"
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-[#E7E9EE] bg-white text-[#0B0D12] shadow-2xl"
      >
        <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-[#E7E9EE] bg-[#F9FAFB] px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#B54708]">
                <Scale className="h-3.5 w-3.5" /> Hồ sơ tranh chấp </span>
              {dispute?.id && (
                <span className="font-mono text-[11px] text-[#5C6578]">
                  #DSP-{dispute.id.slice(0, 8).toUpperCase()}
                </span>
              )}
              <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusMeta.badgeClass}`}>
                {statusMeta.label}
              </span>
            </div>
            <h2 id="dispute-details-title" className="mt-1.5 truncate font-h1 text-base font-bold text-[#0B0D12]">
              {commission?.title || `Commission #${commissionId.slice(0, 8).toUpperCase()}`}
            </h2>
            <p className="mt-0.5 text-xs text-[#5C6578]">
              Mã đơn: #CMD-{commissionId.slice(0, 8).toUpperCase()}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hồ sơ tranh chấp"
            className="rounded-lg p-1.5 text-[#5C6578] transition hover:bg-[#FFFFFF] hover:text-[#0B0D12]"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="divide-y divide-[#F5F6F8]">
          {loading ? (
            <p className="py-12 text-center text-sm text-[#5C6578]">Đang tải hồ sơ tranh chấp…</p>
          ) : error ? (
            <p role="alert" className="flex items-center justify-center gap-2 py-10 text-sm text-[#B42318]">
              <AlertCircle className="h-4 w-4" />
              {error}
            </p>
          ) : dispute ? (
            <>
              {/* Stepper tiến trình */}
              <div className="px-6 py-4">
                <div className="grid grid-cols-3 gap-2">
                  {steps.map((step, index) => (
                    <div key={step.label} className="flex items-center gap-2">
                      <span
                        className={`flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                          step.done
                            ? 'bg-[#067647]/20 text-[#067647]'
                            : step.active
                              ? 'bg-[#B54708]/20 text-[#B54708] ring-1 ring-[#B54708]/40'
                              : 'bg-[#FFFFFF] text-[#5C6578]'
                        }`}
                      >
                        {step.done ? '✓' : index + 1}
                      </span>
                      <span
                        className={`text-xs font-medium ${
                          step.done ? 'text-[#067647]' : step.active ? 'text-[#B54708] font-semibold' : 'text-[#5C6578]'
                        }`}
                      >
                        {step.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Thông tin tổng quan */}
              <dl className="grid gap-4 px-6 py-4 text-sm sm:grid-cols-3">
                <div>
                  <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#5C6578]">
                    <UserCheck className="h-3.5 w-3.5 text-[#882221]" /> Người khiếu nại </dt>
                  <dd className="mt-1 text-xs font-semibold text-[#0B0D12]">{raisedByLabel}</dd>
                </div>
                <div>
                  <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#5C6578]">
                    <Clock3 className="h-3.5 w-3.5 text-[#882221]" /> Thời gian gửi </dt>
                  <dd className="mt-1 text-xs font-semibold text-[#0B0D12]">
                    {formatUniformDateTime(dispute.createdAt)}
                  </dd>
                </div>
                <div>
                  <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#5C6578]">
                    <ShieldAlert className="h-3.5 w-3.5 text-[#B54708]" /> Ký quỹ tạm giữ </dt>
                  <dd className="mt-1 text-xs font-bold text-[#B54708]">
                    {commission?.escrowHeldAmount != null
                      ? formatMoney(commission.escrowHeldAmount)
                      : 'Đang tạm khóa'}
                  </dd>
                </div>
              </dl>

              {/* Lý do & mô tả chi tiết */}
              <div className="space-y-2.5 px-6 py-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#5C6578]">
                    <FileText className="h-3.5 w-3.5 text-[#882221]" /> Nội dung khiếu nại </h3>
                  {category && (
                    <span className="rounded-md border border-[#B42318]/35 bg-[#B42318]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#B42318]">
                      {category}
                    </span>
                  )}
                </div>
                <p className="whitespace-pre-wrap rounded-xl bg-[#FFFFFF] p-4 text-sm leading-6 text-[#475467]">
                  {detail || dispute.reason}
                </p>
              </div>

              {/* Bằng chứng */}
              <div className="space-y-3 px-6 py-5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#5C6578]">
                  Bằng chứng đính kèm ({evidenceUrls.length})
                </h3>
                {evidenceUrls.length > 0 ? (
                  <div className="space-y-3">
                    {evidenceUrls.some(isImageUrl) && (
                      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                        {evidenceUrls.filter(isImageUrl).map((url) => (
                          <a
                            key={url}
                            href={url}
                            target="_blank"
                            rel="noreferrer"
                            className="group relative overflow-hidden rounded-xl border border-[#E7E9EE] bg-[#F5F6F8]"
                          >
                            <Image
                              src={url}
                              alt="Bằng chứng tranh chấp"
                              fill
                              unoptimized
                              className="h-28 w-full object-cover transition group-hover:scale-105"
                            />
                            <span className="absolute bottom-1.5 right-1.5 rounded-md bg-[#F2F4F7] px-1.5 py-0.5 text-[10px] text-[#0B0D12]"> Mở ảnh </span>
                          </a>
                        ))}
                      </div>
                    )}
                    {evidenceUrls.filter((u) => !isImageUrl(u)).length > 0 && (
                      <ul className="space-y-1.5">
                        {evidenceUrls
                          .filter((u) => !isImageUrl(u))
                          .map((url) => (
                            <li key={url}>
                              <a
                                href={url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex max-w-full items-center gap-2 break-all text-xs text-[#721C1B] underline hover:text-[#0B0D12]"
                              >
                                <span>{url}</span>
                                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                              </a>
                            </li>
                          ))}
                      </ul>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-[#5C6578]"> Chưa có tệp/liên kết bằng chứng đính kèm. Trọng tài vẫn có thể đối chiếu lịch sử trò chuyện và các bản WIP trong phòng làm việc. </p>
                )}
              </div>

              {/* Phán quyết hoặc thông báo trạng thái chờ */}
              {dispute.resolution || statusMeta.isResolved || dispute.adminNote ? (
                <div className="space-y-2.5 bg-[#067647]/10/[0.04] px-6 py-5">
                  <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#067647]">
                    <CheckCircle2 className="h-4 w-4" />
                    Kết quả xử lý &amp; Phán quyết trọng tài
                  </h3>
                  {dispute.resolution && (
                    <p className="text-sm font-semibold text-[#0B0D12]">Quyết định: {dispute.resolution}</p>
                  )}
                  {dispute.adminNote && (
                    <p className="whitespace-pre-wrap rounded-xl border border-[#E7E9EE] bg-[#F5F6F8] p-3 text-sm text-[#475467]">
                      <strong className="text-[#0B0D12]">Ghi chú phán quyết:</strong> {dispute.adminNote}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-4 pt-1 text-xs text-[#5C6578]">
                    {dispute.clientRefundAmount != null && (
                      <span>
                        Hoàn khách:{' '}
                        <strong className="text-[#0B0D12]">{formatMoney(dispute.clientRefundAmount)}</strong>
                      </span>
                    )}
                    {dispute.artistPayAmount != null && (
                      <span>
                        Họa sĩ nhận:{' '}
                        <strong className="text-[#0B0D12]">{formatMoney(dispute.artistPayAmount)}</strong>
                      </span>
                    )}
                    {dispute.resolvedAt && (
                      <span className="text-[#5C6578]">
                        Giải quyết lúc: {formatUniformDateTime(dispute.resolvedAt)}
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="bg-[#B54708]/10/[0.05] px-6 py-4 text-xs leading-5 text-[#B54708]">
                  <strong>Trạng thái bảo vệ ký quỹ:</strong> Tiền ký quỹ đang được hệ thống tạm khóa an toàn. Trọng tài sàn sẽ xem xét lịch sử trao đổi, tiến độ các mốc và bằng chứng liên quan trước khi đưa ra phán quyết cuối cùng. </div>
              )}
            </>
          ) : (
            <p className="py-10 text-center text-sm text-[#5C6578]">Đơn này chưa có hồ sơ tranh chấp.</p>
          )}
        </div>

        <footer className="flex justify-end border-t border-[#F5F6F8] px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#E7E9EE] px-4 py-2 text-xs font-semibold text-[#475467] transition hover:bg-[#FFFFFF]"
          > Đóng </button>
        </footer>
      </section>
    </div>
  );
}
