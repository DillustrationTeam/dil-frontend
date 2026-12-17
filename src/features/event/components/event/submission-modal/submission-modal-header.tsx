'use client';

import React from 'react';
import { Sparkles, X } from 'lucide-react';
import { useLanguage } from '@/context/language-context';

interface SubmissionModalHeaderProps {
  isEditing: boolean;
  eventTitle: string;
  onClose: () => void;
}

export function SubmissionModalHeader({ isEditing, eventTitle, onClose }: SubmissionModalHeaderProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  return (
    <div className="flex items-center justify-between border-b border-[#E7E9EE] px-6 py-4 bg-white">
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#F7ECEC] text-[#882221]">
          <Sparkles size={18} />
        </div>
        <div className="min-w-0">
          <h3 className="m-0 text-base font-semibold text-[#0B0D12]">
            {isEditing
              ? (isVie ? 'Chỉnh sửa bài dự thi' : 'Edit Contest Entry')
              : (isVie ? 'Nộp tác phẩm dự thi' : 'Submit Contest Artwork')}
          </h3>
          <p className="m-0 mt-0.5 text-xs text-[#667085] line-clamp-1">{eventTitle}</p>
        </div>
      </div>

      <button
        type="button"
        onClick={onClose}
        aria-label={isVie ? 'Đóng' : 'Close'}
        className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#E7E9EE] bg-white text-[#667085] hover:bg-[#F9FAFB] hover:text-[#0B0D12] transition cursor-pointer"
      >
        <X size={16} />
      </button>
    </div>
  );
}
