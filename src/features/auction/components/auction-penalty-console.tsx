'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { formatUniformDateTime } from '@/lib/date-utils';
import { useLanguage } from '@/context/language-context';
import {
  Ban,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  Undo2,
  X,
} from 'lucide-react';
import { auctionError, auctionService } from '../services/auction.service';
import type { AuctionPenaltyAdminDto } from '../types/auction.types';
import {
  AdminDataTable,
  AdminDataTableLabels,
  AdminTableColumn,
} from '@/features/admin/components/shared/admin-data-table';
import { AdminDrawer, AdminDrawerAction } from '@/features/admin/components/shared/admin-drawer';
import { AdminModal } from '@/features/admin/components/shared/admin-modal';
import { StatusBadge, StatusTone } from '@/features/admin/components/shared/status-badge';

const MAX_REVOKE_REASON = 500;
const PAGE_SIZE = 10;

function getLevelMeta(level: number, isVie: boolean): { label: string; tone: StatusTone } {
  switch (level) {
    case 1:
      return { label: isVie ? 'L1 · Cảnh cáo' : 'L1 · Warning', tone: 'o' };
    case 2:
      return { label: isVie ? 'L2 · Cảnh cáo nặng' : 'L2 · Severe Warning', tone: 'o' };
    case 3:
      return { label: isVie ? 'L3 · Phụ phí 20%' : 'L3 · 20% Surcharge', tone: 'r' };
    case 4:
      return { label: isVie ? 'L4 · Phụ phí 30%' : 'L4 · 30% Surcharge', tone: 'r' };
    case 5:
      return { label: isVie ? 'L5 · Khoá bán 30 ngày' : 'L5 · 30d Listing Ban', tone: 'r' };
    default:
      return { label: `L${level}`, tone: 'o' };
  }
}

function initialsOf(name: string | null | undefined): string {
  const parts = (name || 'S').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

function formatDate(value?: string | null) {
  return formatUniformDateTime(value, { fallback: '—' });
}

export function AuctionPenaltyConsole() {
  const { lang, t } = useLanguage();
  const isVie = lang === 'VIE';

  const [items, setItems] = useState<AuctionPenaltyAdminDto[]>([]);
  const [tabCounts, setTabCounts] = useState<Record<string, number>>({
    '': 0,
    Active: 0,
    Consumed: 0,
    Revoked: 0,
  });
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<string>('');
  const [minLevel, setMinLevel] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(0);

  const [inspected, setInspected] = useState<AuctionPenaltyAdminDto | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<AuctionPenaltyAdminDto | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [revoking, setRevoking] = useState(false);
  const [revokeError, setRevokeError] = useState<string | null>(null);

  const computeCounts = (list: AuctionPenaltyAdminDto[]) => ({
    '': list.length,
    Active: list.filter((p) => p.status === 'Active').length,
    Consumed: list.filter((p) => p.status === 'Consumed').length,
    Revoked: list.filter((p) => p.status === 'Revoked').length,
  });

  const load = useCallback(
    async (nextCursor?: string) => {
      if (nextCursor) setLoadingMore(true);
      else setLoading(true);
      setError(null);
      try {
        const [res, allRes] = await Promise.all([
          auctionService.getPenalties(
            {
              status: statusFilter || undefined,
              minLevel: minLevel ? Number(minLevel) : undefined,
            },
            nextCursor,
            20,
          ),
          !nextCursor && statusFilter
            ? auctionService
                .getPenalties(
                  { minLevel: minLevel ? Number(minLevel) : undefined },
                  undefined,
                  100,
                )
                .catch(() => null)
            : Promise.resolve(null),
        ]);
        setItems((prev) => (nextCursor ? [...prev, ...res.items] : res.items));
        setCursor(res.nextCursor);
        if (!nextCursor) {
          const source = !statusFilter ? res.items : allRes?.items;
          if (source) setTabCounts(computeCounts(source));
        }
      } catch (err: unknown) {
        setError(
          auctionError(err) ||
            (isVie ? 'Không tải được danh sách án phạt.' : 'Failed to load seller penalties.'),
        );
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [statusFilter, minLevel, isVie],
  );

  useEffect(() => {
    void (async () => {
      await Promise.resolve();
      await load();
    })();
  }, [load]);

  function openRevoke(item: AuctionPenaltyAdminDto) {
    setRevokeTarget(item);
    setRevokeReason('');
    setRevokeError(null);
  }

  async function submitRevoke() {
    if (!revokeTarget) return;
    const reason = revokeReason.trim();
    if (reason.length < 10) {
      setRevokeError(
        isVie
          ? 'Lý do thu hồi phải có ít nhất 10 ký tự để lưu vết kiểm toán.'
          : 'Revoke reason must be at least 10 characters for the audit log.',
      );
      return;
    }
    if (reason.length > MAX_REVOKE_REASON) {
      setRevokeError(
        isVie
          ? `Lý do tối đa ${MAX_REVOKE_REASON} ký tự.`
          : `Reason cannot exceed ${MAX_REVOKE_REASON} characters.`,
      );
      return;
    }

    setRevoking(true);
    setRevokeError(null);
    try {
      const res = await auctionService.revokePenalty(revokeTarget.penaltyId, reason);
      const updated = (p: AuctionPenaltyAdminDto): AuctionPenaltyAdminDto =>
        p.penaltyId === res.penaltyId
          ? {
              ...p,
              status: res.status,
              revokedAt: res.revokedAt,
              revokeReason: res.revokeReason,
              revokedByAdminName: isVie ? 'Bạn' : 'You',
            }
          : p;
      setItems((prev) => prev.map(updated));
      setInspected((prev) => (prev ? updated(prev) : null));
      setSuccess(
        isVie
          ? `Đã thu hồi án phạt L${res.strikeLevel} của ${revokeTarget.sellerName ?? 'người bán'}.`
          : `Revoked L${res.strikeLevel} penalty for ${revokeTarget.sellerName ?? 'seller'}.`,
      );
      setRevokeTarget(null);
      void load();
    } catch (err: unknown) {
      setRevokeError(auctionError(err));
    } finally {
      setRevoking(false);
    }
  }

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (p) =>
        (p.sellerName && p.sellerName.toLowerCase().includes(q)) ||
        (p.sellerEmail && p.sellerEmail.toLowerCase().includes(q)) ||
        (p.reason && p.reason.toLowerCase().includes(q)) ||
        p.penaltyId.toLowerCase().includes(q),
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
        noResults: 'No penalties found',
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

  const penaltyStatusLabel = (status: string) => {
    if (status === 'Active') return isVie ? 'Đang hiệu lực' : 'Active';
    if (status === 'Consumed') return isVie ? 'Đã chạy xong' : 'Consumed';
    return isVie ? 'Đã thu hồi' : 'Revoked';
  };

  const penaltyStatusTone = (status: string): StatusTone => {
    if (status === 'Active') return 'r';
    if (status === 'Revoked') return 'g';
    return 'n';
  };

  const columns: AdminTableColumn<AuctionPenaltyAdminDto>[] = [
    {
      key: 'seller',
      label: isVie ? 'Người bị phạt' : 'Seller',
      render: (p) => {
        const name = p.sellerName ?? (isVie ? 'Không rõ' : 'Unknown');
        return (
          <div className="who">
            <span className="av">{initialsOf(name)}</span>
            <span>
              <b>{name}</b>
              <small className="muted">{p.sellerEmail ?? `#PEN-${p.penaltyId.slice(0, 8).toUpperCase()}`}</small>
            </span>
          </div>
        );
      },
    },
    {
      key: 'reason',
      label: isVie ? 'Vi phạm' : 'Violation',
      render: (p) => (
        <span style={{ whiteSpace: 'normal', display: 'block', maxWidth: 280 }}>
          {p.reason ? t(p.reason) : '—'}
        </span>
      ),
    },
    {
      key: 'level',
      label: isVie ? 'Hình thức' : 'Penalty',
      render: (p) => {
        const meta = getLevelMeta(p.strikeLevel, isVie);
        return <span className="tag">{meta.label}</span>;
      },
    },
    {
      key: 'sessions',
      label: isVie ? 'Phụ phí / Lượt' : 'Surcharge',
      numeric: true,
      render: (p) => (
        <span>
          <b>{p.surchargePercent != null ? `${p.surchargePercent}%` : '—'}</b>
          <br />
          <small className="muted">
            {p.sessionsUsed}/{p.sessionsTotal} {isVie ? 'phiên' : 'sessions'}
          </small>
        </span>
      ),
    },
    {
      key: 'createdAt',
      label: isVie ? 'Ghi nhận' : 'Recorded',
      render: (p) => (
        <span className="muted">
          {formatDate(p.createdAt)}
          {p.banUntil ? (
            <>
              <br />
              <small style={{ color: 'var(--red)' }}>
                <Ban size={10} style={{ display: 'inline', marginRight: 3 }} />
                {isVie ? 'Cấm tới' : 'Ban until'} {formatDate(p.banUntil)}
              </small>
            </>
          ) : null}
        </span>
      ),
    },
    {
      key: 'status',
      label: isVie ? 'Trạng thái' : 'Status',
      render: (p) => (
        <StatusBadge label={penaltyStatusLabel(p.status)} tone={penaltyStatusTone(p.status)} />
      ),
    },
  ];

  const drawerActions: AdminDrawerAction[] | undefined = inspected
    ? [
        ...(inspected.status !== 'Revoked'
          ? [
              {
                label: isVie ? 'Gỡ án phạt' : 'Revoke Penalty',
                tone: 'danger' as const,
                icon: <Undo2 size={14} />,
                onClick: () => openRevoke(inspected),
              },
            ]
          : []),
      ]
    : undefined;

  return (
    <div className="wrap">
      <div className="head">
        <div>
          <div className="crumb">{isVie ? 'Giao dịch' : 'Transactions'}</div>
          <h1>{isVie ? 'Án phạt người bán' : 'Seller Penalties'}</h1>
        </div>
        <div className="tools">
          <select
            value={minLevel}
            onChange={(e) => {
              setMinLevel(e.target.value);
              setPage(0);
            }}
            className="inp"
            aria-label={isVie ? 'Mức phạt tối thiểu' : 'Minimum level'}
            style={{ width: 'auto', height: 36 }}
          >
            <option value="">{isVie ? 'Tất cả mức phạt' : 'All penalty levels'}</option>
            <option value="3">{isVie ? 'Từ L3 (có phụ phí)' : 'From L3 (surcharge)'}</option>
            <option value="5">{isVie ? 'L5 (khoá bán)' : 'L5 (listing ban)'}</option>
          </select>

          <button type="button" className="btn" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            {isVie ? 'Làm mới' : 'Refresh'}
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="box soft" style={{ color: 'var(--red)', marginBottom: 14 }}>
          {error}
        </div>
      )}
      {success && (
        <div
          role="status"
          className="box soft"
          style={{
            color: 'var(--green)',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            marginBottom: 14,
          }}
        >
          <CheckCircle2 size={16} /> {success}
          <button
            type="button"
            className="iconbtn"
            style={{ marginLeft: 'auto' }}
            onClick={() => setSuccess(null)}
          >
            <X size={14} />
          </button>
        </div>
      )}

      <AdminDataTable<AuctionPenaltyAdminDto>
        title={isVie ? 'Án phạt người bán' : 'Seller penalties'}
        rows={paginatedItems}
        rowKey={(p) => p.penaltyId}
        columns={columns}
        totalCount={filteredItems.length}
        tabs={[
          { key: '', label: isVie ? 'Tất cả' : 'All', count: tabCounts[''] },
          { key: 'Active', label: isVie ? 'Đang hiệu lực' : 'Active', count: tabCounts.Active },
          { key: 'Consumed', label: isVie ? 'Đã chạy xong' : 'Consumed', count: tabCounts.Consumed },
          { key: 'Revoked', label: isVie ? 'Đã gỡ' : 'Revoked', count: tabCounts.Revoked },
        ]}
        activeTab={statusFilter}
        onTabChange={(key) => {
          setStatusFilter(key);
          setPage(0);
        }}
        searchValue={searchQuery}
        onSearchChange={(val) => {
          setSearchQuery(val);
          setPage(0);
        }}
        searchPlaceholder={isVie ? 'Người bị phạt, vi phạm…' : 'Seller, violation…'}
        labels={tableLabels}
        page={safePage}
        pageSize={PAGE_SIZE}
        onPageChange={setPage}
        onRowClick={(p) => setInspected(p)}
        loading={loading}
        emptyTitle={
          isVie ? 'Không có án phạt nào khớp bộ lọc' : 'No penalties match the selected filter'
        }
        emptyHint={
          isVie
            ? 'Chưa có dữ liệu phù hợp.'
            : 'Try adjusting the status tab, penalty level, or search query.'
        }
      />

      {cursor && !loading && (
        <div style={{ display: 'flex', justifyContent: 'center', marginTop: 14 }}>
          <button
            type="button"
            className="btn"
            disabled={loadingMore}
            onClick={() => void load(cursor)}
          >
            {loadingMore
              ? isVie
                ? 'Đang tải…'
                : 'Loading…'
              : isVie
                ? 'Tải thêm án phạt'
                : 'Load more penalties'}
          </button>
        </div>
      )}

      {/* Inspection Drawer matching admin.html C.pens */}
      <AdminDrawer
        open={!!inspected}
        onClose={() => setInspected(null)}
        title={inspected?.sellerName ?? (isVie ? 'Chi tiết án phạt' : 'Penalty details')}
        subtitle={
          inspected
            ? `#PEN-${inspected.penaltyId.slice(0, 8).toUpperCase()}${inspected.reason ? ` · ${t(inspected.reason)}` : ''}`
            : undefined
        }
        badge={
          inspected ? (
            <StatusBadge
              label={penaltyStatusLabel(inspected.status)}
              tone={penaltyStatusTone(inspected.status)}
            />
          ) : undefined
        }
        actions={drawerActions}
        closeLabel={isVie ? 'Đóng' : 'Close'}
      >
        {inspected && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="sec">
              <h4>{isVie ? 'Chi tiết' : 'Details'}</h4>
              <dl className="kv">
                <dt>{isVie ? 'Vi phạm' : 'Violation'}</dt>
                <dd>{inspected.reason ? t(inspected.reason) : '—'}</dd>
                <dt>{isVie ? 'Hình thức' : 'Penalty level'}</dt>
                <dd>{getLevelMeta(inspected.strikeLevel, isVie).label}</dd>
                <dt>{isVie ? 'Phụ phí' : 'Surcharge'}</dt>
                <dd>
                  {inspected.surchargePercent != null
                    ? `${inspected.surchargePercent}% (${inspected.sessionsUsed}/${inspected.sessionsTotal} ${isVie ? 'phiên' : 'sessions'})`
                    : isVie
                      ? 'Không'
                      : 'None'}
                </dd>
                <dt>{isVie ? 'Ghi nhận' : 'Recorded at'}</dt>
                <dd>{formatDate(inspected.createdAt)}</dd>
                {inspected.banUntil && (
                  <>
                    <dt>{isVie ? 'Cấm bán tới' : 'Ban until'}</dt>
                    <dd style={{ color: 'var(--red)' }}>{formatDate(inspected.banUntil)}</dd>
                  </>
                )}
                {inspected.revokedAt && (
                  <>
                    <dt>{isVie ? 'Thu hồi lúc' : 'Revoked at'}</dt>
                    <dd>
                      {formatDate(inspected.revokedAt)} ({inspected.revokedByAdminName ?? 'Admin'})
                      {inspected.revokeReason ? ` — ${t(inspected.revokeReason)}` : ''}
                    </dd>
                  </>
                )}
              </dl>
            </div>

            <div className="sec">
              <h4>
                {isVie
                  ? 'Khung phạt luỹ tiến (cấu hình ở Phí & chính sách)'
                  : 'Progressive penalty tiers (Fees & Policies)'}
              </h4>
              <div className="box soft" style={{ fontSize: 13, lineHeight: 1.7 }}>
                {isVie
                  ? 'L1: Cảnh cáo · L2: Cảnh cáo nặng · L3: Phụ phí 20% · L4: Phụ phí 30% · L5: Khoá tài khoản bán 30 ngày'
                  : 'L1: Warning · L2: Severe Warning · L3: 20% Surcharge · L4: 30% Surcharge · L5: 30-day Listing Ban'}
              </div>
            </div>

            <Link
              href={`/auctions/${inspected.sourceAuctionId}`}
              target="_blank"
              className="btn"
              style={{ justifyContent: 'center' }}
            >
              <ExternalLink size={14} />
              {isVie ? 'Mở phiên đấu giá gốc' : 'Open Source Auction'}
            </Link>
          </div>
        )}
      </AdminDrawer>

      {/* Revoke Modal */}
      <AdminModal
        open={!!revokeTarget}
        onClose={() => !revoking && setRevokeTarget(null)}
        title={
          revokeTarget
            ? isVie
              ? `Thu hồi án phạt L${revokeTarget.strikeLevel}`
              : `Revoke L${revokeTarget.strikeLevel} Penalty`
            : ''
        }
        description={
          revokeTarget
            ? `${revokeTarget.sellerName ?? (isVie ? 'Người bán' : 'Seller')} · ${revokeTarget.sellerEmail ?? revokeTarget.sellerId.slice(0, 8)}`
            : undefined
        }
        cancelLabel={isVie ? 'Huỷ' : 'Cancel'}
        confirmLabel={isVie ? 'Xác nhận thu hồi' : 'Confirm Revoke'}
        confirmTone="dangerfill"
        confirmLoading={revoking}
        loadingLabel={isVie ? 'Đang thu hồi…' : 'Revoking…'}
        onConfirm={submitRevoke}
      >
        {revokeTarget && (
          <>
            <div className="box soft">
              <p style={{ margin: 0 }}>
                <b>{isVie ? 'Lý do ghi nhận:' : 'Recorded reason:'}</b>{' '}
                {revokeTarget.reason ? t(revokeTarget.reason) : '—'}
              </p>
              <p style={{ margin: '6px 0 0' }}>
                <b>{isVie ? 'Phụ phí:' : 'Surcharge:'}</b>{' '}
                {revokeTarget.surchargePercent ?? 0}% ({revokeTarget.sessionsUsed}/
                {revokeTarget.sessionsTotal} {isVie ? 'phiên' : 'sessions'})
              </p>
            </div>

            <div className="field">
              <label>
                {isVie
                  ? 'Lý do thu hồi (bắt buộc, lưu vào nhật ký)'
                  : 'Revoke reason (required, saved to audit log)'}
              </label>
              <textarea
                className="inp"
                value={revokeReason}
                onChange={(e) => setRevokeReason(e.target.value)}
                rows={4}
                maxLength={MAX_REVOKE_REASON}
                placeholder={
                  isVie
                    ? 'Ví dụ: Khiếu nại đã được phân xử lại, bằng chứng bưu cục cho thấy người bán gửi hàng đúng hạn.'
                    : 'e.g. Dispute re-evaluated, carrier proof confirms on-time shipment.'
                }
              />
              <span className="hint" style={{ textAlign: 'right', display: 'block' }}>
                {revokeReason.length}/{MAX_REVOKE_REASON}
              </span>
            </div>

            {revokeError && (
              <div className="box soft" style={{ color: 'var(--red)' }}>
                {revokeError}
              </div>
            )}
          </>
        )}
      </AdminModal>
    </div>
  );
}
