'use client';

import React, { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { formatUniformDateTime } from '@/lib/date-utils';
import { useLanguage } from '@/context/language-context';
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

const PAYOUT_STATUS: Record<string, { vi: string; en: string; cls: string }> = {
  Pending: { vi: 'Chờ duyệt', en: 'Pending', cls: 'st b' },
  Approved: { vi: 'Đã duyệt', en: 'Approved', cls: 'st b' },
  Processing: { vi: 'Đang chuyển', en: 'Processing', cls: 'st o' },
  Processed: { vi: 'Thành công', en: 'Completed', cls: 'st g' },
  Completed: { vi: 'Thành công', en: 'Completed', cls: 'st g' },
  Rejected: { vi: 'Từ chối', en: 'Rejected', cls: 'st r' },
  Cancelled: { vi: 'Đã hủy', en: 'Cancelled', cls: 'st n' },
};

export function PayoutScreen({ userId }: { userId: string | null }) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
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
      toast.error(isVie ? 'Vui lòng chọn tài khoản nhận tiền.' : 'Please select a bank account.');
      return;
    }
    if (!num || num < MIN_PAYOUT) {
      toast.error(
        isVie
          ? `Số tiền rút tối thiểu ${fmtVnd(MIN_PAYOUT)}.`
          : `Minimum payout amount is ${fmtVnd(MIN_PAYOUT)}.`,
      );
      return;
    }
    if (wallet && num > wallet.wallet.balance) {
      toast.error(isVie ? 'Số dư khả dụng không đủ.' : 'Insufficient available balance.');
      return;
    }
    setSubmitting(true);
    try {
      await paymentService.payout(
        num,
        selectedBankId,
        note.trim() || (isVie ? 'Rút tiền về ngân hàng' : 'Bank payout'),
      );
      toast.success(isVie ? 'Đã gửi yêu cầu rút tiền!' : 'Payout request submitted!');
      setAmount('');
      setNote('');
      await loadData();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : isVie
            ? 'Gửi yêu cầu rút tiền thất bại.'
            : 'Failed to submit payout request.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (acctNum.trim().length < 6 || !acctHolder.trim()) {
      toast.error(
        isVie
          ? 'Vui lòng nhập đầy đủ số tài khoản và tên chủ tài khoản.'
          : 'Please enter both account number and account holder name.',
      );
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
      toast.success(isVie ? 'Đã thêm tài khoản ngân hàng' : 'Bank account added');
      setShowAddBank(false);
      setAcctNum('');
      setAcctHolder('');
      await loadData();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : isVie
            ? 'Không thể lưu tài khoản ngân hàng.'
            : 'Failed to save bank account.',
      );
    } finally {
      setSavingBank(false);
    }
  };

  const handleDeleteBank = async (id: string) => {
    try {
      await paymentService.deleteBank(id);
      toast.success(isVie ? 'Đã xoá tài khoản ngân hàng' : 'Bank account removed');
      await loadData();
    } catch {
      toast.error(isVie ? 'Không thể xoá tài khoản ngân hàng.' : 'Failed to remove bank account.');
    }
  };

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>{isVie ? 'Rút tiền về ngân hàng' : 'Payout to Bank'}</h1>
        </div>
        <div className="tools">
          <button type="button" className="btn" onClick={() => void loadData()} disabled={loading}>
            {isVie ? 'Làm mới' : 'Refresh'}
          </button>
        </div>
      </div>

      <div className="cols2">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <section className="card panel">
            <h3>{isVie ? 'Tạo yêu cầu rút tiền' : 'Request Payout'}</h3>
            <p className="muted">
              {isVie
                ? 'Chuyển số dư tích lũy từ hoạt động vẽ tranh và đấu giá về tài khoản ngân hàng nội địa Việt Nam.'
                : 'Withdraw your earned balance from commissions and auctions to a domestic bank account.'}
            </p>

            {banks.length > 0 ? (
              <form className="form" style={{ marginTop: 14 }} onSubmit={handlePayout}>
                <div className="frow">
                  <div className="field">
                    <label>{isVie ? 'Tài khoản nhận' : 'Destination Account'}</label>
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
                    <label>{isVie ? 'Số tiền rút' : 'Payout Amount'}</label>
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
                      {isVie ? 'Khả dụng' : 'Available'} {wallet ? fmtVnd(wallet.wallet.balance) : '—'} ·{' '}
                      {isVie ? 'tối thiểu' : 'min'} {fmtVnd(MIN_PAYOUT)}
                    </span>
                  </div>
                </div>
                <div className="field">
                  <label>{isVie ? 'Ghi chú (tuỳ chọn)' : 'Note (optional)'}</label>
                  <input
                    className="inp"
                    placeholder={isVie ? 'Ghi chú cho quản trị viên' : 'Note for administrator'}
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
                    {submitting
                      ? isVie
                        ? 'Đang gửi…'
                        : 'Submitting…'
                      : isVie
                        ? 'Gửi yêu cầu rút tiền'
                        : 'Submit Payout Request'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="empty sm">
                <b>
                  {isVie
                    ? 'Bạn chưa có tài khoản ngân hàng nào để nhận tiền.'
                    : 'No bank account added yet.'}
                </b>
                <span>
                  {isVie
                    ? 'Thêm tài khoản ngân hàng đứng tên bạn để tạo yêu cầu rút tiền.'
                    : 'Add a bank account in your name to request a payout.'}
                </span>
                <div className="eb">
                  <button
                    type="button"
                    className="btn primary"
                    onClick={() => setShowAddBank(true)}
                  >
                    {isVie ? '+ Thêm tài khoản ngân hàng' : '+ Add Bank Account'}
                  </button>
                </div>
              </div>
            )}
          </section>

          <section className="card tcard">
            <div className="thead">
              <h2>{isVie ? 'Lịch sử yêu cầu rút tiền' : 'Payout History'}</h2>
            </div>
            {payouts.length > 0 ? (
              <div className="tscroll">
                <table>
                  <thead>
                    <tr>
                      <th>{isVie ? 'Mã' : 'ID'}</th>
                      <th>{isVie ? 'Tài khoản' : 'Account'}</th>
                      <th>{isVie ? 'Thời điểm' : 'Timestamp'}</th>
                      <th className="num">{isVie ? 'Số tiền' : 'Amount'}</th>
                      <th>{isVie ? 'Trạng thái' : 'Status'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payouts.map((p) => {
                      const meta = PAYOUT_STATUS[p.payoutStatus];
                      const st = meta
                        ? { label: isVie ? meta.vi : meta.en, cls: meta.cls }
                        : { label: p.payoutStatus, cls: 'st n' };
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
                <b>{isVie ? 'Chưa có yêu cầu rút tiền nào.' : 'No payout requests yet.'}</b>
                <span>
                  {isVie
                    ? 'Các yêu cầu rút tiền và trạng thái duyệt sẽ hiển thị ở đây.'
                    : 'Your payout requests and approval statuses will appear here.'}
                </span>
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
            <h3>{isVie ? 'Tài khoản ngân hàng' : 'Bank Accounts'}</h3>
            <button type="button" className="btn sm" onClick={() => setShowAddBank(true)}>
              {isVie ? '+ Thêm' : '+ Add'}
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
                  aria-label={isVie ? 'Xoá' : 'Delete'}
                  onClick={() => void handleDeleteBank(b.bankAccountId)}
                >
                  ✕
                </button>
              </div>
            ))
          ) : (
            <div className="empty sm">
              <b>{isVie ? 'Chưa có tài khoản nào' : 'No accounts'}</b>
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
                <h3>{isVie ? 'Thêm tài khoản ngân hàng' : 'Add Bank Account'}</h3>
                <p className="muted" style={{ fontSize: 13 }}>
                  {isVie
                    ? 'Tên chủ tài khoản phải trùng với tên đã xác minh để được duyệt rút tiền.'
                    : 'Account holder name must match your verified name for payout approval.'}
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
                    <label>{isVie ? 'Ngân hàng' : 'Bank'}</label>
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
                    <label>{isVie ? 'Số tài khoản' : 'Account Number'}</label>
                    <input
                      className="inp"
                      inputMode="numeric"
                      placeholder={isVie ? 'VD: 0071004417' : 'e.g. 0071004417'}
                      value={acctNum}
                      onChange={(e) => setAcctNum(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label>{isVie ? 'Tên chủ tài khoản' : 'Account Holder Name'}</label>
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
                  {isVie ? 'Huỷ' : 'Cancel'}
                </button>
                <button type="submit" className="btn primary" disabled={savingBank}>
                  {savingBank
                    ? isVie
                      ? 'Đang lưu…'
                      : 'Saving…'
                    : isVie
                      ? 'Lưu tài khoản'
                      : 'Save Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
