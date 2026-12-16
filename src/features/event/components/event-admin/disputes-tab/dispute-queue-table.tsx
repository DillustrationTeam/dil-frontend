'use client';

import React from 'react';
import { useLanguage } from '@/context/language-context';
import { formatUniformDateTime } from '@/lib/date-utils';
import type { SubmissionDisputeDto } from '@/features/admin/types/dispute-arbitration.types';
import {
  AdminDataTable,
  StatusBadge,
  type AdminDataTableLabels,
  type AdminTableColumn,
  type AdminTableTab,
  type StatusTone,
} from '@/features/admin/components/shared';
import {
  getDisputeSource,
  getDisputeSourceLabel,
} from '../../../utils/dispute-source';

export function formatDisputeCategory(category?: string | null): string {
  switch (category) {
    case 'AiArt':
      return 'AI Art';
    case 'Copyright':
      return 'Copyright';
    case 'VoteFraud':
      return 'Vote Fraud';
    case 'RuleViolation':
      return 'Rule Violation';
    case 'ScoreAppeal':
      return 'Score Appeal';
    default:
      return 'Other';
  }
}

export function formatDisputeCode(id: string): string {
  if (!id) return 'DSP-000';
  if (id.startsWith('dsp-')) return id.toUpperCase();
  const clean = id.replace(/-/g, '');
  return `DSP-${clean.slice(0, 4).toUpperCase()}`;
}

const AVATAR_COLORS = ['#882221', '#0BA5EC', '#15B79E', '#F79009', '#EE46BC', '#7A5AF8'];
function avatarColor(seed: string): string {
  const code = seed.split('').reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  return AVATAR_COLORS[code % AVATAR_COLORS.length];
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export type DisputeStatusFilter = 'All' | 'Pending' | 'UnderReview' | 'Resolved' | 'Rejected';

interface DisputeQueueTableProps {
  items: SubmissionDisputeDto[];
  selectedDisputeId?: string | null;
  isLoading: boolean;
  onInspect: (item: SubmissionDisputeDto) => void;
  page: number;
  pageSize?: number;
  totalCount: number;
  onPageChange: (page: number) => void;
  statusFilter: DisputeStatusFilter;
  onStatusFilterChange: (status: DisputeStatusFilter) => void;
  statusCounts: Record<DisputeStatusFilter, number>;
  searchQuery: string;
  onSearchChange: (value: string) => void;
}

export function DisputeQueueTable({
  items,
  isLoading,
  onInspect,
  page,
  pageSize = 6,
  totalCount,
  onPageChange,
  statusFilter,
  onStatusFilterChange,
  statusCounts,
  searchQuery,
  onSearchChange,
}: DisputeQueueTableProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  const formatDisputeCategoryText = (category?: string | null) => {
    switch (category) {
      case 'AiArt':
        return isVie ? 'Tranh AI' : 'AI Art';
      case 'Copyright':
        return isVie ? 'Bản quyền' : 'Copyright';
      case 'VoteFraud':
        return isVie ? 'Gian lận vote' : 'Vote Fraud';
      case 'RuleViolation':
        return isVie ? 'Vi phạm thể lệ' : 'Rule Violation';
      case 'ScoreAppeal':
        return isVie ? 'Khiếu nại điểm' : 'Score Appeal';
      default:
        return isVie ? 'Khác' : 'Other';
    }
  };

  const getPriorityTone = (priority: string): StatusTone => {
    switch (priority) {
      case 'High':
        return 'r';
      case 'Medium':
        return 'o';
      case 'Low':
        return 'g';
      default:
        return 'n';
    }
  };

  const formatPriorityText = (priority: string) => {
    switch (priority) {
      case 'High':
        return isVie ? 'Cao' : 'High';
      case 'Medium':
        return isVie ? 'Trung bình' : 'Medium';
      case 'Low':
        return isVie ? 'Thấp' : 'Low';
      default:
        return priority;
    }
  };

  const getStatusTone = (status: string): StatusTone => {
    switch (status) {
      case 'Pending':
        return 'o';
      case 'UnderReview':
        return 'b';
      case 'Resolved':
        return 'g';
      case 'Rejected':
      default:
        return 'n';
    }
  };

  const formatStatusText = (status: string) => {
    switch (status) {
      case 'Pending':
        return isVie ? 'Chờ xử lý' : 'Pending';
      case 'UnderReview':
        return isVie ? 'Đang duyệt' : 'Under Review';
      case 'Resolved':
        return isVie ? 'Đã giải quyết' : 'Resolved';
      case 'Rejected':
        return isVie ? 'Đã từ chối' : 'Rejected';
      default:
        return status;
    }
  };

  const tabs: AdminTableTab[] = [
    { key: 'All', label: isVie ? 'Tất cả' : 'All', count: statusCounts.All },
    { key: 'Pending', label: isVie ? 'Chờ xử lý' : 'Pending', count: statusCounts.Pending },
    { key: 'UnderReview', label: isVie ? 'Đang duyệt' : 'Under Review', count: statusCounts.UnderReview },
    { key: 'Resolved', label: isVie ? 'Đã giải quyết' : 'Resolved', count: statusCounts.Resolved },
    { key: 'Rejected', label: isVie ? 'Đã từ chối' : 'Rejected', count: statusCounts.Rejected },
  ];

  const tableLabels: Partial<AdminDataTableLabels> = isVie
    ? {
        results: 'vụ tranh chấp',
        noResults: '0 vụ tranh chấp',
        loading: 'Đang tải…',
        prevPage: 'Trang trước',
        nextPage: 'Trang sau',
        range: (from, to, total) => `${from}–${to} trên ${total.toLocaleString('vi-VN')}`,
        page: (p, total) => `Trang ${p} / ${total}`,
      }
    : {
        results: 'disputes',
        noResults: '0 disputes',
        loading: 'Loading…',
        prevPage: 'Previous',
        nextPage: 'Next',
        range: (from, to, total) => `${from}–${to} of ${total.toLocaleString('en-US')}`,
        page: (p, total) => `Page ${p} of ${total}`,
      };

  const columns: AdminTableColumn<SubmissionDisputeDto>[] = [
    {
      key: 'caseId',
      label: 'ID',
      render: (item) => <span className="t-main">{formatDisputeCode(item.id)}</span>,
    },
    {
      key: 'raiser',
      label: isVie ? 'Người khiếu nại' : 'Raiser',
      render: (item) => {
        const name = item.raisedByName || (isVie ? 'Thí sinh' : 'Participant');
        return (
          <div className="who" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span
              className="av"
              style={{
                width: 32,
                height: 32,
                borderRadius: '9999px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 11,
                fontWeight: 600,
                color: '#FFFFFF',
                background: avatarColor(name),
                flexShrink: 0,
              }}
            >
              {initialsOf(name)}
            </span>
            <span style={{ minWidth: 0 }}>
              <b style={{ display: 'block', fontWeight: 500, color: '#0B0D12' }}>{name}</b>
              <small className="muted" style={{ display: 'block', fontSize: 12, color: '#667085', whiteSpace: 'nowrap' }}>
                {formatUniformDateTime(item.createdAt)}
              </small>
            </span>
          </div>
        );
      },
    },
    {
      key: 'priority',
      label: isVie ? 'Ưu tiên' : 'Priority',
      render: (item) => (
        <StatusBadge tone={getPriorityTone(item.priority)} label={formatPriorityText(item.priority)} />
      ),
    },
    {
      key: 'category',
      label: isVie ? 'Phân loại' : 'Category',
      render: (item) => {
        const source = getDisputeSource({
          id: item.id,
          submissionId: item.submissionId,
          category: item.category,
          reason: item.reason,
          source: item.source,
        });
        return (
          <div className="flex items-center gap-1.5 flex-wrap">
            <StatusBadge tone="b" label={formatDisputeCategoryText(item.category)} />
            <StatusBadge tone="n" label={getDisputeSourceLabel(source, isVie)} />
          </div>
        );
      },
    },
    {
      key: 'status',
      label: isVie ? 'Trạng thái' : 'Status',
      render: (item) => <StatusBadge tone={getStatusTone(item.status)} label={formatStatusText(item.status)} />,
    },
  ];

  return (
    <AdminDataTable<SubmissionDisputeDto>
      title={isVie ? 'Hàng đợi Giải quyết Tranh chấp' : 'Contest Dispute Resolution Queue'}
      rows={items}
      rowKey={(item) => item.id}
      columns={columns}
      totalCount={totalCount}
      tabs={tabs}
      activeTab={statusFilter}
      onTabChange={(k) => onStatusFilterChange(k as DisputeStatusFilter)}
      searchValue={searchQuery}
      onSearchChange={onSearchChange}
      searchPlaceholder={isVie ? 'Tìm tranh chấp theo mã đơn, tiêu đề hoặc lý do…' : 'Search dispute by case ID, title, or reason…'}
      onRowClick={onInspect}
      page={page}
      pageSize={pageSize}
      onPageChange={onPageChange}
      loading={isLoading}
      emptyTitle={isVie ? 'Không có tranh chấp nào' : 'No Disputes In Queue'}
      emptyHint={isVie ? 'Tất cả tranh chấp cuộc thi cho lựa chọn này đã được giải quyết.' : 'All contest disputes for this selection have been resolved.'}
      labels={tableLabels}
    />
  );
}
