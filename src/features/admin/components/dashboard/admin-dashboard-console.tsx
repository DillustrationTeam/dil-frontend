'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useAdminDashboard } from '@/features/admin/hooks/use-admin-dashboard';
import { formatUniformDateTime } from '@/lib/date-utils';

function formatMoney(v: number): string {
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(2).replace('.', ',')} tỷ ₫`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace('.', ',')} tr ₫`;
  return `${v.toLocaleString('vi-VN')} ₫`;
}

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

  const filteredTx = useMemo(() => {
    const q = txQuery.trim().toLowerCase();
    if (!q) return recentTransactions.slice(0, 12);
    return recentTransactions
      .filter(
        (t) =>
          t.userName?.toLowerCase().includes(q) ||
          t.userEmail?.toLowerCase().includes(q) ||
          t.type?.toLowerCase().includes(q) ||
          t.note?.toLowerCase().includes(q),
      )
      .slice(0, 12);
  }, [recentTransactions, txQuery]);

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
            <span className="per rl">{rangeLabel}</span>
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
            <span className="per rl">{rangeLabel}</span>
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
            <span className="per rl">{rangeLabel}</span>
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
            <span className="per rl">{rangeLabel}</span>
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
            <span className="sub">{days} ngày qua</span>
          </div>
          <div className="lst" style={{ marginTop: 18 }}>
            <div className="li">
              <i style={{ background: '#882221' }} />
              <span>Tổng đơn đặt vẽ</span>
              <span className="n">{commissionMetrics?.totalCommissions ?? 0}</span>
            </div>
            <div className="li">
              <i style={{ background: '#15B79E' }} />
              <span>Đấu giá đang mở</span>
              <span className="n">{auctionMetrics?.activeCount ?? 0}</span>
            </div>
            <div className="li">
              <i style={{ background: '#F79009' }} />
              <span>Đấu giá đã chốt</span>
              <span className="n">{auctionMetrics?.completedSettledCount ?? 0}</span>
            </div>
            <div className="li">
              <i style={{ background: '#7A5AF8' }} />
              <span>Tổng giao dịch đổi tranh</span>
              <span className="n">{tradeMetrics?.totalTrades ?? 0}</span>
            </div>
            <div className="li">
              <i style={{ background: '#12B76A' }} />
              <span>Tổng số dư ví nền tảng</span>
              <span className="n">{formatMoney(financialKpis?.totalPlatformBalance ?? 0)}</span>
            </div>
          </div>
        </section>
      </div>

      {/* Recent Transactions Table */}
      <section className="card tcard">
        <div className="thead">
          <div className="r">
            <h2>
              Nhật ký giao dịch gần đây <span>{filteredTx.length} bút toán</span>
            </h2>
          </div>
        </div>
        <div className="tscroll">
          {filteredTx.length === 0 ? (
            <div className="empty sm">
              <b>Chưa có giao dịch phù hợp</b>
              <span>Thử xóa từ khóa tìm kiếm hoặc chọn khoảng thời gian dài hơn.</span>
            </div>
          ) : (
            <table className="dash-t">
              <thead>
                <tr>
                  <th>Người dùng</th>
                  <th>Loại</th>
                  <th>Ghi chú</th>
                  <th className="num">Số tiền</th>
                  <th className="num">Số dư sau</th>
                  <th>Thời gian</th>
                </tr>
              </thead>
              <tbody>
                {filteredTx.map((tx) => {
                  const isIn = tx.direction?.toLowerCase() === 'credit' || tx.direction?.toLowerCase() === 'in';
                  return (
                    <tr key={tx.id}>
                      <td>
                        <div className="who">
                          <div>
                            <b>{tx.userName || 'Thành viên'}</b>
                            <small>{tx.userEmail}</small>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className={`st ${isIn ? 'g' : 'a'}`}>
                          <i />
                          {tx.type}
                        </span>
                      </td>
                      <td className="muted">{tx.note || '—'}</td>
                      <td className="num">
                        <b style={{ color: isIn ? 'var(--green)' : 'var(--ink)' }}>
                          {isIn ? '+' : '-'}
                          {tx.amount.toLocaleString('vi-VN')} ₫
                        </b>
                      </td>
                      <td className="num">{tx.balanceAfter.toLocaleString('vi-VN')} ₫</td>
                      <td className="muted">{formatUniformDateTime(tx.createdAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </>
  );
}

export default AdminDashboardConsole;
