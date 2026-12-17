'use client';

import React from 'react';
import { MonitorUp } from 'lucide-react';
import { useLanguage } from '@/context/language-context';

interface SubmissionModalFileUploaderProps {
  localPreviewUrl: string | null;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveFile: () => void;
}

export function SubmissionModalFileUploader({
  localPreviewUrl,
  fileInputRef,
  onFileChange,
  onRemoveFile,
}: SubmissionModalFileUploaderProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-medium text-[#344054] mb-2">
          {isVie
            ? 'Chọn tệp hình ảnh từ máy tính của bạn'
            : 'Select Artwork File from Your PC (Local Storage)'}{' '}
          <span className="text-[#F04438]">*</span>
        </label>

        <input
          type="file"
          ref={fileInputRef}
          onChange={onFileChange}
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
        />

        {localPreviewUrl ? (
          <div className="relative aspect-video w-full rounded-xl overflow-hidden border border-[#E7E9EE] bg-[#F9FAFB] group">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={localPreviewUrl} alt="Preview" className="size-full object-contain" />
            <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="rounded-lg bg-[#882221] px-3.5 py-2 text-xs font-semibold text-white shadow-sm cursor-pointer hover:bg-[#701B1A] transition"
              >
                {isVie ? 'Đổi hình ảnh' : 'Change Image'}
              </button>
              <button
                type="button"
                onClick={onRemoveFile}
                className="rounded-lg bg-[#D92D20] px-3.5 py-2 text-xs font-semibold text-white shadow-sm cursor-pointer hover:bg-[#B42318] transition"
              >
                {isVie ? 'Gỡ bỏ' : 'Remove'}
              </button>
            </div>
          </div>
        ) : (
          <div
            onClick={() => fileInputRef.current?.click()}
            className="flex flex-col items-center justify-center py-9 px-6 rounded-xl border-2 border-dashed border-[#E7E9EE] bg-[#F9FAFB] hover:border-[#882221]/60 transition cursor-pointer"
          >
            <div className="flex size-12 items-center justify-center rounded-full bg-[#F7ECEC] text-[#882221] mb-3">
              <MonitorUp size={22} />
            </div>
            <p className="m-0 text-sm font-semibold text-[#0B0D12]">
              {isVie
                ? 'Nhấp hoặc kéo thả tác phẩm từ máy tính của bạn'
                : 'Click or drag & drop artwork from your PC'}
            </p>
            <p className="m-0 text-xs text-[#667085] mt-1">
              {isVie
                ? 'Hỗ trợ PNG, JPG, JPEG, WEBP (Tối đa 25MB)'
                : 'Supports PNG, JPG, JPEG, WEBP (Max 25MB)'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
