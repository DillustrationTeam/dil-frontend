'use client';

import React, { useState } from 'react';
import { useDisputes } from '@/features/admin/hooks/use-disputes';
import { useLanguage } from '@/context/language-context';
import { AdminDrawer, AdminDrawerAction } from '@/features/admin/components/shared/admin-drawer';
import { StatusBadge } from '@/features/admin/components/shared/status-badge';
import {
  DisputeHeader,
  DisputeQueueTable,
  DisputeArbitrationSection,
} from './components';
import { DisputeSettlementModal } from './components/dispute-settlement-form';
import { AlertCircle, RefreshCw } from 'lucide-react';

export function DisputeArbitrationConsole() {
  const {
    items,
    meta,
    filters,
    selectedDisputeId,
    selectedDispute,
    isQueueLoading,
    isInspectionLoading,
    isArbitrationSubmitting,
    queueError,
    loadQueue,
    inspectDispute,
    clearSelectedDispute,
    setStatusFilter,
    setSearchFilter,
    setPage,
    resolveDispute,
  } = useDisputes();

  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [arbitrationModalOpen, setArbitrationModalOpen] = useState(false);

  const handleInspectDispute = async (disputeId: string) => {
    setDrawerOpen(true);
    await inspectDispute(disputeId);
  };

  const isResolved = selectedDispute?.status === 'Resolved';

  const drawerActions: AdminDrawerAction[] | undefined = selectedDispute
    ? [
        {
          label: isResolved
            ? isVie
              ? 'Xem phân chia ký quỹ'
              : 'View Escrow Split'
            : isVie
              ? 'Thực hiện phân xử'
              : 'Execute Arbitration',
          tone: isResolved ? undefined : 'primary',
          onClick: () => setArbitrationModalOpen(true),
        },
      ]
    : undefined;

  return (
    <div className="wrap">
      <DisputeHeader
        isLoading={isQueueLoading}
        onRefresh={() => loadQueue()}
      />

      {queueError && (
        <div
          className="box soft"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            color: 'var(--red)',
            marginBottom: 14,
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertCircle className="w-4 h-4" />
            {queueError}
          </span>
          <button type="button" className="btn sm" onClick={() => loadQueue()}>
            <RefreshCw className="w-3.5 h-3.5" />
            {isVie ? 'Thử lại' : 'Retry'}
          </button>
        </div>
      )}

      <DisputeQueueTable
        items={items}
        meta={meta}
        selectedDisputeId={selectedDisputeId}
        isLoading={isQueueLoading}
        error={queueError}
        activeStatus={filters.status}
        searchQuery={filters.search}
        onStatusChange={setStatusFilter}
        onSearchChange={setSearchFilter}
        onInspect={handleInspectDispute}
        onPageChange={setPage}
      />

      <AdminDrawer
        open={drawerOpen}
        onClose={() => {
          setDrawerOpen(false);
          setArbitrationModalOpen(false);
          clearSelectedDispute();
        }}
        wide
        title={
          selectedDispute
            ? selectedDispute.commissionTitle
            : isVie
              ? 'Hồ sơ phân xử'
              : 'Arbitration dossier'
        }
        subtitle={selectedDispute ? `#DSP-${selectedDispute.disputeId.substring(0, 8).toUpperCase()}` : undefined}
        badge={
          selectedDispute ? (
            <StatusBadge
              label={
                selectedDispute.status === 'Pending'
                  ? isVie
                    ? 'Cần xử lý'
                    : 'Pending Action'
                  : selectedDispute.status === 'UnderReview'
                    ? isVie
                      ? 'Đang xem xét'
                      : 'Under Review'
                    : isVie
                      ? 'Đã phân xử'
                      : 'Resolved'
              }
              tone={
                selectedDispute.status === 'Pending'
                  ? 'o'
                  : selectedDispute.status === 'UnderReview'
                    ? 'b'
                    : 'g'
              }
            />
          ) : undefined
        }
        actions={drawerActions}
        closeLabel={isVie ? 'Đóng' : 'Close'}
      >
        <DisputeArbitrationSection
          dispute={selectedDispute}
          isLoading={isInspectionLoading}
        />
      </AdminDrawer>

      <DisputeSettlementModal
        open={arbitrationModalOpen}
        onClose={() => setArbitrationModalOpen(false)}
        dispute={selectedDispute}
        isSubmitting={isArbitrationSubmitting}
        onResolve={resolveDispute}
      />
    </div>
  );
}

export default DisputeArbitrationConsole;
