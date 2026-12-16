'use client';

import React from 'react';
import { Lock, User } from 'lucide-react';
import {
  DisputeQueueItemDto,
  DisputeQueueMeta,
  DisputeStatus,
} from '@/features/admin/types/dispute-arbitration.types';
import { useLanguage } from '@/context/language-context';
import { formatUniformDate } from '@/lib/date-utils';
import {
  AdminDataTable,
  AdminDataTableLabels,
  AdminTableColumn,
} from '@/features/admin/components/shared/admin-data-table';
import { StatusBadge, StatusTone } from '@/features/admin/components/shared/status-badge';

export interface DisputeQueueTableProps {
  items: DisputeQueueItemDto[];
  meta: DisputeQueueMeta;
  selectedDisputeId: string | null;
  isLoading: boolean;
  error: string | null;
  activeStatus: DisputeStatus;
  searchQuery: string;
  onStatusChange: (status: DisputeStatus) => void;
  onSearchChange: (search: string) => void;
  onInspect: (disputeId: string) => void;
  onPageChange: (page: number) => void;
}

function formatCurrency(amount: number, isVie: boolean): string {
  return `${Math.round(amount).toLocaleString(isVie ? 'vi-VN' : 'en-US')} ₫`;
}

const STATUS_TONE: Record<DisputeStatus, StatusTone> = {
  All: 'n',
  Pending: 'o',
  UnderReview: 'b',
  Resolved: 'g',
};

function statusLabel(status: DisputeStatus, isVie: boolean): string {
  switch (status) {
    case 'Pending':
      return isVie ? 'Cần xử lý' : 'Pending Action';
    case 'UnderReview':
      return isVie ? 'Đang xem xét' : 'Under Review';
    case 'Resolved':
      return isVie ? 'Đã phân xử' : 'Resolved';
    default:
      return status;
  }
}

function resolutionBadge(resolution: string | null | undefined, isVie: boolean) {
  if (!resolution) return <span className="muted">—</span>;
  if (resolution === 'ClientWin100') return <StatusBadge label={isVie ? 'Hoàn 100% cho Khách' : '100% Client Refund'} tone="g" />;
  if (resolution === 'ArtistWin100') return <StatusBadge label={isVie ? 'Trả 100% cho Họa sĩ' : '100% Creator Payout'} tone="b" />;
  return <StatusBadge label={isVie ? 'Chia thỏa thuận' : 'Split Compromise'} tone="o" />;
}

export function DisputeQueueTable({
  items,
  meta,
  isLoading,
  activeStatus,
  searchQuery,
  onStatusChange,
  onSearchChange,
  onInspect,
  onPageChange,
}: DisputeQueueTableProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  const tableLabels: Partial<AdminDataTableLabels> | undefined = isVie
    ? undefined
    : {
      results: 'results',
      noResults: 'No disputes found',
      selectedPrefix: 'Selected',
      clearSelection: 'Clear',
      loading: 'Loading...',
      prevPage: 'Previous page',
      nextPage: 'Next page',
      selectAll: 'Select all',
      selectRow: 'Select row',
      range: (from, to, total) => `${from}–${to} of ${total}`,
      page: (page, totalPages) => `Page ${page} / ${totalPages}`,
    };

  const columns: AdminTableColumn<DisputeQueueItemDto>[] = [
    {
      key: 'id',
      label: isVie ? 'Mã khiếu nại' : 'Dispute ID',
      render: (d) => (
        <span>
          <b>#DSP-{d.disputeId.substring(0, 8).toUpperCase()}</b>
          <br />
          <small className="muted">{formatUniformDate(d.createdAt)}</small>
        </span>
      ),
    },
    {
      key: 'parties',
      label: isVie ? 'Các bên' : 'Parties',
      render: (d) => (
        <span style={{ fontSize: 12.5 }}>
          <div>
            <User className="w-3 h-3" style={{ display: 'inline' }} /> @{d.clientName.replace(/\s+/g, '')} ({isVie ? 'Khách' : 'Client'})
          </div>
          <div>
            <User className="w-3 h-3" style={{ display: 'inline' }} /> @{d.creatorName.replace(/\s+/g, '')} ({isVie ? 'Họa sĩ' : 'Creator'})
          </div>
        </span>
      ),
    },
    {
      key: 'escrow',
      label: isVie ? 'Tiền ký quỹ' : 'Locked Escrow',
      numeric: true,
      render: (d) => (
        <span>
          <b>
            <Lock className="w-3 h-3" style={{ display: 'inline', marginRight: 4 }} />
            {formatCurrency(d.escrowHeldAmount, isVie)}
          </b>
          <br />
          <small className="muted">
            {isVie ? 'Tổng:' : 'Total:'} {formatCurrency(d.finalPrice, isVie)}
          </small>
        </span>
      ),
    },
    { key: 'status', label: isVie ? 'Trạng thái' : 'Status', render: (d) => <StatusBadge label={statusLabel(d.status, isVie)} tone={STATUS_TONE[d.status]} /> },
    { key: 'resolution', label: isVie ? 'Phán quyết' : 'Resolution', render: (d) => resolutionBadge(d.resolution, isVie) },
  ];

  return (
    <AdminDataTable<DisputeQueueItemDto>
      title={isVie ? 'Hàng đợi tranh chấp' : 'Dispute arbitration queue'}
      rows={items}
      rowKey={(d) => d.disputeId}
      columns={columns}
      totalCount={meta.totalCount}
      tabs={[
        { key: 'All', label: isVie ? 'Tất cả' : 'All' },
        { key: 'Pending', label: isVie ? 'Chờ phân xử' : 'Pending', count: meta.pendingCount },
        { key: 'UnderReview', label: isVie ? 'Đang xem xét' : 'Under Review', count: meta.underReviewCount },
        { key: 'Resolved', label: isVie ? 'Đã giải quyết' : 'Resolved', count: meta.resolvedCount },
      ]}
      activeTab={activeStatus}
      onTabChange={(key) => onStatusChange(key as DisputeStatus)}
      searchValue={searchQuery}
      onSearchChange={onSearchChange}
      searchPlaceholder={isVie ? 'Tìm mã khiếu nại…' : 'Search dispute ID…'}
      labels={tableLabels}
      page={Math.max(0, meta.page - 1)}
      pageSize={meta.pageSize}
      onPageChange={(page) => onPageChange(page + 1)}
      onRowClick={(d) => onInspect(d.disputeId)}
      loading={isLoading}
      emptyTitle={isVie ? 'Không có hồ sơ phù hợp' : 'No dispute cases match the specified filters'}
      emptyHint={
        isVie
          ? 'Chưa có dữ liệu phù hợp.'
          : 'Try adjusting the status tab or search query.'
      }
    />
  );
}

export default DisputeQueueTable;
