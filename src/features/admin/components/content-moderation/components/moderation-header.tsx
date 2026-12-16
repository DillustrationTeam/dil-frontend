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
    <div className="head">
      <div>
        <div className="crumb">{isVie ? 'Nội dung' : 'Content'}</div>
        <h1>{isVie ? 'Kiểm duyệt nội dung & AI' : 'Content & AI Moderation'}</h1>
      </div>
      <div className="tools">
        <button type="button" className="btn" onClick={onRefresh} disabled={isLoading}>
          <RotateCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          {isVie ? 'Làm mới' : 'Refresh'}
        </button>
      </div>
      <button type="button" className="btn" onClick={onRefresh} disabled={isLoading}>
        <RotateCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
        {isVie ? 'Làm mới' : 'Refresh'}
      </button>
    </div>
  );
}

export default ModerationHeader;
