'use client';

import React from 'react';
import { RotateCw } from 'lucide-react';
import { useLanguage } from '@/context/language-context';

interface ModerationHeaderProps {
  isLoading: boolean;
  onRefresh: () => void;
}

export function ModerationHeader({ isLoading, onRefresh }: ModerationHeaderProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  return (
    <div className="pagehead">
      <div>
        <h1>{isVie ? 'Kiểm duyệt nội dung & AI' : 'Content & AI Moderation'}</h1>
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
  );
}

export default ModerationHeader;
