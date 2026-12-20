'use client';

import React from 'react';
import Link from 'next/link';
import { formatUniformDateTime } from '@/lib/date-utils';
import { useLanguage } from '@/context/language-context';
import { useWallet } from '../hooks/use-wallet';
import {
  walletTransactionLabels,
  walletTransactionLabelsEn,
  type WalletTransactionType,
} from '../types/wallet.types';

function fmtVnd(value?: number | null) {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(value ?? 0))} ₫`;
}

export function WalletScreen({ ready, userId }: { ready: boolean; userId: string | null }) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const txLabels = isVie ? walletTransactionLabels : walletTransactionLabelsEn;
  const {
    overview,
    transactions,
    filters,
    applyFilters,
    refresh,
    next,
    previous,
    hasPrevious,
  } = useWallet(ready ? userId : null);

  const txItems = transactions.data?.items ?? [];
  const nextCursor = transactions.data?.nextCursor ?? null;

  const busy = !ready || overview.loading || transactions.loading;
  const w = overview.data?.wallet;
  const sum = overview.data?.summary;
  const statusLabels: Record<string, string> = isVie
    ? {
        Active: 'Đang hoạt động',
        Frozen: 'Đang tạm khóa',
        Suspended: 'Đang tạm khóa',
        Closed: 'Đã đóng',
        Locked: 'Đang khóa',
      }
    : {
        Active: 'Active',
        Frozen: 'Frozen',
        Suspended: 'Suspended',
        Closed: 'Closed',
        Locked: 'Locked',
      };

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>{isVie ? 'Ví của tôi' : 'My Wallet'}</h1>
        </div>
        <div className="tools">
          <Link className="btn primary" href="/deposit">
            {isVie ? 'Nạp tiền' : 'Deposit'}
          </Link>
          <Link className="btn" href="/payout">
            {isVie ? 'Rút tiền' : 'Payout'}
          </Link>
          <button
            type="button"
            className="btn"
            aria-label={isVie ? 'Làm mới' : 'Refresh'}
            disabled={busy}
            onClick={refresh}
          >
            {isVie ? 'Làm mới' : 'Refresh'}
          </button>
        </div>
      </div>

      <div className="stats" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(210px,1fr))' }}>
        <div className="card stat" style={{ borderColor: '#E9CDCC' }}>
          <div className="l" style={{ justifyContent: 'space-between' }}>
            {isVie ? 'Số dư khả dụng' : 'Available Balance'}
          </div>
          <div className="v">{w ? fmtVnd(w.balance) : '—'}</div>
          <div className="s">{isVie ? 'Sẵn sàng cho giao dịch của bạn' : 'Ready for your transactions'}</div>
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <Link
              className="btn sm"
              style={{
                background: 'var(--accent-soft)',
                borderColor: '#E9CDCC',
                color: 'var(--accent)',
              }}
              href="/deposit"
            >
              {isVie ? 'Nạp tiền' : 'Deposit'}
            </Link>
            <Link className="btn sm" href="/payout">
              {isVie ? 'Rút tiền' : 'Payout'}
            </Link>
          </div>
        </div>

        <div className="card stat">
          <div className="l">{isVie ? 'Tiền đang tạm giữ' : 'Locked Balance'}</div>
          <div className="v">{w ? fmtVnd(w.lockedBalance) : '—'}</div>
          <div className="s">{isVie ? 'Đang giữ cho các giao dịch' : 'Held for active transactions'}</div>
        </div>

        <div className="card stat">
          <div className="l">{isVie ? 'Đang chờ rút' : 'Pending Payout'}</div>
          <div className="v">{sum ? fmtVnd(sum.pendingPayoutAmount) : '—'}</div>
          <div className="s">
            {isVie ? 'Đã gửi yêu cầu, chờ quản trị viên xử lý' : 'Requested, awaiting admin processing'}
          </div>
        </div>

        <div className="card stat">
          <div className="l">{isVie ? 'Tổng tiền đã rút' : 'Total Withdrawn'}</div>
          <div className="v">{sum ? fmtVnd(sum.totalWithdrawn) : '—'}</div>
          <div className="s">{isVie ? 'Các yêu cầu rút đã được xử lý' : 'Processed payout requests'}</div>
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: 12.5,
          color: 'var(--muted)',
          fontWeight: 500,
          marginTop: -8,
        }}
      >
        <span>
          {isVie ? 'Trạng thái ví:' : 'Wallet status:'}{' '}
          <b style={{ color: 'var(--green)' }}>
            {w?.walletStatus
              ? statusLabels[w.walletStatus] || w.walletStatus
              : isVie
                ? 'Đang hoạt động'
                : 'Active'}
          </b>
        </span>
        <span>
          {isVie ? 'Đơn vị tiền tệ:' : 'Currency:'} {w?.currency ?? 'VND'}
        </span>
      </div>

      <section className="card tcard" id="history">
        <div className="thead">
          <div className="r">
            <div>
              <h2>{isVie ? 'Lịch sử giao dịch' : 'Transaction History'}</h2>
              <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>
                {isVie
                  ? 'Tra cứu và đối chiếu biến động số dư.'
                  : 'Review and reconcile your balance movements.'}
              </div>
            </div>
          </div>

          <div
            className="frow"
            style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', alignItems: 'end' }}
          >
            <div className="field">
              <label>{isVie ? 'Loại giao dịch' : 'Transaction Type'}</label>
              <select
                className="inp"
                style={{ height: 34, fontSize: 13 }}
                value={filters.walletTxType || ''}
                onChange={(e) =>
                  applyFilters({
                    ...filters,
                    walletTxType: (e.target.value as WalletTransactionType) || undefined,
                  })
                }
              >
                <option value="">{isVie ? 'Tất cả giao dịch' : 'All transactions'}</option>
                {Object.entries(txLabels).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label>{isVie ? 'Chiều giao dịch' : 'Direction'}</label>
              <select
                className="inp"
                style={{ height: 34, fontSize: 13 }}
                value={filters.direction || ''}
                onChange={(e) =>
                  applyFilters({
                    ...filters,
                    direction: (e.target.value as 'In' | 'Out') || undefined,
                  })
                }
              >
                <option value="">{isVie ? 'Tiền vào & tiền ra' : 'In & Out'}</option>
                <option value="In">{isVie ? 'Tiền vào' : 'Money In'}</option>
                <option value="Out">{isVie ? 'Tiền ra' : 'Money Out'}</option>
              </select>
            </div>

            <div className="field">
              <label>{isVie ? 'Từ ngày' : 'From Date'}</label>
              <input
                className="inp"
                type="date"
                style={{ height: 34 }}
                value={filters.from || ''}
                onChange={(e) => applyFilters({ ...filters, from: e.target.value || undefined })}
              />
            </div>

            <div className="field">
              <label>{isVie ? 'Đến ngày' : 'To Date'}</label>
              <input
                className="inp"
                type="date"
                style={{ height: 34 }}
                value={filters.to || ''}
                onChange={(e) => applyFilters({ ...filters, to: e.target.value || undefined })}
              />
            </div>
          </div>
          <div className="muted" style={{ fontSize: 12 }}>
            {isVie
              ? 'Ngày giao dịch theo giờ Việt Nam (GMT+7).'
              : 'Transaction timestamps are in Vietnam Time (GMT+7).'}
          </div>
        </div>

        {transactions.loading && txItems.length === 0 ? (
          <div className="empty sm">
            <b>{isVie ? 'Đang tải lịch sử giao dịch…' : 'Loading transaction history…'}</b>
          </div>
        ) : txItems.length > 0 ? (
          <div className="tscroll">
            <table>
              <thead>
                <tr>
                  <th>{isVie ? 'Mã' : 'ID'}</th>
                  <th>{isVie ? 'Loại' : 'Type'}</th>
                  <th>{isVie ? 'Nội dung' : 'Details'}</th>
                  <th>{isVie ? 'Thời điểm' : 'Timestamp'}</th>
                  <th className="num">{isVie ? 'Số tiền' : 'Amount'}</th>
                  <th>{isVie ? 'Trạng thái' : 'Status'}</th>
                </tr>
              </thead>
              <tbody>
                {txItems.map((t) => {
                  const isIn = t.direction === 'In';
                  return (
                    <tr key={t.walletTransactionId} style={{ cursor: 'default' }}>
                      <td className="mono">{t.walletTransactionId.slice(0, 8).toUpperCase()}</td>
                      <td>
                        <span className="tag">
                          {txLabels[t.walletTxType as WalletTransactionType] || t.walletTxType}
                        </span>
                      </td>
                      <td className="muted" style={{ whiteSpace: 'normal' }}>
                        {t.note || t.refType || (isVie ? 'Giao dịch ví' : 'Wallet transaction')}
                      </td>
                      <td>{formatUniformDateTime(t.createdAt)}</td>
                      <td className={`num ${isIn ? 'plus' : 'minus'}`}>
                        {isIn ? '+' : '−'}
                        {fmtVnd(Math.abs(t.amount))}
                      </td>
                      <td>
                        <span className="st g">{isVie ? 'Thành công' : 'Succeeded'}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">
            <b>{isVie ? 'Ví của bạn chưa có giao dịch' : 'No transactions yet'}</b>
            <span>
              {isVie
                ? 'Các khoản tiền vào và tiền ra sẽ xuất hiện tại đây khi bạn bắt đầu giao dịch.'
                : 'Incoming and outgoing transactions will appear here once you start transacting.'}
            </span>
          </div>
        )}

        <div className="tfoot">
          <span>
            {txItems.length}{' '}
            {isVie
              ? 'giao dịch đang hiển thị'
              : txItems.length === 1
                ? 'transaction shown'
                : 'transactions shown'}
          </span>
          <div className="pg">
            <button
              type="button"
              className="btn sm"
              disabled={!hasPrevious || transactions.loading}
              onClick={previous}
            >
              {isVie ? 'Mới hơn' : 'Newer'}
            </button>
            <button
              type="button"
              className="btn sm"
              disabled={!nextCursor || transactions.loading}
              onClick={next}
            >
              {isVie ? 'Cũ hơn' : 'Older'}
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
