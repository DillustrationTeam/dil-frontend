'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarPlus, Check, Plus, Sparkles, X } from 'lucide-react';
import {
  addonAllows,
  addonMoney,
  addonSchema,
  addonService,
  addonStage,
  type CommissionAddon,
  type CreatorAddon,
} from '@/services/addon.service';
import { commissionService } from '@/services/commission.service';
import { extractErrorMessage } from '@/lib/api-client';
import { useLanguage } from '@/context/language-context';
import type { Commission } from '@/types/commission.types';

interface WorkroomAddonsProps {
  commission: Commission;
  isCreator: boolean;
  onUpdated: (value: Commission) => void;
  onPresenceChanged: (present: boolean) => void;
  hideTriggerButton?: boolean;
  openTriggerRef?: React.MutableRefObject<(() => void) | null>;
}

export function WorkroomAddons({
  commission,
  isCreator,
  onUpdated,
  onPresenceChanged,
  hideTriggerButton = false,
  openTriggerRef,
}: WorkroomAddonsProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  const [items, setItems] = useState<CommissionAddon[]>([]);
  const [options, setOptions] = useState<CreatorAddon[]>([]);
  const [selected, setSelected] = useState('');
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [days, setDays] = useState('0');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const dialogRef = useRef<HTMLDialogElement>(null);
  const updatedRef = useRef(onUpdated);
  useEffect(() => {
    updatedRef.current = onUpdated;
  }, [onUpdated]);

  const sequence = commission.currentStage ?? 1;
  const stage = addonStage(sequence, commission.milestones?.length ?? 3);
  const active = commission.status === 'InProgress' && (commission.escrowHeldAmount ?? 0) > 0;

  useEffect(() => {
    onPresenceChanged(items.length > 0);
  }, [items.length, onPresenceChanged]);

  const refresh = useCallback(async () => {
    const [addons, current] = await Promise.all([
      addonService.list(commission.id),
      commissionService.getById(commission.id),
    ]);
    setItems(addons);
    updatedRef.current(current);
  }, [commission.id]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [addons, configured, current] = await Promise.all([
          addonService.list(commission.id),
          addonService.creator(commission.creatorId),
          commissionService.getById(commission.id),
        ]);
        if (!cancelled) {
          setItems(addons);
          setOptions(configured);
          updatedRef.current(current);
        }
      } catch (cause) {
        if (!cancelled) {
          setError(extractErrorMessage(cause, 'Không tải được phụ phí.'));
        }
      }
    };
    void load();
    const timer = window.setInterval(() => {
      if (!document.hidden && !dialogRef.current?.open) {
        void load();
      }
    }, 8000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [commission.id, commission.creatorId]);

  const eligible = useMemo(
    () =>
      options.filter(
        (a) =>
          a.isActive &&
          (!a.packageId || a.packageId === commission.packageId) &&
          addonAllows(a.allowedMilestone, stage),
      ),
    [options, commission.packageId, stage],
  );

  const openDialog = useCallback(() => {
    setError('');
    setSelected('');
    setTitle('');
    setPrice('');
    setDays('0');
    dialogRef.current?.showModal();
  }, []);

  useEffect(() => {
    if (!openTriggerRef) return;
    openTriggerRef.current = openDialog;
    return () => {
      openTriggerRef.current = null;
    };
  }, [openDialog, openTriggerRef]);

  const handlePropose = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const option = eligible.find((a) => a.id === selected);
    const parsed = addonSchema.safeParse(
      option ?? { title, price: Number(price), extendDays: Number(days), allowedMilestone: stage },
    );
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Thông tin phụ phí chưa hợp lệ.');
      return;
    }
    if (!isCreator && !option) {
      setError('Chọn phụ phí do họa sĩ cấu hình.');
      return;
    }

    setBusy(true);
    try {
      await addonService.propose(commission.id, {
        ...parsed.data,
        creatorAddonId: option?.id,
      });
      await refresh();
      dialogRef.current?.close();
    } catch (cause) {
      setError(extractErrorMessage(cause, 'Không gửi được đề xuất.'));
    } finally {
      setBusy(false);
    }
  };

  const handleRespond = async (addonId: string, action: 'Accept' | 'Reject') => {
    setBusy(true);
    setError('');
    try {
      await addonService.respond(commission.id, addonId, action);
      await refresh();
    } catch (cause) {
      setError(extractErrorMessage(cause, 'Không xử lý được phụ phí.'));
    } finally {
      setBusy(false);
    }
  };

  const fieldStyle: React.CSSProperties = {
    width: '100%',
    height: 36,
    padding: '0 11px',
    borderRadius: 9,
    border: '1px solid #E7E9EE',
    background: '#FFFFFF',
    color: '#0B0D12',
    fontSize: 13,
    fontWeight: 400,
  };

  const stagePolicyHint =
    stage === 'Sketch'
      ? isVie
        ? 'Cho phép thay đổi bố cục.'
        : 'Allows layout changes.'
      : stage === 'Lineart'
        ? isVie
          ? 'Chỉ biến thể nhỏ; không thêm người hoặc đổi bối cảnh.'
          : 'Minor variations only; no added characters or background changes.'
        : isVie
          ? 'Chỉ hậu kỳ, tệp, bản quyền; không thay đổi người, cảnh hoặc bố cục.'
          : 'Post-processing, files, and licensing only; no changes to characters, scene, or layout.';

  return (
    <>
      {!hideTriggerButton && active && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 4 }}>
          <button type="button" disabled={busy} className="btn xs soft" onClick={openDialog}>
            <Plus className="ico xs" />
            Đề xuất phụ phí (Add-on)
          </button>
        </div>
      )}

      {items.map((a) => {
        const isPastStage = a.status === 'Proposed' && a.milestoneSequence !== sequence;
        const badgeCls =
          a.status === 'Accepted' ? 'st g' : a.status === 'Rejected' ? 'st r' : 'st o';
        const badgeText =
          a.status === 'Accepted'
            ? commission.escrowStatus === 'Pending'
              ? 'Đã chọn · Ký quỹ cùng đơn'
              : 'Đã nạp ký quỹ'
            : a.status === 'Rejected'
              ? 'Đã từ chối'
              : isPastStage
                ? 'Đã qua mốc áp dụng'
                : 'Chờ khách hàng duyệt';

        return (
          <article key={a.id} className="addon-card">
            <div className="addon-card__top">
              <div style={{ minWidth: 0 }}>
                <b>
                  Đề xuất phụ phí mốc #{a.milestoneSequence}: {a.title}
                </b>
                {a.description && <small>{a.description}</small>}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    marginTop: 3,
                    flexWrap: 'wrap',
                  }}
                >
                  <span className="addon-price tnum">+{addonMoney(a.price)}</span>
                  <small style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                    <CalendarPlus className="ico xs" /> Gia hạn: +{a.extendDays} ngày
                  </small>
                </div>
              </div>
              <span className={badgeCls}>{badgeText}</span>
            </div>

            {!isCreator && a.status === 'Proposed' && (
              <div className="addon-btns">
                <button
                  type="button"
                  className="btn xs primary"
                  disabled={busy || !active || a.milestoneSequence !== sequence}
                  onClick={() => void handleRespond(a.id, 'Accept')}
                >
                  <Check className="ico xs" />
                  Thanh toán & Nạp ký quỹ
                </button>
                <button
                  type="button"
                  className="btn xs"
                  disabled={busy}
                  onClick={() => void handleRespond(a.id, 'Reject')}
                >
                  <X className="ico xs" />
                  Từ chối
                </button>
              </div>
            )}
          </article>
        );
      })}

      {error && (
        <div role="alert" className="alert-card err">
          <div>{error}</div>
        </div>
      )}

      <dialog
        ref={dialogRef}
        aria-labelledby="addon-dialog-title"
        className="artora-wr"
        style={{
          border: '1px solid #E7E9EE',
          borderRadius: 16,
          padding: 0,
          width: 'min(92vw, 480px)',
          background: '#FFFFFF',
          color: '#0B0D12',
          boxShadow: '0 20px 50px rgba(16, 24, 40, 0.18)',
          margin: 'auto',
        }}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <form onSubmit={handlePropose} style={{ display: 'flex', flexDirection: 'column' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '14px 18px',
              borderBottom: '1px solid #E7E9EE',
              background: '#F9FAFB',
            }}
          >
            <h2
              id="addon-dialog-title"
              style={{
                margin: 0,
                fontSize: 14,
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
              }}
            >
              <Sparkles className="ico sm" style={{ color: '#882221' }} />
              {isVie ? 'Đề xuất phụ phí' : 'Propose an add-on'} · {stage}
            </h2>
            <button
              type="button"
              className="iconbtn"
              disabled={busy}
              onClick={() => dialogRef.current?.close()}
              aria-label="Đóng"
            >
              <X className="ico sm" />
            </button>
          </div>

          <div
            style={{
              padding: 18,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              maxHeight: '72vh',
              overflowY: 'auto',
            }}
          >
            <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12.5, fontWeight: 600 }}>
              <span>{isVie ? 'Phụ phí được phép tại mốc hiện tại' : 'Add-ons allowed at this milestone'}</span>
              <select
                style={fieldStyle}
                value={selected}
                onChange={(e) => setSelected(e.target.value)}
                disabled={busy}
              >
                <option value="">
                  {isCreator
                    ? isVie
                      ? 'Nhập phụ phí phát sinh'
                      : 'Enter a custom add-on'
                    : isVie
                      ? 'Chọn phụ phí'
                      : 'Select an add-on'}
                </option>
                {eligible.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title} · {addonMoney(a.price)} · +{a.extendDays} {isVie ? 'ngày' : 'days'}
                  </option>
                ))}
              </select>
            </label>

            {!selected && isCreator && (
              <>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12.5, fontWeight: 600 }}>
                  <span>{isVie ? 'Tên món' : 'Item name'}</span>
                  <input
                    style={fieldStyle}
                    required
                    maxLength={200}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    disabled={busy}
                  />
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12.5, fontWeight: 600 }}>
                    <span>{isVie ? 'Số tiền VND' : 'Amount (VND)'}</span>
                    <input
                      style={fieldStyle}
                      type="number"
                      required
                      min={1}
                      step={1}
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      disabled={busy}
                    />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12.5, fontWeight: 600 }}>
                    <span>{isVie ? 'Số ngày gia hạn' : 'Extension days'}</span>
                    <input
                      style={fieldStyle}
                      type="number"
                      required
                      min={0}
                      max={365}
                      step={1}
                      value={days}
                      onChange={(e) => setDays(e.target.value)}
                      disabled={busy}
                    />
                  </label>
                </div>
                <p style={{ margin: 0, fontSize: 12, color: '#882221', background: '#F7ECEC', border: '1px solid #E9CDCC', borderRadius: 8, padding: '7px 10px' }}>
                  {stagePolicyHint}
                </p>
              </>
            )}

            {error && (
              <div role="alert" className="alert-card err">
                <div>{error}</div>
              </div>
            )}
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 8,
              padding: '12px 18px',
              borderTop: '1px solid #E7E9EE',
              background: '#F9FAFB',
            }}
          >
            <button
              type="button"
              className="btn sm"
              disabled={busy}
              onClick={() => dialogRef.current?.close()}
            >
              {isVie ? 'Đóng' : 'Close'}
            </button>
            <button type="submit" className="btn sm primary" disabled={busy}>
              {busy ? (isVie ? 'Đang gửi…' : 'Sending…') : isVie ? 'Gửi đề xuất' : 'Send proposal'}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
