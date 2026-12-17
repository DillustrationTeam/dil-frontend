'use client';

import React, { useState } from 'react';
import { X, AlertTriangle, Info, CheckCircle2 } from 'lucide-react';
import { commissionService } from '@/services/commission.service';
import { useLanguage } from '@/context/language-context';
import { formatUniformDateTime } from '@/lib/date-utils';
import type { Commission } from '@/types/commission.types';

interface CancelRefundModalProps {
  isOpen: boolean;
  onClose: () => void;
  commissionId: string;
  commission?: Commission | null;
  currentUserId?: string | null;
  onSuccess?: (action: 'cancelled_immediately' | 'cancel_requested' | 'cancel_approved' | 'cancel_rejected') => void;
}

export default function CancelRefundModal({
  isOpen,
  onClose,
  commissionId,
  commission,
  currentUserId,
  onSuccess,
}: CancelRefundModalProps) {
  const [reason, setReason] = useState('');
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [details, setDetails] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [resultMessage, setResultMessage] = useState('');

  if (!isOpen) return null;

  const handleCancel = async () => {
    if (!reason) return alert('Please select a reason.');
    setIsSubmitting(true);
    try {
      const updated = await commissionService.cancelWithPolicy(commissionId, { cancellationReason: reason, details });
      setResultMessage(updated.status === 'Cancelled'
        ? 'Đơn đã được hủy và phần ký quỹ còn lại đã được hoàn.'
        : 'Yêu cầu hủy đã được gửi. Bên còn lại có 48 giờ để phản hồi.');
      setSuccess(true);
      setTimeout(() => {
        if (onSuccess) onSuccess(updated.status === 'Cancelled' ? 'cancelled_immediately' : 'cancel_requested');
      }, 1500);
    } catch (error) {
      console.error(error);
      alert('Failed to cancel commission.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const pendingRequest = commission?.cancellationRequestStatus === 'Pending';
  const canRespond = pendingRequest && commission.cancellationRequestedById !== currentUserId;

  const handleResponse = async (approve: boolean) => {
    setIsSubmitting(true);
    try {
      await commissionService.respondCancellationRequest(commissionId, approve);
      setResultMessage(approve ? 'Đã đồng ý hủy đơn.' : 'Đã từ chối yêu cầu hủy đơn.');
      setSuccess(true);
      setTimeout(() => onSuccess?.(approve ? 'cancel_approved' : 'cancel_rejected'), 1000);
    } catch (error) {
      console.error(error);
      alert('Không thể phản hồi yêu cầu hủy.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-[#0B0D12]/45 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-md bg-white border border-[#E7E9EE] rounded-lg shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#E7E9EE] flex items-center justify-between bg-[#F9FAFB]">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#FEF3F2] text-[#B42318] flex items-center justify-center border border-[#FECDCA]">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#0B0D12]">Hủy đơn hàng</h3>
              <p className="text-xs text-[#5C6578]">Yêu cầu hủy đơn &amp; hoàn ký quỹ</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Đóng"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white border border-[#E7E9EE] text-[#5C6578] hover:bg-[#F5F6F8] hover:text-[#0B0D12] flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-4">
          {!success && pendingRequest ? (
            <div className="space-y-4 text-sm text-[#5C6578]">
              <div className="rounded-xl border border-[#B54708]/30 bg-[#B54708]/10 p-4">
                <p className="font-semibold text-[#B54708]">Yêu cầu hủy đang chờ phản hồi</p>
                <p className="mt-2 text-xs"><strong>Lý do:</strong> {commission?.cancellationReason}</p>
                {commission?.cancellationDetails ? <p className="mt-1 text-xs"><strong>Chi tiết:</strong> {commission.cancellationDetails}</p> : null}
                {commission?.cancellationRequestExpiresAt ? <p className="mt-1 text-xs"><strong>Hạn phản hồi:</strong> {formatUniformDateTime(commission.cancellationRequestExpiresAt)}</p> : null}
              </div>
              <p className="text-xs text-[#5C6578]">{canRespond ? 'Bạn có thể đồng ý hoặc từ chối yêu cầu này.' : 'Đang chờ bên còn lại phản hồi.'}</p>
            </div>
          ) : !success ? (
            <>
              <div className="p-3 bg-[#B42318]/10 border border-[#B42318]/30 rounded-xl flex items-start gap-2.5 text-[#B42318] text-[11px]">
                <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#B42318]" />
                <span>
                  Canceling will refund the remaining Escrow balance to you. Any funds already released for approved milestones cannot be refunded directly.
                </span>
              </div>

              <div>
                <label className="block text-[11px] font-space-grotesk font-bold text-[#5C6578] uppercase tracking-wider mb-2">
                  Reason for Cancellation
                </label>
                <select
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  className="w-full p-3 bg-[#FFFFFF] rounded-xl text-xs text-[#0B0D12] focus:outline-none transition-all border border-[#E7E9EE] focus:border-[#882221] focus:ring-1 focus:ring-[#882221]"
                >
                  <option value="" disabled className="bg-[#FFFFFF] text-[#5C6578]">{isVie ? 'Chọn lý do hủy đơn...' : 'Select a cancellation reason...'}</option>
                  <option value="Creator unresponsive" className="bg-[#FFFFFF] text-[#0B0D12] py-2">{isVie ? 'Họa sĩ không phản hồi' : 'Creator is unresponsive'}</option>
                  <option value="Missed deadline" className="bg-[#FFFFFF] text-[#0B0D12] py-2">{isVie ? 'Họa sĩ đã quá hạn hoàn thành' : 'Creator missed the deadline'}</option>
                  <option value="Quality issues" className="bg-[#FFFFFF] text-[#0B0D12] py-2">{isVie ? 'Chất lượng không đạt yêu cầu hoặc không đúng thỏa thuận' : 'Quality does not meet requirements or the agreement'}</option>
                  <option value="Mutual agreement" className="bg-[#FFFFFF] text-[#0B0D12] py-2">{isVie ? 'Hai bên đồng ý hủy đơn' : 'Both parties agreed to cancel'}</option>
                  <option value="Other" className="bg-[#FFFFFF] text-[#0B0D12] py-2">{isVie ? 'Lý do khác' : 'Other reason'}</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-space-grotesk font-bold text-[#5C6578] uppercase tracking-wider mb-2">
                  Additional Details
                </label>
                <textarea
                  rows={3}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="Provide more context..."
                  className="w-full p-3 bg-white border border-[#E7E9EE] rounded-xl text-sm text-[#0B0D12] placeholder:text-[#5C6578] focus:outline-none focus:border-[#E9CDCC] focus:ring-2 focus:ring-[#882221]/15"
                />
              </div>
            </>
          ) : (
            <div className="py-8 text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-full bg-[#067647]/20 text-[#067647] flex items-center justify-center border border-[#067647]/40">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-bold text-[#0B0D12]">Cancellation Processed!</h4>
              <p className="text-xs text-[#5C6578]">{resultMessage}</p>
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
            {success ? 'Đóng' : 'Giữ lại đơn'}
          </button>
          {!success && pendingRequest && canRespond ? (
            <>
              <button type="button" onClick={() => handleResponse(false)} disabled={isSubmitting} className="h-9 px-4 rounded-[9px] text-[13px] font-semibold border border-[#E7E9EE] bg-white text-[#0B0D12] hover:bg-[#F5F6F8] disabled:opacity-45">Từ chối</button>
              <button type="button" onClick={() => handleResponse(true)} disabled={isSubmitting} className="h-9 px-4 rounded-[9px] text-[13px] font-semibold bg-[#B42318] hover:bg-[#912018] text-white shadow-sm disabled:opacity-45">Đồng ý hủy</button>
            </>
          ) : !success && !pendingRequest ? (
            <button
              type="button"
              onClick={handleCancel}
              disabled={isSubmitting || !reason}
              className="h-9 px-4 rounded-[9px] text-[13px] font-semibold bg-[#B42318] hover:bg-[#912018] text-white shadow-sm transition-colors flex items-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {isSubmitting ? 'Đang xử lý...' : 'Xác nhận hủy & Hoàn tiền'}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
