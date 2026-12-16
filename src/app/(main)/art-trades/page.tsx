'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  ArrowLeftRight,
  Plus,
  Clock,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  XCircle,
  ChevronRight,
  ChevronLeft,
  ShieldCheck,
  Loader2,
  Palette,
  RotateCcw,
  MessageSquare,
} from 'lucide-react';
import { artTradeService } from '@/services/art-trade.service';
import { ArtTradeSummaryDto, TradeSlotStatusDto, TradeStatus } from '@/types/art-trade.types';
import { EventSearchFilterBar } from '@/features/event';
import { useAuthStore } from '@/store/use-auth-store';
import { useLanguage } from '@/context/language-context';
import { formatUniformDate } from '@/lib/date-utils';
import toast from 'react-hot-toast';

export default function MyTradesPage() {
  const currentUser = useAuthStore((state) => state.user);
  const roles = useAuthStore((state) => state.roles);
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  const isCreator = roles.some((r) => r.toLowerCase() === 'creator');
  const isAdmin = roles.some((r) => ['administrator', 'admin', 'moderator'].includes(r.toLowerCase()));

  const [trades, setTrades] = useState<ArtTradeSummaryDto[]>([]);
  const [slotStatus, setSlotStatus] = useState<TradeSlotStatusDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('latest');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 5;
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // Reset page when search or filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, sortBy]);

  // Load trades and slot quota
  useEffect(() => {
    let isMounted = true;

    async function loadData() {
      try {
        setLoading(true);
        const [tradesRes, slotsRes] = await Promise.allSettled([
          artTradeService.getMyTrades(undefined, 1, 100),
          artTradeService.getMySlotStatus(),
        ]);

        if (isMounted) {
          if (tradesRes.status === 'fulfilled') {
            setTrades(tradesRes.value.items || []);
          } else {
            setTrades([]);
          }

          if (slotsRes.status === 'fulfilled') {
            setSlotStatus(slotsRes.value);
          } else {
            setSlotStatus(null);
          }
        }
      } catch (err) {
        console.error('Error loading trades:', err);
        if (isMounted) setTrades([]);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadData();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleRespond = async (tradeId: string, accept: boolean) => {
    try {
      setActionLoadingId(tradeId);
      await artTradeService.respond(tradeId, { accept });
      toast.success(
        accept
          ? (isVie ? 'Đã chấp nhận đề nghị! Phòng nộp tranh đã mở.' : 'Trade proposal accepted! Drawing phase started.')
          : (isVie ? 'Đã từ chối lời mời trao đổi.' : 'Trade proposal declined.')
      );
      // Refresh
      const updated = await artTradeService.getMyTrades(undefined, 1, 100);
      setTrades(updated.items || []);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to process response.';
      toast.error(msg);
    } finally {
      setActionLoadingId(null);
    }
  };

  const isProposedStatus = (s: unknown) => s === 'Proposed' || s === 1 || s === '1';
  const isAcceptedStatus = (s: unknown) => s === 'Accepted' || s === 2 || s === '2';
  const isBothSubmittedStatus = (s: unknown) => s === 'BothSubmitted' || s === 3 || s === '3';
  const isCompletedStatus = (s: unknown) => s === 'Completed' || s === 4 || s === '4';
  const isDisputedStatus = (s: unknown) => s === 'Disputed' || s === 7 || s === '7';
  const isCancelledStatus = (s: unknown) => s === 'Cancelled' || s === 6 || s === '6' || s === 'Rejected' || s === 5 || s === '5';

  const getStatusBadge = (status: TradeStatus, receiverAcceptedAt?: string | null) => {
    if (isDisputedStatus(status)) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#A8321C]/15 text-[#A8321C] border border-[#A8321C]/40">
          <AlertCircle className="w-3 h-3" /> {isVie ? 'Khiếu nại' : 'Under Dispute'}
        </span>
      );
    }
    if (isCompletedStatus(status)) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#2F6B63]/15 text-[#2F6B63] border border-[#2F6B63]/40">
          <CheckCircle2 className="w-3 h-3" /> {isVie ? 'Hoàn thành' : 'Completed'}
        </span>
      );
    }
    if (isCancelledStatus(status)) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FFFCF6] text-[#746A5F] border border-[#221E1A]/10">
          <XCircle className="w-3 h-3" /> {isVie ? 'Đã hủy' : 'Cancelled'}
        </span>
      );
    }
    if (isBothSubmittedStatus(status)) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#5F3F86]/15 text-[#5F3F86] border border-[#5F3F86]/40">
          <CheckCircle2 className="w-3 h-3" /> {isVie ? 'Cả hai đã nộp' : 'Both Submitted'}
        </span>
      );
    }
    if (isAcceptedStatus(status) || (isProposedStatus(status) && !!receiverAcceptedAt)) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#2C5A86]/15 text-[#2C5A86] border border-[#2C5A86]/40">
          <Clock className="w-3 h-3" /> {isVie ? 'Đang thực hiện' : 'In Progress'}
        </span>
      );
    }
    if (isProposedStatus(status)) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#8A6A1F]/15 text-[#8A6A1F] border border-[#8A6A1F]/40">
          <Clock className="w-3 h-3" /> {isVie ? 'Chờ xác nhận' : 'Proposal Pending'}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FFFCF6] text-[#6E6459] border border-[#221E1A]/10">
        {status}
      </span>
    );
  };

  const filteredTrades = useMemo(() => {
    let list = [...trades];

    // 1. Search Query Filter (Title, Partner name, or Trade ID)
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((trade) => {
        const titleMatch = trade.title?.toLowerCase().includes(q);
        const partnerNameMatch = trade.partner?.fullName?.toLowerCase().includes(q);
        const idMatch = trade.id?.toLowerCase().includes(q);
        return titleMatch || partnerNameMatch || idMatch;
      });
    }

    // 2. Status Filter
    if (statusFilter && statusFilter !== 'ALL') {
      switch (statusFilter) {
        case 'ACTIVE':
          list = list.filter((trade) => isAcceptedStatus(trade.status) || isBothSubmittedStatus(trade.status) || (isProposedStatus(trade.status) && !!trade.receiverAcceptedAt));
          break;
        case 'PROPOSALS':
          list = list.filter((trade) => isProposedStatus(trade.status) && !trade.receiverAcceptedAt);
          break;
        case 'COMPLETED':
          list = list.filter((trade) => isCompletedStatus(trade.status));
          break;
        case 'DISPUTED':
          list = list.filter((trade) => isDisputedStatus(trade.status) || isCancelledStatus(trade.status));
          break;
      }
    }

    // 3. Sort & Role Filter
    if (sortBy === 'oldest') {
      list.sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime());
    } else if (sortBy === 'deadline') {
      list.sort((a, b) => {
        const tA = a.submissionDeadlineAt ? new Date(a.submissionDeadlineAt).getTime() : Infinity;
        const tB = b.submissionDeadlineAt ? new Date(b.submissionDeadlineAt).getTime() : Infinity;
        return tA - tB;
      });
    } else if (sortBy === 'initiator_only') {
      list = list.filter((t) => t.role?.toLowerCase() === 'initiator');
    } else if (sortBy === 'receiver_only') {
      list = list.filter((t) => t.role?.toLowerCase() !== 'initiator');
    } else if (sortBy === 'title_asc') {
      list.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    } else {
      // Default: Latest created first
      list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    }

    return list;
  }, [trades, searchQuery, statusFilter, sortBy]);

  const totalItems = filteredTrades.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

  const paginatedTrades = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredTrades.slice(start, start + pageSize);
  }, [filteredTrades, currentPage, pageSize]);

  if (!isCreator && !isAdmin) {
    return (
      <div className="w-full max-w-2xl mx-auto px-4 py-16 text-center">
        <div className="glass-container rounded-3xl p-8 md:p-12 shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-brand-periwinkle/10 border border-brand-periwinkle/25 text-brand-periwinkle flex items-center justify-center mx-auto mb-5">
            <Palette className="w-8 h-8" />
          </div>
          <h2 className="text-xl md:text-2xl font-bold text-[#241F1A] mb-2 font-h1">
            Art Trading is Exclusive to Creators
          </h2>
          <p className="text-sm text-[#746A5F] mb-6 max-w-md mx-auto">
            Because trading involves exchanging and uploading original artwork, you must be a registered Creator to manage or participate in art trades.
          </p>
          <div className="flex items-center justify-center gap-4">
            <Link
              href="/become-creator"
              className="commission-primary inline-flex items-center gap-2 px-6 py-3 rounded-xl text-xs uppercase tracking-wider shadow-lg transition hover:scale-105"
            >
              <Palette className="w-4 h-4" /> Become a Creator
            </Link>
            <Link
              href="/explore"
              className="px-5 py-3 rounded-xl bg-[#FFFCF6] border border-[#221E1A]/10 text-xs font-semibold text-[#6E6459] hover:text-[#241F1A] transition"
            >
              Explore Artworks
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-6xl mx-auto px-4 py-8">
      {/* Top Banner & Propose Button */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-8 mb-8 border-b border-[#221E1A]/10">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs uppercase tracking-wider text-brand-periwinkle font-semibold flex items-center gap-1.5">
              <ArrowLeftRight className="w-3.5 h-3.5" /> {isVie ? 'Quản lý Trao đổi tác phẩm' : 'Art Trade Management'}
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-[#241F1A] tracking-tight font-h1">
            {isVie ? 'Trao đổi của tôi' : 'My Art Trades'}
          </h1>
          <p className="text-sm text-[#746A5F] mt-1">
            {isVie
              ? 'Quản lý các lượt trao đổi tranh ngang hàng giữa các họa sĩ, phản hồi đề xuất và theo dõi tiến trình.'
              : 'Manage your peer-to-peer artist exchanges, accept proposals, and track active sessions.'}
          </p>
        </div>

        {/* CTA Button: Link to default create art trade */}
        <Link
          href="/art-trades/create"
          className="commission-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-xs uppercase tracking-wider shadow-lg transition hover:scale-105 active:scale-95 shrink-0"
        >
          <Plus className="w-4 h-4" /> {isVie ? 'Tạo đề nghị trao đổi' : 'Propose New Trade'}
        </Link>
      </div>

      {/* Slot Quota Status Card */}
      <div className="glass-container mb-8 p-5 rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-brand-periwinkle/10 border border-brand-periwinkle/25 flex items-center justify-center text-brand-periwinkle">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-[#241F1A] flex items-center gap-2">
              {isVie ? 'Hạn mức lượt trao đổi:' : 'Trade Slots Quota:'}
              <span className="text-brand-periwinkle font-mono text-base">
                {slotStatus?.activeTradesCount ?? 0} / {slotStatus?.totalSlots ?? 2} {isVie ? 'Đang chạy' : 'Active'}
              </span>
            </h4>
            <p className="text-xs text-[#746A5F]">
              {isVie
                ? `Họa sĩ có thể tham gia tối đa ${slotStatus?.totalSlots ?? 2} lượt trao đổi cùng lúc. Số lượt còn trống: `
                : `Creators can run up to ${slotStatus?.totalSlots ?? 2} simultaneous trades to prevent over-commitment. Available slots: `}
              <strong className="text-[#241F1A]">{loading ? '...' : (slotStatus?.availableSlots ?? 0)}</strong>
            </p>
          </div>
        </div>

        {(slotStatus?.frozenSlotsCount ?? 0) > 0 ? (
          <div className="px-3.5 py-1.5 rounded-xl bg-[#A8321C]/15 border border-[#A8321C]/40 text-[#A8321C] text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-[#A8321C]" />
            <span>
              {isVie ? 'Lượt bị đóng băng:' : 'Slots Frozen:'} {slotStatus?.frozenDetails?.[0]?.reason || (isVie ? 'Khiếu nại' : 'Dispute penalty')} ({slotStatus?.frozenSlotsCount} frozen)
            </span>
          </div>
        ) : (
          <div className="text-xs text-[#2F6B63] font-medium flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#2F6B63]/10 border border-[#2F6B63]/30">
            <CheckCircle2 className="w-4 h-4" /> {isVie ? 'Bảo vệ ký quỹ & Sẵn sàng' : 'Escrow Protected & Active'}
          </div>
        )}
      </div>

      {/* Search & Dropdown Filter Bar (Jury Style) */}
      <EventSearchFilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder={
          isVie
            ? 'Tìm theo tên đề xuất trao đổi, tên đối tác...'
            : 'Search by trade title, partner name...'
        }
        statusValue={statusFilter}
        onStatusChange={setStatusFilter}
        statusOptions={[
          { value: 'ALL', label: isVie ? 'Tất cả trạng thái (Mặc định)' : 'All Statuses (Default)' },
          { value: 'ACTIVE', label: isVie ? 'Đang thực hiện' : 'In Progress (Active)' },
          { value: 'PROPOSALS', label: isVie ? 'Đề xuất chờ duyệt' : 'Proposals (Pending)' },
          { value: 'COMPLETED', label: isVie ? 'Đã hoàn tất' : 'Completed' },
          { value: 'DISPUTED', label: isVie ? 'Khiếu nại & Đã hủy' : 'Disputes & Cancelled' },
        ]}
        sortValue={sortBy}
        onSortChange={setSortBy}
        sortOptions={[
          { value: 'latest', label: isVie ? 'Mới nhất (Mặc định)' : 'Latest (Default)' },
          { value: 'oldest', label: isVie ? 'Cũ nhất' : 'Oldest' },
          { value: 'deadline', label: isVie ? 'Hạn nộp gần nhất' : 'Upcoming Deadline' },
          { value: 'initiator_only', label: isVie ? 'Do tôi đề xuất' : 'Proposed by Me' },
          { value: 'receiver_only', label: isVie ? 'Nhận từ đối tác' : 'Received from Partner' },
          { value: 'title_asc', label: isVie ? 'Tiêu đề (A-Z)' : 'Title (A-Z)' },
        ]}
        className="mb-4"
      />

      {/* Filter Status & Counter Info */}
      <div className="flex items-center justify-between gap-3 pb-4 mb-2 text-xs text-[#746A5F]">
        <span>
          {isVie
            ? `Hiển thị ${filteredTrades.length} trên tổng số ${trades.length} lượt trao đổi`
            : `Showing ${filteredTrades.length} of ${trades.length} trade sessions`}
        </span>
        {(searchQuery || statusFilter !== 'ALL' || sortBy !== 'latest') && (
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setStatusFilter('ALL');
              setSortBy('latest');
            }}
            className="inline-flex items-center gap-1.5 text-brand-periwinkle hover:text-[#241F1A] font-medium transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{isVie ? 'Đặt lại bộ lọc' : 'Reset filters'}</span>
          </button>
        )}
      </div>

      {/* Trades List */}
      {loading ? (
        <div className="min-h-[300px] flex flex-col items-center justify-center p-8 text-center text-[#746A5F]">
          <Loader2 className="w-8 h-8 animate-spin text-brand-periwinkle mb-3" />
          <p className="text-xs font-medium">{isVie ? 'Đang tải danh sách trao đổi...' : 'Loading your trades...'}</p>
        </div>
      ) : filteredTrades.length === 0 ? (
        trades.length === 0 ? (
          <div className="glass-container p-12 text-center rounded-3xl max-w-lg mx-auto">
            <ArrowLeftRight className="w-12 h-12 mx-auto mb-3 text-[#746A5F] opacity-60" />
            <h3 className="text-base font-bold text-[#241F1A] mb-1 font-h1">
              {isVie ? 'Chưa có lượt trao đổi nào' : 'No Art Trades Found'}
            </h3>
            <p className="text-xs text-[#746A5F] mb-6">
              {isVie
                ? 'Bạn chưa tham gia lượt trao đổi tranh nào. Hãy bắt đầu tạo một đề nghị trao đổi mới!'
                : 'You do not have any trade sessions yet. Start by proposing a new art trade!'}
            </p>
            <Link
              href="/art-trades/create"
              className="commission-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs shadow-lg transition"
            >
              <Plus className="w-4 h-4" /> {isVie ? 'Tạo đề nghị trao đổi' : 'Propose a Trade'}
            </Link>
          </div>
        ) : (
          <div className="glass-container p-12 text-center rounded-3xl max-w-lg mx-auto space-y-3">
            <ArrowLeftRight className="w-12 h-12 mx-auto mb-2 text-[#746A5F] opacity-60" />
            <h3 className="text-base font-bold text-[#241F1A] font-h1">
              {isVie ? 'Không tìm thấy lượt trao đổi phù hợp' : 'No Matching Trades Found'}
            </h3>
            <p className="text-xs text-[#746A5F] max-w-sm mx-auto">
              {isVie
                ? 'Không có lượt trao đổi nào khớp với từ khóa tìm kiếm hoặc tiêu chí lọc hiện tại của bạn.'
                : 'There are currently no trade sessions matching your search or filter criteria.'}
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('ALL');
                  setSortBy('latest');
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FFFCF6] hover:bg-[#F0E7D8] border border-[#221E1A]/10 text-xs font-semibold text-[#241F1A] transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isVie ? 'Đặt lại bộ lọc' : 'Reset Search & Filters'}</span>
              </button>
            </div>
          </div>
        )
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {paginatedTrades.map((trade) => {
            const isInitiator = trade.role?.toLowerCase() === 'initiator';
            const isAccepted =
              isAcceptedStatus(trade.status) ||
              isBothSubmittedStatus(trade.status) ||
              (!isInitiator && !!trade.receiverAcceptedAt && isProposedStatus(trade.status));
            const isProposed = isProposedStatus(trade.status) && !isAccepted;
            const isPendingProposalForMe = isProposed && !isInitiator && !trade.receiverAcceptedAt;
            const isMyProposalPending = isProposed && isInitiator;

            return (
              <div
                key={trade.id}
                className="glass-container p-5 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
              >
                {/* Trade Left Details */}
                <div className="flex items-start gap-4">
                  {/* Partner Avatar */}
                  <div className="w-12 h-12 rounded-full border-2 border-brand-periwinkle/40 bg-brand-navy flex items-center justify-center shrink-0 overflow-hidden text-sm font-bold text-brand-periwinkle shadow-md">
                    {trade.partner.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={trade.partner.avatarUrl}
                        alt={trade.partner.fullName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      trade.partner.fullName.charAt(0).toUpperCase()
                    )}
                  </div>

                  <div>
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      {getStatusBadge(trade.status, trade.receiverAcceptedAt)}
                      <span className="text-[11px] text-[#746A5F]">
                        {isInitiator
                          ? (isVie ? 'Bạn đề xuất' : 'Proposed by You')
                          : (isVie ? `Nhận từ ${trade.partner.fullName}` : `Received from ${trade.partner.fullName}`)}
                      </span>
                    </div>

                    <h3 className="text-base font-bold text-[#241F1A] font-h1">
                      {trade.title}
                    </h3>

                    <div className="flex items-center gap-3 text-xs text-[#746A5F] mt-1">
                      <span>{isVie ? 'Đối tác:' : 'Partner:'} <strong className="text-[#6E6459]">{trade.partner.fullName}</strong></span>
                      {trade.submissionDeadlineAt && (
                        <span>• {isVie ? 'Hạn nộp:' : 'Deadline:'} {formatUniformDate(trade.submissionDeadlineAt)}</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right Action Buttons */}
                <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#221E1A]/10">
                  {isPendingProposalForMe ? (
                    <>
                      <Link
                        href={`/art-trades/${trade.id}`}
                        className="px-3.5 py-2 rounded-xl bg-[#FFFCF6] hover:bg-[#F0E7D8] text-[#6E6459] text-xs font-semibold border border-[#221E1A]/10 transition"
                      >
                        {isVie ? 'Xem đề nghị' : 'View Proposal'}
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleRespond(trade.id, false)}
                        disabled={actionLoadingId === trade.id}
                        className="px-3 py-2 rounded-xl bg-[#FFFCF6] hover:bg-[#A8321C]/20 hover:text-[#A8321C] text-[#6E6459] text-xs font-semibold border border-[#221E1A]/10 transition disabled:opacity-50"
                      >
                        {isVie ? 'Từ chối' : 'Decline'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRespond(trade.id, true)}
                        disabled={actionLoadingId === trade.id}
                        className="commission-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs shadow-md transition disabled:opacity-50"
                      >
                        {actionLoadingId === trade.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        {isVie ? 'Chấp nhận' : 'Accept'}
                      </button>
                    </>
                  ) : isMyProposalPending ? (
                    <div className="flex items-center gap-2">
                      <div className="text-xs text-[#8A6A1F] italic px-3 py-1.5 rounded-xl bg-[#8A6A1F]/10 border border-[#8A6A1F]/30">
                        {isVie ? 'Chờ đối tác phản hồi' : 'Waiting for response'}
                      </div>
                      <Link
                        href={`/art-trades/${trade.id}`}
                        className="px-3 py-1.5 rounded-xl bg-[#FFFCF6] hover:bg-[#F0E7D8] text-[#6E6459] text-xs font-medium border border-[#221E1A]/10 transition"
                      >
                        {isVie ? 'Xem đề nghị' : 'View Proposal'}
                      </Link>
                    </div>
                  ) : isAccepted ? (
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/art-trades/${trade.id}?tab=chat`}
                        title={isVie ? 'Mở phòng trò chuyện' : 'Open Trade Chat'}
                        className="p-2 rounded-xl bg-brand-periwinkle/10 hover:bg-brand-periwinkle/20 text-brand-periwinkle border border-brand-periwinkle/30 transition hover:scale-105"
                      >
                        <MessageSquare className="w-4 h-4" />
                      </Link>
                      <Link
                        href={`/art-trades/${trade.id}`}
                        className="commission-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs transition shadow-sm"
                      >
                        <span>{isVie ? 'Vào phòng vẽ trao đổi' : 'Enter Trade Room'}</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  ) : isCompletedStatus(trade.status) ? (
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/art-trades/${trade.id}?tab=chat`}
                        title={isVie ? 'Xem lịch sử trò chuyện' : 'View Chat History'}
                        className="p-2 rounded-xl bg-[#FFFCF6] hover:bg-[#F0E7D8] text-[#746A5F] hover:text-[#241F1A] border border-[#221E1A]/10 transition"
                      >
                        <MessageSquare className="w-4 h-4" />
                      </Link>
                      <Link
                        href={`/art-trades/${trade.id}`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2F6B63]/20 hover:bg-[#2F6B63]/12 text-[#2F6B63] hover:text-[#241F1A] border border-[#2F6B63]/40 text-xs font-semibold transition shadow-sm"
                      >
                        <span>{isVie ? 'Xem kết quả trao đổi' : 'View Completed Trade'}</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  ) : isDisputedStatus(trade.status) ? (
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/art-trades/${trade.id}?tab=chat`}
                        title={isVie ? 'Mở phòng trò chuyện' : 'Open Trade Chat'}
                        className="p-2 rounded-xl bg-[#A8321C]/10 hover:bg-[#A8321C]/20 text-[#A8321C] border border-[#A8321C]/40 transition"
                      >
                        <MessageSquare className="w-4 h-4" />
                      </Link>
                      <Link
                        href={`/art-trades/${trade.id}`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#A8321C]/20 hover:bg-[#A8321C]/12 text-[#A8321C] hover:text-[#241F1A] border border-[#A8321C]/40 text-xs font-semibold transition shadow-sm"
                      >
                        <span>{isVie ? 'Xem tranh chấp' : 'View Dispute'}</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/art-trades/${trade.id}?tab=chat`}
                        title={isVie ? 'Mở phòng trò chuyện' : 'Open Trade Chat'}
                        className="p-2 rounded-xl bg-[#FFFCF6] hover:bg-[#F0E7D8] text-[#746A5F] hover:text-[#241F1A] border border-[#221E1A]/10 transition"
                      >
                        <MessageSquare className="w-4 h-4" />
                      </Link>
                      <Link
                        href={`/art-trades/${trade.id}`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFFCF6] hover:bg-[#F0E7D8] text-[#6E6459] border border-[#221E1A]/10 text-xs font-semibold transition shadow-sm"
                      >
                        <span>{isVie ? 'Xem chi tiết' : 'View Details'}</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination Controls */}
      {!loading && totalItems > 0 && (
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[#221E1A]/10 pt-6">
          <p className="text-xs text-[#6E6459]">
            {isVie ? (
              <> Hiển thị <span className="font-semibold text-[#241F1A]">{Math.min((currentPage - 1) * pageSize + 1, totalItems)}</span> -{' '}
                <span className="font-semibold text-[#241F1A]">{Math.min(currentPage * pageSize, totalItems)}</span> trên tổng số{' '}
                <span className="font-semibold text-[#241F1A]">{totalItems}</span> giao dịch </>
            ) : (
              <>
                Showing <span className="font-semibold text-[#241F1A]">{Math.min((currentPage - 1) * pageSize + 1, totalItems)}</span> -{' '}
                <span className="font-semibold text-[#241F1A]">{Math.min(currentPage * pageSize, totalItems)}</span> of{' '}
                <span className="font-semibold text-[#241F1A]">{totalItems}</span> trades
              </>
            )}
          </p>

          {totalPages > 1 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setCurrentPage((p) => Math.max(1, p - 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                disabled={currentPage <= 1}
                className="flex h-9 items-center gap-1.5 rounded-xl border border-[#221E1A]/10 bg-[#FFFCF6] px-3.5 text-xs font-semibold text-[#6E6459] transition hover:border-[#221E1A]/20 hover:bg-[#F0E7D8] hover:text-[#241F1A] disabled:pointer-events-none disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft size={15} />
                <span>{isVie ? 'Trước' : 'Previous'}</span>
              </button>

              <div className="flex items-center gap-1">
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter((p) => p === 1 || p === totalPages || Math.abs(p - currentPage) <= 1)
                  .reduce<(number | string)[]>((acc, p, idx, arr) => {
                    if (idx > 0 && p - (arr[idx - 1] as number) > 1) {
                      acc.push('...');
                    }
                    acc.push(p);
                    return acc;
                  }, [])
                  .map((item, idx) =>
                    item === '...' ? (
                      <span key={`ellipsis-${idx}`} className="px-2 text-xs text-[#6E6459]">
                        ...
                      </span>
                    ) : (
                      <button
                        key={`page-${item}`}
                        type="button"
                        onClick={() => {
                          setCurrentPage(Number(item));
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className={`h-9 min-w-9 rounded-xl px-3 text-xs font-bold transition cursor-pointer ${
                          currentPage === item
                            ? 'bg-brand-periwinkle text-[#FFFCF6] shadow-[0_4px_15px_rgba(167,172,217,0.3)]'
                            : 'border border-[#221E1A]/10 bg-[#FFFCF6] text-[#6E6459] hover:border-[#221E1A]/20 hover:bg-[#F0E7D8] hover:text-[#241F1A]'
                        }`}
                      >
                        {item}
                      </button>
                    )
                  )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setCurrentPage((p) => Math.min(totalPages, p + 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                disabled={currentPage >= totalPages}
                className="flex h-9 items-center gap-1.5 rounded-xl border border-[#221E1A]/10 bg-[#FFFCF6] px-3.5 text-xs font-semibold text-[#6E6459] transition hover:border-[#221E1A]/20 hover:bg-[#F0E7D8] hover:text-[#241F1A] disabled:pointer-events-none disabled:opacity-40 cursor-pointer"
              >
                <span>{isVie ? 'Sau' : 'Next'}</span>
                <ChevronRight size={15} />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
