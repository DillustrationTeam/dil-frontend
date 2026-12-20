'use client';

import React, { useState } from 'react';
import { EyeOff } from 'lucide-react';
import {
  ModerationQueueItemDto,
  ModerationQueueMeta,
  ModerationStatus,
} from '@/features/admin/types/moderation.types';
import { useLanguage } from '@/context/language-context';
import { ChevronLeftIcon, ChevronRightIcon, CheckIcon, CloseIcon, SearchIcon } from '@/features/admin/components/shared/admin-icons';
import { StatusBadge, StatusTone } from '@/features/admin/components/shared/status-badge';
import { formatScanError } from '@/features/artwork-ai/components/artwork-scan-panel';

interface ModerationQueueGridProps {
  items: ModerationQueueItemDto[];
  meta: ModerationQueueMeta;
  statusCounts?: Partial<Record<ModerationStatus, number>>;
  activeStatus: ModerationStatus;
  searchQuery: string;
  isLoading: boolean;
  onStatusChange: (status: ModerationStatus) => void;
  onSearchChange: (search: string) => void;
  onPageChange: (page: number) => void;
  onInspect: (artworkId: string) => void;
  onApprove: (artworkId: string) => void;
  onHide: (artworkId: string) => void;
  onReject: (artworkId: string) => void;
}

const STATUS_TABS: { key: ModerationStatus; label: [string, string] }[] = [
  { key: 'Pending', label: ['Chờ duyệt', 'Pending'] },
  { key: 'Flagged', label: ['AI gắn cờ', 'AI Flagged'] },
  { key: 'Approved', label: ['Đã duyệt', 'Approved'] },
  { key: 'Rejected', label: ['Đã từ chối', 'Rejected'] },
  { key: 'Hidden', label: ['Đã ẩn', 'Hidden'] },
  { key: 'All', label: ['Tất cả', 'All'] },
];

const RESOLVED_STATUS_TONE: Record<string, StatusTone> = {
  approved: 'g',
  rejected: 'r',
  hidden: 'n',
};

function resolvedBadge(status: string, isVie: boolean) {
  const key = status.toLowerCase();
  const labelByKey: Record<string, [string, string]> = {
    approved: ['Đã duyệt', 'Approved'],
    rejected: ['Đã từ chối', 'Rejected'],
    hidden: ['Đang ẩn', 'Hidden'],
  };
  const labels = labelByKey[key] ?? [status, status];
  return <StatusBadge label={isVie ? labels[0] : labels[1]} tone={RESOLVED_STATUS_TONE[key] ?? 'n'} />;
}

function isActionable(status: string) {
  const key = status.toLowerCase();
  return key === 'pending' || key === 'flagged';
}

/**
 * Picks the Sightengine AI-generation detection score when available, falling back to
 * `1 - safeScore` only when `aiDetectionScore` hasn't been populated yet.
 */
function aiConfidencePercent(
  aiDetectionScore: number | null | undefined,
  safeScore: number | null | undefined
): number | null {
  if (aiDetectionScore != null) return Math.round(aiDetectionScore * 100);
  if (safeScore == null) return null;
  return Math.round((1 - safeScore) * 100);
}

function isSevereFlag(reason: string | null | undefined) {
  const r = (reason || '').toLowerCase();
  return r.includes('18+') || r.includes('bản quyền') || r.includes('copyright');
}

export function ModerationQueueGrid({
  items,
  meta,
  statusCounts,
  activeStatus,
  searchQuery,
  isLoading,
  onStatusChange,
  onSearchChange,
  onPageChange,
  onInspect,
  onApprove,
  onHide,
  onReject,
}: ModerationQueueGridProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [searchInput, setSearchInput] = useState(searchQuery);

  const totalPages = Math.max(1, Math.ceil(meta.totalCount / meta.pageSize));
  const page = Math.max(0, meta.page - 1);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchChange(searchInput);
  };

  return (
    <section className="card tcard">
      <div className="thead">
        <div className="r">
          <h2>
            {isVie ? 'Hàng đợi kiểm duyệt' : 'Moderation queue'}
            <span>
              {meta.totalCount.toLocaleString(isVie ? 'vi-VN' : 'en-US')} {isVie ? 'kết quả' : 'results'}
            </span>
          </h2>
          <div className="tools">
            <form onSubmit={handleSearchSubmit}>
              <label className="search" style={{ width: 240 }}>
                <SearchIcon />
                <input
                  type="search"
                  placeholder={isVie ? 'Tiêu đề, người đăng, lý do' : 'Title, creator, reason'}
                  aria-label={isVie ? 'Tìm kiếm hàng đợi kiểm duyệt' : 'Search moderation queue'}
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                />
              </label>
            </form>
          </div>
        </div>
        <div className="tabs" role="tablist">
          {STATUS_TABS.map((tab) => {
            const count =
              statusCounts?.[tab.key] ??
              (tab.key === activeStatus
                ? meta.totalCount
                : tab.key === 'Pending'
                  ? meta.pendingCount
                  : undefined);
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                className={tab.key === activeStatus ? 'on' : undefined}
                onClick={() => onStatusChange(tab.key)}
              >
                {isVie ? tab.label[0] : tab.label[1]}
                {count !== undefined ? <span>{count.toLocaleString(isVie ? 'vi-VN' : 'en-US')}</span> : null}
              </button>
            );
          })}
        </div>
      </div>

      {isLoading ? (
        <div className="empty">
          <b>{isVie ? 'Đang tải…' : 'Loading…'}</b>
        </div>
      ) : items.length === 0 ? (
        <div className="empty" style={{ borderTop: '1px solid var(--line)' }}>
          <b>{isVie ? 'Không có tác phẩm trong hàng đợi' : 'No artworks in queue'}</b>
          {isVie
            ? 'Tất cả tác phẩm tải lên đều đáp ứng tiêu chuẩn an toàn AI hoặc bộ lọc tìm kiếm.'
            : 'All uploaded artworks have satisfied AI safety checks or matching filters.'}
        </div>
      ) : (
        <div className="grid">
          {items.map((item) => {
            const confidence = aiConfidencePercent(item.aiDetectionScore, item.safeScore);
            const actionable = isActionable(item.moderationStatus);
            return (
              <div className="gcard" key={item.artworkId} onClick={() => onInspect(item.artworkId)}>
                <div className="art md" style={{ position: 'relative' }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={item.thumbnailUrl || item.imageUrl} alt={item.title} />
                  <span className="aib">
                    {confidence !== null ? `AI ${confidence}%` : isVie ? 'Báo cáo' : 'Reported'}
                  </span>
                </div>
                <div className="gb" style={{ flex: 1 }}>
                  <b>{item.title}</b>
                  <small>{item.creatorName || item.creatorUsername}</small>
                  {item.flagReason ? (
                    <div>
                      <span className={`flag${isSevereFlag(item.flagReason) ? ' r' : ''}`}>
                        {formatScanError(item.flagReason, isVie)}
                      </span>
                    </div>
                  ) : null}
                </div>
                {actionable ? (
                  <div className="ga" onClick={(e) => e.stopPropagation()}>
                    <button type="button" className="btn" onClick={() => onApprove(item.artworkId)}>
                      <CheckIcon />
                      {isVie ? 'Cho phép' : 'Approve'}
                    </button>
                    <button type="button" className="btn" onClick={() => onHide(item.artworkId)}>
                      <EyeOff className="w-3.5 h-3.5" aria-hidden />
                      {isVie ? 'Ẩn' : 'Hide'}
                    </button>
                    <button type="button" className="btn danger" onClick={() => onReject(item.artworkId)}>
                      <CloseIcon />
                      {isVie ? 'Gỡ' : 'Remove'}
                    </button>
                  </div>
                ) : (
                  <div className="ga">{resolvedBadge(item.moderationStatus, isVie)}</div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="tfoot">
        <span>
          {meta.totalCount
            ? `${page * meta.pageSize + 1}–${Math.min(meta.totalCount, page * meta.pageSize + items.length)} ${isVie ? 'trên' : 'of'} ${meta.totalCount.toLocaleString(isVie ? 'vi-VN' : 'en-US')}`
            : isVie
              ? '0 kết quả'
              : '0 results'}
        </span>
        <div className="pg">
          <button
            type="button"
            className="btn"
            aria-label={isVie ? 'Trang trước' : 'Previous page'}
            disabled={meta.page <= 1}
            onClick={() => onPageChange(meta.page - 1)}
          >
            <ChevronLeftIcon />
          </button>
          <button
            type="button"
            className="btn"
            aria-label={isVie ? 'Trang sau' : 'Next page'}
            disabled={meta.page >= totalPages}
            onClick={() => onPageChange(meta.page + 1)}
          >
            <ChevronRightIcon />
          </button>
          <span style={{ marginLeft: 4 }}>
            {isVie ? `Trang ${page + 1} / ${totalPages}` : `Page ${page + 1} / ${totalPages}`}
          </span>
        </div>
      </div>
    </section>
  );
}

export default ModerationQueueGrid;
