'use client';

import React from 'react';
import { FolderHeart, MonitorUp } from 'lucide-react';
import { useLanguage } from '@/context/language-context';

export type SubmissionMode = 'existing' | 'upload';

interface SubmissionModalNavProps {
  mode: SubmissionMode;
  setMode: (mode: SubmissionMode) => void;
}

export function SubmissionModalNav({ mode, setMode }: SubmissionModalNavProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  return (
    <div className="flex border-b border-[#E7E9EE] px-6 bg-[#F9FAFB]">
      <button
        type="button"
        onClick={() => setMode('existing')}
        className={`flex items-center gap-2 border-b-2 py-3 px-4 text-xs font-semibold transition cursor-pointer ${
          mode === 'existing'
            ? 'border-[#882221] text-[#882221]'
            : 'border-transparent text-[#667085] hover:text-[#0B0D12]'
        }`}
      >
        <FolderHeart size={15} />
        <span>{isVie ? 'Chọn từ tác phẩm của tôi' : 'Select from My Artworks'}</span>
      </button>

      <button
        type="button"
        onClick={() => setMode('upload')}
        className={`flex items-center gap-2 border-b-2 py-3 px-4 text-xs font-semibold transition cursor-pointer ${
          mode === 'upload'
            ? 'border-[#882221] text-[#882221]'
            : 'border-transparent text-[#667085] hover:text-[#0B0D12]'
        }`}
      >
        <MonitorUp size={15} />
        <span>{isVie ? 'Tải lên từ máy tính' : 'Upload from PC'}</span>
      </button>
    </div>
  );
}
