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
    <div className="head">
      <div>
        <div className="crumb">{isVie ? 'Tài chính' : 'Finance'}</div>
        <h1>{isVie ? 'Cấu hình phí & chính sách' : 'Fees & Policies'}</h1>
      </div>

      <div className="tools">
        <StatusBadge
          label={isVie ? 'Đang áp dụng' : 'Live Policy'}
          tone="g"
        />
        <button
          type="button"
          className="btn"
          onClick={onRefresh}
          disabled={loading || updating}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {isVie ? 'Làm mới' : 'Refresh'}
        </button>
      </div>
    </div>
  );
}
