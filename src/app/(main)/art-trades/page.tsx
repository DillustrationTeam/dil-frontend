'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  Plus,
  MessageSquare,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldCheck,
  AlertTriangle,
  ArrowLeftRight,
  ChevronRight,
  Search,
  RefreshCw,
} from 'lucide-react';
import { artTradeService } from '@/services/art-trade.service';
import { ArtTradeSummaryDto, TradeSlotStatusDto, TradeStatus } from '@/types/art-trade.types';
import { useAuthStore } from '@/store/use-auth-store';
import { useLanguage } from '@/context/language-context';
import { formatUniformDate } from '@/lib/date-utils';
import toast from 'react-hot-toast';

function isStatus(status: TradeStatus | number | string, target: TradeStatus, numVal: number): boolean {
  if (typeof status === 'number') return status === numVal;
  if (typeof status === 'string') return status.toLowerCase() === target.toLowerCase();
  return false;
}

const isProposedStatus = (s: TradeStatus | number) => isStatus(s, 'Proposed', 1);
const isAcceptedStatus = (s: TradeStatus | number) => isStatus(s, 'Accepted', 2);
const isBothSubmittedStatus = (s: TradeStatus | number) => isStatus(s, 'BothSubmitted', 3);
const isCompletedStatus = (s: TradeStatus | number) => isStatus(s, 'Completed', 4);
const isRejectedStatus = (s: TradeStatus | number) => isStatus(s, 'Rejected', 5);
const isCancelledStatus = (s: TradeStatus | number) => isStatus(s, 'Cancelled', 6);
const isDisputedStatus = (s: TradeStatus | number) => isStatus(s, 'Disputed', 7);

type FilterTab = 'ALL' | 'ACTIVE' | 'PROPOSALS' | 'COMPLETED' | 'DISPUTED';

export default function MyArtTradesPage() {
  const { user, roles } = useAuthStore();
  const { lang } = useLanguage();
  const isVi = lang === 'VIE';
  const [trades, setTrades] = useState<ArtTradeSummaryDto[]>([]);
  const [slotStatus, setSlotStatus] = useState<TradeSlotStatusDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [respondingId, setRespondingId] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<FilterTab>('ALL');
  const [sortBy, setSortBy] = useState<string>('latest');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 5;

  const isCreator = roles.some((r) => r.toLowerCase() === 'creator');
  const isAdmin = roles.some(
    (r) => r.toLowerCase() === 'administrator' || r.toLowerCase() === 'admin' || r.toLowerCase() === 'moderator'
  );
  const canUseArtTrade = isCreator && !isAdmin;

  const fetchData = async () => {
    setLoading(true);
    try {
      const [tradesRes, slotRes] = await Promise.all([
        artTradeService.getMyTrades(undefined, 1, 100),
        artTradeService.getMySlotStatus(),
      ]);
      setTrades(tradesRes.items || []);
      setSlotStatus(slotRes);
    } catch (error) {
      console.error('Failed to load art trades:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user && canUseArtTrade) {
      fetchData();
    } else if (user) {
      setLoading(false);
    }
  }, [user, canUseArtTrade]);

  const handleQuickRespond = async (tradeId: string, accept: boolean) => {
    setRespondingId(tradeId);
    try {
      await artTradeService.respond(tradeId, { accept });
      toast.success(
        accept
          ? isVi
            ? 'Đã chấp nhận đề xuất trao đổi!'
            : 'Art Trade proposal accepted!'
          : isVi
            ? 'Đã từ chối đề xuất trao đổi.'
            : 'Proposal declined.'
      );
      fetchData();
    } catch (error: unknown) {
      const err = error as { response?: { data?: { detail?: string; message?: string } } };
      toast.error(
        err?.response?.data?.detail ||
          err?.response?.data?.message ||
          (isVi ? 'Không thể phản hồi đề xuất' : 'Failed to respond')
      );
    } finally {
      setRespondingId(null);
    }
  };

  const processedTrades = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    const list = trades.filter((t) => {
      if (statusFilter === 'ACTIVE') {
        const isAccepted =
          isAcceptedStatus(t.status) ||
          (isProposedStatus(t.status) && t.role?.toLowerCase() !== 'initiator' && !!t.receiverAcceptedAt);
        if (!isAccepted && !isBothSubmittedStatus(t.status)) return false;
      } else if (statusFilter === 'PROPOSALS') {
        const isUnacceptedProposed = isProposedStatus(t.status) && !t.receiverAcceptedAt;
        if (!isUnacceptedProposed) return false;
      } else if (statusFilter === 'COMPLETED') {
        if (!isCompletedStatus(t.status)) return false;
      } else if (statusFilter === 'DISPUTED') {
        if (!isDisputedStatus(t.status) && !isCancelledStatus(t.status) && !isRejectedStatus(t.status)) {
          return false;
        }
      }

      if (query) {
        const matchTitle = t.title.toLowerCase().includes(query);
        const matchPartner = (t.partner?.fullName || '').toLowerCase().includes(query);
        const matchId = t.id.toLowerCase().includes(query);
        if (!matchTitle && !matchPartner && !matchId) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'latest') {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (sortBy === 'oldest') {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
      if (sortBy === 'deadline') {
        const dA = a.submissionDeadlineAt ? new Date(a.submissionDeadlineAt).getTime() : Number.MAX_SAFE_INTEGER;
        const dB = b.submissionDeadlineAt ? new Date(b.submissionDeadlineAt).getTime() : Number.MAX_SAFE_INTEGER;
        return dA - dB;
      }
      if (sortBy === 'initiator_only') {
        const aIs = a.role?.toLowerCase() === 'initiator' ? 0 : 1;
        const bIs = b.role?.toLowerCase() === 'initiator' ? 0 : 1;
        if (aIs !== bIs) return aIs - bIs;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (sortBy === 'receiver_only') {
        const aIs = a.role?.toLowerCase() === 'receiver' ? 0 : 1;
        const bIs = b.role?.toLowerCase() === 'receiver' ? 0 : 1;
        if (aIs !== bIs) return aIs - bIs;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (sortBy === 'title_asc') {
        return a.title.localeCompare(b.title);
      }
      return 0;
    });

    return list;
  }, [trades, searchQuery, statusFilter, sortBy]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(processedTrades.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedTrades = processedTrades.slice((safePage - 1) * pageSize, safePage * pageSize);

  const renderStatusBadge = (trade: ArtTradeSummaryDto) => {
    const isInitiator = trade.role?.toLowerCase() === 'initiator';
    if (isProposedStatus(trade.status)) {
      if (!isInitiator && trade.receiverAcceptedAt) {
        return (
          <span className="st b">
            <Clock className="w-3 h-3" />
            {isVi ? 'Đang thực hiện (Đã nhận)' : 'In Progress (Accepted)'}
          </span>
        );
      }
      return (
        <span className="st y">
          <Clock className="w-3 h-3" />
          {isInitiator
            ? isVi
              ? 'Chờ đối tác phản hồi'
              : 'Waiting for Partner'
            : isVi
              ? 'Đề nghị mới'
              : 'Action Required'}
        </span>
      );
    }
    if (isAcceptedStatus(trade.status)) {
      return (
        <span className="st b">
          <ArrowLeftRight className="w-3 h-3" />
          {isVi ? 'Đang vẽ' : 'In Progress'}
        </span>
      );
    }
    if (isBothSubmittedStatus(trade.status)) {
      return (
        <span className="st b">
          <ShieldCheck className="w-3 h-3" />
          {isVi ? 'Chờ xác nhận' : 'Ready to Confirm'}
        </span>
      );
    }
    if (isCompletedStatus(trade.status)) {
      return (
        <span className="st g">
          <CheckCircle2 className="w-3 h-3" />
          {isVi ? 'Hoàn thành' : 'Completed'}
        </span>
      );
    }
    if (isRejectedStatus(trade.status)) {
      return (
        <span className="st r">
          <XCircle className="w-3 h-3" />
          {isVi ? 'Đã từ chối' : 'Declined'}
        </span>
      );
    }
    if (isCancelledStatus(trade.status)) {
      return (
        <span className="st r">
          <XCircle className="w-3 h-3" />
          {isVi ? 'Đã hủy' : 'Cancelled'}
        </span>
      );
    }
    if (isDisputedStatus(trade.status)) {
      return (
        <span className="st r">
          <AlertTriangle className="w-3 h-3" />
          {isVi ? 'Đang tranh chấp' : 'Disputed'}
        </span>
      );
    }
    return <span className="st y">{String(trade.status)}</span>;
  };

  if (!loading && !canUseArtTrade) {
    return (
      <>
        <div className="pagehead">
          <h1>{isVi ? 'Trao đổi của tôi' : 'Art Trade Center'}</h1>
        </div>
        <section
          className="card panel"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: 'calc(100vh - 220px)',
          }}
        >
          <div className="empty" style={{ padding: '42px 24px', width: '100%' }}>
            <div className="ico">
              <ArrowLeftRight className="w-6 h-6" />
            </div>
            <b>{isVi ? 'Tính năng dành cho Creator đã xác minh' : 'Creator Feature Only'}</b>
            <small>
              {isVi
                ? 'Trao đổi tác phẩm 1–1 (Art Trade) dành riêng cho tài khoản Họa sĩ (Creator) đã xác minh hồ sơ.'
                : 'Peer-to-peer Art Trades are exclusively available to verified Creators.'}
            </small>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'center' }}>
              <Link href="/become-creator" className="btn primary">
                {isVi ? 'Đăng ký làm Creator' : 'Become a Creator'}
              </Link>
              <Link href="/explore" className="btn">
                {isVi ? 'Khám phá tác phẩm' : 'Explore Marketplace'}
              </Link>
            </div>
          </div>
        </section>
      </>
    );
  }

  return (
    <>
      <div className="pagehead">
        <h1>{isVi ? 'Trao đổi của tôi' : 'My Art Trades'}</h1>
        <div className="actions">
          <button
            type="button"
            className="btn"
            onClick={fetchData}
            disabled={loading}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            {isVi ? 'Làm mới' : 'Refresh'}
          </button>
          <Link href="/art-trades/create" className="btn primary">
            <Plus className="w-4 h-4" />
            {isVi ? 'Tạo đề nghị trao đổi' : 'Propose New Trade'}
          </Link>
        </div>
      </div>

      <p className="muted" style={{ margin: '-6px 0 0' }}>
        {isVi
          ? 'Quản lý các lượt trao đổi tranh ngang hàng giữa các họa sĩ, phản hồi đề xuất và theo dõi tiến trình.'
          : 'Manage peer-to-peer artist trades, respond to proposals, and track artwork delivery.'}
      </p>

      {slotStatus && (
        <div className="card quota">
          <span className="chipico">
            <ShieldCheck className="w-5 h-5" />
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <b>
              {isVi ? 'Hạn mức lượt trao đổi:' : 'Trade Slots:'}{' '}
              <span style={{ color: 'var(--accent)' }}>
                {slotStatus.activeTradesCount} / {slotStatus.totalSlots}{' '}
                {isVi ? 'đang chạy' : 'active'}
              </span>
            </b>
            <small>
              {isVi
                ? `Họa sĩ có thể tham gia tối đa ${slotStatus.totalSlots} lượt trao đổi cùng lúc. Số lượt còn trống: ${slotStatus.availableSlots}${
                    slotStatus.frozenSlotsCount > 0 ? ` · Đang đóng băng: ${slotStatus.frozenSlotsCount}` : ''
                  }`
                : `Maximum ${slotStatus.totalSlots} concurrent trades allowed. Available: ${slotStatus.availableSlots}${
                    slotStatus.frozenSlotsCount > 0 ? ` · Frozen: ${slotStatus.frozenSlotsCount}` : ''
                  }`}
            </small>
          </div>
          {slotStatus.frozenSlotsCount > 0 ? (
            <span className="st r">
              <AlertTriangle className="w-3 h-3" />
              {isVi ? `${slotStatus.frozenSlotsCount} lượt bị khóa` : `${slotStatus.frozenSlotsCount} Frozen`}
            </span>
          ) : slotStatus.canTrade ? (
            <span className="st g">
              <CheckCircle2 className="w-3 h-3" />
              {isVi ? 'Bảo vệ ký quỹ & sẵn sàng' : 'Escrow Protected & Ready'}
            </span>
          ) : (
            <span className="st y">
              <Clock className="w-3 h-3" />
              {isVi ? 'Đã dùng hết lượt' : 'Slots Full'}
            </span>
          )}
        </div>
      )}

      {slotStatus && slotStatus.frozenDetails?.length > 0 && (
        <div className="box warn" style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--err)' }} />
          <div style={{ fontSize: '13px' }}>
            <b>{isVi ? 'Lượt trao đổi bị đóng băng:' : 'Frozen Slots Notice:'}</b>{' '}
            {slotStatus.frozenDetails.map((f, idx) => (
              <span key={f.freezeId}>
                {idx > 0 ? ' · ' : ''}
                {isVi
                  ? `Còn ${f.daysRemaining} ngày${f.reason ? ` (${f.reason})` : ''}`
                  : `${f.daysRemaining}d left${f.reason ? ` (${f.reason})` : ''}`}
              </span>
            ))}
          </div>
        </div>
      )}

      <section className="card tcard">
        <div className="thead">
          <div className="r">
            <label className="search" style={{ flex: 1, minWidth: '220px', width: 'auto' }}>
              <Search className="w-4 h-4" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isVi
                    ? 'Tìm theo tên đề xuất trao đổi, tên đối tác, mã giao dịch…'
                    : 'Search by trade title, partner name, or ID…'
                }
              />
            </label>
            <div className="tools">
              <select
                className="inp"
                style={{ width: '180px' }}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as FilterTab)}
                aria-label={isVi ? 'Lọc trạng thái' : 'Filter status'}
              >
                <option value="ALL">{isVi ? 'Tất cả trạng thái' : 'All Statuses'}</option>
                <option value="ACTIVE">{isVi ? 'Đang thực hiện' : 'In Progress'}</option>
                <option value="PROPOSALS">{isVi ? 'Đề xuất chờ duyệt' : 'Proposals'}</option>
                <option value="COMPLETED">{isVi ? 'Đã hoàn tất' : 'Completed'}</option>
                <option value="DISPUTED">{isVi ? 'Hủy / Tranh chấp' : 'Cancelled / Disputed'}</option>
              </select>
              <select
                className="inp"
                style={{ width: '180px' }}
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                aria-label={isVi ? 'Sắp xếp' : 'Sort'}
              >
                <option value="latest">{isVi ? 'Mới nhất' : 'Newest First'}</option>
                <option value="oldest">{isVi ? 'Cũ nhất' : 'Oldest First'}</option>
                <option value="deadline">{isVi ? 'Hạn nộp gần nhất' : 'Deadline: Soonest'}</option>
                <option value="initiator_only">{isVi ? 'Vai trò: Bạn đề xuất trước' : 'Initiator First'}</option>
                <option value="receiver_only">{isVi ? 'Vai trò: Đối tác đề xuất trước' : 'Receiver First'}</option>
                <option value="title_asc">{isVi ? 'Tên A – Z' : 'Title A – Z'}</option>
              </select>
            </div>
          </div>
        </div>

        <div className="muted" style={{ fontSize: '13px', padding: '12px 20px 0' }}>
          {isVi
            ? `Hiển thị ${paginatedTrades.length} trên tổng số ${processedTrades.length} lượt trao đổi`
            : `Showing ${paginatedTrades.length} of ${processedTrades.length} trades`}
        </div>

        {loading ? (
          <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                style={{
                  height: '76px',
                  borderRadius: '14px',
                  background: 'var(--bg-muted)',
                  border: '1px solid var(--line)',
                }}
              />
            ))}
          </div>
        ) : paginatedTrades.length === 0 ? (
          <div className="empty" style={{ padding: '48px 24px' }}>
            <div className="ico">
              <ArrowLeftRight className="w-6 h-6" />
            </div>
            <b>
              {trades.length === 0
                ? isVi
                  ? 'Chưa có lượt trao đổi nào'
                  : 'No Art Trades Yet'
                : isVi
                  ? 'Không tìm thấy giao dịch phù hợp'
                  : 'No matching trades found'}
            </b>
            <small>
              {trades.length === 0
                ? isVi
                  ? 'Gửi lời mời trao đổi tác phẩm 1–1 với họa sĩ khác.'
                  : 'Collaborate with another verified Creator in a protected peer-to-peer trade.'
                : isVi
                  ? 'Thử đổi từ khóa tìm kiếm hoặc bộ lọc trạng thái.'
                  : 'Try adjusting your search query or status filter.'}
            </small>
            {trades.length === 0 ? (
              <Link href="/art-trades/create" className="btn primary">
                <Plus className="w-4 h-4" />
                {isVi ? 'Tạo đề nghị trao đổi' : 'Propose New Trade'}
              </Link>
            ) : (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('ALL');
                }}
              >
                {isVi ? 'Xóa bộ lọc' : 'Reset Filters'}
              </button>
            )}
          </div>
        ) : (
          <div className="rows">
            {paginatedTrades.map((trade) => {
              const isInitiator = trade.role?.toLowerCase() === 'initiator';
              const isPendingProposalForMe =
                isProposedStatus(trade.status) && !isInitiator && !trade.receiverAcceptedAt;
              const isDone = isCompletedStatus(trade.status);
              const partnerName = trade.partner?.fullName || (isVi ? 'Họa sĩ' : 'Creator');
              const initials = partnerName.slice(0, 2).toUpperCase();

              return (
                <div key={trade.id} className="tg" style={{ padding: '14px 20px' }}>
                  <div style={{ display: 'flex', gap: '12px', alignItems: 'center', minWidth: 0 }}>
                    {trade.partner?.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={trade.partner.avatarUrl}
                        alt={partnerName}
                        style={{
                          width: '42px',
                          height: '42px',
                          borderRadius: '12px',
                          objectFit: 'cover',
                          border: '1px solid var(--line)',
                          flexShrink: 0,
                        }}
                      />
                    ) : (
                      <span className="av" style={{ width: '42px', height: '42px', fontSize: '13px', flexShrink: 0 }}>
                        {initials}
                      </span>
                    )}

                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                        {renderStatusBadge(trade)}
                        <span className="muted" style={{ fontSize: '12px' }}>
                          {isInitiator
                            ? isVi
                              ? 'Bạn đề xuất'
                              : 'You initiated'
                            : isVi
                              ? 'Đối tác đề xuất'
                              : 'Partner initiated'}
                        </span>
                      </div>
                      <Link
                        href={`/art-trades/${trade.id}`}
                        style={{ display: 'block', marginTop: '4px', fontWeight: 700, color: 'var(--ink)' }}
                      >
                        {trade.title}
                      </Link>
                      <small style={{ display: 'block', marginTop: '2px', color: 'var(--muted)' }}>
                        {isVi ? 'Đối tác:' : 'Partner:'}{' '}
                        <b style={{ display: 'inline', fontSize: '12.5px', color: 'var(--ink)' }}>{partnerName}</b>
                        {trade.submissionDeadlineAt
                          ? ` · ${isVi ? 'Hạn nộp:' : 'Due:'} ${formatUniformDate(trade.submissionDeadlineAt)}`
                          : ` · ${formatUniformDate(trade.createdAt)}`}
                      </small>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <Link
                      href={`/art-trades/${trade.id}?tab=chat`}
                      className="btn sm icon"
                      aria-label={isVi ? 'Nhắn tin' : 'Chat'}
                      title={isVi ? 'Nhắn tin' : 'Chat'}
                    >
                      <MessageSquare className="w-4 h-4" />
                    </Link>

                    {isPendingProposalForMe ? (
                      <>
                        <button
                          type="button"
                          className="btn sm"
                          disabled={respondingId === trade.id}
                          onClick={() => handleQuickRespond(trade.id, false)}
                        >
                          {isVi ? 'Từ chối' : 'Decline'}
                        </button>
                        <button
                          type="button"
                          className="btn primary sm"
                          disabled={respondingId === trade.id}
                          onClick={() => handleQuickRespond(trade.id, true)}
                        >
                          {isVi ? 'Chấp nhận' : 'Accept'}
                        </button>
                      </>
                    ) : isDone ? (
                      <Link href={`/art-trades/${trade.id}`} className="btn sm">
                        {isVi ? 'Xem kết quả trao đổi' : 'View Result'}
                        <ChevronRight className="w-4 h-4" />
                      </Link>
                    ) : (
                      <Link href={`/art-trades/${trade.id}`} className="btn sm">
                        {isProposedStatus(trade.status)
                          ? isVi
                            ? 'Xem đề nghị'
                            : 'View Proposal'
                          : isVi
                            ? 'Chi tiết'
                            : 'Open'}
                        <ChevronRight className="w-4 h-4" />
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="pager">
          <span className="muted">
            {isVi
              ? `Hiển thị ${processedTrades.length ? (safePage - 1) * pageSize + 1 : 0} – ${
                  (safePage - 1) * pageSize + paginatedTrades.length
                } trên tổng số ${processedTrades.length} giao dịch`
              : `Showing ${processedTrades.length ? (safePage - 1) * pageSize + 1 : 0} – ${
                  (safePage - 1) * pageSize + paginatedTrades.length
                } of ${processedTrades.length}`}
          </span>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button
              type="button"
              className="btn sm"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            >
              ‹ {isVi ? 'Trước' : 'Prev'}
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
              <button
                key={page}
                type="button"
                className={`btn sm ${page === safePage ? 'primary' : ''}`}
                onClick={() => setCurrentPage(page)}
              >
                {page}
              </button>
            ))}
            <button
              type="button"
              className="btn sm"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            >
              {isVi ? 'Sau' : 'Next'} ›
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
