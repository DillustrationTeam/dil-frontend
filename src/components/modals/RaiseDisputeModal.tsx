'use client';

import React, { useState } from 'react';
import { X, ShieldAlert, AlertCircle, CheckCircle2, Link as LinkIcon } from 'lucide-react';
import { commissionService } from '@/services/commission.service';
import { extractErrorMessage } from '@/lib/api-client';
import { useLanguage } from '@/context/language-context';

interface RaiseDisputeModalProps {
  isOpen: boolean;
  onClose: () => void;
  commissionId: string;
  onSuccess?: () => void;
}

export default function RaiseDisputeModal({
  isOpen,
  onClose,
  commissionId,
  onSuccess,
}: RaiseDisputeModalProps) {
  const [reasonCategory, setReasonCategory] = useState('');
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [details, setDetails] = useState('');
  const [evidenceUrlInput, setEvidenceUrlInput] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async () => {
    setReasonError(null);
    setSubmitError(null);

    if (!reasonCategory) {
      setReasonError('Vui lòng chọn loại lý do khiếu nại.');
      return;
    }

    if (!details.trim()) {
      setReasonError('Vui lòng mô tả chi tiết lý do khiếu nại.');
      return;
    }

    setIsSubmitting(true);
    try {
      const fullReason = `[${reasonCategory}] ${details.trim()}`;
      const evidenceUrls = evidenceUrlInput.trim()
        ? evidenceUrlInput
            .split('\n')
            .map((url) => url.trim())
            .filter((url) => url.length > 0)
        : undefined;

      await commissionService.createDispute(commissionId, {
        reason: fullReason,
        evidenceUrls,
      });

      setSuccess(true);
      setTimeout(() => {
        if (onSuccess) onSuccess();
      }, 1500);
    } catch (error: unknown) {
      console.error(error);
      setSubmitError(extractErrorMessage(error, 'Không thể gửi đơn khiếu nại tranh chấp.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-[#FFFFFF]/80 backdrop-blur-md animate-fadeIn">
      <div className="relative w-full max-w-lg bg-white border border-[#E7E9EE] shadow-2xl overflow-hidden rounded-lg">

        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E7E9EE] flex items-center justify-between bg-[#FFFFFF]/80">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#B54708]/20 text-[#B54708] flex items-center justify-center border border-[#B54708]/40">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-space-grotesk font-bold text-[#0B0D12]">Gửi Khiếu Nại Tranh Chấp</h3>
              <p className="text-[11px] text-[#5C6578]">Yêu cầu Ban Quản trị / Trọng tài can thiệp giải quyết</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#FFFFFF] border border-[#E7E9EE] text-[#5C6578] hover:text-[#0B0D12] flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          {!success ? (
            <>
              <div className="p-3.5 bg-[#B54708]/10 border border-[#B54708]/40 rounded-xl flex items-start gap-2.5 text-[#B54708] text-xs leading-relaxed">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#B54708]" />
                <span>
                  Khi gửi khiếu nại, trạng thái ký quỹ của đơn hàng sẽ bị tạm khóa (`Disputed`). Trọng tài sàn sẽ thẩm định lịch sử trò chuyện, các mốc phác thảo và bằng chứng để đưa ra phán quyết công bằng.
                </span>
              </div>

              <div>
                <label className="block text-[11px] font-space-grotesk font-bold text-[#5C6578] uppercase tracking-wider mb-2"> Phân loại mâu thuẫn <span className="text-[#B54708]">*</span>
                </label>
                <select
                  value={reasonCategory}
                  onChange={(e) => {
                    setReasonCategory(e.target.value);
                    if (reasonError) setReasonError(null);
                  }}
                  className={`w-full p-3 bg-[#FFFFFF] rounded-xl text-xs text-[#0B0D12] focus:outline-none transition-all ${
                    reasonError && !reasonCategory
                      ? 'border-2 border-[#B54708]/40'
                      : 'border border-[#E7E9EE] focus:border-[#882221] focus:ring-1 focus:ring-[#882221]'
                  }`}
                >
                  <option value="" disabled className="bg-[#FFFFFF] text-[#5C6578]">{isVie ? 'Chọn lý do khiếu nại...' : 'Select a dispute reason...'}</option>
                  <option value="Họa sĩ vi phạm cam kết / đề bài" className="bg-[#FFFFFF] text-[#0B0D12] py-2">{isVie ? 'Họa sĩ vẽ không đúng thỏa thuận đề bài ban đầu' : "Creator's work does not match the original brief"}</option>
                  <option value="Trễ hạn chót (Missed hạn chót)" className="bg-[#FFFFFF] text-[#0B0D12] py-2">{isVie ? 'Quá hạn chót hoàn thành mà không có thỏa thuận' : 'Deadline passed without an agreed extension'}</option>
                  <option value="Nghi vấn AI / Chất lượng kém" className="bg-[#FFFFFF] text-[#0B0D12] py-2">{isVie ? 'Nghi vấn tác phẩm sử dụng AI hoặc kém chất lượng' : 'Suspected AI-generated or low-quality artwork'}</option>
                  <option value="Không thống nhất được mốc nghiệm thu" className="bg-[#FFFFFF] text-[#0B0D12] py-2">{isVie ? 'Bất đồng ý kiến không thể duyệt/sửa mốc phác thảo' : 'Unable to agree on approving or revising the sketch milestone'}</option>
                  <option value="Khách hàng yêu cầu vượt phạm vi hợp đồng" className="bg-[#FFFFFF] text-[#0B0D12] py-2">{isVie ? 'Khách hàng đòi hỏi yêu cầu ngoài thỏa thuận ban đầu' : 'Client requested work beyond the original agreement'}</option>
                  <option value="Lý do khác" className="bg-[#FFFFFF] text-[#0B0D12] py-2">{isVie ? 'Lý do khác' : 'Other reason'}</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-space-grotesk font-bold text-[#5C6578] uppercase tracking-wider mb-2"> Mô tả chi tiết nội dung khiếu nại <span className="text-[#B54708]">*</span>
                </label>
                <textarea
                  rows={4}
                  value={details}
                  onChange={(e) => {
                    setDetails(e.target.value);
                    if (reasonError) setReasonError(null);
                  }}
                  placeholder="Ghi rõ diễn biến sự việc, các điểm mâu thuẫn và nguyện vọng mong muốn giải quyết..."
                  className={`w-full p-3 bg-[#FFFFFF] rounded-xl text-xs text-[#0B0D12] text-[#5C6578] focus:outline-none transition-all ${
                    reasonError && !details.trim()
                      ? 'border-2 border-[#B54708]/40'
                      : 'border border-[#E7E9EE] focus:border-[#882221] focus:ring-1 focus:ring-[#882221]'
                  }`}
                />
                {reasonError && (
                  <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs text-[#B54708] font-medium">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {reasonError}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-space-grotesk font-bold text-[#5C6578] uppercase tracking-wider mb-2"> Link Bằng chứng đính kèm (Không bắt buộc, mỗi link 1 dòng) </label>
                <div className="relative">
                  <textarea
                    rows={2}
                    value={evidenceUrlInput}
                    onChange={(e) => setEvidenceUrlInput(e.target.value)}
                    placeholder="https://drive.google.com/...\nhttps://imgur.com/..."
                    className="w-full p-3 pl-9 bg-[#FFFFFF] border border-[#E7E9EE] rounded-xl text-xs text-[#0B0D12] text-[#5C6578] focus:outline-none focus:border-[#882221] focus:ring-1 focus:ring-[#882221] transition-all font-mono"
                  />
                  <LinkIcon className="w-4 h-4 text-[#5C6578] absolute left-3 top-3.5" />
                </div>
              </div>

              {/* Inline API Error Banner */}
              {submitError && (
                <div role="alert" className="p-3.5 bg-[#B42318]/10 border border-[#B42318]/40 rounded-xl flex items-start gap-2.5 text-[#B42318] text-xs">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#B42318]" />
                  <div>
                    <p className="font-bold text-[#B42318]">Gửi khiếu nại thất bại</p>
                    <p className="mt-0.5 text-xs text-[#B42318]">{submitError}</p>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="py-8 text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-full bg-[#067647]/20 text-[#067647] flex items-center justify-center border border-[#067647]/40">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-bold text-[#0B0D12]">Đã gửi đơn khiếu nại thành công!</h4>
              <p className="text-xs text-[#5C6578]">Hồ sơ đã được chuyển tới Ban Trọng tài. Tiền ký quỹ đã được tạm khóa để chờ thẩm định.</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[#E7E9EE] bg-[#FFFFFF]/90 flex justify-end gap-2.5 items-center">
          <button
            onClick={onClose}
            className="h-9 px-4 rounded-[9px] text-[13px] font-semibold border border-[#E7E9EE] bg-white text-[#0B0D12] hover:bg-[#F5F6F8] transition-colors"
          >
            {success ? 'Đóng' : 'Hủy bỏ'}
          </button>
          {!success && (
            <button
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="h-9 px-4 rounded-[9px] text-[13px] font-semibold bg-[#B54708] hover:bg-[#93370D] text-white shadow-sm transition-colors flex items-center gap-2 disabled:opacity-45"
            >
              {isSubmitting ? 'Đang gửi...' : 'Gửi đơn khiếu nại'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
