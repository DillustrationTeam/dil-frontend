'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  ChartColumn,
  Eye,
  Gavel,
  Package,
  RefreshCw,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { formatUniformDateTime } from '@/lib/date-utils';
import { useAuthStore } from '@/store/use-auth-store';
import { auctionService, auctionError } from '../services/auction.service';
import type { AuctionListItemDto } from '../types/auction.types';
import {
  AUCTION_STATUS_QUERY,
  buildSellerStatistics,
  statusLabel,
} from '../utils/auction-statistics';
import {
  MonthlyBidsChart,
  MonthlyRevenueChart,
  MonthlySessionsChart,
  MonthlySellThroughChart,
  PriceDistributionChart,
  StatusDonutChart,
  StyleBreakdownBars,
  TopAuctionsBars,
  formatVnd,
} from './auction-stat-charts';

type SortKey = 'recent' | 'price' | 'bids' | 'watches';

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'recent', label: 'Kết thúc gần đây' },
  { value: 'price', label: 'Giá chốt cao nhất' },
  { value: 'bids', label: 'Nhiều lượt đặt giá' },
  { value: 'watches', label: 'Nhiều lượt theo dõi' },
];

const PAGE_SIZE = 10;
/** 20 trang × 100 phiên = 2000 phiên; chặn vòng lặp vô hạn nếu API trả cursor lỗi. */
const MAX_PAGES = 20;

const PANEL_TITLE_STYLE: React.CSSProperties = {
  margin: 0,
  fontSize: 15,
  fontWeight: 600,
  color: 'var(--ink)',
};

function statusTone(status: string): string {
  switch (status) {
    case 'Active':
    case 'Completed':
    case 'Settled':
      return 'g';
    case 'Scheduled':
    case 'InTransit':
      return 'b';
    case 'Ended':
    case 'AwaitingPhysical':
      return 'o';
    case 'Disputed':
    case 'Expired':
      return 'r';
    default:
      return 'n';
  }
}

/** Khung panel + tiêu đề + trạng thái đang tải dùng chung cho các biểu đồ. */
function ChartPanel({
  title,
  hint,
  loading,
  children,
}: {
  title: string;
  hint?: string;
  loading: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="card panel">
      <div className="sechd">
        <h2 style={PANEL_TITLE_STYLE}>{title}</h2>
        {hint ? (
          <span className="muted" style={{ fontSize: 12.5 }}>
            {hint}
          </span>
        ) : null}
      </div>
      {loading ? (
        <p className="muted" style={{ padding: '48px 0', textAlign: 'center', fontSize: 13 }}>
          Đang tổng hợp số liệu…
        </p>
      ) : (
        children
      )}
    </section>
  );
}

/**
 * SCR — Thống kê tổng hợp các phiên đấu giá người dùng đã tạo (vai trò người bán).
 *
 * Trang chỉ hiển thị số liệu TỔNG (KPI + biểu đồ trên toàn bộ phiên đã tạo);
 * danh sách phiên ở cuối là lối đi sang trang chi tiết từng phiên (`/auctions/[id]`).
 *
 * Nguồn dữ liệu: GET /auctions?sellerId=…&status=… (lấy mọi trạng thái, nối cursor
 * tới hết). Chưa có endpoint thống kê riêng cho người bán nên số liệu gộp ở client.
 */
export function AuctionStatisticsScreen() {
  const hasHydrated = useAuthStore((s) => s.hasHydrated);
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const accessToken = useAuthStore((s) => s.accessToken);

  const [auctions, setAuctions] = useState<AuctionListItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortBy, setSortBy] = useState<SortKey>('recent');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const loadStatistics = useCallback(async () => {
    if (!userId || !accessToken) return;
    setLoading(true);
    try {
      const all: AuctionListItemDto[] = [];
      let cursor: string | undefined;
      for (let page = 0; page < MAX_PAGES; page += 1) {
        const res = await auctionService.list(
          { sellerId: userId, status: AUCTION_STATUS_QUERY, sort: 'newest' },
          cursor,
          undefined,
          100,
        );
        all.push(...res.items);
        if (!res.nextCursor) break;
        cursor = res.nextCursor;
      }
      setAuctions(all);
    } catch (err) {
      toast.error(auctionError(err) || 'Không tải được thống kê phiên đấu giá.');
    } finally {
      setLoading(false);
    }
  }, [userId, accessToken]);

  useEffect(() => {
    if (hasHydrated) void loadStatistics();
  }, [hasHydrated, loadStatistics]);

  const stats = useMemo(() => buildSellerStatistics(auctions), [auctions]);

  const sorted = useMemo(() => {
    const list = [...auctions];
    if (sortBy === 'price') {
      list.sort(
        (a, b) => (b.finalPrice ?? b.currentPrice) - (a.finalPrice ?? a.currentPrice),
      );
    } else if (sortBy === 'bids') {
      list.sort((a, b) => (b.bidCount ?? 0) - (a.bidCount ?? 0));
    } else if (sortBy === 'watches') {
      list.sort((a, b) => (b.watchCount ?? 0) - (a.watchCount ?? 0));
    } else {
      list.sort((a, b) => new Date(b.endAt).getTime() - new Date(a.endAt).getTime());
    }
    return list;
  }, [auctions, sortBy]);

  const visible = sorted.slice(0, visibleCount);
  const physicalPct = stats.total > 0 ? Math.round((stats.physicalCount / stats.total) * 100) : 0;

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Thống kê phiên đấu giá đã tạo</h1>
          <p className="desc">
            Số liệu tổng hợp trên toàn bộ phiên bạn đã tạo — doanh thu, nhịp mở/kết thúc phiên
            theo tháng, tỉ lệ bán được, phân bố giá chốt, lượt đặt giá và lượt theo dõi. Chọn
            một phiên trong danh sách bên dưới để xem chi tiết riêng của phiên đó.
          </p>
        </div>
        <div className="tools">
          <Link className="btn" href="/my-auctions">
            <ArrowLeft className="ico" /> Phiên đấu giá của tôi
          </Link>
          <button
            type="button"
            className="btn sm icon"
            onClick={() => void loadStatistics()}
            disabled={loading}
            aria-label="Tải lại thống kê"
            title="Tải lại thống kê"
          >
            <RefreshCw className={`ico${loading ? ' animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="stats" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))' }}>
        <div className="card stat">
          <div className="l" style={{ justifyContent: 'space-between' }}>
            Tổng số phiên <ChartColumn className="ico" />
          </div>
          <div className="v">{loading ? '—' : `${stats.total} phiên`}</div>
          <div className="s">
            {stats.activeCount} đang diễn ra · {stats.upcomingCount} sắp diễn ra ·{' '}
            {stats.endedCount} đã kết thúc
          </div>
        </div>

        <div className="card stat">
          <div className="l" style={{ justifyContent: 'space-between' }}>
            Tổng giá trị chốt <TrendingUp className="ico" />
          </div>
          <div className="v">{loading ? '—' : formatVnd(stats.totalFinalValue)}</div>
          <div className="s">{stats.soldCount} phiên bán được</div>
        </div>

        <div className="card stat">
          <div className="l" style={{ justifyContent: 'space-between' }}>
            Giá chốt trung bình <Trophy className="ico" />
          </div>
          <div className="v">{loading ? '—' : formatVnd(stats.avgFinalPrice)}</div>
          <div className="s">
            {stats.maxFinalPrice > 0
              ? `Cao nhất ${formatVnd(stats.maxFinalPrice)}`
              : 'Chưa có phiên nào chốt giá'}
          </div>
        </div>

        <div className="card stat">
          <div className="l" style={{ justifyContent: 'space-between' }}>
            Tỉ lệ bán được <TrendingUp className="ico" />
          </div>
          <div className="v">{loading ? '—' : `${Math.round(stats.sellThroughRate * 100)}%`}</div>
          <div className="s">
            {stats.soldCount}/{stats.endedCount} phiên đã kết thúc
          </div>
        </div>

        <div className="card stat">
          <div className="l" style={{ justifyContent: 'space-between' }}>
            Tổng lượt đặt giá <Gavel className="ico" />
          </div>
          <div className="v">{loading ? '—' : stats.totalBids.toLocaleString('vi-VN')}</div>
          <div className="s">
            Trung bình {stats.avgBidsPerAuction.toFixed(1)} lượt/phiên
          </div>
        </div>

        <div className="card stat">
          <div className="l" style={{ justifyContent: 'space-between' }}>
            Tổng lượt theo dõi <Eye className="ico" />
          </div>
          <div className="v">{loading ? '—' : stats.totalWatches.toLocaleString('vi-VN')}</div>
          <div className="s">
            Trung bình {stats.avgWatchesPerAuction.toFixed(1)} lượt/phiên
          </div>
        </div>

        <div className="card stat">
          <div className="l" style={{ justifyContent: 'space-between' }}>
            Phiên có bản vật lý <Package className="ico" />
          </div>
          <div className="v">{loading ? '—' : `${stats.physicalCount} phiên`}</div>
          <div className="s">{physicalPct}% tổng số phiên đã tạo</div>
        </div>
      </div>

      <div className="cols2">
        <ChartPanel
          title="Doanh thu theo tháng"
          hint="12 tháng gần nhất · tổng giá chốt"
          loading={loading}
        >
          <MonthlyRevenueChart points={stats.monthly} />
        </ChartPanel>

        <ChartPanel title="Phân bố theo trạng thái" loading={loading}>
          <StatusDonutChart slices={stats.byStatus} />
        </ChartPanel>
      </div>

      <ChartPanel
        title="Số phiên theo tháng"
        hint="Mở mới (theo ngày bắt đầu) · Kết thúc · Bán được (theo ngày kết thúc)"
        loading={loading}
      >
        <MonthlySessionsChart points={stats.monthly} />
      </ChartPanel>

      <ChartPanel
        title="Tỉ lệ bán được theo tháng"
        hint="Số phiên bán được / số phiên kết thúc trong tháng"
        loading={loading}
      >
        <MonthlySellThroughChart points={stats.monthly} />
      </ChartPanel>

      <ChartPanel
        title="Phân bố giá chốt theo khoảng giá"
        hint="Chỉ tính các phiên đã có giá chốt"
        loading={loading}
      >
        <PriceDistributionChart buckets={stats.priceBuckets} />
      </ChartPanel>

      <ChartPanel
        title="Lượt đặt giá theo tháng"
        hint="Tổng lượt đặt giá của các phiên kết thúc trong tháng"
        loading={loading}
      >
        <MonthlyBidsChart points={stats.monthly} />
      </ChartPanel>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartPanel
          title="Phiên được đặt giá nhiều nhất"
          hint="Bấm một dòng để mở chi tiết phiên"
          loading={loading}
        >
          <TopAuctionsBars auctions={stats.topByBids} metric="bids" />
        </ChartPanel>

        <ChartPanel
          title="Phiên được theo dõi nhiều nhất"
          hint="Bấm một dòng để mở chi tiết phiên"
          loading={loading}
        >
          <TopAuctionsBars auctions={stats.topByWatches} metric="watches" />
        </ChartPanel>
      </div>

      <ChartPanel
        title="Phân bố theo phong cách tác phẩm"
        hint="6 phong cách nhiều phiên nhất"
        loading={loading}
      >
        <StyleBreakdownBars styles={stats.styles} />
      </ChartPanel>

      <section className="card tcard">
        <div className="thead">
          <div className="r">
            <h2>
              Danh sách phiên đã tạo <span>{auctions.length}</span>
            </h2>
          </div>
          <div className="tools">
            <select
              className="inp"
              style={{ width: 210 }}
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as SortKey);
                setVisibleCount(PAGE_SIZE);
              }}
              aria-label="Sắp xếp danh sách phiên"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="empty sm">
            <b>Đang tải phiên đấu giá…</b>
          </div>
        ) : visible.length === 0 ? (
          <div className="empty">
            <b>Bạn chưa tạo phiên đấu giá nào</b>
            <div className="eb">
              <Link className="btn primary" href="/auctions/create">
                Tạo phiên đấu giá đầu tiên
              </Link>
            </div>
          </div>
        ) : (
          <div className="tscroll">
            <table>
              <thead>
                <tr>
                  <th>Tác phẩm</th>
                  <th>Trạng thái</th>
                  <th className="num">Giá chốt / hiện tại</th>
                  <th className="num">Lượt đặt giá</th>
                  <th className="num">Lượt theo dõi</th>
                  <th>Kết thúc</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {visible.map((a) => {
                  const finalPrice = a.finalPrice ?? 0;
                  return (
                    <tr key={a.auctionId}>
                      <td>
                        <b>{a.artwork?.artworkTitle || 'Phiên đấu giá'}</b>
                        <div className="muted mono" style={{ fontSize: 12 }}>
                          #{a.auctionId.slice(0, 8).toUpperCase()}
                        </div>
                      </td>
                      <td>
                        <span className={`st ${statusTone(a.auctionStatus)}`}>
                          {statusLabel(a.auctionStatus)}
                        </span>
                      </td>
                      <td className="num" style={{ fontWeight: 600 }}>
                        {finalPrice > 0 ? formatVnd(finalPrice) : formatVnd(a.currentPrice)}
                        {finalPrice > 0 && (
                          <div className="muted" style={{ fontSize: 11.5, fontWeight: 400 }}>
                            Giá chốt
                          </div>
                        )}
                      </td>
                      <td className="num">{a.bidCount ?? 0}</td>
                      <td className="num">{a.watchCount ?? 0}</td>
                      <td>{formatUniformDateTime(a.endAt)}</td>
                      <td className="num">
                        <Link className="btn sm" href={`/auctions/${a.auctionId}`}>
                          Chi tiết
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!loading && visible.length < sorted.length && (
          <div className="flex justify-center py-4">
            <button
              type="button"
              className="btn sm"
              onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
            >
              Xem thêm {Math.min(PAGE_SIZE, sorted.length - visible.length)} phiên
            </button>
          </div>
        )}
      </section>
    </>
  );
}
