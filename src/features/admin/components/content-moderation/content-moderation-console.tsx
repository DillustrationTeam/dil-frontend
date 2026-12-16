'use client';

import React, { useEffect, useState } from 'react';
import { useModeration } from '@/features/admin/hooks/use-moderation';
import { adminModerationService } from '@/features/admin/services/moderation.service';
import type { ModerationStatus } from '@/features/admin/types/moderation.types';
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
  const [statusCounts, setStatusCounts] = useState<Partial<Record<ModerationStatus, number>>>({});

  useEffect(() => {
    let ignore = false;
    const statuses: ModerationStatus[] = ['Pending', 'Flagged', 'Approved', 'Rejected', 'Hidden', 'All'];
    Promise.all(
      statuses.map((status) =>
        adminModerationService
          .getModerationQueue({ status, search: filters.search, page: 1, pageSize: 1 })
          .then((res) => [status, res.meta.totalCount] as const)
          .catch(() => [status, undefined] as const),
      ),
    ).then((entries) => {
      if (ignore) return;
      const next: Partial<Record<ModerationStatus, number>> = {};
      for (const [status, count] of entries) {
        if (count !== undefined) next[status] = count;
      }
      setStatusCounts(next);
    });
    return () => {
      ignore = true;
    };
  }, [filters.search, meta.totalCount, meta.pendingCount]);
  const [moderationDialog, setModerationDialog] = useState<{
    open: boolean;
    artworkId: string | null;
    action: 'approve' | 'hide' | 'reject';
  }>({
    open: false,
    artworkId: null,
    action: 'approve',
  });
  const [moderationNote, setModerationNote] = useState('');

  const handleInspect = (artworkId: string) => {
    void inspectArtwork(artworkId);
    setDrawerOpen(true);
  };

  const handleApprove = (artworkId: string) => {
    void executeDecision(artworkId, 'approve');
  };

  const openModerationDialog = (artworkId: string, action: 'approve' | 'hide' | 'reject' = 'approve') => {
    setModerationNote('');
    setModerationDialog({ open: true, artworkId, action });
  };

  const closeModerationDialog = () =>
    setModerationDialog({ open: false, artworkId: null, action: 'approve' });

  const handleConfirmModeration = async () => {
    if (!moderationDialog.artworkId) return;
    if (moderationDialog.action === 'reject' && !moderationNote.trim()) return;
    const ok = await executeDecision(
      moderationDialog.artworkId,
      moderationDialog.action,
      moderationNote.trim() || undefined,
    );
    if (ok) closeModerationDialog();
  };

  const presets = isVie ? REJECT_REASON_PRESETS_VIE : REJECT_REASON_PRESETS_ENG;

  const status = selectedArtwork ? statusLabelTone(selectedArtwork.moderationStatus, isVie) : null;

  const drawerActions: AdminDrawerAction[] | undefined = selectedArtwork
    ? [
        {
          label: isVie ? 'Thực hiện kiểm duyệt' : 'Execute Moderation',
          tone: 'primary',
          onClick: () => openModerationDialog(selectedArtwork.artworkId, 'approve'),
        },
      ]
    : undefined;

  return (
    <div className="wrap">
      <ModerationHeader isLoading={isQueueLoading} onRefresh={() => void loadQueue()} />

      <ModerationQueueGrid
        items={items}
        meta={meta}
        statusCounts={statusCounts}
        activeStatus={filters.status}
        searchQuery={filters.search}
        isLoading={isQueueLoading}
        onStatusChange={setStatusFilter}
        onSearchChange={setSearchFilter}
        onPageChange={setPage}
        onInspect={handleInspect}
        onApprove={(id) => openModerationDialog(id, 'approve')}
        onHide={(id) => openModerationDialog(id, 'hide')}
        onReject={(id) => openModerationDialog(id, 'reject')}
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
          onApprove={(id) => openModerationDialog(id, 'approve')}
          onRequestHide={(id) => openModerationDialog(id, 'hide')}
          onRequestReject={(id) => openModerationDialog(id, 'reject')}
          onUpdateMetadata={updateArtworkMetadata}
        />
      </AdminDrawer>

      <AdminModal
        open={moderationDialog.open}
        onClose={closeModerationDialog}
        title={isVie ? 'Thực hiện kiểm duyệt' : 'Execute Moderation'}
        description={
          isVie
            ? 'Chọn hành động xử lý và ghi chú kiểm duyệt cho tác phẩm.'
            : 'Select a moderation action and audit note for this artwork.'
        }
        confirmLabel={isVie ? 'Thực hiện quyết định kiểm duyệt' : 'Execute Moderation Decision'}
        cancelLabel={isVie ? 'Hủy' : 'Cancel'}
        loadingLabel={isVie ? 'Đang xử lý…' : 'Processing…'}
        confirmTone={moderationDialog.action === 'reject' ? 'dangerfill' : 'primary'}
        confirmDisabled={moderationDialog.action === 'reject' && !moderationNote.trim()}
        confirmLoading={isDecisionSubmitting}
        onConfirm={() => void handleConfirmModeration()}
      >
        <div className="form">
          <div className="field">
            <label>{isVie ? 'Chọn hành động kiểm duyệt' : 'Select Moderation Action'}</label>
            <select
              className="inp"
              value={moderationDialog.action}
              onChange={(e) =>
                setModerationDialog((prev) => ({
                  ...prev,
                  action: e.target.value as 'approve' | 'hide' | 'reject',
                }))
              }
            >
              <option value="approve">
                {isVie ? '✓ Cho phép & Công khai lên sàn' : '✓ Approve & Publish to Public Feed'}
              </option>
              <option value="hide">{isVie ? 'Ẩn tạm thời' : 'Hide temporarily'}</option>
              <option value="reject">{isVie ? '✕ Gỡ bỏ tác phẩm' : '✕ Remove / Reject Artwork'}</option>
            </select>
          </div>

          <div className="box soft" style={{ fontSize: 13 }}>
            {moderationDialog.action === 'approve'
              ? isVie
                ? 'Tác phẩm sẽ được duyệt ngay và hiển thị trên trang khám phá cũng như hồ sơ họa sĩ.'
                : 'Artwork will be approved immediately and shown in marketplace discovery and artist profile.'
              : moderationDialog.action === 'hide'
                ? isVie
                  ? 'Tác phẩm sẽ bị ẩn tạm thời khỏi công khai trong khi chờ xử lý thêm.'
                  : 'Artwork will be temporarily hidden from public discovery pending further review.'
                : isVie
                  ? 'Tác phẩm sẽ bị gỡ khỏi hệ thống và lý do sẽ được gửi cho người đăng.'
                  : 'Artwork will be removed and the reason below will be sent to the uploader.'}
          </div>

          {moderationDialog.action === 'reject' ? (
            <div className="field">
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {presets.map((preset) => (
                  <button key={preset} type="button" className="btn sm" onClick={() => setModerationNote(preset)}>
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="field">
            <label>
              {moderationDialog.action === 'reject'
                ? isVie
                  ? 'Lý do gửi người đăng (bắt buộc)'
                  : 'Reason sent to uploader (required)'
                : isVie
                  ? 'Ghi chú kiểm duyệt nội bộ'
                  : 'Internal Moderation Audit Note'}
            </label>
            <textarea
              className="inp"
              rows={3}
              maxLength={300}
              value={moderationNote}
              onChange={(e) => setModerationNote(e.target.value)}
              placeholder={
                moderationDialog.action === 'reject'
                  ? isVie
                    ? 'Mô tả lý do gỡ bỏ tác phẩm...'
                    : 'Describe why this artwork is being removed...'
                  : isVie
                    ? 'VD: Đã kiểm tra, nội dung đạt tiêu chuẩn cộng đồng...'
                    : 'e.g. Verified image content meets community standards...'
              }
            />
          </div>
        </div>
      </AdminModal>
    </div>
  );
}

export default ContentModerationConsole;
