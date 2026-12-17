'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { formatUniformDate } from '@/lib/date-utils';
import { commissionService } from '@/services/commission.service';
import { useWorkroomTabsStore } from '@/features/chat/store/use-workroom-tabs-store';
import type { Commission, CommissionStatus } from '@/types/commission.types';

const STATUS_META: Record<CommissionStatus, { label: string; cls: string }> = {
  PendingAcceptance: { label: 'Chờ họa sĩ xác nhận', cls: 'st n' },
  Negotiating: { label: 'Đang thương lượng giá', cls: 'st o' },
  InProgress: { label: 'Đang thực hiện', cls: 'st b' },
  SubmittedFinal: { label: 'Đã nộp bản hoàn thiện', cls: 'st o' },
  Delivered: { label: 'Đã bàn giao', cls: 'st g' },
  Completed: { label: 'Hoàn tất', cls: 'st g' },
  Cancelled: { label: 'Đã hủy', cls: 'st n' },
  Disputed: { label: 'Đang tranh chấp', cls: 'st r' },
};

function fmtVnd(value?: number) {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(value ?? 0))} ₫`;
}

export default function ClientCommissionsPage() {
  const router = useRouter();
  const openRoomTab = useWorkroomTabsStore((s) => s.openRoomTab);
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<CommissionStatus | ''>('');

  useEffect(() => {
    commissionService
      .getByClient()
      .then(setCommissions)
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(
    () =>
      statusFilter
        ? commissions.filter((c) => c.status === statusFilter)
        : commissions,
    [commissions, statusFilter],
  );

  const activeCount = useMemo(
    () =>
      commissions.filter((c) =>
        ['InProgress', 'SubmittedFinal', 'Delivered', 'Disputed'].includes(c.status),
      ).length,
    [commissions],
  );
  const heldAmount = useMemo(
    () => commissions.reduce((sum, c) => sum + (c.escrowHeldAmount ?? 0), 0),
    [commissions],
  );
  const awaitingCount = useMemo(
    () =>
      commissions.filter(
        (c) =>
          c.status === 'PendingAcceptance' ||
          c.status === 'Negotiating' ||
          (c.status === 'InProgress' && c.escrowStatus === 'Pending'),
      ).length,
    [commissions],
  );
  const completedCount = useMemo(
    () => commissions.filter((c) => c.status === 'Completed').length,
    [commissions],
  );

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Đơn vẽ của tôi</h1>
        </div>
      </div>

      <div className="stats">
        <div className="card stat">
          <div className="l">Đơn đang thực hiện</div>
          <div className="v">{activeCount} đơn</div>
        </div>
        <div className="card stat">
          <div className="l">Ký quỹ đang giữ</div>
          <div className="v">{fmtVnd(heldAmount)}</div>
        </div>
        <div className="card stat">
          <div className="l">Chờ phản hồi</div>
          <div className="v">{awaitingCount} yêu cầu</div>
        </div>
        <div className="card stat">
          <div className="l">Hoàn tất</div>
          <div className="v">{completedCount} tác phẩm</div>
        </div>
      </div>

      <section className="card tcard">
        <div className="thead">
          <div className="r">
            <h2>Đơn đặt vẽ của bạn</h2>
            <div className="tools">
              <Link className="btn sm" href="/client/requests" style={{ color: 'var(--accent)' }}>
                Yêu cầu đã gửi
              </Link>
              <select
                className="inp"
                style={{ width: 'auto', height: 34, fontSize: 13 }}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as CommissionStatus | '')}
              >
                <option value="">Tất cả trạng thái</option>
                {Object.entries(STATUS_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
              <span className="muted" style={{ fontSize: 13 }}>
                {filtered.length} đơn
              </span>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="empty sm">
            <b>Đang tải đơn đặt vẽ…</b>
          </div>
        ) : filtered.length > 0 ? (
          <div className="tscroll">
            <table>
              <thead>
                <tr>
                  <th>Mã đơn</th>
                  <th>Đề bài</th>
                  <th>Họa sĩ</th>
                  <th>Mốc</th>
                  <th className="num">Giá trị</th>
                  <th>Hạn chót</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => {
                  const st = STATUS_META[c.status] || { label: c.status, cls: 'st n' };
                  const totalMs = c.milestones?.length || 1;
                  const doneMs =
                    c.milestones?.filter((m) => m.status === 'Approved').length ?? 0;
                  const pct = Math.round((doneMs / totalMs) * 100);
                  return (
                    <tr
                      key={c.id}
                      style={{ cursor: 'pointer' }}
                      onClick={(e) => {
                        if (c.status === 'PendingAcceptance' || c.status === 'Negotiating') {
                          router.push(`/client/requests/${c.id}`);
                          return;
                        }
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button === 1) {
                          router.push(`/workroom/${c.id}`);
                          return;
                        }
                        openRoomTab(c.id, {
                          title: c.title,
                          code: `#CMD-${c.id.slice(0, 6).toUpperCase()}`,
                          partnerName: c.creatorName || 'Họa sĩ',
                          isCreator: false,
                          status: c.status,
                        });
                      }}
                    >
                      <td className="mono">#{c.id.slice(0, 8).toUpperCase()}</td>
                      <td style={{ whiteSpace: 'normal', maxWidth: 260 }}>
                        <b style={{ fontWeight: 500 }}>{c.title}</b>
                        <div className="muted" style={{ fontSize: 12.5 }}>
                          {c.licenseType === 'Commercial' ? 'Giấy phép thương mại' : 'Giấy phép cá nhân'}
                        </div>
                      </td>
                      <td>
                        <span>{c.creatorName || 'Họa sĩ'}</span>
                      </td>
                      <td>
                        <div className="prog">
                          <div className="bar">
                            <i style={{ width: `${pct}%` }} />
                          </div>
                          {doneMs}/{totalMs}
                        </div>
                      </td>
                      <td className="num" style={{ fontWeight: 600 }}>
                        {fmtVnd(c.finalPrice ?? c.totalPrice ?? c.price)}
                      </td>
                      <td>{formatUniformDate(c.deadlineAt)}</td>
                      <td>
                        <span className={st.cls}>{st.label}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">
            <b>Chưa có đơn đặt vẽ nào</b>
            <span>Các yêu cầu đặt vẽ và dự án đang thực hiện của bạn sẽ hiển thị tại đây.</span>
            <div className="eb">
              <Link className="btn primary" href="/creators">
                Tìm họa sĩ
              </Link>
            </div>
          </div>
        )}
      </section>
    </>
  );
}
