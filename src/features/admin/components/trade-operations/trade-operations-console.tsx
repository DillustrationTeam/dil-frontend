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
import { AdminDataTable, AdminTableColumn } from '@/features/admin/components/shared/admin-data-table';
import { AdminModal } from '@/features/admin/components/shared/admin-modal';
import { StatCards } from '@/features/admin/components/shared/stat-cards';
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
          <small className="mono muted">
            #{item.id.substring(0, 8)}{' '}
            <button type="button" onClick={() => handleCopy(item.id)} title={isEng ? 'Copy ID' : 'Sao chép ID'}>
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
    {
      key: 'actions',
      label: isEng ? 'Actions' : 'Thao tác',
      numeric: true,
      render: (item) => (
        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
          <button type="button" className="btn sm" onClick={() => setInspectingTrade(item)}>
            <Eye size={13} />
            {isEng ? 'Inspect' : 'Chi tiết'}
          </button>
          {item.status !== 'Completed' && item.status !== 'Cancelled' && (
            <button type="button" className="btn sm danger" onClick={() => setCancellingTrade(item)}>
              {isEng ? 'Force Cancel' : 'Cưỡng chế hủy'}
            </button>
          )}
          {item.status === 'Disputed' && (
            <button type="button" className="btn sm primary" onClick={() => setActiveTab('disputes')}>
              {isEng ? 'Arbitrate' : 'Xử khiếu nại'}
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="wrap">
      <div className="pagehead">
        <div>
          <h1>{isEng ? 'Art Trade Operations & Disputes' : 'Vận hành Trao đổi tranh & Khiếu nại'}</h1>
          <p className="desc">
            {isEng
              ? 'Operational management for Art Trades: Monitor bilateral artwork delivery progress, enforce compliance sanctions, and issue arbitration verdicts on dispute claims.'
              : 'Quản lý điều hành các cuộc trao đổi tranh nghệ thuật: Giám sát tiến độ bàn giao tác phẩm hai chiều, cưỡng chế xử lý vi phạm thỏa thuận, và ban hành phán quyết giải quyết khiếu nại tranh chấp.'}
          </p>
        </div>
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

      <StatCards
        items={[
          { label: isEng ? 'Total sessions' : 'Tổng số phiên', value: tradeMeta.totalCount, icon: <ArrowLeftRight className="w-3.5 h-3.5" /> },
          { label: isEng ? 'In progress' : 'Đang thực hiện', value: tradeMeta.activeCount, icon: <Clock className="w-3.5 h-3.5" />, tone: 'orange' },
          { label: isEng ? 'Completed' : 'Hoàn tất', value: tradeMeta.completedCount, icon: <CheckCircle2 className="w-3.5 h-3.5" />, tone: 'green' },
          {
            label: isEng ? 'Disputes & claims' : 'Tranh chấp & khiếu nại',
            value: disputeMeta.totalCount || tradeMeta.disputedCount,
            icon: <ShieldAlert className="w-3.5 h-3.5" />,
            tone: 'red',
          },
          { label: isEng ? 'Cancelled / rejected' : 'Đã hủy / từ chối', value: tradeMeta.cancelledCount, icon: <XCircle className="w-3.5 h-3.5" />, tone: 'gray' },
        ]}
      />

      <div className="seg" role="group" style={{ marginTop: 16, marginBottom: 16 }}>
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
          page={Math.max(0, tradeMeta.page - 1)}
          pageSize={tradeMeta.pageSize}
          onPageChange={(page) => fetchTrades(page + 1)}
          loading={tradeLoading}
          emptyTitle={isEng ? 'No matching art trades found' : 'Không tìm thấy lượt trao đổi tranh nào phù hợp'}
        />
      )}

      {/* ========================================================= */}
      {/* TAB 2: DISPUTE RESOLUTION */}
      {/* ========================================================= */}
      {activeTab === 'disputes' && (
        <div className="space-y-6">
          {/* Filter Bar */}
          <div className="card" style={{ padding: 16, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <select value={disputeFilter} onChange={(e) => setDisputeFilter(e.target.value)} className="inp" style={{ width: 'auto' }}>
                <option value="ALL">{isEng ? 'All Statuses' : 'Tất cả trạng thái'}</option>
                <option value="Pending">{isEng ? 'Pending Resolution' : 'Chờ giải quyết'}</option>
                <option value="Resolved">{isEng ? 'Resolved' : 'Đã giải quyết'}</option>
                <option value="Dismissed">{isEng ? 'Dismissed' : 'Đã bác bỏ'}</option>
              </select>

              <select value={disputeCategoryFilter} onChange={(e) => setDisputeCategoryFilter(e.target.value)} className="inp" style={{ width: 'auto' }}>
                <option value="ALL">{isEng ? 'All Violation Categories' : 'Tất cả phân loại vi phạm'}</option>
                <option value="AiArt">{isEng ? 'AI-Generated Artwork' : 'Tranh tạo bằng AI'}</option>
                <option value="Plagiarism">{isEng ? 'Plagiarism / Art Theft' : 'Đạo nhái / Sao chép'}</option>
                <option value="AgreementBreach">{isEng ? 'Character / Prompt Mismatch' : 'Sai lệch yêu cầu / OC'}</option>
                <option value="DeadlineMissed">{isEng ? 'Missed Deadline / Ghosting' : 'Quá hạn / Không bàn giao'}</option>
                <option value="TosViolation">{isEng ? 'TOS / Policy Violation' : 'Vi phạm chính sách nền tảng'}</option>
                <option value="Other">{isEng ? 'Other Trade Violation' : 'Lý do vi phạm khác'}</option>
              </select>
            </div>

            <div className="muted" style={{ fontSize: 12.5 }}>
              {isEng
                ? 'Policy: At-fault verdicts automatically freeze 1 Art Trade slot for 30 days (TradeSlotFreeze).'
                : 'Chế tài: Phán quyết có lỗi sẽ tự động đóng băng 1 lượt trao đổi tranh trong 30 ngày (TradeSlotFreeze).'}
            </div>
          </div>

          {/* Disputes List */}
          <div className="space-y-4">
            {disputeLoading ? (
              <div className="empty">
                <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 12px' }} />
                {isEng ? 'Loading dispute claims...' : 'Đang tải danh sách khiếu nại tranh chấp...'}
              </div>
            ) : disputes.length === 0 ? (
              <div className="empty card">{isEng ? 'No dispute claims require resolution.' : 'Không có hồ sơ tranh chấp nào cần xử lý.'}</div>
            ) : (
              disputes.map((item) => (
                <article key={item.id} className="card panel space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#221E1A]/10 pb-4">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <StatusBadge
                        label={item.status === 'Pending' ? (isEng ? 'Pending Arbitration' : 'Chờ phân xử') : isEng ? 'Resolved' : 'Đã phân xử'}
                        tone={item.status === 'Pending' ? 'r' : 'g'}
                      />

                      {/* Violation Category Pill */}
                      {(() => {
                        const cat = getCategoryInfo(item.category, item.reason, isEng);
                        return (
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cat.color} ${cat.border}`}
                          >
                            <ShieldAlert size={12} className="shrink-0" />
                            <span>{cat.label}</span>
                          </span>
                        );
                      })()}

                      <h3 className="font-bold text-[#241F1A] text-sm">
                        {item.tradeTitle
                          ? isEng
                            ? `Trade: "${item.tradeTitle}"`
                            : `Giao dịch: "${item.tradeTitle}"`
                          : isEng
                            ? `Trade Code #${item.artTradeId.substring(0, 8)}`
                            : `Mã trao đổi #${item.artTradeId.substring(0, 8)}`}
                      </h3>
                      <button
                        onClick={() => handleCopy(item.artTradeId)}
                        className="text-[#746A5F] hover:text-[#241F1A]"
                        title={isEng ? 'Copy Art Trade ID' : 'Sao chép trao đổi tranh ID'}
                      >
                        <Copy size={12} />
                      </button>
                    </div>

                    <div className="text-[11px] text-[#746A5F] font-mono">
                      {isEng ? 'Claimed at: ' : 'Khiếu nại lúc: '}
                      {formatDate(item.createdAt, isEng)}
                    </div>
                  </div>

                  {/* Litigant details */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="rounded-2xl border border-[#221E1A]/10 bg-[#F0E7D8] p-3.5 space-y-1.5">
                      <span className="text-[10px] uppercase font-bold text-[#746A5F] block">
                        {isEng ? 'Complainant (Claimant)' : 'Bên khiếu nại (Complainant)'}
                      </span>
                      <div className="font-semibold text-[#241F1A] flex items-center gap-2">
                        <User size={14} className="text-brand-periwinkle" />
                        {item.raisedByName || (isEng ? 'Complainant Artist' : 'Nghệ sĩ khiếu nại')}
                        <span className="text-[10px] font-mono text-[#746A5F]">({item.raisedById.substring(0, 8)})</span>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-[#221E1A]/10 bg-[#F0E7D8] p-3.5 space-y-1.5">
                      <span className="text-[10px] uppercase font-bold text-[#746A5F] block">
                        {isEng ? 'Accused Partner (Respondent)' : 'Bên bị khiếu nại (Accused Partner)'}
                      </span>
                      <div className="font-semibold text-[#241F1A] flex items-center gap-2">
                        <User size={14} className="text-[#A8321C]" />
                        {item.partnerName || (isEng ? 'Accused Artist' : 'Đối tác bị khiếu nại')}
                        <span className="text-[10px] font-mono text-[#746A5F]">({item.partnerId.substring(0, 8)})</span>
                      </div>
                    </div>
                  </div>

                  {/* Reason description */}
                  <div className="rounded-2xl border border-[#A8321C]/20 bg-[#A8321C]/12/[0.03] p-4 text-xs text-[#6E6459]">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2 pb-2 border-b border-[#A8321C]/20">
                      <span className="font-bold text-[#A8321C] flex items-center gap-1.5">
                        <AlertTriangle size={13} className="text-[#A8321C]" />
                        {isEng ? 'Dispute Reason & Violation Category:' : 'Lý do khiếu nại & Phân loại vi phạm:'}
                      </span>
                      {(() => {
                        const cat = getCategoryInfo(item.category, item.reason, isEng);
                        return (
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 text-[11px] font-semibold ${cat.color} ${cat.border}`}
                          >
                            <ShieldAlert size={12} className="shrink-0" />
                            <span>{cat.label}</span>
                          </span>
                        );
                      })()}
                    </div>
                    <p className="leading-relaxed whitespace-pre-wrap">{item.reason}</p>
                  </div>

                  {/* Evidence Thumbnails */}
                  {item.evidenceUrlList && item.evidenceUrlList.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-bold text-[#746A5F] block">
                        {isEng ? 'Attached Evidence Images:' : 'Ảnh bằng chứng đính kèm:'}
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        {item.evidenceUrlList.map((url, idx) => (
                          <div
                            key={idx}
                            onClick={() => setLightboxUrl(url)}
                            className="relative size-16 rounded-xl overflow-hidden border border-[#221E1A]/20 bg-[#F0E7D8] cursor-pointer hover:border-[#A8321C]/30 transition"
                          >
                            <Image src={url} alt={`Evidence ${idx + 1}`} fill unoptimized className="object-cover" />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Resolution info if already resolved */}
                  {item.resolution && (
                    <div className="rounded-2xl border border-[#2F6B63]/30 bg-[#2F6B63]/10 p-4 text-xs text-[#2F6B63]">
                      <span className="font-bold block text-[#2F6B63]">
                        {isEng
                          ? `Verdict: ${item.resolution} (Resolved at: ${formatDate(item.resolvedAt, isEng)})`
                          : `Phán quyết: ${item.resolution} (Giải quyết lúc: ${formatDate(item.resolvedAt)})`}
                      </span>
                      {item.adminNote && (
                        <p className="mt-1 text-[#746A5F]">
                          {isEng ? `Admin Verdict Note: ${item.adminNote}` : `Ghi chú phán quyết: ${item.adminNote}`}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Action Bar */}
                  {item.status === 'Pending' && (
                    <div className="pt-2 flex justify-end">
                      <button
                        onClick={() => {
                          setArbitratingDispute(item);
                          setResolutionChoice('MutualCancel');
                          setAdminNote('');
                        }}
                        className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#A8321C] to-[#A8321C] px-5 py-2.5 text-xs font-bold text-[#241F1A] shadow-lg hover:brightness-110 transition"
                      >
                        <Gavel size={14} />
                        {isEng ? 'Issue Arbitration Verdict' : 'Ban hành Phán quyết (Arbitrate)'}
                      </button>
                    </div>
                  )}
                </article>
              ))
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: INSPECT TRADE DETAILS */}
      {/* ========================================================= */}
      <AdminModal
        open={!!inspectingTrade}
        onClose={() => setInspectingTrade(null)}
        title={isEng ? 'Inspect Art Trade Details' : 'Thanh tra Giao dịch Trao đổi tranh'}
        description={inspectingTrade ? `ID: ${inspectingTrade.id}` : undefined}
        cancelLabel={isEng ? 'Close' : 'Đóng'}
      >
        {inspectingTrade && (
          <div className="space-y-6">
              {/* Trade Title & Notes */}
              <div>
                <h4 className="text-lg font-bold text-[#241F1A]">{inspectingTrade.title}</h4>
                {inspectingTrade.description && (
                  <p className="mt-1 text-xs text-[#746A5F]">{inspectingTrade.description}</p>
                )}
              </div>

              {/* Side A vs Side B Visual Comparison */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Side A */}
                <div className="min-w-0 rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-brand-periwinkle uppercase tracking-wider">
                      {isEng ? 'Side A (Initiator)' : 'Side A (Khởi tạo)'}
                    </span>
                    <span className="text-xs font-semibold text-[#241F1A]">
                      {inspectingTrade.initiator?.fullName}
                    </span>
                  </div>

                  <div
                    className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#F0E7D8] border border-[#221E1A]/10 cursor-pointer"
                    onClick={() => setLightboxUrl(inspectingTrade.initiatorPreviewUrl || null)}
                  >
                    {inspectingTrade.initiatorPreviewUrl ? (
                      <Image
                        src={inspectingTrade.initiatorPreviewUrl}
                        alt="Side A Preview"
                        fill
                        unoptimized
                        className="object-contain"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-[#746A5F]">
                        {isEng ? 'No artwork submitted yet' : 'Chưa nộp tác phẩm'}
                      </div>
                    )}
                  </div>

                  <div className="text-xs space-y-1 text-[#746A5F] min-w-0">
                    {(() => {
                      const parsed = parseNoteWithAttachments(inspectingTrade.initiatorRequestNote);
                      return (
                        <div className="space-y-1.5">
                          <div className="break-words">
                            {isEng ? 'Drawing Request: ' : 'Yêu cầu vẽ: '}
                            <strong className="text-[#241F1A] break-words">
                              {parsed.text || (isEng ? 'None' : 'Không có')}
                            </strong>
                          </div>
                          {parsed.images.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {parsed.images.map((imgUrl, idx) => (
                                <button
                                  key={`${imgUrl}-${idx}`}
                                  type="button"
                                  onClick={() => setLightboxUrl(imgUrl)}
                                  className="relative h-12 w-12 overflow-hidden rounded-lg border border-[#221E1A]/15 bg-[#F0E7D8] hover:border-brand-periwinkle transition cursor-pointer"
                                  title={isEng ? 'View reference image' : 'Xem ảnh tham khảo'}
                                >
                                  <Image src={imgUrl} alt={`Ref ${idx + 1}`} fill unoptimized className="object-cover" />
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                    <div>
                      {isEng ? 'Submitted At: ' : 'Thời điểm nộp: '}
                      <span className="font-mono text-[#8A6A1F]">
                        {formatDate(inspectingTrade.initiatorSubmittedAt, isEng)}
                      </span>
                    </div>
                    <div>
                      {isEng ? 'Satisfaction Confirmed: ' : 'Xác nhận hài lòng: '}
                      <span className="font-mono">
                        {inspectingTrade.isInitiatorConfirmed
                          ? isEng
                            ? 'Confirmed'
                            : 'Đã xác nhận'
                          : isEng
                            ? 'Pending'
                            : 'Chưa'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Side B */}
                <div className="min-w-0 rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#5F3F86] uppercase tracking-wider">
                      {isEng ? 'Side B (Partner)' : 'Side B (Đối tác)'}
                    </span>
                    <span className="text-xs font-semibold text-[#241F1A]">
                      {inspectingTrade.receiver?.fullName}
                    </span>
                  </div>

                  <div
                    className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#F0E7D8] border border-[#221E1A]/10 cursor-pointer"
                    onClick={() => setLightboxUrl(inspectingTrade.receiverPreviewUrl || null)}
                  >
                    {inspectingTrade.receiverPreviewUrl ? (
                      <Image
                        src={inspectingTrade.receiverPreviewUrl}
                        alt="Side B Preview"
                        fill
                        unoptimized
                        className="object-contain"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-[#746A5F]">
                        {isEng ? 'No artwork submitted yet' : 'Chưa nộp tác phẩm'}
                      </div>
                    )}
                  </div>

                  <div className="text-xs space-y-1 text-[#746A5F] min-w-0">
                    {(() => {
                      const parsed = parseNoteWithAttachments(inspectingTrade.receiverRequestNote);
                      return (
                        <div className="space-y-1.5">
                          <div className="break-words">
                            {isEng ? 'Drawing Request: ' : 'Yêu cầu vẽ: '}
                            <strong className="text-[#241F1A] break-words">
                              {parsed.text || (isEng ? 'None' : 'Không có')}
                            </strong>
                          </div>
                          {parsed.images.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {parsed.images.map((imgUrl, idx) => (
                                <button
                                  key={`${imgUrl}-${idx}`}
                                  type="button"
                                  onClick={() => setLightboxUrl(imgUrl)}
                                  className="relative h-12 w-12 overflow-hidden rounded-lg border border-[#221E1A]/15 bg-[#F0E7D8] hover:border-brand-periwinkle transition cursor-pointer"
                                  title={isEng ? 'View reference image' : 'Xem ảnh tham khảo'}
                                >
                                  <Image src={imgUrl} alt={`Ref ${idx + 1}`} fill unoptimized className="object-cover" />
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                    <div>
                      {isEng ? 'Submitted At: ' : 'Thời điểm nộp: '}
                      <span className="font-mono text-[#8A6A1F]">
                        {formatDate(inspectingTrade.receiverSubmittedAt, isEng)}
                      </span>
                    </div>
                    <div>
                      {isEng ? 'Satisfaction Confirmed: ' : 'Xác nhận hài lòng: '}
                      <span className="font-mono">
                        {inspectingTrade.isReceiverConfirmed
                          ? isEng
                            ? 'Confirmed'
                            : 'Đã xác nhận'
                          : isEng
                            ? 'Pending'
                            : 'Chưa'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
          </div>
        )}
      </AdminModal>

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
        confirmTone="danger"
        confirmLoading={cancellingSubmitting}
        onConfirm={handleForceCancelSubmit}
      >
        {cancellingTrade && (
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[#746A5F] mb-1 font-semibold">
                  {isEng ? 'Cancellation reason (required):' : 'Lý do hủy (bắt buộc):'}
                </label>
                <textarea
                  rows={3}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder={
                    isEng
                      ? 'Enter administrator cancellation reason (copyright violation, deadline failure, etc.)...'
                      : 'Nhập lý do quản trị viên hủy (vi phạm bản quyền, không hoàn thành đúng hạn...)'
                  }
                  className="w-full rounded-xl border border-[#221E1A]/10 bg-[#FFFCF6] p-3 text-xs text-[#241F1A] focus:border-[#A8321C]/30 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="chkViolation"
                  checked={isViolation}
                  onChange={(e) => setIsViolation(e.target.checked)}
                  className="rounded border-[#221E1A]/20 bg-[#FFFCF6]"
                />
                <label htmlFor="chkViolation" className="text-[#746A5F] cursor-pointer">
                  {isEng
                    ? 'Mark as platform rule violation (will apply trade slot freeze sanction)'
                    : 'Xác định là vi phạm quy định nền tảng (sẽ áp dụng chế tài đóng băng lượt)'}
                </label>
              </div>

              {isViolation && (
                <div>
                  <label className="block text-[#746A5F] mb-1 font-semibold">
                    {isEng ? 'Select violating party to sanction:' : 'Bên vi phạm cần xử phạt:'}
                  </label>
                  <select
                    value={violatorSide}
                    onChange={(e) => setViolatorSide(e.target.value as 'initiator' | 'receiver' | 'none')}
                    className="w-full rounded-xl border border-[#221E1A]/10 bg-[#F7F2E9] p-2.5 text-xs text-[#241F1A] focus:border-[#A8321C]/30 focus:outline-none"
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
        title={isEng ? 'Arbitrate Art Trade Dispute' : 'Phán quyết Tranh chấp trao đổi tranh'}
        cancelLabel={isEng ? 'Cancel' : 'Hủy'}
        confirmLabel={isEng ? 'Issue Verdict' : 'Ban hành Phán quyết'}
        confirmLoading={arbitratingSubmitting}
        onConfirm={handleResolveDisputeSubmit}
      >
        {arbitratingDispute && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-3 text-xs space-y-2">
              <div>
                {isEng ? 'Claim: ' : 'Khiếu nại: '}
                <strong className="text-[#241F1A]">
                  {arbitratingDispute.tradeTitle || (isEng ? 'Trade' : 'Giao dịch')}
                </strong>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[#746A5F]">{isEng ? 'Violation Category: ' : 'Phân loại vi phạm: '}</span>
                {(() => {
                  const cat = getCategoryInfo(arbitratingDispute.category, arbitratingDispute.reason, isEng);
                  return (
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${cat.color} ${cat.border}`}
                    >
                      <ShieldAlert size={11} className="shrink-0" />
                      <span>{cat.label}</span>
                    </span>
                  );
                })()}
              </div>
              <div>
                {isEng ? 'Complainant: ' : 'Người khiếu nại: '}
                <span className="text-brand-periwinkle font-semibold">{arbitratingDispute.raisedByName}</span>
              </div>
              <div>
                {isEng ? 'Accused Partner: ' : 'Đối tác bị khiếu nại: '}
                <span className="text-[#A8321C] font-semibold">{arbitratingDispute.partnerName}</span>
              </div>
            </div>

            {/* Decision options */}
            <div className="space-y-2 text-xs">
              <label className="block text-[#746A5F] font-bold mb-1">
                {isEng ? 'Select official arbitration verdict:' : 'Chọn phán quyết chính thức:'}
              </label>
              {[
                {
                  id: 'FaultReceiver',
                  title: isEng
                    ? '🛑 Partner at Fault (FaultReceiver)'
                    : '🛑 Lỗi thuộc về bên bị khiếu nại (Partner Fault)',
                  desc: isEng
                    ? 'Cancel trade, freeze 1 Art Trade slot of the accused partner for 30 days.'
                    : 'Hủy giao dịch, đóng băng 1 lượt trao đổi tranh của bên bị khiếu nại trong 30 ngày.',
                },
                {
                  id: 'FaultInitiator',
                  title: isEng
                    ? '🛑 Complainant at Fault (FaultInitiator)'
                    : '🛑 Lỗi thuộc về bên khiếu nại (Complainant Fault)',
                  desc: isEng
                    ? 'Cancel trade, freeze 1 Art Trade slot of the complainant for 30 days (due to false claim/violation).'
                    : 'Hủy giao dịch, đóng băng 1 lượt trao đổi tranh của bên khởi kiện trong 30 ngày (do báo cáo sai/vi phạm).',
                },
                {
                  id: 'MutualCancel',
                  title: isEng
                    ? '🤝 Mutual Cancellation (MutualCancel)'
                    : '🤝 Hòa giải hai bên (Mutual Cancellation)',
                  desc: isEng
                    ? 'Cancel trade without penalty. Unlock trade slots for both artists.'
                    : 'Hủy giao dịch không phạt. Mở khóa lượt cho cả hai bên nghệ sĩ.',
                },
                {
                  id: 'Dismissed',
                  title: isEng
                    ? '❌ Dismiss Dispute Claim (Dismissed)'
                    : '❌ Bác bỏ đơn khiếu nại (Dismissed)',
                  desc: isEng
                    ? 'No copyright infringement or bad faith found. Close the dispute claim.'
                    : 'Không phát hiện vi phạm bản quyền hay gian lận. Đóng đơn khiếu nại.',
                },
              ].map((opt) => (
                <label
                  key={opt.id}
                  className={`block rounded-2xl border p-3 cursor-pointer transition ${resolutionChoice === opt.id
                      ? 'border-[#A8321C]/30 bg-[#A8321C]/10 text-[#241F1A]'
                      : 'border-[#221E1A]/10 bg-[#FFFCF6] text-[#746A5F] hover:bg-[#FFFCF6]'
                    }`}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="resolution"
                      checked={resolutionChoice === opt.id}
                      onChange={() => setResolutionChoice(opt.id as TradeDisputeResolutionType)}
                    />
                    <span className="font-bold">{opt.title}</span>
                  </div>
                  <p className="mt-1 pl-5 text-[11px] text-[#746A5F]">{opt.desc}</p>
                </label>
              ))}
            </div>

            {/* Admin Note */}
            <div>
              <label className="block text-[#746A5F] mb-1 text-xs font-semibold">
                {isEng
                  ? 'Administrator arbitration verdict note (required):'
                  : 'Ghi chú phán quyết của Quản trị viên (bắt buộc):'}
              </label>
              <textarea
                rows={3}
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                placeholder={
                  isEng
                    ? 'State the violation basis, AI artwork evidence, or initial agreed terms...'
                    : 'Nêu rõ căn cứ vi phạm, bằng chứng tranh AI hoặc thỏa thuận ban đầu...'
                }
                className="w-full rounded-xl border border-[#221E1A]/10 bg-[#FFFCF6] p-3 text-xs text-[#241F1A] focus:border-[#A8321C]/30 focus:outline-none"
              />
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#F0E7D8]/90 backdrop-blur-xl p-4 sm:p-8"
          onClick={() => setLightboxUrl(null)}
        >
          <div
            className="relative flex flex-col max-h-[90vh] max-w-4xl w-full rounded-3xl border border-[#221E1A]/10 bg-[#FFFCF6] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-end p-4 border-b border-[#221E1A]/10">
              <button
                onClick={() => setLightboxUrl(null)}
                className="flex size-8 items-center justify-center rounded-full bg-[#F0E7D8] text-[#746A5F] hover:text-[#241F1A]"
              >
                <X size={16} />
              </button>
            </div>
            <div className="relative flex-1 min-h-[60vh] w-full bg-[#E5D8C2] p-4">
              <Image src={lightboxUrl} alt="Enlarged Artwork" fill unoptimized className="object-contain" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
