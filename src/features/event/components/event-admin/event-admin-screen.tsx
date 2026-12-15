'use client';

import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import {
  Trophy,
  RefreshCw,
  PlusCircle,
  Search,
  Layers,
  AlertTriangle,
  BellRing,
  ArrowRight,
} from 'lucide-react';
import type { EventListItemDto, EventFilters, EventSortOption, EventStatsDto } from '../../types/event.types';
import { eventService } from '../../services/event.service';
import { adminDisputeService } from '@/features/admin/services/dispute.service';
import { EventCard } from '../event/event-card';
import { AdvancePeriodModal } from '../event/advance-period-modal';

import { PermissionsTab } from './permissions-tab/permissions-tab';
import { DisputesTab } from './disputes-tab/disputes-tab';
import { PublishTab } from './publish-tab/publish-tab';
import { useLanguage } from '@/context/language-context';
import { AdminModal } from '@/features/admin/components/shared/admin-modal';
import { StatCards } from '@/features/admin/components/shared/stat-cards';

export type AdminEventsTab = 'create' | 'permissions' | 'disputes' | 'publish';



const emptySubscribe = () => () => { };

export function EventAdminScreen() {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const router = useRouter();
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const [activeTab, setActiveTab] = useState<AdminEventsTab>('create');
  const [events, setEvents] = useState<EventListItemDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [openDisputesCount, setOpenDisputesCount] = useState(0);

  useEffect(() => {
    const tabParam = new URLSearchParams(window.location.search).get('tab');
    if (tabParam === 'create' || tabParam === 'permissions' || tabParam === 'disputes' || tabParam === 'publish') {
      setActiveTab(tabParam);
    }
  }, []);

  const refreshOpenDisputesCount = useCallback(async () => {
    try {
      const res = await adminDisputeService.getSubmissionDisputeQueue({ page: 1, pageSize: 100 });
      const count = (res.items || []).filter(
        (d) => d.status === 'Pending' || d.status === 'UnderReview'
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

  // Delete Event Modal state
  const [eventToDelete, setEventToDelete] = useState<EventListItemDto | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Advance Period (Demo Testing) Modal state
  const [eventToAdvance, setEventToAdvance] = useState<EventListItemDto | null>(null);

  // Filters & Pagination
  const [status, setStatus] = useState<string>('');
  const [sortBy, setSortBy] = useState<EventSortOption>('latest');
  const [keyword, setKeyword] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [pageSize] = useState<number>(9);
  const [tabRefreshKey, setTabRefreshKey] = useState<number>(0);

  const contestGridRef = useRef<HTMLDivElement>(null);

  const [stats, setStats] = useState<EventStatsDto>({
    totalPrizePool: 0,
    formattedTotalPrizePool: '0 đ',
    openEventsCount: 0,
    totalSubmissionsCount: 0,
    totalEventsCount: 0,
  });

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
        pageSize,
      };
      const [res, statsData] = await Promise.all([
        eventService.list(filters),
        eventService.getStats().catch(() => null),
      ]);
      if (res?.items) {
        setEvents(res.items);
      }
      if (statsData) {
        setStats(statsData);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : (isVie ? 'Không thể tải danh sách sự kiện.' : 'Failed to load events.');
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
          pageSize,
        };
        const [res, statsData] = await Promise.all([
          eventService.list(filters),
          eventService.getStats().catch(() => null),
        ]);
        if (!ignore) {
          if (res?.items) {
            setEvents(res.items);
          }
          if (statsData) {
            setStats(statsData);
          }
        }
      } catch (err: unknown) {
        if (!ignore) {
          const msg = err instanceof Error ? err.message : (isVie ? 'Không thể tải danh sách sự kiện.' : 'Failed to load events.');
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
  }, [status, sortBy, keyword, page, pageSize, activeTab, tabRefreshKey, isVie]);

  const handleSelectTab = (tab: 'create' | 'permissions' | 'disputes' | 'publish') => {
    setActiveTab(tab);
    setTabRefreshKey((k) => k + 1);
  };

  const handleDeleteEventClick = (evt: EventListItemDto) => {
    setEventToDelete(evt);
  };

  const handleConfirmDeleteEvent = async () => {
    if (!eventToDelete) return;
    setIsDeleting(true);
    try {
      await eventService.delete(eventToDelete.id);
      toast.success(
        isVie
          ? `Đã xóa sự kiện "${eventToDelete.title}" thành công.`
          : `Event "${eventToDelete.title}" deleted successfully.`
      );
      setEvents((prev) => prev.filter((e) => e.id !== eventToDelete.id));
      void eventService.getStats().then((data) => setStats(data)).catch(() => { });
      setEventToDelete(null);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : (isVie ? 'Không thể xóa sự kiện.' : 'Failed to delete event.'));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="wrap">
      <div className="pagehead">
        <div>
          <h1>{isVie ? 'Sự kiện & Cuộc thi Minh họa' : 'Illustration Contests & Events'}</h1>
          <p className="desc">
            {isVie
              ? 'Quản lý các cuộc thi minh họa, thiết lập thể lệ nộp bài, phân quyền hội đồng giám khảo và công bố kết quả xác thực.'
              : 'Manage platform illustration contests, configure submission rules, assign jury panel permissions, and publish verified contest results.'}
          </p>
        </div>
        <button type="button" className="btn" onClick={() => void refreshEvents()} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          {isVie ? 'Làm mới' : 'Refresh'}
        </button>
      </div>

      <StatCards
        items={[
          {
            label: isVie ? 'Tổng cuộc thi & sự kiện' : 'Total contests & events',
            value: stats.totalEventsCount || events.length,
            hint: `${stats.openEventsCount} ${isVie ? 'đang mở nhận bài thi' : 'open for submissions'}`,
            icon: <Trophy className="w-3.5 h-3.5" />,
          },
          {
            label: isVie ? 'Tổng bài dự thi' : 'Total submissions',
            value: stats.totalSubmissionsCount,
            icon: <Layers className="w-3.5 h-3.5" />,
            tone: 'green',
          },
          {
            label: isVie ? 'Tổng giải thưởng' : 'Total prize pool',
            value: stats.formattedTotalPrizePool || '0 ₫',
            icon: <Trophy className="w-3.5 h-3.5" />,
            tone: 'orange',
          },
          {
            label: isVie ? 'Khiếu nại & cờ báo' : 'Disputes & flags',
            value: openDisputesCount,
            hint: openDisputesCount > 0 ? (isVie ? 'Cần phân xử' : 'Pending ruling') : isVie ? 'Không có tồn đọng' : 'No pending disputes',
            icon: <AlertTriangle className="w-3.5 h-3.5" />,
            tone: openDisputesCount > 0 ? 'red' : 'green',
          },
        ]}
      />

      <div className="seg" role="group" style={{ marginTop: 16, marginBottom: 16, flexWrap: 'wrap' }}>
        <button type="button" className={activeTab === 'create' ? 'on' : undefined} onClick={() => handleSelectTab('create')}>
          {isVie ? 'Quản lý sự kiện' : 'Event Management'}
        </button>
        <button type="button" className={activeTab === 'permissions' ? 'on' : undefined} onClick={() => handleSelectTab('permissions')}>
          {isVie ? 'Phân quyền Giám khảo' : 'Jury Permissions'}
        </button>
        <button type="button" className={activeTab === 'disputes' ? 'on' : undefined} onClick={() => handleSelectTab('disputes')}>
          {isVie ? 'Xử lý khiếu nại' : 'Dispute Resolution'}
          {openDisputesCount > 0 ? ` (${openDisputesCount})` : ''}
        </button>
        <button type="button" className={activeTab === 'publish' ? 'on' : undefined} onClick={() => handleSelectTab('publish')}>
          {isVie ? 'Công bố kết quả' : 'Publish Results'}
        </button>
      </div>

      {/* Pending Disputes Signal Banner (visible on other tabs so admins never miss new disputes) */}
      {openDisputesCount > 0 && activeTab !== 'disputes' && (
        <div className="box soft" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 16 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <BellRing className="w-4 h-4" style={{ color: '#DC6803' }} />
            <span>
              <b style={{ display: 'block' }}>
                {isVie
                  ? `Có ${openDisputesCount} khiếu nại bài dự thi đang chờ quản trị viên xử lý`
                  : `${openDisputesCount} pending submission dispute${openDisputesCount > 1 ? 's' : ''} require admin moderation`}
              </b>
              <small className="muted">
                {isVie
                  ? 'Báo cáo mới hoặc chưa giải quyết từ người dùng đã được đưa vào hàng đợi tab Xử lý khiếu nại.'
                  : 'New or unresolved client reports have been queued in the Dispute Resolution tab.'}
              </small>
            </span>
          </span>
          <button type="button" className="btn sm" onClick={() => setActiveTab('disputes')}>
            {isVie ? 'Mở hàng đợi khiếu nại' : 'Open Dispute Queue'}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 3. Active Tab Content */}
      <div ref={contestGridRef}>
        {activeTab === 'create' && (
          <div className="space-y-6">
            {/* Filter Bar - ONLY present in Event Management Tab */}
            <div className="card" style={{ padding: 16, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16, marginBottom: 20 }}>
              <label className="search" style={{ minWidth: 220, flex: 1 }}>
                <Search className="w-4 h-4" />
                <input
                  type="text"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder={isVie ? 'Tìm cuộc thi...' : 'Search contests...'}
                />
              </label>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                <select
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value);
                    setPage(1);
                  }}
                  className="inp"
                  style={{ width: 'auto' }}
                >
                  <option value="">{isVie ? 'Tất cả trạng thái' : 'All Statuses'}</option>
                  <option value="Upcoming">{isVie ? 'Chờ mở cổng' : 'Waiting to Open'}</option>
                  <option value="Open">{isVie ? 'Đang mở' : 'Open'}</option>
                  <option value="Judging">{isVie ? 'Đang chấm điểm' : 'Judging'}</option>
                  <option value="Ended">{isVie ? 'Đã kết thúc' : 'Ended'}</option>
                  <option value="Draft">{isVie ? 'Bản nháp' : 'Draft'}</option>
                </select>

                <select
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value as EventSortOption);
                    setPage(1);
                  }}
                  className="inp"
                  style={{ width: 'auto' }}
                >
                  <option value="latest">{isVie ? 'Mới tạo nhất' : 'Latest Created'}</option>
                  <option value="title_asc">{isVie ? 'Tiêu đề (A–Z)' : 'Title (A-Z)'}</option>
                  <option value="most_submissions">{isVie ? 'Nhiều bài thi nhất' : 'Most Submissions'}</option>
                  <option value="ending_soon">{isVie ? 'Sắp kết thúc' : 'Ending Soon'}</option>
                </select>

                <button type="button" className="btn primary" onClick={() => router.push('/admin/events/create')}>
                  <PlusCircle className="w-4 h-4" />
                  {isVie ? 'Tạo cuộc thi' : 'Create Event'}
                </button>
              </div>
            </div>

            {/* Event Cards Grid */}
            {loadError ? (
              <div role="alert" className="empty card" style={{ color: 'var(--red)' }}>
                <AlertTriangle className="w-8 h-8" style={{ margin: '0 auto 12px' }} />
                <b>{isVie ? 'Không thể tải danh sách sự kiện' : 'Failed to load events'}</b>
                {loadError}
                <div style={{ marginTop: 14 }}>
                  <button type="button" className="btn sm" onClick={() => void refreshEvents()}>
                    <RefreshCw size={14} />
                    {isVie ? 'Thử tải lại' : 'Try Again'}
                  </button>
                </div>
              </div>
            ) : events.length === 0 ? (
              <div className="empty card">
                <Layers className="w-8 h-8" style={{ margin: '0 auto 12px' }} />
                <b>{isVie ? 'Không tìm thấy cuộc thi nào' : 'No contests found'}</b>
                {isVie ? 'Hãy thử thay đổi từ khóa hoặc bộ lọc tìm kiếm.' : 'Try adjusting your search query or filter options.'}
              </div>
            ) : (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {events.map((evt) => (
                  <EventCard
                    key={evt.id}
                    event={evt}
                    adminActions={{
                      onViewDetails: () => router.push(`/events/${evt.id}`),
                      onUpdate: () => router.push(`/admin/events/edit/${evt.id}`),
                      onDelete: () => handleDeleteEventClick(evt),
                      onAdvancePeriod:
                        evt.status !== 'Ended' && evt.status !== '5' && evt.status !== 'Draft' && evt.status !== '1'
                          ? () => setEventToAdvance(evt)
                          : undefined,
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'permissions' && <PermissionsTab key={`perm-${tabRefreshKey}`} />}
        {activeTab === 'disputes' && <DisputesTab key={`disp-${tabRefreshKey}`} />}
        {activeTab === 'publish' && <PublishTab key={`pub-${tabRefreshKey}`} />}
      </div>

      {/* Delete Event Confirmation Modal */}
      {mounted && createPortal(
        <AdminModal
          open={!!eventToDelete}
          onClose={() => setEventToDelete(null)}
          title={isVie ? 'Xóa sự kiện' : 'Delete Event'}
          description={isVie ? 'Hành động không thể hoàn tác' : 'Irreversible Action'}
          cancelLabel={isVie ? 'Hủy' : 'Cancel'}
          confirmLabel={isVie ? 'Xóa sự kiện' : 'Delete Event'}
          confirmTone="danger"
          confirmLoading={isDeleting}
          loadingLabel={isVie ? 'Đang xóa...' : 'Deleting...'}
          onConfirm={handleConfirmDeleteEvent}
        >
          {eventToDelete ? (
            <p>
              {isVie ? (
                <>
                  Bạn có chắc chắn muốn xóa <b>&ldquo;{eventToDelete.title}&rdquo;</b>? Toàn bộ bài dự thi, lượt bình chọn và phân công giám khảo liên quan sẽ bị xóa vĩnh viễn.
                </>
              ) : (
                <>
                  Are you sure you want to delete <b>&ldquo;{eventToDelete.title}&rdquo;</b>? All associated submissions, votes, and panel assignments will be permanently removed.
                </>
              )}
            </p>
          ) : null}
        </AdminModal>,
        document.body
      )}

      {/* Advance Period (Demo Testing) Modal */}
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

