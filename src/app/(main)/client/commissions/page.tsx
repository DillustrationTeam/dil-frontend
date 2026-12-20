'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { formatUniformDate } from '@/lib/date-utils';
import { useLanguage } from '@/context/language-context';
import { commissionService } from '@/services/commission.service';
import { useWorkroomTabsStore } from '@/features/chat/store/use-workroom-tabs-store';
import type { Commission, CommissionStatus } from '@/types/commission.types';

const STATUS_META: Record<CommissionStatus, { vi: string; en: string; cls: string }> = {
  PendingAcceptance: { vi: 'Chờ họa sĩ xác nhận', en: 'Pending Acceptance', cls: 'st n' },
  Negotiating: { vi: 'Đang thương lượng giá', en: 'Negotiating', cls: 'st o' },
  InProgress: { vi: 'Đang thực hiện', en: 'In Progress', cls: 'st b' },
  SubmittedFinal: { vi: 'Đã nộp bản hoàn thiện', en: 'Submitted Final', cls: 'st o' },
  Delivered: { vi: 'Đã bàn giao', en: 'Delivered', cls: 'st g' },
  Completed: { vi: 'Hoàn tất', en: 'Completed', cls: 'st g' },
  Cancelled: { vi: 'Đã hủy', en: 'Cancelled', cls: 'st n' },
  Disputed: { vi: 'Đang tranh chấp', en: 'Disputed', cls: 'st r' },
};

function fmtVnd(value?: number) {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(value ?? 0))} ₫`;
}

export default function ClientCommissionsPage() {
  const router = useRouter();
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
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
          <h1>{isVie ? 'Đơn vẽ của tôi' : 'My Commissions'}</h1>
        </div>
      </div>

      <div className="stats">
        <div className="card stat">
          <div className="l">{isVie ? 'Đơn đang thực hiện' : 'In Progress'}</div>
          <div className="v">
            {activeCount} {isVie ? 'đơn' : activeCount === 1 ? 'order' : 'orders'}
          </div>
        </div>
        <div className="card stat">
          <div className="l">{isVie ? 'Ký quỹ đang giữ' : 'Escrow Held'}</div>
          <div className="v">{fmtVnd(heldAmount)}</div>
        </div>
        <div className="card stat">
          <div className="l">{isVie ? 'Chờ phản hồi' : 'Awaiting Response'}</div>
          <div className="v">
            {awaitingCount} {isVie ? 'yêu cầu' : awaitingCount === 1 ? 'request' : 'requests'}
          </div>
        </div>
        <div className="card stat">
          <div className="l">{isVie ? 'Hoàn tất' : 'Completed'}</div>
          <div className="v">
            {completedCount} {isVie ? 'tác phẩm' : completedCount === 1 ? 'work' : 'works'}
          </div>
        </div>
      </div>

      <section className="card tcard">
        <div className="thead">
          <div className="r">
            <h2>{isVie ? 'Đơn đặt vẽ của bạn' : 'Your Commissions'}</h2>
            <div className="tools">
              <Link className="btn sm" href="/client/requests" style={{ color: 'var(--accent)' }}>
                {isVie ? 'Yêu cầu đã gửi' : 'Sent Requests'}
              </Link>
              <select
                className="inp"
                style={{ width: 'auto', height: 34, fontSize: 13 }}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as CommissionStatus | '')}
              >
                <option value="">{isVie ? 'Tất cả trạng thái' : 'All statuses'}</option>
                {Object.entries(STATUS_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {isVie ? v.vi : v.en}
                  </option>
                ))}
              </select>
              <span className="muted" style={{ fontSize: 13 }}>
                {filtered.length} {isVie ? 'đơn' : filtered.length === 1 ? 'order' : 'orders'}
              </span>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="empty sm">
            <b>{isVie ? 'Đang tải đơn đặt vẽ…' : 'Loading commissions…'}</b>
          </div>
        ) : filtered.length > 0 ? (
          <div className="tscroll">
            <table>
              <thead>
                <tr>
                  <th>{isVie ? 'Mã đơn' : 'Order ID'}</th>
                  <th>{isVie ? 'Đề bài' : 'Brief'}</th>
                  <th>{isVie ? 'Họa sĩ' : 'Creator'}</th>
                  <th>{isVie ? 'Mốc' : 'Milestones'}</th>
                  <th className="num">{isVie ? 'Giá trị' : 'Amount'}</th>
                  <th>{isVie ? 'Hạn chót' : 'Deadline'}</th>
                  <th>{isVie ? 'Trạng thái' : 'Status'}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => {
                  const meta = STATUS_META[c.status];
                  const st = meta
                    ? { label: isVie ? meta.vi : meta.en, cls: meta.cls }
                    : { label: c.status, cls: 'st n' };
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
                          partnerName: c.creatorName || (isVie ? 'Họa sĩ' : 'Creator'),
                          isCreator: false,
                          status: c.status,
                        });
                      }}
                    >
                      <td className="mono">#{c.id.slice(0, 8).toUpperCase()}</td>
                      <td style={{ whiteSpace: 'normal', maxWidth: 260 }}>
                        <b style={{ fontWeight: 500 }}>{c.title}</b>
                        <div className="muted" style={{ fontSize: 12.5 }}>
                          {c.licenseType === 'Commercial'
                            ? isVie
                              ? 'Giấy phép thương mại'
                              : 'Commercial License'
                            : isVie
                              ? 'Giấy phép cá nhân'
                              : 'Personal License'}
                        </div>
                      </td>
                      <td>
                        <span>{c.creatorName || (isVie ? 'Họa sĩ' : 'Creator')}</span>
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
            <b>{isVie ? 'Chưa có đơn đặt vẽ nào' : 'No commissions yet'}</b>
            <span>
              {isVie
                ? 'Các yêu cầu đặt vẽ và dự án đang thực hiện của bạn sẽ hiển thị tại đây.'
                : 'Your commission requests and active projects will appear here.'}
            </span>
            <div className="eb">
              <Link className="btn primary" href="/creators">
                {isVie ? 'Tìm họa sĩ' : 'Find Creators'}
              </Link>
            </div>
          </div>
        )}
      </section>
    </>
  );
}
