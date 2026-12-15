'use client';

import React, { useState } from 'react';
import { useDisputes } from '@/features/admin/hooks/use-disputes';
import { AdminDrawer } from '@/features/admin/components/shared/admin-drawer';
import {
  DisputeHeader,
  DisputeQueueTable,
  DisputeArbitrationSection,
} from './components';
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

  const [drawerOpen, setDrawerOpen] = useState(false);

  const handleInspectDispute = async (disputeId: string) => {
    setDrawerOpen(true);
    await inspectDispute(disputeId);
  };

  return (
    <div className="wrap">
      <DisputeHeader
        pendingCount={meta.pendingCount}
        underReviewCount={meta.underReviewCount}
        resolvedCount={meta.resolvedCount}
        totalLockedEscrow={meta.totalLockedEscrow}
        activeStatus={filters.status}
        searchQuery={filters.search}
        isLoading={isQueueLoading}
        onStatusChange={setStatusFilter}
        onSearchChange={setSearchFilter}
        onRefresh={() => loadQueue()}
      />

      {queueError && (
        <div className="box soft" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--red)' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertCircle className="w-4 h-4" />
            {queueError}
          </span>
          <button type="button" className="btn sm" onClick={() => loadQueue()}>
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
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
        onStatusChange={setStatusFilter}
        onInspect={handleInspectDispute}
        onPageChange={setPage}
      />

      <AdminDrawer
        open={drawerOpen}
        onClose={() => {
          setDrawerOpen(false);
          clearSelectedDispute();
        }}
        wide
        title={selectedDispute ? selectedDispute.commissionTitle : 'Arbitration dossier'}
        subtitle={selectedDispute ? `#DSP-${selectedDispute.disputeId.substring(0, 8).toUpperCase()}` : undefined}
      >
        <DisputeArbitrationSection
          dispute={selectedDispute}
          isLoading={isInspectionLoading}
          isSubmitting={isArbitrationSubmitting}
          onResolve={resolveDispute}
        />
      </AdminDrawer>
    </div>
  );
}
