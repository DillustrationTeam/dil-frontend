'use client';

import React, { useState } from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';
import { ModerationStatus } from '@/features/admin/types/moderation.types';
import { useLanguage } from '@/context/language-context';
import { StatCards } from '@/features/admin/components/shared/stat-cards';
import { SearchIcon } from '@/features/admin/components/shared/admin-icons';

interface ModerationHeaderProps {
  pendingCount: number;
  activeStatus: ModerationStatus;
  searchQuery: string;
  isLoading: boolean;
  onStatusChange: (status: ModerationStatus) => void;
  onSearchChange: (search: string) => void;
  onRefresh: () => void;
}

export function ModerationHeader({
  pendingCount,
  activeStatus,
  searchQuery,
  isLoading,
  onStatusChange,
  onSearchChange,
  onRefresh,
}: ModerationHeaderProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [searchInput, setSearchInput] = useState(searchQuery);

  const STATUS_OPTIONS: { label: string; value: ModerationStatus }[] = [
    { label: isVie ? 'Chờ xem xét' : 'Pending Review', value: 'Pending' },
    { label: isVie ? 'Tác phẩm bị cảnh báo' : 'Flagged Artworks', value: 'Flagged' },
    { label: isVie ? 'Đã phê duyệt' : 'Approved', value: 'Approved' },
    { label: isVie ? 'Đã từ chối' : 'Rejected', value: 'Rejected' },
    { label: isVie ? 'Đã ẩn' : 'Hidden', value: 'Hidden' },
    { label: isVie ? 'Tất cả tác phẩm' : 'All Items', value: 'All' },
  ];

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchChange(searchInput);
  };

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>{isVie ? 'Hàng đợi kiểm duyệt nội dung & AI' : 'Content & AI Moderation Queue'}</h1>
          <p className="desc">
            {isVie
              ? 'Đánh giá kết quả quét AI Cloud NSFW, phân loại tag và các tác phẩm bị người dùng báo cáo.'
              : 'Evaluate AI Cloud NSFW scan results, tag classifications, and user-flagged artworks.'}
          </p>
        </div>
        <button type="button" className="btn" onClick={onRefresh} disabled={isLoading}>
          <RotateCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          {isVie ? 'Làm mới' : 'Refresh'}
        </button>
      </div>

      <StatCards
        items={[
          {
            label: isVie ? 'Tác phẩm chờ xem xét' : 'Items pending review',
            value: pendingCount,
            icon: <AlertTriangle className="w-3.5 h-3.5" />,
            tone: 'orange',
          },
        ]}
      />

      <div className="card" style={{ padding: 16, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: 8 }}>
          <label className="search" style={{ width: 280 }}>
            <SearchIcon />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={isVie ? 'Tìm theo tiêu đề, tác giả hoặc ID...' : 'Search by title, creator, or ID...'}
            />
          </label>
          <button type="submit" className="btn sm">
            {isVie ? 'Tìm' : 'Find'}
          </button>
        </form>

        <select
          value={activeStatus}
          onChange={(e) => onStatusChange(e.target.value as ModerationStatus)}
          className="inp"
          style={{ width: 'auto' }}
        >
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {isVie ? `Lọc: ${opt.label}` : `Filter: ${opt.label}`}
            </option>
          ))}
        </select>
      </div>
    </>
  );
}
