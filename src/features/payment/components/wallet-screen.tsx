'use client';

import React from 'react';
import Link from 'next/link';
import { formatUniformDateTime } from '@/lib/date-utils';
import { useWallet } from '../hooks/use-wallet';
import { walletTransactionLabels, type WalletTransactionType } from '../types/wallet.types';

function fmtVnd(value?: number | null) {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(value ?? 0))} ₫`;
}

export function WalletScreen({ ready, userId }: { ready: boolean; userId: string | null }) {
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
  const statusLabels: Record<string, string> = {
    Active: 'Đang hoạt động',
    Frozen: 'Đang tạm khóa',
    Suspended: 'Đang tạm khóa',
    Closed: 'Đã đóng',
    Locked: 'Đang khóa',
  };

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Ví của tôi</h1>
        </div>
        <div className="tools">
          <Link className="btn primary" href="/deposit">
            Nạp tiền
          </Link>
          <Link className="btn" href="/payout">
            Rút tiền
          </Link>
          <button
            type="button"
            className="btn"
            aria-label="Làm mới"
            disabled={busy}
            onClick={refresh}
          >
            Làm mới
          </button>
        </div>
      </div>

      <div className="stats" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(210px,1fr))' }}>
        <div className="card stat" style={{ borderColor: '#E9CDCC' }}>
          <div className="l" style={{ justifyContent: 'space-between' }}>
            Số dư khả dụng
          </div>
          <div className="v">{w ? fmtVnd(w.balance) : '—'}</div>
          <div className="s">Sẵn sàng cho giao dịch của bạn</div>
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
              Nạp tiền
            </Link>
            <Link className="btn sm" href="/payout">
              Rút tiền
            </Link>
          </div>
        </div>

        <div className="card stat">
          <div className="l">Tiền đang tạm giữ</div>
          <div className="v">{w ? fmtVnd(w.lockedBalance) : '—'}</div>
          <div className="s">Đang giữ cho các giao dịch</div>
        </div>

        <div className="card stat">
          <div className="l">Đang chờ rút</div>
          <div className="v">{sum ? fmtVnd(sum.pendingPayoutAmount) : '—'}</div>
          <div className="s">Đã gửi yêu cầu, chờ quản trị viên xử lý</div>
        </div>

        <div className="card stat">
          <div className="l">Tổng tiền đã rút</div>
          <div className="v">{sum ? fmtVnd(sum.totalWithdrawn) : '—'}</div>
          <div className="s">Các yêu cầu rút đã được xử lý</div>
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
          Trạng thái ví:{' '}
          <b style={{ color: 'var(--green)' }}>
            {w?.walletStatus ? statusLabels[w.walletStatus] || w.walletStatus : 'Đang hoạt động'}
          </b>
        </span>
        <span>Đơn vị tiền tệ: {w?.currency ?? 'VND'}</span>
      </div>

      <section className="card tcard" id="history">
        <div className="thead">
          <div className="r">
            <div>
              <h2>Lịch sử giao dịch</h2>
              <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>
                Tra cứu và đối chiếu biến động số dư.
              </div>
            </div>
          </div>

          <div
            className="frow"
            style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', alignItems: 'end' }}
          >
            <div className="field">
              <label>Loại giao dịch</label>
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
                <option value="">Tất cả giao dịch</option>
                {Object.entries(walletTransactionLabels).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label>Chiều giao dịch</label>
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
                <option value="">Tiền vào &amp; tiền ra</option>
                <option value="In">Tiền vào</option>
                <option value="Out">Tiền ra</option>
              </select>
            </div>

            <div className="field">
              <label>Từ ngày</label>
              <input
                className="inp"
                type="date"
                style={{ height: 34 }}
                value={filters.from || ''}
                onChange={(e) => applyFilters({ ...filters, from: e.target.value || undefined })}
              />
            </div>

            <div className="field">
              <label>Đến ngày</label>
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
            Ngày giao dịch theo giờ Việt Nam (GMT+7).
          </div>
        </div>

        {transactions.loading && txItems.length === 0 ? (
          <div className="empty sm">
            <b>Đang tải lịch sử giao dịch…</b>
          </div>
        ) : txItems.length > 0 ? (
          <div className="tscroll">
            <table>
              <thead>
                <tr>
                  <th>Mã</th>
                  <th>Loại</th>
                  <th>Nội dung</th>
                  <th>Thời điểm</th>
                  <th className="num">Số tiền</th>
                  <th>Trạng thái</th>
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
                          {walletTransactionLabels[t.walletTxType as WalletTransactionType] || t.walletTxType}
                        </span>
                      </td>
                      <td className="muted" style={{ whiteSpace: 'normal' }}>
                        {t.note || t.refType || 'Giao dịch ví'}
                      </td>
                      <td>{formatUniformDateTime(t.createdAt)}</td>
                      <td className={`num ${isIn ? 'plus' : 'minus'}`}>
                        {isIn ? '+' : '−'}
                        {fmtVnd(Math.abs(t.amount))}
                      </td>
                      <td>
                        <span className="st g">Thành công</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">
            <b>Ví của bạn chưa có giao dịch</b>
            <span>Các khoản tiền vào và tiền ra sẽ xuất hiện tại đây khi bạn bắt đầu giao dịch.</span>
          </div>
        )}

        <div className="tfoot">
          <span>{txItems.length} giao dịch đang hiển thị</span>
          <div className="pg">
            <button
              type="button"
              className="btn sm"
              disabled={!hasPrevious || transactions.loading}
              onClick={previous}
            >
              Mới hơn
            </button>
            <button
              type="button"
              className="btn sm"
              disabled={!nextCursor || transactions.loading}
              onClick={next}
            >
              Cũ hơn
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
