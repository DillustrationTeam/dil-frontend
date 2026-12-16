'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { formatUniformDateTime } from '@/lib/date-utils';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  FileCheck2,
  FolderKanban,
  Gavel,
  HelpCircle,
  Layers,
  Maximize2,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { useLanguage } from '@/context/language-context';
import { parseNoteWithAttachments } from '@/features/art-trade/utils/trade-attachment.utils';
import { tradeOperationsService } from '../../services/trade-operations.service';
import {
  AdminTradeListMeta,
  TradeDisputeDto,
  TradeDisputeResolutionType,
} from '../../types/trade-operations.types';
import { ArtTradeDto, TradeStatus } from '@/types/art-trade.types';
import {
  AdminDataTable,
  AdminDataTableLabels,
  AdminTableColumn,
} from '@/features/admin/components/shared/admin-data-table';
import { AdminDrawer, AdminDrawerAction } from '@/features/admin/components/shared/admin-drawer';
import { AdminModal } from '@/features/admin/components/shared/admin-modal';
import { StatusBadge, StatusTone } from '@/features/admin/components/shared/status-badge';

const TRADE_STATUS_LABELS: Record<TradeStatus, { labelVi: string; labelEn: string; color: string; border: string }> = {
  Proposed: {
    labelVi: 'Chờ chấp nhận',
    labelEn: 'Proposed',
    color: 'bg-[#8A6A1F]/10 text-[#8A6A1F]',
    border: 'border-[#8A6A1F]/40',
  },
  Accepted: {
    labelVi: 'Đang vẽ (Accepted)',
    labelEn: 'In Progress',
    color: 'bg-[#2C6A86]/10 text-[#2C6A86]',
    border: 'border-[#2C6A86]/40',
  },
  BothSubmitted: {
    labelVi: 'Đã nộp cả 2 bên',
    labelEn: 'Both Submitted',
    color: 'bg-[#5F3F86]/10 text-[#5F3F86]',
    border: 'border-[#5F3F86]/40',
  },
  Completed: {
    labelVi: 'Hoàn tất thành công',
    labelEn: 'Completed',
    color: 'bg-[#2F6B63]/10 text-[#2F6B63]',
    border: 'border-[#2F6B63]/40',
  },
  Rejected: {
    labelVi: 'Từ chối',
    labelEn: 'Rejected',
    color: 'bg-[#E5D8C2] text-[#746A5F]',
    border: 'border-[#221E1A]/12',
  },
  Cancelled: {
    labelVi: 'Đã hủy',
    labelEn: 'Cancelled',
    color: 'bg-[#A8321C]/10 text-[#A8321C]',
    border: 'border-[#A8321C]/40',
  },
  Disputed: {
    labelVi: 'Đang tranh chấp',
    labelEn: 'Disputed',
    color: 'bg-[#A8321C]/20 text-[#A8321C] animate-pulse',
    border: 'border-[#A8321C]/40',
  },
};

function formatDate(iso?: string | null, _isEng = false) {
  if (!iso) return '—';
  return formatUniformDateTime(iso, { fallback: iso });
}

const DISPUTE_CATEGORY_CONFIG: Record<
  string,
  { labelVi: string; labelEn: string; color: string; border: string }
> = {
  AiArt: {
    labelVi: 'Tranh tạo bằng AI',
    labelEn: 'AI-Generated Artwork',
    color: 'bg-[#5F3F86]/15 text-[#5F3F86]',
    border: 'border-[#5F3F86]/40',
  },
  Plagiarism: {
    labelVi: 'Đạo nhái / Sao chép',
    labelEn: 'Plagiarism / Art Theft',
    color: 'bg-[#A8321C]/15 text-[#A8321C]',
    border: 'border-[#A8321C]/40',
  },
  AgreementBreach: {
    labelVi: 'Sai lệch yêu cầu / OC',
    labelEn: 'Character / Prompt Mismatch',
    color: 'bg-[#8A6A1F]/15 text-[#8A6A1F]',
    border: 'border-[#8A6A1F]/40',
  },
  DeadlineMissed: {
    labelVi: 'Quá hạn / Không bàn giao',
    labelEn: 'Missed Deadline / Ghosting',
    color: 'bg-[#8A6A1F]/15 text-[#8A6A1F]',
    border: 'border-[#8A6A1F]/40',
  },
  TosViolation: {
    labelVi: 'Vi phạm chính sách nền tảng',
    labelEn: 'TOS / Policy Violation',
    color: 'bg-[#A8321C]/20 text-[#A8321C]',
    border: 'border-[#A8321C]/40',
  },
  Other: {
    labelVi: 'Lý do vi phạm khác',
    labelEn: 'Other Trade Violation',
    color: 'bg-[#E5D8C2] text-[#746A5F]',
    border: 'border-[#221E1A]/12',
  },
};

function getCategoryInfo(category?: string | null, reason?: string | null, isEng = false) {
  const normalize = (val?: string | null): string | undefined => {
    if (!val) return undefined;
    const clean = val.trim().replace(/[\s_-]+/g, '').toLowerCase();
    const map: Record<string, string> = {
      aiart: 'AiArt',
      plagiarism: 'Plagiarism',
      agreementbreach: 'AgreementBreach',
      deadlinemissed: 'DeadlineMissed',
      tosviolation: 'TosViolation',
      other: 'Other',
    };
    return map[clean];
  };

  let catKey = normalize(category);

  if (!catKey) {
    if (category) {
      const upper = category.trim().toUpperCase();
      const found = Object.entries(DISPUTE_CATEGORY_CONFIG).find(
        ([k, v]) =>
          k.toUpperCase() === upper ||
          v.labelEn.toUpperCase().includes(upper) ||
          v.labelVi.toUpperCase().includes(upper)
      );
      if (found) catKey = found[0];
    } else if (reason && reason.startsWith('[')) {
      const inside = reason.substring(1, reason.indexOf(']'));
      catKey = normalize(inside);
      if (!catKey) {
        const upperInside = inside.toUpperCase();
        const found = Object.entries(DISPUTE_CATEGORY_CONFIG).find(
          ([k, v]) =>
            k.toUpperCase() === upperInside ||
            v.labelEn.toUpperCase().includes(upperInside) ||
            v.labelVi.toUpperCase().includes(upperInside)
        );
        if (found) catKey = found[0];
      }
    }
  }

  const conf = (catKey && DISPUTE_CATEGORY_CONFIG[catKey]) || {
    labelVi: category || (isEng ? 'Uncategorized' : 'Chưa phân loại'),
    labelEn: category || (isEng ? 'Uncategorized' : 'Chưa phân loại'),
    color: 'bg-[#E5D8C2] text-[#746A5F]',
    border: 'border-[#221E1A]/12',
  };

  return {
    key: catKey || 'Other',
    label: isEng ? conf.labelEn : conf.labelVi,
    color: conf.color,
    border: conf.border,
  };
}

export function TradeOperationsConsole() {
  const { lang } = useLanguage();
  const isEng = lang === 'ENG';

  const [activeTab, setActiveTab] = useState<'trades' | 'disputes'>('trades');

  // Trade management state
  const [trades, setTrades] = useState<ArtTradeDto[]>([]);
  const [tradeMeta, setTradeMeta] = useState<AdminTradeListMeta>({
    page: 1,
    pageSize: 10,
    totalCount: 0,
    totalPages: 1,
    activeCount: 0,
    completedCount: 0,
    disputedCount: 0,
    cancelledCount: 0,
  });
  const [tradeFilter, setTradeFilter] = useState<string>('ALL');
  const [tradeSearch, setTradeSearch] = useState('');
  const [tradeLoading, setTradeLoading] = useState(true);
  const [extraTradeCounts, setExtraTradeCounts] = useState<{ Proposed?: number; BothSubmitted?: number }>({});

  // Dispute resolution state
  const [disputes, setDisputes] = useState<TradeDisputeDto[]>([]);
  const [disputeMeta, setDisputeMeta] = useState({
    page: 1,
    pageSize: 10,
    totalCount: 0,
    totalPages: 1,
  });
  const [disputeFilter, setDisputeFilter] = useState<string>('ALL');
  const [disputeCategoryFilter, setDisputeCategoryFilter] = useState<string>('ALL');
  const [disputeSearch, setDisputeSearch] = useState('');
  const [disputeLoading, setDisputeLoading] = useState(false);

  // Modals state
  const [inspectingTrade, setInspectingTrade] = useState<ArtTradeDto | null>(null);
  const [cancellingTrade, setCancellingTrade] = useState<ArtTradeDto | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [isViolation, setIsViolation] = useState(false);
  const [violatorSide, setViolatorSide] = useState<'initiator' | 'receiver' | 'none'>('none');
  const [cancellingSubmitting, setCancellingSubmitting] = useState(false);

  // Arbitration Modal state
  const [inspectedDispute, setInspectedDispute] = useState<TradeDisputeDto | null>(null);
  const [arbitratingDispute, setArbitratingDispute] = useState<TradeDisputeDto | null>(null);
  const [resolutionChoice, setResolutionChoice] = useState<TradeDisputeResolutionType>('MutualCancel');
  const [adminNote, setAdminNote] = useState('');
  const [arbitratingSubmitting, setArbitratingSubmitting] = useState(false);

  // Image Lightbox
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  // Fetch Trades
  const fetchTrades = async (page = 1) => {
    try {
      setTradeLoading(true);
      const [res, proposedRes, bothRes] = await Promise.all([
        tradeOperationsService.getTrades({
          status: tradeFilter,
          search: tradeSearch,
          page,
          pageSize: 10,
        }),
        tradeOperationsService
          .getTrades({ status: 'Proposed', search: tradeSearch, page: 1, pageSize: 1 })
          .catch(() => null),
        tradeOperationsService
          .getTrades({ status: 'BothSubmitted', search: tradeSearch, page: 1, pageSize: 1 })
          .catch(() => null),
      ]);
      setTrades(res.items);
      setTradeMeta(res.meta);
      setExtraTradeCounts({
        Proposed: proposedRes?.meta.totalCount,
        BothSubmitted: bothRes?.meta.totalCount,
      });
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : isEng ? 'Failed to load trades.' : 'Không tải được danh sách giao dịch.');
    } finally {
      setTradeLoading(false);
    }
  };

  // Fetch Disputes
  const fetchDisputes = async (page = 1) => {
    try {
      setDisputeLoading(true);
      const res = await tradeOperationsService.getDisputes({
        status: disputeFilter,
        category: disputeCategoryFilter,
        page,
        pageSize: 10,
      });
      setDisputes(res.items);
      setDisputeMeta(res.meta);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : isEng ? 'Failed to load disputes.' : 'Không tải được danh sách khiếu nại.');
    } finally {
      setDisputeLoading(false);
    }
  };

  const handleNavigateToArbitrate = async (trade: ArtTradeDto) => {
    setInspectingTrade(null);
    setActiveTab('disputes');
    let list = disputes;
    if (list.length === 0) {
      try {
        setDisputeLoading(true);
        const res = await tradeOperationsService.getDisputes({
          status: disputeFilter,
          category: disputeCategoryFilter,
          page: 1,
          pageSize: 50,
        });
        list = res.items;
        setDisputes(res.items);
        setDisputeMeta(res.meta);
      } catch {
        // Fallback: fetchDisputes effect will still run on tab switch
      } finally {
        setDisputeLoading(false);
      }
    }
    const matching =
      list.find((d) => d.artTradeId === trade.id && d.status === 'Pending') ??
      list.find((d) => d.artTradeId === trade.id);
    if (matching) {
      setInspectedDispute(matching);
      setArbitratingDispute(matching);
      setResolutionChoice('MutualCancel');
      setAdminNote('');
    }
  };

  useEffect(() => {
    if (activeTab === 'trades') {
      fetchTrades(1);
    } else {
      fetchDisputes(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, tradeFilter, disputeFilter, disputeCategoryFilter]);

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success(isEng ? 'Copied to clipboard!' : 'Đã sao chép mã!');
  };

  // Force cancel trade submit
  const handleForceCancelSubmit = async () => {
    if (!cancellingTrade) return;
    if (!cancelReason.trim()) {
      toast.error(isEng ? 'Please enter the cancellation reason.' : 'Vui lòng nhập lý do hủy giao dịch.');
      return;
    }

    try {
      setCancellingSubmitting(true);
      const violatorUserId =
        isViolation && violatorSide !== 'none'
          ? violatorSide === 'initiator'
            ? cancellingTrade.initiator.id
            : cancellingTrade.receiver.id
          : undefined;

      await tradeOperationsService.forceCancelTrade(cancellingTrade.id, {
        reason: cancelReason.trim(),
        isViolation,
        violatorUserId,
      });

      toast.success(isEng ? 'Force cancelled trade successfully.' : 'Đã can thiệp hủy giao dịch thành công.');
      setCancellingTrade(null);
      setCancelReason('');
      setIsViolation(false);
      setViolatorSide('none');
      fetchTrades(tradeMeta.page);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : isEng ? 'Error cancelling trade.' : 'Lỗi khi hủy giao dịch.');
    } finally {
      setCancellingSubmitting(false);
    }
  };

  // Resolve dispute submit
  const handleResolveDisputeSubmit = async () => {
    if (!arbitratingDispute) return;
    if (!adminNote.trim()) {
      toast.error(isEng ? 'Please enter the administrator verdict note.' : 'Vui lòng nhập ghi chú phán quyết của Quản trị viên.');
      return;
    }

    try {
      setArbitratingSubmitting(true);
      await tradeOperationsService.resolveDispute(arbitratingDispute.id, {
        resolution: resolutionChoice,
        adminNote: adminNote.trim(),
      });

      toast.success(isEng ? 'Dispute resolution verdict issued successfully.' : 'Đã ban hành phán quyết tranh chấp thành công.');
      setArbitratingDispute(null);
      setAdminNote('');
      fetchDisputes(disputeMeta.page);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : isEng ? 'Error arbitrating dispute.' : 'Lỗi khi phân xử tranh chấp.');
    } finally {
      setArbitratingSubmitting(false);
    }
  };

  const tradeColumns: AdminTableColumn<ArtTradeDto>[] = [
    {
      key: 'info',
      label: isEng ? 'Trade Info' : 'Thông tin trao đổi',
      render: (item) => (
        <span>
          <b>{item.title}</b>
          <br />
          <small className="muted">
            #TRD-{item.id.substring(0, 8).toUpperCase()}{' '}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleCopy(item.id);
              }}
              title={isEng ? 'Copy ID' : 'Sao chép ID'}
            >
              <Copy size={11} style={{ display: 'inline' }} />
            </button>
          </small>
        </span>
      ),
    },
    {
      key: 'sideA',
      label: isEng ? 'Side A (Initiator)' : 'Side A (Khởi tạo)',
      render: (item) => (
        <div className="who">
          {item.initiatorPreviewUrl ? (
            <div className="art sm" style={{ position: 'relative', cursor: 'pointer' }} onClick={() => setLightboxUrl(item.initiatorPreviewUrl || null)}>
              <Image src={item.initiatorPreviewUrl} alt="Side A Art" fill unoptimized className="object-cover" />
            </div>
          ) : (
            <div className="art sm" style={{ display: 'grid', placeItems: 'center', fontSize: 9 }}>
              {isEng ? 'N/A' : 'Chưa nộp'}
            </div>
          )}
          <span>
            <b>{item.initiator?.fullName || (isEng ? 'Artist A' : 'Nghệ sĩ A')}</b>
            <small>
              {item.initiatorSubmittedAt ? (isEng ? 'Submitted' : 'Đã nộp') : isEng ? 'Pending' : 'Chờ nộp'}
              {item.isInitiatorConfirmed ? ` · ${isEng ? 'Confirmed' : 'Đã duyệt'}` : ''}
            </small>
          </span>
        </div>
      ),
    },
    {
      key: 'sideB',
      label: isEng ? 'Side B (Partner)' : 'Side B (Đối tác)',
      render: (item) => (
        <div className="who">
          {item.receiverPreviewUrl ? (
            <div className="art sm" style={{ position: 'relative', cursor: 'pointer' }} onClick={() => setLightboxUrl(item.receiverPreviewUrl || null)}>
              <Image src={item.receiverPreviewUrl} alt="Side B Art" fill unoptimized className="object-cover" />
            </div>
          ) : (
            <div className="art sm" style={{ display: 'grid', placeItems: 'center', fontSize: 9 }}>
              {isEng ? 'N/A' : 'Chưa nộp'}
            </div>
          )}
          <span>
            <b>{item.receiver?.fullName || (isEng ? 'Artist B' : 'Nghệ sĩ B')}</b>
            <small>
              {item.receiverSubmittedAt ? (isEng ? 'Submitted' : 'Đã nộp') : isEng ? 'Pending' : 'Chờ nộp'}
              {item.isReceiverConfirmed ? ` · ${isEng ? 'Confirmed' : 'Đã duyệt'}` : ''}
            </small>
          </span>
        </div>
      ),
    },
    {
      key: 'status',
      label: isEng ? 'Status' : 'Trạng thái',
      render: (item) => {
        const st = TRADE_STATUS_LABELS[item.status];
        const tone: StatusTone =
          item.status === 'Completed' ? 'g' : item.status === 'Disputed' ? 'r' : item.status === 'Cancelled' || item.status === 'Rejected' ? 'n' : 'o';
        return <StatusBadge label={st ? (isEng ? st.labelEn : st.labelVi) : item.status} tone={tone} />;
      },
    },
    {
      key: 'timeline',
      label: isEng ? 'Deadlines & Timeline' : 'Hạn nộp & Thời gian',
      render: (item) => (
        <span className="muted" style={{ fontSize: 12 }}>
          {isEng ? 'Created: ' : 'Tạo: '}
          {formatDate(item.createdAt, isEng)}
          {item.submissionDeadlineAt ? (
            <>
              <br />
              {isEng ? 'Deadline: ' : 'Hạn nộp: '}
              {formatDate(item.submissionDeadlineAt, isEng)}
            </>
          ) : null}
        </span>
      ),
    },
  ];

  return (
    <div className="wrap">
      <div className="head">
        <div>
          <div className="crumb">{isEng ? 'Transactions' : 'Giao dịch'}</div>
          <h1>{isEng ? 'Art Trades' : 'Đổi tranh'}</h1>
        </div>
        <div className="tools">
          {activeTab === 'disputes' && (
            <select
              value={disputeCategoryFilter}
              onChange={(e) => setDisputeCategoryFilter(e.target.value)}
              className="inp"
              aria-label={isEng ? 'Violation category' : 'Phân loại vi phạm'}
              style={{ width: 'auto', height: 36 }}
            >
              <option value="ALL">{isEng ? 'All Violation Categories' : 'Tất cả phân loại vi phạm'}</option>
              <option value="AiArt">{isEng ? 'AI-Generated Artwork' : 'Tranh tạo bằng AI'}</option>
              <option value="Plagiarism">{isEng ? 'Plagiarism / Art Theft' : 'Đạo nhái / Sao chép'}</option>
              <option value="AgreementBreach">{isEng ? 'Character / Prompt Mismatch' : 'Sai lệch yêu cầu / OC'}</option>
              <option value="DeadlineMissed">{isEng ? 'Missed Deadline / Ghosting' : 'Quá hạn / Không bàn giao'}</option>
              <option value="TosViolation">{isEng ? 'TOS / Policy Violation' : 'Vi phạm chính sách nền tảng'}</option>
              <option value="Other">{isEng ? 'Other Trade Violation' : 'Lý do vi phạm khác'}</option>
            </select>
          )}
          <button
            type="button"
            className="btn"
            onClick={() => void (activeTab === 'trades' ? fetchTrades(tradeMeta.page) : fetchDisputes(disputeMeta.page))}
            disabled={tradeLoading || disputeLoading}
          >
            <RefreshCw size={14} className={tradeLoading || disputeLoading ? 'animate-spin' : ''} />
            {isEng ? 'Refresh' : 'Làm mới'}
          </button>
        </div>
      </div>

      <div className="seg" role="group" style={{ marginBottom: 16 }}>
        <button type="button" className={activeTab === 'trades' ? 'on' : undefined} onClick={() => setActiveTab('trades')}>
          <Layers size={14} style={{ display: 'inline', marginRight: 6 }} />
          {isEng ? 'Trade Management' : 'Quản lý Giao dịch'}
        </button>
        <button type="button" className={activeTab === 'disputes' ? 'on' : undefined} onClick={() => setActiveTab('disputes')}>
          <ShieldAlert size={14} style={{ display: 'inline', marginRight: 6 }} />
          {isEng ? 'Dispute Resolution' : 'Giải quyết Tranh chấp'}
          {disputeMeta.totalCount > 0 ? ` (${disputeMeta.totalCount})` : ''}
        </button>
      </div>

      {/* ========================================================= */}
      {/* TAB 1: TRADE MANAGEMENT */}
      {/* ========================================================= */}
      {activeTab === 'trades' && (
        <AdminDataTable<ArtTradeDto>
          title={isEng ? 'Art trades' : 'Giao dịch trao đổi tranh'}
          rows={trades}
          rowKey={(item) => item.id}
          columns={tradeColumns}
          totalCount={tradeMeta.totalCount}
          searchValue={tradeSearch}
          onSearchChange={(v) => {
            setTradeSearch(v);
            void fetchTrades(1);
          }}
          searchPlaceholder={isEng ? 'Search by title, artist, email or Trade ID...' : 'Tìm theo tiêu đề, nghệ sĩ, email hoặc mã trao đổi...'}
          tabs={[
            { key: 'ALL', label: isEng ? 'All Statuses' : 'Tất cả trạng thái', count: tradeMeta.totalCount },
            { key: 'Proposed', label: isEng ? 'Proposed' : 'Chờ duyệt', count: extraTradeCounts.Proposed },
            { key: 'Accepted', label: isEng ? 'In Progress' : 'Đang vẽ', count: tradeMeta.activeCount },
            { key: 'BothSubmitted', label: isEng ? 'Both Submitted' : 'Đã nộp bài', count: extraTradeCounts.BothSubmitted },
            { key: 'Completed', label: isEng ? 'Completed' : 'Hoàn tất', count: tradeMeta.completedCount },
            { key: 'Disputed', label: isEng ? 'Disputed' : 'Tranh chấp', count: tradeMeta.disputedCount },
            { key: 'Cancelled', label: isEng ? 'Cancelled' : 'Đã hủy', count: tradeMeta.cancelledCount },
          ]}
          activeTab={tradeFilter}
          onTabChange={setTradeFilter}
          labels={
            isEng
              ? ({
                  results: 'results',
                  noResults: 'No art trades found',
                  selectedPrefix: 'Selected',
                  clearSelection: 'Clear',
                  loading: 'Loading...',
                  prevPage: 'Previous page',
                  nextPage: 'Next page',
                  selectAll: 'Select all',
                  selectRow: 'Select row',
                  range: (from, to, total) => `${from}–${to} of ${total}`,
                  page: (p, tp) => `Page ${p} / ${tp}`,
                } satisfies Partial<AdminDataTableLabels>)
              : undefined
          }
          page={Math.max(0, tradeMeta.page - 1)}
          pageSize={tradeMeta.pageSize}
          onPageChange={(page) => fetchTrades(page + 1)}
          onRowClick={(item) => setInspectingTrade(item)}
          loading={tradeLoading}
          emptyTitle={isEng ? 'No matching art trades found' : 'Không tìm thấy lượt trao đổi tranh nào phù hợp'}
          emptyHint={isEng ? 'Try adjusting the status tab or search query.' : 'Chưa có dữ liệu phù hợp.'}
        />
      )}

      {/* ========================================================= */}
      {/* TAB 2: DISPUTE RESOLUTION (matching Disputes & Escrow) */}
      {/* ========================================================= */}
      {activeTab === 'disputes' && (() => {
        const filteredDisputes = disputeSearch.trim()
          ? disputes.filter((d) => {
              const q = disputeSearch.toLowerCase().trim();
              return (
                d.id.toLowerCase().includes(q) ||
                d.artTradeId.toLowerCase().includes(q) ||
                (d.tradeTitle && d.tradeTitle.toLowerCase().includes(q)) ||
                (d.raisedByName && d.raisedByName.toLowerCase().includes(q)) ||
                (d.partnerName && d.partnerName.toLowerCase().includes(q)) ||
                d.reason.toLowerCase().includes(q)
              );
            })
          : disputes;

        const disputeColumns: AdminTableColumn<TradeDisputeDto>[] = [
          {
            key: 'id',
            label: isEng ? 'Dispute ID' : 'Mã khiếu nại',
            render: (d) => (
              <span>
                <b>#DSP-{d.id.substring(0, 8).toUpperCase()}</b>
                <br />
                <small className="muted">{formatDate(d.createdAt, isEng)}</small>
              </span>
            ),
          },
          {
            key: 'trade',
            label: isEng ? 'Trade' : 'Giao dịch',
            render: (d) => (
              <b>{d.tradeTitle || `#TRD-${d.artTradeId.substring(0, 8).toUpperCase()}`}</b>
            ),
          },
          {
            key: 'category',
            label: isEng ? 'Category' : 'Phân loại',
            render: (d) => {
              const cat = getCategoryInfo(d.category, d.reason, isEng);
              return <span className="tag">{cat.label}</span>;
            },
          },
          {
            key: 'parties',
            label: isEng ? 'Parties' : 'Các bên',
            render: (d) => (
              <span style={{ fontSize: 12.5 }}>
                <div>
                  <User className="w-3 h-3" style={{ display: 'inline', marginRight: 4 }} />
                  {d.raisedByName || (isEng ? 'Complainant' : 'Bên khiếu nại')} ({isEng ? 'Complainant' : 'Khiếu nại'})
                </div>
                <div>
                  <User className="w-3 h-3" style={{ display: 'inline', marginRight: 4 }} />
                  {d.partnerName || (isEng ? 'Respondent' : 'Đối tác')} ({isEng ? 'Respondent' : 'Bị khiếu nại'})
                </div>
              </span>
            ),
          },
          {
            key: 'status',
            label: isEng ? 'Status' : 'Trạng thái',
            render: (d) => (
              <StatusBadge
                label={
                  d.status === 'Pending'
                    ? isEng
                      ? 'Pending'
                      : 'Chờ phân xử'
                    : d.status === 'Dismissed'
                      ? isEng
                        ? 'Dismissed'
                        : 'Đã bác bỏ'
                      : isEng
                        ? 'Resolved'
                        : 'Đã giải quyết'
                }
                tone={d.status === 'Pending' ? 'r' : d.status === 'Dismissed' ? 'n' : 'g'}
              />
            ),
          },
        ];

        return (
          <AdminDataTable<TradeDisputeDto>
            title={isEng ? 'Trade dispute queue' : 'Hàng đợi tranh chấp đổi tranh'}
            rows={filteredDisputes}
            rowKey={(d) => d.id}
            columns={disputeColumns}
            totalCount={disputeMeta.totalCount}
            tabs={[
              { key: 'ALL', label: isEng ? 'All' : 'Tất cả' },
              { key: 'Pending', label: isEng ? 'Pending' : 'Chờ phân xử' },
              { key: 'Resolved', label: isEng ? 'Resolved' : 'Đã giải quyết' },
              { key: 'Dismissed', label: isEng ? 'Dismissed' : 'Đã bác bỏ' },
            ]}
            activeTab={disputeFilter}
            onTabChange={setDisputeFilter}
            searchValue={disputeSearch}
            onSearchChange={setDisputeSearch}
            searchPlaceholder={isEng ? 'Search dispute ID, trade, user…' : 'Tìm mã khiếu nại, giao dịch…'}
            labels={
              isEng
                ? ({
                    results: 'results',
                    noResults: 'No disputes found',
                    selectedPrefix: 'Selected',
                    clearSelection: 'Clear',
                    loading: 'Loading...',
                    prevPage: 'Previous page',
                    nextPage: 'Next page',
                    selectAll: 'Select all',
                    selectRow: 'Select row',
                    range: (from, to, total) => `${from}–${to} of ${total}`,
                    page: (p, tp) => `Page ${p} / ${tp}`,
                  } satisfies Partial<AdminDataTableLabels>)
                : undefined
            }
            page={Math.max(0, disputeMeta.page - 1)}
            pageSize={disputeMeta.pageSize}
            onPageChange={(p) => fetchDisputes(p + 1)}
            onRowClick={(d) => setInspectedDispute(d)}
            loading={disputeLoading}
            emptyTitle={isEng ? 'No dispute claims require resolution' : 'Không có hồ sơ tranh chấp nào cần xử lý'}
            emptyHint={isEng ? 'Try adjusting the status tab or search query.' : 'Chưa có dữ liệu phù hợp.'}
          />
        );
      })()}

      {/* Dispute Inspection Drawer */}
      <AdminDrawer
        open={!!inspectedDispute}
        onClose={() => setInspectedDispute(null)}
        wide
        title={
          inspectedDispute?.tradeTitle ||
          (inspectedDispute
            ? `#TRD-${inspectedDispute.artTradeId.substring(0, 8).toUpperCase()}`
            : isEng
              ? 'Trade Dispute Dossier'
              : 'Hồ sơ tranh chấp')
        }
        subtitle={
          inspectedDispute
            ? `#DSP-${inspectedDispute.id.substring(0, 8).toUpperCase()} · ${formatDate(inspectedDispute.createdAt, isEng)}`
            : undefined
        }
        badge={
          inspectedDispute ? (
            <StatusBadge
              label={
                inspectedDispute.status === 'Pending'
                  ? isEng
                    ? 'Pending Arbitration'
                    : 'Chờ phân xử'
                  : isEng
                    ? 'Resolved'
                    : 'Đã giải quyết'
              }
              tone={inspectedDispute.status === 'Pending' ? 'r' : 'g'}
            />
          ) : undefined
        }
        actions={
          inspectedDispute && inspectedDispute.status === 'Pending'
            ? [
                {
                  label: isEng ? 'Issue Arbitration Verdict' : 'Ban hành Phán quyết',
                  tone: 'primary',
                  icon: <Gavel size={14} />,
                  onClick: () => {
                    setArbitratingDispute(inspectedDispute);
                    setResolutionChoice('MutualCancel');
                    setAdminNote('');
                  },
                },
              ]
            : undefined
        }
        closeLabel={isEng ? 'Close' : 'Đóng'}
      >
        {inspectedDispute && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="side2">
              <div className="box soft">
                <div className="muted" style={{ fontSize: 11.5, fontWeight: 600 }}>
                  {isEng ? 'Complainant' : 'Bên khiếu nại'}
                </div>
                <b style={{ fontSize: 13.5, display: 'block', marginTop: 4 }}>
                  {inspectedDispute.raisedByName || (isEng ? 'Complainant Artist' : 'Nghệ sĩ khiếu nại')}
                </b>
                <div className="muted" style={{ fontSize: 11.5 }}>
                  #{inspectedDispute.raisedById.substring(0, 8).toUpperCase()}
                </div>
              </div>

              <div className="box soft">
                <div className="muted" style={{ fontSize: 11.5, fontWeight: 600 }}>
                  {isEng ? 'Respondent' : 'Bên bị khiếu nại'}
                </div>
                <b style={{ fontSize: 13.5, display: 'block', marginTop: 4 }}>
                  {inspectedDispute.partnerName || (isEng ? 'Accused Artist' : 'Đối tác bị khiếu nại')}
                </b>
                <div className="muted" style={{ fontSize: 11.5 }}>
                  #{inspectedDispute.partnerId.substring(0, 8).toUpperCase()}
                </div>
              </div>
            </div>

            <div className="sec">
              <h4>{isEng ? 'Dispute Reason & Category' : 'Lý do khiếu nại & Phân loại'}</h4>
              <div className="box soft" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div>
                  <span className="tag">
                    {getCategoryInfo(inspectedDispute.category, inspectedDispute.reason, isEng).label}
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                  {inspectedDispute.reason}
                </p>
              </div>
            </div>

            {inspectedDispute.evidenceUrlList && inspectedDispute.evidenceUrlList.length > 0 && (
              <div className="sec">
                <h4>{isEng ? 'Attached Evidence' : 'Ảnh bằng chứng đính kèm'}</h4>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {inspectedDispute.evidenceUrlList.map((url, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setLightboxUrl(url)}
                      style={{
                        position: 'relative',
                        width: 84,
                        height: 84,
                        borderRadius: 10,
                        overflow: 'hidden',
                        border: '1px solid var(--line)',
                        cursor: 'pointer',
                      }}
                    >
                      <Image src={url} alt={`Evidence ${idx + 1}`} fill unoptimized className="object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {inspectedDispute.resolution && (
              <div className="box soft" style={{ borderColor: 'rgba(47, 107, 99, 0.35)' }}>
                <b style={{ color: 'var(--green)', display: 'block' }}>
                  {isEng
                    ? `Verdict: ${inspectedDispute.resolution} (${formatDate(inspectedDispute.resolvedAt, isEng)})`
                    : `Phán quyết: ${inspectedDispute.resolution} (${formatDate(inspectedDispute.resolvedAt, isEng)})`}
                </b>
                {inspectedDispute.adminNote && (
                  <p className="muted" style={{ margin: '6px 0 0', fontSize: 12.5 }}>
                    {inspectedDispute.adminNote}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </AdminDrawer>

      {/* ========================================================= */}
      {/* DRAWER: INSPECT TRADE DETAILS (matching admin.html C.trades) */}
      {/* ========================================================= */}
      <AdminDrawer
        open={!!inspectingTrade}
        onClose={() => setInspectingTrade(null)}
        wide
        title={inspectingTrade?.title || (isEng ? 'Art Trade Details' : 'Chi tiết Đổi tranh')}
        subtitle={
          inspectingTrade
            ? `#TRD-${inspectingTrade.id.substring(0, 8).toUpperCase()} · ${inspectingTrade.initiator?.fullName || (isEng ? 'Artist A' : 'Nghệ sĩ A')} ⇄ ${inspectingTrade.receiver?.fullName || (isEng ? 'Artist B' : 'Nghệ sĩ B')} · ${formatDate(inspectingTrade.createdAt, isEng)}`
            : undefined
        }
        badge={
          inspectingTrade
            ? (() => {
                const st = TRADE_STATUS_LABELS[inspectingTrade.status];
                const tone: StatusTone =
                  inspectingTrade.status === 'Completed'
                    ? 'g'
                    : inspectingTrade.status === 'Disputed'
                      ? 'r'
                      : inspectingTrade.status === 'Cancelled' || inspectingTrade.status === 'Rejected'
                        ? 'n'
                        : 'o';
                return (
                  <StatusBadge
                    label={st ? (isEng ? st.labelEn : st.labelVi) : inspectingTrade.status}
                    tone={tone}
                  />
                );
              })()
            : undefined
        }
        actions={
          inspectingTrade
            ? ([
                ...(inspectingTrade.status !== 'Completed' && inspectingTrade.status !== 'Cancelled'
                  ? [
                      {
                        label: isEng ? 'Force Cancel' : 'Cưỡng chế hủy',
                        tone: 'danger' as const,
                        onClick: () => setCancellingTrade(inspectingTrade),
                      },
                    ]
                  : []),
                ...(inspectingTrade.status === 'Disputed'
                  ? [
                      {
                        label: isEng ? 'Arbitrate' : 'Xử khiếu nại',
                        tone: 'primary' as const,
                        onClick: () => void handleNavigateToArbitrate(inspectingTrade),
                      },
                    ]
                  : []),
              ] satisfies AdminDrawerAction[])
            : undefined
        }
        closeLabel={isEng ? 'Close' : 'Đóng'}
      >
        {inspectingTrade && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {inspectingTrade.description && (
              <div className="box soft" style={{ fontSize: 13 }}>
                {inspectingTrade.description}
              </div>
            )}

            {/* Side A vs Side B Cards */}
            <div className="side2">
              {[
                {
                  key: 'A',
                  role: isEng ? 'Creator A (Initiator)' : 'Creator A (Khởi tạo)',
                  name: inspectingTrade.initiator?.fullName || (isEng ? 'Artist A' : 'Nghệ sĩ A'),
                  preview: inspectingTrade.initiatorPreviewUrl,
                  note: inspectingTrade.initiatorRequestNote,
                  submittedAt: inspectingTrade.initiatorSubmittedAt,
                  confirmed: inspectingTrade.isInitiatorConfirmed,
                },
                {
                  key: 'B',
                  role: isEng ? 'Creator B (Partner)' : 'Creator B (Đối tác)',
                  name: inspectingTrade.receiver?.fullName || (isEng ? 'Artist B' : 'Nghệ sĩ B'),
                  preview: inspectingTrade.receiverPreviewUrl,
                  note: inspectingTrade.receiverRequestNote,
                  submittedAt: inspectingTrade.receiverSubmittedAt,
                  confirmed: inspectingTrade.isReceiverConfirmed,
                },
              ].map((side) => {
                const parsed = parseNoteWithAttachments(side.note);
                return (
                  <div key={side.key} className="box" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div
                      style={{
                        position: 'relative',
                        aspectRatio: '4 / 3',
                        borderRadius: 10,
                        overflow: 'hidden',
                        border: '1px solid var(--line)',
                        background: 'var(--bg-soft, #F9FAFB)',
                        cursor: side.preview ? 'pointer' : 'default',
                      }}
                      onClick={() => side.preview && setLightboxUrl(side.preview)}
                    >
                      {side.preview ? (
                        <Image
                          src={side.preview}
                          alt={side.role}
                          fill
                          unoptimized
                          className="object-contain"
                        />
                      ) : (
                        <div
                          className="muted"
                          style={{
                            height: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 12.5,
                          }}
                        >
                          {isEng ? 'No artwork submitted yet' : 'Chưa nộp tác phẩm'}
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div>
                        <b>{side.name}</b>
                        <div className="muted" style={{ fontSize: 12 }}>
                          {side.role}
                        </div>
                      </div>
                      <StatusBadge
                        label={
                          side.submittedAt
                            ? isEng
                              ? 'Submitted'
                              : 'Đã gửi file'
                            : isEng
                              ? 'Pending'
                              : 'Chưa gửi'
                        }
                        tone={side.submittedAt ? 'g' : 'o'}
                      />
                    </div>

                    <div style={{ fontSize: 12.5 }}>
                      <span className="muted">{isEng ? 'Request:' : 'Yêu cầu:'}</span>{' '}
                      <span>{parsed.text || (isEng ? 'None' : 'Không có')}</span>
                      {parsed.images.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                          {parsed.images.map((imgUrl, idx) => (
                            <button
                              key={`${imgUrl}-${idx}`}
                              type="button"
                              onClick={() => setLightboxUrl(imgUrl)}
                              style={{
                                position: 'relative',
                                width: 44,
                                height: 44,
                                borderRadius: 8,
                                overflow: 'hidden',
                                border: '1px solid var(--line)',
                                cursor: 'pointer',
                              }}
                              title={isEng ? 'View reference image' : 'Xem ảnh tham khảo'}
                            >
                              <Image src={imgUrl} alt={`Ref ${idx + 1}`} fill unoptimized className="object-cover" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="muted" style={{ fontSize: 12, display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <span>
                        {isEng ? 'Submitted:' : 'Nộp lúc:'} {formatDate(side.submittedAt, isEng)}
                      </span>
                      <span>
                        {side.confirmed
                          ? isEng
                            ? '✓ Confirmed'
                            : '✓ Đã xác nhận'
                          : isEng
                            ? 'Not confirmed'
                            : 'Chưa xác nhận'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Progress Timeline (.tl) */}
            <div className="sec">
              <h4>{isEng ? 'Progress timeline' : 'Tiến trình'}</h4>
              <div className="tl">
                {(() => {
                  const s = inspectingTrade.status;
                  const bothSent = Boolean(
                    inspectingTrade.initiatorSubmittedAt && inspectingTrade.receiverSubmittedAt,
                  );
                  const bothConfirmed = Boolean(
                    inspectingTrade.isInitiatorConfirmed && inspectingTrade.isReceiverConfirmed,
                  );
                  const isPending = s === 'Proposed';
                  const isDone = s === 'Completed';
                  const isCancelled = s === 'Cancelled' || s === 'Rejected';
                  const steps = [
                    {
                      title: isEng ? 'Initiator proposed trade' : 'A đề nghị đổi tranh',
                      sub: formatDate(inspectingTrade.createdAt, isEng),
                      dot: 'ok',
                    },
                    {
                      title: isEng ? 'Partner accepted' : 'B chấp nhận',
                      sub: isPending ? '' : isEng ? 'Accepted' : 'Đã chấp nhận',
                      dot: isCancelled ? 'bad' : isPending ? 'cur' : 'ok',
                    },
                    {
                      title: isEng ? 'Both sides submit artworks' : 'Hai bên gửi tác phẩm',
                      sub: bothSent
                        ? isEng
                          ? 'Both submitted'
                          : 'Đã gửi đủ'
                        : inspectingTrade.submissionDeadlineAt
                          ? `${isEng ? 'Due' : 'Hạn'} ${formatDate(inspectingTrade.submissionDeadlineAt, isEng)}`
                          : '',
                      dot: bothSent ? 'ok' : s === 'Accepted' ? 'cur' : '',
                    },
                    {
                      title: isEng ? 'Both sides confirm' : 'Hai bên xác nhận',
                      sub: '',
                      dot:
                        s === 'Disputed'
                          ? 'bad'
                          : bothConfirmed || isDone
                            ? 'ok'
                            : s === 'BothSubmitted'
                              ? 'cur'
                              : '',
                    },
                    {
                      title: isEng ? 'Ownership transferred' : 'Chuyển quyền sở hữu',
                      sub: '',
                      dot: isDone ? 'ok' : '',
                    },
                  ];
                  return steps.map((step, idx) => (
                    <div key={idx} className="it">
                      <span className={`dot ${step.dot}`} />
                      <b style={{ fontSize: 13 }}>{step.title}</b>
                      {step.sub ? (
                        <div className="muted" style={{ fontSize: 12 }}>
                          {step.sub}
                        </div>
                      ) : null}
                    </div>
                  ));
                })()}
              </div>
            </div>
          </div>
        )}
      </AdminDrawer>

      {/* ========================================================= */}
      {/* MODAL: FORCE CANCEL TRADE */}
      {/* ========================================================= */}
      <AdminModal
        open={!!cancellingTrade}
        onClose={() => setCancellingTrade(null)}
        title={isEng ? 'Force Cancel Trade' : 'Cưỡng chế Hủy Giao Dịch'}
        description={
          cancellingTrade
            ? isEng
              ? `You are intervening as Administrator to cancel trade: "${cancellingTrade.title}".`
              : `Bạn đang can thiệp với tư cách Quản trị viên để hủy bỏ giao dịch: "${cancellingTrade.title}".`
            : undefined
        }
        cancelLabel={isEng ? 'Cancel' : 'Hủy bỏ'}
        confirmLabel={isEng ? 'Confirm Cancellation' : 'Xác nhận Hủy giao dịch'}
        loadingLabel={isEng ? 'Processing…' : 'Đang xử lý…'}
        confirmTone="dangerfill"
        confirmLoading={cancellingSubmitting}
        onConfirm={handleForceCancelSubmit}
      >
        {cancellingTrade && (
          <div className="form" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="field">
              <label>
                {isEng ? 'Cancellation reason (required)' : 'Lý do hủy (bắt buộc)'}
              </label>
              <textarea
                className="inp"
                rows={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder={
                  isEng
                    ? 'Enter administrator cancellation reason (copyright violation, deadline failure, etc.)…'
                    : 'Nhập lý do quản trị viên hủy (vi phạm bản quyền, không hoàn thành đúng hạn…)…'
                }
              />
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
              <input
                type="checkbox"
                className="cbx"
                checked={isViolation}
                onChange={(e) => setIsViolation(e.target.checked)}
              />
              <span>
                {isEng
                  ? 'Mark as platform rule violation (apply trade slot freeze sanction)'
                  : 'Xác định là vi phạm quy định nền tảng (áp dụng chế tài đóng băng lượt)'}
              </span>
            </label>

            {isViolation && (
              <div className="field">
                <label>{isEng ? 'Select violating party to sanction' : 'Bên vi phạm cần xử phạt'}</label>
                <select
                  className="inp"
                  value={violatorSide}
                  onChange={(e) => setViolatorSide(e.target.value as 'initiator' | 'receiver' | 'none')}
                >
                  <option value="none">{isEng ? '-- Select violating party --' : '-- Chọn bên vi phạm --'}</option>
                  <option value="initiator">Side A: {cancellingTrade.initiator.fullName}</option>
                  <option value="receiver">Side B: {cancellingTrade.receiver.fullName}</option>
                </select>
              </div>
            )}
          </div>
        )}
      </AdminModal>

      {/* ========================================================= */}
      {/* MODAL: ARBITRATE DISPUTE */}
      {/* ========================================================= */}
      <AdminModal
        open={!!arbitratingDispute}
        onClose={() => setArbitratingDispute(null)}
        wide
        title={isEng ? 'Arbitrate Art Trade Dispute' : 'Phán quyết Tranh chấp đổi tranh'}
        description={
          arbitratingDispute
            ? `#DSP-${arbitratingDispute.id.substring(0, 8).toUpperCase()} · ${arbitratingDispute.tradeTitle || (isEng ? 'Trade' : 'Giao dịch')}`
            : undefined
        }
        cancelLabel={isEng ? 'Cancel' : 'Hủy'}
        confirmLabel={isEng ? 'Issue Verdict' : 'Ban hành Phán quyết'}
        loadingLabel={isEng ? 'Submitting…' : 'Đang xử lý…'}
        confirmTone="primary"
        confirmLoading={arbitratingSubmitting}
        onConfirm={handleResolveDisputeSubmit}
      >
        {arbitratingDispute && (
          <div className="form" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="box soft" style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <b>{arbitratingDispute.tradeTitle || (isEng ? 'Trade' : 'Giao dịch')}</b>
                <span className="tag">
                  {getCategoryInfo(arbitratingDispute.category, arbitratingDispute.reason, isEng).label}
                </span>
              </div>
              <div className="muted" style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <span>
                  {isEng ? 'Complainant:' : 'Người khiếu nại:'} <b style={{ color: 'var(--ink)' }}>{arbitratingDispute.raisedByName}</b>
                </span>
                <span>
                  {isEng ? 'Respondent:' : 'Bên bị khiếu nại:'} <b style={{ color: 'var(--ink)' }}>{arbitratingDispute.partnerName}</b>
                </span>
              </div>
            </div>

            <div className="field">
              <label>{isEng ? 'Select official arbitration verdict' : 'Chọn phán quyết chính thức'}</label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {[
                  {
                    id: 'FaultReceiver',
                    title: isEng
                      ? '🛑 Partner at Fault (FaultReceiver)'
                      : '🛑 Lỗi thuộc về bên bị khiếu nại (FaultReceiver)',
                    desc: isEng
                      ? 'Cancel trade and freeze 1 Art Trade slot of the accused partner for 30 days.'
                      : 'Hủy giao dịch và đóng băng 1 lượt trao đổi tranh của bên bị khiếu nại trong 30 ngày.',
                  },
                  {
                    id: 'FaultInitiator',
                    title: isEng
                      ? '🛑 Complainant at Fault (FaultInitiator)'
                      : '🛑 Lỗi thuộc về bên khiếu nại (FaultInitiator)',
                    desc: isEng
                      ? 'Cancel trade and freeze 1 Art Trade slot of the complainant for 30 days.'
                      : 'Hủy giao dịch và đóng băng 1 lượt trao đổi tranh của bên khiếu nại trong 30 ngày.',
                  },
                  {
                    id: 'MutualCancel',
                    title: isEng
                      ? '🤝 Mutual Cancellation (MutualCancel)'
                      : '🤝 Hòa giải hai bên (MutualCancel)',
                    desc: isEng
                      ? 'Cancel trade without penalty and unlock trade slots for both artists.'
                      : 'Hủy giao dịch không phạt và mở khóa lượt cho cả hai bên.',
                  },
                  {
                    id: 'Dismissed',
                    title: isEng
                      ? '❌ Dismiss Dispute Claim (Dismissed)'
                      : '❌ Bác bỏ đơn khiếu nại (Dismissed)',
                    desc: isEng
                      ? 'No violation or bad faith found. Close the dispute claim.'
                      : 'Không phát hiện vi phạm hay gian lận. Đóng đơn khiếu nại.',
                  },
                ].map((opt) => {
                  const selected = resolutionChoice === opt.id;
                  return (
                    <label
                      key={opt.id}
                      className="box"
                      style={{
                        padding: '10px 12px',
                        cursor: 'pointer',
                        borderColor: selected ? 'var(--accent)' : 'var(--line)',
                        background: selected ? 'var(--accent-soft)' : undefined,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <input
                          type="radio"
                          name="resolution"
                          checked={selected}
                          onChange={() => setResolutionChoice(opt.id as TradeDisputeResolutionType)}
                          style={{ accentColor: 'var(--accent)' }}
                        />
                        <b style={{ fontSize: 13 }}>{opt.title}</b>
                      </div>
                      <div className="muted" style={{ fontSize: 12, marginTop: 3, paddingLeft: 22 }}>
                        {opt.desc}
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="field">
              <label>
                {isEng
                  ? 'Administrator arbitration verdict note (required)'
                  : 'Ghi chú phán quyết của Quản trị viên (bắt buộc)'}
              </label>
              <textarea
                className="inp"
                rows={3}
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                placeholder={
                  isEng
                    ? 'State the violation basis, AI artwork evidence, or initial agreed terms…'
                    : 'Nêu rõ căn cứ vi phạm, bằng chứng tranh AI hoặc thỏa thuận ban đầu…'
                }
              />
            </div>

            <div className="box soft muted" style={{ fontSize: 12 }}>
              {isEng
                ? 'Policy: At-fault verdicts automatically freeze 1 Art Trade slot for 30 days (TradeSlotFreeze).'
                : 'Chế tài: Phán quyết có lỗi tự động đóng băng 1 lượt trao đổi tranh trong 30 ngày (TradeSlotFreeze).'}
            </div>
          </div>
        )}
      </AdminModal>

      {/* ========================================================= */}
      {/* LIGHTBOX MODAL */}
      {/* ========================================================= */}
      {lightboxUrl && (
        <div
          role="dialog"
          aria-modal="true"
          className="mbg open"
          style={{ zIndex: 80 }}
          onClick={() => setLightboxUrl(null)}
        >
          <div className="modal" style={{ width: 'min(760px, 100%)' }} onClick={(e) => e.stopPropagation()}>
            <div className="mh" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3>{isEng ? 'Artwork Preview' : 'Xem ảnh tác phẩm'}</h3>
              <button type="button" className="iconbtn" onClick={() => setLightboxUrl(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="mb">
              <div className="art md" style={{ position: 'relative', minHeight: 360 }}>
                <Image src={lightboxUrl} alt="Enlarged Artwork" fill unoptimized className="object-contain" />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
