'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  AlertTriangle,
  ExternalLink,
  Eye,
  FileText,
  RefreshCw,
  X,
} from 'lucide-react';
import { useLanguage } from '@/context/language-context';
import { formatUniformDate, formatUniformDateTime } from '@/lib/date-utils';
import { auctionService, auctionError } from '../services/auction.service';
import type { PhysicalDeliveryListItemDto } from '../types/auction.types';
import {
  AdminDataTable,
  AdminDataTableLabels,
  AdminTableColumn,
} from '@/features/admin/components/shared/admin-data-table';
import { AdminDrawer, AdminDrawerAction } from '@/features/admin/components/shared/admin-drawer';
import { StatusBadge, StatusTone } from '@/features/admin/components/shared/status-badge';

const PAGE_SIZE = 10;

function formatVnd(value: number | null | undefined, isVie: boolean): string {
  return `${Math.round(value ?? 0).toLocaleString(isVie ? 'vi-VN' : 'en-US')} ₫`;
}

const STATUS_TONE: Record<string, StatusTone> = {
  AwaitingPhysical: 'n',
  AwaitingShipment: 'o',
  InTransit: 'b',
  Delivered: 'g',
  Completed: 'g',
  Disputed: 'r',
  Resolved: 'o',
  DigitalAccepted: 'g',
  Active: 'b',
};

function getStatusLabel(statusKey: string, isVie: boolean): string {
  switch (statusKey) {
    case 'AwaitingPhysical':
      return isVie ? 'Chờ chọn cách nhận' : 'Awaiting Choice';
    case 'AwaitingShipment':
      return isVie ? 'Chờ người bán gửi' : 'Awaiting Shipment';
    case 'InTransit':
      return isVie ? 'Đang vận chuyển' : 'In Transit';
    case 'Delivered':
      return isVie ? 'Đã giao thành công' : 'Delivered';
    case 'Completed':
      return isVie ? 'Đã giải ngân' : 'Released';
    case 'Disputed':
      return isVie ? 'Có vấn đề' : 'Disputed';
    case 'Resolved':
      return isVie ? 'Khiếu nại đã đóng' : 'Resolved';
    case 'DigitalAccepted':
      return isVie ? 'Đã nhận bản điện tử' : 'Digital Accepted';
    case 'Active':
      return isVie ? 'Đang đấu giá' : 'Active';
    default:
      return statusKey;
  }
}

export function AdminDeliveryDashboard() {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  const [items, setItems] = useState<PhysicalDeliveryListItemDto[]>([]);
  const [tabCounts, setTabCounts] = useState<Record<string, number>>({
    ALL: 0,
    Active: 0,
    AwaitingShipment: 0,
    InTransit: 0,
    Delivered: 0,
    Disputed: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(0);

  const [inspectedItem, setInspectedItem] = useState<PhysicalDeliveryListItemDto | null>(null);
  const [previewImage, setPreviewImage] = useState<{ url: string; title: string } | null>(null);

  const [resolveTarget, setResolveTarget] = useState<PhysicalDeliveryListItemDto | null>(null);
  const [resolveNote, setResolveNote] = useState('');
  const [resolving, setResolving] = useState(false);

  const computeDeliveryCounts = (allItems: PhysicalDeliveryListItemDto[]) => ({
    ALL: allItems.length,
    Active: allItems.filter((i) => i.auctionStatus === 'Active').length,
    AwaitingShipment: allItems.filter(
      (i) => i.delivery?.status === 'AwaitingShipment' || i.auctionStatus === 'AwaitingPhysical',
    ).length,
    InTransit: allItems.filter((i) => i.delivery?.status === 'InTransit').length,
    Delivered: allItems.filter((i) => i.delivery?.status === 'Delivered').length,
    Disputed: allItems.filter(
      (i) => i.delivery?.status === 'Disputed' || i.auctionStatus === 'Disputed',
    ).length,
  });

  const fetchDeliveries = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [data, allData] = await Promise.all([
        auctionService.getPhysicalDeliveries({
          status: statusFilter === 'ALL' ? undefined : statusFilter,
        }),
        statusFilter === 'ALL'
          ? Promise.resolve(null)
          : auctionService.getPhysicalDeliveries({}).catch(() => null),
      ]);
      setItems(data);
      setTabCounts(computeDeliveryCounts(statusFilter === 'ALL' ? data : (allData ?? data)));
    } catch (err) {
      setError(
        auctionError(err) ||
          (isVie
            ? 'Không thể tải dữ liệu giám sát vận chuyển.'
            : 'Unable to load delivery monitoring data.'),
      );
    } finally {
      setLoading(false);
    }
  }, [statusFilter, isVie]);

  useEffect(() => {
    let ignore = false;
    Promise.all([
      auctionService.getPhysicalDeliveries({
        status: statusFilter === 'ALL' ? undefined : statusFilter,
      }),
      statusFilter === 'ALL'
        ? Promise.resolve(null)
        : auctionService.getPhysicalDeliveries({}).catch(() => null),
    ])
      .then(([data, allData]) => {
        if (!ignore) {
          setItems(data);
          setTabCounts(computeDeliveryCounts(statusFilter === 'ALL' ? data : (allData ?? data)));
          setError(null);
        }
      })
      .catch((err) => {
        if (!ignore) {
          setError(
            auctionError(err) ||
              (isVie
                ? 'Không thể tải dữ liệu giám sát vận chuyển.'
                : 'Unable to load delivery monitoring data.'),
          );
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
  }, [statusFilter, isVie]);

  async function handleResolve(decision: 'release' | 'refund' | 'close') {
    if (!resolveTarget) return;
    setResolving(true);
    try {
      await auctionService.resolveDeliveryDispute(
        resolveTarget.auctionId,
        decision,
        resolveNote.trim() || null,
      );
      setResolveTarget(null);
      setResolveNote('');
      setInspectedItem(null);
      await fetchDeliveries();
    } catch (err) {
      setError(
        auctionError(err) ||
          (isVie ? 'Không phân xử được khiếu nại.' : 'Failed to resolve dispute.'),
      );
    } finally {
      setResolving(false);
    }
  }

  const filteredItems = useMemo(() => {
    if (!searchQuery.trim()) return items;
    const query = searchQuery.toLowerCase().trim();
    return items.filter(
      (item) =>
        item.artworkTitle.toLowerCase().includes(query) ||
        item.sellerName.toLowerCase().includes(query) ||
        (item.winnerName && item.winnerName.toLowerCase().includes(query)) ||
        (item.delivery?.trackingCode && item.delivery.trackingCode.toLowerCase().includes(query)) ||
        (item.delivery?.carrierName && item.delivery.carrierName.toLowerCase().includes(query)) ||
        item.auctionId.toLowerCase().includes(query),
    );
  }, [items, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const paginatedItems = useMemo(
    () => filteredItems.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE),
    [filteredItems, safePage],
  );

  const tableLabels: Partial<AdminDataTableLabels> | undefined = isVie
    ? undefined
    : {
        results: 'results',
        noResults: 'No deliveries found',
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

  const columns: AdminTableColumn<PhysicalDeliveryListItemDto>[] = [
    {
      key: 'artwork',
      label: isVie ? 'Đơn' : 'Order',
      render: (item) => (
        <div className="who">
          <div className="art sm" style={{ position: 'relative' }}>
            <Image
              src={item.artworkImageUrl || '/weblogo.png'}
              alt={item.artworkTitle}
              fill
              unoptimized
              className="object-cover"
            />
          </div>
          <span>
            <b>{item.artworkTitle}</b>
            <small className="muted">#AUC-{item.auctionId.slice(0, 8).toUpperCase()}</small>
          </span>
        </div>
      ),
    },
    {
      key: 'seller',
      label: isVie ? 'Người bán' : 'Seller',
      render: (item) => <span className="tag">{item.sellerName}</span>,
    },
    {
      key: 'buyer',
      label: isVie ? 'Người mua' : 'Buyer',
      render: (item) => (
        <span>{item.winnerName || <span className="muted">{isVie ? 'Chưa chốt' : 'Unassigned'}</span>}</span>
      ),
    },
    {
      key: 'escrow',
      label: isVie ? 'Đang ký quỹ' : 'Escrow',
      numeric: true,
      render: (item) => <b>{formatVnd(item.finalPrice ?? item.currentPrice, isVie)}</b>,
    },
    {
      key: 'tracking',
      label: isVie ? 'Vận chuyển' : 'Shipping',
      render: (item) =>
        item.delivery?.trackingCode ? (
          <span>
            {item.delivery.carrierName}
            <div className="muted" style={{ fontSize: 12 }}>
              {item.delivery.trackingCode}
            </div>
          </span>
        ) : (
          <span className="muted">—</span>
        ),
    },
    {
      key: 'due',
      label: isVie ? 'Hạn xác nhận' : 'Confirm due',
      render: (item) => (
        <span className="muted">
          {item.delivery?.autoConfirmAt ? formatUniformDate(item.delivery.autoConfirmAt) : '—'}
        </span>
      ),
    },
    {
      key: 'status',
      label: isVie ? 'Trạng thái' : 'Status',
      render: (item) => {
        const delivery = item.delivery;
        const statusKey = delivery?.status ?? item.auctionStatus;
        const label = getStatusLabel(statusKey, isVie);
        const tone = STATUS_TONE[statusKey] ?? 'n';
        return <StatusBadge label={label} tone={tone} />;
      },
    },
  ];

  const inspectedStatusKey = inspectedItem
    ? (inspectedItem.delivery?.status ?? inspectedItem.auctionStatus)
    : '';
  const isInspectedDisputed =
    inspectedItem?.delivery?.status === 'Disputed' || inspectedItem?.auctionStatus === 'Disputed';

  const drawerActions: AdminDrawerAction[] | undefined = inspectedItem
    ? [
        ...(isInspectedDisputed
          ? [
              {
                label: isVie ? 'Phân xử khiếu nại' : 'Resolve Dispute',
                tone: 'danger' as const,
                onClick: () => {
                  setResolveTarget(inspectedItem);
                  setResolveNote('');
                },
              },
            ]
          : []),
      ]
    : undefined;

  function buildTimelineSteps(item: PhysicalDeliveryListItemDto) {
    const d = item.delivery;
    const statusKey = d?.status ?? item.auctionStatus;
    const order = ['AwaitingPhysical', 'AwaitingShipment', 'InTransit', 'Delivered', 'Completed'];
    const currentIdx = Math.max(0, order.indexOf(statusKey));
    const isIssue = statusKey === 'Disputed';
    const isDone = statusKey === 'Completed' || item.escrowStatus === 'Released';

    const rawSteps = [
      {
        title: isVie ? 'Người mua chọn nhận tranh vật lý' : 'Buyer selected physical delivery',
        sub: d?.shippingAddress || '',
      },
      {
        title: isVie ? 'Người bán đóng gói & gửi hàng' : 'Seller packs & ships order',
        sub: d?.shippedAt
          ? `${d.carrierName ?? ''} · ${formatUniformDate(d.shippedAt)}`
          : '',
      },
      {
        title: isVie ? 'Đang vận chuyển' : 'In transit',
        sub: d?.trackingCode
          ? `${isVie ? 'Mã vận đơn' : 'Tracking'} ${d.trackingCode}`
          : '',
      },
      {
        title: isVie ? 'Người mua xác nhận đã nhận' : 'Buyer confirms receipt',
        sub: d?.autoConfirmAt
          ? `${isVie ? 'Hạn' : 'Due'} ${formatUniformDate(d.autoConfirmAt)}`
          : '',
      },
      {
        title: isVie ? 'Giải ngân cho người bán' : 'Release funds to seller',
        sub: formatVnd((item.finalPrice ?? item.currentPrice) * 0.9, isVie),
      },
    ];

    return rawSteps.map((s, idx) => ({
      ...s,
      state:
        isIssue && idx === 2
          ? 'bad'
          : idx < currentIdx || isDone
            ? 'ok'
            : idx === currentIdx
              ? 'cur'
              : '',
    }));
  }

  return (
    <>
      <div className="head">
        <div>
          <div className="crumb">{isVie ? 'Giao dịch' : 'Transactions'}</div>
          <h1>{isVie ? 'Giao nhận & ký quỹ' : 'Deliveries & Escrow'}</h1>
        </div>
        <div className="tools">
          <button
            type="button"
            className="btn"
            onClick={() => void fetchDeliveries()}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            {isVie ? 'Làm mới' : 'Refresh'}
          </button>
        </div>
      </div>

      {error && (
        <div
          className="box soft"
          style={{
            color: 'var(--red)',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            marginBottom: 14,
          }}
        >
          <AlertTriangle size={16} />
          {error}
        </div>
      )}

      <AdminDataTable<PhysicalDeliveryListItemDto>
        title={isVie ? 'Giao nhận & ký quỹ' : 'Deliveries & Escrow'}
        rows={paginatedItems}
        rowKey={(item) => item.auctionId}
        columns={columns}
        totalCount={filteredItems.length}
        tabs={[
          { key: 'ALL', label: isVie ? 'Tất cả' : 'All', count: tabCounts.ALL },
          { key: 'Active', label: isVie ? 'Đang đấu giá' : 'Active', count: tabCounts.Active },
          { key: 'AwaitingShipment', label: isVie ? 'Chờ gửi' : 'Awaiting Shipment', count: tabCounts.AwaitingShipment },
          { key: 'InTransit', label: isVie ? 'Đang vận chuyển' : 'In Transit', count: tabCounts.InTransit },
          { key: 'Delivered', label: isVie ? 'Đã nhận' : 'Delivered', count: tabCounts.Delivered },
          { key: 'Disputed', label: isVie ? 'Có vấn đề' : 'Disputed', count: tabCounts.Disputed },
        ]}
        activeTab={statusFilter}
        onTabChange={(k) => {
          setStatusFilter(k);
          setPage(0);
        }}
        searchValue={searchQuery}
        onSearchChange={(val) => {
          setSearchQuery(val);
          setPage(0);
        }}
        searchPlaceholder={
          isVie ? 'Mã đơn, mã vận đơn, tên…' : 'Order ID, tracking code, name…'
        }
        labels={tableLabels}
        page={safePage}
        pageSize={PAGE_SIZE}
        onPageChange={setPage}
        onRowClick={(item) => setInspectedItem(item)}
        loading={loading}
        emptyTitle={isVie ? 'Không tìm thấy đơn giao nhận nào' : 'No deliveries found'}
        emptyHint={
          isVie
            ? 'Hãy thử thay đổi bộ lọc trạng thái hoặc từ khóa tìm kiếm.'
            : 'Try adjusting the status filter or search query.'
        }
      />

      {/* Row Detail Drawer */}
      <AdminDrawer
        open={!!inspectedItem}
        onClose={() => setInspectedItem(null)}
        title={inspectedItem?.artworkTitle ?? ''}
        subtitle={
          inspectedItem
            ? `#AUC-${inspectedItem.auctionId.slice(0, 8).toUpperCase()} · ${inspectedItem.sellerName} → ${inspectedItem.winnerName || (isVie ? 'Chưa chốt' : 'Unassigned')}`
            : undefined
        }
        badge={
          inspectedItem ? (
            <StatusBadge
              label={getStatusLabel(inspectedStatusKey, isVie)}
              tone={STATUS_TONE[inspectedStatusKey] ?? 'n'}
            />
          ) : undefined
        }
        actions={drawerActions}
        closeLabel={isVie ? 'Đóng' : 'Close'}
      >
        {inspectedItem && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {/* Artwork Preview */}
            <div
              style={{
                maxWidth: 360,
                position: 'relative',
                aspectRatio: '4 / 3',
                borderRadius: 12,
                overflow: 'hidden',
                border: '1px solid var(--line)',
              }}
            >
              <Image
                src={inspectedItem.artworkImageUrl || '/weblogo.png'}
                alt={inspectedItem.artworkTitle}
                fill
                unoptimized
                className="object-cover"
              />
            </div>

            {/* Timeline */}
            <div className="sec">
              <h4>{isVie ? 'Tiến trình' : 'Delivery timeline'}</h4>
              <div className="tl">
                {buildTimelineSteps(inspectedItem).map((step, idx) => (
                  <div key={idx} className="it">
                    <span className={`dot ${step.state}`} />
                    <b style={{ fontSize: 13 }}>{step.title}</b>
                    {step.sub ? (
                      <div className="muted" style={{ fontSize: 12 }}>
                        {step.sub}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>

            {/* Shipping & Package Photos */}
            {(inspectedItem.delivery?.shippingReceiptUrl ||
              inspectedItem.delivery?.packageImageUrl ||
              inspectedItem.delivery?.arrivalProofUrl) && (
              <div className="sec">
                <h4>{isVie ? 'Ảnh đóng gói & vận đơn' : 'Packing & shipping photos'}</h4>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  {inspectedItem.delivery.shippingReceiptUrl && (
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() =>
                        setPreviewImage({
                          url: inspectedItem.delivery!.shippingReceiptUrl!,
                          title: isVie
                            ? `Biên lai gửi hàng — ${inspectedItem.artworkTitle}`
                            : `Shipping receipt — ${inspectedItem.artworkTitle}`,
                        })
                      }
                    >
                      <FileText size={13} />
                      {isVie ? 'Ảnh vận đơn' : 'Shipping receipt'}
                    </button>
                  )}
                  {inspectedItem.delivery.packageImageUrl && (
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() =>
                        setPreviewImage({
                          url: inspectedItem.delivery!.packageImageUrl!,
                          title: isVie
                            ? `Ảnh kiện hàng — ${inspectedItem.artworkTitle}`
                            : `Package photo — ${inspectedItem.artworkTitle}`,
                        })
                      }
                    >
                      <Eye size={13} />
                      {isVie ? 'Ảnh đóng gói' : 'Package photo'}
                    </button>
                  )}
                  {inspectedItem.delivery.arrivalProofUrl && (
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() =>
                        setPreviewImage({
                          url: inspectedItem.delivery!.arrivalProofUrl!,
                          title: isVie
                            ? `Ảnh bưu kiện đến nơi — ${inspectedItem.artworkTitle}`
                            : `Arrival proof — ${inspectedItem.artworkTitle}`,
                        })
                      }
                    >
                      <Eye size={13} />
                      {isVie ? 'Ảnh đến nơi' : 'Arrival proof'}
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Info KV */}
            <div className="sec">
              <h4>{isVie ? 'Thông tin' : 'Details'}</h4>
              <dl className="kv">
                <dt>{isVie ? 'Đang ký quỹ' : 'Escrow amount'}</dt>
                <dd>{formatVnd(inspectedItem.finalPrice ?? inspectedItem.currentPrice, isVie)}</dd>
                <dt>{isVie ? 'Trạng thái ký quỹ' : 'Escrow status'}</dt>
                <dd>{inspectedItem.escrowStatus}</dd>
                {inspectedItem.delivery?.shippingAddress && (
                  <>
                    <dt>{isVie ? 'Địa chỉ nhận' : 'Shipping address'}</dt>
                    <dd>{inspectedItem.delivery.shippingAddress}</dd>
                  </>
                )}
                {inspectedItem.delivery?.recipientPhone && (
                  <>
                    <dt>{isVie ? 'Số điện thoại' : 'Recipient phone'}</dt>
                    <dd>{inspectedItem.delivery.recipientPhone}</dd>
                  </>
                )}
                {inspectedItem.delivery?.noteToSeller && (
                  <>
                    <dt>{isVie ? 'Ghi chú người mua' : 'Buyer note'}</dt>
                    <dd>{inspectedItem.delivery.noteToSeller}</dd>
                  </>
                )}
                {inspectedItem.delivery?.trackingUrl && (
                  <>
                    <dt>{isVie ? 'Tra cứu hành trình' : 'Tracking link'}</dt>
                    <dd>
                      <a
                        href={inspectedItem.delivery.trackingUrl}
                        target="_blank"
                        rel="noreferrer"
                        style={{ color: 'var(--accent)', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      >
                        {inspectedItem.delivery.trackingCode || (isVie ? 'Mở liên kết' : 'Open link')}
                        <ExternalLink size={12} />
                      </a>
                    </dd>
                  </>
                )}
              </dl>
            </div>

            {isInspectedDisputed && inspectedItem.delivery?.disputeReason && (
              <div className="box soft" style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                <AlertTriangle size={16} style={{ color: 'var(--red)', flexShrink: 0, marginTop: 2 }} />
                <div>
                  {isVie ? 'Người mua báo:' : 'Buyer reported:'}{' '}
                  <b>{inspectedItem.delivery.disputeReason}</b>
                </div>
              </div>
            )}

            <Link
              href={`/auctions/${inspectedItem.auctionId}`}
              target="_blank"
              className="btn"
              style={{ justifyContent: 'center' }}
            >
              <ExternalLink size={14} />
              {isVie ? 'Mở trang đấu giá trực tiếp' : 'Open Live Auction Page'}
            </Link>
          </div>
        )}
      </AdminDrawer>

      {/* Image Preview Modal */}
      {previewImage && (
        <div className="mbg open" style={{ zIndex: 80 }} onClick={() => setPreviewImage(null)}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <div className="mh" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {previewImage.title}
              </h3>
              <button type="button" className="iconbtn" onClick={() => setPreviewImage(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="mb">
              <div className="art md" style={{ position: 'relative' }}>
                <Image src={previewImage.url} alt={previewImage.title} fill unoptimized className="object-contain" />
              </div>
            </div>
            <div className="mf" style={{ justifyContent: 'flex-start' }}>
              <a
                href={previewImage.url}
                target="_blank"
                rel="noreferrer"
                style={{ color: 'var(--accent)' }}
                className="inline-flex items-center gap-1.5"
              >
                {isVie ? 'Mở ảnh gốc trong tab mới' : 'Open original in new tab'} <ExternalLink size={12} />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Dispute Resolution Modal */}
      {resolveTarget && (
        <div className="mbg open">
          <div className="modal" style={{ width: 'min(560px, 100%)' }}>
            <div className="mh">
              <h3 style={{ color: 'var(--red)' }}>
                {isVie ? 'Phân xử khiếu nại giao nhận' : 'Resolve Delivery Dispute'}
              </h3>
              <p>
                {isVie ? 'Phiên' : 'Order'} <b>{resolveTarget.artworkTitle}</b> —{' '}
                {isVie ? 'ký quỹ' : 'escrow'}{' '}
                <b>{formatVnd(resolveTarget.finalPrice ?? resolveTarget.currentPrice, isVie)}</b>{' '}
                {isVie ? 'đang bị đóng băng.' : 'is currently frozen.'}
              </p>
            </div>

            <div className="mb">
              {resolveTarget.delivery?.disputeReason && (
                <div className="box soft">
                  {isVie ? 'Lý do người mua nêu:' : 'Buyer claim:'}{' '}
                  <span>{resolveTarget.delivery.disputeReason}</span>
                </div>
              )}

              {resolveTarget.escrowStatus === 'Released' && (
                <div className="box soft" style={{ color: '#B54708' }}>
                  <b>
                    {isVie
                      ? 'Ký quỹ đã giải ngân cho người bán.'
                      : 'Escrow has already been released to the seller.'}
                  </b>{' '}
                  {isVie
                    ? 'Sàn không thu hồi được khoản tiền này nữa, nên chỉ có thể đóng hồ sơ.'
                    : 'The platform cannot claw back this payout, so only closing the ticket is available.'}
                </div>
              )}

              {(() => {
                const legacy = resolveTarget.delivery?.disputeEvidenceUrl
                  ? resolveTarget.delivery.disputeEvidenceUrl
                      .split(',')
                      .map((u) => u.trim())
                      .filter(Boolean)
                  : [];
                const gallery = Array.from(
                  new Set([...(resolveTarget.delivery?.disputeImageUrls ?? []), ...legacy].filter(Boolean)),
                );
                const videoUrl = resolveTarget.delivery?.disputeVideoUrl ?? null;
                if (gallery.length === 0 && !videoUrl) return null;

                return (
                  <div className="box soft">
                    <p style={{ fontWeight: 600, color: 'var(--red)', margin: 0 }}>
                      {isVie
                        ? `Bằng chứng người mua tải lên (${gallery.length} ảnh${videoUrl ? ' + 1 video' : ''}):`
                        : `Buyer evidence (${gallery.length} images${videoUrl ? ' + 1 video' : ''}):`}
                    </p>
                    {gallery.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                        {gallery.map((url, idx) => (
                          <button
                            key={url}
                            type="button"
                            onClick={() =>
                              setPreviewImage({
                                url,
                                title: isVie ? `Bằng chứng khiếu nại #${idx + 1}` : `Dispute evidence #${idx + 1}`,
                              })
                            }
                            className="art sm"
                            style={{ width: 80, height: 80, position: 'relative', cursor: 'zoom-in' }}
                          >
                            <Image src={url} alt={`Evidence ${idx + 1}`} fill unoptimized className="object-cover" />
                          </button>
                        ))}
                      </div>
                    )}
                    {videoUrl && (
                      <div style={{ marginTop: 8 }}>
                        <p style={{ fontWeight: 600, color: 'var(--red)', margin: '0 0 6px' }}>
                          {isVie ? 'Video bằng chứng:' : 'Evidence video:'}
                        </p>
                        <video
                          src={videoUrl}
                          controls
                          style={{
                            maxHeight: 220,
                            width: '100%',
                            borderRadius: 10,
                            border: '1px solid var(--line)',
                          }}
                        />
                        <a
                          href={videoUrl}
                          target="_blank"
                          rel="noreferrer"
                          style={{ color: 'var(--accent)', fontSize: 11 }}
                          className="inline-flex items-center gap-1"
                        >
                          {isVie ? 'Mở video ở tab mới' : 'Open video in new tab'} <ExternalLink size={10} />
                        </a>
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="field">
                <label>{isVie ? 'Ghi chú phân xử (lưu vào nhật ký)' : 'Arbitration note (audit log)'}</label>
                <textarea
                  className="inp"
                  value={resolveNote}
                  onChange={(e) => setResolveNote(e.target.value)}
                  rows={3}
                  placeholder={
                    isVie
                      ? 'Ví dụ: Ảnh biên lai cho thấy tranh nguyên vẹn, bác khiếu nại.'
                      : 'e.g. Receipt photos confirm intact delivery, claim rejected.'
                  }
                />
              </div>
            </div>

            <div className="mf" style={{ flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setResolveTarget(null);
                  setResolveNote('');
                }}
                disabled={resolving}
              >
                {isVie ? 'Đóng' : 'Close'}
              </button>
              <button
                type="button"
                className="btn primary"
                onClick={() => handleResolve('release')}
                disabled={resolving}
              >
                {isVie ? 'Giải ngân cho người bán' : 'Release to Seller'}
              </button>
              {resolveTarget.escrowStatus === 'Released' ? (
                <button
                  type="button"
                  className="btn danger"
                  onClick={() => handleResolve('close')}
                  disabled={resolving}
                >
                  {isVie ? 'Đóng khiếu nại' : 'Close Ticket'}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn danger"
                  onClick={() => handleResolve('refund')}
                  disabled={resolving}
                >
                  {isVie ? 'Hoàn tiền người mua' : 'Refund Buyer'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
