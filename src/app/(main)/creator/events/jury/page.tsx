'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import {
  Gavel,
  Clock,
  Trophy,
  ChevronRight,
  RefreshCw,
  Sparkles,
  Users,
  Crown,
  ShieldCheck,
  AlertTriangle,
  Search,
} from 'lucide-react';
import {
  eventService,
  juryService,
  normalizeEventStatus,
  getEventStatusLabel,
} from '@/features/event';
import type { EventListItemDto } from '@/features/event';
import { useAuthStore } from '@/store/use-auth-store';
import { useLanguage } from '@/context/language-context';
import { formatUniformDate } from '@/lib/date-utils';
import { creatorProfileService } from '@/features/creator-studio/services/creator-profile.service';

export default function CreatorJuryEventsListPage() {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [events, setEvents] = useState<EventListItemDto[]>([]);
  const [headJuryMap, setHeadJuryMap] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortBy, setSortBy] = useState('latest');
  const user = useAuthStore((state) => state.user);

  const loadEvents = useCallback(async () => {
    if (!user?.id) {
      setEvents([]);
      setLoadError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(null);
    try {
      let myCreatorId: string | undefined;
      try {
        const profile = await creatorProfileService.getMyProfile();
        if (profile?.id) myCreatorId = profile.id;
      } catch {
        // ignore optional profile lookup
      }

      const myJuries = await juryService.getMyJuryAssignments(user.id, myCreatorId);

      if (myJuries && myJuries.length > 0) {
        const eventIds = Array.from(new Set(myJuries.map((j) => j.eventId)));
        const map: Record<string, boolean> = {};
        myJuries.forEach((j) => {
          if (j.isHeadJury) map[j.eventId] = true;
        });

        const eventList: EventListItemDto[] = [];
        await Promise.all(
          eventIds.map(async (eId) => {
            try {
              const detail = await eventService.detail(eId);
              if (detail) {
                eventList.push({
                  ...detail,
                  isHeadJury: map[detail.id] || false,
                });
              }
            } catch {
              // Ignore failure on individual removed event
            }
          })
        );

        setEvents(eventList);
        setHeadJuryMap(map);
      } else {
        const res = await eventService.list({ pageSize: 50 });
        const items = res.items || [];
        const assignedEvents: EventListItemDto[] = [];
        const map: Record<string, boolean> = {};

        await Promise.all(
          items.map(async (evt) => {
            try {
              const juries = await juryService.getEventJuries(evt.id);
              const matchingJury = juries.find((j) => {
                const jCreatorId = j.creatorId?.toLowerCase();
                const jUserId = (j.userId || j.creatorUserId)?.toLowerCase();
                const uId = user.id.toLowerCase();
                const cId = myCreatorId?.toLowerCase();

                if (jUserId && jUserId === uId) return true;
                if (cId && jCreatorId === cId) return true;
                if (jCreatorId === uId) return true;

                return false;
              });

              if (matchingJury) {
                assignedEvents.push(evt);
                if (matchingJury.isHeadJury) {
                  map[evt.id] = true;
                }
              }
            } catch {
              // Ignore network fallback for single event jury lookup
            }
          })
        );

        setEvents(assignedEvents);
        setHeadJuryMap(map);
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Không thể tải danh sách cuộc thi được phân công chấm điểm.';
      setLoadError(message);
      setEvents([]);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  const checkIsHeadJury = (evt: EventListItemDto): boolean => {
    if (typeof evt.isHeadJury === 'boolean') return evt.isHeadJury;
    if (headJuryMap[evt.id] !== undefined) return headJuryMap[evt.id];
    return false;
  };

  const filteredEvents = React.useMemo(() => {
    let list = [...events];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (e) => e.title?.toLowerCase().includes(q) || e.description?.toLowerCase().includes(q)
      );
    }

    if (statusFilter) {
      const filterVal = statusFilter.toLowerCase();
      list = list.filter((e) => {
        const s = String(e.status).toLowerCase();
        if (filterVal === 'open') return s.includes('open') || s === '2';
        if (filterVal === 'judging') return s.includes('judging') || s === '3';
        if (filterVal === 'ended') return s.includes('ended') || s === '4';
        return true;
      });
    }

    if (sortBy === 'title_asc') {
      list.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    } else if (sortBy === 'ending_soon') {
      list.sort((a, b) => {
        const tA = new Date(a.judgingEndAt || a.submissionEndAt || 0).getTime();
        const tB = new Date(b.judgingEndAt || b.submissionEndAt || 0).getTime();
        return tA - tB;
      });
    } else if (sortBy === 'most_submissions') {
      list.sort((a, b) => (b.submissionCount || 0) - (a.submissionCount || 0));
    } else {
      list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    }

    return list;
  }, [events, searchQuery, statusFilter, sortBy]);

  return (
    <>
      <div className="pagehead">
        <h1>{isVie ? 'Không gian Giám khảo Sự kiện' : 'Event Jury Workspace'}</h1>
        <div className="actions">
          <button
            type="button"
            onClick={() => void loadEvents()}
            disabled={loading}
            className="btn"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            {isVie ? 'Làm mới' : 'Refresh'}
          </button>
        </div>
      </div>

      <p className="muted" style={{ margin: '-6px 0 0' }}>
        {isVie
          ? 'Danh sách các cuộc thi và sự kiện mỹ thuật bạn được mời hoặc phân công làm Thành viên Ban Giám khảo.'
          : 'List of art contests and events where you are invited or assigned as a Jury Member.'}
      </p>

      <section className="card panel">
        {!loading && events.length > 0 && (
          <div
            className="tools"
            style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}
          >
            <label className="search" style={{ flex: '1 1 240px', minWidth: '200px' }}>
              <Search size={15} />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isVie ? 'Tìm kiếm cuộc thi được phân công…' : 'Search assigned contests…'}
              />
            </label>

            <select
              className="inp"
              style={{ width: 'auto', minWidth: '165px', height: '36px', fontSize: '13px' }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label={isVie ? 'Trạng thái sự kiện' : 'Event status'}
            >
              <option value="">{isVie ? 'Tất cả trạng thái' : 'All statuses'}</option>
              <option value="open">{isVie ? 'Đang nhận bài' : 'Open'}</option>
              <option value="judging">{isVie ? 'Giai đoạn chấm điểm' : 'Judging'}</option>
              <option value="ended">{isVie ? 'Đã kết thúc' : 'Ended'}</option>
            </select>

            <select
              className="inp"
              style={{ width: 'auto', minWidth: '150px', height: '36px', fontSize: '13px' }}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label={isVie ? 'Sắp xếp' : 'Sort'}
            >
              <option value="latest">{isVie ? 'Mới nhất' : 'Newest'}</option>
              <option value="ending_soon">{isVie ? 'Hạn chót gần nhất' : 'Ending Soon'}</option>
              <option value="most_submissions">{isVie ? 'Nhiều bài dự thi nhất' : 'Most Entries'}</option>
              <option value="title_asc">{isVie ? 'Tên A – Z' : 'Title A – Z'}</option>
            </select>
          </div>
        )}

        {loading ? (
          <div style={{ padding: '48px 20px', textAlign: 'center', color: 'var(--muted)', fontSize: '13.5px' }}>
            <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2" style={{ color: 'var(--accent)' }} />
            {isVie ? 'Đang tải danh sách sự kiện giám khảo…' : 'Loading jury events…'}
          </div>
        ) : loadError ? (
          <div role="alert" className="empty" style={{ padding: '48px 20px' }}>
            <div className="ico" style={{ color: 'var(--err)' }}>
              <AlertTriangle size={22} />
            </div>
            <b>{isVie ? 'Không thể tải danh sách sự kiện Jury' : 'Unable to load Jury events'}</b>
            <small>{loadError}</small>
            <button type="button" onClick={() => void loadEvents()} className="btn">
              <RefreshCw size={14} />
              {isVie ? 'Thử tải lại' : 'Retry'}
            </button>
          </div>
        ) : filteredEvents.length === 0 ? (
          <div className="empty" style={{ padding: '48px 20px' }}>
            <div className="ico">
              <Gavel size={22} />
            </div>
            <b>{isVie ? 'Không có cuộc thi phù hợp' : 'No Matching Events Found'}</b>
            <small>
              {events.length === 0
                ? isVie
                  ? 'Bạn sẽ thấy cuộc thi ở đây khi được ban tổ chức mời làm giám khảo.'
                  : 'You do not currently have any active contests assigned to you.'
                : isVie
                  ? 'Không có cuộc thi nào khớp với bộ lọc hiện tại.'
                  : 'No assigned contests match your filter criteria.'}
            </small>
            {events.length === 0 ? (
              <Link href="/events" className="btn">
                {isVie ? 'Khám phá các cuộc thi' : 'Explore Public Contests'}
                <ChevronRight size={14} />
              </Link>
            ) : (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('');
                }}
              >
                {isVie ? 'Đặt lại tìm kiếm & Bộ lọc' : 'Reset Search & Filters'}
              </button>
            )}
          </div>
        ) : (
          <div className="jgrid">
            {filteredEvents.map((evt) => {
              const isHeadJury = checkIsHeadJury(evt);
              const targetUrl = isHeadJury
                ? `/creator/events/${evt.id}/head-jury`
                : `/creator/events/${evt.id}/jury`;
              const statusStr = normalizeEventStatus(evt.status);
              const statusLower = String(evt.status).toLowerCase();
              const isJudging = statusLower.includes('judging') || String(evt.status) === '3';
              const isEnded = statusLower.includes('ended') || String(evt.status) === '4';
              const statusLabel = getEventStatusLabel(statusStr, isVie);
              const tagClass = isEnded ? 'ended' : isJudging ? 'scoring' : 'open';

              return (
                <article key={evt.id} className="jc">
                  <Link href={targetUrl} className="jimg" style={{ display: 'block' }}>
                    {evt.bannerUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={evt.bannerUrl} alt={evt.title} />
                    ) : (
                      <div
                        style={{
                          width: '100%',
                          height: '100%',
                          display: 'grid',
                          placeItems: 'center',
                          background: 'linear-gradient(135deg, rgba(136,34,33,.14), rgba(212,175,55,.16))',
                        }}
                      >
                        <Sparkles size={28} style={{ color: 'var(--accent)', opacity: 0.55 }} />
                      </div>
                    )}

                    <div className="jtags">
                      <span>
                        {isHeadJury ? (
                          <Crown size={11} style={{ display: 'inline', verticalAlign: '-1px', marginRight: '4px' }} />
                        ) : (
                          <ShieldCheck size={11} style={{ display: 'inline', verticalAlign: '-1px', marginRight: '4px' }} />
                        )}
                        {isHeadJury
                          ? isVie
                            ? 'Trưởng ban'
                            : 'Head jury'
                          : isVie
                            ? 'Giám khảo'
                            : 'Jury'}
                      </span>
                      <span className={tagClass}>
                        {isJudging ? (isVie ? 'Giai đoạn chấm điểm' : 'Judging phase') : statusLabel}
                      </span>
                    </div>

                    <span className="jmem">
                      <Users size={11} style={{ display: 'inline', verticalAlign: '-1px', marginRight: '4px' }} />
                      {evt.submissionCount || 0}
                    </span>
                  </Link>

                  <div className="jb">
                    <Link href={targetUrl} style={{ color: 'inherit' }}>
                      <b>{evt.title}</b>
                    </Link>
                    <p>{evt.description || (isVie ? 'Cuộc thi mỹ thuật trên nền tảng Artora.' : 'Art contest on Artora.')}</p>

                    <div className="jmeta">
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Trophy size={13} style={{ color: 'var(--warn)' }} />
                        <span style={{ maxWidth: '140px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {evt.prize || (isVie ? 'Giải thưởng hấp dẫn' : 'Attractive Prize Pool')}
                        </span>
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Clock size={13} />
                        {isVie ? 'Hạn chót: ' : 'Due: '}
                        {formatUniformDate(evt.judgingEndAt || evt.submissionEndAt)}
                      </span>
                    </div>

                    <Link
                      href={targetUrl}
                      className="btn primary sm"
                      style={{
                        width: '100%',
                        justifyContent: 'center',
                        marginTop: 'auto',
                        fontSize: '12.5px',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {isHeadJury ? <Crown size={14} /> : <Gavel size={14} />}
                      {isHeadJury
                        ? isVie
                          ? 'Vào phòng điều hành Trưởng BGK'
                          : 'Enter Head Jury Control Room'
                        : isVie
                          ? 'Vào Không gian Chấm thi'
                          : 'Enter Jury Workspace'}
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
