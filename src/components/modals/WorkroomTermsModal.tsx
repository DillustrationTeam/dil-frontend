'use client';

import { useState } from 'react';
import type { ReactNode } from 'react';
import { Check, FileText, Scale, ShieldCheck, X } from 'lucide-react';
import type { Commission } from '@/types/commission.types';
import { formatUniformDateTime } from '@/lib/date-utils';
import { CreatorTermsOverview } from '@/components/terms/CreatorTermsOverview';

interface WorkroomTermsModalProps {
  isOpen: boolean;
  role: 'client' | 'creator';
  commission: Commission;
  isSubmitting?: boolean;
  error?: string | null;
  onConfirm: () => void | Promise<void>;
  embedded?: boolean;
  onDismiss?: () => void;
  dismissLabel?: string;
}

export default function WorkroomTermsModal({
  isOpen,
  role,
  commission,
  isSubmitting = false,
  error,
  onConfirm,
  embedded = false,
  onDismiss,
  dismissLabel = 'Để sau',
}: WorkroomTermsModalProps) {
  const [accepted, setAccepted] = useState(false);

  if (!isOpen) return null;

  const milestones = commission.milestones ?? [];
  const revisionLimit = milestones[0]?.maxRevisions ?? 3;

  return (
    <div
      className={
        embedded
          ? 'absolute inset-0 z-40 flex items-center justify-center bg-[#F5F6F8]/95 p-4 backdrop-blur-sm'
          : 'fixed inset-0 z-[100] flex items-center justify-center bg-[#0B0D12]/45 p-4 backdrop-blur-sm'
      }
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="workroom-terms-title"
        className={`flex w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-[#E7E9EE] bg-white shadow-2xl ${
          embedded ? 'max-h-full' : 'max-h-[92vh]'
        }`}
      >
        <header className="border-b border-[#E7E9EE] bg-[#F9FAFB] px-6 py-4 sm:px-7">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-[#E9CDCC] bg-[#F7ECEC] text-[#882221]">
                <FileText size={18} />
              </div>
              <div>
                <h1 id="workroom-terms-title" className="text-base font-semibold text-[#0B0D12]"> Điều khoản sử dụng phòng làm việc </h1>
                <p className="mt-0.5 text-xs leading-5 text-[#5C6578]"> Vui lòng đọc trước khi thanh toán hoặc bắt đầu thực hiện đặt vẽ. </p>
              </div>
            </div>
            {onDismiss && (
              <button
                type="button"
                onClick={onDismiss}
                disabled={isSubmitting}
                aria-label={dismissLabel}
                title={dismissLabel}
                className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#E7E9EE] bg-white text-[#475467] transition hover:bg-[#F5F6F8] hover:text-[#0B0D12] disabled:opacity-40"
              >
                <X size={16} />
              </button>
            )}
          </div>
        </header>

        <div className="overflow-y-auto px-6 py-5 sm:px-7">
          <div className="grid gap-3 rounded-xl border border-[#E7E9EE] bg-[#F9FAFB] p-4 text-xs text-[#5C6578] sm:grid-cols-2">
            <p><span className="text-[#5C6578]">Đơn hàng:</span> <strong className="text-[#0B0D12]">{commission.title}</strong></p>
            <p><span className="text-[#5C6578]">Giá trị hợp đồng:</span> <strong className="text-[#0B0D12]">{(commission.finalPrice ?? commission.totalPrice ?? 0).toLocaleString('vi-VN')}đ</strong>{commission.isStagedEscrow && (commission.nextEscrowDepositAmount ?? 0) > 0 ? <span className="ml-1.5 text-[#882221]">(Đợt này: {(commission.nextEscrowDepositAmount ?? 0).toLocaleString('vi-VN')}đ)</span> : null}</p>
            <p><span className="text-[#5C6578]">Giấy phép:</span> <strong className="text-[#0B0D12]">{commission.licenseType === 'Commercial' ? 'Thương mại' : 'Cá nhân'}</strong></p>
            <p><span className="text-[#5C6578]">Hạn bàn giao:</span> <strong className="text-[#0B0D12]">{commission.deadlineAt ? formatUniformDateTime(commission.deadlineAt) : 'Chưa xác định'}</strong></p>
          </div>

          <div className="mt-5 space-y-5 text-sm leading-6 text-[#5C6578]">
            <TermsSection title="Thanh toán và nghiệm thu" icon={<ShieldCheck size={17} />}>
              Với đơn dưới 2.000.000đ, Client ký quỹ 100% giá trị đơn ngay từ đầu. Với đơn từ 2.000.000đ trở lên, Client ký quỹ theo từng mốc (nạp trước Mốc #1, và nạp tiếp mỗi mốc kế tiếp sau khi duyệt mốc trước). Creator nhận tiền theo từng giai đoạn sau khi Client phê duyệt. Tệp gửi trong phần trò chuyện chỉ dùng để trao đổi; sản phẩm cần được nộp bằng chức năng bàn giao của từng giai đoạn.
            </TermsSection>

            <TermsSection title="Chỉnh sửa và bàn giao" icon={<Check size={17} />}>
              Khách hàng có thể phê duyệt hoặc yêu cầu chỉnh sửa bản nộp. Mỗi giai đoạn được yêu cầu chỉnh sửa tối đa {revisionLimit} lần. Sau 72 giờ kể từ khi họa sĩ nộp bản WIP của giai đoạn mà khách hàng chưa phản hồi hoặc yêu cầu chỉnh sửa, hệ thống tự động nghiệm thu và giải ngân cho giai đoạn đó. Sau khi hoàn tất, liên kết tải tệp gốc có hiệu lực 15 phút và có thể được tạo lại.
            </TermsSection>

            <TermsSection title="Hủy đơn" icon={<Scale size={17} />}>
              Khi đơn chưa được chấp nhận, mỗi bên có thể tự hủy. Sau khi đơn được chấp nhận, bên còn lại phải phản hồi yêu cầu hủy trong 48 giờ. Nếu họa sĩ yêu cầu và khách hàng không phản hồi, đơn tự động hủy. Nếu khách hàng yêu cầu và họa sĩ không phản hồi, yêu cầu hết hạn và khách hàng có thể khiếu nại.
            </TermsSection>

            <TermsSection title="Quá hạn và tranh chấp" icon={<Scale size={17} />}>
              Khi quá hạn bàn giao, họa sĩ có thêm 24 giờ để hoàn thành. Sau thời gian này, khách hàng có thể yêu cầu hủy và nhận lại phần ký quỹ chưa giải ngân. Khi hai bên không thống nhất, quản trị viên sẽ xem xét brief, lịch sử trao đổi, tệp bàn giao và dữ liệu thanh toán để quyết định cách xử lý số tiền còn giữ.
            </TermsSection>

            {commission.creatorTermsSnapshot && (
              <div className="rounded-2xl border border-[#E9CDCC] bg-[#FFFFFF] p-4">
                <CreatorTermsOverview terms={commission.creatorTermsSnapshot} creatorName={commission.creatorName} compact />
              </div>
            )}

            <div className="rounded-xl border border-[#FEC84B] bg-[#FFFAEB] p-4 text-xs leading-5 text-[#B54708]">
              <strong className="text-[#B54708]">Lưu ý:</strong> Giấy phép thương mại ghi nhận mục đích sử dụng và mức phí áp dụng. Phạm vi quyền tác giả, quyền đăng hồ sơ tác phẩm hoặc thỏa thuận bảo mật cần được hai bên thống nhất riêng trong đề bài. </div>
          </div>
        </div>

        <footer className="border-t border-[#E7E9EE] bg-[#F9FAFB] px-6 py-4 sm:px-7">
          <label className="flex cursor-pointer items-start gap-3 text-sm leading-5 text-[#5C6578]">
            <input
              type="checkbox"
              checked={accepted}
              onChange={(event) => setAccepted(event.target.checked)}
              className="mt-0.5 size-4 accent-[#882221]"
            />
            <span>Tôi đã đọc, hiểu và đồng ý với quy trình làm việc, quy định thanh toán, hủy đơn, giải quyết tranh chấp của Dillustration{commission.creatorTermsSnapshot ? ' và Điều khoản dịch vụ (ToS) riêng của họa sĩ cho đơn hàng này' : ''}.</span>
          </label>
          {error ? <p role="alert" className="mt-3 text-xs text-[#B42318]">{error}</p> : null}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {onDismiss && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onDismiss}
                className="rounded-xl border border-[#D0D5DD] bg-white px-4 py-3 text-sm font-semibold text-[#344054] transition hover:bg-[#F5F6F8] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {dismissLabel}
              </button>
            )}
            <button
              type="button"
              disabled={!accepted || isSubmitting}
              onClick={onConfirm}
              className="flex-1 rounded-[9px] bg-[#882221] hover:bg-[#721C1B] px-5 py-3 text-sm font-semibold text-white shadow-sm transition disabled:cursor-not-allowed disabled:opacity-45"
            >
              {isSubmitting
                ? 'Đang ghi nhận…'
                : role === 'client' && commission.escrowStatus === 'Pending'
                ? 'Đồng ý và tiếp tục ký quỹ'
                : 'Đồng ý và vào phòng làm việc'}
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}

function TermsSection({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section>
      <h2 className="flex items-center gap-2 text-sm font-semibold text-[#0B0D12]">
        <span className="text-[#882221]">{icon}</span>
        {title}
      </h2>
      <p className="mt-1.5 text-xs leading-5 text-[#5C6578]">{children}</p>
    </section>
  );
}
