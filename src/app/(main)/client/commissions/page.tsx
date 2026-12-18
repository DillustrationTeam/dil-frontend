'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLanguage } from '@/context/language-context';
import { formatUniformDate } from '@/lib/date-utils';
import { commissionService } from '@/services/commission.service';
import type { Commission, CommissionStatus } from '@/types/commission.types';

const STATUS_META_VI: Record<CommissionStatus, { label: string; cls: string }> = {
  PendingAcceptance: { label: 'Chờ họa sĩ xác nhận', cls: 'st n' },
  Negotiating: { label: 'Đang thương lượng giá', cls: 'st o' },
  InProgress: { label: 'Đang thực hiện', cls: 'st b' },
  SubmittedFinal: { label: 'Đã nộp bản hoàn thiện', cls: 'st o' },
  Delivered: { label: 'Đã bàn giao', cls: 'st g' },
  Completed: { label: 'Hoàn tất', cls: 'st g' },
  Cancelled: { label: 'Đã hủy', cls: 'st n' },
  Disputed: { label: 'Đang tranh chấp', cls: 'st r' },
};

const STATUS_META_EN: Record<CommissionStatus, { label: string; cls: string }> = {
  PendingAcceptance: { label: 'Awaiting Artist', cls: 'st n' },
  Negotiating: { label: 'Negotiating', cls: 'st o' },
  InProgress: { label: 'In Progress', cls: 'st b' },
  SubmittedFinal: { label: 'Final Submitted', cls: 'st o' },
  Delivered: { label: 'Delivered', cls: 'st g' },
  Completed: { label: 'Completed', cls: 'st g' },
  Cancelled: { label: 'Cancelled', cls: 'st n' },
  Disputed: { label: 'Disputed', cls: 'st r' },
};

function fmtVnd(value?: number, isEng = false) {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(value ?? 0))} ${isEng ? 'VND' : '₫'}`;
}

export default function ClientCommissionsPage() {
  const router = useRouter();
  const { lang } = useLanguage();
  const isEng = lang === 'ENG';
  const STATUS_META = isEng ? STATUS_META_EN : STATUS_META_VI;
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
    <div data-no-translate="true" style={{ display: 'contents' }}>
      <div className="pagehead">
        <div>
          <h1>{isEng ? 'My Commissions' : 'Đơn vẽ của tôi'}</h1>
        </div>
      </div>

      <div className="stats">
        <div className="card stat">
          <div className="l">{isEng ? 'Active commissions' : 'Đơn đang thực hiện'}</div>
          <div className="v">
            {activeCount} {isEng ? 'orders' : 'đơn'}
          </div>
        </div>
        <div className="card stat">
          <div className="l">{isEng ? 'Escrow held' : 'Ký quỹ đang giữ'}</div>
          <div className="v">{fmtVnd(heldAmount, isEng)}</div>
        </div>
        <div className="card stat">
          <div className="l">{isEng ? 'Pending response' : 'Chờ phản hồi'}</div>
          <div className="v">
            {awaitingCount} {isEng ? 'requests' : 'yêu cầu'}
          </div>
        </div>
        <div className="card stat">
          <div className="l">{isEng ? 'Completed' : 'Hoàn tất'}</div>
          <div className="v">
            {completedCount} {isEng ? 'artworks' : 'tác phẩm'}
          </div>
        </div>
      </div>

      <section className="card tcard">
        <div className="thead">
          <div className="r">
            <h2>{isEng ? 'Your Commissions' : 'Đơn đặt vẽ của bạn'}</h2>
            <div className="tools">
              <Link className="btn sm" href="/client/requests" style={{ color: 'var(--accent)' }}>
                {isEng ? 'Sent Requests' : 'Yêu cầu đã gửi'}
              </Link>
              <select
                className="inp"
                style={{ width: 'auto', height: 34, fontSize: 13 }}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as CommissionStatus | '')}
              >
                <option value="">{isEng ? 'All statuses' : 'Tất cả trạng thái'}</option>
                {Object.entries(STATUS_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
              <span className="muted" style={{ fontSize: 13 }}>
                {filtered.length} {isEng ? 'orders' : 'đơn'}
              </span>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="empty sm">
            <b>{isEng ? 'Loading commissions…' : 'Đang tải đơn đặt vẽ…'}</b>
          </div>
        ) : filtered.length > 0 ? (
          <div className="tscroll">
            <table>
              <thead>
                <tr>
                  <th>{isEng ? 'Order ID' : 'Mã đơn'}</th>
                  <th>{isEng ? 'Brief' : 'Đề bài'}</th>
                  <th>{isEng ? 'Artist' : 'Họa sĩ'}</th>
                  <th>{isEng ? 'Milestones' : 'Mốc'}</th>
                  <th className="num">{isEng ? 'Value' : 'Giá trị'}</th>
                  <th>{isEng ? 'Deadline' : 'Hạn chót'}</th>
                  <th>{isEng ? 'Status' : 'Trạng thái'}</th>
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
                      onClick={() => router.push(`/workroom/${c.id}`)}
                    >
                      <td className="mono">#{c.id.slice(0, 8).toUpperCase()}</td>
                      <td style={{ whiteSpace: 'normal', maxWidth: 260 }}>
                        <b style={{ fontWeight: 500 }}>{c.title}</b>
                        <div className="muted" style={{ fontSize: 12.5 }}>
                          {c.licenseType === 'Commercial'
                            ? isEng
                              ? 'Commercial license'
                              : 'Giấy phép thương mại'
                            : isEng
                              ? 'Personal license'
                              : 'Giấy phép cá nhân'}
                        </div>
                      </td>
                      <td>
                        <span>{c.creatorName || (isEng ? 'Artist' : 'Họa sĩ')}</span>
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
                        {fmtVnd(c.finalPrice ?? c.totalPrice ?? c.price, isEng)}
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
            <b>{isEng ? 'No commissions yet' : 'Chưa có đơn đặt vẽ nào'}</b>
            <span>
              {isEng
                ? 'Your commission requests and active projects will appear here.'
                : 'Các yêu cầu đặt vẽ và dự án đang thực hiện của bạn sẽ hiển thị tại đây.'}
            </span>
            <div className="eb">
              <Link className="btn primary" href="/creators">
                {isEng ? 'Find Artists' : 'Tìm họa sĩ'}
              </Link>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
