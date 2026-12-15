'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import toast from 'react-hot-toast';
import {
  Gavel,
  Clock,
  Search,
  RefreshCw,
  AlertTriangle,
  XCircle,
  ExternalLink,
  ShieldAlert,
  CheckCircle2,
  Layers,
} from 'lucide-react';
import { auctionService, auctionError } from '@/features/auction/services/auction.service';
import type { AuctionListItemDto } from '@/features/auction/types/auction.types';
import { useLanguage } from '@/context/language-context';
import { formatUniformDateTime } from '@/lib/date-utils';
import { AdminDataTable, AdminTableColumn } from '@/features/admin/components/shared/admin-data-table';
import { AdminModal } from '@/features/admin/components/shared/admin-modal';
import { StatCards } from '@/features/admin/components/shared/stat-cards';
import { StatusBadge, StatusTone } from '@/features/admin/components/shared/status-badge';

const statusTabs = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'Active', label: 'Đang diễn ra' },
  { key: 'Scheduled', label: 'Sắp diễn ra' },
  { key: 'Settled', label: 'Đã chốt' },
  { key: 'Ended', label: 'Đã kết thúc' },
  { key: 'Cancelled', label: 'Đã hủy' },
] as const;

type StatusTabKey = (typeof statusTabs)[number]['key'];

const money = (val?: number) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val ?? 0);

export default function AdminAuctionsPage() {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [auctions, setAuctions] = useState<AuctionListItemDto[]>([]);
  // Danh sách KHÔNG lọc, chỉ dùng để tính 4 ô KPI (xem `stats` bên dưới).
  const [allAuctions, setAllAuctions] = useState<AuctionListItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<StatusTabKey>('Active');
  const [searchQuery, setSearchQuery] = useState('');
  const [actionAuction, setActionAuction] = useState<AuctionListItemDto | null>(null);
  const [modalType, setModalType] = useState<'force-settle' | 'cancel' | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchAuctions = async () => {
    setLoading(true);
    try {
      const filter = statusFilter === 'ALL' ? {} : { status: statusFilter };
      // Trang quản trị cần thấy đủ phiên để chốt/huỷ, không phải 12 dòng của chợ.
      const [res, allRes] = await Promise.all([
        auctionService.list(filter, undefined, undefined, 100),
        auctionService.list({}, undefined, undefined, 100),
      ]);
      setAuctions(res.items || []);
      setAllAuctions(allRes.items || []);
    } catch (err) {
      toast.error(auctionError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let ignore = false;
    const filter = statusFilter === 'ALL' ? {} : { status: statusFilter };
    Promise.all([
      auctionService.list(filter, undefined, undefined, 100),
      auctionService.list({}, undefined, undefined, 100),
    ])
      .then(([res, allRes]) => {
        if (!ignore) {
          setAuctions(res.items || []);
          setAllAuctions(allRes.items || []);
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

  /**
   * KPI tính trên TOÀN BỘ phiên, không phải trên danh sách đang lọc theo tab.
   * Trước đây `stats` đếm từ `auctions` (đã lọc status ở server) nên tab mặc định "Active"
   * khiến "Sắp diễn ra / Đã chốt / Đã kết thúc & huỷ" luôn bằng 0.
   */
  const stats = useMemo(() => {
    return {
      active: allAuctions.filter((a) => a.auctionStatus === 'Active').length,
      scheduled: allAuctions.filter((a) => a.auctionStatus === 'Scheduled').length,
      settled: allAuctions.filter((a) => a.auctionStatus === 'Settled').length,
      ended: allAuctions.filter((a) => a.auctionStatus === 'Ended' || a.auctionStatus === 'Cancelled').length,
    };
  }, [allAuctions]);

  const handleForceSettle = async () => {
    if (!actionAuction) return;
    setSubmitting(true);
    try {
      const res = await auctionService.settle(actionAuction.auctionId, true);
      if (res.winnerId) {
        toast.success(
          `Đã chốt phiên thành công! Giá cuối: ${money(res.finalPrice)}. Tác quyền đã được chuyển giao.`,
          { duration: 5000 },
        );
      } else {
        toast.success('Đã kết thúc phiên đấu giá thành công (không có người đặt giá đủ điều kiện).', {
          duration: 5000,
        });
      }
      setModalType(null);
      setActionAuction(null);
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
      toast.error('Vui lòng nhập lý do huỷ phiên đấu giá.');
      return;
    }
    setSubmitting(true);
    try {
      await auctionService.cancel(actionAuction.auctionId, cancelReason.trim());
      toast.success('Đã huỷ phiên đấu giá thành công.');
      setModalType(null);
      setActionAuction(null);
      setCancelReason('');
      await fetchAuctions();
    } catch (err) {
      toast.error(auctionError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const STATUS_LABEL: Record<string, string> = {
    Active: 'Đang diễn ra',
    Scheduled: 'Sắp diễn ra',
    Settled: 'Đã chốt phiên',
    Ended: 'Đã kết thúc',
    Cancelled: 'Đã huỷ',
  };
  const STATUS_TONE: Record<string, StatusTone> = {
    Active: 'g',
    Scheduled: 'b',
    Settled: 'o',
    Ended: 'n',
    Cancelled: 'r',
  };
  const renderStatusBadge = (status: string) => (
    <StatusBadge label={STATUS_LABEL[status] ?? status} tone={STATUS_TONE[status] ?? 'n'} />
  );

  const columns: AdminTableColumn<AuctionListItemDto>[] = [
    {
      key: 'artwork',
      label: 'Tác phẩm',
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
            <b>{auction.artwork?.artworkTitle || 'Chưa đặt tên'}</b>
            <small className="mono" style={{ color: 'var(--accent)' }}>
              ID: {auction.auctionId.slice(0, 8)}…
            </small>
          </span>
        </div>
      ),
    },
    { key: 'status', label: 'Trạng thái', render: (a) => renderStatusBadge(a.auctionStatus) },
    {
      key: 'price',
      label: 'Giá hiện tại',
      numeric: true,
      render: (a) => (
        <b className="mono" style={{ color: 'var(--accent)' }}>
          {a.finalPrice ? `${money(a.finalPrice)} (giá chốt)` : money(a.currentPrice)}
        </b>
      ),
    },
    { key: 'bids', label: 'Lượt đặt giá', render: (a) => <span className="tag">{a.bidCount} lượt</span> },
    { key: 'endAt', label: 'Thời gian kết thúc', render: (a) => <span className="muted">{formatUniformDateTime(a.endAt)}</span> },
    {
      key: 'actions',
      label: 'Thao tác',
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
                title="Kết thúc phiên và chốt giá ngay lập tức"
                onClick={() => {
                  setActionAuction(auction);
                  setModalType('force-settle');
                }}
              >
                <Gavel className="h-3.5 w-3.5" /> Kết thúc ngay
              </button>
            )}
            {canCancel && auction.bidCount === 0 && (
              <button
                type="button"
                className="btn sm danger"
                title="Huỷ phiên đấu giá"
                onClick={() => {
                  setActionAuction(auction);
                  setModalType('cancel');
                }}
              >
                <XCircle className="h-3.5 w-3.5" /> Huỷ phiên
              </button>
            )}
            <Link href={`/auctions/${auction.auctionId}`} target="_blank" className="btn sm" title="Xem trang đấu giá trực tiếp">
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        );
      },
    },
  ];

  return (
    <div className="wrap">
      <div className="pagehead">
        <div>
          <h1>Quản trị phiên đấu giá</h1>
          <p className="desc">Giám sát sàn đấu giá, chốt phiên khẩn cấp hoặc xử lý huỷ phiên theo quyền Quản trị viên.</p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <Link href="/admin/auctions/risk" className="btn danger">
            <ShieldAlert className="h-4 w-4" /> Hàng chờ rủi ro
          </Link>
          <button type="button" className="btn" onClick={() => void fetchAuctions()} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Làm mới
          </button>
        </div>
      </div>

      <StatCards
        items={[
          { label: isVie ? 'Phiên đang diễn ra' : 'Active sessions', value: stats.active, icon: <Gavel className="w-3.5 h-3.5" />, tone: 'green' },
          { label: isVie ? 'Phiên sắp bắt đầu' : 'Scheduled sessions', value: stats.scheduled, icon: <Clock className="w-3.5 h-3.5" /> },
          { label: isVie ? 'Đã chốt & bàn giao' : 'Settled & delivered', value: stats.settled, icon: <CheckCircle2 className="w-3.5 h-3.5" />, tone: 'orange' },
          { label: isVie ? 'Tổng các phiên' : 'Total sessions', value: auctions.length, hint: `${stats.ended} ${isVie ? 'đã kết thúc / huỷ' : 'ended / cancelled'}`, icon: <Layers className="w-3.5 h-3.5" /> },
        ]}
      />

      <AdminDataTable<AuctionListItemDto>
        title="Phiên đấu giá"
        rows={filteredAuctions}
        rowKey={(a) => a.auctionId}
        columns={columns}
        totalCount={filteredAuctions.length}
        tabs={statusTabs.map((t) => ({ key: t.key, label: t.label }))}
        activeTab={statusFilter}
        onTabChange={(key) => setStatusFilter(key as StatusTabKey)}
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Tìm theo tên tranh, ID..."
        page={0}
        pageSize={Math.max(filteredAuctions.length, 1)}
        loading={loading}
        emptyTitle="Không tìm thấy phiên đấu giá nào phù hợp"
      />

      {/* Force Settle Modal */}
      <AdminModal
        open={modalType === 'force-settle' && !!actionAuction}
        onClose={() => {
          setModalType(null);
          setActionAuction(null);
        }}
        title="Xác nhận kết thúc phiên ngay lập tức"
        description={
          actionAuction
            ? `Bạn đang sử dụng quyền Quản trị viên để kết thúc sớm phiên đấu giá cho tác phẩm "${actionAuction.artwork?.artworkTitle || 'này'}".`
            : undefined
        }
        cancelLabel="Hủy bỏ"
        confirmLabel="Xác nhận kết thúc ngay"
        confirmLoading={submitting}
        loadingLabel="Đang chốt phiên…"
        onConfirm={handleForceSettle}
      >
        {actionAuction && (
          <>
            <dl className="kv">
              <dt>Mã phiên:</dt>
              <dd className="mono">{actionAuction.auctionId}</dd>
              <dt>Giá hiện tại:</dt>
              <dd className="mono" style={{ color: 'var(--accent)', fontWeight: 600 }}>
                {actionAuction.finalPrice ? `${money(actionAuction.finalPrice)} (giá chốt)` : money(actionAuction.currentPrice)}
              </dd>
              <dt>Số lượt đặt giá:</dt>
              <dd>{actionAuction.bidCount} lượt</dd>
              <dt>Hạn gốc ban đầu:</dt>
              <dd className="muted">{formatUniformDateTime(actionAuction.endAt)}</dd>
            </dl>
            <div className="box soft" style={{ marginTop: 14, color: '#B54708' }}>
              ⚠️ <b>Lưu ý:</b> Phiên sẽ dừng nhận bid ngay tức khắc. Nếu có người đặt giá hợp lệ, hệ thống sẽ xác định họ là người chiến thắng, kích hoạt giải ngân ký quỹ và tạo bản ghi bàn giao tác quyền.
            </div>
          </>
        )}
      </AdminModal>

      {/* Cancel Modal */}
      <AdminModal
        open={modalType === 'cancel' && !!actionAuction}
        onClose={() => {
          setModalType(null);
          setActionAuction(null);
          setCancelReason('');
        }}
        title="Huỷ phiên đấu giá"
        description={
          actionAuction
            ? `Phiên đấu giá cho tác phẩm "${actionAuction.artwork?.artworkTitle}" chưa có ai đặt giá và sẽ bị huỷ bỏ hoàn toàn.`
            : undefined
        }
        cancelLabel="Đóng"
        confirmLabel="Xác nhận huỷ"
        confirmTone="danger"
        confirmDisabled={!cancelReason.trim()}
        confirmLoading={submitting}
        loadingLabel="Đang xử lý…"
        onConfirm={handleCancelAuction}
      >
        <div className="field">
          <label>
            Lý do huỷ phiên <span style={{ color: 'var(--red)' }}>*</span>
          </label>
          <textarea
            className="inp"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Nhập lý do huỷ phiên (vi phạm chính sách, yêu cầu của tác giả...)"
            rows={3}
          />
        </div>
      </AdminModal>
    </div>
  );
}
