'use client';

import React from 'react';
import { useLanguage } from '@/context/language-context';

interface AiReferenceDiscountSliderCardProps {
  discountPercent: number;
  onChange: (value: number) => void;
}

export function AiReferenceDiscountSliderCard({
  discountPercent,
  onChange,
}: AiReferenceDiscountSliderCardProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onChange(parseInt(e.target.value, 10));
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
            <label htmlFor="ai-reference-discount-slider" style={{ fontWeight: 600, fontSize: 13.5 }}>
              {isVie ? 'Giảm giá khi dùng ảnh AI phác thảo' : 'AI Reference Sketch Discount'}
            </label>
            <span className="tag">0% – 30%</span>
          </div>
          <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
            {isVie
              ? 'Áp dụng toàn sàn khi khách gắn ảnh AI phác thảo bố cục làm reference.'
              : 'Applies platform-wide when a client attaches an AI layout sketch as reference.'}
          </div>
        </div>

        <span
          className="tag"
          style={{
            fontSize: 15,
            fontWeight: 700,
            padding: '6px 12px',
            color: 'var(--accent)',
          }}
        >
          {discountPercent}%
        </span>
      </div>

      <div>
        <input
          id="ai-reference-discount-slider"
          type="range"
          min="0"
          max="30"
          step="1"
          value={discountPercent}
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
          <span>0% ({isVie ? 'Tối thiểu' : 'Min'})</span>
          <span>7.5%</span>
          <span>15%</span>
          <span>22.5%</span>
          <span>30% ({isVie ? 'Tối đa' : 'Max'})</span>
        </div>
      </div>
    </div>
  );
}
