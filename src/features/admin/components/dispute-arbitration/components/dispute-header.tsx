'use client';

import React from 'react';
import { RotateCw } from 'lucide-react';
import { useLanguage } from '@/context/language-context';
import { StatCards } from '@/features/admin/components/shared/stat-cards';
import { SearchIcon } from '@/features/admin/components/shared/admin-icons';

export interface DisputeHeaderProps {
  isLoading: boolean;
  onRefresh: () => void;
}

export function DisputeHeader({ isLoading, onRefresh }: DisputeHeaderProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  return (
    <div className="head">
      <div>
        <div className="crumb">{isVie ? 'Giao dịch' : 'Transactions'}</div>
        <h1>{isVie ? 'Tranh chấp & Ký quỹ' : 'Disputes & Escrow'}</h1>
      </div>
      <div className="tools">
        <button type="button" className="btn" onClick={onRefresh} disabled={isLoading}>
          <RotateCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          {isVie ? 'Làm mới' : 'Refresh'}
        </button>
      </div>
    </div>
  );
}

export default DisputeHeader;
