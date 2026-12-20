'use client';

import { Wordmark } from '@/components/brand/wordmark';
import React, { useState } from 'react';
import { X, Printer, ArrowRight, Copy, Check } from 'lucide-react';
import { formatUniformDateTime } from '@/lib/date-utils';
import type { Commission } from '@/types/commission.types';

interface EscrowReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  commission: Commission | null;
  onGoToWorkroom?: () => void;
}

const money = (value: number) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value);

export default function EscrowReceiptModal({
  isOpen,
  onClose,
  commission,
  onGoToWorkroom,
}: EscrowReceiptModalProps) {
  const [mailView, setMailView] = useState<'desktop' | 'mobile'>('desktop');
  const [copied, setCopied] = useState(false);

  if (!isOpen || !commission) return null;

  const totalAmount = commission.finalPrice ?? commission.totalPrice ?? 0;
  const receiptCode = `REC-${commission.id.slice(0, 8).toUpperCase()}`;
  const orderCode = `CMD-${commission.id.slice(0, 8).toUpperCase()}`;
  const creatorDisplay = commission.creatorName || 'Creator';
  const clientDisplay = commission.clientName || 'Khách hàng';
  const isCommercial = commission.licenseType === 'Commercial';

  const milestones = commission.milestones && commission.milestones.length > 0
    ? [...commission.milestones].sort((a, b) => a.sequence - b.sequence).map(m => ({
        sequence: m.sequence,
        title: m.title || `Mốc #${m.sequence}`,
        price: m.price || 0,
        percentage: totalAmount > 0 ? Math.round(((m.price || 0) / totalAmount) * 100) : 33,
      }))
    : [
        { sequence: 1, title: 'Phác thảo', percentage: 30, price: Math.round(totalAmount * 0.3) },
        { sequence: 2, title: 'Nét viền & Màu cơ bản', percentage: 30, price: Math.round(totalAmount * 0.3) },
        { sequence: 3, title: 'Hoàn thiện & tệp gốc', percentage: 40, price: totalAmount - Math.round(totalAmount * 0.6) },
      ];

  const handleCopyCode = () => {
    navigator.clipboard.writeText(`#${receiptCode}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-5 bg-[#F5F6F8]/85 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-4xl my-auto bg-[#FFFFFF] border border-[#E7E9EE] rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[95vh]">
        
        {/* Modal Top Control Bar */}
        <div className="shrink-0 px-5 py-3.5 bg-[#FFFFFF] border-b border-[#E7E9EE] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-[#067647]/10 animate-pulse" />
            <h3 className="font-h1 font-bold text-sm text-[#0B0D12] flex items-center gap-2"> Biên lai Ký quỹ Quỹ Ủy thác ký quỹ <span className="font-mono text-xs text-[#882221] font-normal">#{receiptCode}</span>
            </h3>
          </div>

          <div className="flex items-center gap-2">
            {/* Switch Desktop / Mobile View */}
            <div className="hidden sm:flex items-center gap-1 bg-[#FFFFFF] border border-[#E7E9EE] p-0.5 rounded-lg text-[11px]">
              <button
                type="button"
                onClick={() => setMailView('desktop')}
                className={`px-2.5 py-1 rounded-md transition font-medium ${
                  mailView === 'desktop'
                    ? 'bg-[#882221] text-[#FFFFFF] font-bold'
                    : 'text-[#5C6578] hover:text-[#0B0D12]'
                }`}
              >
                Desktop
              </button>
              <button
                type="button"
                onClick={() => setMailView('mobile')}
                className={`px-2.5 py-1 rounded-md transition font-medium ${
                  mailView === 'mobile'
                    ? 'bg-[#882221] text-[#FFFFFF] font-bold'
                    : 'text-[#5C6578] hover:text-[#0B0D12]'
                }`}
              >
                Mobile
              </button>
            </div>

            <button
              type="button"
              onClick={handlePrint}
              className="p-1.5 rounded-lg bg-[#FFFFFF] hover:bg-[#F5F6F8] text-[#5C6578] hover:text-[#0B0D12] border border-[#E7E9EE] transition"
              title="In hoặc lưu PDF"
            >
              <Printer size={15} />
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-[#FFFFFF] hover:bg-[#F5F6F8] text-[#5C6578] hover:text-[#0B0D12] border border-[#E7E9EE] transition"
              title="Đóng"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Scrollable Receipt Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 flex flex-col items-center bg-[#FFFFFF]">
          
          <div
            className={`w-full transition-all duration-300 ${
              mailView === 'mobile' ? 'max-w-[390px]' : 'max-w-[640px]'
            } bg-[#FFFFFF] border border-[#E7E9EE] rounded-2xl overflow-hidden shadow-2xl`}
          >
            {/* Mock Gmail Window Header */}
            <div className="bg-[#FFFFFF] border-b border-[#E7E9EE] px-4 py-2.5 flex items-center justify-between text-xs text-[#5C6578]">
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#B42318]/20 inline-block" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#B54708]/20 inline-block" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#067647]/20 inline-block" />
                </div>
                <span className="text-[11px] font-medium text-[#5C6578] pl-2 border-l border-[#E7E9EE] hidden sm:inline"> Hộp thư đến: <strong className="text-[#0B0D12]">client@{clientDisplay.toLowerCase().replace(/\s+/g, '')}.com</strong>
                </span>
              </div>
              <span className="text-[10px] font-mono text-[#882221] bg-[#882221]/10 px-2 py-0.5 rounded-full border border-[#882221]/20">
                DKIM: PASS • SPF: PASS
              </span>
            </div>

            {/* Email Subject & Sender info */}
            <div className="bg-[#FFFFFF] px-5 py-3.5 border-b border-[#E7E9EE] space-y-1">
              <h2 className="text-sm sm:text-base font-bold font-h1 text-[#0B0D12] leading-snug">
                Biên nhận ký quỹ #{receiptCode} — Đơn vẽ cùng @{creatorDisplay}
              </h2>
              <div className="flex flex-wrap items-center justify-between text-[11px] text-[#5C6578] gap-2 pt-1">
                <div className="flex items-center gap-2">
                  <div className="h-6 w-6 rounded-lg overflow-hidden bg-[#FFFFFF] p-0.5 border border-[#E7E9EE] flex items-center justify-center shrink-0">
                    <Wordmark size="sm" href={null} />
                  </div>
                  <div>
                    <span className="text-[#0B0D12] font-semibold">DILLUSTRATION</span>
                    <span className="text-[#5C6578] text-[10px] ml-1">&lt;billing@dillustration.art&gt;</span>
                  </div>
                </div>
                <span className="font-mono text-[10px] text-[#5C6578]">
                  {formatUniformDateTime(new Date())}
                </span>
              </div>
            </div>

            {/* HTML Email Message Content */}
            <div className="p-4 sm:p-6 bg-[#FFFFFF] text-xs text-[#475467] space-y-4">
              
              {/* Receipt Logo & Top Tag */}
              <div className="flex items-center justify-between border-b border-[#E7E9EE] pb-3">
                <div className="flex items-center gap-2">
                  <Wordmark size="sm" href={null} />
                  <span className="font-h1 font-bold text-[#0B0D12] tracking-wider text-xs">DILLUSTRATION</span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="font-mono text-[11px] text-[#882221] bg-[#882221]/10 hover:bg-[#882221]/20 px-2 py-0.5 rounded border border-[#882221]/25 flex items-center gap-1 transition"
                  title="Sao chép mã biên nhận"
                >
                  {copied ? <Check size={11} className="text-[#067647]" /> : <Copy size={11} />}
                  <span>#{receiptCode}</span>
                </button>
              </div>

              {/* Salutation & Notification */}
              <div className="space-y-2 text-xs leading-relaxed">
                <p> Chào <strong className="text-[#0B0D12]">@{clientDisplay}</strong>,
                </p>
                <p className="text-[#5C6578]"> Khoản ký quỹ <strong className="text-[#0B0D12]">{money(totalAmount)}</strong> cho đơn vẽ{' '}
                  <strong className="text-[#0B0D12]">&ldquo;{commission.title}&rdquo;</strong> cùng họa sĩ{' '}
                  <strong className="text-[#882221]">@{creatorDisplay}</strong> đã được giữ an toàn tại quỹ ủy thác ký quỹ. Họa sĩ đã nhận thông báo và bắt đầu thực hiện dự án. </p>
              </div>

              {/* Metadata Box */}
              <div className="bg-[#FFFFFF] rounded-xl border border-[#E7E9EE] p-3.5 space-y-2 text-xs">
                <div className="flex justify-between items-center py-0.5">
                  <span className="text-[#5C6578]">Mã đơn hàng</span>
                  <span className="font-mono font-bold text-[#0B0D12]">#{orderCode}</span>
                </div>
                <div className="flex justify-between items-center py-0.5">
                  <span className="text-[#5C6578]">Quyền sử dụng</span>
                  <span className={`font-semibold ${isCommercial ? 'text-[#067647]' : 'text-[#5C6578]'}`}>
                    {isCommercial ? 'Thương mại' : 'Cá nhân'}
                  </span>
                </div>
                <div className="flex justify-between items-center py-0.5">
                  <span className="text-[#5C6578]">Phương thức thanh toán</span>
                  <span className="text-[#0B0D12] font-medium">Ví Dillustration • ký quỹ 24/7</span>
                </div>
              </div>

              {/* Milestones Progress Table */}
              <div className="space-y-2 pt-1">
                <p className="font-h1 font-bold text-[10px] uppercase tracking-wider text-[#5C6578]"> Tiến độ giải ngân các cột mốc </p>
                <div className="rounded-xl border border-[#E7E9EE] overflow-hidden">
                  <table className="w-full text-left text-xs border-collapse">
                    <tbody>
                      {milestones.map((m, idx) => (
                        <tr key={idx} className="border-b border-[#E7E9EE] last:border-0 hover:bg-[#FFFFFF]">
                          <td className="p-2.5 text-[#475467]">
                            {m.sequence}. {m.title || `Cột mốc #${m.sequence}`}
                          </td>
                          <td className="p-2.5 text-center font-mono text-[11px] text-[#882221]">
                            {m.percentage}%
                          </td>
                          <td className="p-2.5 text-right font-mono font-semibold text-[#0B0D12]">
                            {money(m.price || Math.round((totalAmount * m.percentage) / 100))}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-[#FFFFFF]">
                        <td colSpan={2} className="p-2.5 font-bold text-[#0B0D12] text-xs"> Tổng ký quỹ tạm giữ </td>
                        <td className="p-2.5 text-right font-mono font-bold text-sm text-[#882221]">
                          {money(totalAmount)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Watermark Security Notice */}
              <div className="bg-[#882221]/5 border-l-2 border-[#882221] p-3 rounded-r-lg text-[11px] text-[#5C6578] leading-relaxed">
                <p>
                  <strong className="text-[#0B0D12]">Bản xem trước trong phòng làm việc:</strong> Các bản vẽ phác thảo sẽ được bảo vệ bởi dấu mờ mang mã{' '}
                  <span className="font-mono text-[#882221]">#{receiptCode}</span>. Toàn bộ tệp gốc HD không dấu sẽ tự động mở khóa ngay khi bạn nghiệm thu mốc cuối cùng. </p>
              </div>

              {/* CTA Action */}
              <div className="pt-2 space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    if (onGoToWorkroom) onGoToWorkroom();
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#882221] text-[#FFFFFF] font-bold text-xs hover:bg-[#721C1B] transition flex items-center justify-center gap-1.5 shadow-md"
                >
                  <span>Vào phòng phòng làm việc trao đổi</span>
                  <ArrowRight size={14} />
                </button>
              </div>

              {/* Footer */}
              <div className="pt-3 border-t border-[#E7E9EE] text-center text-[10px] text-[#5C6578]">
                DILLUSTRATION • Nền tảng Đặt vẽ &amp; Ký quỹ Escrow an tâm • Hỗ trợ: support@dillustration.art
              </div>

            </div>
          </div>

        </div>

      </div>
    </div>
  );
}
