'use client';

import React, { useState } from 'react';
import { useModeration } from '@/features/admin/hooks/use-moderation';
import { useLanguage } from '@/context/language-context';
import { AdminDrawer, AdminDrawerAction } from '@/features/admin/components/shared/admin-drawer';
import { AdminModal } from '@/features/admin/components/shared/admin-modal';
import { StatusBadge, StatusTone } from '@/features/admin/components/shared/status-badge';
import { formatUniformDateTime } from '@/lib/date-utils';
import {
  ModerationHeader,
  ModerationQueueGrid,
  ModerationInspectionPanel,
} from './components';

const REJECT_REASON_PRESETS_VIE = ['Vi phạm bản quyền', 'Ảnh AI không khai báo', 'Nội dung không phù hợp', 'Spam'];
const REJECT_REASON_PRESETS_ENG = ['Copyright violation', 'Undeclared AI image', 'Inappropriate content', 'Spam'];

function formatShortId(id: string) {
  if (!id) return '#ART-0000';
  const parts = id.split('-');
  const lastPart = parts[parts.length - 1];
  return `#ART-${lastPart.substring(lastPart.length - 4).toUpperCase()}`;
}

function statusLabelTone(status: string, isVie: boolean): { label: string; tone: StatusTone } {
  const map: Record<string, { label: [string, string]; tone: StatusTone }> = {
    pending: { label: ['Chờ duyệt', 'Pending'], tone: 'o' },
    flagged: { label: ['Chờ duyệt', 'Pending'], tone: 'o' },
    approved: { label: ['Đã duyệt', 'Approved'], tone: 'g' },
    rejected: { label: ['Đã từ chối', 'Rejected'], tone: 'r' },
    hidden: { label: ['Đang ẩn', 'Hidden'], tone: 'n' },
  };
  const entry = map[status.toLowerCase()] ?? { label: [status, status] as [string, string], tone: 'n' as StatusTone };
  return { label: isVie ? entry.label[0] : entry.label[1], tone: entry.tone };
}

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
  const [rejectDialog, setRejectDialog] = useState<{ open: boolean; artworkId: string | null }>({
    open: false,
    artworkId: null,
  });
  const [rejectReason, setRejectReason] = useState('');

  const handleInspect = (artworkId: string) => {
    void inspectArtwork(artworkId);
    setDrawerOpen(true);
  };

  const handleApprove = (artworkId: string) => {
    void executeDecision(artworkId, 'approve');
  };

  const handleHide = (artworkId: string) => {
    void executeDecision(artworkId, 'hide');
  };

  const openRejectDialog = (artworkId: string) => {
    setRejectReason('');
    setRejectDialog({ open: true, artworkId });
  };

  const closeRejectDialog = () => setRejectDialog({ open: false, artworkId: null });

  const handleConfirmReject = async () => {
    if (!rejectDialog.artworkId || !rejectReason.trim()) return;
    const ok = await executeDecision(rejectDialog.artworkId, 'reject', rejectReason.trim());
    if (ok) closeRejectDialog();
  };

  const presets = isVie ? REJECT_REASON_PRESETS_VIE : REJECT_REASON_PRESETS_ENG;

  const status = selectedArtwork ? statusLabelTone(selectedArtwork.moderationStatus, isVie) : null;
  const isActionable = selectedArtwork
    ? ['pending', 'flagged'].includes(selectedArtwork.moderationStatus.toLowerCase())
    : false;
  const isHidden = selectedArtwork?.moderationStatus.toLowerCase() === 'hidden';

  const drawerActions: AdminDrawerAction[] | undefined = !selectedArtwork
    ? undefined
    : isActionable
      ? [
          { label: isVie ? 'Ẩn tạm thời' : 'Hide temporarily', onClick: () => handleHide(selectedArtwork.artworkId) },
          {
            label: isVie ? 'Gỡ bỏ' : 'Remove',
            tone: 'danger',
            onClick: () => openRejectDialog(selectedArtwork.artworkId),
          },
          {
            label: isVie ? 'Cho phép' : 'Approve',
            tone: 'primary',
            onClick: () => handleApprove(selectedArtwork.artworkId),
          },
        ]
      : isHidden
        ? [
            {
              label: isVie ? 'Cho phép hiển thị lại' : 'Show again',
              tone: 'primary',
              onClick: () => handleApprove(selectedArtwork.artworkId),
            },
          ]
        : undefined;

  return (
    <div className="wrap">
      <ModerationHeader isLoading={isQueueLoading} onRefresh={() => void loadQueue()} />

      <ModerationQueueGrid
        items={items}
        meta={meta}
        activeStatus={filters.status}
        searchQuery={filters.search}
        isLoading={isQueueLoading}
        onStatusChange={setStatusFilter}
        onSearchChange={setSearchFilter}
        onPageChange={setPage}
        onInspect={handleInspect}
        onApprove={handleApprove}
        onReject={openRejectDialog}
      />

      <AdminDrawer
        open={drawerOpen}
        onClose={() => {
          setDrawerOpen(false);
          clearSelectedArtwork();
        }}
        wide
        title={selectedArtwork?.title ?? ''}
        subtitle={
          selectedArtwork
            ? `${formatShortId(selectedArtwork.artworkId)} · ${selectedArtwork.creatorName} · ${formatUniformDateTime(selectedArtwork.createdAt)}`
            : undefined
        }
        badge={status ? <StatusBadge label={status.label} tone={status.tone} /> : undefined}
        actions={drawerActions}
      >
        <ModerationInspectionPanel
          artwork={selectedArtwork}
          isLoading={isInspectionLoading}
          isSubmitting={isDecisionSubmitting}
          onApprove={handleApprove}
          onRequestReject={openRejectDialog}
          onUpdateMetadata={updateArtworkMetadata}
        />
      </AdminDrawer>

      <AdminModal
        open={rejectDialog.open}
        onClose={closeRejectDialog}
        title={isVie ? 'Gỡ bỏ tác phẩm' : 'Remove artwork'}
        description={isVie ? 'Lý do sẽ được gửi cho người đăng tác phẩm.' : 'This reason will be sent to the uploader.'}
        confirmLabel={isVie ? 'Gỡ bỏ' : 'Remove'}
        confirmTone="dangerfill"
        confirmDisabled={!rejectReason.trim()}
        confirmLoading={isDecisionSubmitting}
        onConfirm={() => void handleConfirmReject()}
      >
        <div className="form">
          <div className="field">
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {presets.map((preset) => (
                <button key={preset} type="button" className="btn sm" onClick={() => setRejectReason(preset)}>
                  {preset}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <label>{isVie ? 'Lý do gửi người đăng' : 'Reason sent to the uploader'}</label>
            <textarea
              className="inp"
              rows={3}
              maxLength={300}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder={isVie ? 'Mô tả lý do gỡ bỏ tác phẩm...' : 'Describe why this artwork is being removed...'}
            />
          </div>
        </div>
      </AdminModal>
    </div>
  );
}

export default ContentModerationConsole;
