'use client';

import React from 'react';
import { X, ShieldAlert } from 'lucide-react';
import { useLanguage } from '@/context/language-context';

interface SubmissionModalJuryNoticeProps {
  onClose: () => void;
  eventTitle: string;
}

export function SubmissionModalJuryNotice({ onClose, eventTitle }: SubmissionModalJuryNoticeProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg rounded-2xl border border-[#E7E9EE] bg-white p-7 text-center shadow-2xl space-y-4">
        <button
          type="button"
          onClick={onClose}
          aria-label={isVie ? 'Đóng' : 'Close'}
          className="absolute top-4 right-4 flex size-8 items-center justify-center rounded-lg border border-[#E7E9EE] bg-white text-[#667085] hover:text-[#0B0D12] hover:bg-[#F9FAFB] transition cursor-pointer"
        >
          <X size={16} />
        </button>
        <div className="flex size-12 items-center justify-center rounded-full bg-[#F7ECEC] text-[#882221] mx-auto">
          <ShieldAlert size={24} />
        </div>
        <h3 className="m-0 text-lg font-semibold text-[#0B0D12]">
          {isVie ? 'Không cho phép gửi bài dự thi' : 'Submission Not Permitted'}
        </h3>
        <p className="m-0 text-sm text-[#667085] leading-relaxed">
          {isVie ? (
            <>
              Bạn hiện đang tham gia với tư cách thành viên{' '}
              <strong className="text-[#0B0D12]">Hội đồng Giám khảo (Trưởng ban / Giám khảo)</strong> của cuộc thi{' '}
              <strong className="text-[#0B0D12]">{eventTitle}</strong>. Quy chế cuộc thi của Dillustration nghiêm cấm các thành viên hội đồng giám khảo tham gia dự thi nhằm bảo đảm tính công tâm tuyệt đối.
            </>
          ) : (
            <>
              You are currently serving as a member of the{' '}
              <strong className="text-[#0B0D12]">Jury Panel (Head Jury / Jury)</strong> for{' '}
              <strong className="text-[#0B0D12]">{eventTitle}</strong>. Dillustration competition policies strictly prohibit jury panel members from submitting entries to ensure complete impartiality.
            </>
          )}
        </p>
        <div className="pt-2">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-[#882221] text-white font-semibold text-xs hover:bg-[#701B1A] transition cursor-pointer"
          >
            {isVie ? 'Đóng thông báo' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}
