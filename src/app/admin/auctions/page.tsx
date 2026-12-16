'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import toast from 'react-hot-toast';
import {
  Gavel,
  RefreshCw,
  XCircle,
  ExternalLink,
  ShieldAlert,
  Layers,
  Loader2,
} from 'lucide-react';
import { auctionService, auctionError } from '@/features/auction/services/auction.service';
import { useAuctionHub } from '@/features/auction/hooks/use-auction-hub';
import { AdminAuctionOverviewStats } from '@/features/auction/components/admin-auction-overview-stats';
import { AUCTION_STATUS_QUERY } from '@/features/auction/utils/auction-statistics';
import type {
  AuctionDetailDto,
  AuctionListItemDto,
  AuctionParticipantDto,
  BidDto,
} from '@/features/auction/types/auction.types';
import { useLanguage } from '@/context/language-context';
import { formatUniformDateTime, formatUniformTime } from '@/lib/date-utils';
import {
  AdminDataTable,
  AdminDataTableLabels,
  AdminTableColumn,
} from '@/features/admin/components/shared/admin-data-table';
import { AdminDrawer, AdminDrawerAction } from '@/features/admin/components/shared/admin-drawer';
import { AdminModal } from '@/features/admin/components/shared/admin-modal';
import { StatCards } from '@/features/admin/components/shared/stat-cards';
import { StatusBadge, StatusTone } from '@/features/admin/components/shared/status-badge';

const PAGE_SIZE = 10;

/** 20 trang × 100 = 2000 phiên; chặn vòng lặp vô hạn nếu API trả cursor lỗi. */
const MAX_PAGES = 20;

/** API mặc định ẩn Settled/Cancelled/Completed/Disputed/Expired → truyền đủ chuỗi status mới thấy đủ phiên. */
async function fetchAllAuctions(status: string): Promise<AuctionListItemDto[]> {
  const acc: AuctionListItemDto[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const res = await auctionService.list({ status, sort: 'newest' }, cursor, undefined, 100);
    acc.push(...(res.items ?? []));
    if (!res.nextCursor) break;
    cursor = res.nextCursor ?? undefined;
  }
  return acc;
}

type StatusTabKey = 'ALL' | 'Active' | 'Scheduled' | 'Settled' | 'Ended' | 'Cancelled';

function formatCurrency(val: number | undefined | null, isVie: boolean): string {
  return `${Math.round(val ?? 0).toLocaleString(isVie ? 'vi-VN' : 'en-US')} ₫`;
}

const STATUS_TONE: Record<string, StatusTone> = {
  Active: 'g',
  Scheduled: 'b',
  Settled: 'o',
  Ended: 'n',
  Cancelled: 'r',
};

function getStatusLabel(status: string, isVie: boolean): string {
  switch (status) {
    case 'Active':
      return isVie ? 'Đang diễn ra' : 'Active';
    case 'Scheduled':
      return isVie ? 'Sắp diễn ra' : 'Scheduled';
    case 'Settled':
      return isVie ? 'Đã chốt phiên' : 'Settled';
    case 'Ended':
      return isVie ? 'Đã kết thúc' : 'Ended';
    case 'Cancelled':
      return isVie ? 'Đã huỷ' : 'Cancelled';
    default:
      return status;
  }
}

function initialsOf(name: string | null | undefined): string {
  const parts = (name || 'U').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

function formatCompactVnd(val: number): string {
  if (val >= 1_000_000) {
    const m = val / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  if (val >= 1_000) {
    return `${Math.round(val / 1_000)}k`;
  }
  return `${Math.round(val)}`;
}

interface BidChartPoint {
  id: string;
  amount: number;
  label: string;
  time: string;
  isStart?: boolean;
}

function resolveBidderName(
  bid: BidDto,
  participants: AuctionParticipantDto[] | undefined,
  isVie: boolean,
): string {
  return (
    bid.bidder?.fullName ||
    bid.bidderFullName ||
    participants?.find((p) => p.userId === bid.bidderId)?.fullName ||
    (isVie ? 'Người dùng ẩn danh' : 'Anonymous bidder')
  );
}

function BidHistoryLineChart({
  bids,
  participants,
  startPrice,
  startAt,
  isVie,
}: {
  bids: BidDto[];
  participants?: AuctionParticipantDto[];
  startPrice?: number;
  startAt: string;
  isVie: boolean;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const points = useMemo<BidChartPoint[]>(() => {
    const sorted = [...bids].sort(
      (a, b) => new Date(a.placedAt).getTime() - new Date(b.placedAt).getTime(),
    );
    const list: BidChartPoint[] = [];
    if (startPrice != null && startPrice > 0) {
      list.push({
        id: 'start',
        amount: startPrice,
        label: isVie ? 'Giá khởi điểm' : 'Start price',
        time: startAt,
        isStart: true,
      });
    }
    for (const b of sorted) {
      list.push({
        id: b.bidId,
        amount: b.amount,
        label: resolveBidderName(b, participants, isVie),
        time: b.placedAt,
      });
    }
    return list;
  }, [bids, participants, startPrice, startAt, isVie]);

  if (bids.length === 0) {
    return (
      <div className="box soft muted" style={{ fontSize: 12.5, textAlign: 'center', padding: '18px 12px' }}>
        {isVie ? 'Chưa có dữ liệu đặt giá để vẽ biểu đồ.' : 'No bids yet to plot.'}
      </div>
    );
  }

  const width = 600;
  const height = 165;
  const padLeft = 52;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 26;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const amounts = points.map((p) => p.amount);
  const rawMin = Math.min(...amounts);
  const rawMax = Math.max(...amounts);
  const span = rawMax - rawMin;
  const yMin = span === 0 ? Math.max(0, rawMin * 0.9) : Math.max(0, rawMin - span * 0.12);
  const yMax = span === 0 ? rawMax * 1.1 || 100 : rawMax + span * 0.12;
  const yRange = yMax - yMin || 1;

  const coords = points.map((p, idx) => {
    const x =
      points.length === 1
        ? padLeft + innerW / 2
        : padLeft + (idx / (points.length - 1)) * innerW;
    const y = padTop + innerH - ((p.amount - yMin) / yRange) * innerH;
    return { x, y, ...p };
  });

  const linePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const areaPath =
    coords.length >= 2
      ? `M ${coords[0].x.toFixed(1)},${(padTop + innerH).toFixed(1)} L ${coords
          .map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`)
          .join(' L ')} L ${coords[coords.length - 1].x.toFixed(1)},${(padTop + innerH).toFixed(1)} Z`
      : '';

  const yTicks = [yMin, yMin + yRange / 2, yMax];
  const activePoint = hoveredIdx !== null ? coords[hoveredIdx] ?? null : coords[coords.length - 1];

  return (
    <div className="box" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12, gap: 8, flexWrap: 'wrap' }}>
        <span className="muted">
          {activePoint ? (
            <>
              <b style={{ color: 'var(--ink)' }}>{activePoint.label}</b> ·{' '}
              <b style={{ color: 'var(--accent)' }}>{formatCurrency(activePoint.amount, isVie)}</b>
            </>
          ) : null}
        </span>
        <span className="muted" style={{ fontSize: 11.5 }}>
          {activePoint ? formatUniformDateTime(activePoint.time) : null}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', height: 165, display: 'block', overflow: 'visible' }}
      >
        <defs>
          <linearGradient id="bidAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.18" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>

        {yTicks.map((tick, i) => {
          const y = padTop + innerH - ((tick - yMin) / yRange) * innerH;
          return (
            <g key={i}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="var(--line)"
                strokeDasharray="3 3"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fill="var(--muted)"
                fontSize="10.5"
              >
                {formatCompactVnd(tick)}
              </text>
            </g>
          );
        })}

        {areaPath ? <path d={areaPath} fill="url(#bidAreaGrad)" /> : null}

        {coords.length >= 2 ? (
          <polyline
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={linePoints}
          />
        ) : null}

        {coords.map((c, idx) => {
          const isActive = hoveredIdx === idx || (hoveredIdx === null && idx === coords.length - 1);
          return (
            <g
              key={c.id}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              style={{ cursor: 'pointer' }}
            >
              <circle cx={c.x} cy={c.y} r={10} fill="transparent" />
              <circle
                cx={c.x}
                cy={c.y}
                r={isActive ? 5 : 3.5}
                fill={c.isStart ? '#fff' : 'var(--accent)'}
                stroke="var(--accent)"
                strokeWidth={2}
              />
            </g>
          );
        })}

        <text
          x={padLeft}
          y={height - 6}
          textAnchor="start"
          fill="var(--muted)"
          fontSize="10.5"
        >
          {formatUniformTime(points[0].time)}
        </text>
        <text
          x={width - padRight}
          y={height - 6}
          textAnchor="end"
          fill="var(--muted)"
          fontSize="10.5"
        >
          {formatUniformTime(points[points.length - 1].time)}
        </text>
      </svg>
    </div>
  );
}

export default function AdminAuctionsPage() {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [auctions, setAuctions] = useState<AuctionListItemDto[]>([]);
  const [allAuctions, setAllAuctions] = useState<AuctionListItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<StatusTabKey>('Active');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(0);

  const [inspectedSummary, setInspectedSummary] = useState<AuctionListItemDto | null>(null);
  const [inspectedDetail, setInspectedDetail] = useState<AuctionDetailDto | null>(null);
  const [inspectedBids, setInspectedBids] = useState<BidDto[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);

  const [actionAuction, setActionAuction] = useState<AuctionListItemDto | null>(null);
  const [modalType, setModalType] = useState<'force-settle' | 'cancel' | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchAuctions = async () => {
    setLoading(true);
    try {
      const [tabItems, allItems] = await Promise.all([
        fetchAllAuctions(statusFilter === 'ALL' ? AUCTION_STATUS_QUERY : statusFilter),
        fetchAllAuctions(AUCTION_STATUS_QUERY),
      ]);
      setAuctions(tabItems);
      setAllAuctions(allItems);
    } catch (err) {
      toast.error(auctionError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let ignore = false;
    Promise.all([
      fetchAllAuctions(statusFilter === 'ALL' ? AUCTION_STATUS_QUERY : statusFilter),
      fetchAllAuctions(AUCTION_STATUS_QUERY),
    ])
      .then(([tabItems, allItems]) => {
        if (!ignore) {
          setAuctions(tabItems);
          setAllAuctions(allItems);
        }
      })
      .catch((err) => {
        if (!ignore) {
          toast.error(auctionError(err));
        }
      })
      .finally(() => {
        if (!ignore) {
          setLoading(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, [statusFilter]);

  const handleInspectAuction = async (auction: AuctionListItemDto) => {
    setInspectedSummary(auction);
    setInspectedDetail(null);
    setInspectedBids([]);
    setDetailLoading(true);
    try {
      const res = await auctionService.detail(auction.auctionId);
      setInspectedDetail(res.auction);
      setInspectedBids(res.recentBids || []);
    } catch (err) {
      toast.error(auctionError(err));
    } finally {
      setDetailLoading(false);
    }
  };

  const closeDrawer = () => {
    setInspectedSummary(null);
    setInspectedDetail(null);
    setInspectedBids([]);
  };

  const { status: hubStatus } = useAuctionHub(
    inspectedSummary && inspectedSummary.auctionStatus === 'Active'
      ? inspectedSummary.auctionId
      : null,
    {
      onBidPlaced: (payload) => {
        setInspectedBids((prev) => {
          if (prev.some((b) => b.bidId === payload.bid.bidId)) return prev;
          return [payload.bid, ...prev];
        });
        setInspectedDetail((prev) =>
          prev
            ? {
                ...prev,
                currentPrice: payload.currentPrice,
                bidCount: prev.bidCount + 1,
                endAt: payload.endAt,
                auctionStatus: payload.auctionStatus,
              }
            : prev,
        );
        setInspectedSummary((prev) =>
          prev
            ? {
                ...prev,
                currentPrice: payload.currentPrice,
                bidCount: prev.bidCount + 1,
                endAt: payload.endAt,
                auctionStatus: payload.auctionStatus,
              }
            : prev,
        );
        setAuctions((prev) =>
          prev.map((a) =>
            a.auctionId === payload.auctionId
              ? {
                  ...a,
                  currentPrice: payload.currentPrice,
                  bidCount: a.bidCount + 1,
                  endAt: payload.endAt,
                  auctionStatus: payload.auctionStatus,
                }
              : a,
          ),
        );
      },
      onAuctionExtended: (payload) => {
        setInspectedDetail((prev) => (prev ? { ...prev, endAt: payload.endAt } : prev));
      },
      onStatusChanged: () => {
        if (inspectedSummary) {
          void handleInspectAuction(inspectedSummary);
          void fetchAuctions();
        }
      },
      onAuctionSettled: () => {
        if (inspectedSummary) {
          void handleInspectAuction(inspectedSummary);
          void fetchAuctions();
        }
      },
      onReconnectedRefetch: () => {
        if (inspectedSummary) {
          void handleInspectAuction(inspectedSummary);
        }
      },
    },
  );

  const filteredAuctions = useMemo(() => {
    if (!searchQuery.trim()) return auctions;
    const q = searchQuery.toLowerCase().trim();
    return auctions.filter(
      (a) =>
        a.artwork?.artworkTitle.toLowerCase().includes(q) ||
        a.auctionId.toLowerCase().includes(q) ||
        a.artwork?.style?.toLowerCase().includes(q),
    );
  }, [auctions, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredAuctions.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const paginatedAuctions = useMemo(
    () => filteredAuctions.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE),
    [filteredAuctions, safePage],
  );

  const tabCounts = useMemo(
    () => ({
      ALL: allAuctions.length,
      Active: allAuctions.filter((a) => a.auctionStatus === 'Active').length,
      Scheduled: allAuctions.filter((a) => a.auctionStatus === 'Scheduled').length,
      Settled: allAuctions.filter((a) => a.auctionStatus === 'Settled').length,
      Ended: allAuctions.filter((a) => a.auctionStatus === 'Ended').length,
      Cancelled: allAuctions.filter((a) => a.auctionStatus === 'Cancelled').length,
    }),
    [allAuctions],
  );

  const handleForceSettle = async () => {
    if (!actionAuction) return;
    setSubmitting(true);
    try {
      const res = await auctionService.settle(actionAuction.auctionId, true);
      if (res.winnerId) {
        toast.success(
          isVie
            ? `Đã chốt phiên thành công! Giá cuối: ${formatCurrency(res.finalPrice, true)}. Tác quyền đã được chuyển giao.`
            : `Auction settled! Final price: ${formatCurrency(res.finalPrice, false)}. Commercial rights transferred.`,
          { duration: 5000 },
        );
      } else {
        toast.success(
          isVie
            ? 'Đã kết thúc phiên đấu giá thành công (không có người đặt giá đủ điều kiện).'
            : 'Auction ended successfully (no qualifying bids).',
          { duration: 5000 },
        );
      }
      setModalType(null);
      setActionAuction(null);
      closeDrawer();
      await fetchAuctions();
    } catch (err) {
      toast.error(auctionError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelAuction = async () => {
    if (!actionAuction) return;
    if (!cancelReason.trim()) {
      toast.error(
        isVie ? 'Vui lòng nhập lý do huỷ phiên đấu giá.' : 'Please enter a cancellation reason.',
      );
      return;
    }
    setSubmitting(true);
    try {
      await auctionService.cancel(actionAuction.auctionId, cancelReason.trim());
      toast.success(isVie ? 'Đã huỷ phiên đấu giá thành công.' : 'Auction cancelled successfully.');
      setModalType(null);
      setActionAuction(null);
      closeDrawer();
      setCancelReason('');
      await fetchAuctions();
    } catch (err) {
      toast.error(auctionError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const renderStatusBadge = (status: string) => (
    <StatusBadge label={getStatusLabel(status, isVie)} tone={STATUS_TONE[status] ?? 'n'} />
  );

  const tableLabels: Partial<AdminDataTableLabels> | undefined = isVie
    ? undefined
    : {
        results: 'results',
        noResults: 'No auctions found',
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

  const columns: AdminTableColumn<AuctionListItemDto>[] = [
    {
      key: 'artwork',
      label: isVie ? 'Tác phẩm' : 'Artwork',
      render: (auction) => (
        <div className="who">
          <div className="art sm" style={{ position: 'relative' }}>
            {auction.artwork?.thumbnailUrl || auction.artwork?.imageUrl ? (
              <Image
                src={auction.artwork.thumbnailUrl || auction.artwork.imageUrl || '/weblogo.png'}
                alt={auction.artwork?.artworkTitle || 'Artwork'}
                fill
                unoptimized
                className="object-cover"
              />
            ) : (
              <Layers className="w-4 h-4" style={{ margin: 'auto' }} />
            )}
          </div>
          <span>
            <b>{auction.artwork?.artworkTitle || (isVie ? 'Chưa đặt tên' : 'Untitled')}</b>
            <small className="muted">
              #AUC-{auction.auctionId.slice(0, 8).toUpperCase()}
            </small>
          </span>
        </div>
      ),
    },
    {
      key: 'status',
      label: isVie ? 'Trạng thái' : 'Status',
      render: (a) => renderStatusBadge(a.auctionStatus),
    },
    {
      key: 'price',
      label: isVie ? 'Giá hiện tại' : 'Current Price',
      numeric: true,
      render: (a) => (
        <b style={{ color: 'var(--accent)' }}>
          {a.finalPrice
            ? `${formatCurrency(a.finalPrice, isVie)} (${isVie ? 'giá chốt' : 'final'})`
            : formatCurrency(a.currentPrice, isVie)}
        </b>
      ),
    },
    {
      key: 'bids',
      label: isVie ? 'Lượt đặt giá' : 'Bids',
      render: (a) => (
        <span className="tag">
          {a.bidCount} {isVie ? 'lượt' : a.bidCount === 1 ? 'bid' : 'bids'}
        </span>
      ),
    },
    {
      key: 'endAt',
      label: isVie ? 'Thời gian kết thúc' : 'Ends At',
      render: (a) => <span className="muted">{formatUniformDateTime(a.endAt)}</span>,
    },
    {
      key: 'actions',
      label: isVie ? 'Thao tác' : 'Actions',
      numeric: true,
      render: (auction) => {
        const isActive = auction.auctionStatus === 'Active';
        const isScheduled = auction.auctionStatus === 'Scheduled';
        const canForceSettle = isActive || isScheduled;
        const canCancel = isActive || isScheduled;
        return (
          <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
            {canForceSettle && (
              <button
                type="button"
                className="btn sm"
                title={
                  isVie
                    ? 'Kết thúc phiên và chốt giá ngay lập tức'
                    : 'End auction and settle immediately'
                }
                onClick={(e) => {
                  e.stopPropagation();
                  setActionAuction(auction);
                  setModalType('force-settle');
                }}
              >
                <Gavel className="h-3.5 w-3.5" />
                {isVie ? 'Kết thúc ngay' : 'Force Settle'}
              </button>
            )}
            {canCancel && auction.bidCount === 0 && (
              <button
                type="button"
                className="btn sm danger"
                title={isVie ? 'Huỷ phiên đấu giá' : 'Cancel auction'}
                onClick={(e) => {
                  e.stopPropagation();
                  setActionAuction(auction);
                  setModalType('cancel');
                }}
              >
                <XCircle className="h-3.5 w-3.5" />
                {isVie ? 'Huỷ phiên' : 'Cancel'}
              </button>
            )}
            <Link
              href={`/auctions/${auction.auctionId}`}
              target="_blank"
              className="btn sm"
              title={isVie ? 'Xem trang đấu giá trực tiếp' : 'Open live auction page'}
              onClick={(e) => e.stopPropagation()}
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        );
      },
    },
  ];

  const activeInspection = inspectedDetail ?? inspectedSummary;
  const drawerActions: AdminDrawerAction[] | undefined = activeInspection
    ? [
        ...(activeInspection.auctionStatus === 'Active' ||
        activeInspection.auctionStatus === 'Scheduled'
          ? [
              ...(activeInspection.bidCount === 0
                ? [
                    {
                      label: isVie ? 'Huỷ phiên' : 'Cancel Auction',
                      tone: 'danger' as const,
                      icon: <XCircle className="w-3.5 h-3.5" />,
                      onClick: () => {
                        setActionAuction(activeInspection);
                        setModalType('cancel');
                      },
                    },
                  ]
                : []),
              {
                label: isVie ? 'Kết thúc sớm' : 'Force Settle',
                tone: 'primary' as const,
                icon: <Gavel className="w-3.5 h-3.5" />,
                onClick: () => {
                  setActionAuction(activeInspection);
                  setModalType('force-settle');
                },
              },
            ]
          : []),
      ]
    : undefined;

  const participantCount = inspectedDetail
    ? inspectedDetail.participants.filter((p) => p.role === 'Bidder').length
    : 0;
  const lockedDepositTotal = inspectedBids.reduce(
    (sum, b) =>
      b.bidStatus === 'Leading' || b.bidStatus === 'Active' ? sum + (b.holdAmount ?? 0) : sum,
    0,
  );
  const previewUrl =
    inspectedDetail?.artwork?.imageUrl ||
    inspectedDetail?.artwork?.thumbnailUrl ||
    inspectedSummary?.artwork?.imageUrl ||
    inspectedSummary?.artwork?.thumbnailUrl;

  return (
    <div className="wrap">
      <div className="head">
        <div>
          <div className="crumb">{isVie ? 'Giao dịch' : 'Transactions'}</div>
          <h1>{isVie ? 'Quản trị phiên đấu giá' : 'Auction Management'}</h1>
        </div>
        <div className="tools">
          <Link href="/admin/auctions/risk" className="btn danger">
            <ShieldAlert className="h-3.5 w-3.5" />
            {isVie ? 'Hàng chờ rủi ro' : 'Risk Queue'}
          </Link>
          <button
            type="button"
            className="btn"
            onClick={() => void fetchAuctions()}
            disabled={loading}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            {isVie ? 'Làm mới' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* Thống kê toàn bộ phiên trong hệ thống — nằm trên danh sách phiên */}
      <AdminAuctionOverviewStats />

      <AdminDataTable<AuctionListItemDto>
        title={isVie ? 'Phiên đấu giá' : 'Auctions'}
        rows={paginatedAuctions}
        rowKey={(a) => a.auctionId}
        columns={columns}
        totalCount={filteredAuctions.length}
        tabs={[
          { key: 'ALL', label: isVie ? 'Tất cả' : 'All', count: tabCounts.ALL },
          { key: 'Active', label: isVie ? 'Đang diễn ra' : 'Active', count: tabCounts.Active },
          { key: 'Scheduled', label: isVie ? 'Sắp diễn ra' : 'Scheduled', count: tabCounts.Scheduled },
          { key: 'Settled', label: isVie ? 'Đã chốt' : 'Settled', count: tabCounts.Settled },
          { key: 'Ended', label: isVie ? 'Đã kết thúc' : 'Ended', count: tabCounts.Ended },
          { key: 'Cancelled', label: isVie ? 'Đã hủy' : 'Cancelled', count: tabCounts.Cancelled },
        ]}
        activeTab={statusFilter}
        onTabChange={(key) => {
          setStatusFilter(key as StatusTabKey);
          setPage(0);
        }}
        searchValue={searchQuery}
        onSearchChange={(val) => {
          setSearchQuery(val);
          setPage(0);
        }}
        searchPlaceholder={isVie ? 'Tìm theo tên tranh, mã phiên…' : 'Search artwork title, ID…'}
        labels={tableLabels}
        page={safePage}
        pageSize={PAGE_SIZE}
        onPageChange={setPage}
        onRowClick={(a) => void handleInspectAuction(a)}
        loading={loading}
        emptyTitle={
          isVie ? 'Không tìm thấy phiên đấu giá nào phù hợp' : 'No matching auctions found'
        }
        emptyHint={
          isVie
            ? 'Chưa có dữ liệu phù hợp.'
            : 'Try adjusting the status tab or search query.'
        }
      />

      {/* Inspection Drawer */}
      <AdminDrawer
        open={!!inspectedSummary}
        onClose={closeDrawer}
        wide
        title={
          activeInspection?.artwork?.artworkTitle ||
          (isVie ? 'Chi tiết phiên đấu giá' : 'Auction details')
        }
        subtitle={
          activeInspection
            ? [
                `#AUC-${activeInspection.auctionId.slice(0, 8).toUpperCase()}`,
                inspectedDetail?.seller?.fullName,
                activeInspection.hasPhysicalCopy
                  ? isVie
                    ? 'Tranh vật lý'
                    : 'Physical copy'
                  : isVie
                    ? 'Tranh số'
                    : 'Digital artwork',
              ]
                .filter(Boolean)
                .join(' · ')
            : undefined
        }
        badge={activeInspection ? renderStatusBadge(activeInspection.auctionStatus) : undefined}
        actions={drawerActions}
        closeLabel={isVie ? 'Đóng' : 'Close'}
      >
        {activeInspection && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {/* Top 2-column: Artwork + Auction Config */}
            <div className="side2">
              <div
                style={{
                  position: 'relative',
                  aspectRatio: '4 / 3',
                  borderRadius: 12,
                  overflow: 'hidden',
                  border: '1px solid var(--line)',
                  background: 'var(--bg-soft, #F9FAFB)',
                }}
              >
                {previewUrl ? (
                  <Image
                    src={previewUrl}
                    alt={activeInspection.artwork?.artworkTitle || 'Artwork'}
                    fill
                    unoptimized
                    className="object-cover"
                  />
                ) : (
                  <div
                    style={{
                      height: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--muted)',
                    }}
                  >
                    <Layers className="w-8 h-8" />
                  </div>
                )}
              </div>

              <div className="sec">
                <h4>{isVie ? 'Cấu hình phiên' : 'Auction configuration'}</h4>
                {detailLoading && !inspectedDetail ? (
                  <div className="muted" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {isVie ? 'Đang tải cấu hình phiên…' : 'Loading auction details…'}
                  </div>
                ) : (
                  <dl className="kv">
                    <dt>{isVie ? 'Giá khởi điểm' : 'Start price'}</dt>
                    <dd>
                      {inspectedDetail
                        ? formatCurrency(inspectedDetail.startPrice, isVie)
                        : '—'}
                    </dd>
                    <dt>{isVie ? 'Bước giá' : 'Bid step'}</dt>
                    <dd>
                      {inspectedDetail
                        ? formatCurrency(inspectedDetail.bidStep, isVie)
                        : '—'}
                    </dd>
                    <dt>{isVie ? 'Giá mua ngay' : 'Buy now price'}</dt>
                    <dd>
                      {inspectedDetail?.buyNowPrice
                        ? formatCurrency(inspectedDetail.buyNowPrice, isVie)
                        : '—'}
                    </dd>
                    <dt>{isVie ? 'Người bán' : 'Seller'}</dt>
                    <dd>{inspectedDetail?.seller?.fullName || '—'}</dd>
                    <dt>{isVie ? 'Bắt đầu' : 'Starts at'}</dt>
                    <dd>{formatUniformDateTime(activeInspection.startAt)}</dd>
                    <dt>{isVie ? 'Kết thúc' : 'Ends at'}</dt>
                    <dd>{formatUniformDateTime(activeInspection.endAt)}</dd>
                  </dl>
                )}
              </div>
            </div>

            {/* 4 KPI Stat Cards */}
            <StatCards
              items={[
                {
                  label: isVie ? 'Giá hiện tại' : 'Current price',
                  value: formatCurrency(
                    activeInspection.finalPrice ?? activeInspection.currentPrice,
                    isVie,
                  ),
                },
                {
                  label: isVie ? 'Lượt đặt giá' : 'Bid count',
                  value: activeInspection.bidCount,
                },
                {
                  label: isVie ? 'Người tham gia' : 'Participants',
                  value: detailLoading && !inspectedDetail ? '…' : participantCount,
                },
                {
                  label: isVie ? 'Cọc đang khoá' : 'Locked deposits',
                  value:
                    detailLoading && !inspectedDetail
                      ? '…'
                      : formatCurrency(lockedDepositTotal, isVie),
                },
              ]}
            />

            {/* Real-time Bidding Line Graph */}
            {activeInspection.auctionStatus !== 'Scheduled' && (
              <div className="sec">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <h4 style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    {isVie ? 'Biểu đồ giá đặt theo thời gian thực' : 'Real-time bidding trend'}
                    {activeInspection.auctionStatus === 'Active' && (
                      <StatusBadge
                        label={
                          hubStatus === 'connected'
                            ? isVie
                              ? 'Trực tiếp'
                              : 'Live'
                            : hubStatus === 'connecting'
                              ? isVie
                                ? 'Đang kết nối…'
                                : 'Connecting…'
                              : isVie
                                ? 'Ngoại tuyến'
                                : 'Offline'
                        }
                        tone={hubStatus === 'connected' ? 'g' : hubStatus === 'connecting' ? 'o' : 'n'}
                      />
                    )}
                  </h4>
                </div>
                {detailLoading ? (
                  <div className="box soft muted" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {isVie ? 'Đang tải dữ liệu biểu đồ…' : 'Loading chart data…'}
                  </div>
                ) : (
                  <BidHistoryLineChart
                    bids={inspectedBids}
                    participants={inspectedDetail?.participants}
                    startPrice={inspectedDetail?.startPrice}
                    startAt={activeInspection.startAt}
                    isVie={isVie}
                  />
                )}
              </div>
            )}

            {/* Real Bid History (hidden/empty for Scheduled auctions) */}
            <div className="sec">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <h4 style={{ margin: 0 }}>
                  {isVie ? 'Lịch sử đặt giá' : 'Bid history'}
                </h4>
                <Link
                  href={`/auctions/${activeInspection.auctionId}`}
                  target="_blank"
                  className="btn sm"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  {isVie ? 'Trang đấu giá' : 'Live page'}
                </Link>
              </div>

              {detailLoading ? (
                <div className="box soft muted" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {isVie ? 'Đang tải lịch sử đặt giá…' : 'Loading bid history…'}
                </div>
              ) : activeInspection.auctionStatus === 'Scheduled' ? (
                <div className="box soft muted" style={{ fontSize: 13 }}>
                  {isVie
                    ? 'Phiên sắp diễn ra — chưa mở nhận giá.'
                    : 'Scheduled auction — bidding has not started yet.'}
                </div>
              ) : inspectedBids.length === 0 ? (
                <div className="box soft muted" style={{ fontSize: 13 }}>
                  {isVie ? 'Chưa có lượt đặt giá.' : 'No bids placed yet.'}
                </div>
              ) : (
                <div className="box" style={{ padding: 0, overflow: 'hidden' }}>
                  <table style={{ width: '100%', minWidth: 0 }}>
                    <thead>
                      <tr>
                        <th>{isVie ? 'Người đặt' : 'Bidder'}</th>
                        <th className="num">{isVie ? 'Giá' : 'Amount'}</th>
                        <th className="num">{isVie ? 'Cọc khoá' : 'Deposit'}</th>
                        <th>{isVie ? 'Thời điểm' : 'Placed at'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {inspectedBids.map((bid) => {
                        const isHeld =
                          bid.holdAmount > 0 &&
                          (bid.bidStatus === 'Leading' || bid.bidStatus === 'Active');
                        const bidderName = resolveBidderName(
                          bid,
                          inspectedDetail?.participants,
                          isVie,
                        );
                        const avatarUrl = bid.bidder?.avatarUrl;
                        return (
                          <tr key={bid.bidId} style={{ cursor: 'default' }}>
                            <td style={{ height: 46 }}>
                              <div className="who">
                                <span className="av" style={{ overflow: 'hidden' }}>
                                  {avatarUrl ? (
                                    <img
                                      src={avatarUrl}
                                      alt={bidderName}
                                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                    />
                                  ) : (
                                    initialsOf(bidderName)
                                  )}
                                </span>
                                <b>{bidderName}</b>
                              </div>
                            </td>
                            <td className="num" style={{ height: 46, fontWeight: 600 }}>
                              {formatCurrency(bid.amount, isVie)}
                            </td>
                            <td className="num" style={{ height: 46 }}>
                              {isHeld ? (
                                formatCurrency(bid.holdAmount, isVie)
                              ) : (
                                <span className="muted">
                                  {isVie ? 'Đã giải phóng' : 'Released'}
                                </span>
                              )}
                            </td>
                            <td className="muted" style={{ height: 46 }}>
                              {formatUniformDateTime(bid.placedAt)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </AdminDrawer>

      {/* Force Settle Modal */}
      <AdminModal
        open={modalType === 'force-settle' && !!actionAuction}
        onClose={() => {
          if (!submitting) {
            setModalType(null);
            setActionAuction(null);
          }
        }}
        title={
          isVie ? 'Xác nhận kết thúc phiên ngay lập tức' : 'Confirm Immediate Auction Settlement'
        }
        description={
          actionAuction
            ? isVie
              ? `Bạn đang sử dụng quyền Quản trị viên để kết thúc sớm phiên đấu giá cho tác phẩm "${actionAuction.artwork?.artworkTitle || 'này'}".`
              : `You are using Administrator privileges to settle the auction for "${actionAuction.artwork?.artworkTitle || 'this artwork'}" early.`
            : undefined
        }
        cancelLabel={isVie ? 'Hủy bỏ' : 'Cancel'}
        confirmLabel={isVie ? 'Xác nhận kết thúc ngay' : 'Confirm Force Settle'}
        confirmLoading={submitting}
        loadingLabel={isVie ? 'Đang chốt phiên…' : 'Settling…'}
        onConfirm={handleForceSettle}
      >
        {actionAuction && (
          <>
            <dl className="kv">
              <dt>{isVie ? 'Mã phiên:' : 'Auction ID:'}</dt>
              <dd>{actionAuction.auctionId}</dd>
              <dt>{isVie ? 'Giá hiện tại:' : 'Current Price:'}</dt>
              <dd style={{ color: 'var(--accent)', fontWeight: 600 }}>
                {actionAuction.finalPrice
                  ? `${formatCurrency(actionAuction.finalPrice, isVie)} (${isVie ? 'giá chốt' : 'final'})`
                  : formatCurrency(actionAuction.currentPrice, isVie)}
              </dd>
              <dt>{isVie ? 'Số lượt đặt giá:' : 'Bids:'}</dt>
              <dd>
                {actionAuction.bidCount}{' '}
                {isVie ? 'lượt' : actionAuction.bidCount === 1 ? 'bid' : 'bids'}
              </dd>
              <dt>{isVie ? 'Hạn gốc ban đầu:' : 'Original End:'}</dt>
              <dd className="muted">{formatUniformDateTime(actionAuction.endAt)}</dd>
            </dl>
            <div className="box soft" style={{ marginTop: 14, color: '#B54708', fontSize: 12.5 }}>
              <b>{isVie ? 'Lưu ý:' : 'Warning:'}</b>{' '}
              {isVie
                ? 'Phiên sẽ dừng nhận bid ngay tức khắc. Nếu có người đặt giá hợp lệ, hệ thống sẽ xác định họ là người chiến thắng, kích hoạt giải ngân ký quỹ và tạo bản ghi bàn giao tác quyền.'
                : 'Bidding will stop immediately. If a qualifying bid exists, the highest bidder will be declared winner, escrow will be released, and commercial rights will be transferred.'}
            </div>
          </>
        )}
      </AdminModal>

      {/* Cancel Modal */}
      <AdminModal
        open={modalType === 'cancel' && !!actionAuction}
        onClose={() => {
          if (!submitting) {
            setModalType(null);
            setActionAuction(null);
            setCancelReason('');
          }
        }}
        title={isVie ? 'Huỷ phiên đấu giá' : 'Cancel Auction'}
        description={
          actionAuction
            ? isVie
              ? `Phiên đấu giá cho tác phẩm "${actionAuction.artwork?.artworkTitle}" chưa có ai đặt giá và sẽ bị huỷ bỏ hoàn toàn.`
              : `The auction for "${actionAuction.artwork?.artworkTitle}" has no bids and will be permanently cancelled.`
            : undefined
        }
        cancelLabel={isVie ? 'Đóng' : 'Close'}
        confirmLabel={isVie ? 'Xác nhận huỷ' : 'Confirm Cancel'}
        confirmTone="dangerfill"
        confirmDisabled={!cancelReason.trim()}
        confirmLoading={submitting}
        loadingLabel={isVie ? 'Đang xử lý…' : 'Processing…'}
        onConfirm={handleCancelAuction}
      >
        <div className="field">
          <label>
            {isVie ? 'Lý do huỷ phiên' : 'Cancellation reason'}{' '}
            <span style={{ color: 'var(--red)' }}>*</span>
          </label>
          <textarea
            className="inp"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder={
              isVie
                ? 'Nhập lý do huỷ phiên (vi phạm chính sách, yêu cầu của tác giả…)'
                : 'Enter reason for cancelling (policy violation, creator request…)'
            }
            rows={3}
          />
        </div>
      </AdminModal>
    </div>
  );
}
