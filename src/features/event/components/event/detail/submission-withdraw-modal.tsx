'use client';

import React from 'react';
import { AlertTriangle, X, Trash2, ArrowLeft } from 'lucide-react';
import { useLanguage } from '@/context/language-context';

interface SubmissionWithdrawModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  isSubmitting?: boolean;
  artworkTitle?: string;
}

export function SubmissionWithdrawModal({
  isOpen,
  onClose,
  onConfirm,
  isSubmitting = false,
  artworkTitle,
}: SubmissionWithdrawModalProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
        onClick={isSubmitting ? undefined : onClose}
      />

      {/* Modal Dialog */}
      <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-[#E7E9EE] bg-white text-[#0B0D12] shadow-2xl transition-all">
        {/* Header */}
        <div className="relative flex items-center justify-between border-b border-[#E7E9EE] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#FDA29B] bg-[#FEF3F2] text-[#D92D20]">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h3 className="m-0 text-base font-semibold text-[#0B0D12]">
                {isVie ? 'Rút bài dự thi' : 'Withdraw Submission'}
              </h3>
              <p className="m-0 text-xs text-[#667085]">
                {isVie ? 'Xác nhận hủy tham gia cuộc thi' : 'Confirm contest entry withdrawal'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label={isVie ? 'Đóng' : 'Close'}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E7E9EE] bg-white text-[#667085] transition hover:bg-[#F9FAFB] hover:text-[#0B0D12] disabled:opacity-50 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body Content */}
        <div className="relative space-y-4 px-6 py-5">
          {artworkTitle && (
            <div className="rounded-xl border border-[#E7E9EE] bg-[#F9FAFB] p-3 text-xs">
              <span className="text-[#667085]">{isVie ? 'Tác phẩm:' : 'Artwork:'} </span>
              <span className="font-semibold text-[#0B0D12]">{artworkTitle}</span>
            </div>
          )}

          <p className="m-0 text-sm leading-relaxed text-[#667085]">
            {isVie
              ? 'Bạn có chắc chắn muốn rút bài dự thi này khỏi cuộc thi? Tác phẩm sẽ không còn xuất hiện trong danh sách chấm điểm và bình chọn.'
              : 'Are you sure you want to withdraw your submission from this contest? It will no longer be considered for judging or community voting.'}
          </p>

          <div className="rounded-xl border border-[#F79009]/35 bg-[#FEF3C7]/45 p-3.5 text-xs text-[#B54708]">
            <p className="m-0 leading-relaxed">
              {isVie
                ? 'Bạn vẫn có thể nộp lại tác phẩm này hoặc một tác phẩm mới bất kỳ lúc nào trước khi thời hạn nhận bài kết thúc.'
                : 'You can resubmit this or a different artwork anytime before the submission window closes.'}
            </p>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="relative flex items-center justify-end gap-2.5 border-t border-[#E7E9EE] bg-[#F9FAFB] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E9EE] bg-white px-4 py-2 text-xs font-semibold text-[#0B0D12] transition hover:bg-[#F9FAFB] disabled:opacity-50 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{isVie ? 'Giữ lại bài thi' : 'Keep Submission'}</span>
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isSubmitting}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#D92D20] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#B42318] disabled:opacity-50 cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                <span>{isVie ? 'Đang rút bài…' : 'Withdrawing…'}</span>
              </>
            ) : (
              <>
                <Trash2 className="h-3.5 w-3.5" />
                <span>{isVie ? 'Xác nhận rút bài' : 'Confirm Withdrawal'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
