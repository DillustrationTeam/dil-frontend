'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, Upload, FileImage, CheckCircle2, ShieldAlert } from 'lucide-react';
import { commissionService } from '@/services/commission.service';
import { extractErrorMessage } from '@/lib/api-client';

interface SubmitMilestoneModalProps {
  isOpen: boolean;
  onClose: () => void;
  commissionId: string;
  milestoneId: string;
  milestoneTitle: string;
  isRevision?: boolean;
  onSuccess?: (action: 'submitted' | 'resubmitted') => void;
}

export default function SubmitMilestoneModal({
  isOpen,
  onClose,
  commissionId,
  milestoneId,
  milestoneTitle,
  isRevision = false,
  onSuccess,


}: SubmitMilestoneModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [creatorNote, setCreatorNote] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [uploaded, setUploaded] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const successTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Reset form & success state whenever the modal opens or switches milestone
  useEffect(() => {
    if (isOpen) {
      setUploaded(false);
      setFile(null);
      setCreatorNote('');
      setError('');
      setIsUploading(false);
    }
    return () => {
      if (successTimerRef.current) {
        clearTimeout(successTimerRef.current);
        successTimerRef.current = null;
      }
    };
  }, [isOpen, milestoneId]);
  // Ảnh xem trước: object URL chỉ sống trong phiên modal, thu hồi khi đổi tệp hoặc đóng.
  const previewUrl = useMemo(
    () => (file && file.type.startsWith('image/') ? URL.createObjectURL(file) : null),
    [file],
  );
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);


  if (!isOpen) return null;

  const validateAndSetFile = (candidate: File | null | undefined) => {
    if (!candidate) return;
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    const lowerName = candidate.name.toLowerCase();
    const validExt = lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg') || lowerName.endsWith('.png') || lowerName.endsWith('.webp');
    if ((!candidate.type || !allowedTypes.includes(candidate.type.toLowerCase())) && !validExt) {
      setError('Chỉ hỗ trợ ảnh định dạng JPEG, PNG hoặc WEBP.');
      return;
    }
    if (candidate.size <= 0) {
      setError('Tệp ảnh không hợp lệ (dung lượng 0 B).');
      return;
    }
    if (candidate.size > 25 * 1024 * 1024) {
      setError('Ảnh phác thảo vượt quá giới hạn tối đa 25 MB.');
      return;
    }
    setError('');
    setFile(candidate);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    validateAndSetFile(e.target.files?.[0]);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    validateAndSetFile(e.dataTransfer.files?.[0]);
  };

  const handleUpload = async () => {
    if (!file) return;
    setIsUploading(true);
    setError('');
    try {
      await commissionService.submitMilestone(commissionId, milestoneId, file, creatorNote);
      setUploaded(true);
      if (successTimerRef.current) clearTimeout(successTimerRef.current);
      successTimerRef.current = setTimeout(() => {
        if (onSuccess) onSuccess(isRevision ? 'resubmitted' : 'submitted');
      }, 900);
    } catch (cause) {
      setError(extractErrorMessage(cause, 'Không thể tải bản phác thảo lên. Vui lòng thử lại.'));
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-[#0B0D12]/45 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-lg bg-white border border-[#E7E9EE] rounded-lg shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#E7E9EE] flex items-center justify-between bg-[#F9FAFB]">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#F7ECEC] text-[#882221] flex items-center justify-center border border-[#E9CDCC]">
              <Upload className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#0B0D12]">Nộp bản phác thảo (WIP)</h3>
              <p className="text-xs text-[#5C6578]">{milestoneTitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white border border-[#E7E9EE] text-[#5C6578] hover:bg-[#F5F6F8] hover:text-[#0B0D12] flex items-center justify-center transition-colors"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-4">
          {error && (
            <p role="alert" className="p-3 rounded-xl bg-[#B42318]/10 border border-[#B42318]/30 text-xs text-[#B42318]">
              {error}
            </p>
          )}
          {!uploaded ? (
            <>
              {/* Drag Drop Area */}
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className="flex min-h-[168px] flex-col items-center justify-center border-2 border-dashed border-[#D0D5DD] hover:border-[#882221]/50 hover:bg-[#F7ECEC]/25 bg-[#F9FAFB] rounded-xl p-6 text-center transition-all cursor-pointer"
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  className="hidden"
                  accept="image/jpeg,image/png,image/webp"
                />
                {file ? (
                  previewUrl ? (
                    // Ảnh thay đúng chỗ hai dòng hướng dẫn: khung giữ nguyên, ảnh fit bên trong.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={previewUrl} alt={file.name} className="mx-auto max-h-[140px] w-full object-contain" />
                  ) : (
                    <div className="text-[#067647]">
                      <FileImage className="w-8 h-8 mx-auto mb-2" />
                      <p className="text-xs font-semibold break-all">{file.name}</p>
                      <p className="text-[11px] text-[#5C6578] mt-1">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                    </div>
                  )
                ) : (
                  <>
                    <div className="w-10 h-10 rounded-xl bg-[#F7ECEC] border border-[#E9CDCC] text-[#882221] flex items-center justify-center mx-auto mb-2.5">
                      <Upload className="w-5 h-5" />
                    </div>
                    <p className="text-xs font-semibold text-[#0B0D12]">Kéo thả ảnh phác thảo vào đây hoặc bấm để chọn</p>
                    <p className="text-[11px] text-[#5C6578] mt-1">Hỗ trợ JPEG, PNG, WEBP (tối đa 25 MB). Hệ thống tự động đóng thủy vân bảo vệ.</p>
                  </>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#5C6578] uppercase tracking-wider mb-1.5">
                  Ghi chú của họa sĩ gửi khách hàng
                </label>
                <textarea
                  rows={3}
                  value={creatorNote}
                  onChange={(e) => setCreatorNote(e.target.value)}
                  placeholder="Giải thích hướng vẽ, điểm đã chỉnh sửa hoặc câu hỏi cho khách..."
                  className="w-full p-3 bg-white border border-[#E7E9EE] rounded-xl text-xs text-[#0B0D12] placeholder:text-[#5C6578] focus:outline-none focus:border-[#E9CDCC] focus:ring-2 focus:ring-[#882221]/15"
                />
              </div>

              <div className="p-3 bg-[#F9FAFB] border border-[#E7E9EE] rounded-xl flex items-center gap-2.5 text-[#475467] text-[11px]">
                <ShieldAlert className="w-4 h-4 shrink-0 text-[#882221]" />
                <span>Thủy vân bảo vệ sẽ được áp dụng tự động lên bản xem trước. Tệp gốc được lưu riêng tư an toàn.</span>
              </div>
            </>
          ) : (
            <div className="py-8 text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-full bg-[#067647]/20 text-[#067647] flex items-center justify-center border border-[#067647]/40">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-bold text-[#0B0D12]">Đã nộp bản phác thảo!</h4>
              <p className="text-xs text-[#5C6578]">Khách hàng đã nhận thông báo để kiểm tra &amp; phản hồi.</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#E7E9EE] bg-[#F9FAFB] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-[9px] text-[13px] font-semibold border border-[#E7E9EE] bg-white text-[#0B0D12] hover:bg-[#F5F6F8] transition-colors"
          >
            {uploaded ? 'Đóng' : 'Hủy'}
          </button>
          {!uploaded && (
            <button
              type="button"
              onClick={handleUpload}
              disabled={isUploading || !file}
              className="h-9 px-4 rounded-[9px] text-[13px] font-semibold bg-[#882221] hover:bg-[#721C1B] text-white shadow-sm transition-colors flex items-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {isUploading ? (
                <span>Đang tải lên...</span>
              ) : (
                <>
                  <Upload className="w-4 h-4" /> Nộp phác thảo
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
