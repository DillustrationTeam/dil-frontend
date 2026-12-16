'use client';

import React, { useState } from 'react';
import { X, MessageSquare, CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { commissionService } from '@/services/commission.service';
import { extractErrorMessage } from '@/lib/api-client';
import { parseReviewComment } from '@/features/chat/components/workroom/workroom-utils';

interface CreatorReplyModalProps {
  isOpen: boolean;
  onClose: () => void;
  commissionId: string;
  reviewComment?: string;
  reviewRating?: number;
  onSuccess?: () => void;
}

export default function CreatorReplyModal({
  isOpen,
  onClose,
  commissionId,
  reviewComment,
  reviewRating = 5,
  onSuccess,
}: CreatorReplyModalProps) {
  const [reply, setReply] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const parsedReview = reviewComment ? parseReviewComment(reviewComment) : null;

  const handleSubmit = async () => {
    const trimmed = reply.trim();
    if (!trimmed) {
      setErrorMsg('Vui lòng nhập nội dung phản hồi đánh giá.');
      return;
    }
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      await commissionService.replyReview(commissionId, trimmed);
      setSubmitted(true);
      setTimeout(() => {
        if (onSuccess) onSuccess();
      }, 1500);
    } catch (error) {
      console.error(error);
      const msg = extractErrorMessage(error, 'Không thể gửi phản hồi đánh giá. Vui lòng thử lại.');
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderStars = (count: number) =>
    Array.from({ length: 5 }, (_, i) => (
      <span key={i} className={i < count ? 'text-[#B54708]' : 'text-[#D0D5DD]'}>★</span>
    ));

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-[#0B0D12]/45 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-md bg-white border border-[#E7E9EE] rounded-lg shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#E7E9EE] flex items-center justify-between bg-[#F9FAFB]">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#F7ECEC] text-[#882221] flex items-center justify-center border border-[#E9CDCC]">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#0B0D12]">Phản hồi đánh giá</h3>
              <p className="text-xs text-[#5C6578]">Phản hồi công khai của họa sĩ</p>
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

        {/* Content */}
        <div className="p-6 space-y-4">
          {!submitted ? (
            <>
              {/* Client Review Preview */}
              {parsedReview && (
                <div className="p-4 bg-[#FFFFFF] border border-[#E7E9EE] rounded-2xl space-y-2">
                  <div className="flex text-base">{renderStars(reviewRating)}</div>
                  {parsedReview.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {parsedReview.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-lg border border-[#882221]/25 bg-[#882221]/10 px-2 py-0.5 text-[11px] font-medium text-[#0B0D12]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                  {parsedReview.body && (
                    <p className="text-xs text-[#0B0D12]/80 italic">&ldquo;{parsedReview.body}&rdquo;</p>
                  )}
                </div>
              )}

              <div>
                <label className="block text-[11px] font-space-grotesk font-bold text-[#5C6578] uppercase tracking-wider mb-1.5">
                  Nội dung phản hồi
                </label>
                <textarea
                  rows={5}
                  value={reply}
                  onChange={(e) => {
                    setReply(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="Cảm ơn khách hàng, giải thích thêm hoặc chia sẻ về quá trình thực hiện tác phẩm..."
                  className="w-full p-3.5 bg-white border border-[#E7E9EE] rounded-xl text-sm text-[#0B0D12] placeholder:text-[#5C6578] focus:outline-none focus:border-[#E9CDCC] focus:ring-2 focus:ring-[#882221]/15"
                />
                <p className="text-[10px] text-[#5C6578] mt-1">Phản hồi này sẽ hiển thị công khai trên hồ sơ họa sĩ của bạn.</p>
                {errorMsg && (
                  <p className="mt-2 rounded-xl border border-[#B42318]/30 bg-[#B42318]/10 px-3 py-2 text-xs text-[#B42318]">
                    {errorMsg}
                  </p>
                )}
              </div>
            </>
          ) : (
            <div className="py-8 text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-full bg-[#067647]/20 text-[#067647] flex items-center justify-center border border-[#067647]/40">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-bold text-[#0B0D12]">Đã đăng phản hồi!</h4>
              <p className="text-xs text-[#5C6578]">Phản hồi của bạn đã được hiển thị trên hồ sơ họa sĩ.</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[#E7E9EE] bg-[#FFFFFF]/80 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold border border-[#E7E9EE] text-[#5C6578] hover:bg-[#FFFFFF]"
          >
            {submitted ? 'Đóng' : 'Hủy'}
          </button>
          {!submitted && (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting || !reply.trim()}
              className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#882221] hover:bg-[#721C1B] text-[#FFFFFF] shadow-md transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? 'Đang gửi...' : (
                <><MessageSquare className="w-4 h-4" /> Đăng phản hồi</>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
