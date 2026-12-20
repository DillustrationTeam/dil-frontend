'use client';

import { useEffect, useRef, useState } from 'react';
import { BarChart3, CircleAlert, DollarSign, Download, Layers, RefreshCw, ShieldCheck, TrendingUp } from 'lucide-react';
import { paymentService } from '../services/payment.service';
import type {
  RevenueBreakdownDto,
  RevenuePointDto,
  RevenueSnapshotDto,
  RevenueSummaryDto,
} from '../types/payment.types';
import { RevenueChart } from './revenue-chart';
import { useLanguage } from '@/context/language-context';
import { formatUniformDate } from '@/lib/date-utils';
import toast from 'react-hot-toast';

function formatVnd(value: number) {
  return `${Math.round(value).toLocaleString('vi-VN')} ₫`;
}

export function RevenueScreen({ userId }: { userId: string | null }) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [rangeDays, setRangeDays] = useState<number>(30);
  const [summary, setSummary] = useState<RevenueSummaryDto | null>(null);
  const [timeseries, setTimeseries] = useState<RevenuePointDto[]>([]);
  const [breakdown, setBreakdown] = useState<RevenueBreakdownDto[]>([]);
  const [snapshots, setSnapshots] = useState<RevenueSnapshotDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadData() {
    setLoading(true);
    setError(null);
    try {
      const toDate = new Date();
      const fromDate = new Date(Date.now() - rangeDays * 86400000);
      const fromStr = fromDate.toISOString().slice(0, 10);
      const toStr = toDate.toISOString().slice(0, 10);

      const [sRes, tRes, bRes, snRes] = await Promise.all([
        paymentService.summary(fromStr, toStr),
        paymentService.timeseries(fromStr, toStr, rangeDays > 60 ? 'month' : 'day'),
        paymentService.breakdown(fromStr, toStr),
        paymentService.snapshots('All', fromStr, toStr),
      ]);

      setSummary(sRes);
      setTimeseries(tRes);
      setBreakdown(bRes);
      setSnapshots(snRes.items);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : isVie
            ? 'Không tải được báo cáo doanh thu.'
            : 'Failed to load revenue report.',
      );
    } finally {
      setLoading(false);
    }
  }

  const loadDataRef = useRef(loadData);
  useEffect(() => {
    loadDataRef.current = loadData;
  });

  useEffect(() => {
    void (async () => {
      await Promise.resolve();
      await loadDataRef.current();
    })();
  }, [rangeDays, userId]);

  const handleExportCsv = () => {
    const csv =
      (isVie
        ? 'Ngày,Thu nhập ròng,Doanh thu gộp,Phí nền tảng\n'
        : 'Date,Net Income,Gross Revenue,Platform Fee\n') +
      timeseries
        .map((p) => `${p.periodLabel},${p.netAmount},${p.grossAmount},${p.feeAmount}`)
        .join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = isVie ? `doanh-thu-${rangeDays}-ngay.csv` : `revenue-${rangeDays}-days.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
    toast.success(isVie ? 'Đã xuất CSV' : 'CSV exported');
  };

  const totalSourceNet = Math.max(
    1,
    breakdown.reduce((acc, b) => acc + Math.max(0, b.netAmount), 0),
  );

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>{isVie ? 'Thống kê doanh thu' : 'Revenue Overview'}</h1>
          <p className="desc">
            {isVie
              ? 'Theo dõi thu nhập từ nhận vẽ tranh kỹ thuật số và bán tranh qua các phiên đấu giá.'
              : 'Track your earnings from digital art commissions and auction sales.'}
          </p>
        </div>
        <div className="tools">
          <button type="button" className="btn" onClick={handleExportCsv} disabled={timeseries.length === 0}>
            <Download className="ico" />
            {isVie ? 'Xuất CSV' : 'Export CSV'}
          </button>
          <button
            type="button"
            className="btn icon"
            onClick={() => void loadData()}
            disabled={loading}
            title={isVie ? 'Làm mới dữ liệu' : 'Refresh data'}
            aria-label={isVie ? 'Làm mới dữ liệu' : 'Refresh data'}
          >
            <RefreshCw className={`ico${loading ? ' animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="box"
          style={{
            borderColor: '#FDA29B',
            background: '#FEF3F2',
            color: '#D92D20',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontSize: 13.5,
          }}
        >
          <CircleAlert className="ico" />
          <span>{error}</span>
        </div>
      )}

      {/* 5 Thẻ chỉ số tổng quan */}
      <div className="stats" style={{ gridTemplateColumns: 'repeat(5,minmax(0,1fr))' }}>
        <div className="card stat">
          <div className="l" style={{ justifyContent: 'space-between' }}>
            <span>{isVie ? 'Thu nhập thực nhận' : 'Net Income'}</span>
            <span style={{ color: 'var(--accent)' }}>
              <DollarSign className="ico" />
            </span>
          </div>
          <div className="v">{formatVnd(summary?.netAmount ?? 0)}</div>
          <div className="s">{isVie ? 'Đã khấu trừ phí nền tảng' : 'After platform fees'}</div>
        </div>

        <div className="card stat">
          <div className="l" style={{ justifyContent: 'space-between' }}>
            <span>{isVie ? 'Tổng doanh thu gộp' : 'Gross Revenue'}</span>
            <span style={{ color: 'var(--accent)' }}>
              <TrendingUp className="ico" />
            </span>
          </div>
          <div className="v">{formatVnd(summary?.grossAmount ?? 0)}</div>
          <div className="s">
            {isVie ? 'Tổng giá trị đơn hàng' : 'Total order value'}
            {(summary?.penaltyFeeAmount ?? 0) > 0
              ? ` · ${isVie ? 'phụ phí vi phạm' : 'penalty fee'} ${formatVnd(summary!.penaltyFeeAmount!)}`
              : ''}
          </div>
        </div>

        <div className="card stat">
          <div className="l" style={{ justifyContent: 'space-between' }}>
            <span>{isVie ? 'Đang giữ ở sàn' : 'Held in Escrow'}</span>
            <span style={{ color: 'var(--accent)' }}>
              <ShieldCheck className="ico" />
            </span>
          </div>
          <div className="v">{formatVnd(summary?.escrowHeldAmount ?? 0)}</div>
          <div className="s">
            {(summary?.escrowDisputedAmount ?? 0) > 0
              ? `${isVie ? 'Đóng băng khiếu nại:' : 'Frozen in dispute:'} ${formatVnd(summary!.escrowDisputedAmount!)}`
              : isVie
                ? 'Chờ giao hàng / hết khiếu nại'
                : 'Awaiting delivery / dispute clearance'}
          </div>
        </div>

        <div className="card stat">
          <div className="l" style={{ justifyContent: 'space-between' }}>
            <span>{isVie ? 'Đơn hoàn tất' : 'Completed Orders'}</span>
            <span style={{ color: 'var(--accent)' }}>
              <BarChart3 className="ico" />
            </span>
          </div>
          <div className="v">{summary?.completedOrderCount ?? 0}</div>
          <div className="s">{isVie ? 'Hợp đồng và phiên đấu giá' : 'Commissions & auctions'}</div>
        </div>

        <div className="card stat">
          <div className="l" style={{ justifyContent: 'space-between' }}>
            <span>{isVie ? 'Giá trị trung bình mỗi đơn' : 'Average Order Value'}</span>
            <span style={{ color: 'var(--accent)' }}>
              <Layers className="ico" />
            </span>
          </div>
          <div className="v">{formatVnd(summary?.averageOrderValue ?? 0)}</div>
          <div className="s">{isVie ? 'Trung bình trên đơn hàng' : 'Average per order'}</div>
        </div>
      </div>

      {/* Biểu đồ + Cơ cấu nguồn thu */}
      <div className="cols2">
        <section className="card panel">
          <h3>{isVie ? 'Biến động doanh thu theo thời gian' : 'Revenue Over Time'}</h3>
          <p className="muted" style={{ margin: '4px 0 12px', fontSize: 13 }}>
            {isVie
              ? 'Thu nhập ròng · rê chuột lên điểm để xem gộp/phí'
              : 'Net income · hover over points for gross/fee details'}
          </p>
          <div className="cpills">
            {[7, 30, 90].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setRangeDays(d)}
                className={rangeDays === d ? 'on' : ''}
              >
                {d} {isVie ? 'ngày' : 'days'}
              </button>
            ))}
          </div>
          <div style={{ marginTop: 14 }}>
            <RevenueChart points={timeseries} />
          </div>
        </section>

        <section className="card panel">
          <h3>{isVie ? 'Cơ cấu nguồn thu' : 'Revenue Breakdown'}</h3>
          {breakdown.length === 0 ? (
            <div className="muted" style={{ padding: '48px 0', textAlign: 'center', fontSize: 13 }}>
              {isVie ? 'Chưa có phân loại nguồn thu.' : 'No revenue breakdown available.'}
            </div>
          ) : (
            <div className="rsrc">
              {breakdown.map((b) => {
                const label =
                  b.label === 'Commission'
                    ? isVie
                      ? 'Đơn đặt vẽ'
                      : 'Commissions'
                    : b.label === 'Auction'
                      ? isVie
                        ? 'Đấu giá'
                        : 'Auctions'
                      : b.label;
                const pct = Math.min(100, Math.round((Math.max(0, b.netAmount) / totalSourceNet) * 100));
                return (
                  <div key={b.key} className="box">
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                      <b>{label}</b>
                      <span className="muted">
                        {b.orderCount} {isVie ? 'đơn' : b.orderCount === 1 ? 'order' : 'orders'}
                      </span>
                    </div>
                    <div className="rv">{formatVnd(b.netAmount)}</div>
                    <div className="muted" style={{ fontSize: 12.5 }}>
                      {isVie ? 'Doanh thu gộp:' : 'Gross:'} {formatVnd(b.grossAmount)}
                    </div>
                    <div className="bar">
                      <i style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Lịch sử kết toán doanh thu định kỳ */}
      <section className="card tcard">
        <div className="thead">
          <div className="r">
            <h2>{isVie ? 'Lịch sử kết toán doanh thu định kỳ' : 'Periodic Settlement History'}</h2>
          </div>
        </div>
        {snapshots.length === 0 ? (
          <div className="empty sm">
            <b>{isVie ? 'Chưa có bản ghi kết toán nào.' : 'No settlement records yet.'}</b>
            <span>
              {isVie
                ? 'Các kỳ kết toán doanh thu định kỳ sẽ hiển thị tại đây.'
                : 'Periodic revenue settlement snapshots will appear here.'}
            </span>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="ctable">
              <thead>
                <tr>
                  <th>{isVie ? 'Ngày kết toán' : 'Settlement Date'}</th>
                  <th>{isVie ? 'Phạm vi' : 'Scope'}</th>
                  <th>{isVie ? 'Doanh thu gộp' : 'Gross'}</th>
                  <th>{isVie ? 'Từ đấu giá' : 'From Auctions'}</th>
                  <th>{isVie ? 'Từ đơn đặt vẽ' : 'From Commissions'}</th>
                  <th>{isVie ? 'Phí sàn' : 'Platform Fee'}</th>
                  <th>{isVie ? 'Thực nhận' : 'Net'}</th>
                  <th>{isVie ? 'Số đơn' : 'Orders'}</th>
                </tr>
              </thead>
              <tbody>
                {snapshots.map((s) => (
                  <tr key={s.revenueSnapshotId}>
                    <td>
                      <b>{formatUniformDate(s.snapshotDate)}</b>
                    </td>
                    <td>{s.scope}</td>
                    <td>{formatVnd(s.grossAmount)}</td>
                    <td className="muted">{formatVnd(s.auctionGrossAmount ?? 0)}</td>
                    <td className="muted">{formatVnd(s.commissionGrossAmount ?? 0)}</td>
                    <td className="muted">− {formatVnd(s.feeAmount)}</td>
                    <td>
                      <b>{formatVnd(s.netAmount)}</b>
                    </td>
                    <td>{s.completedOrderCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
