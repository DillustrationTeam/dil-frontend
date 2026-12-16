'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { paymentService } from '../services/payment.service';
import type { PayoutDto, UpdatePayoutStatusRequest } from '../types/payment.types';
import { formatUniformDateTime } from '@/lib/date-utils';
import { AdminDataTable, AdminTableColumn } from '@/features/admin/components/shared/admin-data-table';
import { AdminModal } from '@/features/admin/components/shared/admin-modal';
import { StatCards } from '@/features/admin/components/shared/stat-cards';
import { StatusBadge, StatusTone } from '@/features/admin/components/shared/status-badge';

function formatVnd(value: number) {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDate(isoString?: string | null) {
  if (!isoString) return '—';
  return formatUniformDateTime(isoString, { fallback: isoString });
}

const STATUS_BADGES: Record<string, { label: string; tone: StatusTone }> = {
  Pending: { label: 'Chờ duyệt', tone: 'o' },
  Processed: { label: 'Đã chuyển tiền', tone: 'g' },
  Rejected: { label: 'Đã từ chối (Hoàn ví)', tone: 'r' },
};

export function AdminPayoutScreen() {
  const [items, setItems] = useState<PayoutDto[]>([]);
  const [tabCounts, setTabCounts] = useState<Record<'Pending' | 'All' | 'Processed' | 'Rejected', number>>({
    Pending: 0,
    All: 0,
    Processed: 0,
    Rejected: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState<'All' | 'Pending' | 'Processed' | 'Rejected'>('Pending');
  const [searchUserId, setSearchUserId] = useState('');
  const [appliedUserId, setAppliedUserId] = useState('');
  const [nextCursor, setNextCursor] = useState<string | null>(null);

  // Modal actions
  const [selectedPayout, setSelectedPayout] = useState<PayoutDto | null>(null);
  const [actionType, setActionType] = useState<'approve' | 'reject' | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Form inputs for modals
  const [transactionRef, setTransactionRef] = useState('');
  const [payoutNote, setPayoutNote] = useState('');
  const [payoutMethod, setPayoutMethod] = useState<'payos' | 'manual'>('payos');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fetchPayouts = useCallback(
    async (cursor?: string, append = false, signal?: AbortSignal) => {
      if (signal?.aborted) return;
      setLoading(true);
      setError(null);
      try {
        const [res, allRes] = await Promise.all([
          paymentService.adminPayouts({
            status: statusFilter === 'All' ? undefined : statusFilter,
            userId: appliedUserId.trim() || undefined,
            cursor: cursor || undefined,
            limit: 20,
          }, signal),
          !append && statusFilter !== 'All'
            ? paymentService
                .adminPayouts({
                  status: undefined,
                  userId: appliedUserId.trim() || undefined,
                  limit: 100,
                }, signal)
                .catch(() => null)
            : Promise.resolve(null),
        ]);
        if (signal?.aborted) return;
        if (append) {
          setItems((prev) => [...prev, ...res.items]);
        } else {
          setItems(res.items);
          const source = statusFilter === 'All' ? res.items : allRes?.items;
          if (source) {
            setTabCounts({
              Pending: source.filter((p) => p.payoutStatus === 'Pending').length,
              Processed: source.filter((p) => p.payoutStatus === 'Processed').length,
              Rejected: source.filter((p) => p.payoutStatus === 'Rejected').length,
              All: source.length,
            });
          }
        }
        setNextCursor(res.nextCursor);
      } catch (err: unknown) {
        if (signal?.aborted) return;
        setError(err instanceof Error ? err.message : 'Không tải được danh sách yêu cầu rút tiền.');
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [statusFilter, appliedUserId]
  );

  useEffect(() => {
    const controller = new AbortController();
    // Hủy truy vấn cũ khi đổi bộ lọc; bắt đầu tải ở lượt bất đồng bộ tiếp theo.
    void Promise.resolve().then(() => fetchPayouts(undefined, false, controller.signal));
    return () => controller.abort();
  }, [fetchPayouts]);

  const handleCopy = (text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(text);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const openActionModal = (payout: PayoutDto, type: 'approve' | 'reject') => {
    setSelectedPayout(payout);
    setActionType(type);
    setPayoutMethod('payos');
    setModalError(null);
    setTransactionRef('');
    setPayoutNote('');
  };

  const closeActionModal = () => {
    if (isSubmitting) return;
    setSelectedPayout(null);
    setActionType(null);
    setModalError(null);
    setTransactionRef('');
    setPayoutNote('');
  };

  const handleSubmitStatus = async () => {
    if (!selectedPayout || !actionType) return;

    if (actionType === 'reject' && !payoutNote.trim()) {
      setModalError('Vui lòng nhập lý do từ chối (bắt buộc để thông báo cho họa sĩ).');
      return;
    }

    if (actionType === 'approve' && payoutMethod === 'manual' && !transactionRef.trim()) {
      setModalError('Vui lòng nhập mã giao dịch ngân hàng đã chuyển khoản thành công.');
      return;
    }

    setIsSubmitting(true);
    setModalError(null);

    const payload: UpdatePayoutStatusRequest = {
      payoutStatus: actionType === 'approve' ? 'Processed' : 'Rejected',
      payoutNote: payoutNote.trim() || null,
      transactionRef: actionType === 'approve' && payoutMethod === 'manual' ? transactionRef.trim() : null,
    };

    try {
      await paymentService.updatePayoutStatus(selectedPayout.payoutRequestId, payload);
      setSuccessMsg(
        actionType === 'approve'
          ? `Đã duyệt thành công yêu cầu #${selectedPayout.payoutRequestId.substring(0, 8)} (${formatVnd(selectedPayout.amount)}). Trạng thái đơn đã chuyển sang "Đã chuyển tiền (Processed)".`
          : `Đã từ chối yêu cầu #${selectedPayout.payoutRequestId.substring(0, 8)}. Hệ thống đã tự động hoàn trả ${formatVnd(selectedPayout.amount)} về số dư ví Creator.`
      );
      setSelectedPayout(null);
      setActionType(null);
      await fetchPayouts();
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : 'Có lỗi xảy ra khi cập nhật trạng thái.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Metrics summary from loaded items
  const pendingCount = items.filter((x) => x.payoutStatus === 'Pending').length;
  const pendingTotal = items
    .filter((x) => x.payoutStatus === 'Pending')
    .reduce((acc, curr) => acc + curr.amount, 0);

  const columns: AdminTableColumn<PayoutDto>[] = [
    {
      key: 'id',
      label: 'Mã yêu cầu',
      render: (payout) => (
        <span className="mono" style={{ color: 'var(--accent)', fontWeight: 600, cursor: 'pointer' }} onClick={() => handleCopy(payout.payoutRequestId)}>
          #{payout.payoutRequestId.substring(0, 8)}{' '}
          {copiedId === payout.payoutRequestId ? <Check className="w-3.5 h-3.5" style={{ display: 'inline' }} /> : <Copy className="w-3.5 h-3.5" style={{ display: 'inline' }} />}
        </span>
      ),
    },
    { key: 'amount', label: 'Số tiền rút', numeric: true, render: (payout) => <b>{formatVnd(payout.amount)}</b> },
    {
      key: 'bank',
      label: 'Tài khoản thụ hưởng',
      render: (payout) =>
        payout.bankAccount ? (
          <span style={{ fontSize: 12.5 }}>
            <Building2 className="w-3.5 h-3.5" style={{ display: 'inline' }} /> {payout.bankAccount.bankName}
            <br />
            <span className="mono muted">STK: {payout.bankAccount.accountNumberMasked}</span>
            <br />
            <span className="muted">Chủ TK: {payout.bankAccount.accountHolder}</span>
          </span>
        ) : (
          <span className="muted">Không có thông tin</span>
        ),
    },
    {
      key: 'notes',
      label: 'Ghi chú',
      render: (payout) => (
        <span className="muted" style={{ fontSize: 12.5 }}>
          {payout.payoutNote ? <>Ghi chú: {payout.payoutNote}</> : null}
          {payout.transactionRef ? (
            <>
              <br />
              Mã GD: {payout.transactionRef}
            </>
          ) : null}
          {payout.rejectReason ? (
            <>
              <br />
              Lý do từ chối: {payout.rejectReason}
            </>
          ) : null}
          {!payout.payoutNote && !payout.transactionRef && !payout.rejectReason ? '—' : null}
        </span>
      ),
    },
    {
      key: 'time',
      label: 'Thời gian',
      render: (payout) => (
        <span className="muted" style={{ fontSize: 12.5 }}>
          Tạo: {formatDate(payout.createdAt)}
          {payout.processedAt ? (
            <>
              <br />
              Xử lý: {formatDate(payout.processedAt)}
            </>
          ) : null}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Trạng thái',
      render: (payout) => {
        const info = STATUS_BADGES[payout.payoutStatus] || { label: payout.payoutStatus, tone: 'n' as StatusTone };
        return <StatusBadge label={info.label} tone={info.tone} />;
      },
    },
    {
      key: 'actions',
      label: 'Thao tác',
      numeric: true,
      render: (payout) =>
        payout.payoutStatus === 'Pending' ? (
          <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
            <button type="button" className="btn sm primary" onClick={() => openActionModal(payout, 'approve')}>
              <Check className="w-3.5 h-3.5" /> Duyệt
            </button>
            <button type="button" className="btn sm danger" onClick={() => openActionModal(payout, 'reject')}>
              <X className="w-3.5 h-3.5" /> Từ chối
            </button>
          </div>
        ) : (
          <span className="muted">Đã hoàn tất</span>
        ),
    },
  ];

  return (
    <div className="wrap">
      <div className="pagehead">
        <div>
          <h1>Payout Approvals & Settlement</h1>
          <p className="desc">
            Đối soát thông tin tài khoản ngân hàng họa sĩ, phê duyệt giải ngân tự động qua cổng PayOS hoặc xác nhận chuyển khoản thủ công.
          </p>
        </div>
        <button type="button" className="btn" onClick={() => void fetchPayouts()} disabled={loading}>
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Làm mới
        </button>
      </div>

      <StatCards
        items={[
          { label: 'Yêu cầu chờ duyệt', value: loading && items.length === 0 ? '...' : `${pendingCount} đơn`, icon: <Clock className="w-3.5 h-3.5" />, tone: 'orange' },
          { label: 'Tổng tiền chờ chi', value: loading && items.length === 0 ? '...' : formatVnd(pendingTotal), icon: <Banknote className="w-3.5 h-3.5" /> },
          { label: 'Kênh chi tiền', value: 'PayOS VietQR + Thủ công', icon: <ShieldCheck className="w-3.5 h-3.5" />, tone: 'green' },
        ]}
      />

      {successMsg && (
        <div className="box soft" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--green)' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CheckCircle2 className="w-5 h-5" />
            {successMsg}
          </span>
          <button type="button" className="iconbtn" onClick={() => setSuccessMsg(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="box soft" style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--red)' }}>
          <AlertCircle className="w-5 h-5" />
          {error}
        </div>
      )}

      <AdminDataTable<PayoutDto>
        title="Yêu cầu rút tiền"
        rows={items}
        rowKey={(p) => p.payoutRequestId}
        columns={columns}
        totalCount={items.length}
        tabs={(['Pending', 'All', 'Processed', 'Rejected'] as const).map((tab) => ({
          key: tab,
          label: tab === 'All' ? 'Tất cả' : tab === 'Pending' ? 'Chờ duyệt' : tab === 'Processed' ? 'Đã duyệt' : 'Đã từ chối',
          count: tabCounts[tab],
        }))}
        activeTab={statusFilter}
        onTabChange={(key) => setStatusFilter(key as typeof statusFilter)}
        searchValue={searchUserId}
        onSearchChange={(v) => {
          setSearchUserId(v);
          setAppliedUserId(v);
        }}
        searchPlaceholder="Lọc theo họa sĩ User ID..."
        page={0}
        pageSize={Math.max(items.length, 1)}
        loading={loading && items.length === 0}
        emptyTitle="Không có yêu cầu rút tiền nào"
        emptyHint={statusFilter !== 'All' ? `Không có bản ghi nào ở trạng thái "${statusFilter}".` : 'Hàng chờ hiện tại đang trống.'}
      />

      {nextCursor && (
        <div style={{ display: 'flex', justifyContent: 'center', marginTop: 12 }}>
          <button type="button" className="btn" onClick={() => fetchPayouts(nextCursor, true)} disabled={loading}>
            {loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : null}
            Tải thêm bản ghi tiếp theo
          </button>
        </div>
      )}

      <AdminModal
        open={!!(selectedPayout && actionType)}
        onClose={closeActionModal}
        title={actionType === 'approve' ? 'Xác Nhận Chuyển Khoản' : 'Từ Chối Yêu Cầu Rút Tiền'}
        description={selectedPayout ? `Mã yêu cầu: #${selectedPayout.payoutRequestId}` : undefined}
        cancelLabel="Hủy bỏ"
        confirmLabel={
          actionType === 'reject'
            ? 'Từ chối & Hoàn Tiền'
            : payoutMethod === 'payos'
              ? '⚡ Xác Nhận Chi Tự Động (PayOS)'
              : 'Xác Nhận Đã Chuyển Thủ Công'
        }
        confirmTone={actionType === 'reject' ? 'danger' : 'primary'}
        confirmLoading={isSubmitting}
        onConfirm={handleSubmitStatus}
      >
        {selectedPayout && actionType && (
          <div className="space-y-6">
            {/* Target Account Snapshot Card */}
            <div className="p-4 rounded-xl bg-[#F0E7D8] border border-[#221E1A]/10 space-y-3">
              <div className="flex justify-between items-center pb-2 border-b border-[#221E1A]/10">
                <span className="text-xs text-[#6E6459]">Số tiền cần thanh toán</span>
                <span className="text-lg font-extrabold text-[#8A6A1F]">
                  {formatVnd(selectedPayout.amount)}
                </span>
              </div>
              {selectedPayout.bankAccount ? (
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-[#6E6459]">Ngân hàng:</span>
                    <p className="text-[#241F1A] font-medium">{selectedPayout.bankAccount.bankName}</p>
                  </div>
                  <div>
                    <span className="text-[#6E6459]">Số tài khoản:</span>
                    <p className="text-[#241F1A] font-mono font-medium">
                      {selectedPayout.bankAccount.accountNumberMasked}
                    </p>
                  </div>
                  <div className="col-span-2">
                    <span className="text-[#6E6459]">Chủ tài khoản:</span>
                    <p className="text-[#241F1A] uppercase font-medium">
                      {selectedPayout.bankAccount.accountHolder}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[#A8321C]">Không tìm thấy thông tin ngân hàng thụ hưởng.</p>
              )}
            </div>

            {/* Warning when Rejecting */}
            {actionType === 'reject' && (
              <div className="p-3.5 rounded-xl bg-[#8A6A1F]/10 border border-[#8A6A1F]/30 text-xs text-[#8A6A1F] flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  <strong>Cảnh báo:</strong> Khi từ chối, toàn bộ số tiền{' '}
                  <strong>{formatVnd(selectedPayout.amount)}</strong> sẽ được hệ thống{' '}
                  <strong>hoàn trả ngay lập tức</strong> vào số dư ví của họa sĩ. </span>
              </div>
            )}

            {/* Form Fields */}
            <div className="space-y-4">
              {actionType === 'approve' && (
                <div className="space-y-3">
                  <label className="block text-xs font-medium text-[#746A5F]"> Phương Thức Chi Tiền </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPayoutMethod('payos')}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        payoutMethod === 'payos'
                          ? 'bg-[#2F6B63]/15 border-[#2F6B63]/30 text-[#241F1A] shadow-sm'
                          : 'bg-[#F0E7D8] border-[#221E1A]/10 text-[#6E6459] hover:border-[#221E1A]/20'
                      }`}
                    >
                      <div className="font-bold text-xs flex items-center gap-1.5 text-[#2F6B63]">
                        <span>⚡ Tự động qua PayOS</span>
                      </div>
                      <p className="text-[11px] text-[#6E6459] mt-1"> Hệ thống tự động phát lệnh chi hộ qua API PayOS về STK của họa sĩ. </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPayoutMethod('manual')}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        payoutMethod === 'manual'
                          ? 'bg-[#B24A26]/15 border-[#B24A26]/60 text-[#241F1A] shadow-sm ring-1 ring-[#B24A26]/30'
                          : 'bg-[#F0E7D8] border-[#221E1A]/10 text-[#6E6459] hover:border-[#221E1A]/20'
                      }`}
                    >
                      <div className="font-bold text-xs flex items-center gap-1.5 text-[#3B4C86]">
                        <span>📝 Chuyển thủ công</span>
                      </div>
                      <p className="text-[11px] text-[#6E6459] mt-1"> quản trị viên tự chuyển bằng app ngân hàng rồi nhập mã giao dịch. </p>
                    </button>
                  </div>

                  {payoutMethod === 'manual' ? (
                    <div className="pt-2">
                      <label className="block text-xs font-medium text-[#746A5F] mb-1.5"> Mã Giao Dịch Ngân Hàng (Transaction Ref) <span className="text-[#A8321C]">*</span>
                      </label>
                      <input
                        type="text"
                        placeholder="Ví dụ: FT24050982341..."
                        value={transactionRef}
                        onChange={(e) => setTransactionRef(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-[#F0E7D8] border border-[#221E1A]/10 text-xs text-[#241F1A] placeholder-[#6E6459] focus:outline-none focus:border-[#B24A26] focus:ring-1 focus:ring-[#B24A26]/40"
                      />
                      <p className="text-[11px] text-[#6E6459] mt-1"> Nhập mã tham chiếu từ ứng dụng ngân hàng sau khi quản trị viên thực hiện chuyển khoản thành công. </p>
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-[#2F6B63]/10 border border-[#2F6B63]/30 text-xs text-[#2F6B63]"> Hệ thống sẽ gọi trực tiếp API Kênh chi hộ của PayOS để chuyển <strong>{formatVnd(selectedPayout.amount)}</strong> vào tài khoản thụ hưởng. </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#746A5F] mb-1.5">
                  {actionType === 'approve' ? 'Ghi Chú Xử Lý (Tùy chọn)' : 'Lý Do Từ Chối (Bắt buộc)'}
                </label>
                <textarea
                  rows={3}
                  placeholder={
                    actionType === 'approve'
                      ? 'Nhập ghi chú hoặc lời nhắn cho họa sĩ...'
                      : 'Nêu rõ lý do từ chối (STK không đúng, tên chủ tài khoản sai lệch, nghi vấn gian lận...)'
                  }
                  value={payoutNote}
                  onChange={(e) => setPayoutNote(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F0E7D8] border border-[#221E1A]/10 text-xs text-[#241F1A] placeholder-[#6E6459] focus:outline-none focus:border-[#3B4C86]/30"
                />
              </div>

              {modalError && (
                <div className="box soft" style={{ color: 'var(--red)' }}>
                  {modalError}
                </div>
              )}
            </div>
          </div>
        )}
      </AdminModal>
    </div>
  );
}
