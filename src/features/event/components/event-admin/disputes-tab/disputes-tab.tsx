'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import toast from 'react-hot-toast';
import { AdminDrawer, StatusBadge } from '@/features/admin/components/shared';
import { DisputesStats } from './disputes-stats';
import { DisputeQueueTable, formatDisputeCode, type DisputeStatusFilter } from './dispute-queue-table';
import { DisputeInspectionPanel } from './dispute-inspection-panel';
import {
  ContestSearchSelect,
  matchesEventId,
  resolveEventId,
} from '../permissions-tab/permissions-tab';
import { adminDisputeService } from '@/features/admin/services/dispute.service';
import { useLanguage } from '@/context/language-context';
import { eventService } from '../../../services/event.service';
import { normalizeEventStatus, type EventListItemDto } from '../../../types/event.types';
import type {
  SubmissionDisputeDto,
  SubmissionDisputeStatus,
} from '@/features/admin/types/dispute-arbitration.types';

export function DisputesTab() {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  const [events, setEvents] = useState<EventListItemDto[]>([]);
  // Default to 'all' so admin initially sees the queue-wide disputes
  const [selectedEventId, setSelectedEventId] = useState<string>('all');
  const [disputes, setDisputes] = useState<SubmissionDisputeDto[]>([]);
  const [selectedDisputeId, setSelectedDisputeId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Filter States: Search bar + Status only
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<SubmissionDisputeStatus>('All');

  // Pagination
  const [page, setPage] = useState(1);
  const pageSize = 10;


  const ALL_CONTESTS_ITEM: EventListItemDto = {
    id: 'all',
    title: isVie ? 'Tất cả cuộc thi (Toàn hàng đợi)' : 'All Contests (Queue-wide)',
    status: 'All',
  } as EventListItemDto;

  // Real backend events
  const allEvents = [ALL_CONTESTS_ITEM, ...events];
  const selectedEvent =
    selectedEventId === 'all'
      ? ALL_CONTESTS_ITEM
      : allEvents.find((e) => matchesEventId(e.id, selectedEventId));

  // Check if judging phase has started / active
  const selectedStatus =
    selectedEvent && selectedEvent.id !== 'all' ? normalizeEventStatus(selectedEvent.status) : null;
  const isJudgingPhaseActive =
    selectedEvent && selectedEvent.id !== 'all'
      ? selectedStatus === 'Judging' ||
        selectedStatus === 'Ended' ||
        (selectedEvent.judgingStartAt ? new Date() >= new Date(selectedEvent.judgingStartAt) : false)
      : false;

  // 1. Fetch available events for contest selection
  useEffect(() => {
    async function fetchEvents() {
      try {
        const res = await eventService.list({ pageSize: 50 });
        if (res.items && res.items.length > 0) {
          setEvents(res.items);
        }
      } catch (err: unknown) {
        console.error('Failed to load events list:', err);
        toast.error(err instanceof Error ? err.message : 'Không thể tải danh sách sự kiện.');
      }
    }
    void fetchEvents();
  }, []);

  // 2. Load disputes from backend API
  const loadDisputes = useCallback(
    async (eventId?: string) => {
      setIsLoading(true);
      const targetEventId = eventId !== undefined ? eventId : selectedEventId;
      const resolvedGuid = resolveEventId(targetEventId);
      const isGuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(resolvedGuid || '');
      try {
        const res = await adminDisputeService.getSubmissionDisputeQueue({
          // If targetEventId is 'all', query all disputes across all contests
          eventId: isGuid && targetEventId !== 'all' ? resolvedGuid : undefined,
          status: undefined,
          page: 1,
          pageSize: 100,
        });

        if (res.items) {
          setDisputes(res.items);
          window.dispatchEvent(new CustomEvent('dil:disputes-updated'));
        }
      } catch (err: unknown) {
        console.error('Failed to load disputes from backend:', err);
        const msg = err instanceof Error ? err.message : 'Failed to load disputes from backend';
        toast.error(msg);
        setDisputes([]);
      } finally {
        setIsLoading(false);
      }
    },
    [selectedEventId, statusFilter]
  );

  useEffect(() => {
    void (async () => {
      await Promise.resolve();
      await loadDisputes(selectedEventId);
    })();
  }, [selectedEventId, statusFilter, loadDisputes]);

  // Reload queue when admin returns to this browser tab/window
  useEffect(() => {
    const handleRefreshOnFocus = () => {
      if (document.visibilityState === 'visible') {
        void loadDisputes(selectedEventId);
      }
    };
    window.addEventListener('focus', handleRefreshOnFocus);
    document.addEventListener('visibilitychange', handleRefreshOnFocus);
    return () => {
      window.removeEventListener('focus', handleRefreshOnFocus);
      document.removeEventListener('visibilitychange', handleRefreshOnFocus);
    };
  }, [selectedEventId, loadDisputes]);

  // 1. Contest-scoped disputes (for KPI stats & filtering)
  const contestDisputes = useMemo(() => {
    if (!selectedEventId || selectedEventId === 'all') {
      return disputes;
    }
    return disputes.filter((item) => matchesEventId(item.eventId, selectedEventId));
  }, [disputes, selectedEventId]);

  // 2. Filter computation for Table (applies status filter & search query)
  const filteredDisputes = useMemo(() => {
    return contestDisputes.filter((item) => {
      // 1. Status filter
      if (statusFilter !== 'All' && item.status !== statusFilter) {
        return false;
      }
      // 2. Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchCode = formatDisputeCode(item.id).toLowerCase().includes(q);
        const matchTitle = (item.submissionTitle || '').toLowerCase().includes(q);
        const matchEvent = (item.eventTitle || '').toLowerCase().includes(q);
        const matchReason = (item.reason || '').toLowerCase().includes(q);
        const matchCategory = (item.category || '').toLowerCase().includes(q);
        const matchReporter = (item.raisedByName || '').toLowerCase().includes(q);
        return matchCode || matchTitle || matchEvent || matchReason || matchCategory || matchReporter;
      }
      return true;
    });
  }, [contestDisputes, statusFilter, searchQuery]);

  // Derive the active dispute ID only when user explicitly selected one in filteredDisputes
  const effectiveSelectedDisputeId =
    selectedDisputeId && filteredDisputes.some((d) => d.id === selectedDisputeId)
      ? selectedDisputeId
      : null;

  // Pagination calculation
  const totalCount = filteredDisputes.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredDisputes.slice(start, start + pageSize);
  }, [filteredDisputes, page, pageSize]);

  // Currently selected dispute for subpanel inspection
  const selectedDispute = useMemo(() => {
    if (!effectiveSelectedDisputeId) return null;
    return disputes.find((d) => d.id === effectiveSelectedDisputeId) || null;
  }, [disputes, effectiveSelectedDisputeId]);

  const handleInspect = (item: SubmissionDisputeDto) => {
    setSelectedDisputeId(item.id);
  };

  // Execute ruling handler
  const handleExecuteRuling = async (
    disputeId: string,
    resolution: 'Dismiss' | 'Disqualify' | 'RequestReEvaluation',
    note: string
  ) => {
    setIsSubmitting(true);
    try {
      await adminDisputeService.resolveSubmissionDispute(disputeId, {
        resolution,
        note,
      });

      const caseCode = formatDisputeCode(disputeId);
      const actionName =
        resolution === 'RequestReEvaluation'
          ? 'Re-evaluation Requested'
          : resolution;
      toast.success(
        isVie
          ? `Đã thực thi phán quyết: Hồ sơ ${caseCode} được đánh dấu là ${actionName}!`
          : `Ruling executed: Case ${caseCode} marked as ${actionName}!`
      );

      // Reload disputes from backend to ensure state is synchronized
      await loadDisputes(selectedEventId);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to execute arbitration ruling.';
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const statusCounts = useMemo<Record<DisputeStatusFilter, number>>(
    () => ({
      All: contestDisputes.length,
      Pending: contestDisputes.filter((d) => d.status === 'Pending').length,
      UnderReview: contestDisputes.filter((d) => d.status === 'UnderReview').length,
      Resolved: contestDisputes.filter((d) => d.status === 'Resolved').length,
      Rejected: contestDisputes.filter((d) => d.status === 'Rejected').length,
    }),
    [contestDisputes]
  );

  // KPI Statistics - Strictly derived from contestDisputes to ensure 100% sync with table!
  const openCount = contestDisputes.filter((d) => d.status === 'Pending' || d.status === 'UnderReview').length;
  const highPriorityCount = contestDisputes.filter((d) => d.priority === 'High').length;
  const resolvedCount = contestDisputes.filter((d) => d.status === 'Resolved' || d.status === 'Rejected').length;
  const overdueCount = 0;

  return (
    <div className="space-y-4">
      {/* Target Contest Selector */}
      <div className="card panel">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <label className="text-xs font-semibold shrink-0" style={{ color: 'var(--muted)' }}>
            {isVie ? 'Cuộc thi mục tiêu:' : 'Target Contest:'}
          </label>
          <ContestSearchSelect
            events={events}
            selectedEventId={selectedEventId}
            onSelectEvent={(id) => {
              setSelectedEventId(id);
              setPage(1);
            }}
            showAllOption={true}
          />
        </div>
      </div>

      {/* KPI Summary Cards */}
      <DisputesStats
        openCount={openCount}
        highPriorityCount={highPriorityCount}
        resolvedCount={resolvedCount}
        overdueCount={overdueCount}
      />

      {/* Flagged Contest Dispute Queue Table */}
      <DisputeQueueTable
        items={paginatedItems}
        selectedDisputeId={effectiveSelectedDisputeId}
        isLoading={isLoading}
        onInspect={handleInspect}
        page={page}
        pageSize={pageSize}
        totalCount={totalCount}
        onPageChange={setPage}
        statusFilter={statusFilter as DisputeStatusFilter}
        onStatusFilterChange={(next) => {
          setStatusFilter(next as SubmissionDisputeStatus);
          setPage(1);
        }}
        statusCounts={statusCounts}
        searchQuery={searchQuery}
        onSearchChange={(val) => {
          setSearchQuery(val);
          setPage(1);
        }}
      />

      {/* Detailed Inspection & Ruling Subpanel */}
      <AdminDrawer
        open={Boolean(selectedDispute)}
        onClose={() => setSelectedDisputeId(null)}
        title={isVie ? 'Hồ sơ tranh chấp & Bảng phán quyết' : 'Dispute Dossier & Ruling Console'}
        subtitle={
          selectedDispute
            ? `${formatDisputeCode(selectedDispute.id)} · ${selectedDispute.eventTitle || (isVie ? 'Cuộc thi' : 'Contest Event')}`
            : undefined
        }
        badge={
          selectedDispute ? (
            <StatusBadge
              tone={
                selectedDispute.status === 'Pending'
                  ? 'o'
                  : selectedDispute.status === 'UnderReview'
                  ? 'b'
                  : selectedDispute.status === 'Resolved'
                  ? 'g'
                  : 'n'
              }
              label={
                selectedDispute.status === 'Pending'
                  ? isVie
                    ? 'Chờ xử lý'
                    : 'Pending'
                  : selectedDispute.status === 'UnderReview'
                  ? isVie
                    ? 'Đang duyệt'
                    : 'Under Review'
                  : selectedDispute.status === 'Resolved'
                  ? isVie
                    ? 'Đã giải quyết'
                    : 'Resolved'
                  : isVie
                  ? 'Đã từ chối'
                  : 'Rejected'
              }
            />
          ) : undefined
        }
        wide
        closeLabel={isVie ? 'Đóng' : 'Close'}
      >
        <DisputeInspectionPanel
          dispute={selectedDispute}
          isLoading={isLoading}
          isSubmitting={isSubmitting}
          onExecuteRuling={handleExecuteRuling}
          onClose={() => setSelectedDisputeId(null)}
        />
      </AdminDrawer>
    </div>
  );
}
