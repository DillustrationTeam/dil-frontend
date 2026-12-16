'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { RefreshCw } from 'lucide-react';
import { formatUniformDateTime } from '@/lib/date-utils';
import { useLanguage } from '@/context/language-context';
import { useAuthStore } from '@/store/use-auth-store';
import { auctionRiskService } from '../services/auction-risk.service';
import { auctionService } from '../services/auction.service';
import { formatVnd } from './auction-card';
import { RiskBadge, RiskScore } from './risk-badge';
import { RiskDetailDrawer } from './risk-detail-drawer';
import { RiskReviewDialog } from './risk-review-dialog';
import type {
  AuctionRiskAssessmentDto,
  RiskAlertFilters,
  RiskAlertListItemDto,
  RiskAlertPage,
} from '../types/auction-risk.types';
import { riskStatusLabels } from '../types/auction-risk.types';
import type { BidDto } from '../types/auction.types';
import { AdminDataTable, AdminTableColumn } from '@/features/admin/components/shared/admin-data-table';
import { StatusBadge, StatusTone } from '@/features/admin/components/shared/status-badge';

/**
 * Hàng chờ rủi ro của AI Bid Fraud Detection.
 *
 * 4 trạng thái: Chờ xem (hàng chờ làm việc, gồm cả phiếu đang có người nhận), Đã bỏ qua,
 * Đã xác nhận, Tất cả.
 *
 * "Nhận phiếu" là thao tác TƯỜNG MINH trong phiếu, không tự động khi mở: nếu tự động thì bấm
 * "Nhả phiếu" xong mở lại là nhận lại ngay, người dùng thấy banner y như chưa nhả.
 */
const STATUS_TABS = [
  { key: 'Open', label: 'Chờ xem' },
  { key: 'Dismissed', label: 'Đã bỏ qua' },
  { key: 'Confirmed', label: 'Đã xác nhận' },
  { key: 'All', label: 'Tất cả' },
] as const;

const LEVEL_TABS = [
  { key: 'All', label: 'Tất cả mức' },
  { key: 'Critical', label: 'Nghiêm trọng' },
  { key: 'High', label: 'Cao' },
  { key: 'Medium', label: 'Vừa' },
] as const;

function rowStatusTone(status: string): StatusTone {
  if (status === 'Confirmed') return 'r';
  if (status === 'Dismissed') return 'n';
  if (status === 'UnderReview') return 'o';
  return 'b';
}

function timeAgo(iso: string | null | undefined, t: (s: string) => string): string {
  if (!iso) return '—';
  const diffMinutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (diffMinutes < 1) return t('vừa xong');
  if (diffMinutes < 60) return `${diffMinutes} ${t('phút trước')}`;
  const hours = Math.round(diffMinutes / 60);
  if (hours < 24) return `${hours} ${t('giờ trước')}`;
  return `${Math.round(hours / 24)} ${t('ngày trước')}`;
}

export function AdminRiskQueue() {
  const { t } = useLanguage();
  const currentUserId = useAuthStore((state) => state.user?.id ?? null);

  const [status, setStatus] = useState<(typeof STATUS_TABS)[number]['key']>('Open');
  const [level, setLevel] = useState<(typeof LEVEL_TABS)[number]['key']>('All');
  const [sortDesc, setSortDesc] = useState(true);
  const [page, setPage] = useState<RiskAlertPage>({ items: [], nextCursor: null, hasMore: false });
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
        const result = await auctionRiskService.list(filters);

        setPage((previous) =>
          append
            ? { items: [...previous.items, ...result.items], nextCursor: result.nextCursor, hasMore: result.hasMore }
            : result,
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : t('Không tải được hàng chờ rủi ro.'));
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    // page.nextCursor chỉ dùng cho nhánh append; bỏ khỏi dependency để tránh vòng tải lại.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [status, level, t],
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  // Bộ phát hiện ghi nền, nên hàng chờ tự làm mới thay vì bắt người dùng bấm refresh.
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

  const rows = useMemo(
    () => [...page.items].sort((a, b) => (sortDesc ? b.score - a.score : a.score - b.score)),
    [page.items, sortDesc],
  );

  /** Đọc lại phiếu + dấu vết bid tại chỗ (không đóng drawer). */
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
        setDetailError(err instanceof Error ? err.message : t('Không tải được phiếu rủi ro.'));
      } finally {
        setDetailLoading(false);
      }
    },
    [refreshSheet, t],
  );

  /** Nhận phiếu: tường minh, chỉ khi chưa có ai giữ. */
  const claimSheet = useCallback(async () => {
    if (!activeAuctionId || !activeAssessmentId) return;
    setClaiming(true);
    setClaimWarning(null);
    try {
      await auctionRiskService.review(activeAuctionId, { status: 'UnderReview' });
      await refreshSheet(activeAuctionId, activeAssessmentId);
      toast.success(t('Bạn đang xem phiếu này. Phiếu tự nhả sau 30 phút nếu chưa quyết định.'));
      await load(false);
    } catch (err) {
      setClaimWarning(err instanceof Error ? err.message : t('Không nhận được phiếu này.'));
    } finally {
      setClaiming(false);
    }
  }, [activeAuctionId, activeAssessmentId, refreshSheet, load, t]);

  /** Nhả phiếu: cập nhật tại chỗ để thấy banner biến mất, không đóng drawer. */
  const releaseSheet = useCallback(async () => {
    if (!activeAuctionId || !activeAssessmentId) return;
    setClaiming(true);
    setClaimWarning(null);
    try {
      await auctionRiskService.review(activeAuctionId, { status: 'Open' });
      await refreshSheet(activeAuctionId, activeAssessmentId);
      toast.success(t('Đã nhả phiếu về hàng chờ.'));
      await load(false);
    } catch (err) {
      setClaimWarning(err instanceof Error ? err.message : t('Không nhả được phiếu.'));
    } finally {
      setClaiming(false);
    }
  }, [activeAuctionId, activeAssessmentId, refreshSheet, load, t]);

  const rescan = useCallback(async () => {
    if (!activeAuctionId) return;
    setRescanning(true);
    try {
      const result = await auctionRiskService.rescan(activeAuctionId);
      toast.success(t(`Đã quét lại: ${result.score.toFixed(1)}/100 · ${result.signalCount} dấu hiệu.`));
      if (activeAssessmentId) await refreshSheet(activeAuctionId, activeAssessmentId);
      await load(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('Không quét lại được phiên này.'));
    } finally {
      setRescanning(false);
    }
  }, [activeAuctionId, activeAssessmentId, refreshSheet, load, t]);

  const submitReview = useCallback(async () => {
    if (!activeAuctionId || !reviewMode) return;
    setSubmitting(true);
    try {
      await auctionRiskService.review(activeAuctionId, {
        status: reviewMode,
        note: note.trim().length > 0 ? note.trim() : undefined,
      });
      toast.success(
        t(
          reviewMode === 'Confirmed'
            ? 'Đã xác nhận gian lận: phiên bị huỷ, tiền cọc đã hoàn về ví người tham gia và người bán đã được báo.'
            : 'Đã bỏ qua cảnh báo: phiên tiếp tục nhận đặt giá và người bán đã được báo.',
        ),
      );
      setReviewMode(null);
      setNote('');

      // Giữ drawer mở và đọc lại phiếu: kiểm duyệt viên phải thấy NGAY hệ quả (phiên đã huỷ,
      // cọc đã hoàn) thay vì chỉ một toast rồi drawer tự đóng — trước đây đóng luôn nên không ai
      // đọc được dòng hệ quả của quyết định.
      if (activeAssessmentId) {
        await refreshSheet(activeAuctionId, activeAssessmentId);
      }

      await load(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('Không lưu được quyết định.'));
    } finally {
      setSubmitting(false);
    }
  }, [activeAuctionId, activeAssessmentId, reviewMode, note, load, refreshSheet, t]);

  // Identity ổn định: drawer giữ các handler này trong effect; arrow inline sẽ làm effect chạy lại.
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const openReview = useCallback(
    (nextStatus: 'Dismissed' | 'Confirmed') => setReviewMode(nextStatus),
    [],
  );

  const columns: AdminTableColumn<RiskAlertListItemDto>[] = [
    {
      key: 'score',
      label: t('Điểm'),
      render: (row) => (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <RiskScore score={row.score} />
          <RiskBadge level={row.riskLevel} label={row.riskLevelLabel} />
          {row.status !== 'Open' && <StatusBadge label={t(riskStatusLabels[row.status] ?? row.status)} tone={rowStatusTone(row.status)} />}
        </div>
      ),
    },
    {
      key: 'auction',
      label: t('Phiên'),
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
            <small className="mono">{formatVnd(row.currentPrice)}</small>
          </span>
        </div>
      ),
    },
    { key: 'summary', label: t('Dấu hiệu'), render: (row) => <span className="muted">{row.summary}</span> },
    { key: 'lastBid', label: t('Bid cuối'), render: (row) => <span className="muted">{timeAgo(row.lastBidAt, t)}</span> },
    { key: 'detected', label: t('Phát hiện'), render: (row) => <span className="muted mono">{formatUniformDateTime(row.detectedAt)}</span> },
    {
      key: 'actions',
      label: t('Thao tác'),
      numeric: true,
      render: (row) => (
        <button type="button" className="btn sm" onClick={() => void openSheet(row.auctionId, row.assessmentId)}>
          {t('Xem phiếu')}
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="seg" role="group" style={{ flexWrap: 'wrap' }}>
        {STATUS_TABS.map((tab) => (
          <button key={tab.key} type="button" className={status === tab.key ? 'on' : undefined} onClick={() => setStatus(tab.key)}>
            {t(tab.label)}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
        <div className="seg" role="group" style={{ flexWrap: 'wrap' }}>
          {LEVEL_TABS.map((tab) => (
            <button key={tab.key} type="button" className={level === tab.key ? 'on' : undefined} onClick={() => setLevel(tab.key)}>
              {t(tab.label)}
            </button>
          ))}
        </div>

        <button type="button" className="btn sm" onClick={() => setSortDesc((previous) => !previous)}>
          {t(sortDesc ? 'Điểm cao → thấp' : 'Điểm thấp → cao')}
        </button>

        <button
          type="button"
          className="iconbtn"
          onClick={async () => {
            setRefreshing(true);
            await load(false);
            setRefreshing(false);
          }}
          disabled={loading || refreshing}
          aria-label={t('Quét lại hàng chờ')}
          title={t('Quét lại hàng chờ')}
        >
          <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
        </button>
      </div>

      {error && (
        <div role="alert" className="box soft" style={{ color: 'var(--red)' }}>
          {error}
        </div>
      )}

      <AdminDataTable<RiskAlertListItemDto>
        title={t('Hàng chờ rủi ro')}
        rows={rows}
        rowKey={(row) => row.assessmentId}
        columns={columns}
        totalCount={rows.length}
        page={0}
        pageSize={Math.max(rows.length, 1)}
        loading={loading}
        onRowClick={(row) => void openSheet(row.auctionId, row.assessmentId)}
        emptyTitle={t('Không có phiên nào cần kiểm tra')}
        emptyHint={t('Hàng chờ tự làm mới mỗi 5 phút. Bạn có thể quét lại ngay nếu vừa chốt phiên.')}
      />

      {!loading && page.hasMore && (
        <div className="flex justify-center">
          <button type="button" className="btn" disabled={loadingMore} onClick={() => void load(true)}>
            {t(loadingMore ? 'Đang tải thêm…' : 'Tải thêm')}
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
        onCancel={() => setReviewMode(null)}
        onConfirm={() => void submitReview()}
      />
    </div>
  );
}
