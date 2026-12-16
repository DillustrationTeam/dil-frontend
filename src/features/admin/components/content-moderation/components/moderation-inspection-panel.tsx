'use client';

import React, { useEffect, useState } from 'react';
import { Loader2, Plus, Save, ShieldCheck, Tags, X } from 'lucide-react';
import {
  categoriesService,
  type CategoryDto,
} from '@/features/marketplace/services/categories.service';
import { ArtworkInspectionDetailDto } from '@/features/admin/types/moderation.types';
import { useLanguage } from '@/context/language-context';
import { ArtworkScanPanel, formatScanError } from '@/features/artwork-ai/components/artwork-scan-panel';
import { ArtworkPreviewCard } from './artwork-preview-card';
import { AiScanMetricsCard } from './ai-scan-metrics-card';
import { ArtworkDuplicateCheckCard } from './artwork-duplicate-check-card';

interface ModerationInspectionPanelProps {
  artwork: ArtworkInspectionDetailDto | null;
  isLoading: boolean;
  isSubmitting: boolean;
  onApprove: (artworkId: string) => void;
  onRequestHide?: (artworkId: string) => void;
  onRequestReject: (artworkId: string) => void;
  onUpdateMetadata?: (
    artworkId: string,
    payload: { categoryId?: string | null; tags?: string[] }
  ) => Promise<boolean>;
}

function ModerationMetadataEditor({
  artwork,
  categories,
  onSave,
}: {
  artwork: ArtworkInspectionDetailDto;
  categories: CategoryDto[];
  onSave: (artworkId: string, payload: { categoryId?: string | null; tags?: string[] }) => Promise<boolean>;
}) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [categoryId, setCategoryId] = useState<string>(artwork.categoryId ?? '');
  const [tags, setTags] = useState<string[]>(() => artwork.tags.map((t) => t.name));
  const [tagInput, setTagInput] = useState('');
  const [saving, setSaving] = useState(false);

  const handleAddTag = () => {
    const cleaned = tagInput.trim().replace(/^#+/, '');
    if (!cleaned || cleaned.length > 50 || tags.length >= 10) return;
    if (!tags.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
      setTags((prev) => [...prev, cleaned]);
    }
    setTagInput('');
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(artwork.artworkId, { categoryId: categoryId || null, tags });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="box soft" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: 13 }}>
          <Tags className="w-3.5 h-3.5" />
          {isVie ? 'Phân loại danh mục & tag con' : 'Category & sub-tags'}
        </span>
        <button type="button" className="btn sm" disabled={saving} onClick={() => void handleSave()}>
          <Save className="w-3 h-3" />
          {saving ? (isVie ? 'Đang lưu...' : 'Saving...') : isVie ? 'Lưu phân loại' : 'Save'}
        </button>
      </div>

      <label className="field" style={{ gap: 4 }}>
        <span style={{ fontSize: 12 }}>{isVie ? 'Danh mục lớn' : 'Category'}</span>
        <select className="inp" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">{isVie ? '-- Chưa chọn danh mục --' : '-- Select a category --'}</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.name}
            </option>
          ))}
        </select>
      </label>

      <div>
        <span className="muted" style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>
          {isVie ? `Tag con (${tags.length}/10)` : `Sub-tags (${tags.length}/10)`}
        </span>
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            className="inp"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddTag();
              }
            }}
            placeholder={isVie ? 'Thêm tag mới...' : 'Add new tag...'}
          />
          <button type="button" className="btn" aria-label={isVie ? 'Thêm tag' : 'Add tag'} onClick={handleAddTag}>
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
        {tags.length > 0 ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
            {tags.map((tag) => (
              <span key={tag} className="tag" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                #{tag}
                <button
                  type="button"
                  onClick={() => setTags((prev) => prev.filter((item) => item !== tag))}
                  aria-label={isVie ? `Xóa tag ${tag}` : `Remove tag ${tag}`}
                  style={{ display: 'inline-flex' }}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** Picks the AI confidence field matching the flag reason; richer than the queue card's single safeScore. */
function sourceLabel(artwork: ArtworkInspectionDetailDto, isVie: boolean): string {
  const reason = (artwork.flagReason || '').toLowerCase();
  const pct = (v: number) => Math.round(v * 100);
  if ((reason.includes('ai') || reason.includes('generat')) && artwork.aiDetectionScore != null) {
    return isVie ? `AI · độ tin cậy ${pct(artwork.aiDetectionScore)}%` : `AI · ${pct(artwork.aiDetectionScore)}% confidence`;
  }
  if ((reason.includes('18+') || reason.includes('nsfw') || reason.includes('người lớn')) && artwork.adultScore != null) {
    return isVie ? `AI · độ tin cậy ${pct(artwork.adultScore)}%` : `AI · ${pct(artwork.adultScore)}% confidence`;
  }
  if (reason.includes('bạo lực') && artwork.violenceScore != null) {
    return isVie ? `AI · độ tin cậy ${pct(artwork.violenceScore)}%` : `AI · ${pct(artwork.violenceScore)}% confidence`;
  }
  if (artwork.safeScore != null) {
    return isVie ? `AI · độ tin cậy ${pct(1 - artwork.safeScore)}%` : `AI · ${pct(1 - artwork.safeScore)}% confidence`;
  }
  return isVie ? 'Người dùng báo cáo' : 'User reported';
}

/** Rendered inside `AdminDrawer` (see `ContentModerationConsole`) — the drawer owns title/badge/footer actions. */
export function ModerationInspectionPanel({
  artwork,
  isLoading,
  isSubmitting,
  onApprove,
  onRequestHide,
  onRequestReject,
  onUpdateMetadata,
}: ModerationInspectionPanelProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [categories, setCategories] = useState<CategoryDto[]>([]);

  useEffect(() => {
    let active = true;
    categoriesService
      .getCategories()
      .then((list) => {
        if (active) setCategories(list);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!artwork || isSubmitting) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (event.key === 'a' || event.key === 'A') onApprove(artwork.artworkId);
      if ((event.key === 'h' || event.key === 'H') && onRequestHide) onRequestHide(artwork.artworkId);
      if (event.key === 'r' || event.key === 'R') onRequestReject(artwork.artworkId);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [artwork, isSubmitting, onApprove, onRequestHide, onRequestReject]);

  if (isLoading && !artwork) {
    return (
      <div className="empty">
        <Loader2 className="w-8 h-8 animate-spin" style={{ margin: '0 auto 12px', color: 'var(--accent)' }} />
        <b>{isVie ? 'Đang tải chi tiết kiểm tra tác phẩm...' : 'Loading Artwork Inspection Details...'}</b>
        {isVie
          ? 'Đang tải thông tin tác phẩm và kết quả kiểm tra.'
          : 'Fetching artwork metadata and safety scan results.'}
      </div>
    );
  }

  if (!artwork) {
    return (
      <div className="empty">
        <ShieldCheck className="w-8 h-8" style={{ margin: '0 auto 12px' }} />
        <b>{isVie ? 'Chưa chọn tác phẩm để kiểm tra' : 'No Artwork Selected for Inspection'}</b>
      </div>
    );
  }

  return (
    <>
      <ArtworkDuplicateCheckCard
        key={`dup-${artwork.artworkId}`}
        artworkId={artwork.artworkId}
        reportedTitle={artwork.title}
        reportedThumbnailUrl={artwork.thumbnailUrl || artwork.imageUrl}
        reportedCreatorName={artwork.creatorName}
      />

      <ArtworkPreviewCard artwork={artwork} />

      <div className="sec">
        <div className="box">
          <h4 style={{ marginBottom: 10 }}>{isVie ? 'Thông tin' : 'Information'}</h4>
          <dl className="kv">
            <dt>{isVie ? 'Loại nội dung' : 'Content type'}</dt>
            <dd>{artwork.categoryName || artwork.style || (isVie ? 'Tác phẩm' : 'Artwork')}</dd>
            <dt>{isVie ? 'Lý do gắn cờ' : 'Flag reason'}</dt>
            <dd>{artwork.flagReason ? formatScanError(artwork.flagReason, isVie) : '—'}</dd>
            <dt>{isVie ? 'Nguồn' : 'Source'}</dt>
            <dd>{sourceLabel(artwork, isVie)}</dd>
            <dt>{isVie ? 'Nhãn AI người đăng khai báo' : 'Uploader-declared AI label'}</dt>
            <dd>{artwork.isAiGenerated ? (isVie ? 'Có' : 'Yes') : isVie ? 'Không áp dụng' : 'Not applicable'}</dd>
          </dl>
        </div>
      </div>

      {onUpdateMetadata ? (
        <ModerationMetadataEditor
          key={`${artwork.artworkId}:${artwork.categoryId ?? ''}:${artwork.tags.map((t) => t.name).join(',')}`}
          artwork={artwork}
          categories={categories}
          onSave={onUpdateMetadata}
        />
      ) : null}

      <div className="sec">
        <AiScanMetricsCard artwork={artwork} />
      </div>

      <ArtworkScanPanel
        key={artwork.artworkId}
        artworkId={artwork.artworkId}
        canRetry={['Pending', 'Flagged'].includes(artwork.moderationStatus)}
      />

      <div className="muted" style={{ fontSize: 12.5 }}>
        {isVie ? 'Phím tắt: A cho phép · H ẩn · R gỡ' : 'Shortcuts: A approve · H hide · R remove'}
      </div>
    </>
  );
}

export default ModerationInspectionPanel;
