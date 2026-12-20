'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { addonService, type CommissionAddon } from '@/services/addon.service';
import type { Milestone } from '@/types/commission.types';

export interface WorkroomStickyNoteActions {
  openCreateModal: () => void;
  toggleAllCollapse: () => void;
  resetNotes: () => void;
}

export interface WorkroomStickyNoteSummary {
  total: number;
  done: number;
  allCollapsed: boolean;
}

export interface StickyNoteItem {
  id: string;
  milestoneId?: string;
  type: 'revision' | 'addon' | 'custom';
  title: string;
  subtitle?: string;
  isDone: boolean;
  leftPct: number;
  topPct: number;
  isCollapsed?: boolean;
  createdAt: string;
  autoSourceKey?: string;
}

interface WorkroomStickyNotesProps {
  commissionId: string;
  displayedMilestone?: Milestone | null;
  isCreator: boolean;
  containerRef: React.RefObject<HTMLDivElement | null>;
  onOpenApprovalModal?: () => void;
  externalVisible?: boolean;
  onSummaryChange?: (summary: WorkroomStickyNoteSummary) => void;
  actionsRef?: React.MutableRefObject<WorkroomStickyNoteActions | null>;
}

const storageKeyFor = (commissionId: string) => `workroom_notes_v1_${commissionId}`;

function clampPct(value: number, min = 4, max = 76): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function normalizeNoteItem(raw: unknown, idx: number): StickyNoteItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  const title = String(rec.title ?? rec.label ?? rec.text ?? '').trim();
  const subtitleRaw = rec.subtitle ?? rec.description ?? rec.content ?? rec.body;
  const subtitle = typeof subtitleRaw === 'string' && subtitleRaw.trim() ? subtitleRaw.trim() : undefined;
  if (!title && !subtitle) return null;

  const rawType = rec.type ?? rec.kind;
  const type: StickyNoteItem['type'] =
    rawType === 'revision' || rawType === 'addon' || rawType === 'custom'
      ? rawType
      : 'custom';

  const rawLeft = Number(rec.leftPct ?? rec.xPct ?? rec.x ?? 16 + ((idx * 18) % 52));
  const rawTop = Number(rec.topPct ?? rec.yPct ?? rec.y ?? 15 + ((idx * 16) % 50));

  return {
    id: String(rec.id || `note-${idx}-${Date.now()}`),
    milestoneId: typeof rec.milestoneId === 'string' ? rec.milestoneId : undefined,
    type,
    title: title || 'Ghi chú',
    subtitle,
    isDone: Boolean(rec.isDone ?? rec.done ?? rec.completed ?? false),
    leftPct: clampPct(rawLeft > 90 ? 12 + ((idx * 16) % 52) : rawLeft),
    topPct: clampPct(rawTop > 90 ? 14 + ((idx * 16) % 50) : rawTop),
    isCollapsed: Boolean(rec.isCollapsed ?? rec.collapsed ?? false),
    createdAt: typeof rec.createdAt === 'string' ? rec.createdAt : new Date().toISOString(),
    autoSourceKey:
      typeof rec.autoSourceKey === 'string'
        ? rec.autoSourceKey
        : typeof rec.sourceKey === 'string'
          ? rec.sourceKey
          : undefined,
  };
}

function loadNotesFromStorage(commissionId: string): StickyNoteItem[] {
  if (typeof window === 'undefined' || !commissionId) return [];
  try {
    const raw = window.localStorage.getItem(storageKeyFor(commissionId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item, idx) => normalizeNoteItem(item, idx))
      .filter((item): item is StickyNoteItem => item !== null);
  } catch {
    return [];
  }
}

export const WorkroomStickyNotes: React.FC<WorkroomStickyNotesProps> = ({
  commissionId,
  displayedMilestone,
  isCreator,
  containerRef,
  onOpenApprovalModal,
  externalVisible,
  onSummaryChange,
  actionsRef,
}) => {
  const [notes, setNotes] = useState<StickyNoteItem[]>([]);
  const [allNotesVisible, setAllNotesVisible] = useState(true);
  const [noteModal, setNoteModal] = useState<{
    mode: 'create' | 'edit';
    noteId?: string;
    title: string;
    subtitle: string;
  } | null>(null);
  const [noteModalError, setNoteModalError] = useState('');

  const dragStartRef = useRef<{
    noteId: string;
    startClientX: number;
    startClientY: number;
    origLeftPct: number;
    origTopPct: number;
    moved: boolean;
  } | null>(null);

  const visible = externalVisible ?? allNotesVisible;

  const saveNotesToStorage = useCallback(
    (items: StickyNoteItem[]) => {
      if (typeof window === 'undefined' || !commissionId) return;
      try {
        window.localStorage.setItem(storageKeyFor(commissionId), JSON.stringify(items));
      } catch {
        // Ignore storage quota errors
      }
    },
    [commissionId],
  );

  // Sync / auto-seed notes from current milestone (RevisionRequested) and backend addons
  useEffect(() => {
    let isCancelled = false;

    const syncNotes = async () => {
      const existing = loadNotesFromStorage(commissionId);
      const updated = [...existing];
      let changed = false;

      if (
        displayedMilestone &&
        displayedMilestone.status === 'RevisionRequested' &&
        displayedMilestone.revisionFeedback
      ) {
        const revKey = `rev_${displayedMilestone.id}_${displayedMilestone.revisionCount ?? 0}`;
        const hasNote = updated.some((n) => n.autoSourceKey === revKey);
        if (!hasNote) {
          updated.push({
            id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            milestoneId: displayedMilestone.id,
            type: 'revision',
            title: `Sửa mốc #${displayedMilestone.sequence}`,
            subtitle: displayedMilestone.revisionFeedback,
            isDone: false,
            leftPct: 38,
            topPct: 18,
            isCollapsed: false,
            createdAt: new Date().toISOString(),
            autoSourceKey: revKey,
          });
          changed = true;
        }
      }

      try {
        const addonList: CommissionAddon[] = await addonService.list(commissionId);
        if (!isCancelled && addonList && addonList.length > 0) {
          const activeAddons = addonList.filter(
            (a) => a.status === 'Accepted' || a.status === 'Proposed',
          );

          activeAddons.forEach((addon, idx) => {
            const addonKey = `addon_${addon.id}`;
            const hasNote = updated.some((n) => n.autoSourceKey === addonKey);
            if (!hasNote) {
              updated.push({
                id: `addon-${Date.now()}-${idx}`,
                milestoneId: displayedMilestone?.id,
                type: 'addon',
                title: addon.title,
                subtitle: addon.extendDays
                  ? `+${addon.extendDays} ngày gia hạn`
                  : 'Gói phát sinh',
                isDone: false,
                leftPct: clampPct(16 + (idx % 2) * 5),
                topPct: clampPct(15 + idx * 22),
                isCollapsed: false,
                createdAt: new Date().toISOString(),
                autoSourceKey: addonKey,
              });
              changed = true;
            }
          });
        }
      } catch {
        // Ignore addon fetch failure when seeding notes
      }

      if (!isCancelled) {
        if (changed) {
          saveNotesToStorage(updated);
        }
        setNotes(updated);
      }
    };

    void syncNotes();

    return () => {
      isCancelled = true;
    };
  }, [commissionId, displayedMilestone, saveNotesToStorage]);

  const currentMilestoneNotes = useMemo(
    () =>
      notes.filter((n) => {
        if (!displayedMilestone) return true;
        return !n.milestoneId || n.milestoneId === displayedMilestone.id;
      }),
    [displayedMilestone, notes],
  );

  const summary = useMemo<WorkroomStickyNoteSummary>(() => {
    const total = currentMilestoneNotes.length;
    const done = currentMilestoneNotes.filter((n) => n.isDone).length;
    const allCollapsed = total > 0 && currentMilestoneNotes.every((n) => Boolean(n.isCollapsed));
    return { total, done, allCollapsed };
  }, [currentMilestoneNotes]);

  useEffect(() => {
    onSummaryChange?.(summary);
  }, [onSummaryChange, summary]);

  const openCreateModal = useCallback(() => {
    if (!isCreator) return;
    setNoteModalError('');
    setNoteModal({ mode: 'create', title: '', subtitle: '' });
  }, [isCreator]);

  const openEditModal = (note: StickyNoteItem) => {
    if (!isCreator || note.type !== 'custom') return;
    setNoteModalError('');
    setNoteModal({
      mode: 'edit',
      noteId: note.id,
      title: note.title,
      subtitle: note.subtitle || '',
    });
  };

  const toggleAllCollapse = useCallback(() => {
    setNotes((prev) => {
      const scoped = prev.filter(
        (n) => !displayedMilestone || !n.milestoneId || n.milestoneId === displayedMilestone.id,
      );
      if (scoped.length === 0) return prev;
      const shouldCollapse = !scoped.every((n) => Boolean(n.isCollapsed));
      const next = prev.map((n) => {
        if (!displayedMilestone || !n.milestoneId || n.milestoneId === displayedMilestone.id) {
          return { ...n, isCollapsed: shouldCollapse };
        }
        return n;
      });
      saveNotesToStorage(next);
      return next;
    });
  }, [displayedMilestone, saveNotesToStorage]);

  // Reset positions of existing notes (Creator only — never deletes saved notes)
  const resetNotes = useCallback(() => {
    if (!isCreator) return;
    setNotes((prev) => {
      let scopedIdx = 0;
      const next = prev.map((n) => {
        if (!displayedMilestone || !n.milestoneId || n.milestoneId === displayedMilestone.id) {
          const leftPct = 15 + (scopedIdx % 2) * 35;
          const topPct = clampPct(15 + Math.floor(scopedIdx / 2) * 25);
          scopedIdx += 1;
          return { ...n, isCollapsed: false, leftPct, topPct };
        }
        return n;
      });
      saveNotesToStorage(next);
      return next;
    });
  }, [displayedMilestone, isCreator, saveNotesToStorage]);

  useEffect(() => {
    if (!actionsRef) return;
    actionsRef.current = {
      openCreateModal,
      toggleAllCollapse,
      resetNotes,
    };
    return () => {
      actionsRef.current = null;
    };
  }, [actionsRef, openCreateModal, resetNotes, toggleAllCollapse]);

  const handleSaveNoteModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteModal || !isCreator) return;
    const trimmedTitle = noteModal.title.trim();
    if (!trimmedTitle) {
      setNoteModalError('Vui lòng nhập tiêu đề ghi chú.');
      return;
    }
    const trimmedSubtitle = noteModal.subtitle.trim();

    if (noteModal.mode === 'create') {
      const created: StickyNoteItem = {
        id: `manual-${Date.now()}`,
        milestoneId: displayedMilestone?.id,
        type: 'custom',
        title: trimmedTitle,
        subtitle: trimmedSubtitle || undefined,
        isDone: false,
        leftPct: 18,
        topPct: 55,
        isCollapsed: false,
        createdAt: new Date().toISOString(),
      };
      setNotes((prev) => {
        const next = [...prev, created];
        saveNotesToStorage(next);
        return next;
      });
    } else if (noteModal.noteId) {
      setNotes((prev) => {
        const next = prev.map((n) =>
          n.id === noteModal.noteId
            ? { ...n, title: trimmedTitle, subtitle: trimmedSubtitle || undefined }
            : n,
        );
        saveNotesToStorage(next);
        return next;
      });
    }

    setNoteModal(null);
    setNoteModalError('');
  };

  const toggleNoteDone = (id: string) => {
    if (!isCreator) return;
    setNotes((prev) => {
      const next = prev.map((n) => (n.id === id ? { ...n, isDone: !n.isDone } : n));
      saveNotesToStorage(next);
      return next;
    });
  };

  const toggleNoteCollapse = (id: string) => {
    setNotes((prev) => {
      const next = prev.map((n) => (n.id === id ? { ...n, isCollapsed: !n.isCollapsed } : n));
      saveNotesToStorage(next);
      return next;
    });
  };

  const deleteNote = (id: string) => {
    if (!isCreator) return;
    setNotes((prev) => {
      const next = prev.filter((n) => n.id !== id);
      saveNotesToStorage(next);
      return next;
    });
  };

  const handlePointerDown = (e: React.PointerEvent, note: StickyNoteItem) => {
    const target = e.target as HTMLElement;
    if (target.closest('input') || target.closest('button')) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragStartRef.current = {
      noteId: note.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origLeftPct: note.leftPct,
      origTopPct: note.topPct,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const drag = dragStartRef.current;
    const container = containerRef.current;
    if (!drag || !container) return;
    const rect = container.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      drag.moved = true;
    }

    const nextLeft = clampPct(drag.origLeftPct + (dx / rect.width) * 100, 2, 74);
    const nextTop = clampPct(drag.origTopPct + (dy / rect.height) * 100, 4, 76);

    setNotes((prev) =>
      prev.map((n) =>
        n.id === drag.noteId ? { ...n, leftPct: nextLeft, topPct: nextTop } : n,
      ),
    );
  };

  const handlePointerUp = () => {
    const drag = dragStartRef.current;
    dragStartRef.current = null;
    if (drag?.moved) {
      setNotes((prev) => {
        saveNotesToStorage(prev);
        return prev;
      });
    }
  };

  const modalPortal =
    noteModal && isCreator && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="artora-wr fixed inset-0 z-[80] flex items-center justify-center p-4"
            style={{ background: 'rgba(11, 13, 18, 0.45)', backdropFilter: 'blur(4px)' }}
            onClick={() => setNoteModal(null)}
          >
            <div
              className="w-full max-w-md rounded-lg border bg-white shadow-2xl overflow-hidden"
              style={{ borderColor: '#E7E9EE' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '13px 16px',
                  borderBottom: '1px solid #E7E9EE',
                  background: '#F9FAFB',
                }}
              >
                <b style={{ fontSize: 14, color: '#0B0D12' }}>
                  {noteModal.mode === 'edit' ? 'Chỉnh sửa ghi chú WIP' : 'Thêm ghi chú ghim lên WIP'}
                </b>
                <button
                  type="button"
                  className="iconbtn"
                  onClick={() => setNoteModal(null)}
                  aria-label="Đóng"
                >
                  <X className="ico sm" />
                </button>
              </div>

              <form
                onSubmit={handleSaveNoteModal}
                style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 11 }}
              >
                <label
                  style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12.5, fontWeight: 600 }}
                >
                  <span>Tiêu đề ghi chú *</span>
                  <input
                    type="text"
                    autoFocus
                    maxLength={120}
                    value={noteModal.title}
                    onChange={(e) => {
                      setNoteModal({ ...noteModal, title: e.target.value });
                      if (noteModalError) setNoteModalError('');
                    }}
                    placeholder="Ví dụ: Điều chỉnh ánh sáng vùng tóc bên phải"
                    style={{
                      height: 36,
                      padding: '0 11px',
                      borderRadius: 9,
                      border: '1px solid #E7E9EE',
                      fontSize: 13,
                      fontWeight: 400,
                    }}
                  />
                </label>

                <label
                  style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12.5, fontWeight: 600 }}
                >
                  <span>Chi tiết (không bắt buộc)</span>
                  <textarea
                    rows={3}
                    maxLength={400}
                    value={noteModal.subtitle}
                    onChange={(e) => setNoteModal({ ...noteModal, subtitle: e.target.value })}
                    placeholder="Ghi rõ điểm cần kiểm tra hoặc giữ lại khi vẽ..."
                    style={{
                      padding: '8px 11px',
                      borderRadius: 9,
                      border: '1px solid #E7E9EE',
                      fontSize: 13,
                      fontWeight: 400,
                      resize: 'vertical',
                    }}
                  />
                </label>

                {noteModalError && (
                  <p style={{ margin: 0, fontSize: 12, color: 'var(--red-ink)' }}>
                    {noteModalError}
                  </p>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, paddingTop: 4 }}>
                  <button type="button" className="btn sm" onClick={() => setNoteModal(null)}>
                    Hủy
                  </button>
                  <button type="submit" className="btn sm primary">
                    {noteModal.mode === 'edit' ? 'Lưu thay đổi' : 'Ghim ghi chú'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      {externalVisible === undefined && (
        <div
          style={{
            position: 'absolute',
            top: 10,
            right: 12,
            zIndex: 24,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            background: 'rgba(255,255,255,0.92)',
            border: '1px solid var(--line)',
            borderRadius: 9,
            padding: 4,
            boxShadow: 'var(--shadow)',
          }}
        >
          {isCreator && (
            <button type="button" className="stage-btn" onClick={openCreateModal}>
              <Plus className="ico xs" /> Ghi chú
            </button>
          )}
          <button
            type="button"
            className="stage-btn"
            onClick={() => setAllNotesVisible((v) => !v)}
          >
            {visible ? <Eye className="ico xs" /> : <EyeOff className="ico xs" />}
            <span>{currentMilestoneNotes.length}</span>
          </button>
          {currentMilestoneNotes.length > 0 && (
            <>
              <button
                type="button"
                className="stage-btn"
                onClick={toggleAllCollapse}
                title="Thu gọn / mở ghi chú"
              >
                {summary.allCollapsed ? (
                  <Maximize2 className="ico xs" />
                ) : (
                  <Minimize2 className="ico xs" />
                )}
              </button>
              {isCreator && (
                <button
                  type="button"
                  className="stage-btn"
                  onClick={resetNotes}
                  title="Đặt lại vị trí ghi chú"
                >
                  <RotateCcw className="ico xs" />
                </button>
              )}
            </>
          )}
        </div>
      )}

      {visible &&
        currentMilestoneNotes.map((note, idx) => (
          <div
            key={note.id}
            style={{
              position: 'absolute',
              left: `${note.leftPct}%`,
              top: `${note.topPct}%`,
              zIndex: 20,
              cursor: 'grab',
            }}
            onPointerDown={(e) => handlePointerDown(e, note)}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
          >
            {note.isCollapsed ? (
              <button
                type="button"
                className={`note-pin-btn ${note.type === 'revision' ? 'revision' : ''}`}
                title={`${note.title}${note.subtitle ? ` — ${note.subtitle}` : ''}`}
                onClick={() => toggleNoteCollapse(note.id)}
              >
                {idx + 1}
              </button>
            ) : (
              <div
                className={`sticky-note ${note.type === 'revision' ? 'revision' : ''} ${
                  note.type === 'addon' ? 'addon' : ''
                } ${note.isDone ? 'done' : ''}`}
              >
                <div className="note-head">
                  <span className="note-num">{note.isDone ? '✓' : idx + 1}</span>
                  <span className="note-tag">
                    {note.type === 'revision'
                      ? 'Sửa đổi'
                      : note.type === 'addon'
                        ? 'Phụ phí'
                        : 'Ghi chú'}
                  </span>
                  <button
                    type="button"
                    className="note-mini-btn"
                    onClick={() => toggleNoteCollapse(note.id)}
                    title="Thu gọn thành ghim"
                  >
                    <Minimize2 className="ico xs" />
                  </button>
                  {isCreator && note.type === 'custom' && (
                    <button
                      type="button"
                      className="note-mini-btn"
                      onClick={() => openEditModal(note)}
                      title="Sửa ghi chú"
                    >
                      <Pencil className="ico xs" />
                    </button>
                  )}
                  {isCreator && (
                    <button
                      type="button"
                      className="note-mini-btn"
                      onClick={() => deleteNote(note.id)}
                      title="Xóa ghi chú"
                    >
                      <Trash2 className="ico xs" />
                    </button>
                  )}
                </div>

                <p className="note-title">{note.title}</p>
                {note.subtitle && <p className="note-desc">{note.subtitle}</p>}

                {(isCreator || (note.type === 'revision' && onOpenApprovalModal)) && (
                  <div className="note-actions">
                    {isCreator ? (
                      <button
                        type="button"
                        className="note-check"
                        onClick={() => toggleNoteDone(note.id)}
                      >
                        <Check className="ico xs" />
                        {note.isDone ? 'Đã xong' : 'Đánh dấu xong'}
                      </button>
                    ) : (
                      <span />
                    )}

                    {note.type === 'revision' && onOpenApprovalModal && (
                      <button
                        type="button"
                        className="msg-link-btn"
                        onClick={onOpenApprovalModal}
                      >
                        Mở duyệt
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}

      {modalPortal}
    </>
  );
};
