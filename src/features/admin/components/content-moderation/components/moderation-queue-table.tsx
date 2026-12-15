'use client';

import React from 'react';
import Image from 'next/image';
import { Bot, Eye, ShieldAlert } from 'lucide-react';
import {
  ModerationQueueItemDto,
  ModerationQueueMeta,
} from '@/features/admin/types/moderation.types';
import { useLanguage } from '@/context/language-context';
import { AdminDataTable, AdminTableColumn } from '@/features/admin/components/shared/admin-data-table';
import { StatusBadge, StatusTone } from '@/features/admin/components/shared/status-badge';

interface ModerationQueueTableProps {
  items: ModerationQueueItemDto[];
  meta: ModerationQueueMeta;
  selectedArtworkId?: string | null;
  isLoading: boolean;
  error?: string | null;
  onInspect: (artworkId: string) => void;
  onPageChange: (page: number) => void;
}

function formatShortId(id: string) {
  if (!id) return '#ART-0000';
  const parts = id.split('-');
  const lastPart = parts[parts.length - 1];
  return `#ART-${lastPart.substring(lastPart.length - 4).toUpperCase()}`;
}

function safeScoreBadge(score: number | null | undefined, isVie: boolean) {
  if (score === null || score === undefined) {
    return <StatusBadge label={isVie ? 'Chờ quét' : 'Scan Pending'} tone="n" />;
  }
  const percent = (score * 100).toFixed(1);
  if (score >= 0.9) return <StatusBadge label={`${percent}% ${isVie ? 'AN TOÀN' : 'SAFE'}`} tone="g" />;
  if (score >= 0.7) return <StatusBadge label={`${percent}% ${isVie ? 'CẦN XEM XÉT' : 'BORDERLINE'}`} tone="o" />;
  return <StatusBadge label={`${percent}% ${isVie ? 'RỦI RO NSFW' : 'NSFW RISK'}`} tone="r" />;
}

function statusBadge(status: string, isVie: boolean) {
  const map: Record<string, { label: [string, string]; tone: StatusTone }> = {
    approved: { label: ['Đã duyệt', 'Approved'], tone: 'g' },
    rejected: { label: ['Đã từ chối', 'Rejected'], tone: 'r' },
    hidden: { label: ['Đang ẩn', 'Hidden'], tone: 'n' },
  };
  const entry = map[status.toLowerCase()] ?? { label: ['Chờ duyệt', 'Pending'], tone: 'o' as StatusTone };
  return <StatusBadge label={isVie ? entry.label[0] : entry.label[1]} tone={entry.tone} />;
}

export function ModerationQueueTable({
  items,
  meta,
  isLoading,
  onInspect,
  onPageChange,
}: ModerationQueueTableProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  const columns: AdminTableColumn<ModerationQueueItemDto>[] = [
    {
      key: 'artwork',
      label: isVie ? 'Tác phẩm' : 'Artwork',
      render: (item) => (
        <div className="who">
          <div className="art sm" style={{ position: 'relative' }}>
            {item.imageUrl ? (
              <Image
                src={item.thumbnailUrl || item.imageUrl}
                alt={item.title}
                fill
                sizes="40px"
                className="object-cover"
                unoptimized
              />
            ) : (
              <ShieldAlert className="w-4 h-4" style={{ margin: 'auto' }} />
            )}
          </div>
          <span>
            <b>{item.title}</b>
            <small>
              {formatShortId(item.artworkId)} · @{item.creatorUsername || item.creatorName}
              {item.isAiGenerated ? (
                <>
                  {' '}
                  · <Bot className="w-2.5 h-2.5" style={{ display: 'inline' }} /> AI
                </>
              ) : null}
            </small>
          </span>
        </div>
      ),
    },
    {
      key: 'scan',
      label: isVie ? 'Quét AI NSFW' : 'AI NSFW Scan',
      render: (item) => safeScoreBadge(item.safeScore, isVie),
    },
    {
      key: 'flagReason',
      label: isVie ? 'Lý do cảnh báo' : 'Flag Reason',
      render: (item) => <span className="muted">{item.flagReason || '—'}</span>,
    },
    {
      key: 'status',
      label: isVie ? 'Trạng thái' : 'Status',
      render: (item) => statusBadge(item.moderationStatus, isVie),
    },
    {
      key: 'actions',
      label: isVie ? 'Thao tác' : 'Action',
      numeric: true,
      render: (item) => (
        <button
          type="button"
          className="btn sm"
          onClick={(e) => {
            e.stopPropagation();
            onInspect(item.artworkId);
          }}
        >
          <Eye className="w-3.5 h-3.5" />
          {isVie ? 'Kiểm tra' : 'Inspect'}
        </button>
      ),
    },
  ];

  return (
    <AdminDataTable<ModerationQueueItemDto>
      title={isVie ? 'Hàng đợi tác phẩm cảnh báo' : 'Flagged artwork queue'}
      rows={items}
      rowKey={(item) => item.artworkId}
      columns={columns}
      totalCount={meta.totalCount}
      page={Math.max(0, meta.page - 1)}
      pageSize={meta.pageSize}
      onPageChange={(page) => onPageChange(page + 1)}
      onRowClick={(item) => onInspect(item.artworkId)}
      loading={isLoading}
      emptyTitle={isVie ? 'Không có tác phẩm trong hàng đợi' : 'No artworks in queue'}
      emptyHint={
        isVie
          ? 'Tất cả tác phẩm tải lên đều đáp ứng tiêu chuẩn an toàn AI hoặc bộ lọc tìm kiếm.'
          : 'All uploaded artworks have satisfied AI safety checks or matching filters.'
      }
    />
  );
}

export default ModerationQueueTable;
