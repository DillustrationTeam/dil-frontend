'use client';

import React, { useState } from 'react';
import { CheckCircle2, Clock, Lock, RotateCw } from 'lucide-react';
import { DisputeStatus } from '@/features/admin/types/dispute-arbitration.types';
import { useLanguage } from '@/context/language-context';
import { StatCards } from '@/features/admin/components/shared/stat-cards';
import { SearchIcon } from '@/features/admin/components/shared/admin-icons';

export interface DisputeHeaderProps {
  pendingCount: number;
  underReviewCount: number;
  resolvedCount: number;
  totalLockedEscrow: number;
  activeStatus: DisputeStatus;
  searchQuery: string;
  isLoading: boolean;
  onStatusChange: (status: DisputeStatus) => void;
  onSearchChange: (search: string) => void;
  onRefresh: () => void;
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function DisputeHeader({
  pendingCount,
  underReviewCount,
  resolvedCount,
  totalLockedEscrow,
  searchQuery,
  isLoading,
  onSearchChange,
  onRefresh,
}: DisputeHeaderProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [prevSearchQuery, setPrevSearchQuery] = useState(searchQuery);
  const [localSearch, setLocalSearch] = useState(searchQuery);

  if (searchQuery !== prevSearchQuery) {
    setPrevSearchQuery(searchQuery);
    setLocalSearch(searchQuery);
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      onSearchChange(localSearch);
    }
  };

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>{isVie ? 'Phân xử Tranh chấp & Ký quỹ' : 'Dispute Resolution & Escrow Arbitration'}</h1>
          <p className="desc">
            {isVie
              ? 'Thẩm tra lịch sử trao đổi phòng làm việc, đánh giá yêu cầu hai bên và thực thi quyết toán hoàn tiền ký quỹ.'
              : 'Investigate workroom chat transcripts, review party claims, and execute atomic escrow refund settlements.'}
          </p>
        </div>
        <button type="button" className="btn" onClick={onRefresh} disabled={isLoading}>
          <RotateCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          {isVie ? 'Đồng bộ hàng đợi' : 'Sync Live Queue'}
        </button>
      </div>

      <StatCards
        items={[
          {
            label: isVie ? 'Tổng tiền đang ký quỹ' : 'Total Locked Escrow',
            value: formatCurrency(totalLockedEscrow),
            icon: <Lock className="w-3.5 h-3.5" />,
          },
          {
            label: isVie ? 'Chờ phân xử' : 'Pending Adjudication',
            value: `${pendingCount} ${isVie ? 'hồ sơ' : 'cases'}`,
            icon: <Clock className="w-3.5 h-3.5" />,
            tone: 'orange',
          },
          {
            label: isVie ? 'Đang xem xét' : 'Under Review',
            value: `${underReviewCount} ${isVie ? 'hồ sơ' : 'cases'}`,
            tone: 'gray',
          },
          {
            label: isVie ? 'Đã giải quyết & Quyết toán' : 'Resolved & Settled',
            value: `${resolvedCount} ${isVie ? 'hồ sơ' : 'cases'}`,
            icon: <CheckCircle2 className="w-3.5 h-3.5" />,
            tone: 'green',
          },
        ]}
      />

      <label className="search" style={{ width: 320 }}>
        <SearchIcon />
        <input
          type="text"
          placeholder={isVie ? 'Tìm mã tranh chấp, khách hàng, họa sĩ...' : 'Search dispute ID, client, creator...'}
          value={localSearch}
          onChange={(e) => setLocalSearch(e.target.value)}
          onKeyDown={handleKeyDown}
        />
      </label>
    </>
  );
}

export default DisputeHeader;
