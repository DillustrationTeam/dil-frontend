'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  ArrowUpCircle,
  Edit3,
  GitMerge,
  Plus,
  RefreshCw,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { getErrorMessage } from '@/lib/api-error';
import { useLanguage } from '@/context/language-context';
import type { CategoryDto } from '@/features/marketplace/services/categories.service';
import {
  adminCategoriesService,
  type TrendingTagDto,
  type UpsertCategoryRequest,
} from '@/features/admin/services/categories.service';
import { AdminDataTable, AdminTableColumn } from '@/features/admin/components/shared/admin-data-table';
import { ChevronLeftIcon, ChevronRightIcon } from '@/features/admin/components/shared/admin-icons';
import { AdminModal } from '@/features/admin/components/shared/admin-modal';
import { StatusBadge } from '@/features/admin/components/shared/status-badge';

const EMPTY_FORM: UpsertCategoryRequest = {
  name: '',
  slug: '',
  description: '',
  displayOrder: 0,
  isActive: true,
};

const CAT_PAGE_SIZE = 8;
const TAG_PAGE_SIZE = 12;

export function CategoryManagementConsole() {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [categorySearch, setCategorySearch] = useState('');
  const [categoryStatusFilter, setCategoryStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [catPage, setCatPage] = useState(0);
  const [trendingTags, setTrendingTags] = useState<TrendingTagDto[]>([]);
  const [tagSearch, setTagSearch] = useState('');
  const [tagPage, setTagPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Category modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CategoryDto | null>(null);
  const [form, setForm] = useState<UpsertCategoryRequest>(EMPTY_FORM);

  // Tag merge state
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [targetTagId, setTargetTagId] = useState<string>('');
  const [merging, setMerging] = useState(false);

  const categoryFormRef = useRef<HTMLFormElement>(null);
  const promoteFormRef = useRef<HTMLFormElement>(null);

  // Tag promote modal state
  const [promotingTag, setPromotingTag] = useState<TrendingTagDto | null>(null);
  const [promoteName, setPromoteName] = useState('');
  const [promoteDesc, setPromoteDesc] = useState('');
  const [assignOnlyUnassigned, setAssignOnlyUnassigned] = useState(true);
  const [deleteTagAfterPromote, setDeleteTagAfterPromote] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminCategoriesService.getOverview(40);
      setCategories(data.categories);
      setTrendingTags(data.trendingTags);
    } catch (err) {
      toast.error(getErrorMessage(err, isVie ? 'Không tải được danh mục và Trending Tags.' : 'Unable to load categories and trending tags.'));
    } finally {
      setLoading(false);
    }
  }, [isVie]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const openCreateModal = () => {
    setEditingCategory(null);
    setForm({
      ...EMPTY_FORM,
      displayOrder: categories.length + 1,
    });
    setModalOpen(true);
  };

  const openEditModal = (cat: CategoryDto) => {
    setEditingCategory(cat);
    setForm({
      name: cat.name,
      slug: cat.slug,
      description: cat.description ?? '',
      displayOrder: cat.displayOrder,
      isActive: cat.isActive,
    });
    setModalOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error(isVie ? 'Vui lòng nhập tên danh mục.' : 'Please enter a category name.');
      return;
    }

    setBusy(true);
    try {
      const payload: UpsertCategoryRequest = {
        name: form.name.trim(),
        slug: form.slug?.trim() || null,
        description: form.description?.trim() || null,
        displayOrder: Number(form.displayOrder) || 0,
        isActive: form.isActive,
      };
      if (editingCategory) {
        await adminCategoriesService.updateCategory(editingCategory.id, payload);
        toast.success(isVie ? 'Đã cập nhật danh mục.' : 'Category updated.');
      } else {
        await adminCategoriesService.createCategory(payload);
        toast.success(isVie ? 'Đã tạo danh mục mới.' : 'Category created.');
      }
      setModalOpen(false);
      await loadOverview();
    } catch (err) {
      toast.error(getErrorMessage(err, isVie ? 'Không thể lưu danh mục.' : 'Unable to save category.'));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCategory = async (cat: CategoryDto) => {
    const confirmMsg = isVie
      ? `Xóa danh mục "${cat.name}"? Các tác phẩm thuộc danh mục này sẽ chuyển về chưa phân loại.`
      : `Delete category "${cat.name}"? Artworks in this category will become uncategorized.`;
    if (!window.confirm(confirmMsg)) {
      return;
    }
    setBusy(true);
    try {
      await adminCategoriesService.deleteCategory(cat.id);
      toast.success(isVie ? `Đã xóa danh mục "${cat.name}".` : `Deleted category "${cat.name}".`);
      await loadOverview();
    } catch (err) {
      toast.error(getErrorMessage(err, isVie ? 'Không thể xóa danh mục.' : 'Unable to delete category.'));
    } finally {
      setBusy(false);
    }
  };

  const toggleSelectTag = (tagId: string) => {
    setSelectedTagIds((prev) => {
      const next = prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId];
      if (!next.includes(targetTagId)) {
        setTargetTagId(next[0] ?? '');
      }
      return next;
    });
  };

  const filteredCategories = useMemo(() => {
    const q = categorySearch.trim().toLowerCase();
    return categories.filter((cat) => {
      if (categoryStatusFilter === 'active' && !cat.isActive) return false;
      if (categoryStatusFilter === 'inactive' && cat.isActive) return false;
      if (q && !cat.name.toLowerCase().includes(q) && !cat.slug.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [categories, categorySearch, categoryStatusFilter]);

  const catTotalPages = Math.max(1, Math.ceil(filteredCategories.length / CAT_PAGE_SIZE));
  const safeCatPage = Math.min(catPage, catTotalPages - 1);
  const pagedCategories = useMemo(
    () => filteredCategories.slice(safeCatPage * CAT_PAGE_SIZE, (safeCatPage + 1) * CAT_PAGE_SIZE),
    [filteredCategories, safeCatPage],
  );

  const filteredTrendingTags = useMemo(() => {
    const q = tagSearch.trim().toLowerCase().replace(/^#+/, '');
    if (!q) return trendingTags;
    return trendingTags.filter((t) => t.name.toLowerCase().includes(q));
  }, [trendingTags, tagSearch]);

  const tagTotalPages = Math.max(1, Math.ceil(filteredTrendingTags.length / TAG_PAGE_SIZE));
  const safeTagPage = Math.min(tagPage, tagTotalPages - 1);
  const pagedTrendingTags = useMemo(
    () => filteredTrendingTags.slice(safeTagPage * TAG_PAGE_SIZE, (safeTagPage + 1) * TAG_PAGE_SIZE),
    [filteredTrendingTags, safeTagPage],
  );

  const selectedTags = useMemo(
    () => trendingTags.filter((t) => selectedTagIds.includes(t.tagId)),
    [trendingTags, selectedTagIds]
  );

  const handleMergeTags = async () => {
    if (selectedTagIds.length < 2 || !targetTagId) {
      toast.error(isVie ? 'Chọn ít nhất 2 tag và 1 tag đích để gộp.' : 'Select at least 2 tags and 1 target tag to merge.');
      return;
    }
    const sourceIds = selectedTagIds.filter((id) => id !== targetTagId);
    if (sourceIds.length === 0) {
      toast.error(isVie ? 'Cần ít nhất 1 tag nguồn khác tag đích.' : 'Select at least 1 source tag different from the target tag.');
      return;
    }

    setMerging(true);
    try {
      const result = await adminCategoriesService.mergeTags(sourceIds, targetTagId);
      toast.success(
        isVie
          ? `Đã gộp ${sourceIds.length} tag (${result.affectedArtworks} tác phẩm được cập nhật).`
          : `Merged ${sourceIds.length} tag(s) (${result.affectedArtworks} artwork(s) updated).`
      );
      setSelectedTagIds([]);
      setTargetTagId('');
      await loadOverview();
    } catch (err) {
      toast.error(getErrorMessage(err, isVie ? 'Không thể gộp tag.' : 'Unable to merge tags.'));
    } finally {
      setMerging(false);
    }
  };

  const openPromoteModal = (tag: TrendingTagDto) => {
    setPromotingTag(tag);
    setPromoteName(tag.name);
    setPromoteDesc(isVie ? `Danh mục mở rộng từ tag #${tag.name}` : `Category promoted from tag #${tag.name}`);
    setAssignOnlyUnassigned(true);
    setDeleteTagAfterPromote(false);
  };

  const handleConfirmPromote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promotingTag || !promoteName.trim()) return;

    setBusy(true);
    try {
      const result = await adminCategoriesService.promoteTag(promotingTag.tagId, {
        categoryName: promoteName.trim(),
        description: promoteDesc.trim() || null,
        displayOrder: categories.length + 1,
        assignOnlyUnassigned,
        deleteTagAfterPromote,
      });
      toast.success(
        isVie
          ? `Đã thăng hạng "${result.category.name}" và gán cho ${result.assignedArtworks} tác phẩm.`
          : `Promoted "${result.category.name}" and assigned to ${result.assignedArtworks} artwork(s).`
      );
      setPromotingTag(null);
      await loadOverview();
    } catch (err) {
      toast.error(getErrorMessage(err, isVie ? 'Không thể thăng hạng tag.' : 'Unable to promote tag.'));
    } finally {
      setBusy(false);
    }
  };

  const categoryColumns: AdminTableColumn<CategoryDto>[] = [
    { key: 'order', label: isVie ? 'Thứ tự' : 'Order', render: (cat) => <span>#{cat.displayOrder}</span> },
    { key: 'name', label: isVie ? 'Tên danh mục' : 'Category Name', render: (cat) => <b>{cat.name}</b> },
    { key: 'slug', label: 'Slug', render: (cat) => <span className="tag">{cat.slug}</span> },
    {
      key: 'description',
      label: isVie ? 'Mô tả' : 'Description',
      render: (cat) => cat.description || <span className="muted">{isVie ? 'Chưa có mô tả' : 'No description'}</span>,
    },
    { key: 'artworkCount', label: isVie ? 'Số tranh' : 'Artworks', numeric: true, render: (cat) => cat.artworkCount },
    {
      key: 'status',
      label: isVie ? 'Trạng thái' : 'Status',
      render: (cat) => <StatusBadge label={cat.isActive ? (isVie ? 'Đang bật' : 'Active') : isVie ? 'Tạm ẩn' : 'Hidden'} tone={cat.isActive ? 'g' : 'n'} />,
    },
    {
      key: 'actions',
      label: isVie ? 'Thao tác' : 'Actions',
      numeric: true,
      render: (cat) => (
        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
          <button type="button" className="btn sm" onClick={() => openEditModal(cat)}>
            <Edit3 className="w-3 h-3" />
            {isVie ? 'Sửa' : 'Edit'}
          </button>
          <button type="button" className="btn sm danger" disabled={busy} onClick={() => void handleDeleteCategory(cat)}>
            <Trash2 className="w-3 h-3" />
            {isVie ? 'Xóa' : 'Delete'}
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="wrap">
      <div className="head">
        <div>
          <div className="crumb">{isVie ? 'Nội dung' : 'Content'}</div>
          <h1>{isVie ? 'Quản lý Danh mục lớn & Trending Tags' : 'Category & Trending Tag Management'}</h1>
        </div>

        <div className="tools">
          <button type="button" className="btn" onClick={() => void loadOverview()} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {isVie ? 'Làm mới' : 'Refresh'}
          </button>
          <button type="button" className="btn primary" onClick={openCreateModal}>
            <Plus className="w-4 h-4" />
            {isVie ? 'Thêm danh mục lớn' : 'Add Category'}
          </button>
        </div>
      </div>

      <AdminDataTable<CategoryDto>
        title={isVie ? 'Danh mục lớn' : 'Broad categories'}
        rows={pagedCategories}
        rowKey={(cat) => cat.id}
        columns={categoryColumns}
        totalCount={filteredCategories.length}
        page={safeCatPage}
        pageSize={CAT_PAGE_SIZE}
        onPageChange={setCatPage}
        searchValue={categorySearch}
        onSearchChange={(v) => {
          setCategorySearch(v);
          setCatPage(0);
        }}
        searchPlaceholder={isVie ? 'Tìm theo tên hoặc slug...' : 'Search by name or slug...'}
        tabs={[
          { key: 'all', label: isVie ? 'Tất cả' : 'All', count: categories.length },
          { key: 'active', label: isVie ? 'Đang bật' : 'Active', count: categories.filter((c) => c.isActive).length },
          { key: 'inactive', label: isVie ? 'Tạm ẩn' : 'Hidden', count: categories.filter((c) => !c.isActive).length },
        ]}
        activeTab={categoryStatusFilter}
        onTabChange={(key) => {
          setCategoryStatusFilter(key as 'all' | 'active' | 'inactive');
          setCatPage(0);
        }}
        loading={loading}
        emptyTitle={isVie ? 'Chưa có danh mục nào' : 'No categories yet'}
        labels={
          isVie
            ? undefined
            : {
                results: 'results',
                noResults: '0 results',
                selectedPrefix: 'Selected',
                clearSelection: 'Clear',
                loading: 'Loading…',
                prevPage: 'Previous page',
                nextPage: 'Next page',
                selectAll: 'Select all',
                selectRow: 'Select row',
                range: (from, to, total) => `${from}–${to} of ${total.toLocaleString('en-US')}`,
                page: (p, totalPages) => `Page ${p} of ${totalPages}`,
              }
        }
      />

      {/* Section 2: Trending Tags & 1-Click Merge / Promote */}
      <section className="card panel" style={{ marginTop: 4 }}>
        <div className="ph ph-center" style={{ borderBottom: '1px solid var(--line)', paddingBottom: 12, marginBottom: 14 }}>
          <div>
            <h2 className="strong flex items-center gap-2" style={{ margin: 0 }}>
              <Tag className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              <span>Trending Tags ({filteredTrendingTags.length}/{trendingTags.length})</span>
            </h2>
            <p className="muted" style={{ fontSize: 12.5, margin: '4px 0 0' }}>
              {isVie
                ? 'Theo dõi các tag con có nhiều tác phẩm nhất để gộp các tag trùng nghĩa hoặc thăng hạng thành danh mục lớn.'
                : 'Monitor sub-tags with the most artworks to merge duplicates or promote them into broad categories.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-56 sm:flex-initial">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#746A5F]" />
              <input
                type="text"
                value={tagSearch}
                onChange={(e) => {
                  setTagSearch(e.target.value);
                  setTagPage(0);
                }}
                placeholder={isVie ? 'Tìm tag...' : 'Search tags...'}
                aria-label={isVie ? 'Tìm trending tag' : 'Search trending tags'}
                className="admin-cat-control w-full rounded-xl border border-[#221E1A]/10 bg-[#FFFCF6] py-1.5 pl-8 pr-7 text-xs text-[#241F1A] placeholder:text-[#746A5F] outline-none focus:border-[#B24A26]"
              />
              {tagSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setTagSearch('');
                    setTagPage(0);
                  }}
                  aria-label={isVie ? 'Xóa tìm kiếm' : 'Clear search'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#746A5F] hover:text-[#241F1A] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

          {selectedTagIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#B24A26]/35 bg-[#B24A26]/10 px-3 py-2 text-xs">
              <span className="font-semibold text-[#241F1A]">
                {isVie ? `Đã chọn ${selectedTagIds.length} tag · Gộp vào:` : `${selectedTagIds.length} selected · Merge into:`}
              </span>
              <select
                value={targetTagId}
                onChange={(e) => setTargetTagId(e.target.value)}
                className="rounded-lg border border-[#221E1A]/10 bg-[#F0E7D8] px-2.5 py-1 text-xs text-[#241F1A] outline-none focus:border-[#B24A26]"
              >
                {selectedTags.map((t) => (
                  <option key={t.tagId} value={t.tagId}>
                    #{t.name} ({t.artworkCount} {isVie ? 'tranh' : 'artworks'})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={selectedTagIds.length < 2 || merging}
                onClick={() => void handleMergeTags()}
                className="inline-flex items-center gap-1 rounded-lg bg-[#B24A26] hover:bg-[#8C3718] px-3 py-1 font-bold text-[#F7F2E9] disabled:opacity-40 cursor-pointer"
              >
                <GitMerge className="w-3.5 h-3.5" />
                <span>{merging ? (isVie ? 'Đang gộp...' : 'Merging...') : (isVie ? '1-Click Gộp Tag' : '1-Click Merge Tags')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedTagIds([]);
                  setTargetTagId('');
                }}
                className="p-1 text-[#6E6459] hover:text-[#241F1A] cursor-pointer"
                title={isVie ? 'Bỏ chọn' : 'Clear selection'}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          </div>
        </div>

        {loading ? (
          <div className="py-10 text-center text-xs text-[#6E6459]">
            {isVie ? 'Đang tải Trending Tags...' : 'Loading trending tags...'}
          </div>
        ) : trendingTags.length === 0 ? (
          <p className="py-10 text-center text-xs text-[#6E6459]">
            {isVie ? 'Chưa có tag nào được gắn trên tác phẩm.' : 'No tags attached to artworks yet.'}
          </p>
        ) : filteredTrendingTags.length === 0 ? (
          <p className="py-10 text-center text-xs text-[#6E6459]">
            {isVie ? 'Không tìm thấy tag phù hợp.' : 'No matching tags found.'}
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {pagedTrendingTags.map((tag) => {
              const checked = selectedTagIds.includes(tag.tagId);
              return (
                <div
                  key={tag.tagId}
                  className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition ${
                    checked
                      ? 'border-[#B24A26]/60 bg-[#B24A26]/10'
                      : 'border-[#221E1A]/10 bg-[#F0E7D8]/25 hover:border-[#221E1A]/20'
                  }`}
                >
                  <label className="flex items-center gap-2.5 min-w-0 cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSelectTag(tag.tagId)}
                      className="h-4 w-4 accent-[#B24A26] shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[#241F1A]">#{tag.name}</p>
                      <p className="text-[11px] text-[#6E6459]">
                        {tag.artworkCount} {isVie ? 'tác phẩm' : 'artworks'}
                        {tag.isAiGenerated ? (isVie ? ' · AI gợi ý' : ' · AI suggested') : ''}
                      </p>
                    </div>
                  </label>

                  <button
                    type="button"
                    onClick={() => openPromoteModal(tag)}
                    title={isVie ? 'Thăng hạng tag thành danh mục lớn' : 'Promote tag to broad category'}
                    className="inline-flex items-center gap-1 shrink-0 rounded-xl border border-[#2F6B63]/40 bg-[#2F6B63]/10 hover:bg-[#2F6B63]/20 px-2.5 py-1.5 text-[11px] font-semibold text-[#2F6B63] transition cursor-pointer"
                  >
                    <ArrowUpCircle className="w-3.5 h-3.5" />
                    <span>{isVie ? 'Thăng hạng' : 'Promote'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
        <div className="tfoot" style={{ margin: '14px -20px -18px', borderTop: '1px solid var(--line)' }}>
          <span>
            {filteredTrendingTags.length
              ? `${safeTagPage * TAG_PAGE_SIZE + 1}–${Math.min(filteredTrendingTags.length, (safeTagPage + 1) * TAG_PAGE_SIZE)} ${isVie ? 'trên' : 'of'} ${filteredTrendingTags.length.toLocaleString(isVie ? 'vi-VN' : 'en-US')}`
              : isVie
                ? '0 kết quả'
                : '0 results'}
          </span>
          <div className="pg">
            <button
              type="button"
              className="btn"
              aria-label={isVie ? 'Trang trước' : 'Previous page'}
              disabled={safeTagPage <= 0}
              onClick={() => setTagPage((p) => Math.max(0, p - 1))}
            >
              <ChevronLeftIcon />
            </button>
            <button
              type="button"
              className="btn"
              aria-label={isVie ? 'Trang sau' : 'Next page'}
              disabled={safeTagPage >= tagTotalPages - 1}
              onClick={() => setTagPage((p) => Math.min(tagTotalPages - 1, p + 1))}
            >
              <ChevronRightIcon />
            </button>
            <span style={{ marginLeft: 4 }}>
              {isVie ? `Trang ${safeTagPage + 1} / ${tagTotalPages}` : `Page ${safeTagPage + 1} / ${tagTotalPages}`}
            </span>
          </div>
        </div>
      </section>

      {/* Create / Edit Category Modal */}
      <AdminModal
        open={modalOpen}
        onClose={() => !busy && setModalOpen(false)}
        title={editingCategory ? (isVie ? 'Cập nhật danh mục lớn' : 'Edit Category') : isVie ? 'Tạo danh mục lớn mới' : 'Create New Category'}
        cancelLabel={isVie ? 'Hủy' : 'Cancel'}
        confirmLabel={isVie ? 'Lưu danh mục' : 'Save Category'}
        loadingLabel={isVie ? 'Đang xử lý…' : 'Processing…'}
        confirmLoading={busy}
        onConfirm={() => categoryFormRef.current?.requestSubmit()}
      >
        <form ref={categoryFormRef} onSubmit={handleSaveCategory} className="form">
          <div className="field">
            <label>{isVie ? 'Tên danh mục *' : 'Category Name *'}</label>
            <input
              required
              maxLength={100}
              className="inp"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder={isVie ? 'Ví dụ: Anime / Manga' : 'e.g. Anime / Manga'}
            />
          </div>

          <div className="field">
            <label>{isVie ? 'Slug (tùy chọn, tự tạo nếu để trống)' : 'Slug (optional, auto-generated if blank)'}</label>
            <input
              maxLength={120}
              className="inp"
              value={form.slug ?? ''}
              onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))}
              placeholder="anime-manga"
            />
          </div>

          <div className="field">
            <label>{isVie ? 'Mô tả ngắn' : 'Short Description'}</label>
            <textarea
              maxLength={500}
              rows={3}
              className="inp"
              value={form.description ?? ''}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder={isVie ? 'Mô tả gu tranh của danh mục...' : 'Describe the art style of this category...'}
            />
          </div>

          <div className="frow">
            <div className="field">
              <label>{isVie ? 'Thứ tự hiển thị' : 'Display Order'}</label>
              <input
                type="number"
                min={0}
                className="inp"
                value={form.displayOrder}
                onChange={(e) => setForm((f) => ({ ...f, displayOrder: Number(e.target.value) || 0 }))}
              />
            </div>
            <label className="chk-row" style={{ alignSelf: 'end', paddingBottom: 10 }}>
              <input
                type="checkbox"
                className="cbx"
                checked={form.isActive}
                onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
              />
              {isVie ? 'Đang hoạt động' : 'Active'}
            </label>
          </div>
        </form>
      </AdminModal>

      {/* Promote Tag to Category Modal */}
      <AdminModal
        open={!!promotingTag}
        onClose={() => !busy && setPromotingTag(null)}
        title={promotingTag ? (isVie ? `Thăng hạng tag #${promotingTag.name}` : `Promote tag #${promotingTag.name}`) : ''}
        description={
          promotingTag
            ? isVie
              ? `Tạo danh mục lớn mới (hoặc kích hoạt nếu đã tồn tại) và tự động gắn vào các tác phẩm đang có tag #${promotingTag.name} (${promotingTag.artworkCount} tranh).`
              : `Create a new broad category (or activate if it already exists) and automatically assign it to artworks tagged #${promotingTag.name} (${promotingTag.artworkCount} artworks).`
            : undefined
        }
        cancelLabel={isVie ? 'Hủy' : 'Cancel'}
        confirmLabel={isVie ? 'Xác nhận thăng hạng' : 'Confirm Promote'}
        loadingLabel={isVie ? 'Đang xử lý…' : 'Processing…'}
        confirmLoading={busy}
        onConfirm={() => promoteFormRef.current?.requestSubmit()}
      >
        {promotingTag ? (
          <form ref={promoteFormRef} onSubmit={handleConfirmPromote} className="form">
            <div className="field">
              <label>{isVie ? 'Tên danh mục lớn *' : 'Category Name *'}</label>
              <input required maxLength={100} className="inp" value={promoteName} onChange={(e) => setPromoteName(e.target.value)} />
            </div>

            <div className="field">
              <label>{isVie ? 'Mô tả ngắn' : 'Short Description'}</label>
              <input maxLength={500} className="inp" value={promoteDesc} onChange={(e) => setPromoteDesc(e.target.value)} />
            </div>

            <label className="chk-row">
              <input
                type="checkbox"
                className="cbx"
                checked={assignOnlyUnassigned}
                onChange={(e) => setAssignOnlyUnassigned(e.target.checked)}
              />
              {isVie
                ? 'Chỉ gán cho tranh chưa có danh mục lớn (giữ nguyên các tranh đã phân loại trước đó)'
                : 'Only assign to uncategorized artworks (keep existing category assignments)'}
            </label>

            <label className="chk-row">
              <input
                type="checkbox"
                className="cbx"
                checked={deleteTagAfterPromote}
                onChange={(e) => setDeleteTagAfterPromote(e.target.checked)}
              />
              {isVie
                ? `Xóa tag #${promotingTag.name} khỏi hệ thống sau khi thăng hạng`
                : `Delete tag #${promotingTag.name} from the system after promoting`}
            </label>
          </form>
        ) : null}
      </AdminModal>
    </div>
  );
}
