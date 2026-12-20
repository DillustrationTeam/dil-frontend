'use client';

import React, { useState, useEffect, useRef } from 'react';
import { X, Star, CheckCircle2, Award, Heart, MessageSquare, Wallet, Gift, AlertCircle } from 'lucide-react';
import { commissionService } from '@/services/commission.service';
import { walletService } from '@/services/wallet.service';
import { extractErrorMessage } from '@/lib/api-client';
import { parseReviewComment } from '@/features/chat/components/workroom/workroom-utils';

interface ReviewRatingModalProps {
  isOpen: boolean;
  onClose: () => void;
  commissionId: string;
  creatorName?: string;
  existingReview?: {
    rating: number;
    comment?: string | null;
    createdAt?: string | null;
  } | null;
  onReviewSubmitted?: () => void;
}

const RATING_LABELS: Record<number, string> = {
  5: 'Xuất sắc — Vượt trên cả mong đợi! 🌟',
  4: 'Rất hài lòng — Tác phẩm chất lượng cao ✨',
  3: 'Tốt — Đúng theo yêu cầu & thỏa thuận 👍',
  2: 'Chưa hài lòng — Cần cải thiện tiến độ / giao tiếp ⚠️',
  1: 'Không hài lòng — Không đạt kỳ vọng ❌',
};

const QUICK_TAGS = [
  '⚡ Đúng tiến độ',
  '💬 Giao tiếp tận tâm',
  '🎨 Nét vẽ sắc nét',
  '✨ Chỉnh sửa chu đáo',
  '💖 Muốn hợp tác lại',
];

function formatVND(amount: number) {
  return amount.toLocaleString('vi-VN') + ' đ';
}

export default function ReviewRatingModal({
  isOpen,
  onClose,
  commissionId,
  creatorName = 'Họa sĩ',
  existingReview,
  onReviewSubmitted,
}: ReviewRatingModalProps) {
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [reviewText, setReviewText] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Tip state
  const [selectedTip, setSelectedTip] = useState<number>(0);
  const [isCustomTip, setIsCustomTip] = useState(false);
  const [customTipInput, setCustomTipInput] = useState('');
  const [tipMessage, setTipMessage] = useState('');
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [isLoadingWallet, setIsLoadingWallet] = useState(false);
  const [tipSuccessInfo, setTipSuccessInfo] = useState<{ amount: number; remaining: number } | null>(null);
  const reviewCreatedRef = useRef(false);

  // Fetch wallet balance when opening modal
  useEffect(() => {
    if (isOpen) {
      setIsLoadingWallet(true);
      walletService.getMine()
        .then((res) => {
          if (res?.wallet?.balance !== undefined) {
            setWalletBalance(res.wallet.balance);
          }
        })
        .catch(() => {
          // silently ignore
        })
        .finally(() => {
          setIsLoadingWallet(false);
        });
    }
  }, [isOpen]);

  useEffect(() => {
    if (existingReview) {
      setRating(existingReview.rating || 5);
      setReviewText(existingReview.comment || '');
      setSelectedTip(50000);
    } else {
      setSelectedTip(0);
      setReviewText('');
      setSelectedTags([]);
    }
  }, [existingReview]);

  if (!isOpen) return null;

  const effectiveTip = isCustomTip
    ? (parseInt(customTipInput.replace(/\D/g, ''), 10) || 0)
    : selectedTip;

  const isBalanceInsufficient = walletBalance !== null && effectiveTip > 0 && effectiveTip > walletBalance;

  // Toggle tag purely in state — NEVER pollute or modify reviewText textarea!
  const handleToggleTag = (tag: string) => {
    if (selectedTags.includes(tag)) {
      setSelectedTags(selectedTags.filter((t) => t !== tag));
    } else {
      setSelectedTags([...selectedTags, tag]);
    }
  };

  const handleCloseModal = () => {
    if (reviewCreatedRef.current) {
      reviewCreatedRef.current = false;
      onReviewSubmitted?.();
    }
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (effectiveTip > 0 && effectiveTip < 1000) {
      setErrorMessage('Số tiền tip tối thiểu là 1.000 đ.');
      return;
    }
    if (effectiveTip > 100_000_000) {
      setErrorMessage('Số tiền tip tối đa là 100.000.000 đ.');
      return;
    }
    if (isBalanceInsufficient) {
      setErrorMessage(`Số dư ví (${formatVND(walletBalance || 0)}) không đủ để gửi tip.`);
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      // 1. Submit review if not yet reviewed (skip if already saved in a prior attempt)
      if (!existingReview && !reviewCreatedRef.current) {
        // Construct clean comment: user comment + tags (if any)
        const tagText = selectedTags.length > 0 ? `[Điểm nổi bật: ${selectedTags.join(', ')}]` : '';
        const finalComment = [reviewText.trim(), tagText].filter(Boolean).join('\n\n') || undefined;

        await commissionService.createReview(commissionId, {
          rating,
          comment: finalComment,
        });
        reviewCreatedRef.current = true;
      }

      // 2. Submit tip if selected
      if (effectiveTip > 0) {
        const tipRes = await commissionService.sendTip(commissionId, {
          amount: effectiveTip,
          message: tipMessage.trim() || undefined,
        });
        if (tipRes?.clientRemainingBalance !== undefined) {
          setWalletBalance(tipRes.clientRemainingBalance);
          setTipSuccessInfo({
            amount: effectiveTip,
            remaining: tipRes.clientRemainingBalance,
          });
        }
      }

      setSubmitted(true);
      reviewCreatedRef.current = false;
      setTimeout(() => {
        if (onReviewSubmitted) onReviewSubmitted();
        onClose();
      }, 1600);
    } catch (error: unknown) {
      console.error(error);
      setErrorMessage(extractErrorMessage(error, 'Không thể thực hiện yêu cầu. Vui lòng thử lại sau.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeRating = hoverRating || rating;
  const isAlreadyReviewed = Boolean(existingReview);
  const parsedExisting = existingReview?.comment ? parseReviewComment(existingReview.comment) : null;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-[#0B0D12]/45 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-lg bg-white border border-[#E7E9EE] rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#E7E9EE] flex items-center justify-between bg-[#F9FAFB] shrink-0">
          <div className="flex items-center gap-3">
            <div className={`w-8 h-8 rounded-lg flex items-center justify-center border ${isAlreadyReviewed ? 'bg-[#FFFAEB] text-[#B54708] border-[#FEC84B]' : 'bg-[#F7ECEC] text-[#882221] border-[#E9CDCC]'}`}>
              {isAlreadyReviewed ? <Gift className="w-4 h-4" /> : <Award className="w-4 h-4" />}
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#0B0D12] flex items-center gap-1.5">
                {isAlreadyReviewed ? 'Gửi Tip cho Họa sĩ' : 'Đánh giá & Tip họa sĩ'}
              </h3>
              <p className="text-[11px] text-[#5C6578]"> Họa sĩ: <strong className="text-[#475467]">{creatorName}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCloseModal}
            className="w-8 h-8 rounded-full bg-[#FFFFFF] border border-[#E7E9EE] text-[#5C6578] hover:text-[#0B0D12] flex items-center justify-center transition-colors"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body with scrolling */}
        <div className="p-6 space-y-5 overflow-y-auto custom-scrollbar">
          {!submitted ? (
            <form onSubmit={handleSubmit} className="space-y-5">
              {isAlreadyReviewed ? (
                /* READONLY REVIEW SUMMARY */
                <div className="p-4 rounded-2xl bg-[#FFFFFF] border border-[#E7E9EE] space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[#5C6578] flex items-center gap-1.5 font-medium">
                      <CheckCircle2 className="w-4 h-4 text-[#067647]" /> Đánh giá trước đó của bạn </span>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`w-3.5 h-3.5 ${
                            s <= (existingReview?.rating || 5)
                              ? 'fill-[#B54708] text-[#B54708]'
                              : 'text-[#D0D5DD]'
                          }`}
                        />
                      ))}
                      <span className="ml-1 text-[#B54708] font-bold">{existingReview?.rating}/5</span>
                    </div>
                  </div>
                  {parsedExisting && parsedExisting.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {parsedExisting.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-lg border border-[#882221]/25 bg-[#882221]/10 px-2 py-0.5 text-[11px] font-medium text-[#0B0D12]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                  {parsedExisting?.body && (
                    <p className="text-[#0B0D12]/80 italic bg-[#F5F6F8] p-2.5 rounded-xl border border-[#E7E9EE] text-[11px]">
                      &ldquo;{parsedExisting.body}&rdquo;
                    </p>
                  )}
                </div>
              ) : (
                /* ACTIVE REVIEW FORM */
                <>
                  {/* Star Rating Section */}
                  <div className="text-center space-y-2.5 bg-[#FFFFFF] border border-[#E7E9EE] p-4 rounded-2xl">
                    <p className="text-xs font-semibold text-[#5C6578]">
                      Bạn cảm thấy thế nào về tác phẩm &amp; dịch vụ?
                    </p>
                    <div className="flex items-center justify-center gap-2 py-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setRating(star)}
                          onMouseEnter={() => setHoverRating(star)}
                          onMouseLeave={() => setHoverRating(0)}
                          className="p-1 transition-transform hover:scale-125 focus:outline-none"
                        >
                          <Star
                            className={`w-8 h-8 transition-colors ${
                              activeRating >= star
                                ? 'fill-[#B54708] text-[#B54708] drop-shadow-[0_0_12px_rgba(251,191,36,0.6)]'
                                : 'text-[#D0D5DD] hover:text-[#5C6578]'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                    <p className="text-xs font-medium text-[#B54708] h-4">
                      {RATING_LABELS[activeRating] || ''}
                    </p>
                  </div>

                  {/* Quick Compliment Tags (Visual only, does NOT touch textarea) */}
                  <div className="space-y-2">
                    <label className="block text-[11px] font-bold text-[#5C6578] uppercase tracking-wider"> Điểm bạn hài lòng nhất: </label>
                    <div className="flex flex-wrap gap-2">
                      {QUICK_TAGS.map((tag) => {
                        const isSelected = selectedTags.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => handleToggleTag(tag)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-all ${
                              isSelected
                                ? 'bg-[#882221]/25 border-[#882221] text-[#0B0D12] shadow-sm'
                                : 'bg-[#FFFFFF] border-[#E7E9EE] text-[#5C6578] hover:border-[#D0D5DD] hover:text-[#475467]'
                            }`}
                          >
                            {tag}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Feedback Text Input (Clean, user types here) */}
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-bold text-[#5C6578] uppercase tracking-wider flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-[#882221]" /> Lời nhận xét công khai cho họa sĩ: </label>
                    <textarea
                      rows={3}
                      value={reviewText}
                      onChange={(e) => setReviewText(e.target.value)}
                      placeholder="Chia sẻ trải nghiệm về tiến độ, giao tiếp, chất lượng nét vẽ..."
                      className="w-full p-3 bg-[#FFFFFF] border border-[#E7E9EE] rounded-xl text-xs text-[#0B0D12] placeholder:text-[#5C6578] focus:outline-none focus:border-[#882221] transition-colors leading-relaxed"
                    />
                  </div>
                </>
              )}

              {/* REAL TIP SECTION */}
              <div className="p-4 rounded-2xl bg-[#B54708]/10 border border-[#B54708]/30 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-lg bg-[#B54708]/20 text-[#B54708] flex items-center justify-center">
                      <Heart className="w-3.5 h-3.5 fill-[#B54708]" />
                    </div>
                    <span className="text-xs font-bold text-[#B54708]">
                      Gửi Tip động viên Họa sĩ {isAlreadyReviewed ? '' : '(Tùy chọn)'}
                    </span>
                  </div>

                  {/* Live Wallet Balance */}
                  <div className="flex items-center gap-1.5 text-[11px] text-[#5C6578] bg-[#FFFFFF] px-2.5 py-1 rounded-lg border border-[#E7E9EE]">
                    <Wallet className="w-3 h-3 text-[#882221]" />
                    <span>Số dư ví:</span>
                    <strong className="text-[#0B0D12] font-semibold">
                      {walletBalance !== null ? formatVND(walletBalance) : (isLoadingWallet ? '...' : '0 đ')}
                    </strong>
                  </div>
                </div>

                <p className="text-[11px] text-[#5C6578]"> Tiền tip được trừ trực tiếp từ số dư ví sàn và gửi ngay đến tài khoản của họa sĩ. </p>

                {/* Tip Preset Pills */}
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {!isAlreadyReviewed && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTip(0);
                        setIsCustomTip(false);
                      }}
                      className={`px-2 py-2 rounded-xl text-xs font-semibold border transition-all text-center ${
                        selectedTip === 0 && !isCustomTip
                          ? 'bg-[#F5F6F8] border-[#D0D5DD] text-[#0B0D12]'
                          : 'bg-[#FFFFFF] border-[#E7E9EE] text-[#5C6578] hover:text-[#0B0D12] hover:border-[#D0D5DD]'
                      }`}
                    > Không tip </button>
                  )}

                  {[20000, 50000, 100000, 200000].map((amount) => {
                    const isSelected = selectedTip === amount && !isCustomTip;
                    return (
                      <button
                        key={amount}
                        type="button"
                        onClick={() => {
                          setSelectedTip(amount);
                          setIsCustomTip(false);
                        }}
                        className={`px-2 py-2 rounded-xl text-xs font-semibold border transition-all text-center ${
                          isSelected
                            ? 'bg-[#B54708]/10 text-[#0B0D12] font-bold border-[#B54708]/30 shadow-md shadow-[#B54708]'
                            : 'bg-[#FFFFFF] border-[#E7E9EE] text-[#5C6578] hover:text-[#0B0D12] hover:border-[#D0D5DD]'
                        }`}
                      >
                        +{amount >= 1000 ? `${amount / 1000}k` : amount}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => {
                      setIsCustomTip(true);
                      setSelectedTip(0);
                    }}
                    className={`px-2 py-2 rounded-xl text-xs font-semibold border transition-all text-center ${
                      isCustomTip
                        ? 'bg-[#B54708]/10 text-[#0B0D12] font-bold border-[#B54708]/30 shadow-md shadow-[#B54708]'
                        : 'bg-[#FFFFFF] border-[#E7E9EE] text-[#5C6578] hover:text-[#0B0D12] hover:border-[#D0D5DD]'
                    }`}
                  > Khác </button>
                </div>

                {/* Custom Tip Input */}
                {isCustomTip && (
                  <div className="pt-1 space-y-1">
                    <div className="relative">
                      <input
                        type="text"
                        value={customTipInput}
                        onChange={(e) => {
                          const raw = e.target.value.replace(/\D/g, '');
                          setCustomTipInput(raw ? Number(raw).toLocaleString('vi-VN') : '');
                        }}
                        placeholder="Nhập số tiền muốn tip (tối thiểu 1.000 đ)"
                        className="w-full px-3 py-2 bg-[#F5F6F8] border border-[#B54708]/40 rounded-xl text-xs text-[#0B0D12] placeholder:text-[#5C6578] focus:outline-none focus:border-[#B54708] pr-12"
                      />
                      <span className="absolute right-3 top-2 text-xs text-[#B54708] font-bold">VND</span>
                    </div>
                  </div>
                )}

                {/* Optional Tip Message */}
                {effectiveTip > 0 && (
                  <div className="space-y-1">
                    <input
                      type="text"
                      maxLength={100}
                      value={tipMessage}
                      onChange={(e) => setTipMessage(e.target.value)}
                      placeholder="Lời nhắn kèm tiền tip (vd: Cảm ơn vì tác phẩm tuyệt vời!)..."
                      className="w-full px-3 py-2 bg-[#F5F6F8] border border-[#E7E9EE] rounded-xl text-[11px] text-[#0B0D12] placeholder:text-[#5C6578] focus:outline-none focus:border-[#B54708]/40"
                    />
                  </div>
                )}

                {/* Balance Insufficient Warning */}
                {isBalanceInsufficient && (
                  <div className="p-2.5 rounded-xl bg-[#B42318]/10 border border-[#B42318]/35 flex items-center gap-2 text-xs text-[#B42318]">
                    <AlertCircle className="w-4 h-4 shrink-0 text-[#B42318]" />
                    <span>
                      Số dư ví hiện tại ({formatVND(walletBalance || 0)}) không đủ để gửi {formatVND(effectiveTip)}. Vui lòng nạp thêm ví.
                    </span>
                  </div>
                )}
              </div>

              {errorMessage && (
                <div className="p-3 rounded-xl bg-[#B42318]/10 border border-[#B42318]/30 text-xs text-[#B42318]">
                  {errorMessage}
                </div>
              )}

              {/* Action Buttons */}
              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold border border-[#E7E9EE] text-[#5C6578] hover:bg-[#FFFFFF] transition-colors"
                > Đóng </button>
                <button
                  type="submit"
                  disabled={isSubmitting || isBalanceInsufficient || (isAlreadyReviewed && effectiveTip <= 0)}
                  className={`px-6 py-2.5 rounded-xl text-xs font-bold shadow-lg transition-all flex items-center gap-1.5 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed ${
                    effectiveTip > 0
                      ? 'bg-[#B54708] hover:bg-[#93370D] text-[#FFFFFF] shadow-[#B54708]/30'
                      : 'bg-[#882221] hover:bg-[#721C1B] text-[#FFFFFF]'
                  }`}
                >
                  {isSubmitting ? (
                    'Đang xử lý...'
                  ) : effectiveTip > 0 ? (
                    <>
                      <Heart className="w-3.5 h-3.5 fill-current" />
                      {isAlreadyReviewed
                        ? `Gửi Tip ${formatVND(effectiveTip)} ngay`
                        : `Gửi Đánh giá & Tip ${formatVND(effectiveTip)}`}
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" /> {isAlreadyReviewed ? 'Nhập số tiền tip' : 'Gửi đánh giá ngay'} </>
                  )}
                </button>
              </div>
            </form>
          ) : (
            /* SUBMISSION SUCCESS */
            <div className="py-8 text-center space-y-3 animate-fadeIn">
              <div className="w-14 h-14 mx-auto rounded-full bg-[#067647]/20 text-[#067647] flex items-center justify-center border border-[#067647]/40">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h4 className="text-base font-bold text-[#0B0D12]">
                {tipSuccessInfo
                  ? isAlreadyReviewed
                    ? 'Gửi Tip thành công!'
                    : 'Gửi đánh giá & Tip thành công!'
                  : 'Cảm ơn bạn đã gửi đánh giá!'}
              </h4>
              <p className="text-xs text-[#5C6578] max-w-sm mx-auto">
                {tipSuccessInfo ? (
                  <> Đã chuyển <strong className="text-[#B54708]">{formatVND(tipSuccessInfo.amount)}</strong> tiền tip tới ví của họa sĩ <strong>{creatorName}</strong>. Số dư ví còn lại: <span className="text-[#067647]">{formatVND(tipSuccessInfo.remaining)}</span>.
                  </>
                ) : (
                  <>Đánh giá {rating} sao của bạn đã được ghi nhận vào hồ sơ uy tín của họa sĩ {creatorName}.</>
                )}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
