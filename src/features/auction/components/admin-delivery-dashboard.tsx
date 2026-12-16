'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  AlertTriangle,
  ArrowUpRight,
  ExternalLink,
  Eye,
  FileText,
  Package,
  RefreshCw,
  Search,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import { formatUniformDate, formatUniformDateTime } from '@/lib/date-utils';
import { auctionService, auctionError } from '../services/auction.service';
import type { PhysicalDeliveryListItemDto } from '../types/auction.types';
import { AdminDataTable, AdminTableColumn } from '@/features/admin/components/shared/admin-data-table';
import { StatCards } from '@/features/admin/components/shared/stat-cards';
import { StatusBadge, StatusTone } from '@/features/admin/components/shared/status-badge';

function formatVnd(value?: number | null) {
  if (value === null || value === undefined) return '0 ₫';
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(value);
}

const statusBadgeConfig: Record<string, { label: string; tone: StatusTone }> = {
  AwaitingPhysical: { label: 'Chờ người mua chọn', tone: 'o' },
  AwaitingShipment: { label: 'Chờ gửi hàng', tone: 'o' },
  InTransit: { label: 'Đang vận chuyển', tone: 'b' },
  Delivered: { label: 'Đã giao thành công', tone: 'g' },
  Completed: { label: 'Hoàn tất & Giải ngân', tone: 'g' },
  Disputed: { label: 'Khiếu nại', tone: 'r' },
  Resolved: { label: 'Khiếu nại đã đóng', tone: 'o' },
  DigitalAccepted: { label: 'Đã nhận bản điện tử', tone: 'g' },
  Active: { label: 'Đang đấu giá', tone: 'b' },
};

export function AdminDeliveryDashboard() {
  const [items, setItems] = useState<PhysicalDeliveryListItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Proof Modal
  const [previewImage, setPreviewImage] = useState<{ url: string; title: string } | null>(null);

  // Modal phân xử khiếu nại
  const [resolveTarget, setResolveTarget] = useState<PhysicalDeliveryListItemDto | null>(null);
  const [resolveNote, setResolveNote] = useState('');
  const [resolving, setResolving] = useState(false);

  const fetchDeliveries = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await auctionService.getPhysicalDeliveries({
        status: statusFilter === 'ALL' ? undefined : statusFilter,
      });
      setItems(data);
    } catch (err) {
      setError(auctionError(err) || 'Không thể tải dữ liệu giám sát vận chuyển.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    let ignore = false;
    auctionService
      .getPhysicalDeliveries({
        status: statusFilter === 'ALL' ? undefined : statusFilter,
      })
      .then((data) => {
        if (!ignore) {
          setItems(data);
          setError(null);
        }
      })
      .catch((err) => {
        if (!ignore) {
          setError(auctionError(err) || 'Không thể tải dữ liệu giám sát vận chuyển.');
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

  async function handleResolve(decision: 'release' | 'refund' | 'close') {
    if (!resolveTarget) return;
    setResolving(true);
    try {
      await auctionService.resolveDeliveryDispute(resolveTarget.auctionId, decision, resolveNote.trim() || null);
      setResolveTarget(null);
      setResolveNote('');
      await fetchDeliveries();
    } catch (err) {
      setError(auctionError(err) || 'Không phân xử được khiếu nại.');
    } finally {
      setResolving(false);
    }
  }

  // KPIs
  const totalCount = items.length;
  const awaitingShipmentCount = items.filter(
    (i) => i.delivery?.status === 'AwaitingShipment' || i.auctionStatus === 'AwaitingPhysical'
  ).length;
  const inTransitCount = items.filter((i) => i.delivery?.status === 'InTransit').length;
  const disputedCount = items.filter((i) => i.delivery?.status === 'Disputed').length;
  const totalEscrowHold = items
    .filter((i) => i.escrowStatus === 'Deposited' || i.delivery?.status === 'InTransit')
    .reduce((sum, i) => sum + (i.finalPrice ?? i.currentPrice), 0);

  const filteredItems = items.filter((item) => {
    if (!searchQuery.trim()) return true;
    const query = searchQuery.toLowerCase();
    return (
      item.artworkTitle.toLowerCase().includes(query) ||
      item.sellerName.toLowerCase().includes(query) ||
      (item.winnerName && item.winnerName.toLowerCase().includes(query)) ||
      (item.delivery?.trackingCode && item.delivery.trackingCode.toLowerCase().includes(query)) ||
      (item.delivery?.carrierName && item.delivery.carrierName.toLowerCase().includes(query)) ||
      item.auctionId.toLowerCase().includes(query)
    );
  });

  const columns: AdminTableColumn<PhysicalDeliveryListItemDto>[] = [
    {
      key: 'artwork',
      label: 'Tác phẩm & Phiên',
      render: (item) => (
        <div className="who">
          <div className="art sm" style={{ position: 'relative' }}>
            <Image src={item.artworkImageUrl || '/weblogo.png'} alt={item.artworkTitle} fill unoptimized className="object-cover" />
          </div>
          <span>
            <b>{item.artworkTitle}</b>
            <small className="mono muted">ID: {item.auctionId.slice(0, 8)}...</small>
            <br />
            <small style={{ fontWeight: 600, color: 'var(--accent)' }}>{formatVnd(item.finalPrice ?? item.currentPrice)}</small>
          </span>
        </div>
      ),
    },
    {
      key: 'people',
      label: 'Họa sĩ & Người thắng',
      render: (item) => (
        <span style={{ fontSize: 12.5 }}>
          Họa sĩ: <b>{item.sellerName}</b>
          <br />
          <span className="muted">
            Người thắng: <b style={{ color: 'inherit' }}>{item.winnerName || 'Chưa chốt'}</b>
          </span>
          {item.delivery?.recipientPhone ? (
            <>
              <br />
              <small className="muted">SĐT: {item.delivery.recipientPhone}</small>
            </>
          ) : null}
        </span>
      ),
    },
    {
      key: 'tracking',
      label: 'Vận đơn & Bưu cục',
      render: (item) =>
        item.delivery?.trackingCode ? (
          <span style={{ fontSize: 12.5 }}>
            <span className="mono">
              {item.delivery.carrierName}: <b style={{ color: 'var(--accent)' }}>{item.delivery.trackingCode}</b>
            </span>
            {item.delivery.trackingUrl ? (
              <>
                <br />
                <a href={item.delivery.trackingUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--accent)' }}>
                  Tra cứu bưu cục <ExternalLink size={10} style={{ display: 'inline' }} />
                </a>
              </>
            ) : null}
            {item.delivery.shippedAt ? (
              <>
                <br />
                <small className="muted">Gửi lúc: {formatUniformDate(item.delivery.shippedAt)}</small>
              </>
            ) : null}
          </span>
        ) : (
          <span className="muted">Chưa tạo vận đơn</span>
        ),
    },
    {
      key: 'status',
      label: 'Trạng thái & Ký quỹ',
      render: (item) => {
        const delivery = item.delivery;
        const statusKey = delivery?.status ?? item.auctionStatus;
        const paidEarly = item.auctionStatus === 'Completed' && delivery?.status !== 'Delivered' && delivery?.status !== 'Cancelled';
        const badge = statusBadgeConfig[statusKey] ?? { label: statusKey, tone: 'n' as StatusTone };
        return (
          <span>
            <StatusBadge label={paidEarly ? `${badge.label} · đã giải ngân trước` : badge.label} tone={badge.tone} />
            <br />
            <small className="muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 4 }}>
              <ShieldCheck size={12} /> Ký quỹ: <span className="mono">{item.escrowStatus}</span>
            </small>
          </span>
        );
      },
    },
    {
      key: 'proof',
      label: 'Biên lai bưu điện',
      render: (item) => {
        const delivery = item.delivery;
        return (
          <span>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {delivery?.shippingReceiptUrl ? (
                <button type="button" className="btn sm" onClick={() => setPreviewImage({ url: delivery.shippingReceiptUrl!, title: `Biên lai gửi hàng — ${item.artworkTitle}` })}>
                  <FileText size={11} /> Phiếu gửi
                </button>
              ) : (
                <span className="muted">—</span>
              )}
              {delivery?.packageImageUrl && (
                <button type="button" className="btn sm" onClick={() => setPreviewImage({ url: delivery.packageImageUrl!, title: `Ảnh kiện hàng đóng gói — ${item.artworkTitle}` })}>
                  <Eye size={11} /> Ảnh kiện
                </button>
              )}
              {delivery?.arrivalProofUrl && (
                <button type="button" className="btn sm" onClick={() => setPreviewImage({ url: delivery.arrivalProofUrl!, title: `Ảnh bưu kiện đã đến nơi — ${item.artworkTitle}` })}>
                  <Eye size={11} /> Ảnh đến nơi
                </button>
              )}
            </div>
            {delivery?.sellerReportedDeliveredAt ? (
              <small style={{ color: 'var(--green)', display: 'block', marginTop: 4 }}>
                Người bán báo tới nơi: {formatUniformDateTime(delivery.sellerReportedDeliveredAt)}
              </small>
            ) : null}
          </span>
        );
      },
    },
    {
      key: 'actions',
      label: 'Thao tác',
      numeric: true,
      render: (item) => (
        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
          {(item.delivery?.status === 'Disputed' || item.auctionStatus === 'Disputed') && (
            <button
              type="button"
              className="btn sm danger"
              onClick={() => {
                setResolveTarget(item);
                // Không điền sẵn lời người mua vào ô ghi chú phân xử — đây là nhật ký phán quyết
                // của admin; điền sẵn khiến log audit bị hiểu là do admin viết.
                setResolveNote('');
              }}
            >
              Phân xử
            </button>
          )}
          <Link href={`/auctions/${item.auctionId}`} className="btn sm">
            Chi tiết <ArrowUpRight size={13} />
          </Link>
        </div>
      ),
    },
  ];

  return (
    <div className="wrap">
      {/* Title bar */}
      <div className="pagehead">
        <div>
          <h1>Giám sát Vận chuyển &amp; Ký quỹ Bưu cục</h1>
          <p className="desc">Quản trị đối soát vận đơn, bảo lãnh thanh toán ký quỹ sàn và xử lý khiếu nại tranh vật lý.</p>
        </div>
        <button type="button" className="btn" onClick={fetchDeliveries} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Làm mới dữ liệu
        </button>
      </div>

      <StatCards
        items={[
          { label: 'Tổng đơn vật lý', value: totalCount, icon: <Package className="w-3.5 h-3.5" /> },
          { label: 'Chờ gửi bưu điện', value: awaitingShipmentCount, tone: 'orange' },
          { label: 'Đang trên đường giao', value: inTransitCount },
          { label: 'Tiền ký quỹ tạm giữ', value: formatVnd(totalEscrowHold), icon: <ShieldCheck className="w-3.5 h-3.5" />, tone: 'green' },
          { label: 'Đơn khiếu nại', value: disputedCount, icon: <AlertTriangle className="w-3.5 h-3.5" />, tone: 'red' },
        ]}
      />

      {error && (
        <div className="box soft" style={{ color: 'var(--red)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <AlertTriangle size={16} />
          {error}
        </div>
      )}

      <AdminDataTable<PhysicalDeliveryListItemDto>
        title="Đơn giao nhận"
        rows={filteredItems}
        rowKey={(item) => item.auctionId}
        columns={columns}
        totalCount={filteredItems.length}
        tabs={[
          { key: 'ALL', label: 'Tất cả' },
          { key: 'Active', label: 'Đang đấu giá' },
          { key: 'AwaitingShipment', label: 'Chờ gửi hàng' },
          { key: 'InTransit', label: 'Đang giao' },
          { key: 'Delivered', label: 'Đã nhận' },
          { key: 'Disputed', label: 'Khiếu nại' },
        ]}
        activeTab={statusFilter}
        onTabChange={setStatusFilter}
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Tìm theo tác phẩm, mã vận đơn, người mua..."
        page={0}
        pageSize={Math.max(filteredItems.length, 1)}
        loading={loading}
        emptyTitle="Không tìm thấy đơn giao nhận nào"
        emptyHint="Hãy thử thay đổi bộ lọc trạng thái hoặc từ khóa tìm kiếm."
      />

      {/* Modal xem phóng to ảnh biên lai / bưu kiện. z-index cao hơn modal phân xử để luôn nổi trên nó. */}
      {previewImage && (
        <div className="mbg open" style={{ zIndex: 80 }} onClick={() => setPreviewImage(null)}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <div className="mh" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{previewImage.title}</h3>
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
              <a href={previewImage.url} target="_blank" rel="noreferrer" style={{ color: 'var(--accent)' }} className="inline-flex items-center gap-1.5">
                Mở ảnh gốc trong tab mới <ExternalLink size={12} />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Modal phân xử khiếu nại giao nhận */}
      {resolveTarget && (
        <div className="mbg open">
          <div className="modal">
            <div className="mh">
              <h3 style={{ color: 'var(--red)' }}>Phân xử khiếu nại giao nhận</h3>
              <p>
                Phiên <b>{resolveTarget.artworkTitle}</b> — ký quỹ <b>{formatVnd(resolveTarget.finalPrice ?? resolveTarget.currentPrice)}</b> đang bị đóng băng.
              </p>
            </div>

            <div className="mb">
              {resolveTarget.delivery?.disputeReason && (
                <div className="box soft">
                  Lý do người mua nêu: <span>{resolveTarget.delivery.disputeReason}</span>
                </div>
              )}

              {/* Ký quỹ đã giải ngân: không còn quỹ để hoàn, chỉ đóng được hồ sơ. */}
              {resolveTarget.escrowStatus === 'Released' && (
                <div className="box soft" style={{ color: '#B54708' }}>
                  <b>Ký quỹ đã giải ngân cho người bán.</b> Sàn không thu hồi được khoản tiền này nữa, nên chỉ có thể{' '}
                  <b>đóng hồ sơ</b>. Cả người mua và người bán sẽ nhận thông báo, người mua được mở quyền đánh giá người bán.
                </div>
              )}

              {(() => {
                const legacy = resolveTarget.delivery?.disputeEvidenceUrl
                  ? resolveTarget.delivery.disputeEvidenceUrl.split(',').map((u) => u.trim()).filter(Boolean)
                  : [];
                const gallery = Array.from(new Set([...(resolveTarget.delivery?.disputeImageUrls ?? []), ...legacy].filter(Boolean)));
                const videoUrl = resolveTarget.delivery?.disputeVideoUrl ?? null;
                if (gallery.length === 0 && !videoUrl) return null;

                return (
                  <div className="box soft">
                    <p style={{ fontWeight: 600, color: 'var(--red)', margin: 0 }}>
                      Bằng chứng người mua tải lên ({gallery.length} ảnh{videoUrl ? ' + 1 video' : ''}):
                    </p>
                    {gallery.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                        {gallery.map((url, idx) => (
                          <button
                            key={url}
                            type="button"
                            onClick={() => setPreviewImage({ url, title: `Bằng chứng khiếu nại #${idx + 1}` })}
                            className="art sm"
                            style={{ width: 80, height: 80, position: 'relative', cursor: 'zoom-in' }}
                          >
                            <Image src={url} alt={`Bằng chứng ${idx + 1}`} fill unoptimized className="object-cover" />
                          </button>
                        ))}
                      </div>
                    )}
                    {videoUrl && (
                      <div style={{ marginTop: 8 }}>
                        <p style={{ fontWeight: 600, color: 'var(--red)', margin: '0 0 6px' }}>Video bằng chứng:</p>
                        <video src={videoUrl} controls style={{ maxHeight: 220, width: '100%', borderRadius: 10, border: '1px solid var(--line)' }} />
                        <a href={videoUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--accent)', fontSize: 11 }} className="inline-flex items-center gap-1">
                          Mở video ở tab mới <ExternalLink size={10} />
                        </a>
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="field">
                <label>Ghi chú phân xử (lưu vào nhật ký)</label>
                <textarea
                  className="inp"
                  value={resolveNote}
                  onChange={(e) => setResolveNote(e.target.value)}
                  rows={3}
                  placeholder="Ví dụ: Ảnh biên lai cho thấy tranh nguyên vẹn, bác khiếu nại."
                />
              </div>
            </div>

            <div className="mf">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setResolveTarget(null);
                  setResolveNote('');
                }}
                disabled={resolving}
              >
                Đóng
              </button>
              <button type="button" className="btn primary" onClick={() => handleResolve('release')} disabled={resolving}>
                Bác khiếu nại — giải ngân cho người bán
              </button>
              {resolveTarget.escrowStatus === 'Released' ? (
                <button type="button" className="btn danger" onClick={() => handleResolve('close')} disabled={resolving}>
                  Đóng khiếu nại — không hoàn được tiền
                </button>
              ) : (
                <button type="button" className="btn danger" onClick={() => handleResolve('refund')} disabled={resolving}>
                  Chấp nhận — hoàn tiền cho người mua
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
