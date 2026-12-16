'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { formatUniformDate } from '@/lib/date-utils';
import { commissionService } from '@/services/commission.service';
import type { Commission, CommissionStatus } from '@/types/commission.types';
import { chatService } from '../services/chat.service';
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

const GROUP_META: Record<'doing' | 'complaint' | 'done' | 'cancelled', { label: string; cls: string }> = {
  doing: { label: 'Đang làm', cls: 'st b' },
  complaint: { label: 'Khiếu nại', cls: 'st r' },
  done: { label: 'Hoàn tất', cls: 'st g' },
  cancelled: { label: 'Đã huỷ', cls: 'st n' },
};

export function WorkroomListScreen({ userId }: { userId?: string | null }) {
  const router = useRouter();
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
      toast.error('Không tải được danh sách phòng làm việc.');
    } finally {
      setLoading(false);
    }
  }, []);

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
          if (dueFilter === 'soon' && !(dl && dl >= now && (dl - now) / 864e5 <= 3)) return false;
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
          <h1>Phòng làm việc</h1>
        </div>
        <div className="tools">
          <button type="button" className="btn" onClick={() => void loadData()} disabled={loading}>
            Làm mới
          </button>
        </div>
      </div>

      <div className="stats">
        <div className="card stat">
          <div className="l">Phòng đang hoạt động</div>
          <div className="v">{countOf('doing')}</div>
        </div>
        <div className="card stat">
          <div className="l">Đang ký quỹ</div>
          <div className="v">{fmtVnd(totalEscrow)}</div>
        </div>
        <div className="card stat">
          <div className="l">Đơn đã hoàn tất</div>
          <div className="v">{countOf('done')}</div>
        </div>
      </div>

      <section className="card tcard">
        <div className="thead">
          <div className="r">
            <div className="tabs">
              {(
                [
                  ['all', 'Tất cả'],
                  ['doing', 'Đang làm'],
                  ['complaint', 'Khiếu nại'],
                  ['done', 'Hoàn tất'],
                  ['cancelled', 'Đã huỷ'],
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
                <option value="">Tất cả vai trò</option>
                <option value="Client">Bạn là Khách hàng</option>
                <option value="Creator">Bạn là Họa sĩ</option>
              </select>
              <select
                className="inp"
                style={{ width: 'auto', height: 34, fontSize: 13 }}
                value={dueFilter}
                onChange={(e) => setDueFilter(e.target.value as '' | 'over' | 'soon' | 'esc')}
              >
                <option value="">Mọi hạn chót</option>
                <option value="over">Quá hạn</option>
                <option value="soon">Sắp đến hạn (≤ 3 ngày)</option>
                <option value="esc">Đang có ký quỹ</option>
              </select>
              <select
                className="inp"
                style={{ width: 'auto', height: 34, fontSize: 13 }}
                value={sort}
                onChange={(e) => setSort(e.target.value as 'new' | 'due' | 'esc')}
              >
                <option value="new">Mới nhất</option>
                <option value="due">Hạn chót gần nhất</option>
                <option value="esc">Ký quỹ cao nhất</option>
              </select>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="empty sm">
            <b>Đang tải phòng làm việc…</b>
          </div>
        ) : filtered.length > 0 ? (
          <div className="rows">
            {filtered.map(({ commission: c, viewerRole, partnerName, unreadCount }) => {
              const g = getGroup(c.status);
              const meta = GROUP_META[g];
              const totalMs = c.milestones?.length || 1;
              const doneMs = c.milestones?.filter((m) => m.status === 'Approved').length ?? 0;
              const pct = Math.round((doneMs / totalMs) * 100);
              return (
                <div
                  key={c.id}
                  className="tg"
                  style={{ padding: '16px 20px', borderTop: '1px solid var(--line)', cursor: 'pointer' }}
                  onClick={() => router.push(`/workroom/${c.id}`)}
                >
                  <div style={{ display: 'flex', gap: 12, alignItems: 'center', minWidth: 0 }}>
                    <div style={{ minWidth: 0 }}>
                      <b>
                        {c.title}
                        {unreadCount > 0 && (
                          <span className="badge red" style={{ marginLeft: 8 }}>
                            {unreadCount} mới
                          </span>
                        )}
                      </b>
                      <small>
                        <span className="mono">#{c.id.slice(0, 8).toUpperCase()}</span> ·{' '}
                        {viewerRole === 'Client' ? 'Họa sĩ' : 'Khách hàng'}: {partnerName} · hạn{' '}
                        {formatUniformDate(c.deadlineAt)}
                      </small>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
                    <div className="prog">
                      <div className="bar">
                        <i style={{ width: `${pct}%` }} />
                      </div>
                      {doneMs}/{totalMs}
                    </div>
                    <span style={{ fontWeight: 600, minWidth: 110, textAlign: 'right' }}>
                      {fmtVnd(c.escrowHeldAmount)}
                    </span>
                    <span className={meta.cls}>{meta.label}</span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="empty">
            <b>Chưa có phòng làm việc nào</b>
            <span>
              Phòng làm việc được mở tự động khi họa sĩ nhận đơn đặt vẽ. Bạn cũng có thể mở phòng từ một phiên đấu giá đã thắng.
            </span>
            <div className="eb">
              <Link className="btn" href="/auctions">
                Mở từ sàn đấu giá
              </Link>
              <Link className="btn primary" href="/client/commissions">
                Xem đơn đặt vẽ
              </Link>
            </div>
          </div>
        )}
      </section>
    </>
  );
}
