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
import { formatUniformDate } from '@/lib/date-utils';
import toast from 'react-hot-toast';

function formatVnd(value: number) {
  return `${Math.round(value).toLocaleString('vi-VN')} ₫`;
}

export function RevenueScreen({ userId }: { userId: string | null }) {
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
      setError(err instanceof Error ? err.message : 'Không tải được báo cáo doanh thu.');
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
      'Ngày,Thu nhập ròng,Doanh thu gộp,Phí nền tảng\n' +
      timeseries
        .map((p) => `${p.periodLabel},${p.netAmount},${p.grossAmount},${p.feeAmount}`)
        .join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `doanh-thu-${rangeDays}-ngay.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
    toast.success('Đã xuất CSV');
  };

  const totalSourceNet = Math.max(
    1,
    breakdown.reduce((acc, b) => acc + Math.max(0, b.netAmount), 0),
  );

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Thống kê doanh thu</h1>
          <p className="desc">
            Theo dõi thu nhập từ nhận vẽ tranh kỹ thuật số và bán tranh qua các phiên đấu giá.
          </p>
        </div>
        <div className="tools">
          <button type="button" className="btn" onClick={handleExportCsv} disabled={timeseries.length === 0}>
            <Download className="ico" />
            Xuất CSV
          </button>
          <button
            type="button"
            className="btn icon"
            onClick={() => void loadData()}
            disabled={loading}
            title="Làm mới dữ liệu"
            aria-label="Làm mới dữ liệu"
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
            <span>Thu nhập thực nhận</span>
            <span style={{ color: 'var(--accent)' }}>
              <DollarSign className="ico" />
            </span>
          </div>
          <div className="v">{formatVnd(summary?.netAmount ?? 0)}</div>
          <div className="s">Đã khấu trừ phí nền tảng</div>
        </div>

        <div className="card stat">
          <div className="l" style={{ justifyContent: 'space-between' }}>
            <span>Tổng doanh thu gộp</span>
            <span style={{ color: 'var(--accent)' }}>
              <TrendingUp className="ico" />
            </span>
          </div>
          <div className="v">{formatVnd(summary?.grossAmount ?? 0)}</div>
          <div className="s">
            Tổng giá trị đơn hàng
            {(summary?.penaltyFeeAmount ?? 0) > 0
              ? ` · phụ phí vi phạm ${formatVnd(summary!.penaltyFeeAmount!)}`
              : ''}
          </div>
        </div>

        <div className="card stat">
          <div className="l" style={{ justifyContent: 'space-between' }}>
            <span>Đang giữ ở sàn</span>
            <span style={{ color: 'var(--accent)' }}>
              <ShieldCheck className="ico" />
            </span>
          </div>
          <div className="v">{formatVnd(summary?.escrowHeldAmount ?? 0)}</div>
          <div className="s">
            {(summary?.escrowDisputedAmount ?? 0) > 0
              ? `Đóng băng khiếu nại: ${formatVnd(summary!.escrowDisputedAmount!)}`
              : 'Chờ giao hàng / hết khiếu nại'}
          </div>
        </div>

        <div className="card stat">
          <div className="l" style={{ justifyContent: 'space-between' }}>
            <span>Đơn hoàn tất</span>
            <span style={{ color: 'var(--accent)' }}>
              <BarChart3 className="ico" />
            </span>
          </div>
          <div className="v">{summary?.completedOrderCount ?? 0}</div>
          <div className="s">Hợp đồng và phiên đấu giá</div>
        </div>

        <div className="card stat">
          <div className="l" style={{ justifyContent: 'space-between' }}>
            <span>Giá trị trung bình mỗi đơn</span>
            <span style={{ color: 'var(--accent)' }}>
              <Layers className="ico" />
            </span>
          </div>
          <div className="v">{formatVnd(summary?.averageOrderValue ?? 0)}</div>
          <div className="s">Trung bình trên đơn hàng</div>
        </div>
      </div>

      {/* Biểu đồ + Cơ cấu nguồn thu */}
      <div className="cols2">
        <section className="card panel">
          <h3>Biến động doanh thu theo thời gian</h3>
          <p className="muted" style={{ margin: '4px 0 12px', fontSize: 13 }}>
            Thu nhập ròng · rê chuột lên điểm để xem gộp/phí
          </p>
          <div className="cpills">
            {[7, 30, 90].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setRangeDays(d)}
                className={rangeDays === d ? 'on' : ''}
              >
                {d} ngày
              </button>
            ))}
          </div>
          <div style={{ marginTop: 14 }}>
            <RevenueChart points={timeseries} />
          </div>
        </section>

        <section className="card panel">
          <h3>Cơ cấu nguồn thu</h3>
          {breakdown.length === 0 ? (
            <div className="muted" style={{ padding: '48px 0', textAlign: 'center', fontSize: 13 }}>
              Chưa có phân loại nguồn thu.
            </div>
          ) : (
            <div className="rsrc">
              {breakdown.map((b) => {
                const label =
                  b.label === 'Commission'
                    ? 'Đơn đặt vẽ'
                    : b.label === 'Auction'
                      ? 'Đấu giá'
                      : b.label;
                const pct = Math.min(100, Math.round((Math.max(0, b.netAmount) / totalSourceNet) * 100));
                return (
                  <div key={b.key} className="box">
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                      <b>{label}</b>
                      <span className="muted">{b.orderCount} đơn</span>
                    </div>
                    <div className="rv">{formatVnd(b.netAmount)}</div>
                    <div className="muted" style={{ fontSize: 12.5 }}>
                      Doanh thu gộp: {formatVnd(b.grossAmount)}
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
            <h2>Lịch sử kết toán doanh thu định kỳ</h2>
          </div>
        </div>
        {snapshots.length === 0 ? (
          <div className="empty sm">
            <b>Chưa có bản ghi kết toán nào.</b>
            <span>Các kỳ kết toán doanh thu định kỳ sẽ hiển thị tại đây.</span>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="ctable">
              <thead>
                <tr>
                  <th>Ngày kết toán</th>
                  <th>Phạm vi</th>
                  <th>Doanh thu gộp</th>
                  <th>Từ đấu giá</th>
                  <th>Từ đơn đặt vẽ</th>
                  <th>Phí sàn</th>
                  <th>Thực nhận</th>
                  <th>Số đơn</th>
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
