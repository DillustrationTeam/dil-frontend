'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  RefreshCw,
  X,
} from 'lucide-react';
import { useLanguage } from '@/context/language-context';
import { paymentService } from '../services/payment.service';
import type { PayoutDto, UpdatePayoutStatusRequest } from '../types/payment.types';
import { formatUniformDateTime } from '@/lib/date-utils';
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

const AVATAR_PALETTE = ['#E11D48', '#7C3AED', '#2563EB', '#059669', '#D97706', '#DB2777'];

function avatarColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i += 1) {
    h = (h * 31 + name.charCodeAt(i)) | 0;
  }
  return AVATAR_PALETTE[Math.abs(h) % AVATAR_PALETTE.length];
}

function initialsOf(name: string | null | undefined): string {
  const parts = (name || 'U').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

function formatMaskedAccount(masked: string): string {
  const last4 = masked.slice(-4);
  return `•••• ${last4}`;
}

function formatVnd(value: number, isVie: boolean): string {
  return `${Math.round(value).toLocaleString(isVie ? 'vi-VN' : 'en-US')} ₫`;
}

function formatDate(isoString?: string | null) {
  if (!isoString) return '—';
  return formatUniformDateTime(isoString, { fallback: isoString });
}

function getStatusBadge(status: string, isVie: boolean): { label: string; tone: StatusTone } {
  switch (status) {
    case 'Pending':
      return { label: isVie ? 'Chờ duyệt' : 'Pending', tone: 'b' };
    case 'Processed':
      return { label: isVie ? 'Thành công' : 'Processed', tone: 'g' };
    case 'Rejected':
      return { label: isVie ? 'Từ chối' : 'Rejected', tone: 'r' };
    default:
      return { label: status, tone: 'n' };
  }
}

export function AdminPayoutScreen() {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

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

  const [statusFilter, setStatusFilter] = useState<'All' | 'Pending' | 'Processed' | 'Rejected'>('Pending');
  const [searchUserId, setSearchUserId] = useState('');
  const [appliedUserId, setAppliedUserId] = useState('');
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [page, setPage] = useState(0);

  const [inspectedPayout, setInspectedPayout] = useState<PayoutDto | null>(null);
  const [selectedPayout, setSelectedPayout] = useState<PayoutDto | null>(null);
  const [actionType, setActionType] = useState<'approve' | 'reject' | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const [payoutMethod, setPayoutMethod] = useState<'payos' | 'manual'>('payos');
  const [transactionRef, setTransactionRef] = useState('');
  const [payoutNote, setPayoutNote] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fetchPayouts = useCallback(
    async (cursor?: string, append = false, signal?: AbortSignal) => {
      if (signal?.aborted) return;
      setLoading(true);
      setError(null);
      try {
        const [res, allRes] = await Promise.all([
          paymentService.adminPayouts(
            {
              status: statusFilter === 'All' ? undefined : statusFilter,
              userId: appliedUserId.trim() || undefined,
              cursor: cursor || undefined,
              limit: 20,
            },
            signal,
          ),
          !append && statusFilter !== 'All'
            ? paymentService
                .adminPayouts(
                  {
                    status: undefined,
                    userId: appliedUserId.trim() || undefined,
                    limit: 100,
                  },
                  signal,
                )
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
        setError(
          err instanceof Error
            ? err.message
            : isVie
              ? 'Không tải được danh sách yêu cầu rút tiền.'
              : 'Failed to load payout requests.',
        );
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [statusFilter, appliedUserId, isVie],
  );

  useEffect(() => {
    const controller = new AbortController();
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
      setModalError(
        isVie
          ? 'Vui lòng nhập lý do từ chối (bắt buộc để thông báo cho họa sĩ).'
          : 'Please enter a rejection reason (required to notify the creator).',
      );
      return;
    }

    if (actionType === 'approve' && payoutMethod === 'manual' && !transactionRef.trim()) {
      setModalError(
        isVie
          ? 'Vui lòng nhập mã giao dịch ngân hàng đã chuyển khoản thành công.'
          : 'Please enter the bank transaction reference.',
      );
      return;
    }

    setIsSubmitting(true);
    setModalError(null);

    const payload: UpdatePayoutStatusRequest = {
      payoutStatus: actionType === 'approve' ? 'Processed' : 'Rejected',
      payoutNote: payoutNote.trim() || null,
      transactionRef:
        actionType === 'approve' && payoutMethod === 'manual' ? transactionRef.trim() : null,
    };

    try {
      await paymentService.updatePayoutStatus(selectedPayout.payoutRequestId, payload);
      setSuccessMsg(
        actionType === 'approve'
          ? isVie
            ? `Đã duyệt chi trả ${formatVnd(selectedPayout.amount, true)} (${payoutMethod === 'payos' ? 'qua PayOS' : 'thủ công'}).`
            : `Approved payout of ${formatVnd(selectedPayout.amount, false)} (${payoutMethod === 'payos' ? 'via PayOS' : 'manual'}).`
          : isVie
            ? `Đã từ chối yêu cầu rút tiền và hoàn ${formatVnd(selectedPayout.amount, true)} vào ví họa sĩ.`
            : `Rejected payout request and refunded ${formatVnd(selectedPayout.amount, false)} to creator wallet.`,
      );
      setSelectedPayout(null);
      setActionType(null);
      setInspectedPayout(null);
      void fetchPayouts(undefined, false);
    } catch (err: unknown) {
      setModalError(
        err instanceof Error
          ? err.message
          : isVie
            ? 'Không thể cập nhật trạng thái yêu cầu rút tiền.'
            : 'Unable to update payout request status.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const paginatedItems = useMemo(
    () => items.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE),
    [items, safePage],
  );

  const tableLabels: Partial<AdminDataTableLabels> | undefined = isVie
    ? undefined
    : {
        results: 'results',
        noResults: 'No payout requests found',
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

  const columns: AdminTableColumn<PayoutDto>[] = [
    {
      key: 'id',
      label: isVie ? 'Mã' : 'ID',
      render: (payout) => (
        <span>#PAY-{payout.payoutRequestId.substring(0, 8).toUpperCase()}</span>
      ),
    },
    {
      key: 'requester',
      label: isVie ? 'Người rút' : 'Requester',
      render: (payout) => {
        const name =
          payout.requesterName ||
          payout.bankAccount?.accountHolder ||
          (isVie ? 'Người dùng' : 'Creator');
        return (
          <div className="who">
            <span className="av" style={{ background: avatarColor(name), overflow: 'hidden' }}>
              {payout.requesterAvatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={payout.requesterAvatarUrl}
                  alt={name}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                initialsOf(name)
              )}
            </span>
            <span>
              <b>{name}</b>
              <small className="muted">{formatDate(payout.createdAt)}</small>
            </span>
          </div>
        );
      },
    },
    {
      key: 'amount',
      label: isVie ? 'Số tiền' : 'Amount',
      numeric: true,
      render: (payout) => <b>{formatVnd(payout.amount, isVie)}</b>,
    },
    {
      key: 'net',
      label: isVie ? 'Thực nhận' : 'Net',
      numeric: true,
      render: (payout) => <span>{formatVnd(payout.amount, isVie)}</span>,
    },
    {
      key: 'bank',
      label: isVie ? 'Ngân hàng' : 'Bank',
      render: (payout) =>
        payout.bankAccount ? (
          <span>
            {payout.bankAccount.bankName}
            <div className="muted" style={{ fontSize: 12 }}>
              {formatMaskedAccount(payout.bankAccount.accountNumberMasked)}
            </div>
          </span>
        ) : (
          <span className="muted">—</span>
        ),
    },
    {
      key: 'flags',
      label: isVie ? 'Cờ rủi ro' : 'Risk Flags',
      render: (payout) => {
        const flags: string[] = [];
        if (payout.bankAccount && !payout.bankAccount.isVerified) {
          flags.push(isVie ? 'Ngân hàng chưa xác minh' : 'Unverified bank');
        }
        if (payout.amount >= 50_000_000) {
          flags.push(isVie ? 'Vượt hạn mức 50tr/ngày' : 'Exceeds 50M/day');
        } else if (payout.amount >= 20_000_000) {
          flags.push(isVie ? 'Giá trị cao ≥20tr' : 'High value ≥20M');
        }
        if (flags.length === 0) return <span className="muted">—</span>;
        return (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {flags.map((f) => (
              <StatusBadge key={f} label={f} tone="r" />
            ))}
          </div>
        );
      },
    },
    {
      key: 'status',
      label: isVie ? 'Trạng thái' : 'Status',
      render: (payout) => {
        const info = getStatusBadge(payout.payoutStatus, isVie);
        return <StatusBadge label={info.label} tone={info.tone} />;
      },
    },
  ];

  const drawerActions: AdminDrawerAction[] | undefined =
    inspectedPayout && inspectedPayout.payoutStatus === 'Pending'
      ? [
          {
            label: isVie ? 'Từ chối' : 'Reject',
            tone: 'danger',
            onClick: () => openActionModal(inspectedPayout, 'reject'),
          },
          {
            label: isVie ? 'Duyệt' : 'Approve',
            tone: 'primary',
            onClick: () => openActionModal(inspectedPayout, 'approve'),
          },
        ]
      : undefined;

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
      <div className="head">
        <div>
          <div className="crumb">{isVie ? 'Tài chính' : 'Finance'}</div>
          <h1>{isVie ? 'Duyệt rút tiền' : 'Payout Approvals'}</h1>
        </div>
        <div className="tools">
          <button
            type="button"
            className="btn"
            onClick={() => void fetchPayouts()}
            disabled={loading}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {isVie ? 'Làm mới' : 'Refresh'}
          </button>
        </div>
        <button type="button" className="btn" onClick={() => void fetchPayouts()} disabled={loading}>
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Làm mới
        </button>
      </div>

      {successMsg && (
        <div
          className="box soft"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            color: 'var(--green)',
            marginBottom: 14,
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CheckCircle2 className="w-4 h-4" />
            {successMsg}
          </span>
          <button type="button" className="iconbtn" onClick={() => setSuccessMsg(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div
          className="box soft"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            color: 'var(--red)',
            marginBottom: 14,
          }}
        >
          <AlertCircle className="w-4 h-4" />
          {error}
        </div>
      )}

      <AdminDataTable<PayoutDto>
        title={isVie ? 'Yêu cầu rút tiền' : 'Payout requests'}
        rows={paginatedItems}
        rowKey={(p) => p.payoutRequestId}
        columns={columns}
        totalCount={items.length}
        tabs={(['Pending', 'All', 'Processed', 'Rejected'] as const).map((tab) => ({
          key: tab,
          label:
            tab === 'All'
              ? isVie
                ? 'Tất cả'
                : 'All'
              : tab === 'Pending'
                ? isVie
                  ? 'Chờ duyệt'
                  : 'Pending'
                : tab === 'Processed'
                  ? isVie
                    ? 'Thành công'
                    : 'Processed'
                  : isVie
                    ? 'Từ chối'
                    : 'Rejected',
          count: tabCounts[tab],
        }))}
        activeTab={statusFilter}
        onTabChange={(key) => {
          setStatusFilter(key as typeof statusFilter);
          setPage(0);
        }}
        searchValue={searchUserId}
        onSearchChange={(v) => {
          setSearchUserId(v);
          setAppliedUserId(v);
          setPage(0);
        }}
        searchPlaceholder={isVie ? 'Lọc theo User ID…' : 'Filter by User ID…'}
        labels={tableLabels}
        page={safePage}
        pageSize={PAGE_SIZE}
        onPageChange={setPage}
        onRowClick={(p) => setInspectedPayout(p)}
        loading={loading && items.length === 0}
        emptyTitle={isVie ? 'Không có yêu cầu rút tiền nào' : 'No payout requests found'}
        emptyHint={
          statusFilter !== 'All'
            ? isVie
              ? `Không có bản ghi nào ở trạng thái "${getStatusBadge(statusFilter, true).label}".`
              : `No records with status "${statusFilter}".`
            : isVie
              ? 'Hàng chờ hiện tại đang trống.'
              : 'The payout queue is currently empty.'
        }
      />

      {nextCursor && (
        <div style={{ display: 'flex', justifyContent: 'center', marginTop: 12 }}>
          <button
            type="button"
            className="btn"
            onClick={() => fetchPayouts(nextCursor, true)}
            disabled={loading}
          >
            {loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : null}
            {isVie ? 'Tải thêm bản ghi tiếp theo' : 'Load more records'}
          </button>
        </div>
      )}

      {/* Inspection Drawer matching admin.html C.payouts */}
      <AdminDrawer
        open={!!inspectedPayout}
        onClose={() => setInspectedPayout(null)}
        title={inspectedPayout ? formatVnd(inspectedPayout.amount, isVie) : ''}
        subtitle={
          inspectedPayout
            ? `#PAY-${inspectedPayout.payoutRequestId.substring(0, 8).toUpperCase()}${inspectedPayout.requesterName ? ` · ${inspectedPayout.requesterName}` : ''} · ${formatDate(inspectedPayout.createdAt)}`
            : undefined
        }
        badge={
          inspectedPayout ? (
            <StatusBadge
              label={getStatusBadge(inspectedPayout.payoutStatus, isVie).label}
              tone={getStatusBadge(inspectedPayout.payoutStatus, isVie).tone}
            />
          ) : undefined
        }
        actions={drawerActions}
        closeLabel={isVie ? 'Đóng' : 'Close'}
      >
        {inspectedPayout && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <StatCards
              items={[
                {
                  label: isVie ? 'Số dư khả dụng' : 'Available balance',
                  value:
                    inspectedPayout.walletBalance != null
                      ? formatVnd(inspectedPayout.walletBalance, isVie)
                      : '—',
                },
                {
                  label: isVie ? 'Đang khoá' : 'Locked',
                  value:
                    inspectedPayout.walletLockedBalance != null
                      ? formatVnd(inspectedPayout.walletLockedBalance, isVie)
                      : '—',
                },
                {
                  label: isVie ? 'Thực nhận' : 'Net payout',
                  value: formatVnd(inspectedPayout.amount, isVie),
                  tone: 'green',
                },
              ]}
            />

            {inspectedPayout.amount >= 20_000_000 && (
              <div className="box soft" style={{ color: '#882221', fontSize: 12.5 }}>
                {isVie
                  ? 'Số tiền ≥ 20.000.000 ₫ — vui lòng đối soát kỹ thông tin trước khi duyệt.'
                  : 'Amount ≥ 20,000,000 ₫ — please verify account details carefully before approving.'}
              </div>
            )}

            <div className="sec">
              <h4>{isVie ? 'Tài khoản nhận' : 'Beneficiary account'}</h4>
              {inspectedPayout.bankAccount ? (
                <dl className="kv">
                  <dt>{isVie ? 'Ngân hàng' : 'Bank'}</dt>
                  <dd>{inspectedPayout.bankAccount.bankName}</dd>
                  <dt>{isVie ? 'Số tài khoản' : 'Account number'}</dt>
                  <dd>{formatMaskedAccount(inspectedPayout.bankAccount.accountNumberMasked)}</dd>
                  <dt>{isVie ? 'Chủ tài khoản' : 'Account holder'}</dt>
                  <dd>{inspectedPayout.bankAccount.accountHolder}</dd>
                  <dt>{isVie ? 'Xác minh tài khoản' : 'Verified'}</dt>
                  <dd style={{ fontWeight: 600, color: inspectedPayout.bankAccount.isVerified ? 'var(--green)' : '#DC6803' }}>
                    {inspectedPayout.bankAccount.isVerified
                      ? isVie
                        ? 'Khớp'
                        : 'Verified'
                      : isVie
                        ? 'Chưa xác minh'
                        : 'Unverified'}
                  </dd>
                  <dt>{isVie ? 'Tạo lúc' : 'Created at'}</dt>
                  <dd>{formatDate(inspectedPayout.createdAt)}</dd>
                  {inspectedPayout.processedAt && (
                    <>
                      <dt>{isVie ? 'Xử lý lúc' : 'Processed at'}</dt>
                      <dd>{formatDate(inspectedPayout.processedAt)}</dd>
                    </>
                  )}
                  {inspectedPayout.transactionRef && (
                    <>
                      <dt>{isVie ? 'Mã giao dịch' : 'Transaction ref'}</dt>
                      <dd>{inspectedPayout.transactionRef}</dd>
                    </>
                  )}
                  {inspectedPayout.payoutNote && (
                    <>
                      <dt>{isVie ? 'Ghi chú' : 'Note'}</dt>
                      <dd>{inspectedPayout.payoutNote}</dd>
                    </>
                  )}
                  {inspectedPayout.rejectReason && (
                    <>
                      <dt>{isVie ? 'Lý do từ chối' : 'Rejection reason'}</dt>
                      <dd style={{ color: 'var(--red)' }}>{inspectedPayout.rejectReason}</dd>
                    </>
                  )}
                </dl>
              ) : (
                <div className="box soft" style={{ color: 'var(--red)' }}>
                  {isVie ? 'Không tìm thấy thông tin ngân hàng thụ hưởng.' : 'Beneficiary bank info not found.'}
                </div>
              )}
            </div>

            <div className="sec">
              <h4>{isVie ? 'Giao dịch ví gần nhất' : 'Recent wallet transactions'}</h4>
              {inspectedPayout.recentWalletTransactions &&
              inspectedPayout.recentWalletTransactions.length > 0 ? (
                <table style={{ width: '100%', minWidth: 0, borderCollapse: 'collapse' }}>
                  <tbody>
                    {inspectedPayout.recentWalletTransactions.map((tx) => {
                      const isCredit = tx.direction.toLowerCase() === 'credit';
                      const d = new Date(tx.createdAt);
                      const shortDate = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
                      const label =
                        tx.note ||
                        (tx.refType
                          ? `${tx.type}${tx.refId ? ` #${tx.refId.slice(0, 6).toUpperCase()}` : ''}`
                          : tx.type);
                      return (
                        <tr
                          key={tx.walletTransactionId}
                          style={{ cursor: 'default', borderTop: '1px solid var(--line)' }}
                        >
                          <td
                            style={{
                              padding: '8px 10px 8px 0',
                              whiteSpace: 'normal',
                              wordBreak: 'break-word',
                              lineHeight: 1.4,
                            }}
                          >
                            {label}
                          </td>
                          <td style={{ height: 42, padding: '8px 12px', whiteSpace: 'nowrap' }} className="muted">
                            {shortDate}
                          </td>
                          <td
                            className={`num ${isCredit ? 'plus' : 'minus'}`}
                            style={{
                              height: 42,
                              padding: '8px 0',
                              fontWeight: 600,
                              whiteSpace: 'nowrap',
                              color: isCredit ? 'var(--green)' : 'var(--red)',
                            }}
                          >
                            {isCredit ? '+' : '-'}
                            {formatVnd(tx.amount, isVie)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <div className="muted" style={{ fontSize: 12.5 }}>
                  {isVie ? 'Chưa có giao dịch ví gần đây.' : 'No recent wallet transactions.'}
                </div>
              )}
            </div>
          </div>
        )}
      </AdminDrawer>

      {/* Approve / Reject Modal */}
      <AdminModal
        open={!!(selectedPayout && actionType)}
        onClose={closeActionModal}
        wide
        title={
          actionType === 'approve'
            ? isVie
              ? 'Xác nhận chuyển khoản'
              : 'Confirm Payout Transfer'
            : isVie
              ? 'Từ chối yêu cầu rút tiền'
              : 'Reject Payout Request'
        }
        description={
          selectedPayout
            ? `#PAY-${selectedPayout.payoutRequestId.substring(0, 8).toUpperCase()}`
            : undefined
        }
        cancelLabel={isVie ? 'Hủy bỏ' : 'Cancel'}
        confirmLabel={
          actionType === 'reject'
            ? isVie
              ? 'Từ chối & Hoàn tiền'
              : 'Reject & Refund'
            : payoutMethod === 'payos'
              ? isVie
                ? 'Xác nhận chi tự động (PayOS)'
                : 'Confirm Auto Payout (PayOS)'
              : isVie
                ? 'Xác nhận đã chuyển thủ công'
                : 'Confirm Manual Transfer'
        }
        loadingLabel={isVie ? 'Đang xử lý…' : 'Processing…'}
        confirmTone={actionType === 'reject' ? 'dangerfill' : 'primary'}
        confirmLoading={isSubmitting}
        onConfirm={handleSubmitStatus}
      >
        {selectedPayout && actionType && (
          <div className="form" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="box soft" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  borderBottom: '1px solid var(--line)',
                  paddingBottom: 8,
                }}
              >
                <span className="muted" style={{ fontSize: 12.5 }}>
                  {isVie ? 'Số tiền cần thanh toán' : 'Payout amount'}
                </span>
                <b style={{ fontSize: 16, color: 'var(--accent)' }}>
                  {formatVnd(selectedPayout.amount, isVie)}
                </b>
              </div>

              {selectedPayout.bankAccount ? (
                <dl className="kv">
                  <dt>{isVie ? 'Ngân hàng' : 'Bank'}</dt>
                  <dd>{selectedPayout.bankAccount.bankName}</dd>
                  <dt>{isVie ? 'Số tài khoản' : 'Account no.'}</dt>
                  <dd>{formatMaskedAccount(selectedPayout.bankAccount.accountNumberMasked)}</dd>
                  <dt>{isVie ? 'Chủ tài khoản' : 'Holder'}</dt>
                  <dd>{selectedPayout.bankAccount.accountHolder}</dd>
                </dl>
              ) : (
                <div style={{ color: 'var(--red)', fontSize: 12.5 }}>
                  {isVie ? 'Không tìm thấy thông tin ngân hàng thụ hưởng.' : 'Beneficiary bank info not found.'}
                </div>
              )}
            </div>

            {actionType === 'reject' && (
              <div
                className="box soft"
                style={{
                  borderColor: 'rgba(138, 106, 31, 0.35)',
                  color: '#8A6A1F',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 8,
                  fontSize: 12.5,
                }}
              >
                <AlertCircle className="w-4 h-4 shrink-0" style={{ marginTop: 2 }} />
                <span>
                  <b>{isVie ? 'Cảnh báo:' : 'Warning:'}</b>{' '}
                  {isVie
                    ? `Khi từ chối, toàn bộ số tiền ${formatVnd(selectedPayout.amount, true)} sẽ được hoàn trả ngay lập tức vào số dư ví của họa sĩ.`
                    : `Rejecting will immediately refund ${formatVnd(selectedPayout.amount, false)} back to the creator's wallet balance.`}
                </span>
              </div>
            )}

            {actionType === 'approve' && (
              <div className="field">
                <label>{isVie ? 'Phương thức chi tiền' : 'Payout method'}</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <button
                    type="button"
                    className="box"
                    onClick={() => setPayoutMethod('payos')}
                    style={{
                      textAlign: 'left',
                      cursor: 'pointer',
                      borderColor: payoutMethod === 'payos' ? 'var(--accent)' : 'var(--line)',
                      background: payoutMethod === 'payos' ? 'var(--accent-soft)' : undefined,
                    }}
                  >
                    <b style={{ fontSize: 13 }}>
                      {isVie ? 'Tự động qua PayOS' : 'Auto via PayOS'}
                    </b>
                    <div className="muted" style={{ fontSize: 11.5, marginTop: 4 }}>
                      {isVie
                        ? 'Hệ thống tự động phát lệnh chi hộ qua API PayOS.'
                        : 'Automatically disburse via PayOS payout API.'}
                    </div>
                  </button>

                  <button
                    type="button"
                    className="box"
                    onClick={() => setPayoutMethod('manual')}
                    style={{
                      textAlign: 'left',
                      cursor: 'pointer',
                      borderColor: payoutMethod === 'manual' ? 'var(--accent)' : 'var(--line)',
                      background: payoutMethod === 'manual' ? 'var(--accent-soft)' : undefined,
                    }}
                  >
                    <b style={{ fontSize: 13 }}>
                      {isVie ? 'Chuyển thủ công' : 'Manual transfer'}
                    </b>
                    <div className="muted" style={{ fontSize: 11.5, marginTop: 4 }}>
                      {isVie
                        ? 'Admin tự chuyển khoản rồi nhập mã giao dịch.'
                        : 'Transfer manually via bank app and enter reference.'}
                    </div>
                  </button>
                </div>

                {payoutMethod === 'manual' ? (
                  <div className="field" style={{ marginTop: 10 }}>
                    <label>
                      {isVie ? 'Mã giao dịch ngân hàng' : 'Bank transaction reference'}{' '}
                      <span style={{ color: 'var(--red)' }}>*</span>
                    </label>
                    <input
                      type="text"
                      className="inp"
                      placeholder={isVie ? 'Ví dụ: FT24050982341…' : 'e.g. FT24050982341…'}
                      value={transactionRef}
                      onChange={(e) => setTransactionRef(e.target.value)}
                    />
                  </div>
                ) : (
                  <div className="box soft" style={{ marginTop: 10, fontSize: 12, color: 'var(--green)' }}>
                    {isVie
                      ? `Hệ thống sẽ gọi trực tiếp API PayOS để chuyển ${formatVnd(selectedPayout.amount, true)} vào tài khoản thụ hưởng.`
                      : `The system will call the PayOS payout API to transfer ${formatVnd(selectedPayout.amount, false)} to the beneficiary account.`}
                  </div>
                )}
              </div>
            )}

            <div className="field">
              <label>
                {actionType === 'reject'
                  ? isVie
                    ? 'Lý do từ chối (bắt buộc)'
                    : 'Rejection reason (required)'
                  : isVie
                    ? 'Ghi chú (tùy chọn)'
                    : 'Note (optional)'}
              </label>
              <textarea
                className="inp"
                rows={3}
                placeholder={
                  actionType === 'reject'
                    ? isVie
                      ? 'Nhập lý do từ chối yêu cầu rút tiền…'
                      : 'Enter reason for rejecting this payout request…'
                    : isVie
                      ? 'Ghi chú nội bộ hoặc thông báo kèm theo…'
                      : 'Optional internal note…'
                }
                value={payoutNote}
                onChange={(e) => setPayoutNote(e.target.value)}
              />
            </div>

            {modalError && (
              <div className="box soft" style={{ color: 'var(--red)', fontSize: 12.5 }}>
                {modalError}
              </div>
            )}
          </div>
        )}
      </AdminModal>
    </div>
  );
}

export default AdminPayoutScreen;
