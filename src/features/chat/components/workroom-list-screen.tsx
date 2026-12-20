'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { formatUniformDate } from '@/lib/date-utils';
import { useLanguage } from '@/context/language-context';
import { commissionService } from '@/services/commission.service';
import type { Commission, CommissionStatus } from '@/types/commission.types';
import { chatService } from '../services/chat.service';
import { useWorkroomTabsStore } from '../store/use-workroom-tabs-store';
import type { WorkroomUnreadCountDto } from '../types/chat.types';

const NO_WORKROOM_STATUSES: CommissionStatus[] = ['PendingAcceptance', 'Negotiating'];

type WorkroomRow = {
  commission: Commission;
  viewerRole: 'Client' | 'Creator';
  partnerName: string;
  unreadCount: number;
  lastMessageAt: string | null;
};

function fmtVnd(value?: number | null) {
  if (!value) return '—';
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(value))} ₫`;
}

function getGroup(status: CommissionStatus): 'doing' | 'complaint' | 'done' | 'cancelled' {
  if (status === 'Disputed') return 'complaint';
  if (status === 'Completed' || status === 'Delivered') return 'done';
  if (status === 'Cancelled') return 'cancelled';
  return 'doing';
}

function titleInitials(title?: string | null) {
  const words = (title || 'WR')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'WR';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function getWorkroomThumbnail(c: Commission): string | null {
  const ref = c.referenceImages?.find((url) => typeof url === 'string' && url.trim().length > 0);
  if (ref) return ref;
  const msThumb = c.milestones
    ?.map((m) => m.wipPreviewUrl || m.watermarkedUrl || m.finalDeliverableUrl)
    .find((url): url is string => typeof url === 'string' && url.trim().length > 0);
  return msThumb ?? null;
}

function getMilestoneHint(
  c: Commission,
  group: 'doing' | 'complaint' | 'done' | 'cancelled',
  isVie: boolean,
): string {
  if (group === 'done') return isVie ? 'Đã duyệt toàn bộ mốc' : 'All milestones approved';
  if (group === 'cancelled') return isVie ? 'Đơn đã dừng' : 'Order stopped';
  if (group === 'complaint') return isVie ? 'Đang chờ xử lý khiếu nại' : 'Dispute pending resolution';
  const activeMs = c.milestones?.find((m) => m.status !== 'Approved');
  if (!activeMs) return isVie ? 'Đang thực hiện' : 'In progress';
  const msName = activeMs.title || (isVie ? `Mốc ${activeMs.sequence}` : `Milestone ${activeMs.sequence}`);
  if (activeMs.status === 'Submitted') {
    return `${msName}: ${isVie ? 'Chờ khách duyệt' : 'Awaiting client review'}`;
  }
  if (activeMs.status === 'RevisionRequested') {
    return `${msName}: ${isVie ? 'Cần chỉnh sửa' : 'Revision requested'}`;
  }
  return `${msName}: ${isVie ? 'Đang thực hiện' : 'In progress'}`;
}

function getDeadlineBadge(
  c: Commission,
  group: 'doing' | 'complaint' | 'done' | 'cancelled',
  isVie: boolean,
): { text: string; tone: 'over' | 'soon' } | null {
  if (group !== 'doing' || !c.deadlineAt) return null;
  const dl = new Date(c.deadlineAt).getTime();
  if (Number.isNaN(dl)) return null;
  const now = Date.now();
  if (c.isOverdue || dl < now) return { text: isVie ? 'Quá hạn' : 'Overdue', tone: 'over' };
  if ((dl - now) / 864e5 <= 3) return { text: isVie ? 'Sắp đến hạn' : 'Due soon', tone: 'soon' };
  return null;
}

const GROUP_META: Record<'doing' | 'complaint' | 'done' | 'cancelled', { vi: string; en: string; cls: string }> = {
  doing: { vi: 'Đang làm', en: 'In Progress', cls: 'st b' },
  complaint: { vi: 'Khiếu nại', en: 'Disputed', cls: 'st r' },
  done: { vi: 'Hoàn tất', en: 'Completed', cls: 'st g' },
  cancelled: { vi: 'Đã huỷ', en: 'Cancelled', cls: 'st n' },
};

export function WorkroomListScreen({ userId }: { userId?: string | null }) {
  const router = useRouter();
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const openTabs = useWorkroomTabsStore((s) => s.openTabs);
  const openRoomTab = useWorkroomTabsStore((s) => s.openRoomTab);
  const [rows, setRows] = useState<WorkroomRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'all' | 'doing' | 'complaint' | 'done' | 'cancelled'>('all');
  const [roleFilter, setRoleFilter] = useState<'' | 'Client' | 'Creator'>('');
  const [dueFilter, setDueFilter] = useState<'' | 'over' | 'soon' | 'esc'>('');
  const [sort, setSort] = useState<'new' | 'due' | 'esc'>('new');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [asClient, asCreator, unreadRes] = await Promise.allSettled([
        commissionService.getByClient(),
        commissionService.getByCreator(),
        chatService.getUnreadCounts(),
      ]);

      const unreadMap = new Map<string, WorkroomUnreadCountDto>();
      if (unreadRes.status === 'fulfilled' && Array.isArray(unreadRes.value)) {
        for (const item of unreadRes.value) {
          unreadMap.set(String(item.commissionId).toLowerCase(), item);
        }
      }

      const collected = new Map<string, WorkroomRow>();
      if (asClient.status === 'fulfilled') {
        for (const c of asClient.value) {
          if (NO_WORKROOM_STATUSES.includes(c.status)) continue;
          const u = unreadMap.get(String(c.id).toLowerCase());
          collected.set(c.id, {
            commission: c,
            viewerRole: 'Client',
            partnerName: c.creatorName || 'Họa sĩ',
            unreadCount: u?.unreadCount ?? 0,
            lastMessageAt: u?.lastMessageAt ?? null,
          });
        }
      }
      if (asCreator.status === 'fulfilled') {
        for (const c of asCreator.value) {
          if (NO_WORKROOM_STATUSES.includes(c.status) || collected.has(c.id)) continue;
          const u = unreadMap.get(String(c.id).toLowerCase());
          collected.set(c.id, {
            commission: c,
            viewerRole: 'Creator',
            partnerName: c.clientName || 'Khách hàng',
            unreadCount: u?.unreadCount ?? 0,
            lastMessageAt: u?.lastMessageAt ?? null,
          });
        }
      }

      setRows(Array.from(collected.values()));
    } catch {
      toast.error(
        isVie ? 'Không tải được danh sách phòng làm việc.' : 'Failed to load workrooms.',
      );
    } finally {
      setLoading(false);
    }
  }, [isVie]);

  useEffect(() => {
    if (!userId) return;
    void loadData();
  }, [userId, loadData]);

  const countOf = (k: 'all' | 'doing' | 'complaint' | 'done' | 'cancelled') =>
    rows.filter((r) => k === 'all' || getGroup(r.commission.status) === k).length;

  const totalEscrow = useMemo(
    () => rows.reduce((sum, r) => sum + (r.commission.escrowHeldAmount ?? 0), 0),
    [rows],
  );

  const filtered = useMemo(() => {
    const now = Date.now();
    return rows
      .filter((r) => {
        const g = getGroup(r.commission.status);
        if (tab !== 'all' && g !== tab) return false;
        if (roleFilter && r.viewerRole !== roleFilter) return false;
        if (dueFilter) {
          const dl = r.commission.deadlineAt ? new Date(r.commission.deadlineAt).getTime() : null;
          if (dueFilter === 'over' && !(dl && dl < now && g === 'doing')) return false;
          if (dueFilter === 'soon' && !(dl && dl >= now && (dl - now) / 864e5 <= 3 && g === 'doing'))
            return false;
          if (dueFilter === 'esc' && !(r.commission.escrowHeldAmount && r.commission.escrowHeldAmount > 0))
            return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sort === 'due') {
          const ta = a.commission.deadlineAt ? new Date(a.commission.deadlineAt).getTime() : 9e15;
          const tb = b.commission.deadlineAt ? new Date(b.commission.deadlineAt).getTime() : 9e15;
          return ta - tb;
        }
        if (sort === 'esc') {
          return (b.commission.escrowHeldAmount ?? 0) - (a.commission.escrowHeldAmount ?? 0);
        }
        return (
          new Date(b.lastMessageAt || b.commission.createdAt).getTime() -
          new Date(a.lastMessageAt || a.commission.createdAt).getTime()
        );
      });
  }, [rows, tab, roleFilter, dueFilter, sort]);

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>{isVie ? 'Phòng làm việc' : 'Workroom Chat'}</h1>
          <p className="muted" style={{ margin: '6px 0 0', fontSize: 13.5 }}>
            {isVie
              ? 'Trao đổi trực tiếp, duyệt tiến độ từng mốc (WIP) và bàn giao file gốc cho từng đơn đặt vẽ.'
              : 'Chat directly, review milestone WIP progress, and deliver final files for each commission.'}
          </p>
        </div>
        <div className="tools">
          <button type="button" className="btn" onClick={() => void loadData()} disabled={loading}>
            {isVie ? 'Làm mới' : 'Refresh'}
          </button>
        </div>
      </div>

      <div className="stats">
        <div className="card stat">
          <div className="l">{isVie ? 'Phòng đang hoạt động' : 'Active Workrooms'}</div>
          <div className="v">{countOf('doing')}</div>
        </div>
        <div className="card stat">
          <div className="l">{isVie ? 'Tổng tiền đang ký quỹ' : 'Total Escrow Held'}</div>
          <div className="v">{totalEscrow > 0 ? fmtVnd(totalEscrow) : '0 ₫'}</div>
        </div>
        <div className="card stat">
          <div className="l">{isVie ? 'Đơn đã hoàn tất' : 'Completed Orders'}</div>
          <div className="v">{countOf('done')}</div>
        </div>
      </div>

      <section className="card tcard">
        <div className="thead">
          <div className="r">
            <div className="tabs">
              {(
                [
                  ['all', isVie ? 'Tất cả' : 'All'],
                  ['doing', isVie ? 'Đang làm' : 'In Progress'],
                  ['complaint', isVie ? 'Khiếu nại' : 'Disputed'],
                  ['done', isVie ? 'Hoàn tất' : 'Completed'],
                  ['cancelled', isVie ? 'Đã huỷ' : 'Cancelled'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  className={tab === k ? 'on' : undefined}
                  onClick={() => setTab(k)}
                >
                  {label}
                  <span>{countOf(k)}</span>
                </button>
              ))}
            </div>

            <div className="tools">
              <select
                className="inp"
                style={{ width: 'auto', height: 34, fontSize: 13 }}
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as '' | 'Client' | 'Creator')}
              >
                <option value="">{isVie ? 'Tất cả vai trò' : 'All roles'}</option>
                <option value="Client">{isVie ? 'Bạn là Khách hàng' : 'As Client'}</option>
                <option value="Creator">{isVie ? 'Bạn là Họa sĩ' : 'As Creator'}</option>
              </select>
              <select
                className="inp"
                style={{ width: 'auto', height: 34, fontSize: 13 }}
                value={dueFilter}
                onChange={(e) => setDueFilter(e.target.value as '' | 'over' | 'soon' | 'esc')}
              >
                <option value="">{isVie ? 'Mọi hạn chót' : 'Any deadline'}</option>
                <option value="over">{isVie ? 'Quá hạn' : 'Overdue'}</option>
                <option value="soon">{isVie ? 'Sắp đến hạn (≤ 3 ngày)' : 'Due soon (≤ 3 days)'}</option>
                <option value="esc">{isVie ? 'Đang có ký quỹ' : 'Has escrow'}</option>
              </select>
              <select
                className="inp"
                style={{ width: 'auto', height: 34, fontSize: 13 }}
                value={sort}
                onChange={(e) => setSort(e.target.value as 'new' | 'due' | 'esc')}
              >
                <option value="new">{isVie ? 'Mới nhất' : 'Newest'}</option>
                <option value="due">{isVie ? 'Hạn chót gần nhất' : 'Nearest deadline'}</option>
                <option value="esc">{isVie ? 'Ký quỹ cao nhất' : 'Highest escrow'}</option>
              </select>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="empty sm">
            <b>{isVie ? 'Đang tải phòng làm việc…' : 'Loading workrooms…'}</b>
          </div>
        ) : filtered.length > 0 ? (
          <>
            <div className="wr-head" aria-hidden="true">
              <span>{isVie ? 'Đơn đặt vẽ & đối tác' : 'Commission & Partner'}</span>
              <span>{isVie ? 'Tiến độ mốc' : 'Milestone Progress'}</span>
              <span className="num">{isVie ? 'Ký quỹ / Giá trị' : 'Escrow / Value'}</span>
              <span className="num">{isVie ? 'Trạng thái' : 'Status'}</span>
              <span className="num">{isVie ? 'Hành động' : 'Action'}</span>
            </div>
            <div className="rows">
              {filtered.map(({ commission: c, viewerRole, partnerName, unreadCount }) => {
                const g = getGroup(c.status);
                const meta = GROUP_META[g];
                const totalMs = c.milestones?.length || 1;
                const doneMs = c.milestones?.filter((m) => m.status === 'Approved').length ?? 0;
                const pct = Math.round((doneMs / totalMs) * 100);
                const thumbUrl = getWorkroomThumbnail(c);
                const deadlineText = formatUniformDate(c.deadlineAt);
                const dueBadge = getDeadlineBadge(c, g, isVie);
                const milestoneHint = getMilestoneHint(c, g, isVie);
                const escrow = c.escrowHeldAmount ?? 0;
                const orderTotal = c.finalPrice ?? c.totalPrice ?? c.price ?? 0;

                const amountPrimary =
                  escrow > 0 ? fmtVnd(escrow) : orderTotal > 0 ? fmtVnd(orderTotal) : '—';
                const amountSub =
                  escrow > 0
                    ? orderTotal > 0 && Math.round(orderTotal) !== Math.round(escrow)
                      ? isVie
                        ? `Đang ký quỹ · Tổng ${fmtVnd(orderTotal)}`
                        : `In escrow · Total ${fmtVnd(orderTotal)}`
                      : isVie
                        ? 'Đang ký quỹ'
                        : 'In escrow'
                    : orderTotal > 0
                      ? g === 'done'
                        ? isVie
                          ? 'Đã thanh toán'
                          : 'Paid'
                        : isVie
                          ? 'Tổng giá trị đơn'
                          : 'Total order value'
                      : isVie
                        ? 'Chưa chốt giá'
                        : 'Price not finalized';

                const isOpenInTabs = openTabs.includes(c.id);
                const handleOpenRoom = (e?: React.MouseEvent) => {
                  if (e && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button === 1)) {
                    router.push(`/workroom/${c.id}`);
                    return;
                  }
                  openRoomTab(c.id, {
                    title: c.title,
                    code: `#CMD-${c.id.slice(0, 6).toUpperCase()}`,
                    partnerName,
                    isCreator: viewerRole === 'Creator',
                    status: c.status,
                    milestoneLabel: milestoneHint,
                    unreadCount,
                  });
                };

                return (
                  <div
                    key={c.id}
                    className={`wr-row ${isOpenInTabs ? 'is-open' : ''}`}
                    role="button"
                    tabIndex={0}
                    onClick={handleOpenRoom}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleOpenRoom();
                      }
                    }}
                  >
                    <div className="wr-main">
                      {thumbUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img className="wr-thumb" src={thumbUrl} alt={c.title} />
                      ) : (
                        <div className="wr-thumb-fallback" aria-hidden="true">
                          {titleInitials(c.title)}
                        </div>
                      )}
                      <div style={{ minWidth: 0 }}>
                        <div className="wr-title-line">
                          <b>{c.title}</b>
                          <span
                            className={`wr-role ${viewerRole === 'Creator' ? 'creator' : 'client'}`}
                          >
                            {viewerRole === 'Creator'
                              ? isVie
                                ? 'Bạn là Họa sĩ'
                                : 'You are Creator'
                              : isVie
                                ? 'Bạn là Khách hàng'
                                : 'You are Client'}
                          </span>
                          {isOpenInTabs && (
                            <span className="open-pill">{isVie ? 'Đang mở' : 'Open'}</span>
                          )}
                          {unreadCount > 0 && (
                            <span className="badge red">
                              {unreadCount} {isVie ? 'tin mới' : 'unread'}
                            </span>
                          )}
                        </div>
                        <div className="wr-meta">
                          <span className="mono">#{c.id.slice(0, 8).toUpperCase()}</span>
                          <span>·</span>
                          <span>
                            {viewerRole === 'Client'
                              ? isVie
                                ? 'Họa sĩ'
                                : 'Creator'
                              : isVie
                                ? 'Khách hàng'
                                : 'Client'}
                            : {partnerName}
                          </span>
                          <span>·</span>
                          <span>
                            {deadlineText
                              ? `${isVie ? 'Hạn' : 'Due'}: ${deadlineText}`
                              : isVie
                                ? 'Chưa đặt hạn'
                                : 'No deadline'}
                          </span>
                          {dueBadge && (
                            <span className={`wr-due ${dueBadge.tone}`}>{dueBadge.text}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="wr-prog-col">
                      <div className="prog">
                        <div className="bar">
                          <i style={{ width: `${pct}%` }} />
                        </div>
                        <span>
                          {isVie ? 'Mốc' : 'MS'} {doneMs}/{totalMs}
                        </span>
                      </div>
                      <small title={milestoneHint}>{milestoneHint}</small>
                    </div>

                    <div className="wr-amt-col">
                      <b>{amountPrimary}</b>
                      <small>{amountSub}</small>
                    </div>

                    <div className="wr-st-col">
                      <span className={meta.cls}>{isVie ? meta.vi : meta.en}</span>
                    </div>

                    <div className="wr-act-col">
                      <span className="wr-open">
                        {isVie ? 'Vào phòng' : 'Enter Room'}
                        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8">
                          <path d="m6 4 4 4-4 4" />
                        </svg>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <div className="empty">
            <b>{isVie ? 'Chưa có phòng làm việc nào' : 'No workrooms yet'}</b>
            <span>
              {isVie
                ? 'Phòng làm việc được mở tự động khi họa sĩ nhận đơn đặt vẽ. Bạn cũng có thể mở phòng từ một phiên đấu giá đã thắng.'
                : 'A workroom opens automatically when a creator accepts your commission or when you win an auction.'}
            </span>
            <div className="eb">
              <Link className="btn" href="/auctions">
                {isVie ? 'Mở từ sàn đấu giá' : 'Open from Auctions'}
              </Link>
              <Link className="btn primary" href="/client/commissions">
                {isVie ? 'Xem đơn đặt vẽ' : 'View Commissions'}
              </Link>
            </div>
          </div>
        )}
      </section>
    </>
  );
}
