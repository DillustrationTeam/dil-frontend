'use client';

import React, { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import {
  RefreshCw,
  PlusCircle,
  Layers,
  AlertTriangle,
  BellRing,
  ArrowRight,
  Pencil,
  FastForward,
  Trash2,
} from 'lucide-react';
import type { EventListItemDto, EventFilters, EventSortOption } from '../../types/event.types';
import { getEventStatusLabel, normalizeEventStatus } from '../../types/event.types';
import { eventService } from '../../services/event.service';
import { adminDisputeService } from '@/features/admin/services/dispute.service';
import { formatUniformDate } from '@/lib/date-utils';
import { AdvancePeriodModal } from '../event/advance-period-modal';

import { PermissionsTab } from './permissions-tab/permissions-tab';
import { DisputesTab } from './disputes-tab/disputes-tab';
import { PublishTab } from './publish-tab/publish-tab';
import { useLanguage } from '@/context/language-context';
import { AdminModal } from '@/features/admin/components/shared/admin-modal';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  SearchIcon,
} from '@/features/admin/components/shared/admin-icons';

export type AdminEventsTab = 'create' | 'permissions' | 'disputes' | 'publish';

const PAGE_SIZE = 8;
const emptySubscribe = () => () => {};

const STATUS_TABS: Array<{ key: string; label: [string, string] }> = [
  { key: '', label: ['Tất cả', 'All'] },
  { key: 'Open', label: ['Đang mở', 'Open'] },
  { key: 'Upcoming', label: ['Chờ mở', 'Upcoming'] },
  { key: 'Judging', label: ['Đang chấm', 'Judging'] },
  { key: 'Ended', label: ['Đã kết thúc', 'Ended'] },
  { key: 'Draft', label: ['Bản nháp', 'Draft'] },
];

export function EventAdminScreen() {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const router = useRouter();
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const [activeTab, setActiveTab] = useState<AdminEventsTab>('create');
  const [events, setEvents] = useState<EventListItemDto[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [openDisputesCount, setOpenDisputesCount] = useState(0);

  useEffect(() => {
    const tabParam = new URLSearchParams(window.location.search).get('tab');
    if (
      tabParam === 'create' ||
      tabParam === 'permissions' ||
      tabParam === 'disputes' ||
      tabParam === 'publish'
    ) {
      setActiveTab(tabParam);
    }
  }, []);

  const refreshOpenDisputesCount = useCallback(async () => {
    try {
      const res = await adminDisputeService.getSubmissionDisputeQueue({ page: 1, pageSize: 100 });
      const count = (res.items || []).filter(
        (d) => d.status === 'Pending' || d.status === 'UnderReview',
      ).length;
      setOpenDisputesCount(count);
    } catch {
      // Ignore if endpoint is temporarily unavailable
    }
  }, []);

  useEffect(() => {
    void refreshOpenDisputesCount();
    const handleRefresh = () => {
      if (document.visibilityState === 'visible') {
        void refreshOpenDisputesCount();
      }
    };
    const handleDisputesUpdated = () => {
      void refreshOpenDisputesCount();
    };
    window.addEventListener('focus', handleRefresh);
    document.addEventListener('visibilitychange', handleRefresh);
    window.addEventListener('dil:disputes-updated', handleDisputesUpdated);
    return () => {
      window.removeEventListener('focus', handleRefresh);
      document.removeEventListener('visibilitychange', handleRefresh);
      window.removeEventListener('dil:disputes-updated', handleDisputesUpdated);
    };
  }, [refreshOpenDisputesCount]);

  const [eventToDelete, setEventToDelete] = useState<EventListItemDto | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [eventToAdvance, setEventToAdvance] = useState<EventListItemDto | null>(null);

  const [status, setStatus] = useState<string>('');
  const [sortBy, setSortBy] = useState<EventSortOption>('latest');
  const [keyword, setKeyword] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [tabRefreshKey, setTabRefreshKey] = useState<number>(0);

  const fetchStatusCounts = useCallback(async (search: string) => {
    const keys = ['', 'Open', 'Upcoming', 'Judging', 'Ended', 'Draft'];
    const entries = await Promise.all(
      keys.map((k) =>
        eventService
          .list({
            status: k || undefined,
            includeDrafts: true,
            search: search.trim() || undefined,
            page: 1,
            pageSize: 1,
          })
          .then((r) => [k, r.totalCount ?? r.items.length] as const)
          .catch(() => [k, undefined] as const),
      ),
    );
    const next: Record<string, number> = {};
    for (const [k, c] of entries) {
      if (c !== undefined) next[k] = c;
    }
    setStatusCounts(next);
  }, []);

  const refreshEvents = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const filters: EventFilters = {
        status: status || undefined,
        includeDrafts: true,
        sortBy,
        search: keyword.trim() || undefined,
        page,
        pageSize: PAGE_SIZE,
      };
      const [res] = await Promise.all([
        eventService.list(filters),
        fetchStatusCounts(keyword),
      ]);
      setEvents(res?.items ?? []);
      setTotalCount(res?.totalCount ?? res?.items?.length ?? 0);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : isVie
            ? 'Không thể tải danh sách sự kiện.'
            : 'Failed to load events.';
      setLoadError(msg);
      setEvents([]);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let ignore = false;

    async function loadData() {
      setLoading(true);
      setLoadError(null);
      try {
        const filters: EventFilters = {
          status: status || undefined,
          includeDrafts: true,
          sortBy,
          search: keyword.trim() || undefined,
          page,
          pageSize: PAGE_SIZE,
        };
        const [res] = await Promise.all([
          eventService.list(filters),
          fetchStatusCounts(keyword),
        ]);
        if (!ignore) {
          setEvents(res?.items ?? []);
          setTotalCount(res?.totalCount ?? res?.items?.length ?? 0);
        }
      } catch (err: unknown) {
        if (!ignore) {
          const msg =
            err instanceof Error
              ? err.message
              : isVie
                ? 'Không thể tải danh sách sự kiện.'
                : 'Failed to load events.';
          setLoadError(msg);
          setEvents([]);
          toast.error(msg);
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    if (activeTab === 'create') {
      void loadData();
    }

    return () => {
      ignore = true;
    };
  }, [status, sortBy, keyword, page, activeTab, tabRefreshKey, isVie, fetchStatusCounts]);

  const handleSelectTab = (tab: AdminEventsTab) => {
    setActiveTab(tab);
    setTabRefreshKey((k) => k + 1);
  };

  const handleConfirmDeleteEvent = async () => {
    if (!eventToDelete) return;
    setIsDeleting(true);
    try {
      await eventService.delete(eventToDelete.id);
      toast.success(
        isVie
          ? `Đã xóa sự kiện "${eventToDelete.title}" thành công.`
          : `Event "${eventToDelete.title}" deleted successfully.`,
      );
      setEventToDelete(null);
      await refreshEvents();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : isVie
            ? 'Không thể xóa sự kiện.'
            : 'Failed to delete event.',
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <div className="wrap">
      <div className="head">
        <div>
          <div className="crumb">{isVie ? 'Sự kiện' : 'Events'}</div>
          <h1>{isVie ? 'Sự kiện & giải thưởng' : 'Events & Awards'}</h1>
        </div>
        <div className="tools">
          <button
            type="button"
            className="btn primary"
            onClick={() => router.push('/admin/events/create')}
          >
            <PlusCircle className="w-3.5 h-3.5" />
            {isVie ? 'Tạo cuộc thi' : 'Create Event'}
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => void refreshEvents()}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            {isVie ? 'Làm mới' : 'Refresh'}
          </button>
        </div>
      </div>

      <div className="seg" role="group" style={{ marginBottom: 16, flexWrap: 'wrap' }}>
        <button
          type="button"
          className={activeTab === 'create' ? 'on' : undefined}
          onClick={() => handleSelectTab('create')}
        >
          {isVie ? 'Quản lý sự kiện' : 'Event Management'}
        </button>
        <button
          type="button"
          className={activeTab === 'permissions' ? 'on' : undefined}
          onClick={() => handleSelectTab('permissions')}
        >
          {isVie ? 'Phân quyền Giám khảo' : 'Jury Permissions'}
        </button>
        <button
          type="button"
          className={activeTab === 'disputes' ? 'on' : undefined}
          onClick={() => handleSelectTab('disputes')}
        >
          {isVie ? 'Xử lý khiếu nại' : 'Dispute Resolution'}
          {openDisputesCount > 0 ? ` (${openDisputesCount})` : ''}
        </button>
        <button
          type="button"
          className={activeTab === 'publish' ? 'on' : undefined}
          onClick={() => handleSelectTab('publish')}
        >
          {isVie ? 'Công bố kết quả' : 'Publish Results'}
        </button>
      </div>

      {openDisputesCount > 0 && activeTab !== 'disputes' && (
        <div
          className="box soft"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            marginBottom: 16,
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <BellRing className="w-4 h-4" style={{ color: '#DC6803' }} />
            <span>
              <b style={{ display: 'block' }}>
                {isVie
                  ? `Có ${openDisputesCount} khiếu nại bài dự thi đang chờ xử lý`
                  : `${openDisputesCount} pending submission dispute${openDisputesCount > 1 ? 's' : ''} require moderation`}
              </b>
              <small className="muted">
                {isVie
                  ? 'Báo cáo mới đã được đưa vào hàng đợi tab Xử lý khiếu nại.'
                  : 'New reports have been queued in the Dispute Resolution tab.'}
              </small>
            </span>
          </span>
          <button type="button" className="btn sm" onClick={() => setActiveTab('disputes')}>
            {isVie ? 'Mở hàng đợi khiếu nại' : 'Open Dispute Queue'}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {activeTab === 'create' && (
        <section className="card tcard">
          <div className="thead">
            <div className="r">
              <h2>
                {isVie ? 'Danh sách sự kiện' : 'Events'}
                <span>
                  {totalCount.toLocaleString(isVie ? 'vi-VN' : 'en-US')}{' '}
                  {isVie ? 'kết quả' : 'results'}
                </span>
              </h2>
              <div className="tools">
                <label className="search" style={{ width: 220 }}>
                  <SearchIcon />
                  <input
                    type="search"
                    placeholder={isVie ? 'Tìm cuộc thi…' : 'Search events…'}
                    aria-label={isVie ? 'Tìm cuộc thi' : 'Search events'}
                    value={keyword}
                    onChange={(e) => {
                      setKeyword(e.target.value);
                      setPage(1);
                    }}
                  />
                </label>
                <select
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value as EventSortOption);
                    setPage(1);
                  }}
                  className="inp"
                  aria-label={isVie ? 'Sắp xếp' : 'Sort'}
                  style={{ width: 'auto', height: 34, fontSize: 12.5 }}
                >
                  <option value="latest">{isVie ? 'Mới tạo nhất' : 'Latest'}</option>
                  <option value="title_asc">{isVie ? 'Tiêu đề (A–Z)' : 'Title (A–Z)'}</option>
                  <option value="most_submissions">
                    {isVie ? 'Nhiều bài thi nhất' : 'Most entries'}
                  </option>
                  <option value="ending_soon">{isVie ? 'Sắp kết thúc' : 'Ending soon'}</option>
                </select>
              </div>
            </div>

            <div className="tabs" role="tablist">
              {STATUS_TABS.map((tab) => {
                const count = statusCounts[tab.key];
                return (
                  <button
                    key={tab.key || 'all'}
                    type="button"
                    role="tab"
                    className={status === tab.key ? 'on' : undefined}
                    onClick={() => {
                      setStatus(tab.key);
                      setPage(1);
                    }}
                  >
                    {isVie ? tab.label[0] : tab.label[1]}
                    {count !== undefined ? (
                      <span>{count.toLocaleString(isVie ? 'vi-VN' : 'en-US')}</span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          {loadError ? (
            <div role="alert" className="empty" style={{ color: 'var(--red)' }}>
              <AlertTriangle className="w-7 h-7" style={{ margin: '0 auto 10px' }} />
              <b>{isVie ? 'Không thể tải danh sách sự kiện' : 'Failed to load events'}</b>
              {loadError}
              <div style={{ marginTop: 12 }}>
                <button type="button" className="btn sm" onClick={() => void refreshEvents()}>
                  <RefreshCw size={13} />
                  {isVie ? 'Thử lại' : 'Try Again'}
                </button>
              </div>
            </div>
          ) : loading ? (
            <div className="empty">
              <b>{isVie ? 'Đang tải…' : 'Loading…'}</b>
            </div>
          ) : events.length === 0 ? (
            <div className="empty" style={{ borderTop: '1px solid var(--line)' }}>
              <Layers className="w-7 h-7" style={{ margin: '0 auto 10px' }} />
              <b>{isVie ? 'Không tìm thấy cuộc thi nào' : 'No events found'}</b>
              {isVie
                ? 'Hãy thử thay đổi từ khóa hoặc bộ lọc.'
                : 'Try adjusting your search query or status filter.'}
            </div>
          ) : (
            <div className="grid">
              {events.map((evt) => {
                const normalized = normalizeEventStatus(evt.status);
                const canAdvance = normalized !== 'Ended' && normalized !== 'Draft';
                return (
                  <div
                    className="gcard"
                    key={evt.id}
                    onClick={() => router.push(`/events/${evt.id}`)}
                  >
                    <div className="art md" style={{ position: 'relative' }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={evt.bannerUrl || '/weblogo.png'} alt={evt.title} />
                      <span className="aib">{getEventStatusLabel(evt.status, isVie)}</span>
                    </div>
                    <div className="gb" style={{ flex: 1 }}>
                      <b>{evt.title}</b>
                      <small>
                        {evt.submissionCount} {isVie ? 'bài dự thi' : 'entries'}
                        {evt.prize ? ` · ${evt.prize}` : ''}
                      </small>
                      <small className="muted" style={{ display: 'block', marginTop: 2 }}>
                        {isVie ? 'Hạn nộp:' : 'Ends:'} {formatUniformDate(evt.submissionEndAt)}
                      </small>
                    </div>
                    <div className="ga" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="btn sm text-xs gap-1"
                        style={{ fontSize: 11.5, padding: '0 8px' }}
                        onClick={() => router.push(`/admin/events/edit/${evt.id}`)}
                      >
                        <Pencil size={12} />
                        {isVie ? 'Sửa' : 'Edit'}
                      </button>
                      {canAdvance && (
                        <button
                          type="button"
                          className="btn sm text-xs gap-1"
                          style={{ fontSize: 11.5, padding: '0 8px' }}
                          onClick={() => setEventToAdvance(evt)}
                          title={isVie ? 'Chuyển giai đoạn' : 'Advance period'}
                        >
                          <FastForward size={12} />
                          {isVie ? 'Chuyển kỳ' : 'Advance'}
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn sm danger text-xs gap-1"
                        style={{ fontSize: 11.5, padding: '0 8px' }}
                        onClick={() => setEventToDelete(evt)}
                      >
                        <Trash2 size={12} />
                        {isVie ? 'Xóa' : 'Delete'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="tfoot">
            <span>
              {totalCount
                ? `${(page - 1) * PAGE_SIZE + 1}–${Math.min(totalCount, (page - 1) * PAGE_SIZE + events.length)} ${isVie ? 'trên' : 'of'} ${totalCount.toLocaleString(isVie ? 'vi-VN' : 'en-US')}`
                : isVie
                  ? '0 kết quả'
                  : '0 results'}
            </span>
            <div className="pg">
              <button
                type="button"
                className="btn"
                aria-label={isVie ? 'Trang trước' : 'Previous page'}
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeftIcon />
              </button>
              <button
                type="button"
                className="btn"
                aria-label={isVie ? 'Trang sau' : 'Next page'}
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                <ChevronRightIcon />
              </button>
            </div>
          </div>
        </section>
      )}

      {activeTab === 'permissions' && <PermissionsTab key={`perm-${tabRefreshKey}`} />}
      {activeTab === 'disputes' && <DisputesTab key={`disp-${tabRefreshKey}`} />}
      {activeTab === 'publish' && <PublishTab key={`pub-${tabRefreshKey}`} />}

      {mounted &&
        createPortal(
          <AdminModal
            open={!!eventToDelete}
            onClose={() => setEventToDelete(null)}
            title={isVie ? 'Xóa sự kiện' : 'Delete Event'}
            description={isVie ? 'Hành động không thể hoàn tác' : 'Irreversible Action'}
            cancelLabel={isVie ? 'Hủy' : 'Cancel'}
            confirmLabel={isVie ? 'Xóa sự kiện' : 'Delete Event'}
            confirmTone="dangerfill"
            confirmLoading={isDeleting}
            loadingLabel={isVie ? 'Đang xóa…' : 'Deleting…'}
            onConfirm={handleConfirmDeleteEvent}
          >
            {eventToDelete ? (
              <p>
                {isVie ? (
                  <>
                    Bạn có chắc chắn muốn xóa <b>&ldquo;{eventToDelete.title}&rdquo;</b>? Toàn bộ
                    bài dự thi, lượt bình chọn và phân công giám khảo liên quan sẽ bị xóa vĩnh viễn.
                  </>
                ) : (
                  <>
                    Are you sure you want to delete <b>&ldquo;{eventToDelete.title}&rdquo;</b>? All
                    associated submissions, votes, and panel assignments will be permanently removed.
                  </>
                )}
              </p>
            ) : null}
          </AdminModal>,
          document.body,
        )}

      {mounted && eventToAdvance && (
        <AdvancePeriodModal
          event={eventToAdvance}
          isOpen={Boolean(eventToAdvance)}
          onClose={() => setEventToAdvance(null)}
          onSuccess={() => void refreshEvents()}
        />
      )}
    </div>
  );
}

export default EventAdminScreen;
