'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useAdminDashboard } from '@/features/admin/hooks/use-admin-dashboard';
import { formatUniformDateTime } from '@/lib/date-utils';
import { AdminDataTable, AdminTableColumn } from '@/features/admin/components/shared/admin-data-table';
import { AdminDrawer } from '@/features/admin/components/shared/admin-drawer';
import { StatusBadge } from '@/features/admin/components/shared/status-badge';
import type { AdminRecentTransactionDto } from '@/features/admin/types/admin.types';

function formatMoney(v: number): string {
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(2).replace('.', ',')} tỷ ₫`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace('.', ',')} tr ₫`;
  return `${v.toLocaleString('vi-VN')} ₫`;
}

/** No relative-time field from the API — approximate from `createdAt` for the live feed. */
function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return 'vừa xong';
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  return `${days} ngày trước`;
}

const TX_PAGE_SIZE = 8;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * 56;

export function AdminDashboardConsole() {
  const {
    financialKpis,
    userMetrics,
    commissionMetrics,
    actionRequiredQueue,
    revenueTrend,
    recentTransactions,
    auctionMetrics,
    tradeMetrics,
    days,
    setDays,
    loading,
    error,
    refresh,
  } = useAdminDashboard();

  const [txQuery, setTxQuery] = useState('');
  const [txTab, setTxTab] = useState<'all' | 'in' | 'out'>('all');
  const [txPage, setTxPage] = useState(0);
  const [selectedTx, setSelectedTx] = useState<AdminRecentTransactionDto | null>(null);

  const isCredit = (t: AdminRecentTransactionDto) => {
    const d = t.direction?.toLowerCase();
    return d === 'credit' || d === 'in';
  };

  const filteredTx = useMemo(() => {
    const q = txQuery.trim().toLowerCase();
    return recentTransactions.filter((t) => {
      if (txTab === 'in' && !isCredit(t)) return false;
      if (txTab === 'out' && isCredit(t)) return false;
      if (!q) return true;
      return (
        t.userName?.toLowerCase().includes(q) ||
        t.userEmail?.toLowerCase().includes(q) ||
        t.type?.toLowerCase().includes(q) ||
        t.note?.toLowerCase().includes(q)
      );
    });
  }, [recentTransactions, txQuery, txTab]);

  const pagedTx = useMemo(
    () => filteredTx.slice(txPage * TX_PAGE_SIZE, txPage * TX_PAGE_SIZE + TX_PAGE_SIZE),
    [filteredTx, txPage],
  );

  const txColumns: AdminTableColumn<AdminRecentTransactionDto>[] = [
    {
      key: 'user',
      label: 'Người dùng',
      render: (tx) => (
        <div className="who">
          <div>
            <b>{tx.userName || 'Thành viên'}</b>
            <small>{tx.userEmail}</small>
          </div>
        </div>
      ),
    },
    {
      key: 'type',
      label: 'Loại',
      render: (tx) => <StatusBadge label={tx.type} tone={isCredit(tx) ? 'g' : 'n'} />,
    },
    { key: 'note', label: 'Ghi chú', render: (tx) => <span className="muted">{tx.note || '—'}</span> },
    {
      key: 'amount',
      label: 'Số tiền',
      numeric: true,
      render: (tx) => (
        <b style={{ color: isCredit(tx) ? 'var(--green)' : 'var(--ink)' }}>
          {isCredit(tx) ? '+' : '-'}
          {tx.amount.toLocaleString('vi-VN')} ₫
        </b>
      ),
    },
    {
      key: 'balanceAfter',
      label: 'Số dư sau',
      numeric: true,
      render: (tx) => `${tx.balanceAfter.toLocaleString('vi-VN')} ₫`,
    },
    {
      key: 'createdAt',
      label: 'Thời gian',
      render: (tx) => <span className="muted">{formatUniformDateTime(tx.createdAt)}</span>,
    },
  ];

  const gmvPath = useMemo(() => {
    if (!revenueTrend.length) return '';
    const maxVal = Math.max(1, ...revenueTrend.map((d) => d.gmv));
    const w = 800;
    const h = 210;
    const step = revenueTrend.length > 1 ? w / (revenueTrend.length - 1) : w;
    return revenueTrend
      .map((d, idx) => {
        const x = (idx * step).toFixed(1);
        const y = (h - (d.gmv / maxVal) * (h - 20) - 10).toFixed(1);
        return `${idx === 0 ? 'M' : 'L'}${x} ${y}`;
      })
      .join(' ');
  }, [revenueTrend]);

  const rangeLabel = days === 7 ? '7N' : days === 90 ? '90N' : days === 365 ? '12T' : '30N';

  // "Hoạt động theo nghiệp vụ": chia theo SỐ LƯỢNG (counts có sẵn), không phải GMV — API chưa
  // trả doanh thu theo từng nghiệp vụ nên không dựng được donut theo tỷ trọng doanh thu thật.
  const donutSegments = useMemo(() => {
    const raw = [
      { key: 'commissions', label: 'Đặt vẽ', color: '#882221', value: commissionMetrics?.totalCommissions ?? 0 },
      {
        key: 'auctions',
        label: 'Đấu giá',
        color: '#15B79E',
        value: (auctionMetrics?.activeCount ?? 0) + (auctionMetrics?.completedSettledCount ?? 0),
      },
      { key: 'trades', label: 'Đổi tranh', color: '#7A5AF8', value: tradeMetrics?.totalTrades ?? 0 },
    ];
    const total = raw.reduce((sum, s) => sum + s.value, 0);
    let cumulative = 0;
    return raw.map((s) => {
      const pct = total > 0 ? s.value / total : 0;
      const dash = pct * DONUT_CIRCUMFERENCE;
      const offset = -cumulative * DONUT_CIRCUMFERENCE;
      cumulative += pct;
      return { ...s, pct, dash, offset };
    });
  }, [commissionMetrics, auctionMetrics, tradeMetrics]);
  const donutTotal = donutSegments.reduce((sum, s) => sum + s.value, 0);

  const queueTotal =
    (actionRequiredQueue?.pendingCreatorApplicationsCount ?? 0) +
    (actionRequiredQueue?.flaggedArtworksCount ?? 0) +
    (actionRequiredQueue?.pendingDisputesCount ?? 0) +
    (actionRequiredQueue?.pendingPayoutsCount ?? 0);

  return (
    <>
      <div className="head">
        <div>
          <h1>Chào buổi sáng, Admin</h1>
          {error ? <p className="crumb" style={{ color: 'var(--red)' }}>{error}</p> : null}
        </div>
        <div className="tools">
          <label className="search">
            <svg className="ico" viewBox="0 0 24 24">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <input
              type="search"
              placeholder="Tìm giao dịch..."
              aria-label="Tìm giao dịch"
              value={txQuery}
              onChange={(e) => setTxQuery(e.target.value)}
            />
          </label>
          <Link href="/admin/moderation" className="btn bell" aria-label="Việc cần xử lý">
            <svg className="ico" viewBox="0 0 24 24">
              <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0" />
            </svg>
            {queueTotal > 0 ? <span className="dot">{queueTotal}</span> : null}
          </Link>
          <button type="button" className="btn primary" onClick={refresh} disabled={loading}>
            <svg className="ico" viewBox="0 0 24 24">
              <path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6" />
            </svg>
            {loading ? 'Đang tải...' : 'Làm mới dữ liệu'}
          </button>
        </div>
      </div>

      <div className="filters">
        <div className="seg" role="group" aria-label="Khoảng thời gian">
          {[
            { d: 7, l: '7N' },
            { d: 30, l: '30N' },
            { d: 90, l: '90N' },
            { d: 365, l: '12T' },
          ].map((opt) => (
            <button
              key={opt.d}
              type="button"
              className={days === opt.d ? 'on' : undefined}
              onClick={() => setDays(opt.d)}
            >
              {opt.l}
            </button>
          ))}
        </div>
      </div>

      {/* KPI */}
      <div className="kpis">
        <div className="card kpi">
          <div className="top">
            <span className="chipico">
              <svg className="ico" viewBox="0 0 24 24">
                <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
              </svg>
            </span>
            Tổng GMV
            <span className="per">{rangeLabel}</span>
          </div>
          <div className="val">{formatMoney(financialKpis?.totalGmv ?? 0)}</div>
          <div className="delta">
            Đang giữ Escrow: {formatMoney(financialKpis?.activeEscrowLocked ?? 0)}
          </div>
          <svg className="spark" viewBox="0 0 240 36" preserveAspectRatio="none" aria-hidden="true">
            <path
              d="M0 30 L40 24 L80 26 L120 18 L160 20 L200 10 L240 8 L240 36 L0 36 Z"
              fill="rgba(18,183,106,0.14)"
            />
            <path
              d="M0 30 L40 24 L80 26 L120 18 L160 20 L200 10 L240 8"
              fill="none"
              stroke="#12B76A"
              strokeWidth="1.6"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>

        <div className="card kpi">
          <div className="top">
            <span className="chipico">
              <svg className="ico" viewBox="0 0 24 24">
                <rect x="2" y="5" width="20" height="14" rx="2" />
                <path d="M2 10h20M6 15h4" />
              </svg>
            </span>
            Doanh thu phí nền tảng
            <span className="per">{rangeLabel}</span>
          </div>
          <div className="val">{formatMoney(financialKpis?.netPlatformRevenue ?? 0)}</div>
          <div className="delta">
            Đã chi rút tiền: {formatMoney(financialKpis?.totalPayoutsProcessed ?? 0)}
          </div>
          <svg className="spark" viewBox="0 0 240 36" preserveAspectRatio="none" aria-hidden="true">
            <path
              d="M0 28 L40 22 L80 18 L120 20 L160 12 L200 9 L240 5 L240 36 L0 36 Z"
              fill="rgba(18,183,106,0.14)"
            />
            <path
              d="M0 28 L40 22 L80 18 L120 20 L160 12 L200 9 L240 5"
              fill="none"
              stroke="#12B76A"
              strokeWidth="1.6"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>

        <div className="card kpi">
          <div className="top">
            <span className="chipico">
              <svg className="ico" viewBox="0 0 24 24">
                <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
              </svg>
            </span>
            Đơn đặt vẽ hoàn tất
            <span className="per">{rangeLabel}</span>
          </div>
          <div className="val">{(commissionMetrics?.completedCount ?? 0).toLocaleString('vi-VN')}</div>
          <div className="delta">
            {commissionMetrics?.inProgressCount ?? 0} đang thực hiện · {commissionMetrics?.totalCommissions ?? 0} tổng đơn
          </div>
          <svg className="spark" viewBox="0 0 240 36" preserveAspectRatio="none" aria-hidden="true">
            <path
              d="M0 26 L40 20 L80 22 L120 15 L160 13 L200 11 L240 7 L240 36 L0 36 Z"
              fill="rgba(136,34,33,0.12)"
            />
            <path
              d="M0 26 L40 20 L80 22 L120 15 L160 13 L200 11 L240 7"
              fill="none"
              stroke="#882221"
              strokeWidth="1.6"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>

        <div className="card kpi">
          <div className="top">
            <span className="chipico">
              <svg className="ico" viewBox="0 0 24 24">
                <circle cx="9" cy="8" r="4" />
                <path d="M2 21a7 7 0 0 1 14 0M16 3.1a4 4 0 0 1 0 7.8M22 21a7 7 0 0 0-4-6.3" />
              </svg>
            </span>
            Người dùng hệ thống
            <span className="per">{rangeLabel}</span>
          </div>
          <div className="val">{(userMetrics?.totalUsers ?? 0).toLocaleString('vi-VN')}</div>
          <div className="delta">
            {userMetrics?.totalCreators ?? 0} Creator · {userMetrics?.totalClients ?? 0} Khách hàng
          </div>
          <svg className="spark" viewBox="0 0 240 36" preserveAspectRatio="none" aria-hidden="true">
            <path
              d="M0 30 L40 25 L80 19 L120 16 L160 14 L200 9 L240 6 L240 36 L0 36 Z"
              fill="rgba(18,183,106,0.14)"
            />
            <path
              d="M0 30 L40 25 L80 19 L120 16 L160 14 L200 9 L240 6"
              fill="none"
              stroke="#12B76A"
              strokeWidth="1.6"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>
      </div>

      {/* Action Queue */}
      <div className="card queue">
        <Link href="/admin/creator-applications" className="q">
          <span className="chipico">
            <svg className="ico" viewBox="0 0 24 24">
              <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" />
              <path d="M9 12l2 2 4-4" />
            </svg>
          </span>
          <span>
            <b>{actionRequiredQueue?.pendingCreatorApplicationsCount ?? 0}</b>
            <small>Creator chờ duyệt</small>
          </span>
          <svg className="ico go" viewBox="0 0 24 24">
            <path d="M9 18l6-6-6-6" />
          </svg>
        </Link>

        <Link href="/admin/moderation" className="q">
          <span className="chipico gray">
            <svg className="ico" viewBox="0 0 24 24">
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <circle cx="9" cy="9" r="2" />
              <path d="M21 15l-3.1-3.1a2 2 0 0 0-2.8 0L6 21" />
            </svg>
          </span>
          <span>
            <b>{actionRequiredQueue?.flaggedArtworksCount ?? 0}</b>
            <small>Tác phẩm chờ duyệt</small>
          </span>
          <svg className="ico go" viewBox="0 0 24 24">
            <path d="M9 18l6-6-6-6" />
          </svg>
        </Link>

        <Link href="/admin/disputes" className="q">
          <span className="chipico red">
            <svg className="ico" viewBox="0 0 24 24">
              <path d="M12 9v4M12 17h.01M10.3 3.9L2 18a2 2 0 0 0 1.7 3h16.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
            </svg>
          </span>
          <span>
            <b>{actionRequiredQueue?.pendingDisputesCount ?? 0}</b>
            <small>Tranh chấp đang mở</small>
          </span>
          <svg className="ico go" viewBox="0 0 24 24">
            <path d="M9 18l6-6-6-6" />
          </svg>
        </Link>

        <Link href="/admin/payouts" className="q">
          <span className="chipico green">
            <svg className="ico" viewBox="0 0 24 24">
              <rect x="2" y="5" width="20" height="14" rx="2" />
              <path d="M2 10h20" />
            </svg>
          </span>
          <span>
            <b>{actionRequiredQueue?.pendingPayoutsCount ?? 0}</b>
            <small>Yêu cầu rút tiền chờ duyệt</small>
          </span>
          <svg className="ico go" viewBox="0 0 24 24">
            <path d="M9 18l6-6-6-6" />
          </svg>
        </Link>
      </div>

      {/* Chart + Breakdown */}
      <div className="row2">
        <section className="card panel">
          <div className="ph">
            <div>
              <h2>GMV theo ngày</h2>
              <div className="big">
                <b>{formatMoney(financialKpis?.totalGmv ?? 0)}</b>
                <span className="sub">{days} ngày gần đây</span>
              </div>
            </div>
            <div className="legend">
              <span className="on">
                <i className="d" />
                GMV
              </span>
            </div>
          </div>

          <div className="chart">
            <div className="plot" style={{ width: '100%' }}>
              {gmvPath ? (
                <svg viewBox="0 0 800 220" preserveAspectRatio="none" role="img" aria-label="Biểu đồ GMV theo ngày">
                  <path
                    d="M0 0.5H800M0 73.5H800M0 146.5H800"
                    stroke="#F0F1F4"
                    strokeDasharray="4 4"
                    vectorEffect="non-scaling-stroke"
                  />
                  <path d="M0 219.5H800" stroke="#E7E9EE" vectorEffect="non-scaling-stroke" />
                  <path
                    d={gmvPath}
                    fill="none"
                    stroke="#882221"
                    strokeWidth="2.2"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
              ) : (
                <div className="empty sm">
                  <span>Chưa có dữ liệu biểu đồ trong khoảng thời gian đã chọn.</span>
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="card panel">
          <div className="ph">
            <h2>Hoạt động theo nghiệp vụ</h2>
            {/* Theo số lượng, không phải theo GMV — API chưa trả breakdown doanh thu theo nghiệp vụ. */}
            <span className="sub">theo số lượng · {days} ngày qua</span>
          </div>
          <div className="donut">
            <svg viewBox="0 0 150 150" aria-hidden="true">
              {donutTotal > 0 ? (
                donutSegments.map((s) =>
                  s.pct > 0 ? (
                    <circle
                      key={s.key}
                      cx="75"
                      cy="75"
                      r="56"
                      fill="none"
                      stroke={s.color}
                      strokeWidth="18"
                      strokeDasharray={`${s.dash} ${DONUT_CIRCUMFERENCE - s.dash}`}
                      strokeDashoffset={s.offset}
                    />
                  ) : null,
                )
              ) : (
                <circle cx="75" cy="75" r="56" fill="none" stroke="var(--line)" strokeWidth="18" />
              )}
            </svg>
            <div className="c">
              <b>{donutTotal.toLocaleString('vi-VN')}</b>
              <small>Tổng (số lượng)</small>
            </div>
          </div>
          <div className="lst">
            {donutSegments.map((s) => (
              <div className="li" key={s.key}>
                <i style={{ background: s.color }} />
                <span>{s.label}</span>
                <span className="p">{donutTotal > 0 ? `${Math.round(s.pct * 100)}%` : '—'}</span>
                <span className="n">{s.value.toLocaleString('vi-VN')}</span>
                <span className="c">—</span>
              </div>
            ))}
            <div className="li">
              <i style={{ background: '#12B76A' }} />
              <span>Tổng số dư ví nền tảng</span>
              <span className="n">{formatMoney(financialKpis?.totalPlatformBalance ?? 0)}</span>
            </div>
          </div>
        </section>
      </div>

      {/* Recent Transactions + Live Feed */}
      <div className="row2">
        <AdminDataTable<AdminRecentTransactionDto>
          title="Nhật ký giao dịch gần đây"
          rows={pagedTx}
          rowKey={(tx) => tx.id}
          columns={txColumns}
          totalCount={filteredTx.length}
          tabs={[
            { key: 'all', label: 'Tất cả', count: recentTransactions.length },
            { key: 'in', label: 'Tiền vào', count: recentTransactions.filter(isCredit).length },
            { key: 'out', label: 'Tiền ra', count: recentTransactions.filter((t) => !isCredit(t)).length },
          ]}
          activeTab={txTab}
          onTabChange={(key) => {
            setTxTab(key as typeof txTab);
            setTxPage(0);
          }}
          searchValue={txQuery}
          onSearchChange={(v) => {
            setTxQuery(v);
            setTxPage(0);
          }}
          searchPlaceholder="Tìm người dùng, loại, ghi chú"
          onRowClick={setSelectedTx}
          page={txPage}
          pageSize={TX_PAGE_SIZE}
          onPageChange={setTxPage}
          emptyTitle="Chưa có giao dịch phù hợp"
          emptyHint="Thử xóa từ khóa tìm kiếm hoặc chọn khoảng thời gian dài hơn."
        />

        <section className="card feed">
          <div className="ph" style={{ marginBottom: 6 }}>
            <h2>Hoạt động trực tiếp</h2>
            <span className="live">Live</span>
          </div>
          {recentTransactions.length === 0 ? (
            <div className="empty sm">
              <span>Chưa có hoạt động nào.</span>
            </div>
          ) : (
            recentTransactions.slice(0, 7).map((tx) => (
              <div className="ev" key={tx.id}>
                <span className="chipico">
                  <svg className="ico" viewBox="0 0 24 24">
                    <rect x="2" y="5" width="20" height="14" rx="2" />
                    <path d="M2 10h20" />
                  </svg>
                </span>
                <div className="tx">
                  <b>{tx.userName || 'Thành viên'}</b> {tx.type}
                  <small>
                    {tx.note || 'Ví giao dịch'} · {timeAgo(tx.createdAt)}
                  </small>
                </div>
                <span className={`amt${isCredit(tx) ? '' : ' a'}`}>
                  {isCredit(tx) ? '+' : '-'}
                  {tx.amount.toLocaleString('vi-VN')} ₫
                </span>
              </div>
            ))
          )}
        </section>
      </div>

      <AdminDrawer
        open={!!selectedTx}
        onClose={() => setSelectedTx(null)}
        title={selectedTx ? formatMoney(selectedTx.amount) : ''}
        subtitle={selectedTx ? `${selectedTx.userName} · ${formatUniformDateTime(selectedTx.createdAt)}` : ''}
        badge={
          selectedTx ? <StatusBadge label={selectedTx.type} tone={isCredit(selectedTx) ? 'g' : 'n'} /> : undefined
        }
      >
        {selectedTx ? (
          <div className="sec">
            <h4>Chi tiết giao dịch</h4>
            <dl className="kv">
              <dt>Người dùng</dt>
              <dd>
                {selectedTx.userName} ({selectedTx.userEmail})
              </dd>
              <dt>Loại</dt>
              <dd>{selectedTx.type}</dd>
              <dt>Chiều</dt>
              <dd>{isCredit(selectedTx) ? 'Tiền vào' : 'Tiền ra'}</dd>
              <dt>Số tiền</dt>
              <dd>{selectedTx.amount.toLocaleString('vi-VN')} ₫</dd>
              <dt>Số dư sau</dt>
              <dd>{selectedTx.balanceAfter.toLocaleString('vi-VN')} ₫</dd>
              <dt>Ghi chú</dt>
              <dd>{selectedTx.note || '—'}</dd>
              <dt>Thời gian</dt>
              <dd>{formatUniformDateTime(selectedTx.createdAt)}</dd>
            </dl>
          </div>
        ) : null}
      </AdminDrawer>
    </>
  );
}

export default AdminDashboardConsole;
