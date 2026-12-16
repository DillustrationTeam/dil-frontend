'use client';

import React from 'react';
import { useLanguage } from '@/context/language-context';

interface FeeRateSliderCardProps {
  feePercent: number;
  onChange: (value: number) => void;
}

export function FeeRateSliderCard({
  feePercent,
  onChange,
}: FeeRateSliderCardProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    onChange(Number(val.toFixed(1)));
  };

  return (
    <div className="space-y-4 bg-[#F0E7D8] p-6 lg:p-7 rounded-2xl border border-[#221E1A]/10 relative overflow-hidden">
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <label htmlFor="platform-fee-slider" className="font-bold text-[#241F1A] text-sm font-h1">
              {isVie ? 'Tỷ lệ phí hoa hồng nền tảng' : 'Global Platform Fee Rate Percentage'}
            </label>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#F0E7D8] text-[#241F1A]/80">
              5.0% - 15.0%
            </span>
          </div>
          <p className="text-[11px] text-[#6E6459] font-body">
            {isVie
              ? 'Áp dụng cho tất cả các giao dịch giải ngân ký quỹ hợp đồng hoa hồng mới tạo.'
              : 'Applies to all newly created commission milestone escrow disbursements.'}
          </p>
        </div>

        {/* Rate Display Badge */}
        <div className="flex items-center gap-3 self-start sm:self-center">
          <span className="text-xs text-[#6E6459] uppercase font-semibold tracking-wider">
            {isVie ? 'Mức phí hiện tại:' : 'Current Rate:'}
          </span>
          <span className="px-4 py-2 rounded-xl bg-[#2F6B63]/20 border border-[#2F6B63]/40 text-[#2F6B63] font-[family-name:var(--font-ui)] tabular-nums font-extrabold text-xl shadow-[0_0_15px_rgba(52,211,153,0.2)]">
            {feePercent.toFixed(1)}%
          </span>
        </div>
      </div>

      {/* Slider track */}
      <div className="space-y-2 pt-2">
        <input
          id="platform-fee-slider"
          type="range"
          min="5.0"
          max="15.0"
          step="0.5"
          value={feePercent}
          onChange={handleSliderChange}
          style={{
            '--slider-pct': `${Math.min(100, Math.max(0, ((feePercent - 5) / 10) * 100))}%`,
            '--slider-fill': '#2F6B63',
          } as React.CSSProperties}
          className="dil-slider w-full cursor-pointer transition-all"
        />

        {/* Slider scale markers */}
        <div className="flex justify-between text-[10px] text-[#6E6459] font-[family-name:var(--font-ui)] tabular-nums px-1">
          <span>5.0% ({isVie ? 'Tối thiểu' : 'Min'})</span>
          <span>7.5%</span>
          <span className="text-[#4A423A] font-bold">10.0% ({isVie ? 'Mặc định' : 'Default'})</span>
          <span>12.5%</span>
          <span>15.0% ({isVie ? 'Tối đa' : 'Max'})</span>
        </div>
      </div>
    </div>
  );
}
