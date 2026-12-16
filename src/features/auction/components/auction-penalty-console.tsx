'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { formatUniformDateTime } from '@/lib/date-utils';
import { useLanguage } from '@/context/language-context';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Gavel,
  LoaderCircle,
  RefreshCw,
  ShieldAlert,
  Undo2,
  X,
} from 'lucide-react';
import { auctionError, auctionService } from '../services/auction.service';
import type { AuctionPenaltyAdminDto } from '../types/auction.types';
import { AdminDataTable, AdminTableColumn } from '@/features/admin/components/shared/admin-data-table';
import { AdminModal } from '@/features/admin/components/shared/admin-modal';
import { StatusBadge, StatusTone } from '@/features/admin/components/shared/status-badge';

const MAX_REVOKE_REASON = 500;

const levelMeta: Record<number, { label: string; tone: StatusTone }> = {
  1: { label: 'L1 · Cảnh cáo', tone: 'o' },
  2: { label: 'L2 · Cảnh cáo nặng', tone: 'o' },
  3: { label: 'L3 · Phụ phí 20%', tone: 'r' },
  4: { label: 'L4 · Phụ phí 30%', tone: 'r' },
  5: { label: 'L5 · Khoá bán 30 ngày', tone: 'r' },
};

function formatDate(value?: string | null) {
  return formatUniformDateTime(value, { fallback: '—' });
}

/**
 * Sổ án phạt giao hàng của người bán (L1–L5) + thu hồi án phạt.
 *
 * Trước đây thang phạt chỉ hiện trong trang chi tiết phiên của chính người bán, Ban quản trị
 * không có chỗ nào xem toàn bộ án phạt đang hiệu lực, cũng không có cách sửa một án phạt bị
 * tạo nhầm — người bán bị oan phải chịu phụ phí/khoá bán cho tới khi hết hạn.
 */
export function AuctionPenaltyConsole() {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [items, setItems] = useState<AuctionPenaltyAdminDto[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Mặc định xem TẤT CẢ: án đã chạy xong (Consumed) vẫn là lịch sử người vận hành cần thấy —
  // trước đây mặc định lọc Active nên một seller chỉ có án Consumed trông như chưa từng bị phạt.
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [minLevel, setMinLevel] = useState<string>('');

  const [revokeTarget, setRevokeTarget] = useState<AuctionPenaltyAdminDto | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [revoking, setRevoking] = useState(false);
  const [revokeError, setRevokeError] = useState<string | null>(null);

  const load = useCallback(
    async (nextCursor?: string) => {
      if (nextCursor) setLoadingMore(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await auctionService.getPenalties(
          {
            status: statusFilter || undefined,
            minLevel: minLevel ? Number(minLevel) : undefined,
          },
          nextCursor,
          20,
        );
        setItems((prev) => (nextCursor ? [...prev, ...res.items] : res.items));
        setCursor(res.nextCursor);
      } catch (err: unknown) {
        setError(auctionError(err) || 'Không tải được danh sách án phạt.');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [statusFilter, minLevel],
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
      setRevokeError('Lý do thu hồi phải có ít nhất 10 ký tự để lưu vết kiểm toán.');
      return;
    }
    if (reason.length > MAX_REVOKE_REASON) {
      setRevokeError(`Lý do tối đa ${MAX_REVOKE_REASON} ký tự.`);
      return;
    }

    setRevoking(true);
    setRevokeError(null);
    try {
      const res = await auctionService.revokePenalty(revokeTarget.penaltyId, reason);
      setItems((prev) =>
        prev.map((p) =>
          p.penaltyId === res.penaltyId
            ? {
                ...p,
                status: res.status,
                revokedAt: res.revokedAt,
                revokeReason: res.revokeReason,
                revokedByAdminName: 'Bạn',
              }
            : p,
        ),
      );
      setSuccess(`Đã thu hồi án phạt L${res.strikeLevel} của ${revokeTarget.sellerName ?? 'người bán'}.`);
      setRevokeTarget(null);
    } catch (err: unknown) {
      setRevokeError(auctionError(err));
    } finally {
      setRevoking(false);
    }
  }

  const activeCount = items.filter((p) => p.status === 'Active').length;
  const consumedCount = items.filter((p) => p.status === 'Consumed').length;

  const columns: AdminTableColumn<AuctionPenaltyAdminDto>[] = [
    {
      key: 'seller',
      label: 'Người bán',
      render: (p) => (
        <span>
          <b>{p.sellerName ?? 'Không rõ'}</b>
          <br />
          <small className="muted">{p.sellerEmail ?? p.sellerId.slice(0, 8)}</small>
        </span>
      ),
    },
    {
      key: 'level',
      label: 'Mức',
      render: (p) => {
        const meta = levelMeta[p.strikeLevel] ?? levelMeta[1];
        return (
          <span>
            <StatusBadge label={meta.label} tone={meta.tone} />
            {p.escrowReleasedAtStrike ? (
              <small style={{ display: 'block', color: 'var(--red)', marginTop: 4 }}>Ký quỹ đã giải ngân khi phạt</small>
            ) : null}
          </span>
        );
      },
    },
    {
      key: 'sessions',
      label: 'Lượt phụ phí',
      render: (p) => (
        <span className="mono muted">
          {p.sessionsUsed}/{p.sessionsTotal}
          {p.surchargePercent != null ? <span style={{ color: '#B54708' }}> · {p.surchargePercent}%</span> : null}
          {p.banUntil ? (
            <>
              <br />
              <Ban size={10} style={{ display: 'inline' }} /> tới {formatDate(p.banUntil)}
            </>
          ) : null}
        </span>
      ),
    },
    {
      key: 'reason',
      label: 'Lý do',
      render: (p) => (
        <span className="muted">
          {p.reason ?? '—'}
          {p.revokedAt ? (
            <>
              <br />
              <small style={{ color: 'var(--red)' }}>
                Đã thu hồi: {p.revokeReason ?? '—'} ({p.revokedByAdminName ?? 'N/A'})
              </small>
            </>
          ) : null}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Hiệu lực',
      render: (p) => (
        <StatusBadge
          label={p.status === 'Active' ? 'Đang hiệu lực' : p.status === 'Consumed' ? 'Đã chạy xong' : 'Đã thu hồi'}
          tone={p.status === 'Active' ? 'o' : 'n'}
        />
      ),
    },
    { key: 'createdAt', label: 'Ghi nhận', render: (p) => <span className="muted">{formatDate(p.createdAt)}</span> },
    {
      key: 'actions',
      label: 'Thao tác',
      numeric: true,
      render: (p) => (
        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
          <Link href={`/auctions/${p.sourceAuctionId}`} className="btn sm">
            Phiên gốc
          </Link>
          {p.status !== 'Revoked' && (
            <button type="button" className="btn sm danger" onClick={() => openRevoke(p)}>
              <Undo2 size={12} /> Thu hồi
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
          <h1>Án phạt người bán</h1>
          <p className="desc">Thang phạt giao hàng L1–L5 theo Quy chế giao nhận. Thu hồi án phạt khi phán quyết sai — thao tác được lưu vết.</p>
        </div>
        <button type="button" className="btn" onClick={() => void load()}>
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Làm mới
        </button>
      </div>

      {error && (
        <div role="alert" className="box soft" style={{ color: 'var(--red)' }}>
          {error}
        </div>
      )}
      {success && (
        <div role="status" className="box soft" style={{ color: 'var(--green)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <CheckCircle2 size={16} /> {success}
          <button type="button" className="iconbtn" style={{ marginLeft: 'auto' }} onClick={() => setSuccess(null)}>
            <X size={14} />
          </button>
        </div>
      )}

      <div className="card" style={{ padding: 16, display: 'flex', flexWrap: 'wrap', alignItems: 'end', gap: 16 }}>
        <div className="field" style={{ gap: 4 }}>
          <label>{isVie ? 'Trạng thái' : 'Status'}</label>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="inp" style={{ width: 'auto' }}>
            <option value="">{isVie ? 'Tất cả' : 'All'}</option>
            <option value="Active">{isVie ? 'Đang hiệu lực' : 'Active'}</option>
            <option value="Consumed">{isVie ? 'Đã chạy xong' : 'Consumed'}</option>
            <option value="Revoked">{isVie ? 'Đã thu hồi' : 'Revoked'}</option>
          </select>
        </div>

        <div className="field" style={{ gap: 4 }}>
          <label>{isVie ? 'Mức phạt tối thiểu' : 'Minimum level'}</label>
          <select value={minLevel} onChange={(e) => setMinLevel(e.target.value)} className="inp" style={{ width: 'auto' }}>
            <option value="">{isVie ? 'Tất cả' : 'All'}</option>
            <option value="3">{isVie ? 'Từ L3 (có phụ phí)' : 'From L3 (surcharge)'}</option>
            <option value="5">{isVie ? 'L5 (khoá bán)' : 'L5 (listing block)'}</option>
          </select>
        </div>

        <span className="tag" style={{ marginLeft: 'auto' }}>
          <ShieldAlert size={13} style={{ display: 'inline', marginRight: 4 }} />
          {activeCount} {isVie ? 'đang hiệu lực' : 'active'}
          {consumedCount > 0 ? ` · ${consumedCount} ${isVie ? 'đã chạy xong' : 'consumed'}` : ''}
        </span>
      </div>

      <AdminDataTable<AuctionPenaltyAdminDto>
        title="Sổ án phạt"
        rows={items}
        rowKey={(p) => p.penaltyId}
        columns={columns}
        totalCount={items.length}
        page={0}
        pageSize={Math.max(items.length, 1)}
        loading={loading}
        emptyTitle="Không có án phạt nào khớp bộ lọc"
      />

      {cursor && !loading && (
        <div className="flex justify-center" style={{ marginTop: 16 }}>
          <button type="button" className="btn" disabled={loadingMore} onClick={() => void load(cursor)}>
            {loadingMore ? 'Đang tải...' : 'Tải thêm án phạt'}
          </button>
        </div>
      )}

      <AdminModal
        open={!!revokeTarget}
        onClose={() => setRevokeTarget(null)}
        title={revokeTarget ? `Thu hồi án phạt L${revokeTarget.strikeLevel}` : ''}
        description={revokeTarget ? `${revokeTarget.sellerName ?? 'Người bán'} · ${revokeTarget.sellerEmail ?? revokeTarget.sellerId.slice(0, 8)}` : undefined}
        cancelLabel="Huỷ"
        confirmLabel="Xác nhận thu hồi"
        confirmTone="danger"
        confirmLoading={revoking}
        loadingLabel="Đang thu hồi…"
        onConfirm={submitRevoke}
      >
        {revokeTarget && (
          <>
            <div className="box soft">
              <p style={{ margin: 0 }}>
                <b>Lý do ghi nhận:</b> {revokeTarget.reason ?? '—'}
              </p>
              <p style={{ margin: '6px 0 0' }}>
                <b>Phụ phí:</b> {revokeTarget.surchargePercent ?? 0}% trong {revokeTarget.sessionsTotal} phiên · đã dùng {revokeTarget.sessionsUsed}
              </p>
            </div>

            <div className="field">
              <label>Lý do thu hồi (bắt buộc, lưu vào nhật ký)</label>
              <textarea
                className="inp"
                value={revokeReason}
                onChange={(e) => setRevokeReason(e.target.value)}
                rows={4}
                maxLength={MAX_REVOKE_REASON}
                placeholder="Ví dụ: Khiếu nại đã được phân xử lại, bằng chứng bưu cục cho thấy người bán gửi hàng đúng hạn."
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
