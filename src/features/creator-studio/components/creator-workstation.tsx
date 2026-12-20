'use client';

import { formatUniformDate } from '@/lib/date-utils';
import { ArtworkMetadataAssistant, ArtworkScanPanel } from '@/features/artwork-ai';

import { ChangeEvent, FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useLanguage } from '@/context/language-context';
import toast from 'react-hot-toast';
import {
  AlertCircle,
  Ban,
  Bot,
  Eye,
  RotateCcw,
  ShieldCheck,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  List,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { creatorProfileService } from '../services/creator-profile.service';
import { categoriesService, type CategoryDto } from '@/features/marketplace/services/categories.service';
import { commissionService } from '@/services/commission.service';
import type { Commission, CommissionStatus } from '@/types/commission.types';
import { CreatorAssetLibrary } from './creator-asset-library';
import {
  CreatorTermsOverview,
  CREATOR_TERMS_PRESETS,
  DEFAULT_EXTENDED_TERMS,
  normalizeCreatorTerms,
} from '@/components/terms/CreatorTermsOverview';
import { CreatorRateCardManager } from './creator-rate-card-manager';
import type {
  ArtworkDto,
  CreatorWorkstationState,
} from '../types/creator-profile.types';

export type WorkstationView = 'artworks' | 'services' | 'terms' | 'ai-rules' | 'waitlist' | 'assets';

type Service = { id: number; name: string; price: string; days: string; active: boolean };

type FaqDraft = { id?: string; q: string; a: string };

const titles: Record<WorkstationView, [string, string]> = {
  artworks: ['Đăng tải & quản lý tác phẩm', 'Xây dựng hồ sơ tác phẩm với thiết lập AI hỗ trợ.'],
  services: ['Bảng giá & dịch vụ', 'Thiết lập gói đặt vẽ và số lượt nhận đơn.'],
  terms: ['Điều khoản & bản quyền', 'Thiết lập phụ phí thương mại, phạm vi vẽ và điều khoản riêng.'],
  'ai-rules': ['Auto-reply & FAQ', 'Tự động phản hồi tin nhắn và câu hỏi thường gặp trong trò chuyện.'],
  waitlist: ['Quản lý hàng chờ', 'Theo dõi mọi đặt vẽ theo từng giai đoạn.'],
  assets: ['Thư viện asset & presets', 'Tổ chức pose mẫu, palette và preset cá nhân.'],
};

const titlesEn: Record<WorkstationView, [string, string]> = {
  artworks: ['Upload & manage artworks', 'Build your artwork portfolio with AI-assisted metadata.'],
  services: ['Rate card & services', 'Set up commission packages and available slots.'],
  terms: ['Terms & licensing', 'Configure commercial multipliers, drawing scope, and custom clauses.'],
  'ai-rules': ['Auto-reply & FAQ', 'Automatically reply to messages and frequently asked questions in chat.'],
  waitlist: ['Waitlist management', 'Track every commission across each production stage.'],
  assets: ['Assets & presets library', 'Organize reference poses, color palettes, and personal presets.'],
};

const defaultState: CreatorWorkstationState = {
  terms: { commercialLicenseMultiplier: 1.5, revisionPolicy: '02 lần chỉnh sửa miễn phí trong giai đoạn sketch.', cancellationPolicy: 'Hoàn tiền theo tiến độ hoàn thành. Phí hủy có thể áp dụng sau khi duyệt sketch.' },
  autoReply: { isEnabled: true, briefTemplate: 'Cảm ơn bạn đã gửi đề bài! Mình đã nhận được thông tin và sẽ phản hồi trong vòng 24 giờ.' },
  faqs: [
    { id: 'faq-1', question: 'Bạn nhận đặt vẽ không?', answer: 'Mình đang nhận đặt vẽ theo số lượt hiển thị trên profile.', displayOrder: 1 },
    { id: 'faq-2', question: 'Thời gian hoàn thành?', answer: 'Tùy gói dịch vụ, thường từ 3–7 ngày.', displayOrder: 2 },
  ],
  workItems: [],
  assets: [],
};

function Shell({ view, actions, children }: { view: WorkstationView; actions?: React.ReactNode; children: React.ReactNode }) {
  const { lang } = useLanguage();
  const [title, subtitle] = lang === 'ENG' ? titlesEn[view] : titles[view];

  return (
    <>
      <div className="pagehead">
        <h1>{title}</h1>
        {actions && <div className="actions">{actions}</div>}
      </div>
      <p className="muted" style={{ margin: '-6px 0 0' }}>{subtitle}</p>
      {children}
    </>
  );
}

function Toggle({ label, description, checked, disabled = false, onChange }: { label: string; description: string; checked: boolean; disabled?: boolean; onChange: (value: boolean) => void }) {
  return (
    <div className="tg">
      <div>
        <b>{label}</b>
        <small>{description}</small>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`sw ${checked ? 'on' : ''}`}
      >
        <i />
      </button>
    </div>
  );
}

function LicenseRow({ title, detail, value }: { title: string; detail: string; value: string }) {
  return (
    <div className="tier">
      <div>
        <b>{title}</b>
        <small>{detail}</small>
      </div>
      <span className="tx">{value}</span>
    </div>
  );
}

function Artworks() {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const inputRef = useRef<HTMLInputElement>(null);
  const editImageInputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [categoryId, setCategoryId] = useState('');
  const [tag, setTag] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [isAiGenerated, setIsAiGenerated] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [profileReady, setProfileReady] = useState(false);
  const [artworks, setArtworks] = useState<ArtworkDto[]>([]);
  const [artworkSearch, setArtworkSearch] = useState('');
  const [artworkStatus, setArtworkStatus] = useState('All');
  const [artworkPage, setArtworkPage] = useState(1);
  const ARTWORKS_PAGE_SIZE = 9;
  const [editingArtwork, setEditingArtwork] = useState<ArtworkDto | null>(null);
  const [editingImageFile, setEditingImageFile] = useState<File | null>(null);
  const [editingImagePreview, setEditingImagePreview] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingArtwork, setDeletingArtwork] = useState<ArtworkDto | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editCategoryId, setEditCategoryId] = useState('');
  const [editTags, setEditTags] = useState('');
  const [loadingArtworks, setLoadingArtworks] = useState(true);
  const [scanNotices, setScanNotices] = useState<Record<string, string>>({});

  useEffect(() => {
    const loadProfile = async () => {
      try {
        await creatorProfileService.getMyProfile();
        setProfileReady(true);
      } catch {
        setError(isVie ? 'Không thể tải hồ sơ họa sĩ. Vui lòng hoàn tất hồ sơ và tải lại trang.' : 'Could not load creator profile. Please complete your profile and reload.');
      }
    };

    void loadProfile();
    categoriesService.getCategories().then(setCategories).catch(() => undefined);
  }, [isVie]);

  useEffect(() => {
    let active = true;
    creatorProfileService.getMyArtworks(artworkSearch, artworkStatus === 'All' ? undefined : artworkStatus)
      .then((items) => { if (active) setArtworks(items); })
      .catch((cause) => { if (active) toast.error(cause instanceof Error ? cause.message : (isVie ? 'Không thể tải hồ sơ tác phẩm.' : 'Could not load artwork portfolio.')); })
      .finally(() => { if (active) setLoadingArtworks(false); });
    return () => { active = false; };
  }, [artworkSearch, artworkStatus, isVie]);

  useEffect(() => () => {
    if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview);
  }, [preview]);

  useEffect(() => () => {
    if (editingImagePreview?.startsWith('blob:')) URL.revokeObjectURL(editingImagePreview);
  }, [editingImagePreview]);

  const chooseFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file && file.size <= 25 * 1024 * 1024 && ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview);
      setImageFile(file);
      setPreview(URL.createObjectURL(file));
      setSaved(false);
    } else if (file) {
      setError(isVie ? 'Ảnh phải là JPEG, PNG, WEBP hoặc GIF và không vượt quá 25 MB.' : 'Image must be JPEG, PNG, WEBP, or GIF and no larger than 25 MB.');
    }
  };

  const addTag = () => {
    const value = tag.trim().replace(/^#+/, '');
    if (value.length > 50 || tags.length >= 10) {
      setError(isVie ? 'Tối đa 10 tag, mỗi tag không quá 50 ký tự.' : 'Maximum 10 tags, each up to 50 characters.');
      return;
    }
    if (value && !tags.some((item) => item.toLocaleLowerCase() === value.toLocaleLowerCase())) {
      setTags((current) => [...current, value]);
    }
    setTag('');
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (uploading || !profileReady) return;

    if (!title.trim() || !imageFile) {
      setError(isVie ? 'Vui lòng chọn ảnh và nhập tiêu đề tác phẩm.' : 'Please choose an image and enter an artwork title.');
      return;
    }

    if (!categoryId) {
      setError(isVie ? 'Vui lòng chọn Danh mục lớn cho tác phẩm.' : 'Please select a main category for the artwork.');
      return;
    }

    setUploading(true);
    try {
      const imageUrl = await creatorProfileService.uploadArtworkImage(imageFile);
      const uploaded = await creatorProfileService.uploadArtwork({
        title: title.trim(),
        description,
        imageUrl,
        thumbnailUrl: imageUrl,
        isAiGenerated,
        tags,
        categoryId,
      });
      setError('');
      setSaved(true);
      setScanNotices(current => ({ ...current, [uploaded.id]: uploaded.imageUrl }));
      setArtworkSearch('');
      setArtworkStatus('All');
      setArtworkPage(1);
      setArtworks(current => [uploaded, ...current.filter(item => item.id !== uploaded.id)]);
      setImageFile(null);
      setPreview(null);
      setTitle('');
      setDescription('');
      setCategoryId('');
      setTags([]);
      toast.success(
        isVie
          ? `Đã lưu ${uploaded.title}. Theo dõi kiểm tra AI trong portfolio bên dưới.`
          : `Saved ${uploaded.title}. Track the AI scan in your portfolio below.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : (isVie ? 'Không thể lưu tác phẩm.' : 'Could not save artwork.'));
      toast.error(err instanceof Error ? err.message : (isVie ? 'Không thể lưu tác phẩm.' : 'Could not save artwork.'));
    } finally {
      setUploading(false);
    }
  };

  const openEdit = (artwork: ArtworkDto) => {
    setEditingArtwork(artwork);
    setEditingImageFile(null);
    setEditingImagePreview(artwork.thumbnailUrl || artwork.imageUrl);
    setEditTitle(artwork.title);
    setEditDescription(artwork.description ?? '');
    setEditCategoryId(artwork.categoryId ?? '');
    setEditTags(artwork.tags.join(', '));
  };

  const chooseEditImage = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 25 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      toast.error(isVie ? 'Ảnh phải là JPEG, PNG, WEBP hoặc GIF và không vượt quá 25 MB.' : 'Image must be JPEG, PNG, WEBP, or GIF and no larger than 25 MB.');
      event.target.value = '';
      return;
    }
    if (editingImagePreview?.startsWith('blob:')) URL.revokeObjectURL(editingImagePreview);
    setEditingImageFile(file);
    setEditingImagePreview(URL.createObjectURL(file));
  };

  const saveEdit = async (event: FormEvent) => {
    event.preventDefault();
    if (!editingArtwork) return;
    setSavingEdit(true);
    try {
      const imageUrl = editingImageFile
        ? await creatorProfileService.uploadArtworkImage(editingImageFile)
        : undefined;
      await creatorProfileService.updateArtwork(editingArtwork.id, {
        title: editTitle,
        description: editDescription,
        tags: editTags.split(',').map((value) => value.trim().replace(/^#+/, '')).filter(Boolean),
        categoryId: editCategoryId || undefined,
        ...(imageUrl ? { imageUrl, thumbnailUrl: imageUrl } : {}),
      });
      if (imageUrl) setScanNotices(current => ({ ...current, [editingArtwork.id]: imageUrl }));
      setArtworks(await creatorProfileService.getMyArtworks(artworkSearch, artworkStatus === 'All' ? undefined : artworkStatus));
      setEditingArtwork(null);
      setEditingImageFile(null);
      setEditingImagePreview(null);
      toast.success(isVie ? 'Đã cập nhật tác phẩm.' : 'Artwork updated.');
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : (isVie ? 'Không thể cập nhật tác phẩm.' : 'Could not update artwork.'));
    } finally {
      setSavingEdit(false);
    }
  };

  const confirmDeleteArtwork = async () => {
    if (!deletingArtwork || deleteBusy) return;
    setDeleteBusy(true);
    try {
      await creatorProfileService.deleteArtwork(deletingArtwork.id);
      setArtworks((current) => current.filter((artwork) => artwork.id !== deletingArtwork.id));
      if (editingArtwork?.id === deletingArtwork.id) setEditingArtwork(null);
      setDeletingArtwork(null);
      toast.success(isVie ? 'Đã xóa tác phẩm khỏi hồ sơ tác phẩm.' : 'Artwork removed from portfolio.');
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : (isVie ? 'Không thể xóa tác phẩm.' : 'Could not delete artwork.'));
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <Shell view="artworks">
      <section className="card panel">
        <form onSubmit={handleSubmit} className="form">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className={`dropz ${preview ? 'has' : ''}`}
          >
            {preview ? (
              <>
                <div style={{ position: 'relative', width: '200px', height: '140px', borderRadius: '12px', overflow: 'hidden', border: '1px solid var(--line)' }}>
                  <Image src={preview} alt="Artwork preview" fill unoptimized className="object-contain" />
                </div>
                <b>{imageFile?.name || 'tac-pham-moi.png'}</b>
                <small>{isVie ? 'Bấm để chọn tệp khác' : 'Click to choose another file'}</small>
              </>
            ) : (
              <>
                <span className="chipico" style={{ width: '52px', height: '52px', borderRadius: '14px' }}>
                  <Upload className="w-5 h-5" />
                </span>
                <b>{isVie ? 'Tải tệp tác phẩm gốc' : 'Upload original artwork file'}</b>
                <small>{isVie ? 'PNG, JPG, WEBP, GIF · tối đa 25 MB' : 'PNG, JPG, WEBP, GIF · max 25 MB'}</small>
              </>
            )}
            <input ref={inputRef} onChange={chooseFile} type="file" accept="image/*" className="hidden" />
          </button>

          <div className="field">
            <label>{isVie ? 'Tiêu đề tác phẩm' : 'Artwork title'}</label>
            <input
              maxLength={200}
              required
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={isVie ? 'Ví dụ: Violet afternoon' : 'Example: Violet afternoon'}
              className="inp"
            />
          </div>

          <div className="box soft">
            <ArtworkMetadataAssistant
              file={imageFile}
              onApply={(value) => {
                setTitle(value.title);
                setDescription(value.description);
                setTags(value.tags);
                if (value.categoryId) {
                  setCategoryId(value.categoryId);
                } else {
                  const targetName = (value.categoryName || value.style || '').trim().toLowerCase();
                  const matched = categories.find(
                    (c) => c.name.toLowerCase() === targetName || c.name.toLowerCase().includes(targetName)
                  );
                  if (matched) setCategoryId(matched.id);
                }
              }}
            />
          </div>

          <div className="field">
            <label>{isVie ? 'Danh mục lớn *' : 'Main category *'}</label>
            <select
              required
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
              className="inp"
            >
              <option value="">{isVie ? '-- Chọn danh mục chính của tác phẩm --' : '-- Select the artwork main category --'}</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label>{isVie ? 'Mô tả' : 'Description'}</label>
            <textarea
              rows={3}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder={isVie ? 'Chia sẻ cảm hứng hoặc câu chuyện phía sau tác phẩm…' : 'Share the inspiration or story behind this artwork…'}
              className="inp"
            />
          </div>

          <div className="field">
            <label>{isVie ? 'Thẻ tag' : 'Tags'}</label>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input
                value={tag}
                onChange={(event) => setTag(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    addTag();
                  }
                }}
                placeholder={isVie ? 'Nhập tag và Enter' : 'Type a tag and press Enter'}
                className="inp"
                style={{ flex: 1, minWidth: 0 }}
              />
              <button type="button" onClick={addTag} className="btn icon" aria-label={isVie ? 'Thêm tag' : 'Add tag'}>
                <Plus className="w-4 h-4" />
              </button>
            </div>
            {tags.length > 0 && (
              <div className="tagrow">
                {tags.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setTags((current) => current.filter((tagItem) => tagItem !== item))}
                    className="htag"
                  >
                    #{item} ×
                  </button>
                ))}
              </div>
            )}
          </div>

          <div style={{ borderTop: '1px solid var(--line-soft)', paddingTop: '4px' }}>
            <Toggle
              label={isVie ? 'Tác phẩm tạo bằng AI' : 'AI-generated artwork'}
              description={isVie ? 'Bật nếu bạn dùng AI để tạo hình ảnh này.' : 'Enable if you used AI to generate this image.'}
              checked={isAiGenerated}
              onChange={setIsAiGenerated}
            />
          </div>

          <div className="box soft" style={{ fontSize: '13px' }}>
            {isVie
              ? 'Sau khi bấm Lưu tác phẩm, hệ thống tự động kiểm tra ảnh AI. Tiến trình và điểm nghi ngờ sẽ hiện trên tác phẩm trong hồ sơ; chọn file thôi chưa bắt đầu quét. Tác phẩm được kiểm duyệt trước khi xuất hiện công khai.'
              : 'After clicking Save artwork, the system automatically runs an AI image check. Progress and suspicion score appear on the artwork card in your portfolio; selecting a file alone does not start a scan. Artworks are reviewed before appearing publicly.'}
          </div>

          <button
            type="submit"
            disabled={uploading || !profileReady}
            className="btn primary"
            style={{ height: '44px', justifyContent: 'center' }}
          >
            {uploading ? (isVie ? 'Đang tải lên…' : 'Uploading…') : (isVie ? 'Lưu tác phẩm' : 'Save artwork')}
          </button>

          {saved && (
            <p role="status" style={{ display: 'flex', alignItems: 'center', gap: '6px', margin: 0, fontSize: '13px', color: 'var(--ok)', fontWeight: 600 }}>
              <Check className="h-4 w-4 shrink-0" />{' '}
              {isVie ? 'Đã lưu. Xem trạng thái kiểm tra AI trong hồ sơ tác phẩm bên dưới.' : 'Saved. View AI scan status in your artwork portfolio below.'}
            </p>
          )}
          {error && <p role="alert" style={{ margin: 0, fontSize: '13px', color: 'var(--err)' }}>{error}</p>}
        </form>
      </section>

      <section className="card panel">
        <div className="sechd">
          <div>
            <h3>{isVie ? 'Hồ sơ tác phẩm của bạn' : 'Your artwork portfolio'}</h3>
            <small className="muted">
              {artworks.length} {isVie ? 'tác phẩm' : 'artworks'} ·{' '}
              {artworks.reduce((sum, a) => sum + (a.viewCount || 0), 0).toLocaleString('vi-VN')}{' '}
              {isVie ? 'lượt xem' : 'views'}
            </small>
          </div>
          <div className="tools" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              value={artworkSearch}
              onChange={(event) => {
                setArtworkSearch(event.target.value);
                setArtworkPage(1);
              }}
              placeholder={isVie ? 'Tìm tên, mô tả hoặc tag' : 'Search title, description, or tag'}
              className="inp"
              style={{ width: '210px', minWidth: '180px' }}
            />
            <select
              value={artworkStatus}
              onChange={(event) => {
                setArtworkStatus(event.target.value);
                setArtworkPage(1);
              }}
              className="inp"
              style={{ width: 'auto', minWidth: '150px' }}
            >
              <option value="All">{isVie ? 'Mọi trạng thái' : 'All statuses'}</option>
              <option value="Pending">{isVie ? 'Đang duyệt' : 'Pending review'}</option>
              <option value="Approved">{isVie ? 'Đã duyệt' : 'Approved'}</option>
              <option value="Flagged">{isVie ? 'Bị gắn cờ' : 'Flagged'}</option>
              <option value="Rejected">{isVie ? 'Bị từ chối' : 'Rejected'}</option>
              <option value="Hidden">{isVie ? 'Đã ẩn' : 'Hidden'}</option>
            </select>
          </div>
        </div>

        {loadingArtworks ? (
          <div className="muted" style={{ padding: '40px 0', textAlign: 'center', fontSize: '13.5px' }}>
            {isVie ? 'Đang tải hồ sơ tác phẩm…' : 'Loading artwork portfolio…'}
          </div>
        ) : artworks.length === 0 ? (
          <div className="empty" style={{ padding: '42px 20px' }}>
            <div className="ico">
              <Upload className="w-5 h-5" />
            </div>
            <b>{isVie ? 'Chưa có tác phẩm phù hợp' : 'No matching artworks'}</b>
            <small>{isVie ? 'Thử từ khóa hoặc trạng thái khác.' : 'Try adjusting your search or filter.'}</small>
          </div>
        ) : (() => {
          const totalArtworkPages = Math.max(1, Math.ceil(artworks.length / ARTWORKS_PAGE_SIZE));
          const safeArtworkPage = Math.min(artworkPage, totalArtworkPages);
          const startIdx = (safeArtworkPage - 1) * ARTWORKS_PAGE_SIZE;
          const paginatedArtworks = artworks.slice(startIdx, startIdx + ARTWORKS_PAGE_SIZE);
          return (
            <>
              <div className="pfgrid">
                {paginatedArtworks.map((artwork) => {
              const statusColor =
                artwork.moderationStatus === 'Approved'
                  ? 'var(--ok)'
                  : artwork.moderationStatus === 'Rejected' || artwork.moderationStatus === 'Flagged'
                    ? 'var(--err)'
                    : 'var(--warn)';
              return (
                <article key={artwork.id} className="pfc">
                  <div
                    className="pfimg"
                    style={{
                      position: 'relative',
                      width: '100%',
                      aspectRatio: '4 / 3',
                      background: '#F9FAFB',
                      overflow: 'hidden',
                      borderBottom: '1px solid var(--line)',
                    }}
                  >
                    {artwork.thumbnailUrl || artwork.imageUrl ? (
                      <Image
                        src={artwork.thumbnailUrl || artwork.imageUrl}
                        alt={artwork.title}
                        fill
                        unoptimized
                        className="object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-xs text-[#98A2B3]">
                        {isVie ? 'Chưa có ảnh' : 'No preview'}
                      </div>
                    )}
                  </div>
                  <div className="pfb" style={{ flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', alignItems: 'flex-start' }}>
                      <div style={{ minWidth: 0 }}>
                        <b style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{artwork.title}</b>
                        <small>
                          <span style={{ color: statusColor, fontWeight: 600 }}>{artwork.moderationStatus}</span> ·{' '}
                          {artwork.viewCount.toLocaleString('vi-VN')} {isVie ? 'lượt xem' : 'views'}
                        </small>
                      </div>
                      <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                        <button
                          type="button"
                          onClick={() => openEdit(artwork)}
                          title={isVie ? 'Chỉnh sửa tác phẩm' : 'Edit artwork'}
                          aria-label={isVie ? `Chỉnh sửa ${artwork.title}` : `Edit ${artwork.title}`}
                          className="btn sm icon"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingArtwork(artwork)}
                          title={isVie ? 'Xóa tác phẩm' : 'Delete artwork'}
                          aria-label={isVie ? `Xóa ${artwork.title}` : `Delete ${artwork.title}`}
                          className="btn sm icon ghost danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {(artwork.categoryName || artwork.style) && (
                      <div>
                        <span className="chipt on sm">{artwork.categoryName || artwork.style}</span>
                      </div>
                    )}

                    {artwork.tags.length > 0 && (
                      <div className="tagrow">
                        {artwork.tags.slice(0, 4).map((item) => (
                          <span key={item} className="htag">
                            #{item}
                          </span>
                        ))}
                        {artwork.tags.length > 4 && (
                          <span className="htag" title={artwork.tags.slice(4).map((t) => `#${t}`).join(', ')}>
                            +{artwork.tags.length - 4}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="box aichk" style={{ marginTop: 'auto' }}>
                      <ArtworkScanPanel
                        key={`${artwork.id}:${artwork.imageUrl}`}
                        artworkId={artwork.id}
                        compact
                        onCompleted={
                          scanNotices[artwork.id] === artwork.imageUrl
                            ? () => {
                                setScanNotices((current) => {
                                  if (current[artwork.id] !== artwork.imageUrl) return current;
                                  const next = { ...current };
                                  delete next[artwork.id];
                                  return next;
                                });
                              }
                            : undefined
                        }
                      />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
              {totalArtworkPages > 1 && (
                <div className="tfoot" style={{ paddingLeft: 0, paddingRight: 0, marginTop: 16 }}>
                  <span>
                    {`${startIdx + 1}–${Math.min(artworks.length, startIdx + paginatedArtworks.length)} ${isVie ? 'trên' : 'of'} ${artworks.length.toLocaleString(isVie ? 'vi-VN' : 'en-US')}`}
                  </span>
                  <div className="pg">
                    <button
                      type="button"
                      className="btn"
                      aria-label={isVie ? 'Trang trước' : 'Previous page'}
                      disabled={safeArtworkPage <= 1}
                      onClick={() => setArtworkPage((p) => Math.max(1, Math.min(p, totalArtworkPages) - 1))}
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span style={{ fontSize: 12.5, padding: '0 6px' }}>
                      {safeArtworkPage} / {totalArtworkPages}
                    </span>
                    <button
                      type="button"
                      className="btn"
                      aria-label={isVie ? 'Trang sau' : 'Next page'}
                      disabled={safeArtworkPage >= totalArtworkPages}
                      onClick={() => setArtworkPage((p) => Math.min(totalArtworkPages, p + 1))}
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </>
          );
        })()}
      </section>

      {editingArtwork && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={isVie ? 'Chỉnh sửa tác phẩm' : 'Edit artwork'}
        >
          <form onSubmit={saveEdit} className="card panel w-full max-w-xl space-y-4 bg-white">
            <div className="sechd">
              <h3>{isVie ? 'Chỉnh sửa tác phẩm' : 'Edit artwork'}</h3>
              <button type="button" onClick={() => setEditingArtwork(null)} className="btn sm icon" aria-label={isVie ? 'Đóng' : 'Close'}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => editImageInputRef.current?.click()}
              className="dropz has"
              style={{ position: 'relative', minHeight: '170px', width: '100%' }}
            >
              {editingImagePreview ? (
                <div style={{ position: 'relative', width: '100%', height: '140px' }}>
                  <Image src={editingImagePreview} alt={isVie ? 'Ảnh artwork mới' : 'New artwork preview'} fill unoptimized className="object-contain" />
                </div>
              ) : (
                <span>{isVie ? 'Chọn ảnh thay thế' : 'Choose replacement image'}</span>
              )}
              <small>{isVie ? 'Bấm để thay ảnh khác' : 'Click to replace image'}</small>
            </button>
            <input
              ref={editImageInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={chooseEditImage}
              className="hidden"
            />
            <div className="field">
              <label>{isVie ? 'Tiêu đề' : 'Title'}</label>
              <input
                value={editTitle}
                onChange={(event) => setEditTitle(event.target.value)}
                maxLength={200}
                required
                className="inp"
              />
            </div>
            <div className="field">
              <label>{isVie ? 'Danh mục lớn' : 'Main category'}</label>
              <select
                value={editCategoryId}
                onChange={(event) => setEditCategoryId(event.target.value)}
                className="inp"
              >
                <option value="">{isVie ? '-- Giữ nguyên hoặc chọn danh mục --' : '-- Keep current or pick a category --'}</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>{isVie ? 'Mô tả' : 'Description'}</label>
              <textarea
                rows={3}
                value={editDescription}
                onChange={(event) => setEditDescription(event.target.value)}
                className="inp"
              />
            </div>
            <div className="field">
              <label>{isVie ? 'Tags, phân cách bằng dấu phẩy' : 'Tags, comma-separated'}</label>
              <input
                value={editTags}
                onChange={(event) => setEditTags(event.target.value)}
                className="inp"
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" onClick={() => setEditingArtwork(null)} className="btn">
                {isVie ? 'Hủy' : 'Cancel'}
              </button>
              <button type="submit" disabled={savingEdit} className="btn primary">
                {savingEdit ? (isVie ? 'Đang lưu…' : 'Saving…') : (isVie ? 'Lưu thay đổi' : 'Save changes')}
              </button>
            </div>
          </form>
        </div>
      )}

      {deletingArtwork && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/45 p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-artwork-title"
        >
          <div className="card panel w-full max-w-sm bg-white">
            <h3 id="delete-artwork-title">{isVie ? 'Xóa tác phẩm?' : 'Delete artwork?'}</h3>
            <p className="muted" style={{ marginTop: '8px', fontSize: '13.5px' }}>
              {isVie
                ? `“${deletingArtwork.title}” sẽ bị gỡ khỏi hồ sơ tác phẩm và marketplace.`
                : `“${deletingArtwork.title}” will be removed from your portfolio and the marketplace.`}
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '16px' }}>
              <button type="button" disabled={deleteBusy} onClick={() => setDeletingArtwork(null)} className="btn">
                {isVie ? 'Hủy' : 'Cancel'}
              </button>
              <button type="button" disabled={deleteBusy} onClick={confirmDeleteArtwork} className="btn danger">
                {deleteBusy ? (isVie ? 'Đang xóa…' : 'Deleting…') : (isVie ? 'Xóa tác phẩm' : 'Delete artwork')}
              </button>
            </div>
          </div>
        </div>
      )}
    </Shell>
  );
}

 
function Services() {
  const [slots, setSlots] = useState(3);
  const [services, setServices] = useState<Service[]>([
    { id: 1, name: 'Headshot', price: '150.000đ', days: '3 ngày', active: true },
    { id: 2, name: 'Half-body', price: '350.000đ', days: '5 ngày', active: true },
    { id: 3, name: 'Full-body', price: '650.000đ', days: '7 ngày', active: false },
  ]);

  useEffect(() => {
    const loadProfile = async () => {
      try {
        const profile = await creatorProfileService.getMyProfile();
        setSlots(profile.availableSlots ?? 3);
      } catch {
        setSlots(3);
      }
    };

    void loadProfile();
  }, []);

  const add = () => {
    setServices((current) => [...current, { id: Date.now(), name: 'Gói mới', price: '0đ', days: '3 ngày', active: true }]);
  };

  const updateSlots = async (nextSlots: number) => {
    try {
      await creatorProfileService.updateMyProfile({ availableSlots: nextSlots });
      setSlots(nextSlots);
      toast.success('Đã cập nhật số lượt nhận đơn.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Không thể cập nhật lượt.';
      toast.error(message);
      setSlots((current) => Math.max(1, current));
    }
  };

  return (
    <Shell view="services">
      <div className="grid gap-6 xl:grid-cols-[1fr_280px]">
        <section className="space-y-3">
          {services.map((service) => (
            <article key={service.id} className="glass-container flex flex-col gap-4 rounded-3xl p-5 sm:flex-row sm:items-center">
              <GripVertical className="hidden h-5 w-5 text-[#746A5F] sm:block" />
              <div className="min-w-0 flex-1">
                <input value={service.name} onChange={(event) => setServices((current) => current.map((item) => item.id === service.id ? { ...item, name: event.target.value } : item))} className="w-full bg-transparent font-h1 text-lg font-semibold text-[#241F1A] outline-none" />
                <p className="mt-1 text-xs text-[#746A5F]">Gói đặt vẽ</p>
              </div>
              <input value={service.price} onChange={(event) => setServices((current) => current.map((item) => item.id === service.id ? { ...item, price: event.target.value } : item))} className="rounded-xl border border-[#221E1A]/10 bg-[#FFFCF6] px-3 py-2 text-sm text-[#241F1A] outline-none sm:w-32" />
              <input value={service.days} onChange={(event) => setServices((current) => current.map((item) => item.id === service.id ? { ...item, days: event.target.value } : item))} className="rounded-xl border border-[#221E1A]/10 bg-[#FFFCF6] px-3 py-2 text-sm text-[#241F1A] outline-none sm:w-28" />
              <button type="button" onClick={() => setServices((current) => current.map((item) => item.id === service.id ? { ...item, active: !item.active } : item))} className={`rounded-full px-3 py-2 text-xs ${service.active ? 'bg-[#BCE6B8]/15 text-[#BCE6B8]' : 'bg-[#FFFCF6] text-[#746A5F]'}`}>
                {service.active ? 'Đang mở' : 'Tạm ẩn'}
              </button>
            </article>
          ))}
          <button type="button" onClick={add} className="flex items-center gap-2 rounded-2xl border border-dashed border-[#221E1A]/10 px-4 py-3 text-sm text-[#B24A26]">
            <Plus className="h-4 w-4" /> Thêm gói mới </button>
        </section>

        <aside className="glass-container rounded-3xl p-5">
          <p className="text-xs uppercase tracking-[.2em] text-[#B24A26]">Slots</p>
          <h2 className="mt-3 font-h1 text-xl font-bold text-[#241F1A]">Số lượt nhận đơn</h2>
          <div className="mt-5 flex items-center justify-between rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-3">
            <button type="button" onClick={() => updateSlots(Math.max(1, slots - 1))} className="rounded-xl bg-[#FFFCF6] px-3 py-2 text-[#241F1A]">−</button>
            <span className="text-lg font-semibold text-[#241F1A]">{slots}</span>
            <button type="button" onClick={() => updateSlots(slots + 1)} className="rounded-xl bg-[#FFFCF6] px-3 py-2 text-[#241F1A]">+</button>
          </div>
          <p className="mt-3 text-sm text-[#6E6459]">Tổng lượt đang mở cho khách đặt hàng.</p>
        </aside>
      </div>
    </Shell>
  );
}

type DraftClause = { id: string; title: string; content: string };

const CLAUSE_SNIPPETS: Array<{ title: string; titleEn: string; content: string; contentEn: string }> = [
  {
    title: "Phí làm gấp",
    titleEn: "Rush fee",
    content: "Đơn cần hoàn thành gấp hơn thời hạn tiêu chuẩn sẽ áp dụng phụ phí thỏa thuận theo mức độ ưu tiên.",
    contentEn: "Orders needed faster than the standard turnaround will incur an agreed rush fee based on priority.",
  },
  {
    title: "Giữ kín (NDA)",
    titleEn: "Confidentiality (NDA)",
    content: "Nếu cần bảo mật tuyệt đối và không đăng mẫu công khai trong mọi thời điểm, vui lòng thỏa thuận NDA trước khi ký quỹ.",
    contentEn: "If strict confidentiality is required and the artwork must never be published, please agree on an NDA before escrow.",
  },
  {
    title: "Tệp nguồn (.PSD /.CLIP)",
    titleEn: "Source files (.PSD / .CLIP)",
    content: "Sản phẩm mặc định giao định dạng ảnh/PDF phẳng độ phân giải cao; tệp nguồn tách lớp cần thỏa thuận riêng.",
    contentEn: "Default delivery is a high-resolution flattened image/PDF; layered source files require a separate agreement.",
  },
];

const makeClauseId = () => (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `clause-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

function Terms() {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [pendingPresetIdx, setPendingPresetIdx] = useState<number | null>(null);
  const [commercial, setCommercial] = useState("1.5");
  const [extended, setExtended] = useState(DEFAULT_EXTENDED_TERMS);
  const [draftClauses, setDraftClauses] = useState<DraftClause[]>([]);
  const [allowAiReferenceSketch, setAllowAiReferenceSketch] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [savedSnapshot, setSavedSnapshot] = useState<string | null>(null);
  const savedTermsRef = useRef<{ commercial: string; extended: typeof DEFAULT_EXTENDED_TERMS; clauses: DraftClause[]; allowAiReferenceSketch: boolean } | null>(null);

  const toSnapshot = (mult: string, ext: typeof DEFAULT_EXTENDED_TERMS, clauses: DraftClause[], allowAi: boolean) =>
    JSON.stringify({
      mult: mult.trim(),
      willDraw: (ext.willDraw ?? "").trim(),
      wontDraw: (ext.wontDraw ?? "").trim(),
      commercialScope: (ext.commercialScope ?? "").trim(),
      usageRestrictions: (ext.usageRestrictions ?? "").trim(),
      allowPortfolioDisplay: Boolean(ext.allowPortfolioDisplay),
      requireCredit: Boolean(ext.requireCredit),
      prohibitAiTraining: Boolean(ext.prohibitAiTraining),
      prohibitResale: Boolean(ext.prohibitResale),
      clauses: clauses.map((c) => ({ title: c.title.trim(), content: c.content.trim() })),
      allowAiReferenceSketch: Boolean(allowAi),
    });

  const applyNormalized = useCallback((norm: ReturnType<typeof normalizeCreatorTerms>) => {
    const multStr = String(norm.commercialLicenseMultiplier);
    const clauses: DraftClause[] = (norm.extended.customClauses ?? []).map((c) => ({
      id: makeClauseId(),
      title: c.title,
      content: c.content,
    }));
    setCommercial(multStr);
    setExtended(norm.extended);
    setDraftClauses(clauses);
    setAllowAiReferenceSketch(norm.allowAiReferenceSketch);
    setUpdatedAt(norm.updatedAt ?? null);
    savedTermsRef.current = { commercial: multStr, extended: norm.extended, clauses, allowAiReferenceSketch: norm.allowAiReferenceSketch };
    setSavedSnapshot(toSnapshot(multStr, norm.extended, clauses, norm.allowAiReferenceSketch));
  }, []);

  const loadState = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const state = await creatorProfileService.getWorkstationState();
      applyNormalized(normalizeCreatorTerms(state.terms));
    } catch (error) {
      const message = error instanceof Error ? error.message : (isVie ? "Không thể tải cấu hình điều khoản hiện tại." : "Could not load current terms configuration.");
      setLoadError(message);
    } finally {
      setLoading(false);
    }
  }, [applyNormalized, isVie]);

  useEffect(() => {
    let active = true;
    creatorProfileService
      .getWorkstationState()
      .then((state) => {
        if (active) applyNormalized(normalizeCreatorTerms(state.terms));
      })
      .catch((error) => {
        if (!active) return;
        const message = error instanceof Error ? error.message : (isVie ? "Không thể tải cấu hình điều khoản hiện tại." : "Could not load current terms configuration.");
        setLoadError(message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadState, applyNormalized, isVie]);

  const canEdit = !loading && !loadError;
  const parsedMultiplier = Number(commercial);
  const multiplierValid = commercial.trim() !== "" && Number.isFinite(parsedMultiplier) && parsedMultiplier >= 1 && parsedMultiplier <= 10;
  const currentSnapshot = toSnapshot(commercial, extended, draftClauses, allowAiReferenceSketch);
  const isDirty = Boolean(savedSnapshot && currentSnapshot !== savedSnapshot);

  const clauseErrorAt = (c: DraftClause): string | null => {
    if (!c.title.trim() && !c.content.trim()) return isVie ? "Nhập tiêu đề và nội dung hoặc xóa mục trống." : "Enter a title and content, or delete the empty clause.";
    if (!c.title.trim()) return isVie ? "Vui lòng nhập tiêu đề cho điều khoản này." : "Please enter a title for this clause.";
    if (c.title.trim().length > 150) return isVie ? "Tiêu đề tối đa 150 ký tự." : "Title must be at most 150 characters.";
    if (c.content.trim().length > 1500) return isVie ? "Nội dung tối đa 1.500 ký tự." : "Content must be at most 1,500 characters.";
    return null;
  };
  const hasInvalidClause = draftClauses.some((c) => clauseErrorAt(c) !== null);

  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty]);

  useEffect(() => {
    if (!showPreview) return;
    const onEsc = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowPreview(false);
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [showPreview]);

  const commitPreset = (presetIndex: number, keepCustomClauses: boolean) => {
    const preset = CREATOR_TERMS_PRESETS[presetIndex];
    if (!preset) return;
    const norm = normalizeCreatorTerms(preset.terms);
    const nextClauses: DraftClause[] = keepCustomClauses
      ? draftClauses
      : (norm.extended.customClauses ?? []).map((c) => ({ id: makeClauseId(), title: c.title, content: c.content }));
    setCommercial(String(norm.commercialLicenseMultiplier));
    setExtended((prev) => ({ ...norm.extended, version: prev.version }));
    setDraftClauses(nextClauses);
    setPendingPresetIdx(null);
    toast.success(isVie ? `Đã áp dụng "${preset.label}" (chưa lưu lên hệ thống).` : `Applied "${preset.label}" (not saved yet).`);
  };

  const requestApplyPreset = (presetIndex: number) => {
    if (!canEdit) return;
    if (isDirty || draftClauses.length > 0) {
      setPendingPresetIdx(presetIndex);
      return;
    }
    commitPreset(presetIndex, false);
  };

  const revertChanges = () => {
    const saved = savedTermsRef.current;
    if (!saved) return;
    setCommercial(saved.commercial);
    setExtended(saved.extended);
    setDraftClauses(saved.clauses);
    setAllowAiReferenceSketch(saved.allowAiReferenceSketch);
    setPendingPresetIdx(null);
    setSaveError(null);
  };

  const addCustomClause = (preset?: { title: string; titleEn?: string; content: string; contentEn?: string }) => {
    if (!canEdit) return;
    if (draftClauses.length >= 10) {
      toast.error(isVie ? "Tối đa 10 điều khoản bổ sung." : "Maximum 10 custom clauses.");
      return;
    }
    const title = preset ? (isVie ? preset.title : preset.titleEn ?? preset.title) : "";
    const content = preset ? (isVie ? preset.content : preset.contentEn ?? preset.content) : "";
    setDraftClauses((prev) => [...prev, { id: makeClauseId(), title, content }]);
  };

  const updateCustomClause = (id: string, field: "title" | "content", value: string) => {
    setDraftClauses((prev) => prev.map((item) => (item.id === id ? { ...item, [field]: value } : item)));
  };

  const removeCustomClause = (id: string) => {
    setDraftClauses((prev) => prev.filter((item) => item.id !== id));
  };

  const save = useCallback(async () => {
    if (!canEdit || saving) return;
    if (!multiplierValid) {
      setSaveError(isVie ? "Hệ số thương mại phải nằm trong khoảng 1.0 đến 10.0." : "Commercial multiplier must be between 1.0 and 10.0.");
      return;
    }
    if (hasInvalidClause) {
      setSaveError(isVie ? "Vui lòng hoàn thiện hoặc xóa điều khoản bổ sung đang bị lỗi." : "Please complete or remove invalid custom clauses.");
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const payloadExtended = {
        ...extended,
        customClauses: draftClauses.map((c) => ({ title: c.title.trim(), content: c.content.trim() })),
      };
      const saved = await creatorProfileService.saveTerms({
        commercialLicenseMultiplier: Math.round(parsedMultiplier * 100) / 100,
        revisionPolicy: null,
        cancellationPolicy: null,
        extended: payloadExtended,
        allowAiReferenceSketch,
      });
      applyNormalized(normalizeCreatorTerms(saved));
      toast.success(
        isVie
          ? `Đã lưu điều khoản & bản quyền (v${saved.extended?.version ?? extended.version}).`
          : `Saved terms & licensing (v${saved.extended?.version ?? extended.version}).`,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : (isVie ? "Không thể lưu điều khoản." : "Could not save terms.");
      setSaveError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }, [canEdit, saving, multiplierValid, hasInvalidClause, extended, draftClauses, parsedMultiplier, allowAiReferenceSketch, applyNormalized, isVie]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void save();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [save]);

  const previewTerms = {
    commercialLicenseMultiplier: multiplierValid ? parsedMultiplier : 1.5,
    extended: {
      ...extended,
      customClauses: draftClauses
        .filter((c) => Boolean(c.title.trim() || c.content.trim()))
        .map((c) => ({ title: c.title.trim() || (isVie ? "Điều khoản bổ sung" : "Custom clause"), content: c.content.trim() })),
    },
    updatedAt,
  };

  const headerActions = (
    <>
      <span className="chipt">
        {loading
          ? (isVie ? 'Đang tải…' : 'Loading…')
          : isDirty
            ? (isVie ? 'Chưa lưu thay đổi' : 'Unsaved changes')
            : updatedAt
              ? `v${extended.version} · ${isVie ? 'Đã lưu' : 'Saved'} ${formatUniformDate(updatedAt)}`
              : `${isVie ? 'Phiên bản' : 'Version'} v${extended.version}`}
      </span>
      {isDirty && (
        <button
          type="button"
          disabled={saving}
          onClick={revertChanges}
          className="btn"
        >
          <RotateCcw className="h-3.5 w-3.5" /> {isVie ? 'Hoàn tác' : 'Revert'}
        </button>
      )}
      <button
        type="button"
        disabled={!canEdit}
        onClick={() => setShowPreview(true)}
        className="btn"
      >
        <Eye className="h-3.5 w-3.5" /> {isVie ? 'Xem trước' : 'Preview'}
      </button>
      <button
        type="button"
        disabled={!canEdit || saving || !multiplierValid || hasInvalidClause}
        onClick={() => void save()}
        className="btn primary"
      >
        {saving ? (isVie ? 'Đang lưu…' : 'Saving…') : (isVie ? 'Lưu điều khoản' : 'Save terms')}
      </button>
    </>
  );

  return (
    <Shell view="terms" actions={headerActions}>
      {loadError && (
        <div role="alert" className="box warn" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13.5px' }}>
            <AlertCircle className="h-4 w-4 shrink-0" style={{ color: 'var(--err)' }} />
            {loadError}
          </span>
          <button type="button" onClick={() => void loadState()} className="btn sm">
            {isVie ? 'Thử tải lại' : 'Retry'}
          </button>
        </div>
      )}

      {saveError && (
        <div role="alert" className="box warn" style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: 'var(--err)' }}>
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{saveError}</span>
        </div>
      )}

      <section className="card panel">
        <div className="sechd">
          <div>
            <h3>{isVie ? 'Bản quyền sử dụng' : 'Usage & licensing'}</h3>
            <small className="muted">{isVie ? 'Phụ phí thương mại và quyền khai thác tác phẩm.' : 'Commercial multiplier and artwork usage rights.'}</small>
          </div>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {CREATOR_TERMS_PRESETS.map((preset, idx) => (
              <button
                key={preset.id}
                type="button"
                disabled={!canEdit}
                onClick={() => requestApplyPreset(idx)}
                title={preset.description}
                className="chipt"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {pendingPresetIdx !== null && (
          <div className="box soft" style={{ marginBottom: '12px' }}>
            <b style={{ fontSize: '13px' }}>
              {isVie
                ? `Áp dụng “${CREATOR_TERMS_PRESETS[pendingPresetIdx]?.label}” sẽ thay đổi nội dung hiện tại.`
                : `Applying “${CREATOR_TERMS_PRESETS[pendingPresetIdx]?.label}” will update your current terms.`}
            </b>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '10px' }}>
              <button type="button" onClick={() => commitPreset(pendingPresetIdx, true)} className="btn primary sm">
                {isVie ? 'Áp dụng & giữ điều khoản riêng' : 'Apply & keep custom clauses'}
              </button>
              <button type="button" onClick={() => commitPreset(pendingPresetIdx, false)} className="btn sm">
                {isVie ? 'Ghi đè toàn bộ' : 'Overwrite all'}
              </button>
              <button type="button" onClick={() => setPendingPresetIdx(null)} className="btn ghost sm">
                {isVie ? 'Hủy' : 'Cancel'}
              </button>
            </div>
          </div>
        )}

        <LicenseRow
          title={isVie ? 'Cá nhân' : 'Personal'}
          detail={isVie ? 'Dùng cá nhân, phi thương mại' : 'Personal, non-commercial use'}
          value={isVie ? '1.0× giá gốc' : '1.0× base price'}
        />

        <div className="tier on" style={{ marginTop: '10px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <div>
              <b>{isVie ? 'Thương mại' : 'Commercial'}</b>
              <small>{isVie ? 'Branding / livestream / kinh doanh' : 'Branding / livestream / business'}</small>
            </div>
            <div style={{ display: 'flex', gap: '6px' }}>
              {[1.5, 2, 2.5].map((presetMult) => (
                <button
                  key={presetMult}
                  type="button"
                  disabled={!canEdit}
                  onClick={() => setCommercial(String(presetMult))}
                  className={`mult ${Number(commercial) === presetMult ? 'on' : ''}`}
                >
                  {presetMult}×
                </button>
              ))}
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', margin: '12px 0' }}>
            <input
              type="number"
              min={1}
              max={10}
              step="0.1"
              disabled={!canEdit}
              value={commercial}
              onChange={(event) => setCommercial(event.target.value)}
              aria-label={isVie ? 'Hệ số thương mại' : 'Commercial multiplier'}
              className="inp"
              style={{ width: '90px' }}
            />
            <span className="muted">{isVie ? '× giá gốc' : '× base price'}</span>
          </div>
          {!multiplierValid && (
            <p role="alert" style={{ margin: '0 0 8px', fontSize: '12px', color: 'var(--err)' }}>
              {isVie ? 'Nhập hệ số từ 1.0 đến 10.0.' : 'Enter a multiplier from 1.0 to 10.0.'}
            </p>
          )}
          <div className="field">
            <label>{isVie ? 'Phạm vi thương mại được phép' : 'Allowed commercial scope'}</label>
            <textarea
              rows={2}
              disabled={!canEdit}
              value={extended.commercialScope ?? ''}
              onChange={(event) => setExtended((prev) => ({ ...prev, commercialScope: event.target.value }))}
              className="inp"
            />
          </div>
        </div>

        <div style={{ marginTop: '10px' }}>
          <Toggle
            label={isVie ? 'Cho phép họa sĩ đăng hồ sơ tác phẩm' : 'Allow creator portfolio display'}
            description={isVie ? 'Đăng mẫu có dấu chìm lên hồ sơ/MXH sau khi bàn giao.' : 'Showcase watermarked samples on portfolio/social media after delivery.'}
            checked={Boolean(extended.allowPortfolioDisplay)}
            disabled={!canEdit}
            onChange={(value) => setExtended((prev) => ({ ...prev, allowPortfolioDisplay: value }))}
          />
          <Toggle
            label={isVie ? 'Yêu cầu ghi nguồn' : 'Require attribution'}
            description={isVie ? 'Khách hàng cần ghi tên/tài khoản họa sĩ khi đăng tải tác phẩm.' : 'Client must credit the creator name/handle when publishing the artwork.'}
            checked={Boolean(extended.requireCredit)}
            disabled={!canEdit}
            onChange={(value) => setExtended((prev) => ({ ...prev, requireCredit: value }))}
          />
          <Toggle
            label={isVie ? 'Cấm AI training / NFT' : 'Prohibit AI training / NFT'}
            description={isVie ? 'Nghiêm cấm nạp tranh vào mô hình AI hoặc đúc NFT/Crypto.' : 'Strictly prohibits feeding artwork into AI models or minting NFTs/Crypto.'}
            checked={Boolean(extended.prohibitAiTraining)}
            disabled={!canEdit}
            onChange={(value) => setExtended((prev) => ({ ...prev, prohibitAiTraining: value }))}
          />
          <Toggle
            label={isVie ? 'Chống bán lại tệp gốc (gói Cá nhân)' : 'No resale of original files (Personal tier)'}
            description={isVie ? 'Không chuyển nhượng hoặc bán lại tệp khi đặt gói Cá nhân.' : 'No transfer or resale of files when commissioned under the Personal tier.'}
            checked={Boolean(extended.prohibitResale)}
            disabled={!canEdit}
            onChange={(value) => setExtended((prev) => ({ ...prev, prohibitResale: value }))}
          />
        </div>
      </section>

      <section className="card panel">
        <h3>{isVie ? 'Phạm vi vẽ & điều khoản riêng' : 'Drawing scope & custom terms'}</h3>
        <p className="muted" style={{ margin: '4px 0 14px', fontSize: '13px' }}>
          {isVie ? 'Nội dung nhận vẽ, giới hạn và các quy định bổ sung của bạn.' : 'What you will draw, restrictions, and your additional policies.'}
        </p>

        <div className="box soft" style={{ fontSize: '13px' }}>
          <b>{isVie ? 'Quy chế chung của sàn:' : 'Platform policy:'}</b>{' '}
          {isVie
            ? 'Ký quỹ theo mốc, số lần sửa theo Rate Card, hủy đơn 48h và tự động nghiệm thu 72h áp dụng thống nhất.'
            : 'Milestone escrow, revision counts per Rate Card, 48h cancellation, and 72h auto-acceptance apply uniformly.'}
        </div>

        <div className="form" style={{ marginTop: '16px' }}>
          <div className="field">
            <label style={{ color: 'var(--green)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <ShieldCheck className="h-4 w-4" /> {isVie ? 'Nhận vẽ (Will Draw)' : 'Will Draw'}
            </label>
            <textarea
              rows={2}
              disabled={!canEdit}
              value={extended.willDraw ?? ''}
              onChange={(event) => setExtended((prev) => ({ ...prev, willDraw: event.target.value }))}
              className="inp"
            />
          </div>

          <div className="field">
            <label style={{ color: '#D92D20', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Ban className="h-4 w-4" /> {isVie ? "Từ chối vẽ (Won't Draw)" : "Won't Draw"}
            </label>
            <textarea
              rows={2}
              disabled={!canEdit}
              value={extended.wontDraw ?? ''}
              onChange={(event) => setExtended((prev) => ({ ...prev, wontDraw: event.target.value }))}
              className="inp"
            />
          </div>

          <div style={{ borderTop: '1px solid var(--line-soft)', paddingTop: '4px' }}>
            <Toggle
              label={isVie ? 'Cho phép khách dùng AI phác thảo reference' : 'Allow clients to generate AI reference sketches'}
              description={isVie ? 'Khách có thể bấm nút AI để sinh ảnh phác thảo bố cục dựa trên brief, trước khi gửi đơn.' : 'Clients can use AI to generate a layout reference sketch from their brief before submitting.'}
              checked={allowAiReferenceSketch}
              disabled={!canEdit}
              onChange={setAllowAiReferenceSketch}
            />
          </div>

          <div className="field">
            <label>{isVie ? 'Lưu ý & hạn chế sử dụng' : 'Usage notes & restrictions'}</label>
            <textarea
              rows={3}
              disabled={!canEdit}
              value={extended.usageRestrictions ?? ''}
              onChange={(event) => setExtended((prev) => ({ ...prev, usageRestrictions: event.target.value }))}
              className="inp"
            />
          </div>

          <div className="sechd" style={{ margin: '6px 0 0' }}>
            <div>
              <b style={{ fontSize: '14px' }}>{isVie ? 'Điều khoản bổ sung riêng' : 'Custom clauses'}</b>
              <small className="muted" style={{ display: 'block' }}>
                {isVie ? 'Thêm tối đa 10 điều khoản theo cách làm việc của bạn.' : 'Add up to 10 clauses tailored to your workflow.'}
              </small>
            </div>
            <button
              type="button"
              disabled={!canEdit || draftClauses.length >= 10}
              onClick={() => addCustomClause()}
              className="chipt on"
            >
              <Plus className="h-3.5 w-3.5" /> {isVie ? 'Thêm điều khoản' : 'Add clause'}
            </button>
          </div>

          <div className="tagrow">
            {CLAUSE_SNIPPETS.map((snippet) => (
              <button
                key={snippet.title}
                type="button"
                disabled={!canEdit || draftClauses.length >= 10}
                onClick={() => addCustomClause(snippet)}
                className="htag"
              >
                + {isVie ? snippet.title : snippet.titleEn}
              </button>
            ))}
          </div>

          {draftClauses.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {draftClauses.map((clause, index) => {
                const clauseErr = clauseErrorAt(clause);
                return (
                  <article key={clause.id} className="box">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                      <input
                        disabled={!canEdit}
                        maxLength={150}
                        value={clause.title}
                        onChange={(event) => updateCustomClause(clause.id, 'title', event.target.value)}
                        placeholder={isVie ? `Tiêu đề điều khoản #${index + 1}` : `Clause title #${index + 1}`}
                        className="inp"
                        style={{ fontWeight: 600, border: 0, padding: 0, height: 'auto', boxShadow: 'none' }}
                      />
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => removeCustomClause(clause.id)}
                        aria-label={isVie ? `Xóa điều khoản ${index + 1}` : `Delete clause ${index + 1}`}
                        className="btn sm icon ghost danger"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      disabled={!canEdit}
                      maxLength={1500}
                      value={clause.content}
                      onChange={(event) => updateCustomClause(clause.id, 'content', event.target.value)}
                      placeholder={isVie ? 'Nội dung chi tiết…' : 'Detailed content…'}
                      className="inp"
                      style={{ marginTop: '8px' }}
                    />
                    {clauseErr && (
                      <p role="alert" style={{ margin: '6px 0 0', fontSize: '12px', color: 'var(--err)' }}>
                        {clauseErr}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {showPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowPreview(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={isVie ? 'Xem trước điều khoản dịch vụ' : 'Preview terms of service'}
            className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-[20px] border border-[#D0D5DD] bg-white shadow-2xl"
          >
            <header className="flex items-center justify-between border-b border-[#EAECF0] px-6 py-4">
              <h3 style={{ margin: 0 }}>{isVie ? 'Xem trước hiển thị với khách hàng' : 'Client-facing preview'}</h3>
              <button
                type="button"
                onClick={() => setShowPreview(false)}
                aria-label={isVie ? 'Đóng xem trước' : 'Close preview'}
                className="btn sm icon"
              >
                <X className="h-4 w-4" />
              </button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto p-6">
              <CreatorTermsOverview terms={previewTerms} />
            </div>
          </div>
        </div>
      )}
    </Shell>
  );
}

function AiRules() {
  const [enabled, setEnabled] = useState(false);
  const [template, setTemplate] = useState('Cảm ơn bạn đã gửi đề bài! Mình đã nhận được thông tin và sẽ phản hồi trong vòng 24 giờ.');
  const [faqs, setFaqs] = useState<FaqDraft[]>([
    { q: 'Bạn nhận đặt vẽ không?', a: 'Mình đang nhận đặt vẽ theo số lượt hiển thị trên profile.' },
    { q: 'Thời gian hoàn thành?', a: 'Tùy gói dịch vụ, thường từ 3–7 ngày.' },
  ]);

  useEffect(() => {
    const loadState = async () => {
      try {
        const state = await creatorProfileService.getWorkstationState();
        setEnabled(state.autoReply.isEnabled);
        setTemplate(state.autoReply.briefTemplate || defaultState.autoReply.briefTemplate);
        setFaqs(
          state.faqs?.length
            ? state.faqs.map((faq) => ({ id: faq.id, q: faq.question, a: faq.answer }))
            : [{ q: 'Bạn nhận đặt vẽ không?', a: 'Mình đang nhận đặt vẽ theo số lượt hiển thị trên profile.' }],
        );
      } catch {
        // keep defaults
      }
    };

    void loadState();
  }, []);

  const toggleAutoReply = async () => {
    const nextEnabled = !enabled;
    setEnabled(nextEnabled);
    try {
      await creatorProfileService.saveAutoReply({ isEnabled: nextEnabled, briefTemplate: template });
      toast.success(nextEnabled ? 'Đã bật auto-reply.' : 'Đã tắt auto-reply.');
    } catch (error) {
      setEnabled(!nextEnabled);
      const message = error instanceof Error ? error.message : 'Không thể cập nhật trạng thái auto-reply.';
      toast.error(message);
    }
  };

  const saveAutoReply = async () => {
    try {
      await creatorProfileService.saveAutoReply({ isEnabled: enabled, briefTemplate: template });
      toast.success('Đã lưu mẫu auto-reply.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Không thể lưu auto-reply.';
      toast.error(message);
    }
  };

  const addFaq = () => {
    setFaqs((current) => [...current, { q: 'Câu hỏi mới', a: 'Câu trả lời' }]);
  };

  const saveFaq = async (index: number) => {
    const faq = faqs[index];
    if (!faq) return;

    try {
      const payload = { question: faq.q, answer: faq.a, displayOrder: index + 1 };
      const saved = faq.id
        ? await creatorProfileService.updateFaq(faq.id, payload)
        : await creatorProfileService.saveFaq(payload);
      setFaqs((current) =>
        current.map((item, itemIndex) => (itemIndex === index ? { id: saved.id, q: saved.question, a: saved.answer } : item)),
      );
      toast.success('Đã lưu FAQ.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Không thể lưu FAQ.';
      toast.error(message);
    }
  };

  const deleteFaq = async (index: number) => {
    const faq = faqs[index];
    if (!faq) return;

    try {
      if (faq.id) {
        await creatorProfileService.deleteFaq(faq.id);
      }
      setFaqs((current) => current.filter((_, itemIndex) => itemIndex !== index));
      toast.success('Đã xóa FAQ.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Không thể xóa FAQ.';
      toast.error(message);
    }
  };

  return (
    <Shell view="ai-rules">
      <section className="card panel">
        <div className="sechd">
          <span className="chipico">
            <Bot className="h-5 w-5" />
          </span>
          <div className="limsw" style={{ border: 0, padding: 0, background: 'none' }}>
            <span>{enabled ? 'Đang bật' : 'Đang tắt'}</span>
            <button
              type="button"
              role="switch"
              aria-checked={enabled}
              onClick={toggleAutoReply}
              className={`sw ${enabled ? 'on' : ''}`}
              aria-label="Bật tắt Auto-reply"
            >
              <i />
            </button>
          </div>
        </div>

        <h3>Auto-reply cho chat</h3>
        <p className="muted" style={{ margin: '4px 0 14px', fontSize: '13px' }}>
          Tự động trả lời ngay khi khách hàng gửi tin nhắn đầu tiên.
        </p>

        <div className="field">
          <label>Mẫu tin nhắn</label>
          <textarea
            rows={4}
            value={template}
            onChange={(event) => setTemplate(event.target.value)}
            className="inp"
          />
        </div>
        <button
          type="button"
          onClick={saveAutoReply}
          className="btn primary"
          style={{ width: '100%', justifyContent: 'center', height: '42px', marginTop: '14px' }}
        >
          Lưu automation
        </button>
      </section>

      <section className="card panel">
        <div className="sechd">
          <div>
            <h3>FAQ tự động</h3>
            <small className="muted">Câu trả lời tự động gửi ngay khi khách hỏi câu tương ứng.</small>
          </div>
          <button type="button" onClick={addFaq} className="btn icon" aria-label="Thêm FAQ">
            <Plus className="h-4 w-4" />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {faqs.length > 0 ? (
            faqs.map((faq, index) => (
              <article key={faq.id ?? `draft-${index}`} className="box">
                <input
                  value={faq.q}
                  onChange={(event) =>
                    setFaqs((current) =>
                      current.map((item, itemIndex) =>
                        itemIndex === index ? { ...item, q: event.target.value } : item
                      )
                    )
                  }
                  placeholder="Câu hỏi của khách"
                  className="inp"
                  style={{ fontWeight: 600, border: 0, padding: 0, height: 'auto', boxShadow: 'none' }}
                />
                <textarea
                  rows={2}
                  value={faq.a}
                  onChange={(event) =>
                    setFaqs((current) =>
                      current.map((item, itemIndex) =>
                        itemIndex === index ? { ...item, a: event.target.value } : item
                      )
                    )
                  }
                  placeholder="Câu trả lời tự động"
                  className="inp"
                  style={{ marginTop: '8px' }}
                />
                <div style={{ display: 'flex', gap: '6px', marginTop: '10px' }}>
                  <button type="button" onClick={() => saveFaq(index)} className="btn sm">
                    Lưu FAQ
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteFaq(index)}
                    className="btn sm ghost danger"
                    aria-label="Xóa FAQ"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Xóa
                  </button>
                </div>
              </article>
            ))
          ) : (
            <div className="empty" style={{ padding: '36px 20px' }}>
              <div className="ico">
                <Bot className="h-5 w-5" />
              </div>
              <b>Chưa có câu hỏi nào</b>
              <small>Bấm + để thêm câu hỏi thường gặp.</small>
            </div>
          )}
        </div>
      </section>
    </Shell>
  );
}

function Waitlist() {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [status, setStatus] = useState<'All' | CommissionStatus>('All');
  const [search, setSearch] = useState('');
  const [view, setView] = useState<'table' | 'calendar'>('table');
  const [monthCursor, setMonthCursor] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    commissionService
      .getByCreator()
      .then((items) => {
        if (active) setCommissions(items);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Không thể tải đặt vẽ.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const visibleCommissions = commissions.filter((commission) => {
    const matchesStatus = status === 'All' || commission.status === status;
    const term = search.trim().toLocaleLowerCase();
    const matchesSearch =
      !term ||
      `${commission.title} ${commission.clientName ?? ''} ${commission.clientId}`
        .toLocaleLowerCase()
        .includes(term);
    return matchesStatus && matchesSearch;
  });

  const COMMISSION_STATUS_EN: Record<CommissionStatus, string> = {
    PendingAcceptance: 'Pending acceptance',
    InProgress: 'In progress',
    Negotiating: 'Negotiating',
    SubmittedFinal: 'Final under review',
    Delivered: 'Delivered',
    Completed: 'Completed',
    Cancelled: 'Cancelled',
    Disputed: 'Disputed',
  };
  const statusLabels: Record<CommissionStatus, string> = {
    PendingAcceptance: 'Chờ chấp nhận',
    InProgress: 'Đang thực hiện',
    Negotiating: 'Đang thương lượng',
    SubmittedFinal: 'Chờ duyệt bản cuối',
    Delivered: 'Đã bàn giao',
    Completed: 'Hoàn tất',
    Cancelled: 'Đã hủy',
    Disputed: 'Đang tranh chấp',
  };
  const statusTone: Record<CommissionStatus, string> = {
    PendingAcceptance: 'y',
    InProgress: 'b',
    Negotiating: 'o',
    SubmittedFinal: 'b',
    Delivered: 'g',
    Completed: 'g',
    Cancelled: 'n',
    Disputed: 'r',
  };

  const money = (amount?: number) =>
    new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount ?? 0);
  const monthStart = new Date(monthCursor.getFullYear(), monthCursor.getMonth(), 1);
  const monthOffset = (monthStart.getDay() + 6) % 7;
  const daysInMonth = new Date(monthCursor.getFullYear(), monthCursor.getMonth() + 1, 0).getDate();
  const calendarCellCount = Math.ceil((monthOffset + daysInMonth) / 7) * 7;
  const calendarDays = Array.from({ length: calendarCellCount }, (_, index) => {
    const day = index - monthOffset + 1;
    return day < 1 || day > daysInMonth
      ? null
      : new Date(monthCursor.getFullYear(), monthCursor.getMonth(), day);
  });
  const monthCommissions = visibleCommissions.filter((commission) => {
    if (!commission.deadlineAt) return false;
    const deadline = new Date(commission.deadlineAt);
    return (
      deadline.getFullYear() === monthCursor.getFullYear() &&
      deadline.getMonth() === monthCursor.getMonth()
    );
  });
  const dateKey = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
  const commissionsByDate = new Map<string, Commission[]>();
  for (const commission of monthCommissions) {
    const key = dateKey(new Date(commission.deadlineAt!));
    commissionsByDate.set(key, [...(commissionsByDate.get(key) ?? []), commission]);
  }
  const undatedCommissions = visibleCommissions.filter((commission) => !commission.deadlineAt);
  const weekdays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

  const transactionPercent = (commission: Commission) => {
    const total = commission.finalPrice || commission.totalPrice || commission.price || 0;
    if (!total) return 0;
    const settled = (commission.escrowHeldAmount ?? 0) + (commission.disbursedAmount ?? 0);
    return Math.max(0, Math.min(100, Math.round((settled / total) * 100)));
  };

  return (
    <Shell view="waitlist">
      <section className="card tcard">
        <div className="thead">
          <div className="r">
            <div className="tools" style={{ flex: 1, flexWrap: 'wrap' }}>
              <label className="search" style={{ flex: 1, minWidth: '220px' }}>
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={isVie ? 'Tìm tên khách hoặc đơn đặt vẽ' : 'Search client or commission'}
                />
              </label>
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value as 'All' | CommissionStatus)}
                className="inp"
              >
                <option value="All">{isVie ? 'Tất cả trạng thái' : 'All statuses'}</option>
                {(Object.keys(statusLabels) as CommissionStatus[]).map((value) => (
                  <option key={value} value={value}>
                    {isVie ? statusLabels[value] : COMMISSION_STATUS_EN[value]}
                  </option>
                ))}
              </select>
            </div>
            <div className="seg" role="group" aria-label={isVie ? 'Chế độ hiển thị waitlist' : 'Waitlist display mode'}>
              <button
                type="button"
                aria-pressed={view === 'table'}
                onClick={() => setView('table')}
                className={view === 'table' ? 'on' : ''}
              >
                <List className="h-3.5 w-3.5" style={{ display: 'inline', verticalAlign: '-2px', marginRight: '4px' }} />
                {isVie ? 'Bảng' : 'Table'}
              </button>
              <button
                type="button"
                aria-pressed={view === 'calendar'}
                onClick={() => setView('calendar')}
                className={view === 'calendar' ? 'on' : ''}
              >
                <CalendarDays className="h-3.5 w-3.5" style={{ display: 'inline', verticalAlign: '-2px', marginRight: '4px' }} />
                {isVie ? 'Lịch tháng' : 'Month calendar'}
              </button>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="muted" style={{ padding: '48px 20px', textAlign: 'center', fontSize: '13.5px' }}>
            {isVie ? 'Đang tải đặt vẽ…' : 'Loading commissions…'}
          </div>
        ) : error ? (
          <div style={{ padding: '48px 20px', textAlign: 'center', fontSize: '13.5px', color: 'var(--err)' }}>
            {error}
          </div>
        ) : visibleCommissions.length === 0 ? (
          <div className="empty" style={{ padding: '48px 20px' }}>
            <div className="ico">
              <List className="h-5 w-5" />
            </div>
            <b>{isVie ? 'Không tìm thấy đơn phù hợp' : 'No matching commissions'}</b>
            <small>{isVie ? 'Thử từ khóa hoặc trạng thái khác.' : 'Try adjusting your search or filter.'}</small>
          </div>
        ) : view === 'table' ? (
          <div style={{ overflowX: 'auto' }}>
            <table className="ctable">
              <thead>
                <tr>
                  <th>{isVie ? 'Khách hàng' : 'Client'}</th>
                  <th>{isVie ? 'Đơn đặt vẽ' : 'Commission'}</th>
                  <th>{isVie ? 'Trạng thái' : 'Status'}</th>
                  <th>{isVie ? 'Hạn hoàn thành' : 'Deadline'}</th>
                  <th>{isVie ? 'Thanh toán' : 'Payment'}</th>
                </tr>
              </thead>
              <tbody>
                {visibleCommissions.map((commission) => {
                  const percent = transactionPercent(commission);
                  const totalPrice = commission.finalPrice || commission.totalPrice || commission.price || 0;
                  const settled = (commission.escrowHeldAmount ?? 0) + (commission.disbursedAmount ?? 0);
                  const clientName = commission.clientName || `Client ${commission.clientId.slice(0, 8)}`;
                  const isOverdue =
                    commission.deadlineAt &&
                    commission.status === 'InProgress' &&
                    new Date(commission.deadlineAt).getTime() < Date.now();

                  return (
                    <tr key={commission.id}>
                      <td>
                        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                          <span className="av" style={{ width: '30px', height: '30px', fontSize: '11px', flexShrink: 0 }}>
                            {clientName.slice(0, 2).toUpperCase()}
                          </span>
                          <div>
                            <b style={{ display: 'block', fontSize: '13.5px' }}>{clientName}</b>
                            <small className="mono" style={{ color: 'var(--muted)' }}>
                              #{commission.id.slice(0, 8).toUpperCase()}
                            </small>
                          </div>
                        </div>
                      </td>
                      <td>
                        <Link
                          href={commission.status === 'PendingAcceptance' ? '/creator/requests' : `/workroom/${commission.id}`}
                          className="lnk"
                        >
                          {commission.title} ›
                        </Link>
                        {commission.description && (
                          <small className="muted" style={{ display: 'block', marginTop: '2px', maxWidth: '280px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {commission.description}
                          </small>
                        )}
                      </td>
                      <td>
                        <span className={`st ${statusTone[commission.status]}`}>
                          {isVie ? statusLabels[commission.status] : COMMISSION_STATUS_EN[commission.status]}
                        </span>
                        {commission.status === 'InProgress' && (
                          <small className="muted" style={{ display: 'block', marginTop: '4px' }}>
                            {isVie ? `Giai đoạn ${commission.currentStage}` : `Stage ${commission.currentStage}`}
                          </small>
                        )}
                      </td>
                      <td>
                        {commission.deadlineAt ? (
                          <span>
                            {formatUniformDate(commission.deadlineAt)}{' '}
                            {isOverdue && <span className="flag hi">Quá hạn</span>}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>
                        <span className={`pct ${percent === 100 ? 'full' : ''}`}>{percent}%</span>
                        <small className="muted" style={{ display: 'block', marginTop: '3px' }}>
                          {money(settled)} / {money(totalPrice)}
                        </small>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="cal">
            <div className="calh">
              <h3>
                Tháng {monthCursor.getMonth() + 1} Năm {monthCursor.getFullYear()}
              </h3>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  onClick={() => setMonthCursor((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))}
                  className="btn sm icon"
                  aria-label="Tháng trước"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setMonthCursor(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}
                  className="btn sm"
                >
                  Hôm nay
                </button>
                <button
                  type="button"
                  onClick={() => setMonthCursor((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))}
                  className="btn sm icon"
                  aria-label="Tháng sau"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <div className="calg" style={{ minWidth: '640px' }}>
                {weekdays.map((weekday) => (
                  <div key={weekday} className="cw">
                    {weekday}
                  </div>
                ))}
                {calendarDays.map((date, index) => {
                  const dayCommissions = date ? commissionsByDate.get(dateKey(date)) ?? [] : [];
                  const isToday = date?.toDateString() === new Date().toDateString();
                  return (
                    <div
                      key={date ? dateKey(date) : `empty-${index}`}
                      className={`cd ${!date ? 'off' : ''} ${isToday ? 'today' : ''}`}
                    >
                      {date && (
                        <>
                          <span>{date.getDate()}</span>
                          {dayCommissions.slice(0, 3).map((commission) => (
                            <Link
                              key={commission.id}
                              href={`/workroom/${commission.id}`}
                              title={`${commission.clientName || 'Client'} · ${commission.title}`}
                              className={`cev ${statusTone[commission.status]}`}
                            >
                              {commission.clientName || commission.title}
                            </Link>
                          ))}
                          {dayCommissions.length > 3 && (
                            <small className="muted" style={{ fontSize: '10px', marginTop: '2px', display: 'block' }}>
                              +{dayCommissions.length - 3} đơn
                            </small>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {undatedCommissions.length > 0 && (
              <div className="box soft" style={{ marginTop: '16px' }}>
                <b style={{ fontSize: '12.5px', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>
                  Chưa có hạn chót ({undatedCommissions.length})
                </b>
                <div className="rows" style={{ marginTop: '8px' }}>
                  {undatedCommissions.map((commission) => (
                    <Link
                      key={commission.id}
                      href={`/workroom/${commission.id}`}
                      className="tg"
                      style={{ padding: '8px 0' }}
                    >
                      <div>
                        <b>{commission.title}</b>
                        <small>{commission.clientName || `Client ${commission.clientId.slice(0, 8)}`}</small>
                      </div>
                      <span className={`st ${statusTone[commission.status]}`}>{statusLabels[commission.status]}</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </Shell>
  );
}

function Assets() {
  return <Shell view="assets"><CreatorAssetLibrary /></Shell>;
}

export function CreatorWorkstation({ view }: { view: WorkstationView }) {
  switch (view) {
    case 'artworks':
      return <Artworks />;
    case 'services':
      return <CreatorRateCardManager />;
    case 'terms':
      return <Terms />;
    case 'ai-rules':
      return <AiRules />;
    case 'waitlist':
      return <Waitlist />;
    case 'assets':
    default:
      return <Assets />;
  }
}
