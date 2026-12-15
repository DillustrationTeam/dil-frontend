'use client';

import React, { useState } from 'react';
import { useModeration } from '@/features/admin/hooks/use-moderation';
import { useLanguage } from '@/context/language-context';
import { AdminDrawer } from '@/features/admin/components/shared/admin-drawer';
import {
  ModerationHeader,
  ModerationQueueTable,
  ModerationInspectionPanel,
} from './components';

export function ContentModerationConsole() {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const {
    items,
    meta,
    filters,
    selectedArtwork,
    isQueueLoading,
    isInspectionLoading,
    isDecisionSubmitting,
    queueError,
    loadQueue,
    inspectArtwork,
    clearSelectedArtwork,
    setStatusFilter,
    setSearchFilter,
    setPage,
    executeDecision,
    updateArtworkMetadata,
  } = useModeration();

  const [drawerOpen, setDrawerOpen] = useState(false);

  const handleInspect = (artworkId: string) => {
    void inspectArtwork(artworkId);
    setDrawerOpen(true);
  };

  return (
    <div className="wrap">
      <ModerationHeader
        pendingCount={meta.pendingCount}
        activeStatus={filters.status}
        searchQuery={filters.search}
        isLoading={isQueueLoading}
        onStatusChange={setStatusFilter}
        onSearchChange={setSearchFilter}
        onRefresh={() => void loadQueue()}
      />

      <ModerationQueueTable
        items={items}
        meta={meta}
        selectedArtworkId={selectedArtwork?.artworkId}
        isLoading={isQueueLoading}
        error={queueError}
        onInspect={handleInspect}
        onPageChange={setPage}
      />

      <AdminDrawer
        open={drawerOpen}
        onClose={() => {
          setDrawerOpen(false);
          clearSelectedArtwork();
        }}
        wide
        title={isVie ? 'Bảng kiểm tra tác phẩm' : 'Inspection console'}
        subtitle={selectedArtwork ? `${isVie ? 'Mục' : 'Item'} #${selectedArtwork.artworkId.substring(0, 8)}` : undefined}
      >
        <ModerationInspectionPanel
          artwork={selectedArtwork}
          isLoading={isInspectionLoading}
          isSubmitting={isDecisionSubmitting}
          onExecuteDecision={executeDecision}
          onUpdateMetadata={updateArtworkMetadata}
        />
      </AdminDrawer>
    </div>
  );
}

export default ContentModerationConsole;
