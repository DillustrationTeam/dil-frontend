'use client';

import React from 'react';
import { SlidersHorizontal, AlertCircle } from 'lucide-react';
import { useLanguage } from '@/context/language-context';
import { usePlatformFee } from '@/features/admin/hooks/use-platform-fee';
import {
  PolicyHeader,
  FeeRateSliderCard,
  AiReferenceDiscountSliderCard,
  PolicyParametersGrid,
  PolicyFormActionBar,
} from './components';

const SAMPLE_COMMISSION_VND = 5_000_000;

function formatVnd(amount: number, isVie: boolean): string {
  return `${Math.round(amount).toLocaleString(isVie ? 'vi-VN' : 'en-US')} ₫`;
}

export function PlatformFeePolicyConsole() {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  const {
    policy,
    formValues,
    isDirty,
    loading,
    updating,
    error,
    loadPolicy,
    setFieldValue,
    savePolicy,
  } = usePlatformFee();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await savePolicy();
  };

  if (loading && !policy) {
    return (
      <div className="wrap">
        <div className="empty">
          <SlidersHorizontal
            className="w-8 h-8 animate-spin"
            style={{ margin: '0 auto 12px', color: 'var(--accent)' }}
          />
          <b>{isVie ? 'Đang tải Biểu phí & Chính sách' : 'Loading Fees & Policies'}</b>
          <span className="muted">
            {isVie
              ? 'Đang truy xuất thông số hệ thống từ máy chủ…'
              : 'Fetching live system parameters from server…'}
          </span>
        </div>
      </div>
    );
  }

  const feeAmount = Math.round((SAMPLE_COMMISSION_VND * formValues.platformFeePercent) / 100);
  const creatorReceives = SAMPLE_COMMISSION_VND - feeAmount;
  const discountedOrder = Math.round(
    SAMPLE_COMMISSION_VND * (1 - formValues.aiReferenceSketchDiscountPercent / 100),
  );

  return (
    <div className="wrap">
      <PolicyHeader loading={loading} updating={updating} onRefresh={() => void loadPolicy()} />

      {error && (
        <div
          className="box soft"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            color: 'var(--red)',
            marginBottom: 14,
          }}
        >
          <AlertCircle className="w-4 h-4" />
          <span style={{ flex: 1 }}>{error}</span>
          <button type="button" className="btn sm" onClick={() => void loadPolicy()}>
            {isVie ? 'Thử lại' : 'Retry'}
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div className="cols2" style={{ alignItems: 'start' }}>
          {/* Left column: Fee sliders & Operational parameters */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <section className="card panel" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <h3>{isVie ? 'Phí nền tảng & ưu đãi' : 'Platform Fees & Discounts'}</h3>
                <p className="muted">
                  {isVie
                    ? 'Tính trên giá trị đơn đặt vẽ, trừ vào phần người bán nhận'
                    : 'Calculated on commission value and deducted from creator payout'}
                </p>
              </div>

              <FeeRateSliderCard
                feePercent={formValues.platformFeePercent}
                onChange={(val) => setFieldValue('platformFeePercent', val)}
              />

              <AiReferenceDiscountSliderCard
                discountPercent={formValues.aiReferenceSketchDiscountPercent}
                onChange={(val) => setFieldValue('aiReferenceSketchDiscountPercent', val)}
              />
            </section>

            <PolicyParametersGrid
              milestoneDays={formValues.milestoneAutoApprovalDays}
              revisionLimit={formValues.defaultFreeRevisionLimit}
              presignedUrlMinutes={formValues.presignedUrlExpirationMinutes}
              aiSketchLimit={formValues.aiReferenceSketchMaxGenerationsPerWindow}
              onMilestoneDaysChange={(val) => setFieldValue('milestoneAutoApprovalDays', val)}
              onRevisionLimitChange={(val) => setFieldValue('defaultFreeRevisionLimit', val)}
              onPresignedUrlMinutesChange={(val) =>
                setFieldValue('presignedUrlExpirationMinutes', val)
              }
              onAiSketchLimitChange={(val) =>
                setFieldValue('aiReferenceSketchMaxGenerationsPerWindow', val)
              }
            />

            <PolicyFormActionBar
              lastUpdated={policy?.updatedAt}
              isDirty={isDirty}
              updating={updating}
              policyExists={policy !== null}
            />
          </div>

          {/* Right column: Impact Preview */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, position: 'sticky', top: 20 }}>
            <section className="card panel">
              <h3>{isVie ? 'Xem trước tác động' : 'Impact preview'}</h3>
              <p className="muted" style={{ marginBottom: 12 }}>
                {isVie
                  ? `Một đơn đặt vẽ ${formatVnd(SAMPLE_COMMISSION_VND, true)}`
                  : `Sample ${formatVnd(SAMPLE_COMMISSION_VND, false)} commission`}
              </p>

              <dl className="kv">
                <dt>{isVie ? 'Khách trả' : 'Client pays'}</dt>
                <dd>{formatVnd(SAMPLE_COMMISSION_VND, isVie)}</dd>
                <dt>
                  {isVie
                    ? `Phí nền tảng (${formValues.platformFeePercent.toFixed(1)}%)`
                    : `Platform fee (${formValues.platformFeePercent.toFixed(1)}%)`}
                </dt>
                <dd style={{ fontWeight: 600 }}>{formatVnd(feeAmount, isVie)}</dd>
                <dt>{isVie ? 'Creator nhận' : 'Creator receives'}</dt>
                <dd style={{ fontWeight: 700, color: 'var(--green)' }}>
                  {formatVnd(creatorReceives, isVie)}
                </dd>
                <dt>
                  {isVie
                    ? `Khi dùng sketch AI (-${formValues.aiReferenceSketchDiscountPercent}%)`
                    : `With AI sketch (-${formValues.aiReferenceSketchDiscountPercent}%)`}
                </dt>
                <dd>{formatVnd(discountedOrder, isVie)}</dd>
              </dl>
            </section>
          </div>
        </div>
      </form>
    </div>
  );
}

export default PlatformFeePolicyConsole;
