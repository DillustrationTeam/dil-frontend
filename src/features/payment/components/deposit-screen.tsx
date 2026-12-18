'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { formatUniformDateTime } from '@/lib/date-utils';
import { paymentService } from '../services/payment.service';
import { walletService } from '../services/wallet.service';
import type { PaymentOrderDto } from '../types/payment.types';
import type { WalletOverviewDto, WalletTransactionDto } from '../types/wallet.types';

const QUICK_AMOUNTS = [50000, 100000, 200000, 500000, 1000000, 2000000];

function fmtVnd(value: number) {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(value))} ₫`;
}

function resolveQrImageSrc(qrCode?: string | null): string | null {
  const raw = (qrCode ?? '').trim();
  if (!raw) return null;
  if (raw.startsWith('data:image') || /^https?:\/\//i.test(raw)) return raw;
  return `https://api.qrserver.com/v1/create-qr-code/?size=512x512&margin=0&data=${encodeURIComponent(raw)}`;
}

export function DepositScreen({ userId }: { userId: string | null }) {
  const [amount, setAmount] = useState<number>(100000);
  const [overview, setOverview] = useState<WalletOverviewDto | null>(null);
  const [recentDeposits, setRecentDeposits] = useState<WalletTransactionDto[]>([]);
  const [order, setOrder] = useState<PaymentOrderDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (!userId) return;
    walletService.getOverview().then(setOverview).catch(() => undefined);
    walletService
      .getTransactions({ walletTxType: 'Deposit' }, undefined, undefined)
      .then((res) => setRecentDeposits(res.items.slice(0, 4)))
      .catch(() => undefined);
  }, [userId]);

  const handleCreateOrder = async () => {
    if (!userId) {
      toast.error('Vui lòng đăng nhập để thực hiện nạp tiền.');
      return;
    }
    if (amount < 10000 || amount > 500000000) {
      toast.error('Số tiền nạp từ 10.000 ₫ đến 500.000.000 ₫');
      return;
    }
    setLoading(true);
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
      const res = await paymentService.createOrder(amount, `${origin}/wallet`, `${origin}/deposit`);
      setOrder(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Tạo đơn nạp tiền thất bại.');
    } finally {
      setLoading(false);
    }
  };

  const handleCheckStatus = async () => {
    if (!order) return;
    setChecking(true);
    try {
      const res = await paymentService.order(order.paymentOrderId);
      setOrder({ ...res, checkoutAction: order.checkoutAction, checkoutFields: order.checkoutFields });
      if (res.paymentOrderStatus === 'Paid' || res.paymentOrderStatus === 'Completed') {
        toast.success('PayOS đã xác nhận nạp tiền thành công!');
        walletService.getOverview().then(setOverview).catch(() => undefined);
      } else {
        toast('Đơn nạp tiền đang chờ xác nhận từ PayOS.');
      }
    } catch {
      toast.error('Không thể kiểm tra trạng thái đơn.');
    } finally {
      setChecking(false);
    }
  };

  const qrImageSrc = resolveQrImageSrc(order?.qrCode);

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Nạp tiền vào ví</h1>
        </div>
      </div>

      <div className="cols2">
        <section className="card panel">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 16,
              gap: 12,
            }}
          >
            <h3>Số dư dùng để đặt giá đấu giá, thanh toán tranh nghệ thuật và đặt vẽ tranh.</h3>
            <span className="tag" style={{ whiteSpace: 'nowrap' }}>
              Cổng thanh toán bảo mật
            </span>
          </div>

          <div className="form">
            <div className="flabel">Chọn nhanh số tiền nạp</div>
            <div className="dchips">
              {QUICK_AMOUNTS.map((a) => (
                <button
                  key={a}
                  type="button"
                  className={a === amount ? 'on' : undefined}
                  onClick={() => setAmount(a)}
                >
                  {fmtVnd(a)}
                </button>
              ))}
            </div>

            <div className="field">
              <label>Hoặc nhập số tiền tùy ý (₫)</label>
              <div className="unit">
                <input
                  className="inp"
                  type="number"
                  min={10000}
                  max={500000000}
                  step={1000}
                  value={amount}
                  onChange={(e) => setAmount(Number(e.target.value) || 0)}
                  style={{ height: 46, fontSize: 17, fontWeight: 600 }}
                />
                <span>₫</span>
              </div>
              <span className="hint">Từ 10.000 ₫ đến 500.000.000 ₫ · Miễn phí giao dịch</span>
            </div>

            <div className="box soft" style={{ fontSize: 13, display: 'flex', gap: 10 }}>
              <span>
                Phương thức thanh toán: <b>VietQR qua PayOS</b>. Hệ thống ghi nhận tiền vào ví sau khi PayOS xác nhận giao dịch.
              </span>
            </div>

            <button
              type="button"
              className="btn primary block"
              style={{ height: 46, fontSize: 15 }}
              disabled={loading}
              onClick={() => void handleCreateOrder()}
            >
              {loading ? 'Đang tạo mã nạp…' : `Tạo mã nạp ${fmtVnd(amount)}`}
            </button>
          </div>
        </section>

        <section className="card panel">
          <h3>Số dư hiện tại</h3>
          <div style={{ fontSize: 24, fontWeight: 600, letterSpacing: '-.48px', margin: '6px 0 14px' }}>
            {overview ? fmtVnd(overview.wallet.balance) : '—'}
          </div>
          <div className="kv">
            <div>
              <span>Tạm giữ</span>
              <b>{overview ? fmtVnd(overview.wallet.lockedBalance) : '—'}</b>
            </div>
            <div>
              <span>Chờ rút</span>
              <b>{overview ? fmtVnd(overview.summary.pendingPayoutAmount) : '—'}</b>
            </div>
          </div>

          <div className="sec" style={{ marginTop: 16 }}>
            <h4>Lần nạp gần đây</h4>
            {recentDeposits.length > 0 ? (
              recentDeposits.map((t) => (
                <div className="tg" key={t.walletTransactionId}>
                  <div>
                    <b>{fmtVnd(t.amount)}</b>
                    <small>
                      {formatUniformDateTime(t.createdAt)} · {t.note || 'Nạp tiền'}
                    </small>
                  </div>
                  <span className="st g">Thành công</span>
                </div>
              ))
            ) : (
              <div className="muted" style={{ fontSize: 13 }}>
                Chưa có lần nạp nào.
              </div>
            )}
          </div>

          <Link className="btn sm" style={{ marginTop: 14 }} href="/wallet">
            Xem ví &amp; lịch sử
          </Link>
        </section>
      </div>

      {order && (
        <div
          className="mbg open"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOrder(null);
          }}
        >
          <div className="modal" role="dialog" aria-modal="true">
            <div className="mh" style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <h3>Quét mã VietQR để nạp tiền</h3>
                <p className="muted" style={{ fontSize: 13 }}>
                  Mở ứng dụng ngân hàng, quét mã và giữ nguyên nội dung chuyển khoản.
                </p>
              </div>
              <button type="button" className="iconbtn" onClick={() => setOrder(null)}>
                ✕
              </button>
            </div>
            <div className="mb">
              {qrImageSrc && (
                <img
                  src={qrImageSrc}
                  alt="VietQR"
                  style={{ width: 200, height: 200, display: 'block', margin: '0 auto 14px' }}
                />
              )}
              <div className="kv">
                <div>
                  <span>Số tiền</span>
                  <b>{fmtVnd(order.amount)}</b>
                </div>
                {order.accountNumber && (
                  <div>
                    <span>Số tài khoản</span>
                    <b className="mono">{order.accountNumber}</b>
                  </div>
                )}
                {order.orderRef && (
                  <div>
                    <span>Mã tham chiếu</span>
                    <b className="mono">{order.orderRef}</b>
                  </div>
                )}
                <div>
                  <span>Trạng thái</span>
                  <b>{order.paymentOrderStatus}</b>
                </div>
              </div>
            </div>
            <div className="mf">
              <button type="button" className="btn" onClick={() => setOrder(null)}>
                Đóng
              </button>
              {order.paymentUrl && (
                <a className="btn" href={order.paymentUrl} target="_blank" rel="noreferrer">
                  Mở cổng PayOS
                </a>
              )}
              <button
                type="button"
                className="btn primary"
                disabled={checking}
                onClick={() => void handleCheckStatus()}
              >
                {checking ? 'Đang kiểm tra…' : 'Tôi đã chuyển khoản'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
