'use client';

import React, { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { formatUniformDateTime } from '@/lib/date-utils';
import { paymentService } from '../services/payment.service';
import { walletService } from '../services/wallet.service';
import type { BankAccountDto, PayoutDto } from '../types/payment.types';
import type { WalletOverviewDto } from '../types/wallet.types';

const BANKS = [
  'Vietcombank',
  'Techcombank',
  'MB Bank',
  'ACB',
  'VPBank',
  'BIDV',
  'TPBank',
  'VietinBank',
  'Sacombank',
];

const MIN_PAYOUT = 2000;

function fmtVnd(value: number) {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(value))} ₫`;
}

const PAYOUT_STATUS: Record<string, { label: string; cls: string }> = {
  Pending: { label: 'Chờ duyệt', cls: 'st b' },
  Approved: { label: 'Đã duyệt', cls: 'st b' },
  Processing: { label: 'Đang chuyển', cls: 'st o' },
  Processed: { label: 'Thành công', cls: 'st g' },
  Completed: { label: 'Thành công', cls: 'st g' },
  Rejected: { label: 'Từ chối', cls: 'st r' },
  Cancelled: { label: 'Đã hủy', cls: 'st n' },
};

export function PayoutScreen({ userId }: { userId: string | null }) {
  const [wallet, setWallet] = useState<WalletOverviewDto | null>(null);
  const [banks, setBanks] = useState<BankAccountDto[]>([]);
  const [payouts, setPayouts] = useState<PayoutDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [selectedBankId, setSelectedBankId] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');

  const [showAddBank, setShowAddBank] = useState(false);
  const [bankName, setBankName] = useState(BANKS[0]);
  const [acctNum, setAcctNum] = useState('');
  const [acctHolder, setAcctHolder] = useState('');
  const [savingBank, setSavingBank] = useState(false);

  const loadData = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      const [wRes, bRes, pRes] = await Promise.all([
        walletService.getOverview().catch(() => null),
        paymentService.banks().catch(() => []),
        paymentService.payouts().catch(() => ({ items: [] })),
      ]);
      if (wRes) setWallet(wRes);
      setBanks(bRes);
      if (bRes.length > 0 && !selectedBankId) {
        const def = bRes.find((b) => b.isDefault) ?? bRes[0];
        setSelectedBankId(def.bankAccountId);
      }
      setPayouts(pRes.items);
    } finally {
      setLoading(false);
    }
  }, [userId, selectedBankId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handlePayout = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!selectedBankId) {
      toast.error('Vui lòng chọn tài khoản nhận tiền.');
      return;
    }
    if (!num || num < MIN_PAYOUT) {
      toast.error(`Số tiền rút tối thiểu ${fmtVnd(MIN_PAYOUT)}.`);
      return;
    }
    if (wallet && num > wallet.wallet.balance) {
      toast.error('Số dư khả dụng không đủ.');
      return;
    }
    setSubmitting(true);
    try {
      await paymentService.payout(num, selectedBankId, note.trim() || 'Rút tiền về ngân hàng');
      toast.success('Đã gửi yêu cầu rút tiền!');
      setAmount('');
      setNote('');
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gửi yêu cầu rút tiền thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (acctNum.trim().length < 6 || !acctHolder.trim()) {
      toast.error('Vui lòng nhập đầy đủ số tài khoản và tên chủ tài khoản.');
      return;
    }
    setSavingBank(true);
    try {
      await paymentService.saveBank({
        bankName,
        accountNumber: acctNum.trim(),
        accountHolder: acctHolder.trim().toUpperCase(),
        isDefault: banks.length === 0,
      });
      toast.success('Đã thêm tài khoản ngân hàng');
      setShowAddBank(false);
      setAcctNum('');
      setAcctHolder('');
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể lưu tài khoản ngân hàng.');
    } finally {
      setSavingBank(false);
    }
  };

  const handleDeleteBank = async (id: string) => {
    try {
      await paymentService.deleteBank(id);
      toast.success('Đã xoá tài khoản ngân hàng');
      await loadData();
    } catch {
      toast.error('Không thể xoá tài khoản ngân hàng.');
    }
  };

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Rút tiền về ngân hàng</h1>
        </div>
        <div className="tools">
          <button type="button" className="btn" onClick={() => void loadData()} disabled={loading}>
            Làm mới
          </button>
        </div>
      </div>

      <div className="cols2">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <section className="card panel">
            <h3>Tạo yêu cầu rút tiền</h3>
            <p className="muted">
              Chuyển số dư tích lũy từ hoạt động vẽ tranh và đấu giá về tài khoản ngân hàng nội địa Việt Nam.
            </p>

            {banks.length > 0 ? (
              <form className="form" style={{ marginTop: 14 }} onSubmit={handlePayout}>
                <div className="frow">
                  <div className="field">
                    <label>Tài khoản nhận</label>
                    <select
                      className="inp"
                      value={selectedBankId}
                      onChange={(e) => setSelectedBankId(e.target.value)}
                    >
                      {banks.map((b) => (
                        <option key={b.bankAccountId} value={b.bankAccountId}>
                          {b.bankName} · {b.accountNumberMasked} · {b.accountHolder}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label>Số tiền rút</label>
                    <div className="unit">
                      <input
                        className="inp"
                        type="number"
                        min={MIN_PAYOUT}
                        placeholder="100000"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                      />
                      <span>₫</span>
                    </div>
                    <span className="hint">
                      Khả dụng {wallet ? fmtVnd(wallet.wallet.balance) : '—'} · tối thiểu{' '}
                      {fmtVnd(MIN_PAYOUT)}
                    </span>
                  </div>
                </div>
                <div className="field">
                  <label>Ghi chú (tuỳ chọn)</label>
                  <input
                    className="inp"
                    placeholder="Ghi chú cho quản trị viên"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </div>
                <div>
                  <button
                    type="submit"
                    className="btn primary"
                    style={{ height: 44, padding: '0 20px' }}
                    disabled={submitting}
                  >
                    {submitting ? 'Đang gửi…' : 'Gửi yêu cầu rút tiền'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="empty sm">
                <b>Bạn chưa có tài khoản ngân hàng nào để nhận tiền.</b>
                <span>Thêm tài khoản ngân hàng đứng tên bạn để tạo yêu cầu rút tiền.</span>
                <div className="eb">
                  <button
                    type="button"
                    className="btn primary"
                    onClick={() => setShowAddBank(true)}
                  >
                    + Thêm tài khoản ngân hàng
                  </button>
                </div>
              </div>
            )}
          </section>

          <section className="card tcard">
            <div className="thead">
              <h2>Lịch sử yêu cầu rút tiền</h2>
            </div>
            {payouts.length > 0 ? (
              <div className="tscroll">
                <table>
                  <thead>
                    <tr>
                      <th>Mã</th>
                      <th>Tài khoản</th>
                      <th>Thời điểm</th>
                      <th className="num">Số tiền</th>
                      <th>Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payouts.map((p) => {
                      const st = PAYOUT_STATUS[p.payoutStatus] || {
                        label: p.payoutStatus,
                        cls: 'st n',
                      };
                      return (
                        <tr key={p.payoutRequestId} style={{ cursor: 'default' }}>
                          <td className="mono">{p.payoutRequestId.slice(0, 8).toUpperCase()}</td>
                          <td style={{ whiteSpace: 'normal', lineHeight: 1.35, minWidth: 170 }}>
                            {p.bankAccount
                              ? `${p.bankAccount.bankName} · ${p.bankAccount.accountNumberMasked}`
                              : '—'}
                          </td>
                          <td>{formatUniformDateTime(p.createdAt)}</td>
                          <td className="num" style={{ fontWeight: 600 }}>
                            {fmtVnd(p.amount)}
                          </td>
                          <td>
                            <span className={st.cls}>{st.label}</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty sm">
                <b>Chưa có yêu cầu rút tiền nào.</b>
                <span>Các yêu cầu rút tiền và trạng thái duyệt sẽ hiển thị ở đây.</span>
              </div>
            )}
          </section>
        </div>

        <section className="card panel">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 10,
            }}
          >
            <h3>Tài khoản ngân hàng</h3>
            <button type="button" className="btn sm" onClick={() => setShowAddBank(true)}>
              + Thêm
            </button>
          </div>
          {banks.length > 0 ? (
            banks.map((b) => (
              <div className="tg" key={b.bankAccountId}>
                <div>
                  <b>{b.bankName}</b>
                  <small className="mono">
                    {b.accountNumberMasked} · {b.accountHolder}
                  </small>
                </div>
                <button
                  type="button"
                  className="iconbtn"
                  aria-label="Xoá"
                  onClick={() => void handleDeleteBank(b.bankAccountId)}
                >
                  ✕
                </button>
              </div>
            ))
          ) : (
            <div className="empty sm">
              <b>Chưa có tài khoản nào</b>
            </div>
          )}
        </section>
      </div>

      {showAddBank && (
        <div
          className="mbg open"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddBank(false);
          }}
        >
          <div className="modal" role="dialog" aria-modal="true">
            <div className="mh" style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <h3>Thêm tài khoản ngân hàng</h3>
                <p className="muted" style={{ fontSize: 13 }}>
                  Tên chủ tài khoản phải trùng với tên đã xác minh để được duyệt rút tiền.
                </p>
              </div>
              <button type="button" className="iconbtn" onClick={() => setShowAddBank(false)}>
                ✕
              </button>
            </div>
            <form onSubmit={handleSaveBank}>
              <div className="mb">
                <div className="form">
                  <div className="field">
                    <label>Ngân hàng</label>
                    <select
                      className="inp"
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                    >
                      {BANKS.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label>Số tài khoản</label>
                    <input
                      className="inp"
                      inputMode="numeric"
                      placeholder="VD: 0071004417"
                      value={acctNum}
                      onChange={(e) => setAcctNum(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label>Tên chủ tài khoản</label>
                    <input
                      className="inp"
                      placeholder="NGUYEN VAN A"
                      style={{ textTransform: 'uppercase' }}
                      value={acctHolder}
                      onChange={(e) => setAcctHolder(e.target.value)}
                    />
                  </div>
                </div>
              </div>
              <div className="mf">
                <button type="button" className="btn" onClick={() => setShowAddBank(false)}>
                  Huỷ
                </button>
                <button type="submit" className="btn primary" disabled={savingBank}>
                  {savingBank ? 'Đang lưu…' : 'Lưu tài khoản'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
