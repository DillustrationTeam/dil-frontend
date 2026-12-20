'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChartColumn, RefreshCw, Sparkles } from 'lucide-react';
import { formatUniformDateTime } from '@/lib/date-utils';
import { useLanguage } from '@/context/language-context';
import { auctionService } from '../services/auction.service';
import type { AuctionListItemDto, PhysicalDeliveryListItemDto } from '../types/auction.types';
import {
  AUCTION_STATUS_QUERY,
  buildSellerStatistics,
  type SellerAuctionStatistics,
} from '../utils/auction-statistics';
import { buildAdminAuctionHealth, type AdminAuctionHealth } from '../utils/admin-auction-health';
import type { MonthlyNoBidPoint } from '../utils/admin-auction-health';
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

/** 20 trang × 100 phiên = 2000 phiên; chặn vòng lặp vô hạn nếu API trả cursor lỗi. */
const MAX_PAGES = 20;
const STATS_KEYS = AUCTION_STATUS_QUERY;
/** Cache kết quả AI theo ngày (localStorage) — mỗi ngày chỉ gọi API AI 1 lần. */
const AI_CACHE_PREFIX = 'admin-auction-ai-summary:';

function todayAiCacheKey() {
  const d = new Date();
  return `${AI_CACHE_PREFIX}${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

type AiCacheEntry = { summary?: string | null; error?: string | null; generatedAt?: string | null };

/** Đọc bản tóm tắt AI đã lưu của ngày hôm nay; null nếu chưa có hoặc cache hỏng. */
function readAiCache(): AiCacheEntry | null {
  try {
    const raw = localStorage.getItem(todayAiCacheKey());
    return raw ? (JSON.parse(raw) as AiCacheEntry) : null;
  } catch {
    return null;
  }
}

/** Gói số liệu thành văn bản gọn để gửi cho AI tóm tắt/nhận xét. */
function buildStatsText(stats: SellerAuctionStatistics, health: AdminAuctionHealth) {
  const lines: string[] = [];
  lines.push(
    `Tổng số phiên: ${stats.total} (đang diễn ra ${stats.activeCount}, sắp diễn ra ${stats.upcomingCount}, đã kết thúc ${stats.endedCount})`,
  );
  lines.push(
    `Phiên bán được: ${stats.soldCount}/${stats.endedCount} (tỉ lệ bán được ${Math.round(stats.sellThroughRate * 100)}%)`,
  );
  lines.push(
    `Tổng giá trị chốt: ${formatVnd(stats.totalFinalValue)}; trung bình ${formatVnd(stats.avgFinalPrice)}; cao nhất ${formatVnd(stats.maxFinalPrice)}`,
  );
  lines.push(
    `Lượt đặt giá: ${stats.totalBids} (TB ${stats.avgBidsPerAuction.toFixed(1)}/phiên); lượt theo dõi: ${stats.totalWatches} (TB ${stats.avgWatchesPerAuction.toFixed(1)}/phiên); phiên có bản vật lý: ${stats.physicalCount}`,
  );
  lines.push(
    `Phiên không có lượt đấu: ${health.noBidTotal} — ${health.noBidEnded} phiên ế đã kết thúc (${Math.round(health.noBidEndedPct * 100)}% phiên kết thúc), ${health.noBidOpen} đang/sắp mở chưa có bid; ${health.zeroWatch} phiên không có lượt theo dõi; ${health.endingSoonNoBid} phiên sắp hết hạn <24h chưa có bid`,
  );
  lines.push(`Phiên bị huỷ: ${health.cancelledCount}; hết hạn thanh toán: ${health.expiredCount}`);
  lines.push(
    `Khiếu nại: ${health.disputedAuctions} phiên đang tranh chấp; ${health.disputedDeliveries}/${health.deliveryTotal} đơn giao hàng đang khiếu nại; ký quỹ đóng băng ${formatVnd(health.frozenEscrowAmount)}; đã phân xử ${health.resolvedDisputes} (bác khiếu nại ${health.disputeOutcomes.release}, hoàn tiền ${health.disputeOutcomes.refund}, đóng hồ sơ ${health.disputeOutcomes.paidOut})`,
  );
  if (health.deliveryStatusCounts.length > 0) {
    lines.push(
      `Đơn giao hàng theo trạng thái: ${health.deliveryStatusCounts.map((d) => `${d.label}: ${d.count}`).join('; ')}`,
    );
  }
  const monthly = health.monthlyNoBid.filter((m) => m.ended > 0);
  if (monthly.length > 0) {
    lines.push(
      `Theo tháng (kết thúc / không lượt đấu): ${monthly.map((m) => `${m.label}: ${m.ended}/${m.noBid}`).join('; ')}`,
    );
  }
  if (stats.styles.length > 0) {
    lines.push(
      `Phong cách nhiều phiên: ${stats.styles.map((s) => `${s.style} ${s.count} phiên (${s.sold} bán)`).join('; ')}`,
    );
  }
  return lines.join('\n');
}

const GRID_STATS: React.CSSProperties = {
  display: 'grid',
  gap: 10,
  gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
};

const GRID_CHARTS: React.CSSProperties = {
  display: 'grid',
  gap: 12,
  gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))',
};

export function AdminAuctionOverviewStats() {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [auctions, setAuctions] = useState<AuctionListItemDto[]>([]);
  const [deliveries, setDeliveries] = useState<PhysicalDeliveryListItemDto[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const all: AuctionListItemDto[] = [];
      let cursor: string | undefined;
      for (let page = 0; page < MAX_PAGES; page += 1) {
        const res = await auctionService.list({ status: STATS_KEYS, sort: 'newest' }, cursor, undefined, 100);
        all.push(...res.items);
        if (!res.nextCursor) break;
        cursor = res.nextCursor ?? undefined;
      }
      const deliveryList = await auctionService.getPhysicalDeliveries().catch(() => []);
      setAuctions(all);
      setDeliveries(deliveryList ?? []);
    } catch {
      // lỗi tải thống kê không chặn danh sách phiên bên dưới
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const stats = useMemo(() => buildSellerStatistics(auctions), [auctions]);
  const health = useMemo(() => buildAdminAuctionHealth(auctions, deliveries), [auctions, deliveries]);
  const statsText = useMemo(() => buildStatsText(stats, health), [stats, health]);

  // ---- AI tóm tắt & nhận xét: gọi tối đa 1 lần/ngày (cache localStorage theo ngày) ----
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiGeneratedAt, setAiGeneratedAt] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const aiAttemptedRef = useRef(false);

  const requestAiSummary = useCallback(
    async (force?: boolean) => {
      const cacheKey = todayAiCacheKey();
      if (!force) {
        const cached = readAiCache();
        if (cached) {
          setAiSummary(cached.summary ?? null);
          setAiError(cached.error ?? null);
          setAiGeneratedAt(cached.generatedAt ?? null);
          return;
        }
      }
      setAiLoading(true);
      setAiError(null);
      try {
        const res = await auctionService.summarizeAdminAuctionStats(statsText);
        setAiSummary(res.summary);
        setAiGeneratedAt(res.generatedAt);
        try {
          localStorage.setItem(
            cacheKey,
            JSON.stringify({ summary: res.summary, error: null, generatedAt: res.generatedAt }),
          );
        } catch {
          // localStorage đầy/bị chặn — bỏ qua
        }
      } catch (err) {
        // Không lưu lỗi vào cache: lần mở trang sau sẽ tự thử lại thay vì khoá cả ngày.
        const message =
          err instanceof Error && err.message
            ? err.message
            : isVie
              ? 'AI tạm thời không khả dụng, thử lại sau nhé.'
              : 'AI summary is temporarily unavailable. Please try again later.';
        setAiError(message);
      } finally {
        setAiLoading(false);
      }
    },
    [statsText],
  );

  // Nạp bản tóm tắt đã lưu của hôm nay ngay khi mở trang — hiện liền, không chờ số liệu, không gọi lại AI trong ngày.
  useEffect(() => {
    const cached = readAiCache();
    if (!cached) return;
    setAiSummary(cached.summary ?? null);
    setAiError(cached.error ?? null);
    setAiGeneratedAt(cached.generatedAt ?? null);
  }, []);

  // Chưa có cache hôm nay → chỉ gọi AI đúng 1 lần sau khi số liệu tải xong.
  useEffect(() => {
    if (loading || aiAttemptedRef.current || auctions.length === 0) return;
    aiAttemptedRef.current = true;
    void requestAiSummary(false);
  }, [loading, auctions.length, requestAiSummary]);

  return (
    <section
      className="card panel"
      style={{ marginBottom: 16 }}
      aria-label={isVie ? 'Thống kê toàn bộ phiên đấu giá' : 'System-wide auction statistics'}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span
            style={{
              display: 'flex',
              width: 34,
              height: 34,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 10,
              background: 'var(--accent-soft, #FDF3F1)',
              color: 'var(--accent)',
            }}
          >
            <ChartColumn size={17} />
          </span>
          <span>
            <b style={{ display: 'block', fontSize: 15, color: 'var(--ink)' }}>
              {isVie ? 'Thống kê toàn hệ thống' : 'System-wide Statistics'}
            </b>
            <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>
              {isVie
                ? `${stats.total} phiên (mọi trạng thái) · ${stats.soldCount} phiên bán được`
                : `${stats.total} auctions (all statuses) · ${stats.soldCount} sold`}
            </span>
          </span>
        </div>
        <button type="button" className="btn sm" onClick={() => void load()} disabled={loading}>
          <RefreshCw size={13} />{' '}
          {loading ? (isVie ? 'Đang tải…' : 'Loading…') : isVie ? 'Làm mới thống kê' : 'Refresh stats'}
        </button>
      </div>

      {loading ? (
        <p style={{ padding: '32px 0', textAlign: 'center', fontSize: 13, color: 'var(--muted)' }}>
          {isVie ? 'Đang tổng hợp số liệu…' : 'Aggregating statistics…'}
        </p>
      ) : (
        <div style={{ display: 'grid', gap: 14, marginTop: 14 }}>
          <div
            style={{
              border: '1px solid var(--line)',
              borderLeft: '3px solid var(--accent)',
              borderRadius: 10,
              padding: '12px 14px',
              background: '#fff',
            }}
          >
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <b
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 13.5,
                  color: 'var(--ink)',
                }}
              >
                <Sparkles size={14} style={{ color: 'var(--accent)' }} />{' '}
                {isVie ? 'AI tóm tắt & nhận xét' : 'AI Summary & Insights'}
              </b>
              <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                {aiLoading
                  ? isVie
                    ? 'Đang phân tích…'
                    : 'Analyzing…'
                  : aiGeneratedAt
                    ? isVie
                      ? `Tạo lúc ${formatUniformDateTime(aiGeneratedAt)} · 1 lần/ngày`
                      : `Generated at ${formatUniformDateTime(aiGeneratedAt)} · once/day`
                    : aiError
                      ? isVie
                        ? 'Chưa có tóm tắt'
                        : 'No summary yet'
                      : ''}
              </span>
            </div>
            {aiError ? (
              <div style={{ marginTop: 6, fontSize: 12.5, color: '#A8321C' }}>
                {aiError}{' '}
                <button
                  type="button"
                  onClick={() => void requestAiSummary(true)}
                  disabled={aiLoading}
                  style={{
                    border: 0,
                    background: 'none',
                    padding: 0,
                    color: 'var(--accent)',
                    textDecoration: 'underline',
                    cursor: 'pointer',
                    fontSize: 12.5,
                  }}
                >
                  {isVie ? 'Thử lại' : 'Try again'}
                </button>
              </div>
            ) : aiSummary ? (
              <MarkdownLite text={aiSummary} />
            ) : (
              <p style={{ margin: '6px 0 0', fontSize: 12.5, color: 'var(--muted)' }}>
                {isVie ? 'Đang chờ AI phân tích số liệu…' : 'Waiting for AI to analyze metrics…'}
              </p>
            )}
          </div>

          <div style={GRID_STATS}>
            <StatCard
              label={isVie ? 'Tổng số phiên' : 'Total Auctions'}
              value={isVie ? `${stats.total} phiên` : `${stats.total}`}
              sub={
                isVie
                  ? `${stats.activeCount} đang diễn ra · ${stats.upcomingCount} sắp diễn ra · ${stats.endedCount} đã kết thúc · ${stats.physicalCount} có bản vật lý`
                  : `${stats.activeCount} active · ${stats.upcomingCount} upcoming · ${stats.endedCount} ended · ${stats.physicalCount} physical`
              }
            />
            <StatCard
              label={isVie ? 'Tổng giá trị chốt' : 'Total Settled Value'}
              value={formatVnd(stats.totalFinalValue)}
              sub={
                isVie
                  ? `${stats.soldCount} phiên bán được · TB ${formatVnd(stats.avgFinalPrice)}${
                      stats.maxFinalPrice > 0 ? ` · cao nhất ${formatVnd(stats.maxFinalPrice)}` : ''
                    }`
                  : `${stats.soldCount} sold · avg ${formatVnd(stats.avgFinalPrice)}${
                      stats.maxFinalPrice > 0 ? ` · max ${formatVnd(stats.maxFinalPrice)}` : ''
                    }`
              }
            />
            <StatCard
              label={isVie ? 'Tỉ lệ bán được' : 'Sell-through Rate'}
              value={`${Math.round(stats.sellThroughRate * 100)}%`}
              sub={
                isVie
                  ? `${stats.soldCount}/${stats.endedCount} phiên đã kết thúc`
                  : `${stats.soldCount}/${stats.endedCount} ended auctions`
              }
            />
            <StatCard
              label={isVie ? 'Lượt đặt giá · theo dõi' : 'Bids · Watches'}
              value={`${stats.totalBids.toLocaleString(isVie ? 'vi-VN' : 'en-US')} · ${stats.totalWatches.toLocaleString(isVie ? 'vi-VN' : 'en-US')}`}
              sub={
                isVie
                  ? `TB ${stats.avgBidsPerAuction.toFixed(1)} lượt đặt giá & ${stats.avgWatchesPerAuction.toFixed(1)} theo dõi/phiên`
                  : `Avg ${stats.avgBidsPerAuction.toFixed(1)} bids & ${stats.avgWatchesPerAuction.toFixed(1)} watches/auction`
              }
            />
          </div>

          <div style={GRID_STATS}>
            <StatCard
              label={isVie ? 'Phiên không có lượt đấu' : 'No-bid Auctions'}
              value={isVie ? `${health.noBidTotal} phiên` : `${health.noBidTotal}`}
              sub={
                isVie
                  ? `${health.noBidEnded} phiên ế đã kết thúc (${Math.round(health.noBidEndedPct * 100)}%) · ${health.noBidOpen} đang mở · ${health.zeroWatch} phiên 0 theo dõi`
                  : `${health.noBidEnded} ended unsold (${Math.round(health.noBidEndedPct * 100)}%) · ${health.noBidOpen} open · ${health.zeroWatch} with 0 watches`
              }
              tone={health.noBidTotal > 0 ? 'warn' : 'plain'}
            />
            <StatCard
              label={isVie ? 'Sắp hết hạn < 24h chưa có bid' : 'Ending < 24h (No Bids)'}
              value={isVie ? `${health.endingSoonNoBid} phiên` : `${health.endingSoonNoBid}`}
              sub={isVie ? 'Đang diễn ra, chưa có lượt đặt giá' : 'Currently active with no bids yet'}
              tone={health.endingSoonNoBid > 0 ? 'warn' : 'plain'}
            />
            <StatCard
              label={isVie ? 'Khiếu nại' : 'Disputes'}
              value={
                isVie
                  ? `${health.disputedAuctions} phiên · ${health.disputedDeliveries} đơn`
                  : `${health.disputedAuctions} auctions · ${health.disputedDeliveries} deliveries`
              }
              sub={
                isVie
                  ? `Ký quỹ đóng băng ${formatVnd(health.frozenEscrowAmount)} · ${health.resolvedDisputes} đã phân xử`
                  : `Frozen escrow ${formatVnd(health.frozenEscrowAmount)} · ${health.resolvedDisputes} resolved`
              }
              tone={health.disputedAuctions + health.disputedDeliveries > 0 ? 'danger' : 'plain'}
            />
            <StatCard
              label={isVie ? 'Huỷ / hết hạn thanh toán' : 'Cancelled / Payment Expired'}
              value={`${health.cancelledCount} / ${health.expiredCount}`}
              sub={isVie ? 'Bị huỷ bởi người bán / Quá hạn thanh toán' : 'Cancelled by seller / Payment overdue'}
              tone="plain"
            />
          </div>

          <div style={GRID_CHARTS}>
            <ChartBox
              title={isVie ? 'Doanh thu theo tháng' : 'Monthly Revenue'}
              hint={isVie ? '12 tháng · tổng giá chốt' : '12 months · total settled value'}
            >
              <MonthlyRevenueChart points={stats.monthly} />
            </ChartBox>
            <ChartBox title={isVie ? 'Phân bố theo trạng thái' : 'Status Distribution'}>
              <StatusDonutChart slices={stats.byStatus} />
            </ChartBox>
          </div>

          <div style={GRID_CHARTS}>
            <ChartBox
              title={isVie ? 'Số phiên theo tháng' : 'Monthly Auctions'}
              hint={isVie ? 'Mở mới · kết thúc · bán được' : 'Created · ended · sold'}
            >
              <MonthlySessionsChart points={stats.monthly} />
            </ChartBox>
            <ChartBox
              title={isVie ? 'Phiên không có lượt đấu theo tháng' : 'Monthly No-bid Auctions'}
              hint={isVie ? 'Trên tổng phiên kết thúc' : 'Out of total ended auctions'}
            >
              <MonthlyNoBidChart points={health.monthlyNoBid} isVie={isVie} />
            </ChartBox>
          </div>

          <div style={GRID_CHARTS}>
            <ChartBox title={isVie ? 'Tỉ lệ bán được theo tháng' : 'Monthly Sell-through Rate'}>
              <MonthlySellThroughChart points={stats.monthly} />
            </ChartBox>
            <ChartBox title={isVie ? 'Lượt đặt giá theo tháng' : 'Monthly Bids'}>
              <MonthlyBidsChart points={stats.monthly} />
            </ChartBox>
          </div>

          <div style={GRID_CHARTS}>
            <ChartBox
              title={isVie ? 'Phân bố giá chốt' : 'Settled Price Distribution'}
              hint={isVie ? 'Chỉ tính phiên đã có giá chốt' : 'Settled auctions only'}
            >
              <PriceDistributionChart buckets={stats.priceBuckets} />
            </ChartBox>
            <ChartBox
              title={isVie ? 'Phân bố theo phong cách' : 'Style Distribution'}
              hint={isVie ? '6 phong cách nhiều phiên nhất' : 'Top 6 styles by auction count'}
            >
              <StyleBreakdownBars styles={stats.styles} />
            </ChartBox>
          </div>

          <div style={GRID_CHARTS}>
            <ChartBox
              title={isVie ? 'Đơn giao hàng theo trạng thái' : 'Deliveries by Status'}
              hint={isVie ? `${health.deliveryTotal} đơn có giao tranh vật lý` : `${health.deliveryTotal} physical delivery orders`}
            >
              <CountBars
                rows={health.deliveryStatusCounts.map((d) => ({
                  label: isVie
                    ? d.label
                    : d.status === 'AwaitingShipment'
                      ? 'Awaiting shipment'
                      : d.status === 'InTransit'
                        ? 'In transit'
                        : d.status === 'Delivered'
                          ? 'Delivered'
                          : d.status === 'Disputed'
                            ? 'Disputed'
                            : d.status === 'Resolved'
                              ? 'Dispute closed'
                              : d.status === 'Cancelled'
                                ? 'Cancelled'
                                : d.label,
                  count: d.count,
                  color: d.color,
                }))}
                emptyText={isVie ? 'Chưa có đơn giao hàng nào.' : 'No delivery orders yet.'}
              />
            </ChartBox>
            <ChartBox
              title={isVie ? 'Kết quả phân xử khiếu nại' : 'Dispute Arbitration Outcomes'}
              hint={isVie ? `${health.resolvedDisputes} khiếu nại đã phân xử` : `${health.resolvedDisputes} disputes resolved`}
            >
              <CountBars
                rows={[
                  {
                    label: isVie
                      ? 'Bác khiếu nại — giải ngân cho người bán'
                      : 'Dispute dismissed — released to seller',
                    count: health.disputeOutcomes.release,
                    color: '#2F6B63',
                  },
                  {
                    label: isVie
                      ? 'Chấp nhận khiếu nại — hoàn tiền người mua'
                      : 'Dispute upheld — refunded to buyer',
                    count: health.disputeOutcomes.refund,
                    color: '#A8321C',
                  },
                  {
                    label: isVie
                      ? 'Đóng hồ sơ — không hoàn tiền (đã giải ngân)'
                      : 'Case closed — no refund (already released)',
                    count: health.disputeOutcomes.paidOut,
                    color: '#8A6A1F',
                  },
                ]}
                emptyText={isVie ? 'Chưa có khiếu nại nào được phân xử.' : 'No resolved disputes yet.'}
              />
            </ChartBox>
          </div>

          <div style={GRID_CHARTS}>
            <ChartBox
              title={isVie ? 'Phiên được đặt giá nhiều nhất' : 'Most-bid Auctions'}
              hint={isVie ? 'Bấm để mở chi tiết phiên' : 'Click to open auction details'}
            >
              <TopAuctionsBars auctions={stats.topByBids} metric="bids" />
            </ChartBox>
            <ChartBox
              title={isVie ? 'Phiên được theo dõi nhiều nhất' : 'Most-watched Auctions'}
              hint={isVie ? 'Bấm để mở chi tiết phiên' : 'Click to open auction details'}
            >
              <TopAuctionsBars auctions={stats.topByWatches} metric="watches" />
            </ChartBox>
          </div>
        </div>
      )}
    </section>
  );
}

function StatCard({
  label,
  value,
  sub,
  tone = 'plain',
}: {
  label: string;
  value: React.ReactNode;
  sub: React.ReactNode;
  tone?: 'plain' | 'warn' | 'danger';
}) {
  const valueColor = tone === 'danger' ? '#A8321C' : tone === 'warn' ? '#8A6A1F' : 'var(--ink)';
  return (
    <div style={{ border: '1px solid var(--line)', borderRadius: 10, padding: '11px 13px', background: '#fff' }}>
      <div style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.3 }}>{label}</div>
      <div style={{ marginTop: 4, fontSize: 19, fontWeight: 600, color: valueColor, lineHeight: 1.2 }}>{value}</div>
      <div style={{ marginTop: 3, fontSize: 11.5, color: 'var(--muted)', lineHeight: 1.4 }}>{sub}</div>
    </div>
  );
}

function ChartBox({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div style={{ border: '1px solid var(--line)', borderRadius: 10, padding: '12px 14px', background: '#fff' }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          gap: 8,
          marginBottom: 4,
        }}
      >
        <b style={{ fontSize: 13.5, color: 'var(--ink)' }}>{title}</b>
        {hint ? <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>{hint}</span> : null}
      </div>
      {children}
    </div>
  );
}

/** Cột nhóm theo tháng: tổng phiên kết thúc vs số phiên không có lượt đấu. */
function MonthlyNoBidChart({ points, isVie }: { points: MonthlyNoBidPoint[]; isVie: boolean }) {
  if (points.every((p) => p.ended === 0)) {
    return (
      <p style={{ padding: '40px 0', textAlign: 'center', fontSize: 13, color: 'var(--muted)' }}>
        {isVie ? 'Chưa có phiên nào kết thúc trong 12 tháng gần nhất.' : 'No ended auctions in the last 12 months.'}
      </p>
    );
  }
  const W = 720;
  const H = 220;
  const PAD = { top: 14, right: 16, bottom: 34, left: 36 };
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const maxValue = Math.max(1, ...points.map((p) => p.ended));
  const step = innerW / points.length;
  const groupW = step * 0.72;
  const barW = Math.max(4, groupW / 2 - 2);
  const baseline = PAD.top + innerH;
  const labelStep = Math.max(1, Math.ceil(points.length / 8));
  const series: { key: 'ended' | 'noBid'; label: string; color: string }[] = [
    { key: 'ended', label: isVie ? 'Kết thúc' : 'Ended', color: '#98A2B3' },
    { key: 'noBid', label: isVie ? 'Không có lượt đấu' : 'No bids', color: '#A8321C' },
  ];

  return (
    <div>
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={isVie ? 'Biểu đồ số phiên không có lượt đấu theo tháng' : 'Monthly no-bid auctions chart'}
          className="h-[220px] w-full min-w-[520px]"
        >
          {[0, 0.5, 1].map((ratio) => {
            const y = PAD.top + innerH - ratio * innerH;
            return (
              <g key={ratio}>
                <line
                  x1={PAD.left}
                  y1={y}
                  x2={W - PAD.right}
                  y2={y}
                  stroke="#EDE4D6"
                  strokeDasharray={ratio === 0 ? undefined : '3 4'}
                />
                <text x={PAD.left - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#746A5F">
                  {Math.round(maxValue * ratio)}
                </text>
              </g>
            );
          })}
          {points.map((point, index) => {
            const groupX = PAD.left + index * step + (step - groupW) / 2;
            return (
              <g key={point.key}>
                {series.map((s, si) => {
                  const value = point[s.key];
                  if (value <= 0) return null;
                  const h = (value / maxValue) * innerH;
                  return (
                    <rect
                      key={s.key}
                      x={groupX + si * (barW + 2)}
                      y={baseline - h}
                      width={barW}
                      height={h}
                      rx={3}
                      fill={s.color}
                      opacity={0.9}
                    >
                      <title>{`${point.label} · ${s.label}: ${value} ${isVie ? 'phiên' : 'auctions'}`}</title>
                    </rect>
                  );
                })}
                {index % labelStep === 0 && (
                  <text x={groupX + groupW / 2} y={baseline + 16} textAnchor="middle" fontSize="11" fill="#746A5F">
                    {point.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-2 pt-1 text-[12px] text-[#746A5F]">
        {series.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Danh sách thanh ngang đơn giản: nhãn · thanh · số lượng. */
function CountBars({
  rows,
  emptyText,
}: {
  rows: { label: string; count: number; color: string }[];
  emptyText: string;
}) {
  const total = rows.reduce((sum, r) => sum + r.count, 0);
  if (rows.length === 0 || total === 0) {
    return (
      <p style={{ padding: '24px 0', textAlign: 'center', fontSize: 13, color: 'var(--muted)' }}>{emptyText}</p>
    );
  }
  const maxCount = Math.max(1, ...rows.map((r) => r.count));
  return (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
      {rows.map((row) => {
        const pct = Math.max(4, Math.round((row.count / maxCount) * 100));
        return (
          <li key={row.label} className="flex items-center gap-3 px-1 py-2">
            <span className="w-[46%] min-w-0 truncate text-[13px] font-medium text-[#241F1A]" title={row.label}>
              {row.label}
            </span>
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-[#F0E7D8]">
              <span className="block h-full rounded-full" style={{ width: `${pct}%`, background: row.color }} />
            </span>
            <span className="w-16 text-right text-[13px] font-semibold tabular-nums text-[#241F1A]">
              {row.count}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** In đậm `**...**`, nghiêng `*...*` và code `` `...` `` đơn giản — không dùng innerHTML nên an toàn. */
function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) parts.push(text.slice(lastIndex, match.index));
    const token = match[0];
    if (token.startsWith('**')) {
      parts.push(
        <strong key={key++} style={{ fontWeight: 600, color: 'var(--ink)' }}>
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('*') && token.length > 2) {
      parts.push(
        <em key={key++} style={{ fontStyle: 'italic', color: 'var(--ink)' }}>
          {token.slice(1, -1)}
        </em>,
      );
    } else {
      parts.push(
        <code key={key++} style={{ background: '#F0E7D8', padding: '0 4px', borderRadius: 4, fontSize: 12 }}>
          {token.slice(1, -1)}
        </code>,
      );
    }
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < text.length) parts.push(text.slice(lastIndex));
  return parts;
}

/** Render Markdown tối giản (đoạn văn, tiêu đề #, gạch đầu dòng -, danh sách số) cho output AI. */
function MarkdownLite({ text }: { text: string }) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let bullets: string[] = [];

  const flushBullets = () => {
    if (bullets.length === 0) return;
    blocks.push(
      <ul
        key={`ul-${blocks.length}`}
        style={{ margin: '4px 0', paddingLeft: 18, listStyle: 'disc', display: 'grid', gap: 3 }}
      >
        {bullets.map((b, i) => (
          <li key={i} style={{ fontSize: 13, lineHeight: 1.5, color: '#241F1A' }}>
            {renderInlineMarkdown(b)}
          </li>
        ))}
      </ul>,
    );
    bullets = [];
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      flushBullets();
      continue;
    }
    const bullet = line.match(/^[-*•]\s+(.*)$/);
    if (bullet) {
      bullets.push(bullet[1]);
      continue;
    }
    flushBullets();

    const heading = line.match(/^#{1,4}\s+(.*)$/);
    if (heading) {
      blocks.push(
        <div key={blocks.length} style={{ marginTop: 6, fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>
          {renderInlineMarkdown(heading[1])}
        </div>,
      );
      continue;
    }

    const ordered = line.match(/^\d+[.)]\s+(.*)$/);
    if (ordered) {
      blocks.push(
        <div
          key={blocks.length}
          style={{ fontSize: 13, lineHeight: 1.55, paddingLeft: 4, color: '#241F1A' }}
        >
          {renderInlineMarkdown(ordered[1])}
        </div>,
      );
      continue;
    }

    blocks.push(
      <p key={blocks.length} style={{ margin: '4px 0 0', fontSize: 13, lineHeight: 1.55, color: '#241F1A' }}>
        {renderInlineMarkdown(line)}
      </p>,
    );
  }
  flushBullets();

  return <div>{blocks}</div>;
}
