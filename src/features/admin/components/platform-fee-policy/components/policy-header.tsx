'use client';

import React from 'react';
import { RefreshCw } from 'lucide-react';
import { useLanguage } from '@/context/language-context';
import { StatusBadge } from '@/features/admin/components/shared/status-badge';

interface PolicyHeaderProps {
  loading: boolean;
  updating: boolean;
  onRefresh: () => void;
}

export function PolicyHeader({ loading, updating, onRefresh }: PolicyHeaderProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  return (
    <div className="pagehead">
      <div>
        <h1>{isVie ? 'Biểu phí & Chính sách Nền tảng' : 'Platform Fee Rate & Policy Console'}</h1>
        <p className="desc">
          {isVie
            ? 'Cấu hình tỷ lệ hoa hồng nền tảng (5% - 15%), chính sách giải ngân ký quỹ và giới hạn chỉnh sửa.'
            : 'Configure global platform commission fee rates (5% - 15%), escrow release policies, and revision rules.'}
        </p>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <button type="button" className="btn" onClick={onRefresh} disabled={loading || updating} title={isVie ? 'Làm mới từ máy chủ' : 'Refresh from server'}>
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
        <StatusBadge label={isVie ? 'Chính sách đang áp dụng' : 'Live Policy Active'} tone="g" />
      </div>
    </div>
  );
}
