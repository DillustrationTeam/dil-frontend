'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, CircleAlert, Copy, DollarSign, Plus, RefreshCw, Tag, Ticket, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { paymentService } from '../services/payment.service';
import type { VoucherDto, VoucherRequest } from '../types/payment.types';
import { VoucherApplyPanel } from './voucher-apply-panel';
import { useLanguage } from '@/context/language-context';
import { formatUniformDate } from '@/lib/date-utils';

function formatVnd(value: number) {
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(value);
}

export function VoucherScreen({ userId, mode = 'client' }: { userId: string | null; mode?: 'client' | 'creator' }) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [vouchers, setVouchers] = useState<VoucherDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Tab filter: all, active, expired
  const [statusFilter, setStatusFilter] = useState<string>('');

  // Create voucher
  const [showCreate, setShowCreate] = useState(false);
  // Khởi tạo trong lazy initializer: `Date.now()` là hàm không thuần khiết,
  // gọi thẳng trong thân render sẽ bị react-hooks/purity chặn.
  const [createForm, setCreateForm] = useState<VoucherRequest>(() => {
    const now = new Date();
    return {
      voucherCode: '',
      name: '',
      discountType: 'Percent',
      discountValue: 10,
      minOrderAmount: 100000,
      maxDiscountAmount: 50000,
      scope: ['Commission', 'Auction'],
      startDate: now.toISOString().slice(0, 10),
      endDate: new Date(now.getTime() + 7 * 86400000).toISOString().slice(0, 10),
      usageLimit: 100,
      isActive: true,
    };
  });
  const [submitting, setSubmitting] = useState(false);

  async function loadVouchers() {
    setLoading(true);
    setError(null);
    try {
      const res = await paymentService.vouchers(statusFilter);
      setVouchers(res.items);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : isVie
            ? 'Không tải được danh sách mã giảm giá.'
            : 'Failed to load vouchers.',
      );
    } finally {
      setLoading(false);
    }
  }

  // Giữ loader trong ref: effect chỉ chạy lại theo bộ lọc trạng thái, không phụ
  // thuộc identity của hàm (tránh react-hooks/exhaustive-deps).
  const loadVouchersRef = useRef(loadVouchers);
  useEffect(() => {
    loadVouchersRef.current = loadVouchers;
  });

  useEffect(() => {
    // Chờ 1 microtask: tránh setState đồng bộ trong effect (react-hooks/set-state-in-effect).
    void (async () => {
      await Promise.resolve();
      await loadVouchersRef.current();
    })();
  }, [statusFilter]);

  async function handleCreateVoucher(e: React.FormEvent) {
    e.preventDefault();
    if (!createForm.voucherCode.trim()) {
      setError(isVie ? 'Vui lòng nhập mã giảm giá.' : 'Please enter a voucher code.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const toDateOnly = (val: string) => {
        if (!val) return '';
        const d = new Date(val);
        if (isNaN(d.getTime())) return val.slice(0, 10);
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
      };

      await paymentService.saveVoucher({
        ...createForm,
        voucherCode: createForm.voucherCode.trim().toUpperCase(),
        startDate: toDateOnly(createForm.startDate),
        endDate: toDateOnly(createForm.endDate),
      });
      setSuccess(isVie ? 'Tạo mã giảm giá thành công!' : 'Voucher created successfully!');
      setShowCreate(false);
      setCreateForm({
        voucherCode: '',
        name: '',
        discountType: 'Percent',
        discountValue: 10,
        minOrderAmount: 100000,
        maxDiscountAmount: 50000,
        scope: ['Commission', 'Auction'],
        startDate: new Date().toISOString().slice(0, 10),
        endDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
        usageLimit: 100,
        isActive: true,
      });
      await loadVouchers();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : isVie
            ? 'Không thể tạo mã giảm giá.'
            : 'Unable to create voucher.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    if (
      !confirm(
        isVie
          ? 'Bạn chắc chắn muốn xóa mã giảm giá này?'
          : 'Are you sure you want to delete this voucher?',
      )
    ) {
      return;
    }
    try {
      await paymentService.deleteVoucher(id);
      setSuccess(isVie ? 'Đã xóa mã giảm giá.' : 'Voucher deleted.');
      await loadVouchers();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : isVie
            ? 'Không thể xóa mã giảm giá.'
            : 'Unable to delete voucher.',
      );
    }
  }

  const safeVouchers = Array.isArray(vouchers) ? vouchers : [];
  const isVoucherLive = (v: VoucherDto) => {
    const notExpired = !v.endDate || new Date(v.endDate).getTime() >= Date.now();
    const underLimit = !v.usageLimit || v.usedCount < v.usageLimit;
    return v.isActive && notExpired && underLimit;
  };
  const liveCount = safeVouchers.filter(isVoucherLive).length;
  const totalUsed = safeVouchers.reduce((sum, v) => sum + (v.usedCount || 0), 0);
  const estimatedValue = safeVouchers.reduce(
    (sum, v) => sum + (v.usedCount || 0) * (v.minOrderAmount || 0),
    0
  );

  const handleCopyCode = (code: string) => {
    navigator.clipboard?.writeText(code);
    toast.success(isVie ? `Đã sao chép mã ${code}` : `Copied code ${code}`);
  };

  return (
    <>
      <div className="pagehead">
        <h1>
          {mode === 'creator'
            ? isVie
              ? 'Trung tâm mã giảm giá'
              : 'Creator Voucher Center'
            : isVie
              ? 'Mã giảm giá & ưu đãi'
              : 'Vouchers & Promotions'}
        </h1>
        <div className="actions">
          <button
            type="button"
            onClick={loadVouchers}
            disabled={loading}
            className="btn"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            {isVie ? 'Làm mới' : 'Refresh'}
          </button>
          {mode === 'creator' && userId && (
            <button
              type="button"
              onClick={() => setShowCreate(!showCreate)}
              className="btn primary"
            >
              <Plus size={15} />
              {showCreate
                ? isVie
                  ? 'Đóng biểu mẫu'
                  : 'Close Form'
                : isVie
                  ? 'Tạo mã giảm giá mới'
                  : 'Create New Voucher'}
            </button>
          )}
        </div>
      </div>

      <p className="muted" style={{ margin: '-6px 0 0' }}>
        {mode === 'creator'
          ? isVie
            ? 'Tạo mã ưu đãi áp dụng cho đơn đặt vẽ và các phiên đấu giá độc quyền của bạn.'
            : 'Create discount codes for your commissions and exclusive auctions.'
          : isVie
            ? 'Kiểm tra và áp dụng mã ưu đãi cho đơn đặt vẽ và thanh toán đấu giá.'
            : 'Check and apply promo codes for commissions and auction checkouts.'}
      </p>

      {error && (
        <div role="alert" className="box warn" style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13.5px', color: 'var(--err)' }}>
          <CircleAlert size={16} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div role="status" className="box soft" style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13.5px', color: 'var(--ok)', fontWeight: 600 }}>
          <CheckCircle2 size={16} className="shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {mode === 'creator' && (
        <div className="stats">
          <div className="stat">
            <div className="top">
              <span>{isVie ? 'Mã đang hiệu lực' : 'Active Vouchers'}</span>
              <Ticket size={16} />
            </div>
            <div className="val">{liveCount}</div>
            <div className="sub">
              {isVie ? `Trên tổng số ${safeVouchers.length} mã` : `Out of ${safeVouchers.length} total`}
            </div>
          </div>
          <div className="stat">
            <div className="top">
              <span>{isVie ? 'Lượt đã dùng' : 'Times Redeemed'}</span>
              <CheckCircle2 size={16} />
            </div>
            <div className="val">{totalUsed.toLocaleString('vi-VN')}</div>
            <div className="sub">{isVie ? 'Lượt áp dụng thành công' : 'Successful redemptions'}</div>
          </div>
          <div className="stat">
            <div className="top">
              <span>{isVie ? 'Giá trị đơn tối thiểu qua mã' : 'Min Order Volume'}</span>
              <DollarSign size={16} />
            </div>
            <div className="val">{formatVnd(estimatedValue)}</div>
            <div className="sub">
              {isVie ? 'Ước tính từ điều kiện tối thiểu' : 'Estimated from minimum order rules'}
            </div>
          </div>
        </div>
      )}

      {mode === 'creator' && showCreate && (
        <section className="card panel">
          <div className="sechd" style={{ marginBottom: '14px' }}>
            <div>
              <h3>{isVie ? 'Tạo mã ưu đãi mới' : 'Create New Voucher'}</h3>
              <small className="muted">
                {isVie
                  ? 'Thiết lập điều kiện áp dụng và thời hạn sử dụng.'
                  : 'Configure eligibility rules and validity dates.'}
              </small>
            </div>
          </div>

          <form onSubmit={handleCreateVoucher} className="form">
            <div className="frow">
              <div className="field">
                <label>
                  {isVie ? 'Mã giảm giá (viết hoa liền nhau) *' : 'Voucher Code (uppercase, no spaces) *'}
                </label>
                <input
                  type="text"
                  required
                  value={createForm.voucherCode}
                  onChange={(e) => setCreateForm({ ...createForm, voucherCode: e.target.value })}
                  placeholder={isVie ? 'VD: DILCHAOHAY' : 'e.g. WELCOME10'}
                  className="inp mono"
                  style={{ textTransform: 'uppercase' }}
                />
              </div>
              <div className="field">
                <label>{isVie ? 'Tên chương trình ưu đãi' : 'Promotion Name'}</label>
                <input
                  type="text"
                  value={createForm.name || ''}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  placeholder={isVie ? 'VD: Chào bạn mới giảm 10%' : 'e.g. 10% off welcome promo'}
                  className="inp"
                />
              </div>
            </div>

            <div className="frow">
              <div className="field">
                <label>{isVie ? 'Hình thức giảm' : 'Discount Type'}</label>
                <select
                  value={createForm.discountType}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, discountType: e.target.value as 'Percent' | 'Fixed' })
                  }
                  className="inp"
                >
                  <option value="Percent">{isVie ? 'Theo phần trăm (%)' : 'Percentage (%)'}</option>
                  <option value="Fixed">{isVie ? 'Số tiền cố định (₫)' : 'Fixed amount (₫)'}</option>
                </select>
              </div>
              <div className="field">
                <label>
                  {isVie ? 'Mức giảm' : 'Discount Value'} ({createForm.discountType === 'Percent' ? '%' : '₫'}) *
                </label>
                <div className="unit">
                  <input
                    type="number"
                    min="1"
                    required
                    value={createForm.discountValue}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, discountValue: Number(e.target.value) || 0 })
                    }
                    className="inp"
                  />
                  <span>{createForm.discountType === 'Percent' ? '%' : '₫'}</span>
                </div>
              </div>
            </div>

            <div className="frow">
              <div className="field">
                <label>{isVie ? 'Đơn hàng tối thiểu (₫)' : 'Minimum Order Amount (₫)'}</label>
                <div className="unit">
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={createForm.minOrderAmount}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, minOrderAmount: Number(e.target.value) || 0 })
                    }
                    className="inp"
                  />
                  <span>₫</span>
                </div>
              </div>
              <div className="field">
                <label>
                  {isVie
                    ? 'Giảm tối đa (trống = không giới hạn)'
                    : 'Max Discount (blank = unlimited)'}
                </label>
                <div className="unit">
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={createForm.maxDiscountAmount ?? ''}
                    onChange={(e) =>
                      setCreateForm({
                        ...createForm,
                        maxDiscountAmount: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    placeholder={isVie ? 'VD: 100000' : 'e.g. 100000'}
                    className="inp"
                  />
                  <span>₫</span>
                </div>
              </div>
            </div>

            <div className="frow">
              <div className="field">
                <label>{isVie ? 'Ngày bắt đầu *' : 'Start Date *'}</label>
                <input
                  type="date"
                  required
                  value={createForm.startDate}
                  onChange={(e) => setCreateForm({ ...createForm, startDate: e.target.value })}
                  className="inp"
                />
              </div>
              <div className="field">
                <label>{isVie ? 'Ngày kết thúc *' : 'End Date *'}</label>
                <input
                  type="date"
                  required
                  value={createForm.endDate}
                  onChange={(e) => setCreateForm({ ...createForm, endDate: e.target.value })}
                  className="inp"
                />
              </div>
            </div>

            <div className="field" style={{ maxWidth: '280px' }}>
              <label>{isVie ? 'Tổng lượt sử dụng' : 'Total Usage Limit'}</label>
              <input
                type="number"
                min="1"
                value={createForm.usageLimit ?? 100}
                onChange={(e) =>
                  setCreateForm({ ...createForm, usageLimit: Number(e.target.value) || null })
                }
                className="inp"
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" onClick={() => setShowCreate(false)} className="btn">
                {isVie ? 'Hủy' : 'Cancel'}
              </button>
              <button type="submit" disabled={submitting} className="btn primary">
                {submitting
                  ? isVie
                    ? 'Đang lưu…'
                    : 'Saving…'
                  : isVie
                    ? 'Lưu mã giảm giá'
                    : 'Save Voucher'}
              </button>
            </div>
          </form>
        </section>
      )}

      {mode === 'client' && <VoucherApplyPanel allowManualInput />}

      <section className="card tcard">
        <div className="thead">
          <div className="r">
            <div className="tabs">
              {(
                [
                  ['', isVie ? 'Tất cả' : 'All'],
                  ['Active', isVie ? 'Đang hiệu lực' : 'Active'],
                  ['Expired', isVie ? 'Hết hạn' : 'Expired'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setStatusFilter(k)}
                  className={statusFilter === k ? 'on' : undefined}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {loading ? (
          <div style={{ padding: '48px 20px', textAlign: 'center', color: 'var(--muted)', fontSize: '13.5px' }}>
            {isVie ? 'Đang tải danh sách mã giảm giá…' : 'Loading vouchers…'}
          </div>
        ) : safeVouchers.length === 0 ? (
          <div className="empty" style={{ padding: '48px 20px' }}>
            <div className="ico">
              <Tag size={22} />
            </div>
            <b>
              {isVie
                ? 'Hiện chưa có mã giảm giá nào phù hợp với bộ lọc.'
                : 'No vouchers match the current filter.'}
            </b>
            <small>
              {isVie ? 'Thử chọn tab khác hoặc làm mới danh sách.' : 'Try another tab or refresh the list.'}
            </small>
          </div>
        ) : mode === 'creator' ? (
          <div className="vgrid">
            {safeVouchers.map((v) => {
              const isPercent = v.discountType === 'Percent';
              const live = isVoucherLive(v);
              const limitExceeded = Boolean(v.usageLimit && v.usedCount >= v.usageLimit);
              const pct = v.usageLimit ? Math.min(100, Math.round((v.usedCount / v.usageLimit) * 100)) : 0;

              return (
                <article key={v.voucherId} className={`vcard ${live ? '' : 'off'}`}>
                  <div className="vl">
                    <b>{isPercent ? `${v.discountValue}%` : `${Math.round(v.discountValue / 1000)}k`}</b>
                    <small>{isVie ? 'GIẢM' : 'OFF'}</small>
                  </div>
                  <div className="vr">
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', alignItems: 'center' }}>
                      <span className="mono" style={{ fontWeight: 700, fontSize: '14px' }}>
                        {v.voucherCode}
                      </span>
                      <span className={`st ${live ? 'g' : 'n'}`}>
                        {live
                          ? isVie
                            ? 'Đang hiệu lực'
                            : 'Active'
                          : limitExceeded
                            ? isVie
                              ? 'Hết lượt'
                              : 'Limit reached'
                            : isVie
                              ? 'Hết hạn'
                              : 'Expired'}
                      </span>
                    </div>

                    <small>
                      {v.name ||
                        (isPercent
                          ? isVie
                            ? `Giảm ${v.discountValue}%`
                            : `${v.discountValue}% off`
                          : isVie
                            ? `Giảm ${formatVnd(v.discountValue)}`
                            : `${formatVnd(v.discountValue)} off`)}{' '}
                      · {isVie ? 'đơn từ' : 'min order'} {formatVnd(v.minOrderAmount)}
                      {v.maxDiscountAmount
                        ? ` · ${isVie ? 'tối đa' : 'max'} ${formatVnd(v.maxDiscountAmount)}`
                        : ''}
                    </small>

                    {v.usageLimit ? (
                      <div className="prog" style={{ marginTop: '4px' }}>
                        <div className="bar">
                          <i style={{ width: `${pct}%` }} />
                        </div>
                        <span>
                          {v.usedCount}/{v.usageLimit}
                        </span>
                      </div>
                    ) : (
                      <small>
                        {isVie ? `Đã dùng: ${v.usedCount} lượt` : `Used: ${v.usedCount} times`}
                      </small>
                    )}

                    <small>
                      {isVie ? 'HSD:' : 'Expires:'}{' '}
                      {v.endDate ? formatUniformDate(v.endDate) : isVie ? 'Không thời hạn' : 'No expiry'}
                    </small>

                    <div style={{ display: 'flex', gap: '6px', marginTop: '6px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn sm"
                        onClick={() => handleCopyCode(v.voucherCode)}
                      >
                        <Copy size={13} />
                        {isVie ? 'Sao chép' : 'Copy'}
                      </button>
                      {v.isMine && (
                        <button
                          type="button"
                          onClick={() => handleDelete(v.voucherId)}
                          className="btn sm ghost danger"
                        >
                          <Trash2 size={13} />
                          {isVie ? 'Xóa mã' : 'Delete'}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div style={{ padding: '18px 20px', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '14px' }}>
            {safeVouchers.map((v) => {
              const active = isVoucherLive(v);
              const isPct = v.discountType === 'Percent';
              return (
                <div
                  key={v.voucherId}
                  className="box"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                    opacity: active ? 1 : 0.6,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <b className="mono" style={{ fontSize: '15px' }}>
                      {v.voucherCode}
                    </b>
                    <span className={`st ${active ? 'g' : 'n'}`}>
                      {active ? (isVie ? 'Đang hiệu lực' : 'Active') : isVie ? 'Hết hạn' : 'Expired'}
                    </span>
                  </div>
                  <b style={{ fontSize: '21px', color: 'var(--accent)' }}>
                    −{isPct ? `${v.discountValue}%` : formatVnd(v.discountValue)}
                  </b>
                  <small className="muted">
                    {isVie ? 'Áp dụng:' : 'Applies to:'}{' '}
                    {(v.scope || []).join(', ') || (isVie ? 'Tất cả' : 'All')} ·{' '}
                    {isVie ? 'đơn tối thiểu' : 'min order'}{' '}
                    {v.minOrderAmount ? formatVnd(v.minOrderAmount) : '0 ₫'}
                  </small>
                  <small className="muted">
                    {isVie ? 'Hạn:' : 'Expires:'}{' '}
                    {v.endDate ? formatUniformDate(v.endDate) : isVie ? 'Không thời hạn' : 'No expiry'}
                  </small>
                  {active && (
                    <button
                      type="button"
                      className="btn sm"
                      style={{ marginTop: '6px', alignSelf: 'flex-start' }}
                      onClick={() => handleCopyCode(v.voucherCode)}
                    >
                      <Copy size={13} />
                      {isVie ? 'Sao chép mã' : 'Copy Code'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
