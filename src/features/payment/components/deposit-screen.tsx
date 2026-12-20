'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { formatUniformDateTime } from '@/lib/date-utils';
import { useLanguage } from '@/context/language-context';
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
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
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
      toast.error(isVie ? 'Vui lòng đăng nhập để thực hiện nạp tiền.' : 'Please sign in to deposit.');
      return;
    }
    if (amount < 10000 || amount > 500000000) {
      toast.error(
        isVie
          ? 'Số tiền nạp từ 10.000 ₫ đến 500.000.000 ₫'
          : 'Deposit amount must be between 10,000 ₫ and 500,000,000 ₫',
      );
      return;
    }
    setLoading(true);
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
      const res = await paymentService.createOrder(amount, `${origin}/wallet`, `${origin}/deposit`);
      setOrder(res);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : isVie
            ? 'Tạo đơn nạp tiền thất bại.'
            : 'Failed to create deposit order.',
      );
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
        toast.success(
          isVie ? 'PayOS đã xác nhận nạp tiền thành công!' : 'PayOS confirmed your deposit!',
        );
        walletService.getOverview().then(setOverview).catch(() => undefined);
      } else {
        toast(
          isVie
            ? 'Đơn nạp tiền đang chờ xác nhận từ PayOS.'
            : 'Deposit order is awaiting confirmation from PayOS.',
        );
      }
    } catch {
      toast.error(
        isVie ? 'Không thể kiểm tra trạng thái đơn.' : 'Unable to check order status.',
      );
    } finally {
      setChecking(false);
    }
  };

  const qrImageSrc = resolveQrImageSrc(order?.qrCode);

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>{isVie ? 'Nạp tiền vào ví' : 'Deposit Funds'}</h1>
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
            <h3>
              {isVie
                ? 'Số dư dùng để đặt giá đấu giá, thanh toán tranh nghệ thuật và đặt vẽ tranh.'
                : 'Use your balance for auction bids, artwork purchases, and commissions.'}
            </h3>
            <span className="tag" style={{ whiteSpace: 'nowrap' }}>
              {isVie ? 'Cổng thanh toán bảo mật' : 'Secure Payment Gateway'}
            </span>
          </div>

          <div className="form">
            <div className="flabel">{isVie ? 'Chọn nhanh số tiền nạp' : 'Quick Amount'}</div>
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
              <label>{isVie ? 'Hoặc nhập số tiền tùy ý (₫)' : 'Or enter custom amount (₫)'}</label>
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
              <span className="hint">
                {isVie
                  ? 'Từ 10.000 ₫ đến 500.000.000 ₫ · Miễn phí giao dịch'
                  : 'From 10,000 ₫ to 500,000,000 ₫ · Zero transaction fee'}
              </span>
            </div>

            <div className="box soft" style={{ fontSize: 13, display: 'flex', gap: 10 }}>
              <span>
                {isVie ? (
                  <>
                    Phương thức thanh toán: <b>VietQR qua PayOS</b>. Hệ thống ghi nhận tiền vào ví sau khi PayOS xác nhận giao dịch.
                  </>
                ) : (
                  <>
                    Payment method: <b>VietQR via PayOS</b>. Funds are credited to your wallet as soon as PayOS confirms the transfer.
                  </>
                )}
              </span>
            </div>

            <button
              type="button"
              className="btn primary block"
              style={{ height: 46, fontSize: 15 }}
              disabled={loading}
              onClick={() => void handleCreateOrder()}
            >
              {loading
                ? isVie
                  ? 'Đang tạo mã nạp…'
                  : 'Generating QR…'
                : isVie
                  ? `Tạo mã nạp ${fmtVnd(amount)}`
                  : `Generate Deposit QR (${fmtVnd(amount)})`}
            </button>
          </div>
        </section>

        <section className="card panel">
          <h3>{isVie ? 'Số dư hiện tại' : 'Current Balance'}</h3>
          <div style={{ fontSize: 24, fontWeight: 600, letterSpacing: '-.48px', margin: '6px 0 14px' }}>
            {overview ? fmtVnd(overview.wallet.balance) : '—'}
          </div>
          <div className="kv">
            <div>
              <span>{isVie ? 'Tạm giữ' : 'Locked'}</span>
              <b>{overview ? fmtVnd(overview.wallet.lockedBalance) : '—'}</b>
            </div>
            <div>
              <span>{isVie ? 'Chờ rút' : 'Pending Payout'}</span>
              <b>{overview ? fmtVnd(overview.summary.pendingPayoutAmount) : '—'}</b>
            </div>
          </div>

          <div className="sec" style={{ marginTop: 16 }}>
            <h4>{isVie ? 'Lần nạp gần đây' : 'Recent Deposits'}</h4>
            {recentDeposits.length > 0 ? (
              recentDeposits.map((t) => (
                <div className="tg" key={t.walletTransactionId}>
                  <div>
                    <b>{fmtVnd(t.amount)}</b>
                    <small>
                      {formatUniformDateTime(t.createdAt)} · {t.note || (isVie ? 'Nạp tiền' : 'Deposit')}
                    </small>
                  </div>
                  <span className="st g">{isVie ? 'Thành công' : 'Succeeded'}</span>
                </div>
              ))
            ) : (
              <div className="muted" style={{ fontSize: 13 }}>
                {isVie ? 'Chưa có lần nạp nào.' : 'No recent deposits.'}
              </div>
            )}
          </div>

          <Link className="btn sm" style={{ marginTop: 14 }} href="/wallet">
            {isVie ? 'Xem ví & lịch sử' : 'View Wallet & History'}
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
                <h3>{isVie ? 'Quét mã VietQR để nạp tiền' : 'Scan VietQR to Deposit'}</h3>
                <p className="muted" style={{ fontSize: 13 }}>
                  {isVie
                    ? 'Mở ứng dụng ngân hàng, quét mã và giữ nguyên nội dung chuyển khoản.'
                    : 'Open your banking app, scan the QR code, and keep the transfer reference intact.'}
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
                  <span>{isVie ? 'Số tiền' : 'Amount'}</span>
                  <b>{fmtVnd(order.amount)}</b>
                </div>
                {order.accountNumber && (
                  <div>
                    <span>{isVie ? 'Số tài khoản' : 'Account Number'}</span>
                    <b className="mono">{order.accountNumber}</b>
                  </div>
                )}
                {order.orderRef && (
                  <div>
                    <span>{isVie ? 'Mã tham chiếu' : 'Reference Code'}</span>
                    <b className="mono">{order.orderRef}</b>
                  </div>
                )}
                <div>
                  <span>{isVie ? 'Trạng thái' : 'Status'}</span>
                  <b>{order.paymentOrderStatus}</b>
                </div>
              </div>
            </div>
            <div className="mf">
              <button type="button" className="btn" onClick={() => setOrder(null)}>
                {isVie ? 'Đóng' : 'Close'}
              </button>
              {order.paymentUrl && (
                <a className="btn" href={order.paymentUrl} target="_blank" rel="noreferrer">
                  {isVie ? 'Mở cổng PayOS' : 'Open PayOS'}
                </a>
              )}
              <button
                type="button"
                className="btn primary"
                disabled={checking}
                onClick={() => void handleCheckStatus()}
              >
                {checking
                  ? isVie
                    ? 'Đang kiểm tra…'
                    : 'Checking…'
                  : isVie
                    ? 'Tôi đã chuyển khoản'
                    : 'I Have Transferred'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
