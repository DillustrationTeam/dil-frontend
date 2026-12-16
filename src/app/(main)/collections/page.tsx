'use client';

import { useState } from 'react';
import { Crown, FolderHeart, Sparkles } from 'lucide-react';
import { Collections } from '@/features/marketplace';
import { MyCollectionScreen } from '@/features/auction';
import { OwnedArtworksScreen } from '@/features/client';

type TabKey = 'all_owned' | 'exclusive' | 'albums';

const TABS: { key: TabKey; label: string; icon: typeof Sparkles; activeClass: string; iconClass: string }[] = [
  {
    key: 'all_owned',
    label: 'Tất cả tác phẩm sở hữu',
    icon: Sparkles,
    activeClass: 'border-[#882221] text-[#882221]',
    iconClass: 'text-[#882221]',
  },
  {
    key: 'exclusive',
    label: 'Bộ sưu tập tranh đấu giá',
    icon: Crown,
    activeClass: 'border-[#882221] text-[#882221]',
    iconClass: 'text-[#882221]',
  },
  {
    key: 'albums',
    label: 'Album & Yêu thích',
    icon: FolderHeart,
    activeClass: 'border-[#882221] text-[#882221]',
    iconClass: 'text-[#882221]',
  },
];

export default function CollectionsPage() {
  const [activeTab, setActiveTab] = useState<TabKey>('all_owned');
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Thanh chuyển đổi tab bộ sưu tập */}
      <div className="mb-6 flex gap-6 overflow-x-auto border-b border-[#E7E9EE]">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`flex shrink-0 items-center gap-2 border-b-2 pb-3 text-sm font-semibold transition ${
                isActive ? tab.activeClass : 'border-transparent text-[#5C6578] hover:text-[#0B0D12]'
              }`}
            >
              <Icon size={16} className={isActive ? tab.iconClass : ''} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'all_owned' && <OwnedArtworksScreen />}
      {activeTab === 'exclusive' && <MyCollectionScreen />}
      {activeTab === 'albums' && <Collections />}
    </div>
  );
}
