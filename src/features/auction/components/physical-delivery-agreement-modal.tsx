'use client';

import { CheckCircle2, FileText, Printer, ShieldCheck, X } from 'lucide-react';

interface PhysicalDeliveryAgreementModalProps {
  auctionId: string;
  artworkTitle?: string | null;
  sellerName?: string | null;
  physicalDescription?: string | null;
  onClose: () => void;
}

export function PhysicalDeliveryAgreementModal({
  auctionId,
  artworkTitle,
  sellerName,
  physicalDescription,
  onClose,
}: PhysicalDeliveryAgreementModalProps) {
  const code = `#${auctionId.slice(0, 8).toUpperCase()}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#F0E7D8]/85 backdrop-blur-md p-4 animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl border border-[#B24A26]/30 bg-[#F0E7D8] p-6 md:p-8 shadow-2xl text-on-surface">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-5 top-5 z-10 rounded-full p-2 text-outline hover:bg-[#F0E7D8] hover:text-[#241F1A] transition"
          aria-label="Đóng"
        >
          <X size={20} />
        </button>

        <div className="text-center border-b border-[#221E1A]/10 pb-5">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#B24A26]/15 px-3.5 py-1 text-xs font-bold text-[#B24A26]">
            <ShieldCheck size={15} /> KHUNG PHÁP LÝ DILLUSTRATION
          </div>
          <h2 className="mt-3 font-h1 text-xl md:text-2xl font-bold tracking-tight text-[#241F1A] uppercase">
            Văn bản bàn giao tranh vật lý &amp; Giao vận an toàn
          </h2>
          <p className="mt-1 text-xs text-outline font-mono">
            P2P ESCROW &amp; PHYSICAL HANDOVER AGREEMENT
          </p>
        </div>

        <div className="mt-6 space-y-6 text-xs md:text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-4">
            <div>
              <span className="text-[11px] text-outline block">Bên giao tranh (Người bán):</span>
              <p className="font-bold text-[#241F1A] text-base">{sellerName || 'dillustration'}</p>
            </div>
            <div>
              <span className="text-[11px] text-outline block">Bên nhận tranh (Người thắng cuộc):</span>
              <p className="font-bold text-[#B24A26] text-base">Người thắng cuộc đấu giá (Collector / Winner)</p>
            </div>
            <div className="sm:col-span-2 pt-2 border-t border-[#221E1A]/10 flex flex-wrap justify-between items-center text-xs">
              <span>
                Tranh: <strong className="text-[#241F1A]">{artworkTitle || 'Phiên đấu giá'}</strong>
              </span>
              <span className="text-[#8A6A1F] font-mono font-bold">Mã phiên: {code}</span>
            </div>
          </div>

          <div className="space-y-3.5 rounded-2xl border border-[#B24A26]/30 bg-[#B24A26]/10 p-5">
            <h3 className="font-bold text-sm flex items-center gap-2 text-[#B24A26]">
              <FileText size={16} /> Điều khoản bàn giao &amp; ký quỹ:
            </h3>

            <div className="space-y-3 text-xs text-on-surface leading-relaxed">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 size={16} className="text-[#B24A26] shrink-0 mt-0.5" />
                <div>
                  <strong className="text-[#241F1A]">Ký quỹ 100% qua payOS:</strong>
                  <p className="text-outline mt-0.5">
                    Toàn bộ số tiền thắng giá được sàn Dillustration giữ ký quỹ ngay khi phiên chốt, chưa chuyển cho người bán.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <CheckCircle2 size={16} className="text-[#B24A26] shrink-0 mt-0.5" />
                <div>
                  <strong className="text-[#241F1A]">Nhả tiền sau khi xác nhận nhận tranh:</strong>
                  <p className="text-outline mt-0.5">
                    Người thắng cuộc xác nhận đã nhận được bản tranh vật lý nguyên vẹn, sàn mới giải ngân ký quỹ cho người bán.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <CheckCircle2 size={16} className="text-[#B24A26] shrink-0 mt-0.5" />
                <div>
                  <strong className="text-[#241F1A]">Giải quyết khiếu nại:</strong>
                  <p className="text-outline mt-0.5">
                    Nếu tranh nhận được không đúng mô tả hoặc hư hỏng khi vận chuyển, người thắng cuộc có thể mở khiếu nại để sàn đóng băng ký quỹ và xử lý.
                  </p>
                </div>
              </div>

              {physicalDescription ? (
                <div className="flex items-start gap-2.5 rounded-xl border border-[#8A6A1F]/40 bg-[#8A6A1F]/10 p-3 mt-2">
                  <ShieldCheck size={18} className="text-[#8A6A1F] shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-[#8A6A1F]">Chi tiết từ người bán:</strong>
                    <p className="text-[#241F1A]/90 mt-1 leading-relaxed whitespace-pre-wrap">
                      {physicalDescription}
                    </p>
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#221E1A]/10">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#221E1A]/20 bg-[#FFFCF6] px-4 py-2 text-xs font-semibold text-[#241F1A] hover:bg-[#F0E7D8] transition"
            >
              <Printer size={14} /> In / Lưu văn bản
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-[#B24A26] bg-transparent px-5 py-2 text-xs font-bold text-[#B24A26] transition hover:opacity-80"
            >
              Đã hiểu &amp; Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
