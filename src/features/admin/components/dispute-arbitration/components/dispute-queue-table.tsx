'use client';

import React from 'react';
import { Gavel, Lock, User } from 'lucide-react';
import {
  DisputeQueueItemDto,
  DisputeQueueMeta,
  DisputeStatus,
} from '@/features/admin/types/dispute-arbitration.types';
import { useLanguage } from '@/context/language-context';
import { formatUniformDate } from '@/lib/date-utils';
import { AdminDataTable, AdminTableColumn } from '@/features/admin/components/shared/admin-data-table';
import { StatusBadge, StatusTone } from '@/features/admin/components/shared/status-badge';

export interface DisputeQueueTableProps {
  items: DisputeQueueItemDto[];
  meta: DisputeQueueMeta;
  selectedDisputeId: string | null;
  isLoading: boolean;
  error: string | null;
  activeStatus: DisputeStatus;
  onStatusChange: (status: DisputeStatus) => void;
  onInspect: (disputeId: string) => void;
  onPageChange: (page: number) => void;
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount);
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
  onStatusChange,
  onInspect,
  onPageChange,
}: DisputeQueueTableProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  const columns: AdminTableColumn<DisputeQueueItemDto>[] = [
    {
      key: 'id',
      label: isVie ? 'Mã khiếu nại' : 'Dispute ID',
      render: (d) => (
        <span>
          <b className="mono">#DSP-{d.disputeId.substring(0, 8).toUpperCase()}</b>
          <br />
          <small className="muted">{formatUniformDate(d.createdAt)}</small>
        </span>
      ),
    },
    {
      key: 'commission',
      label: isVie ? 'Đơn đặt vẽ' : 'Commission',
      render: (d) => (
        <span>
          <b>{d.commissionTitle}</b>
          <br />
          <small className="muted">{d.reason}</small>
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
          <b className="mono">
            <Lock className="w-3 h-3" style={{ display: 'inline' }} /> {formatCurrency(d.escrowHeldAmount)}
          </b>
          <br />
          <small className="muted">Total: {formatCurrency(d.finalPrice)}</small>
        </span>
      ),
    },
    { key: 'status', label: isVie ? 'Trạng thái' : 'Status', render: (d) => <StatusBadge label={statusLabel(d.status, isVie)} tone={STATUS_TONE[d.status]} /> },
    { key: 'resolution', label: isVie ? 'Phán quyết' : 'Resolution', render: (d) => resolutionBadge(d.resolution, isVie) },
    {
      key: 'actions',
      label: isVie ? 'Thao tác' : 'Action',
      numeric: true,
      render: (d) => (
        <button
          type="button"
          className="btn sm primary"
          onClick={(e) => {
            e.stopPropagation();
            onInspect(d.disputeId);
          }}
        >
          <Gavel className="w-3.5 h-3.5" />
          {isVie ? 'Phân xử' : 'Arbitrate'}
        </button>
      ),
    },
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
      page={Math.max(0, meta.page - 1)}
      pageSize={meta.pageSize}
      onPageChange={(page) => onPageChange(page + 1)}
      onRowClick={(d) => onInspect(d.disputeId)}
      loading={isLoading}
      emptyTitle={isVie ? 'Không có hồ sơ phù hợp' : 'No dispute cases match the specified filters'}
    />
  );
}

export default DisputeQueueTable;
