'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { RefreshCw } from 'lucide-react';
import { formatUniformDateTime } from '@/lib/date-utils';
import { useLanguage } from '@/context/language-context';
import { useAuthStore } from '@/store/use-auth-store';
import { auctionRiskService } from '../services/auction-risk.service';
import { auctionService } from '../services/auction.service';
import { RiskBadge, RiskScore } from './risk-badge';
import { RiskDetailDrawer } from './risk-detail-drawer';
import { RiskReviewDialog } from './risk-review-dialog';
import type {
  AuctionRiskAssessmentDto,
  RiskAlertFilters,
  RiskAlertListItemDto,
  RiskAlertPage,
} from '../types/auction-risk.types';
import type { BidDto } from '../types/auction.types';
import {
  AdminDataTable,
  AdminDataTableLabels,
  AdminTableColumn,
} from '@/features/admin/components/shared/admin-data-table';
import { StatusBadge, StatusTone } from '@/features/admin/components/shared/status-badge';

const STATUS_TABS = ['Open', 'UnderReview', 'Dismissed', 'Confirmed', 'All'] as const;
const LEVEL_TABS = ['All', 'Critical', 'High', 'Medium'] as const;
type SortOption = 'score-desc' | 'score-asc' | 'date-desc' | 'date-asc';

function formatCurrency(val: number, isVie: boolean): string {
  return `${Math.round(val).toLocaleString(isVie ? 'vi-VN' : 'en-US')} ₫`;
}

function rowStatusTone(status: string): StatusTone {
  if (status === 'Confirmed') return 'n';
  if (status === 'Dismissed') return 'g';
  if (status === 'UnderReview') return 'o';
  return 'r';
}

function rowStatusLabel(status: string, isVie: boolean): string {
  switch (status) {
    case 'Open':
      return isVie ? 'Chờ xử lý' : 'Open';
    case 'UnderReview':
      return isVie ? 'Đang xem xét' : 'Under Review';
    case 'Dismissed':
      return isVie ? 'An toàn' : 'Marked Safe';
    case 'Confirmed':
      return isVie ? 'Gian lận' : 'Fraud Confirmed';
    default:
      return status;
  }
}

function timeAgo(iso: string | null | undefined, isVie: boolean): string {
  if (!iso) return '—';
  const diffMinutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (diffMinutes < 1) return isVie ? 'vừa xong' : 'just now';
  if (diffMinutes < 60) return `${diffMinutes} ${isVie ? 'phút trước' : 'min ago'}`;
  const hours = Math.round(diffMinutes / 60);
  if (hours < 24) return `${hours} ${isVie ? 'giờ trước' : 'hr ago'}`;
  return `${Math.round(hours / 24)} ${isVie ? 'ngày trước' : 'd ago'}`;
}

export function AdminRiskQueue() {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const currentUserId = useAuthStore((state) => state.user?.id ?? null);

  const [status, setStatus] = useState<(typeof STATUS_TABS)[number]>('Open');
  const [level, setLevel] = useState<(typeof LEVEL_TABS)[number]>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('score-desc');
  const [page, setPage] = useState<RiskAlertPage>({ items: [], nextCursor: null, hasMore: false });
  const [tabCounts, setTabCounts] = useState<Record<(typeof STATUS_TABS)[number], number>>({
    Open: 0,
    UnderReview: 0,
    Dismissed: 0,
    Confirmed: 0,
    All: 0,
  });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [assessment, setAssessment] = useState<AuctionRiskAssessmentDto | null>(null);
  const [recentBids, setRecentBids] = useState<BidDto[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [claimWarning, setClaimWarning] = useState<string | null>(null);
  const [activeAuctionId, setActiveAuctionId] = useState<string | null>(null);
  const [activeAssessmentId, setActiveAssessmentId] = useState<string | null>(null);

  const [note, setNote] = useState('');
  const [reviewMode, setReviewMode] = useState<'Dismissed' | 'Confirmed' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [rescanning, setRescanning] = useState(false);
  const [claiming, setClaiming] = useState(false);

  const load = useCallback(
    async (append = false) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError(null);

      try {
        const filters: RiskAlertFilters = {
          status,
          level,
          cursor: append ? page.nextCursor : null,
          limit: 20,
        };
        const [result, allResult] = await Promise.all([
          auctionRiskService.list(filters),
          append
            ? Promise.resolve(null)
            : status === 'All'
              ? Promise.resolve(null)
              : auctionRiskService.list({ status: 'All', level, limit: 100 }).catch(() => null),
        ]);

        if (!append) {
          const sourceItems = status === 'All' ? result.items : allResult?.items;
          if (sourceItems) {
            setTabCounts({
              Open: sourceItems.filter((i) => i.status === 'Open').length,
              UnderReview: sourceItems.filter((i) => i.status === 'UnderReview').length,
              Dismissed: sourceItems.filter((i) => i.status === 'Dismissed').length,
              Confirmed: sourceItems.filter((i) => i.status === 'Confirmed').length,
              All: sourceItems.length,
            });
          }
        }

        setPage((previous) =>
          append
            ? { items: [...previous.items, ...result.items], nextCursor: result.nextCursor, hasMore: result.hasMore }
            : result,
        );
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : isVie
              ? 'Không tải được hàng chờ rủi ro.'
              : 'Failed to load fraud risk queue.',
        );
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [status, level, isVie],
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  useEffect(() => {
    const refreshIfVisible = () => {
      if (document.visibilityState === 'visible') void load(false);
    };

    const timer = window.setInterval(refreshIfVisible, 60_000);
    document.addEventListener('visibilitychange', refreshIfVisible);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshIfVisible);
    };
  }, [load]);

  const rows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? page.items.filter(
          (item) =>
            item.auctionTitle.toLowerCase().includes(q) ||
            item.auctionId.toLowerCase().includes(q) ||
            item.summary.toLowerCase().includes(q) ||
            item.riskLevelLabel.toLowerCase().includes(q),
        )
      : page.items;
    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'score-asc':
          return a.score - b.score;
        case 'date-desc':
          return new Date(b.detectedAt).getTime() - new Date(a.detectedAt).getTime();
        case 'date-asc':
          return new Date(a.detectedAt).getTime() - new Date(b.detectedAt).getTime();
        case 'score-desc':
        default:
          return b.score - a.score;
      }
    });
  }, [page.items, searchQuery, sortBy]);

  const refreshSheet = useCallback(async (auctionId: string, assessmentId: string) => {
    const [sheet, detail] = await Promise.all([
      auctionRiskService.get(auctionId, assessmentId),
      auctionService.detail(auctionId).catch(() => null),
    ]);

    setAssessment(sheet);
    setRecentBids(detail?.recentBids ?? []);
  }, []);

  const openSheet = useCallback(
    async (auctionId: string, assessmentId: string) => {
      setActiveAuctionId(auctionId);
      setActiveAssessmentId(assessmentId);
      setDrawerOpen(true);
      setDetailLoading(true);
      setDetailError(null);
      setClaimWarning(null);
      setAssessment(null);
      setRecentBids([]);

      try {
        await refreshSheet(auctionId, assessmentId);
      } catch (err) {
        setDetailError(
          err instanceof Error
            ? err.message
            : isVie
              ? 'Không tải được phiếu rủi ro.'
              : 'Failed to load risk assessment.',
        );
      } finally {
        setDetailLoading(false);
      }
    },
    [refreshSheet, isVie],
  );

  const claimSheet = useCallback(async () => {
    if (!activeAuctionId || !activeAssessmentId) return;
    setClaiming(true);
    setClaimWarning(null);
    try {
      await auctionRiskService.review(activeAuctionId, { status: 'UnderReview' });
      await refreshSheet(activeAuctionId, activeAssessmentId);
      toast.success(
        isVie
          ? 'Bạn đang xem phiếu này. Phiếu tự nhả sau 30 phút nếu chưa quyết định.'
          : 'Ticket claimed. It will auto-release after 30 minutes if undecided.',
      );
      await load(false);
    } catch (err) {
      setClaimWarning(
        err instanceof Error
          ? err.message
          : isVie
            ? 'Không nhận được phiếu này.'
            : 'Unable to claim this ticket.',
      );
    } finally {
      setClaiming(false);
    }
  }, [activeAuctionId, activeAssessmentId, refreshSheet, load, isVie]);

  const releaseSheet = useCallback(async () => {
    if (!activeAuctionId || !activeAssessmentId) return;
    setClaiming(true);
    setClaimWarning(null);
    try {
      await auctionRiskService.review(activeAuctionId, { status: 'Open' });
      await refreshSheet(activeAuctionId, activeAssessmentId);
      toast.success(isVie ? 'Đã nhả phiếu về hàng chờ.' : 'Ticket released back to queue.');
      await load(false);
    } catch (err) {
      setClaimWarning(
        err instanceof Error
          ? err.message
          : isVie
            ? 'Không nhả được phiếu.'
            : 'Unable to release ticket.',
      );
    } finally {
      setClaiming(false);
    }
  }, [activeAuctionId, activeAssessmentId, refreshSheet, load, isVie]);

  const rescan = useCallback(async () => {
    if (!activeAuctionId) return;
    setRescanning(true);
    try {
      const result = await auctionRiskService.rescan(activeAuctionId);
      toast.success(
        isVie
          ? `Đã quét lại: ${result.score.toFixed(1)}/100 · ${result.signalCount} dấu hiệu.`
          : `Rescanned: ${result.score.toFixed(1)}/100 · ${result.signalCount} signals.`,
      );
      if (activeAssessmentId) await refreshSheet(activeAuctionId, activeAssessmentId);
      await load(false);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : isVie
            ? 'Không quét lại được phiên này.'
            : 'Failed to rescan this auction.',
      );
    } finally {
      setRescanning(false);
    }
  }, [activeAuctionId, activeAssessmentId, refreshSheet, load, isVie]);

  const submitReview = useCallback(async () => {
    if (!activeAuctionId || !reviewMode) return;
    setSubmitting(true);
    try {
      await auctionRiskService.review(activeAuctionId, {
        status: reviewMode,
        note: note.trim().length > 0 ? note.trim() : undefined,
      });
      toast.success(
        reviewMode === 'Confirmed'
          ? isVie
            ? 'Đã xác nhận gian lận: phiên bị huỷ, tiền cọc đã hoàn về ví người tham gia và người bán đã được báo.'
            : 'Fraud confirmed: auction cancelled, deposits refunded, and seller notified.'
          : isVie
            ? 'Đã bỏ qua cảnh báo: phiên tiếp tục nhận đặt giá và người bán đã được báo.'
            : 'Alert dismissed: auction continues accepting bids and seller notified.',
      );
      setReviewMode(null);
      setNote('');

      if (activeAssessmentId) {
        await refreshSheet(activeAuctionId, activeAssessmentId);
      }

      await load(false);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : isVie
            ? 'Không lưu được quyết định.'
            : 'Failed to save decision.',
      );
    } finally {
      setSubmitting(false);
    }
  }, [activeAuctionId, activeAssessmentId, reviewMode, note, load, refreshSheet, isVie]);

  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const openReview = useCallback(
    (nextStatus: 'Dismissed' | 'Confirmed') => setReviewMode(nextStatus),
    [],
  );

  const tableLabels: Partial<AdminDataTableLabels> | undefined = isVie
    ? undefined
    : {
        results: 'results',
        noResults: 'No risk alerts found',
        selectedPrefix: 'Selected',
        clearSelection: 'Clear',
        loading: 'Loading...',
        prevPage: 'Previous page',
        nextPage: 'Next page',
        selectAll: 'Select all',
        selectRow: 'Select row',
        range: (from, to, total) => `${from}–${to} of ${total}`,
        page: (p, tp) => `Page ${p} / ${tp}`,
      };

  const columns: AdminTableColumn<RiskAlertListItemDto>[] = [
    {
      key: 'auction',
      label: isVie ? 'Đối tượng' : 'Target',
      render: (row) => (
        <div className="who">
          {row.thumbnailUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={row.thumbnailUrl} alt="" className="art sm" style={{ objectFit: 'cover' }} />
          ) : (
            <div className="art sm" />
          )}
          <span>
            <b>{row.auctionTitle}</b>
            <small className="muted">#AUC-{row.auctionId.slice(0, 8).toUpperCase()}</small>
          </span>
        </div>
      ),
    },
    {
      key: 'score',
      label: isVie ? 'Điểm rủi ro' : 'Risk Score',
      render: (row) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <RiskScore score={row.score} />
          <RiskBadge level={row.riskLevel} label={row.riskLevelLabel} />
        </div>
      ),
    },
    {
      key: 'summary',
      label: isVie ? 'Tín hiệu' : 'Signals',
      render: (row) => (
        <span style={{ whiteSpace: 'normal', display: 'block', maxWidth: 320 }}>
          {row.summary}
        </span>
      ),
    },
    {
      key: 'amount',
      label: isVie ? 'Số tiền liên quan' : 'Amount',
      numeric: true,
      render: (row) => <b>{formatCurrency(row.currentPrice, isVie)}</b>,
    },
    {
      key: 'detected',
      label: isVie ? 'Phát hiện' : 'Detected',
      render: (row) => (
        <span>
          <span className="muted">{formatUniformDateTime(row.detectedAt)}</span>
          <br />
          <small className="muted">{timeAgo(row.lastBidAt, isVie)}</small>
        </span>
      ),
    },
    {
      key: 'status',
      label: isVie ? 'Trạng thái' : 'Status',
      render: (row) => (
        <StatusBadge
          label={rowStatusLabel(row.status, isVie)}
          tone={rowStatusTone(row.status)}
        />
      ),
    },
  ];

  const levelLabel = (lvl: (typeof LEVEL_TABS)[number]) => {
    if (isVie) {
      if (lvl === 'All') return 'Tất cả mức';
      if (lvl === 'Critical') return 'Nghiêm trọng';
      if (lvl === 'High') return 'Cao';
      return 'Vừa';
    }
    return lvl === 'All' ? 'All levels' : lvl;
  };

  const statusTabLabel = (tab: (typeof STATUS_TABS)[number]) => {
    if (isVie) {
      if (tab === 'Open') return 'Chờ xử lý';
      if (tab === 'UnderReview') return 'Đang xem xét';
      if (tab === 'Dismissed') return 'An toàn';
      if (tab === 'Confirmed') return 'Gian lận';
      return 'Tất cả';
    }
    if (tab === 'Open') return 'Open';
    if (tab === 'UnderReview') return 'Under Review';
    if (tab === 'Dismissed') return 'Marked Safe';
    if (tab === 'Confirmed') return 'Fraud Confirmed';
    return 'All';
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <div className="seg" role="group" style={{ flexWrap: 'wrap' }}>
          {LEVEL_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              className={level === tab ? 'on' : undefined}
              onClick={() => setLevel(tab)}
            >
              {levelLabel(tab)}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <select
            className="inp"
            aria-label={isVie ? 'Sắp xếp theo' : 'Sort by'}
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            style={{ width: 'auto', minWidth: 175, height: 34, padding: '0 10px', fontSize: 12.5 }}
          >
            <option value="score-desc">
              {isVie ? 'Điểm: Cao → Thấp' : 'Score: High → Low'}
            </option>
            <option value="score-asc">
              {isVie ? 'Điểm: Thấp → Cao' : 'Score: Low → High'}
            </option>
            <option value="date-desc">
              {isVie ? 'Ngày: Mới nhất' : 'Date: Latest'}
            </option>
            <option value="date-asc">
              {isVie ? 'Ngày: Cũ nhất' : 'Date: Earliest'}
            </option>
          </select>

          <button
            type="button"
            className="btn sm"
            onClick={async () => {
              setRefreshing(true);
              await load(false);
              setRefreshing(false);
            }}
            disabled={loading || refreshing}
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
            {isVie ? 'Làm mới' : 'Refresh'}
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="box soft" style={{ color: 'var(--red)' }}>
          {error}
        </div>
      )}

      <AdminDataTable<RiskAlertListItemDto>
        title={isVie ? 'Hàng chờ rủi ro gian lận' : 'Fraud risk queue'}
        rows={rows}
        rowKey={(row) => row.assessmentId}
        columns={columns}
        totalCount={rows.length}
        tabs={STATUS_TABS.map((tab) => ({ key: tab, label: statusTabLabel(tab), count: tabCounts[tab] }))}
        activeTab={status}
        onTabChange={(key) => setStatus(key as (typeof STATUS_TABS)[number])}
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder={
          isVie ? 'Phiên, tài khoản, tín hiệu…' : 'Auction, account, signal…'
        }
        labels={tableLabels}
        page={0}
        pageSize={Math.max(rows.length, 1)}
        loading={loading}
        onRowClick={(row) => void openSheet(row.auctionId, row.assessmentId)}
        emptyTitle={
          isVie ? 'Không có phiên nào cần kiểm tra' : 'No risk alerts to review'
        }
        emptyHint={
          isVie
            ? 'Hàng chờ tự làm mới mỗi 5 phút. Bạn có thể quét lại ngay nếu vừa chốt phiên.'
            : 'The queue refreshes automatically. You can also rescan an auction directly.'
        }
      />

      {!loading && page.hasMore && (
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <button
            type="button"
            className="btn"
            disabled={loadingMore}
            onClick={() => void load(true)}
          >
            {loadingMore
              ? isVie
                ? 'Đang tải thêm…'
                : 'Loading more…'
              : isVie
                ? 'Tải thêm'
                : 'Load more'}
          </button>
        </div>
      )}

      <RiskDetailDrawer
        open={drawerOpen}
        assessment={assessment}
        loading={detailLoading}
        error={detailError}
        note={note}
        bids={recentBids}
        claimWarning={claimWarning}
        currentUserId={currentUserId}
        claiming={claiming}
        onNoteChange={setNote}
        onClose={closeDrawer}
        onReview={openReview}
        onClaim={() => void claimSheet()}
        onRelease={() => void releaseSheet()}
        onRescan={() => void rescan()}
        rescanning={rescanning}
      />

      <RiskReviewDialog
        open={reviewMode !== null}
        mode={reviewMode ?? 'Dismissed'}
        auctionTitle={assessment?.auctionTitle ?? ''}
        score={assessment?.score ?? 0}
        signalCount={assessment?.signalCount ?? 0}
        note={note}
        submitting={submitting}
        onConfirm={() => void submitReview()}
        onCancel={() => setReviewMode(null)}
      />
    </div>
  );
}
