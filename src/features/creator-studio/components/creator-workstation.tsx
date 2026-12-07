'use client';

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
  const [title, subtitle] = titles[view];

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-h1 text-balance text-2xl font-bold text-[#241F1A] sm:text-3xl">{title}</h1>
          <p className="mt-1.5 text-sm text-[#6E6459]">{subtitle}</p>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
      </div>
      {children}
    </div>
  );
}

function Toggle({ label, description, checked, disabled = false, onChange }: { label: string; description: string; checked: boolean; disabled?: boolean; onChange: (value: boolean) => void }) {
  return (
    <div className="mt-4 flex items-center justify-between gap-4 py-1.5">
      <div className="min-w-0">
        <p className="text-sm font-medium text-[#241F1A]">{label}</p>
        <p className="mt-0.5 text-xs text-[#B8B6C4]">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B24A26] disabled:cursor-not-allowed disabled:opacity-50 ${checked ? "bg-[#B24A26]" : "bg-[#F0E7D8]"}`}
      >
        <span className={`inline-block h-4 w-4 rounded-full bg-[#FFFCF6] shadow transition-transform ${checked ? "translate-x-6" : "translate-x-1"}`} />
      </button>
    </div>
  );
}

function LicenseRow({ title, detail, value }: { title: string; detail: string; value: string }) {
  return (
    <div className="rounded-2xl bg-[#FFFCF6] p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-[#241F1A]">{title}</p>
          <p className="mt-1 text-xs text-[#6E6459]">{detail}</p>
        </div>
        <strong className="shrink-0 font-mono text-sm text-[#B24A26]">{value}</strong>
      </div>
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
        setError('Không thể tải hồ sơ họa sĩ. Vui lòng hoàn tất hồ sơ và tải lại trang.');
      }
    };

    void loadProfile();
    categoriesService.getCategories().then(setCategories).catch(() => undefined);
  }, []);

  useEffect(() => {
    let active = true;
    creatorProfileService.getMyArtworks(artworkSearch, artworkStatus === 'All' ? undefined : artworkStatus)
      .then((items) => { if (active) setArtworks(items); })
      .catch((cause) => { if (active) toast.error(cause instanceof Error ? cause.message : 'Không thể tải hồ sơ tác phẩm.'); })
      .finally(() => { if (active) setLoadingArtworks(false); });
    return () => { active = false; };
  }, [artworkSearch, artworkStatus]);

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
      setError('Ảnh phải là JPEG, PNG, WEBP hoặc GIF và không vượt quá 25 MB.');
    }
  };

  const addTag = () => {
    const value = tag.trim().replace(/^#+/, '');
    if (value.length > 50 || tags.length >= 10) {
      setError('Tối đa 10 tag, mỗi tag không quá 50 ký tự.');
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
      setError('Vui lòng chọn ảnh và nhập tiêu đề tác phẩm.');
      return;
    }

    if (!categoryId) {
      setError('Vui lòng chọn Danh mục lớn cho tác phẩm.');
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
      setArtworks(current => [uploaded, ...current.filter(item => item.id !== uploaded.id)]);
      setImageFile(null);
      setPreview(null);
      setTitle('');
      setDescription('');
      setCategoryId('');
      setTags([]);
      toast.success(`Đã lưu ${uploaded.title}. Theo dõi kiểm tra AI trong portfolio bên dưới.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu tác phẩm.');
      toast.error(err instanceof Error ? err.message : 'Không thể lưu tác phẩm.');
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
      toast.error('Ảnh phải là JPEG, PNG, WEBP hoặc GIF và không vượt quá 25 MB.');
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
      toast.success('Đã cập nhật tác phẩm.');
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Không thể cập nhật tác phẩm.');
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
      toast.success('Đã xóa tác phẩm khỏi hồ sơ tác phẩm.');
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Không thể xóa tác phẩm.');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <Shell view="artworks">
      <form onSubmit={handleSubmit} className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <section className="glass-container rounded-[28px] p-5 sm:p-7">
          <button type="button" onClick={() => inputRef.current?.click()} className="relative flex min-h-72 w-full flex-col items-center justify-center overflow-hidden rounded-3xl border border-dashed border-[#221E1A]/20 bg-[#FFFCF6] p-6 transition hover:border-[#B24A26]/70">
            {preview ? (
              <Image src={preview} alt="Artwork preview" fill unoptimized className="object-contain" />
            ) : (
              <>
                <span className="rounded-2xl bg-[#B24A26]/15 p-4"><Upload className="h-7 w-7 text-[#B24A26]" /></span>
                <strong className="mt-4 text-sm text-[#241F1A]">Tải tệp tác phẩm gốc</strong>
                <span className="mt-1 text-xs text-[#746A5F]">PNG, JPG, WEBP · tối đa 25 MB</span>
              </>
            )}
            <input ref={inputRef} onChange={chooseFile} type="file" accept="image/*" className="hidden" />
          </button>

          <div className="mt-6 grid gap-5">
            <label className="text-sm text-[#6E6459]"> Tiêu đề tác phẩm <input maxLength={200} required value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Ví dụ: Violet afternoon" className="mt-2 w-full rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] px-4 py-3 text-[#241F1A] outline-none focus:border-[#B24A26]" />
            </label>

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

            <label className="text-sm text-[#6E6459]"> Danh mục lớn <span className="text-[#A8321C]">*</span>
              <select
                required
                value={categoryId}
                onChange={(event) => setCategoryId(event.target.value)}
                className="mt-2 w-full rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] px-4 py-3 text-[#241F1A] outline-none focus:border-[#B24A26]"
              >
                <option value="">{isVie ? '-- Chọn danh mục chính của tác phẩm --' : '-- Select the artwork main category --'}</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-sm text-[#6E6459]"> Mô tả <textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Chia sẻ cảm hứng hoặc câu chuyện phía sau tác phẩm..." className="mt-2 min-h-28 w-full rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] px-4 py-3 text-[#241F1A] outline-none focus:border-[#B24A26]" />
            </label>

            <div>
              <p className="text-sm text-[#6E6459]">Tags</p>
              <div className="mt-2 flex gap-2">
                <input value={tag} onChange={(event) => setTag(event.target.value)} onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    addTag();
                  }
                }} placeholder="Nhập tag và Enter" className="min-w-0 flex-1 rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] px-4 py-3 text-sm outline-none focus:border-[#B24A26]" />
                <button type="button" onClick={addTag} className="rounded-2xl bg-[#F0E7D8] px-4 text-[#B24A26]">+</button>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {tags.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setTags((current) => current.filter((tagItem) => tagItem !== item))}
                    className="rounded-full bg-[#B24A26]/15 px-2 py-1 text-[11px] text-[#A8321C]"
                  >
                    #{item}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        <aside className="glass-container rounded-[28px] p-5">
          <h2 className="font-h1 text-lg font-semibold text-[#241F1A]">Thông tin xuất bản</h2>
          <Toggle label="Tác phẩm tạo bằng AI" description="Bật nếu bạn dùng AI để tạo hình ảnh này." checked={isAiGenerated} onChange={setIsAiGenerated} />
          <p className="mt-5 text-xs leading-5 text-[#746A5F]">Tác phẩm sẽ được kiểm duyệt trước khi xuất hiện công khai. Bạn có thể chỉnh sửa và theo dõi trạng thái trong hồ sơ tác phẩm bên dưới.</p>
          <p className="mt-3 rounded-xl border border-[#B24A26]/25 bg-[#B24A26]/5 p-3 text-xs leading-5 text-[#6E6459]">Sau khi bấm Lưu tác phẩm, hệ thống tự động kiểm tra ảnh AI. Tiến trình và điểm nghi ngờ sẽ hiện trên tác phẩm trong portfolio; chọn file thôi chưa bắt đầu quét.</p>

          <button type="submit" disabled={uploading || !profileReady} className="mt-6 w-full rounded-2xl bg-[#B24A26] px-5 py-3 text-sm font-bold text-[#F7F2E9] disabled:opacity-60">
            {uploading ? 'Đang tải lên...' : 'Lưu tác phẩm'}
          </button>

          {saved ? <p role="status" className="mt-3 flex items-center gap-2 text-sm text-[#BCE6B8]"><Check className="h-4 w-4 shrink-0" /> Đã lưu. Xem trạng thái kiểm tra AI trong hồ sơ tác phẩm bên dưới.</p> : null}
          {error ? <p className="mt-3 text-sm text-[#ff9aa2]">{error}</p> : null}
        </aside>
      </form>

      <section className="glass-container rounded-[28px] p-5 sm:p-7">
        <div className="flex flex-col gap-4 border-b border-[#221E1A]/10 pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-h1 text-xl font-semibold text-[#241F1A]">{isVie ? 'Hồ sơ tác phẩm của bạn' : 'Your artwork portfolio'}</h2>
            <p className="mt-1 text-sm text-[#6E6459]">{artworks.length} {isVie ? 'tác phẩm' : 'artworks'}</p>
          </div>
          <div className="grid gap-2 sm:grid-cols-[minmax(220px,1fr)_170px]">
            <input value={artworkSearch} onChange={(event) => setArtworkSearch(event.target.value)} placeholder={isVie ? 'Tìm tên, mô tả hoặc tag' : 'Search title, description, or tag'} className="rounded-xl border border-[#221E1A]/10 bg-[#FFFCF6] px-3 py-2 text-sm text-[#241F1A] outline-none focus:border-[#B24A26]" />
            <select value={artworkStatus} onChange={(event) => setArtworkStatus(event.target.value)} className="rounded-xl border border-[#221E1A]/10 bg-[#FFFCF6] px-3 py-2 text-sm text-[#241F1A] outline-none">
              <option value="All">{isVie ? 'Mọi trạng thái' : 'All statuses'}</option>
              <option value="Pending">{isVie ? 'Đang duyệt' : 'Pending review'}</option>
              <option value="Approved">{isVie ? 'Đã duyệt' : 'Approved'}</option>
              <option value="Flagged">{isVie ? 'Bị gắn cờ' : 'Flagged'}</option>
              <option value="Rejected">{isVie ? 'Bị từ chối' : 'Rejected'}</option>
              <option value="Hidden">{isVie ? 'Đã ẩn' : 'Hidden'}</option>
            </select>
          </div>
        </div>
        {loadingArtworks ? <p className="py-10 text-center text-sm text-[#6E6459]">{isVie ? 'Đang tải hồ sơ tác phẩm...' : 'Loading artwork portfolio...'}</p> : artworks.length === 0 ? <p className="py-10 text-center text-sm text-[#6E6459]">{isVie ? 'Chưa có tác phẩm phù hợp.' : 'No matching artworks.'}</p> : (
          <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {artworks.map((artwork) => (
              <article key={artwork.id} className="overflow-hidden rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6]">
                <div className="relative aspect-[4/3] bg-[#F0E7D8]">
                  <Image src={artwork.thumbnailUrl || artwork.imageUrl} alt={artwork.title} fill unoptimized className="object-contain" />
                </div>
                <div className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold text-[#241F1A]">{artwork.title}</h3>
                      <p className="mt-1 text-xs text-[#B24A26]">{artwork.moderationStatus} · {artwork.viewCount} {isVie ? 'lượt xem' : 'views'}</p>
                      {(artwork.categoryName || artwork.style) && (
                        <span className="mt-1.5 inline-block rounded-full bg-[#B24A26]/15 border border-[#B24A26]/30 px-2 py-0.5 text-[10px] font-semibold text-[#8C3718]">
                          {artwork.categoryName || artwork.style}
                        </span>
                      )}
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <button type="button" onClick={() => openEdit(artwork)} title="Chỉnh sửa tác phẩm" aria-label={`Chỉnh sửa ${artwork.title}`} className="rounded-lg border border-[#221E1A]/10 p-2 text-[#6E6459] hover:bg-[#F0E7D8] hover:text-[#241F1A]"><Pencil className="h-3.5 w-3.5" /></button>
                      <button type="button" onClick={() => setDeletingArtwork(artwork)} title="Xóa tác phẩm" aria-label={`Xóa ${artwork.title}`} className="rounded-lg border border-[#A8321C]/30 p-2 text-[#A8321C] hover:bg-[#A8321C]/10"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  </div>
                  {artwork.tags.length ? <div className="flex flex-wrap gap-1.5">{artwork.tags.map((item) => <span key={item} className="rounded-full bg-[#FFFCF6] px-2 py-1 text-[10px] text-[#6E6459]">#{item}</span>)}</div> : null}
                  <ArtworkScanPanel key={`${artwork.id}:${artwork.imageUrl}`} artworkId={artwork.id} compact onCompleted={scanNotices[artwork.id] === artwork.imageUrl ? () => {
                    setScanNotices(current => {
                      if (current[artwork.id] !== artwork.imageUrl) return current;
                      const next = { ...current };
                      delete next[artwork.id];
                      return next;
                    });
                  } : undefined} />
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {editingArtwork ? <div className="fixed inset-0 z-[80] flex items-center justify-center bg-[#E5D8C2] p-4" role="dialog" aria-modal="true" aria-label="Chỉnh sửa tác phẩm">
        <form onSubmit={saveEdit} className="w-full max-w-xl space-y-4 rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-5 sm:p-6">
          <div className="flex items-center justify-between"><h2 className="font-h1 text-lg font-semibold text-[#241F1A]">Chỉnh sửa tác phẩm</h2><button type="button" onClick={() => setEditingArtwork(null)} className="rounded-lg p-2 text-[#6E6459] hover:bg-[#F0E7D8]" aria-label="Đóng"><X className="h-4 w-4" /></button></div>
          <button type="button" onClick={() => editImageInputRef.current?.click()} className="relative flex h-44 w-full items-center justify-center overflow-hidden rounded-xl border border-dashed border-[#221E1A]/10 bg-[#F0E7D8] text-xs text-[#241F1A] hover:border-[#B24A26]/60">{editingImagePreview ? <Image src={editingImagePreview} alt="Ảnh artwork mới" fill unoptimized className="object-contain" /> : <span>Chọn ảnh thay thế</span>}<span className="absolute bottom-2 right-2 rounded-lg bg-[#E5D8C2] px-2 py-1">Thay ảnh</span></button>
          <input ref={editImageInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={chooseEditImage} className="hidden" />
          <label className="block text-sm text-[#6E6459]">Tiêu đề<input value={editTitle} onChange={(event) => setEditTitle(event.target.value)} maxLength={200} required className="mt-1.5 w-full rounded-xl border border-[#221E1A]/10 bg-[#FFFCF6] px-3 py-2.5 text-[#241F1A] outline-none focus:border-[#B24A26]" /></label>
          <label className="block text-sm text-[#6E6459]"> {isVie ? 'Danh mục lớn' : 'Main category'} <select
              value={editCategoryId}
              onChange={(event) => setEditCategoryId(event.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#221E1A]/10 bg-[#FFFCF6] px-3 py-2.5 text-[#241F1A] outline-none focus:border-[#B24A26]"
            >
              <option value="">{isVie ? '-- Giữ nguyên hoặc chọn danh mục --' : '-- Keep current or pick a category --'}</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm text-[#6E6459]">Mô tả<textarea value={editDescription} onChange={(event) => setEditDescription(event.target.value)} className="mt-1.5 min-h-24 w-full rounded-xl border border-[#221E1A]/10 bg-[#FFFCF6] px-3 py-2.5 text-[#241F1A] outline-none focus:border-[#B24A26]" /></label>
          <label className="block text-sm text-[#6E6459]">Tags, phân cách bằng dấu phẩy<input value={editTags} onChange={(event) => setEditTags(event.target.value)} className="mt-1.5 w-full rounded-xl border border-[#221E1A]/10 bg-[#FFFCF6] px-3 py-2.5 text-[#241F1A] outline-none focus:border-[#B24A26]" /></label>
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setEditingArtwork(null)} className="rounded-xl border border-[#221E1A]/10 px-4 py-2 text-sm text-[#241F1A]">Hủy</button><button type="submit" disabled={savingEdit} className="rounded-xl bg-[#B24A26] px-4 py-2 text-sm font-semibold text-[#F7F2E9] disabled:opacity-60">{savingEdit ? 'Đang lưu...' : 'Lưu thay đổi'}</button></div>
        </form>
      </div> : null}
      {deletingArtwork ? <div className="fixed inset-0 z-[90] flex items-center justify-center bg-[#E5D8C2] p-4" role="alertdialog" aria-modal="true" aria-labelledby="delete-artwork-title">
        <div className="w-full max-w-sm rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-5">
          <h2 id="delete-artwork-title" className="font-h1 text-lg font-semibold text-[#241F1A]">Xóa tác phẩm?</h2>
          <p className="mt-2 text-sm leading-5 text-[#6E6459]">“{deletingArtwork.title}” sẽ bị gỡ khỏi hồ sơ tác phẩm và marketplace.</p>
          <div className="mt-5 flex justify-end gap-2"><button type="button" disabled={deleteBusy} onClick={() => setDeletingArtwork(null)} className="rounded-xl border border-[#221E1A]/10 px-4 py-2 text-sm text-[#241F1A]">Hủy</button><button type="button" disabled={deleteBusy} onClick={confirmDeleteArtwork} className="rounded-xl bg-[#A8321C] hover:bg-[#8E2816] px-4 py-2 text-sm font-semibold text-[#FFFCF6] transition-colors disabled:opacity-60">{deleteBusy ? 'Đang xóa...' : 'Xóa tác phẩm'}</button></div>
        </div>
      </div> : null}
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

const CLAUSE_SNIPPETS: Array<{ title: string; content: string }> = [
  { title: "Phí làm gấp", content: "Đơn cần hoàn thành gấp hơn thời hạn tiêu chuẩn sẽ áp dụng phụ phí thỏa thuận theo mức độ ưu tiên." },
  { title: "Giữ kín (NDA)", content: "Nếu cần bảo mật tuyệt đối và không đăng mẫu công khai trong mọi thời điểm, vui lòng thỏa thuận NDA trước khi ký quỹ." },
  { title: "Tệp nguồn (.PSD /.CLIP)", content: "Sản phẩm mặc định giao định dạng ảnh/PDF phẳng độ phân giải cao; tệp nguồn tách lớp cần thỏa thuận riêng." },
];

const makeClauseId = () => (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `clause-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

function Terms() {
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
      const message = error instanceof Error ? error.message : "Không thể tải cấu hình điều khoản hiện tại.";
      setLoadError(message);
    } finally {
      setLoading(false);
    }
  }, [applyNormalized]);

  useEffect(() => {
    let active = true;
    creatorProfileService
      .getWorkstationState()
      .then((state) => {
        if (active) applyNormalized(normalizeCreatorTerms(state.terms));
      })
      .catch((error) => {
        if (!active) return;
        const message = error instanceof Error ? error.message : "Không thể tải cấu hình điều khoản hiện tại.";
        setLoadError(message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadState, applyNormalized]);

  const canEdit = !loading && !loadError;
  const parsedMultiplier = Number(commercial);
  const multiplierValid = commercial.trim() !== "" && Number.isFinite(parsedMultiplier) && parsedMultiplier >= 1 && parsedMultiplier <= 10;
  const currentSnapshot = toSnapshot(commercial, extended, draftClauses, allowAiReferenceSketch);
  const isDirty = Boolean(savedSnapshot && currentSnapshot !== savedSnapshot);

  const clauseErrorAt = (c: DraftClause): string | null => {
    if (!c.title.trim() && !c.content.trim()) return "Nhập tiêu đề và nội dung hoặc xóa mục trống.";
    if (!c.title.trim()) return "Vui lòng nhập tiêu đề cho điều khoản này.";
    if (c.title.trim().length > 150) return "Tiêu đề tối đa 150 ký tự.";
    if (c.content.trim().length > 1500) return "Nội dung tối đa 1.500 ký tự.";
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
    toast.success(`Đã áp dụng "${preset.label}" (chưa lưu lên hệ thống).`);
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

  const addCustomClause = (preset?: { title: string; content: string }) => {
    if (!canEdit) return;
    if (draftClauses.length >= 10) {
      toast.error("Tối đa 10 điều khoản bổ sung.");
      return;
    }
    setDraftClauses((prev) => [...prev, { id: makeClauseId(), title: preset?.title ?? "", content: preset?.content ?? "" }]);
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
      setSaveError("Hệ số thương mại phải nằm trong khoảng 1.0 đến 10.0.");
      return;
    }
    if (hasInvalidClause) {
      setSaveError("Vui lòng hoàn thiện hoặc xóa điều khoản bổ sung đang bị lỗi.");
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
      toast.success(`Đã lưu điều khoản & bản quyền (v${saved.extended?.version ?? extended.version}).`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Không thể lưu điều khoản.";
      setSaveError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }, [canEdit, saving, multiplierValid, hasInvalidClause, extended, draftClauses, parsedMultiplier, allowAiReferenceSketch, applyNormalized]);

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
        .map((c) => ({ title: c.title.trim() || "Điều khoản bổ sung", content: c.content.trim() })),
    },
    updatedAt,
  };

  const headerActions = (
    <>
      <span className={`rounded-xl px-3 py-2 text-xs font-medium ${isDirty ? "bg-[#8A6A1F]/15 text-[#8A6A1F]" : "bg-[#FFFCF6] text-[#6E6459]"}`}>
        {loading
          ? "Đang tải..."
          : isDirty
            ? "Chưa lưu thay đổi"
            : updatedAt
              ? `v${extended.version} · Đã lưu ${new Date(updatedAt).toLocaleDateString("vi-VN")}`
              : `Phiên bản v${extended.version}`}
      </span>
      {isDirty && (
        <button
          type="button"
          disabled={saving}
          onClick={revertChanges}
          className="inline-flex items-center gap-1.5 rounded-2xl bg-[#F0E7D8] px-3.5 py-2.5 text-xs font-semibold text-[#241F1A] transition hover:bg-[#F0E7D8] disabled:opacity-50"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Hoàn tác </button>
      )}
      <button
        type="button"
        disabled={!canEdit}
        onClick={() => setShowPreview(true)}
        className="inline-flex items-center gap-1.5 rounded-2xl bg-[#F0E7D8] px-4 py-2.5 text-xs font-semibold text-[#A8321C] transition hover:bg-[#F0E7D8] disabled:opacity-45"
      >
        <Eye className="h-3.5 w-3.5" /> Xem trước </button>
      <button
        type="button"
        disabled={!canEdit || saving || !multiplierValid || hasInvalidClause}
        onClick={() => void save()}
        className="rounded-2xl bg-[#B24A26] px-5 py-2.5 text-xs font-bold text-[#F7F2E9] transition hover:bg-[#8C3718] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {saving ? "Đang lưu..." : "Lưu điều khoản"}
      </button>
    </>
  );

  return (
    <Shell view="terms" actions={headerActions}>
      {loadError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#A8321C]/15 px-4 py-3 text-sm text-[#A8321C]">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {loadError}
          </span>
          <button
            type="button"
            onClick={() => void loadState()}
            className="rounded-xl bg-[#F0E7D8] px-3 py-1.5 text-xs font-semibold text-[#241F1A] transition hover:bg-[#F0E7D8]"
          > Thử tải lại </button>
        </div>
      )}

      {saveError && (
        <div role="alert" className="flex items-center gap-2 rounded-2xl bg-[#A8321C]/15 px-4 py-3 text-xs text-[#A8321C]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{saveError}</span>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-2">
        <section className="glass-container rounded-3xl p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-h1 text-balance text-lg font-bold text-[#241F1A]">Bản quyền sử dụng</h2>
              <p className="mt-1.5 text-pretty text-sm text-[#6E6459]">Phụ phí thương mại và quyền khai thác tác phẩm.</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {CREATOR_TERMS_PRESETS.map((preset, idx) => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={!canEdit}
                  onClick={() => requestApplyPreset(idx)}
                  title={preset.description}
                  className="rounded-xl bg-[#F0E7D8] px-3 py-1.5 text-xs font-medium text-[#A8321C] transition hover:bg-[#F0E7D8] disabled:opacity-45"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {pendingPresetIdx !== null && (
            <div className="mt-4 rounded-2xl bg-[#8A6A1F]/10 p-3.5 text-xs text-[#8A6A1F]">
              <p className="font-semibold">Áp dụng &ldquo;{CREATOR_TERMS_PRESETS[pendingPresetIdx]?.label}&rdquo; sẽ thay đổi nội dung hiện tại.</p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button type="button" onClick={() => commitPreset(pendingPresetIdx, true)} className="rounded-xl bg-[#B24A26] px-3 py-1.5 font-bold text-[#F7F2E9]">Áp dụng &amp; giữ điều khoản riêng</button>
                <button type="button" onClick={() => commitPreset(pendingPresetIdx, false)} className="rounded-xl bg-[#F0E7D8] px-3 py-1.5 font-semibold text-[#241F1A]">Ghi đè toàn bộ</button>
                <button type="button" onClick={() => setPendingPresetIdx(null)} className="rounded-xl px-2.5 py-1.5 text-[#746A5F] hover:text-[#241F1A]">Hủy</button>
              </div>
            </div>
          )}

          <div className="mt-6 space-y-3">
            <LicenseRow title="Cá nhân" detail="Dùng cá nhân, phi thương mại" value="1.0× giá gốc" />
            <div className="rounded-2xl bg-[#B24A26]/[.08] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-[#241F1A]">Thương mại</p>
                  <p className="mt-0.5 text-xs text-[#6E6459]">Branding / livestream / kinh doanh</p>
                </div>
                <div className="flex items-center gap-1.5">
                  {[1.5, 2, 2.5].map((presetMult) => (
                    <button
                      key={presetMult}
                      type="button"
                      disabled={!canEdit}
                      onClick={() => setCommercial(String(presetMult))}
                      className={`rounded-lg px-2 py-1 font-mono text-xs transition ${Number(commercial) === presetMult ? "bg-[#B24A26] font-bold text-[#F7F2E9]" : "bg-[#F0E7D8] text-[#6E6459] hover:bg-[#F0E7D8]"}`}
                    >
                      {presetMult}×
                    </button>
                  ))}
                </div>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={10}
                  step="0.1"
                  disabled={!canEdit}
                  value={commercial}
                  onChange={(event) => setCommercial(event.target.value)}
                  aria-label="Hệ số thương mại"
                  className="w-20 rounded-xl border border-[#221E1A]/10 bg-[#FFFCF6] px-3 py-2 text-center font-mono text-sm text-[#241F1A] outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none focus:border-[#B24A26] disabled:opacity-50"
                />
                <span className="text-sm text-[#A8321C]">× giá gốc</span>
              </div>
              {!multiplierValid && (
                <p role="alert" className="mt-2 text-xs text-[#A8321C]">Nhập hệ số từ 1.0 đến 10.0.</p>
              )}
              <label className="mt-4 block text-sm text-[#6E6459]"> Phạm vi thương mại được phép <textarea
                  rows={2}
                  disabled={!canEdit}
                  value={extended.commercialScope ?? ""}
                  onChange={(event) => setExtended((prev) => ({ ...prev, commercialScope: event.target.value }))}
                  className="mt-2 min-h-20 w-full rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-3 text-sm text-[#241F1A] outline-none focus:border-[#B24A26] disabled:opacity-50"
                />
              </label>
            </div>
          </div>

          <div className="mt-4 divide-y divide-[#221E1A]/10 border-t border-[#221E1A]/10 pt-2">
            <Toggle
              label="Cho phép họa sĩ đăng hồ sơ tác phẩm"
              description="Đăng mẫu có dấu chìm lên hồ sơ/MXH sau khi bàn giao."
              checked={Boolean(extended.allowPortfolioDisplay)}
              disabled={!canEdit}
              onChange={(value) => setExtended((prev) => ({ ...prev, allowPortfolioDisplay: value }))}
            />
            <Toggle
              label="Yêu cầu ghi nguồn"
              description="Khách hàng cần ghi tên/tài khoản họa sĩ khi đăng tải tác phẩm."
              checked={Boolean(extended.requireCredit)}
              disabled={!canEdit}
              onChange={(value) => setExtended((prev) => ({ ...prev, requireCredit: value }))}
            />
            <Toggle
              label="Cấm AI training / NFT"
              description="Nghiêm cấm nạp tranh vào mô hình AI hoặc đúc NFT/Crypto."
              checked={Boolean(extended.prohibitAiTraining)}
              disabled={!canEdit}
              onChange={(value) => setExtended((prev) => ({ ...prev, prohibitAiTraining: value }))}
            />
            <Toggle
              label="Chống bán lại tệp gốc (gói Cá nhân)"
              description="Không chuyển nhượng hoặc bán lại tệp khi đặt gói Cá nhân."
              checked={Boolean(extended.prohibitResale)}
              disabled={!canEdit}
              onChange={(value) => setExtended((prev) => ({ ...prev, prohibitResale: value }))}
            />
          </div>
        </section>

        <section className="glass-container rounded-3xl p-6">
          <div>
            <h2 className="font-h1 text-balance text-lg font-bold text-[#241F1A]">Phạm vi vẽ &amp; điều khoản riêng</h2>
            <p className="mt-1.5 text-sm text-[#6E6459]">Nội dung nhận vẽ, giới hạn và các quy định bổ sung của bạn.</p>
          </div>

          <p className="mt-4 rounded-2xl bg-[#FFFCF6] px-3.5 py-2.5 text-xs leading-5 text-[#B8B6C4]">
            <strong className="text-[#241F1A]">Quy chế chung của sàn:</strong> Ký quỹ theo mốc, số lần sửa theo Rate Card, hủy đơn 48h và tự động nghiệm thu 72h áp dụng thống nhất. </p>

          <label className="mt-5 block text-sm text-[#6E6459]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#2F6B63]">
              <ShieldCheck className="h-4 w-4" /> Nhận vẽ (Will Draw) </span>
            <textarea
              disabled={!canEdit}
              value={extended.willDraw ?? ""}
              onChange={(event) => setExtended((prev) => ({ ...prev, willDraw: event.target.value }))}
              className="mt-2 min-h-24 w-full rounded-2xl border border-[#2F6B63]/30 bg-[#FFFCF6] p-3 text-sm text-[#241F1A] outline-none focus:border-[#2F6B63]/40 disabled:opacity-50"
            />
          </label>

          <label className="mt-5 block text-sm text-[#6E6459]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#A8321C]">
              <Ban className="h-4 w-4" /> Từ chối vẽ (Won&apos;t Draw)
            </span>
            <textarea
              disabled={!canEdit}
              value={extended.wontDraw ?? ""}
              onChange={(event) => setExtended((prev) => ({ ...prev, wontDraw: event.target.value }))}
              className="mt-2 min-h-24 w-full rounded-2xl border border-[#A8321C]/30 bg-[#FFFCF6] p-3 text-sm text-[#241F1A] outline-none focus:border-[#A8321C]/40 disabled:opacity-50"
            />
          </label>

          <div className="mt-5 divide-y divide-[#221E1A]/10 border-t border-[#221E1A]/10 pt-2">
            <Toggle
              label="Cho phép khách dùng AI phác thảo reference / Allow clients to use AI reference sketches"
              description="Khách có thể bấm nút AI để sinh ảnh phác thảo bố cục dựa trên brief, trước khi gửi đơn. / Clients can generate a layout sketch from their brief before submitting the order."
              checked={allowAiReferenceSketch}
              disabled={!canEdit}
              onChange={setAllowAiReferenceSketch}
            />
          </div>

          <label className="mt-5 block text-sm text-[#6E6459]">
            Lưu ý &amp; hạn chế sử dụng
            <textarea
              disabled={!canEdit}
              value={extended.usageRestrictions ?? ""}
              onChange={(event) => setExtended((prev) => ({ ...prev, usageRestrictions: event.target.value }))}
              className="mt-2 min-h-20 w-full rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-3 text-sm text-[#241F1A] outline-none focus:border-[#B24A26] disabled:opacity-50"
            />
          </label>

          <div className="mt-6 border-t border-[#221E1A]/10 pt-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-h1 text-base font-bold text-[#241F1A]">Điều khoản bổ sung riêng</h3>
                <p className="mt-0.5 text-pretty text-xs text-[#B8B6C4]">Thêm tối đa 10 điều khoản theo cách làm việc của bạn.</p>
              </div>
              <button
                type="button"
                disabled={!canEdit || draftClauses.length >= 10}
                onClick={() => addCustomClause()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#F0E7D8] px-3 py-2 text-xs font-semibold text-[#A8321C] transition hover:bg-[#F0E7D8] disabled:opacity-45"
              >
                <Plus className="h-3.5 w-3.5" /> Thêm điều khoản </button>
            </div>

            <div className="mb-3 flex flex-wrap gap-1.5">
              {CLAUSE_SNIPPETS.map((snippet) => (
                <button
                  key={snippet.title}
                  type="button"
                  disabled={!canEdit || draftClauses.length >= 10}
                  onClick={() => addCustomClause(snippet)}
                  className="rounded-lg bg-[#FFFCF6] px-2.5 py-1 text-[11px] text-[#6E6459] transition hover:bg-[#F0E7D8] hover:text-[#241F1A] disabled:opacity-45"
                >
                  + {snippet.title}
                </button>
              ))}
            </div>

            {draftClauses.length > 0 && (
              <div className="space-y-3">
                {draftClauses.map((clause, index) => {
                  const clauseErr = clauseErrorAt(clause);
                  return (
                    <article key={clause.id} className="rounded-2xl bg-[#FFFCF6] p-4">
                      <div className="flex items-center justify-between gap-2">
                        <input
                          disabled={!canEdit}
                          maxLength={150}
                          value={clause.title}
                          onChange={(event) => updateCustomClause(clause.id, "title", event.target.value)}
                          placeholder={`Tiêu đề điều khoản #${index + 1}`}
                          className="w-full bg-transparent text-sm font-medium text-[#241F1A] outline-none placeholder:text-[#746A5F]"
                        />
                        <button
                          type="button"
                          disabled={!canEdit}
                          onClick={() => removeCustomClause(clause.id)}
                          aria-label={`Xóa điều khoản ${index + 1}`}
                          className="rounded-xl bg-[#FFFCF6] p-1.5 text-[#B8B6C4] transition hover:text-[#A8321C] disabled:opacity-45"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <textarea
                        disabled={!canEdit}
                        maxLength={1500}
                        value={clause.content}
                        onChange={(event) => updateCustomClause(clause.id, "content", event.target.value)}
                        placeholder="Nội dung chi tiết..."
                        className="mt-3 min-h-20 w-full rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-3 text-sm text-[#241F1A] outline-none focus:border-[#B24A26] disabled:opacity-50"
                      />
                      {clauseErr && <p role="alert" className="mt-2 text-xs text-[#A8321C]">{clauseErr}</p>}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      {showPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#E5D8C2] p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowPreview(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Xem trước điều khoản dịch vụ"
            className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-[#221E1A]/10 bg-[#F0E7D8] shadow-2xl"
          >
            <header className="flex items-center justify-between border-b border-[#221E1A]/10 px-6 py-4">
              <h2 className="font-h1 text-base font-bold text-[#241F1A]">Xem trước hiển thị với khách hàng</h2>
              <button
                type="button"
                onClick={() => setShowPreview(false)}
                aria-label="Đóng xem trước"
                className="rounded-xl bg-[#FFFCF6] p-2 text-[#746A5F] transition hover:bg-[#F0E7D8] hover:text-[#241F1A]"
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
      <div className="grid gap-6 xl:grid-cols-[.8fr_1.2fr]">
        <section className="glass-container rounded-3xl p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <Bot className="h-6 w-6 text-[#B24A26]" />
              <h2 className="mt-4 font-h1 text-lg font-bold text-[#241F1A]">Auto-reply cho chat</h2>
              <p className="mt-2 text-sm text-[#6E6459]">Tự động trả lời ngay khi khách hàng gửi tin nhắn đầu tiên.</p>
            </div>
            <div className="flex items-center gap-2">
              <span className={`text-xs font-medium ${enabled ? 'text-[#B24A26]' : 'text-[#6E6459]'}`}>
                {enabled ? 'Đang bật' : 'Đang tắt'}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={enabled}
                onClick={toggleAutoReply}
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                  enabled ? 'border-[#B24A26] bg-[#B24A26]' : 'border-[#221E1A]/20 bg-[#F0E7D8]'
                }`}
                aria-label="Bật tắt Auto-reply"
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full transition-transform ${
                    enabled ? 'translate-x-6 bg-[#F7F2E9]' : 'translate-x-1 bg-[#FFFCF6]'
                  }`}
                />
              </button>
            </div>
          </div>

          <label className="mt-6 block text-sm text-[#6E6459]"> Mẫu tin nhắn <textarea value={template} onChange={(event) => setTemplate(event.target.value)} className="mt-2 min-h-36 w-full rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-3 text-sm text-[#241F1A] outline-none focus:border-[#B24A26]" />
          </label>
          <button type="button" onClick={saveAutoReply} className="mt-5 w-full rounded-2xl bg-[#B24A26] py-3 text-sm font-bold text-[#F7F2E9]"> Lưu automation </button>
        </section>

        <section>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-h1 text-lg font-bold text-[#241F1A]">FAQ tự động</h2>
              <p className="mt-1 text-sm text-[#6E6459]">Câu trả lời tự động gửi ngay khi khách hỏi câu tương ứng.</p>
            </div>
            <button type="button" onClick={addFaq} className="rounded-xl bg-[#F0E7D8] p-2 text-[#B24A26]" aria-label="Thêm FAQ">
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-3">
            {faqs.map((faq, index) => (
              <article key={faq.id ?? `draft-${index}`} className="rounded-3xl border border-[#221E1A]/10 bg-[#FFFCF6] p-4">
                <input value={faq.q} onChange={(event) => setFaqs((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, q: event.target.value } : item))} className="w-full bg-transparent text-sm font-medium text-[#241F1A] outline-none" />
                <textarea value={faq.a} onChange={(event) => setFaqs((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, a: event.target.value } : item))} className="mt-3 min-h-20 w-full rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-3 text-sm text-[#241F1A] outline-none focus:border-[#B24A26]" />
                <div className="mt-3 flex items-center gap-2">
                  <button type="button" onClick={() => saveFaq(index)} className="rounded-xl bg-[#F0E7D8] px-3 py-2 text-xs text-[#B24A26]"> Lưu FAQ </button>
                  <button
                    type="button"
                    onClick={() => deleteFaq(index)}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#A8321C]/15 px-3 py-2 text-xs text-[#A8321C] hover:bg-[#A8321C]/20"
                    aria-label="Xóa FAQ"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Xóa </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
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
    commissionService.getByCreator()
      .then((items) => { if (active) setCommissions(items); })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Không thể tải đặt vẽ.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const visibleCommissions = commissions.filter((commission) => {
    const matchesStatus = status === 'All' || commission.status === status;
    const term = search.trim().toLocaleLowerCase();
    const matchesSearch = !term || `${commission.title} ${commission.clientName ?? ''} ${commission.clientId}`.toLocaleLowerCase().includes(term);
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
  const statusColors: Record<CommissionStatus, string> = {
    PendingAcceptance: 'bg-[#F0E7D8] text-[#6E6459]',
    InProgress: 'bg-[#2C5A86]/15 text-[#2C5A86]',
    Negotiating: 'bg-[#8A6A1F]/15 text-[#8A6A1F]',
    SubmittedFinal: 'bg-[#2C6A86]/15 text-[#2C6A86]',
    Delivered: 'bg-[#2F6B63]/15 text-[#2F6B63]',
    Completed: 'bg-[#2F6B63]/15 text-[#2F6B63]',
    Cancelled: 'bg-[#A8321C]/15 text-[#A8321C]',
    Disputed: 'bg-[#B24A26]/15 text-[#B24A26]',
  };
  const money = (amount?: number) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount ?? 0);
  const monthStart = new Date(monthCursor.getFullYear(), monthCursor.getMonth(), 1);
  const monthOffset = (monthStart.getDay() + 6) % 7;
  const daysInMonth = new Date(monthCursor.getFullYear(), monthCursor.getMonth() + 1, 0).getDate();
  const calendarCellCount = Math.ceil((monthOffset + daysInMonth) / 7) * 7;
  const calendarDays = Array.from({ length: calendarCellCount }, (_, index) => {
    const day = index - monthOffset + 1;
    return day < 1 || day > daysInMonth ? null : new Date(monthCursor.getFullYear(), monthCursor.getMonth(), day);
  });
  const monthCommissions = visibleCommissions.filter((commission) => {
    if (!commission.deadlineAt) return false;
    const deadline = new Date(commission.deadlineAt);
    return deadline.getFullYear() === monthCursor.getFullYear() && deadline.getMonth() === monthCursor.getMonth();
  });
  const dateKey = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
  const commissionsByDate = new Map<string, Commission[]>();
  for (const commission of monthCommissions) {
    const key = dateKey(new Date(commission.deadlineAt!));
    commissionsByDate.set(key, [...(commissionsByDate.get(key) ?? []), commission]);
  }
  const undatedCommissions = visibleCommissions.filter((commission) => !commission.deadlineAt);
  const monthLabel = monthCursor.toLocaleDateString('vi-VN', { month: 'long', year: 'numeric' });
  const weekdays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  const transactionPercent = (commission: Commission) => {
    const total = commission.finalPrice || commission.totalPrice || commission.price || 0;
    if (!total) return 0;
    const settled = (commission.escrowHeldAmount ?? 0) + (commission.disbursedAmount ?? 0);
    return Math.max(0, Math.min(100, Math.round((settled / total) * 100)));
  };

  return (
    <Shell view="waitlist">
      <section className="overflow-hidden rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6]">
        <div className="grid gap-3 border-b border-[#221E1A]/10 p-4 xl:grid-cols-[minmax(220px,1fr)_220px_auto] xl:items-center">
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={isVie ? 'Tìm tên khách hoặc đặt vẽ' : 'Search client or commission'} className="rounded-xl border border-[#221E1A]/10 bg-[#FFFCF6] px-3 py-2.5 text-sm text-[#241F1A] outline-none focus:border-[#B24A26]" />
          <select value={status} onChange={(event) => setStatus(event.target.value as 'All' | CommissionStatus)} className="rounded-xl border border-[#221E1A]/10 bg-[#FFFCF6] px-3 py-2.5 text-sm text-[#241F1A] outline-none">
            <option value="All">{isVie ? 'Tất cả trạng thái' : 'All statuses'}</option>
            {(Object.keys(statusLabels) as CommissionStatus[]).map((value) => <option key={value} value={value}>{isVie ? statusLabels[value] : COMMISSION_STATUS_EN[value]}</option>)}
          </select>
          <div className="inline-flex w-fit rounded-xl border border-[#221E1A]/10 bg-[#FFFCF6] p-1" role="group" aria-label={isVie ? 'Chế độ hiển thị waitlist' : 'Waitlist display mode'}>
            <button type="button" aria-pressed={view === 'table'} onClick={() => setView('table')} className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium ${view === 'table' ? 'bg-[#B24A26] text-[#F7F2E9]' : 'text-[#6E6459] hover:text-[#241F1A]'}`}><List className="h-4 w-4" />{isVie ? 'Bảng' : 'Table'}</button>
            <button type="button" aria-pressed={view === 'calendar'} onClick={() => setView('calendar')} className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium ${view === 'calendar' ? 'bg-[#B24A26] text-[#F7F2E9]' : 'text-[#6E6459] hover:text-[#241F1A]'}`}><CalendarDays className="h-4 w-4" />{isVie ? 'Lịch tháng' : 'Month calendar'}</button>
          </div>
        </div>
        {loading ? <p className="py-12 text-center text-sm text-[#6E6459]">{isVie ? 'Đang tải đặt vẽ...' : 'Loading commissions...'}</p> : error ? <p className="py-12 text-center text-sm text-[#ff9aa2]">{error}</p> : visibleCommissions.length === 0 ? <p className="py-12 text-center text-sm text-[#6E6459]">{isVie ? 'Không có đặt vẽ phù hợp.' : 'No matching commissions.'}</p> : (
          view === 'table' ? <div className="overflow-x-auto">
            <table className="w-full min-w-[1040px] text-left text-sm">
              <thead className="border-b border-[#221E1A]/10 bg-[#FFFCF6] text-[11px] uppercase tracking-wide text-[#746A5F]"><tr><th className="px-4 py-3 font-medium">{isVie ? 'Khách hàng' : 'Client'}</th><th className="px-4 py-3 font-medium">Commission</th><th className="px-4 py-3 font-medium">{isVie ? 'Trạng thái' : 'Status'}</th><th className="px-4 py-3 font-medium">{isVie ? 'Hạn hoàn thành' : 'Deadline'}</th><th className="px-4 py-3 font-medium">{isVie ? 'Thanh toán' : 'Payment'}</th><th className="px-4 py-3 font-medium">{isVie ? 'Ghi chú' : 'Notes'}</th></tr></thead>
              <tbody className="divide-y divide-[#221E1A]/10">{visibleCommissions.map((commission) => {
                const percent = transactionPercent(commission);
                return <tr key={commission.id} className="align-top hover:bg-[#FFFCF6]">
                  <td className="px-4 py-3.5"><p className="font-medium text-[#241F1A]">{commission.clientName || `Client ${commission.clientId.slice(0, 8)}`}</p><p className="mt-1 font-mono text-[10px] text-[#746A5F]">#{commission.id.slice(0, 8).toUpperCase()}</p></td>
                  <td className="px-4 py-3.5"><Link href={`/workroom/${commission.id}`} className="font-medium text-[#A8321C] hover:text-[#241F1A]">{commission.title}<ChevronRight className="ml-1 inline h-3.5 w-3.5" /></Link></td>
                  <td className="px-4 py-3.5"><span className={`inline-flex rounded-full px-2.5 py-1 text-xs ${statusColors[commission.status]}`}>{isVie ? statusLabels[commission.status] : COMMISSION_STATUS_EN[commission.status]}</span>{commission.status === 'InProgress' ? <p className="mt-1 text-[10px] text-[#746A5F]">Stage {commission.currentStage}</p> : null}</td>
                  <td className="px-4 py-3.5 text-[#6E6459]">{commission.deadlineAt ? new Date(commission.deadlineAt).toLocaleDateString('vi-VN', { month: 'long', day: 'numeric', year: 'numeric' }) : '—'}</td>
                  <td className="px-4 py-3.5"><span className="inline-flex rounded-md bg-[#A8321C]/15 px-2 py-1 text-xs font-medium text-[#A8321C]">{percent}%</span><p className="mt-1 text-[10px] text-[#746A5F]">{money((commission.escrowHeldAmount ?? 0) + (commission.disbursedAmount ?? 0))} / {money(commission.finalPrice || commission.totalPrice || commission.price || 0)}</p></td>
                  <td className="max-w-[240px] px-4 py-3.5 text-xs leading-5 text-[#6E6459]"><p className="line-clamp-2" title={commission.description || ''}>{commission.description || '—'}</p></td>
                </tr>;
              })}</tbody>
            </table>
          </div> : <div className="p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <p className="font-h1 text-base font-semibold capitalize text-[#241F1A]">{monthLabel}</p>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setMonthCursor((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))} className="rounded-lg border border-[#221E1A]/10 p-2 text-[#6E6459] hover:bg-[#F0E7D8]" aria-label="Tháng trước"><ChevronLeft className="h-4 w-4" /></button>
                <button type="button" onClick={() => setMonthCursor(new Date(new Date().getFullYear(), new Date().getMonth(), 1))} className="rounded-lg border border-[#221E1A]/10 px-3 py-2 text-xs text-[#6E6459] hover:bg-[#F0E7D8]">Hôm nay</button>
                <button type="button" onClick={() => setMonthCursor((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))} className="rounded-lg border border-[#221E1A]/10 p-2 text-[#6E6459] hover:bg-[#F0E7D8]" aria-label="Tháng sau"><ChevronRight className="h-4 w-4" /></button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <div className="grid min-w-[720px] grid-cols-7 border-l border-t border-[#221E1A]/10">
                {weekdays.map((weekday) => <div key={weekday} className="border-b border-r border-[#221E1A]/10 bg-[#FFFCF6] px-2 py-2 text-center text-[10px] font-semibold uppercase text-[#746A5F]">{weekday}</div>)}
                {calendarDays.map((date, index) => {
                  const dayCommissions = date ? commissionsByDate.get(dateKey(date)) ?? [] : [];
                  const isToday = date?.toDateString() === new Date().toDateString();
                  return <div key={date ? dateKey(date) : `empty-${index}`} className={`min-h-28 border-b border-r border-[#221E1A]/10 p-2 ${date ? 'bg-[#FFFCF6]/60' : 'bg-[#F0E7D8]/10'}`}>
                    {date ? <><span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs ${isToday ? 'bg-[#B24A26] font-bold text-[#F7F2E9]' : 'text-[#6E6459]'}`}>{date.getDate()}</span><div className="mt-1 space-y-1">{dayCommissions.slice(0, 3).map((commission) => <Link key={commission.id} href={`/workroom/${commission.id}`} title={`${commission.clientName || 'Client'} · ${commission.title}`} className={`block truncate rounded px-1.5 py-1 text-[10px] ${statusColors[commission.status]}`}>{commission.clientName || commission.title}</Link>)}{dayCommissions.length > 3 ? <p className="px-1 text-[10px] text-[#746A5F]">+{dayCommissions.length - 3} more</p> : null}</div></> : null}
                  </div>;
                })}
              </div>
            </div>
            {undatedCommissions.length ? <section className="mt-5 border-t border-[#221E1A]/10 pt-4"><h3 className="text-xs font-semibold uppercase tracking-wider text-[#746A5F]">Chưa có hạn chót <span className="ml-1 text-[#6E6459]">{undatedCommissions.length}</span></h3><div className="mt-2 divide-y divide-[#221E1A]/10">{undatedCommissions.map((commission) => <Link key={commission.id} href={`/workroom/${commission.id}`} className="flex items-center justify-between gap-3 py-3 text-sm hover:bg-[#FFFCF6]"><span className="min-w-0 truncate text-[#241F1A]">{commission.title}<span className="ml-2 text-xs text-[#746A5F]">{commission.clientName || `Client ${commission.clientId.slice(0, 8)}`}</span></span><span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] ${statusColors[commission.status]}`}>{statusLabels[commission.status]}</span></Link>)}</div></section> : null}
            {!monthCommissions.length && !undatedCommissions.length ? <p className="py-10 text-center text-sm text-[#746A5F]">Không có hạn chót trong tháng này.</p> : null}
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
