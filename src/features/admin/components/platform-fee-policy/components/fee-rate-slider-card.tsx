'use client';

import React from 'react';
import { useLanguage } from '@/context/language-context';

interface FeeRateSliderCardProps {
  feePercent: number;
  onChange: (value: number) => void;
}

export function FeeRateSliderCard({ feePercent, onChange }: FeeRateSliderCardProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    onChange(Number(val.toFixed(1)));
  };

  return (
    <div className="box soft" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 10,
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <label htmlFor="platform-fee-slider" style={{ fontWeight: 600, fontSize: 13.5 }}>
              {isVie ? 'Tỷ lệ phí hoa hồng nền tảng' : 'Platform Commission Fee Rate'}
            </label>
            <span className="tag">5.0% – 15.0%</span>
          </div>
          <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
            {isVie
              ? 'Áp dụng cho tất cả giao dịch giải ngân ký quỹ hợp đồng đặt vẽ mới tạo.'
              : 'Applies to all newly created commission milestone escrow disbursements.'}
          </div>
        </div>

        <span
          className="tag"
          style={{
            fontSize: 15,
            fontWeight: 700,
            padding: '6px 12px',
            color: 'var(--green)',
            borderColor: 'rgba(47, 107, 99, 0.35)',
          }}
        >
          {feePercent.toFixed(1)}%
        </span>
      </div>

      <div>
        <input
          id="platform-fee-slider"
          type="range"
          min="5.0"
          max="15.0"
          step="0.5"
          value={feePercent}
          onChange={handleSliderChange}
          className="slider"
          style={{ width: '100%' }}
        />

        <div
          className="muted"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 11,
            marginTop: 6,
          }}
        >
          <span>5.0% ({isVie ? 'Tối thiểu' : 'Min'})</span>
          <span>7.5%</span>
          <b style={{ color: 'var(--ink)' }}>10.0% ({isVie ? 'Mặc định' : 'Default'})</b>
          <span>12.5%</span>
          <span>15.0% ({isVie ? 'Tối đa' : 'Max'})</span>
        </div>
      </div>
    </div>
  );
}
