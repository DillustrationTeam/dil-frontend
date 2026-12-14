'use client';

import React, { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { formatUniformDate } from '@/lib/date-utils';
import { paymentService } from '../services/payment.service';
import type { VoucherDto } from '../types/payment.types';
import { VoucherApplyPanel } from './voucher-apply-panel';

function fmtVnd(value: number) {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(value))} ₫`;
}

export function VoucherScreen({
  userId,
}: {
  userId: string | null;
  mode?: 'client' | 'creator';
}) {
  const [vouchers, setVouchers] = useState<VoucherDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'' | 'active' | 'expired'>('');

  const loadVouchers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await paymentService.vouchers(tab);
      setVouchers(res.items);
    } catch {
      toast.error('Không tải được danh sách mã giảm giá.');
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    if (!userId) return;
    void loadVouchers();
  }, [userId, loadVouchers]);

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Mã giảm giá</h1>
        </div>
      </div>

      <section className="card panel">
        <h3>Mã giảm giá cho thanh toán</h3>
        <div style={{ marginTop: 12 }}>
          <VoucherApplyPanel />
        </div>
      </section>

      <section className="card tcard">
        <div className="thead">
          <div className="r">
            <div className="tabs">
              {(
                [
                  ['', 'Tất cả'],
                  ['active', 'Đang hiệu lực'],
                  ['expired', 'Hết hạn'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  className={tab === k ? 'on' : undefined}
                  onClick={() => setTab(k)}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn sm"
              onClick={() => void loadVouchers()}
              disabled={loading}
            >
              <svg className="ico" viewBox="0 0 24 24">
                <path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5" />
              </svg>
              Làm mới
            </button>
          </div>
        </div>

        {loading ? (
          <div className="empty sm">
            <b>Đang tải mã giảm giá…</b>
          </div>
        ) : vouchers.length > 0 ? (
          <div className="grid">
            {vouchers.map((v) => {
              const active = v.isActive && (!v.endDate || new Date(v.endDate).getTime() >= Date.now());
              const isPct = v.discountType === 'Percent';
              return (
                <div
                  key={v.voucherId}
                  className="box"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    opacity: active ? 1 : 0.55,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <b className="mono" style={{ fontSize: 15 }}>
                      {v.voucherCode}
                    </b>
                    <span className={`st ${active ? 'g' : 'n'}`}>
                      {active ? 'Đang hiệu lực' : 'Hết hạn'}
                    </span>
                  </div>
                  <b style={{ fontSize: 22, color: 'var(--accent)' }}>
                    −{isPct ? `${v.discountValue}%` : fmtVnd(v.discountValue)}
                  </b>
                  <small className="muted">
                    Áp dụng: {(v.scope || []).join(', ') || 'Tất cả'} · đơn tối thiểu{' '}
                    {v.minOrderAmount ? fmtVnd(v.minOrderAmount) : '0 ₫'}
                  </small>
                  <small className="muted">
                    Hạn: {v.endDate ? formatUniformDate(v.endDate) : 'Không thời hạn'}
                  </small>
                  {active && (
                    <button
                      type="button"
                      className="btn sm"
                      style={{ marginTop: 6 }}
                      onClick={() => {
                        navigator.clipboard?.writeText(v.voucherCode);
                        toast.success(`Đã sao chép mã ${v.voucherCode}`);
                      }}
                    >
                      Sao chép mã
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="empty">
            <b>Hiện chưa có mã giảm giá nào phù hợp với bộ lọc.</b>
            <span>Thử chọn tab khác hoặc làm mới danh sách.</span>
          </div>
        )}
      </section>
    </>
  );
}
