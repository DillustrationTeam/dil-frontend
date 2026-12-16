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
          <SlidersHorizontal className="w-8 h-8 animate-spin" style={{ margin: '0 auto 12px', color: 'var(--accent)' }} />
          <b>{isVie ? 'Đang tải Biểu phí & Chính sách Nền tảng' : 'Loading Platform Fee & Policy'}</b>
          {isVie ? 'Đang truy xuất thông số hệ thống từ máy chủ...' : 'Fetching live system parameters from server...'}
        </div>
      </div>
    );
  }

  return (
    <div className="wrap">
      <PolicyHeader loading={loading} updating={updating} onRefresh={() => void loadPolicy()} />

      {error && (
        <div className="box soft" style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--red)' }}>
          <AlertCircle className="w-5 h-5" />
          <span style={{ flex: 1 }}>{error}</span>
          <button type="button" className="btn sm" onClick={() => void loadPolicy()}>
            {isVie ? 'Thử lại' : 'Retry'}
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div className="card panel space-y-8">
          {/* Section: Fee Slider */}
          <FeeRateSliderCard
            feePercent={formValues.platformFeePercent}
            onChange={(val) => setFieldValue('platformFeePercent', val)}
          />

          {/* Section: AI Reference Sketch Discount Slider */}
          <AiReferenceDiscountSliderCard
            discountPercent={formValues.aiReferenceSketchDiscountPercent}
            onChange={(val) => setFieldValue('aiReferenceSketchDiscountPercent', val)}
          />

          {/* Section: Escrow Policy Parameters (4 Column Grid) */}
          <PolicyParametersGrid
            milestoneDays={formValues.milestoneAutoApprovalDays}
            revisionLimit={formValues.defaultFreeRevisionLimit}
            presignedUrlMinutes={formValues.presignedUrlExpirationMinutes}
            aiSketchLimit={formValues.aiReferenceSketchMaxGenerationsPerWindow}
            onMilestoneDaysChange={(val) => setFieldValue('milestoneAutoApprovalDays', val)}
            onRevisionLimitChange={(val) => setFieldValue('defaultFreeRevisionLimit', val)}
            onPresignedUrlMinutesChange={(val) => setFieldValue('presignedUrlExpirationMinutes', val)}
            onAiSketchLimitChange={(val) => setFieldValue('aiReferenceSketchMaxGenerationsPerWindow', val)}
          />

          {/* Section: Save Changes Action */}
          <PolicyFormActionBar
            lastUpdated={policy?.updatedAt}
            isDirty={isDirty}
            updating={updating}
            policyExists={policy !== null}
          />
        </div>
      </form>
    </div>
  );
}

export default PlatformFeePolicyConsole;
