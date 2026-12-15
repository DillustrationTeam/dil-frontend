'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import axios from 'axios';
import toast from 'react-hot-toast';
import { z } from 'zod';
import {
  Plus,
  Trash2,
  Package,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Upload,
  Image as ImageIcon,
  Layers,
  X,
  Loader2,
  Check,
} from 'lucide-react';
import { CreatorAddonManager } from './creator-addon-manager';
import { creatorProfileService } from '@/features/creator-studio/services/creator-profile.service';
import { categoriesService, type CategoryDto } from '@/features/marketplace/services/categories.service';
import type { ArtworkDto } from '@/features/creator-studio/types/creator-profile.types';
import { extractErrorMessage } from '@/lib/api-client';
import { useLanguage } from '@/context/language-context';
import {
  creatorRateCardService,
  RateCardPackage,
  getPackageSlotInfo,
} from '@/features/creator-studio/services/creator-rate-card.service';

const rateCardSchema = z
  .array(
    z.object({
      id: z.string(),
      name: z.string().trim().min(1).max(100),
      description: z.string().trim().max(2000).nullable().optional(),
      price: z.number(),
      maxRevisions: z.number().int().min(0).max(20).optional(),
      extraRevisionPrice: z.number().int().min(0).max(100_000_000).optional(),
      maxSlots: z.number().int().min(0).max(100).nullable().optional(),
      categoryId: z.string().nullable().optional(),
      categoryName: z.string().nullable().optional(),
      sampleUrls: z.array(z.string().min(1)).max(10).optional(),
      milestones: z
        .array(
          z.object({
            sequence: z.number().int().positive(),
            title: z.string().trim().min(1).max(200),
            price: z.number().int().positive().max(1_000_000_000_000),
            maxRevisions: z.number().int().min(0).max(20),
          })
        )
        .min(1)
        .max(10),
    })
  )
  .max(10);

const money = (value: number) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value);

const inputBase =
  'w-full rounded-xl border border-[#221E1A]/10 bg-[#F0E7D8] px-3.5 py-2.5 text-xs text-[#241F1A] placeholder:text-[#746A5F] outline-none focus:border-[#B24A26] transition';
const labelBase = 'block text-[11px] font-medium text-[#746A5F] mb-1';

export function CreatorRateCardManager() {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [tab, setTab] = useState<'packages' | 'addons'>('packages');
  const [packages, setPackages] = useState<RateCardPackage[]>([]);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [slotLimitEnabled, setSlotLimitEnabled] = useState(false);
  const [togglingSlotLimit, setTogglingSlotLimit] = useState(false);
  const savedSlotLimitsRef = useRef<Record<string, number | null>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [hasProfile, setHasProfile] = useState(false);
  const [error, setError] = useState('');
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});

  // Sample Upload State
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [activeUploadPkgId, setActiveUploadPkgId] = useState<string | null>(null);
  const [uploadingPkgId, setUploadingPkgId] = useState<string | null>(null);

  // Portfolio Picker State
  const [pickerPkgId, setPickerPkgId] = useState<string | null>(null);
  const [portfolioArtworks, setPortfolioArtworks] = useState<ArtworkDto[]>([]);
  const [loadingPortfolio, setLoadingPortfolio] = useState(false);
  const [selectedArtworkUrls, setSelectedArtworkUrls] = useState<string[]>([]);

  const handleTriggerUpload = (pkgId: string) => {
    setActiveUploadPkgId(pkgId);
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeUploadPkgId) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Vui lòng chọn tệp hình ảnh (PNG, JPG, WEBP).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Dung lượng ảnh tối đa 10MB.');
      return;
    }

    setUploadingPkgId(activeUploadPkgId);
    try {
      const url = await creatorProfileService.uploadArtworkImage(file, 'Đang tải ảnh mẫu lên');
      const targetPkg = packages.find((p) => p.id === activeUploadPkgId);
      const current = targetPkg?.sampleUrls ?? [];
      if (current.length >= 10) {
        toast.error('Tối đa 10 ảnh mẫu cho mỗi gói.');
        return;
      }
      updatePackage(activeUploadPkgId, { sampleUrls: [...current, url] });
      toast.success('Đã tải ảnh mẫu lên!');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không tải được ảnh lên.'));
    } finally {
      setUploadingPkgId(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const removeSample = (pkgId: string, sampleIndex: number) => {
    const targetPkg = packages.find((p) => p.id === pkgId);
    const current = targetPkg?.sampleUrls ?? [];
    updatePackage(pkgId, { sampleUrls: current.filter((_, idx) => idx !== sampleIndex) });
  };

  const openPortfolioPicker = async (pkgId: string) => {
    setPickerPkgId(pkgId);
    setSelectedArtworkUrls([]);
    if (portfolioArtworks.length === 0) {
      setLoadingPortfolio(true);
      try {
        const arts = await creatorProfileService.getMyArtworks();
        setPortfolioArtworks(arts);
      } catch {
        toast.error('Không tải được danh sách tác phẩm.');
      } finally {
        setLoadingPortfolio(false);
      }
    }
  };

  const toggleSelectArtwork = (url: string) => {
    setSelectedArtworkUrls((prev) =>
      prev.includes(url) ? prev.filter((u) => u !== url) : [...prev, url]
    );
  };

  const confirmPortfolioSelection = () => {
    if (!pickerPkgId) return;
    const targetPkg = packages.find((p) => p.id === pickerPkgId);
    const current = targetPkg?.sampleUrls ?? [];
    const newUrls = selectedArtworkUrls.filter((url) => !current.includes(url));
    const combined = [...current, ...newUrls].slice(0, 10);
    updatePackage(pickerPkgId, { sampleUrls: combined });
    setPickerPkgId(null);
    toast.success(`Đã gắn ${newUrls.length} ảnh mẫu vào gói.`);
  };

  const toggleCollapse = (id: string) => {
    setCollapsedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const allCollapsed = packages.length > 0 && packages.every((p) => collapsedIds[p.id]);

  const toggleAllCollapse = () => {
    if (allCollapsed) {
      setCollapsedIds({});
    } else {
      const next: Record<string, boolean> = {};
      packages.forEach((p) => {
        next[p.id] = true;
      });
      setCollapsedIds(next);
    }
  };

  useEffect(() => {
    const loadData = async () => {
      try {
        const profile = await creatorProfileService.getMyProfile();
        setHasProfile(true);
        const cardPackages = await creatorRateCardService.get(profile.id);
        setPackages(cardPackages);
        setSlotLimitEnabled(cardPackages.some((pkg) => pkg.maxSlots !== null && pkg.maxSlots !== undefined));
      } catch (cause) {
        if (axios.isAxiosError(cause) && cause.response?.status === 400) {
          setError('Tài khoản này chưa có hồ sơ họa sĩ. Hãy tạo hồ sơ trước khi lưu bảng giá.');
        } else {
          setError('Không tải được bảng giá. Vui lòng tải lại trang.');
        }
        setHasProfile(false);
      } finally {
        setLoading(false);
      }
    };

    void loadData();
    categoriesService.getCategories().then(setCategories).catch(() => undefined);
  }, []);

  const toggleSlotLimit = async () => {
    const nextEnabled = !slotLimitEnabled;
    if (!nextEnabled) {
      const snapshot: Record<string, number | null> = {};
      for (const pkg of packages) snapshot[pkg.id] = pkg.maxSlots ?? null;
      savedSlotLimitsRef.current = snapshot;
    }

    const updatedPackages = packages.map((pkg) => {
      const price = (pkg.milestones ?? []).reduce((sum, stage) => sum + stage.price, 0);
      if (!nextEnabled) {
        return { ...pkg, price, maxSlots: null };
      }
      const restored = savedSlotLimitsRef.current[pkg.id];
      const nextMaxSlots = restored !== undefined && restored !== null ? restored : (pkg.maxSlots ?? 3);
      return { ...pkg, price, maxSlots: nextMaxSlots };
    });

    setSlotLimitEnabled(nextEnabled);
    setPackages(updatedPackages);

    if (!hasProfile || updatedPackages.length === 0) {
      toast.success(nextEnabled ? 'Đã bật giới hạn số lượt nhận đơn.' : 'Đã tắt giới hạn số lượt nhận đơn.');
      return;
    }

    const validation = rateCardSchema.safeParse(updatedPackages);
    if (!validation.success) {
      toast.success(nextEnabled ? 'Đã bật giới hạn lượt — bấm Lưu bảng giá sau khi hoàn tất chỉnh sửa.' : 'Đã tắt giới hạn lượt — bấm Lưu bảng giá để áp dụng.');
      return;
    }

    setTogglingSlotLimit(true);
    try {
      const saved = await creatorRateCardService.save(updatedPackages);
      setPackages(saved);
      toast.success(nextEnabled ? 'Đã bật giới hạn số lượt nhận đơn.' : 'Đã chuyển toàn bộ gói sang Không giới hạn lượt.');
    } catch {
      toast.error('Không thể lưu trạng thái giới hạn lượt. Vui lòng thử bấm Lưu bảng giá.');
    } finally {
      setTogglingSlotLimit(false);
    }
  };

  const updatePackage = (id: string, patch: Partial<RateCardPackage>) => {
    setPackages((current) => {
      const next = current.map((item) => (item.id === id ? { ...item, ...patch } : item));
      if (patch.maxSlots !== undefined) {
        setSlotLimitEnabled(next.some((item) => item.maxSlots !== null && item.maxSlots !== undefined));
      }
      return next;
    });
  };

  const updateMilestone = (
    id: string,
    index: number,
    patch: Partial<RateCardPackage['milestones'][number]>
  ) => {
    setPackages((current) =>
      current.map((item) =>
        item.id === id
          ? {
              ...item,
              milestones: (item.milestones ?? []).map((stage, i) =>
                i === index ? { ...stage, ...patch } : stage
              ),
            }
          : item
      )
    );
  };

  const addPackage = () => {
    setPackages((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        name: `Gói dịch vụ ${current.length + 1}`,
        description: '',
        price: 300000,
        maxRevisions: 2,
        extraRevisionPrice: 50000,
        milestones: [
          { sequence: 1, title: 'Phác thảo', price: 100000, maxRevisions: 2 },
          { sequence: 2, title: 'Hoàn thiện', price: 200000, maxRevisions: 2 },
        ],
      },
    ]);
  };

  const removePackage = (id: string) => {
    setPackages((current) => current.filter((item) => item.id !== id));
  };

  const addMilestone = (id: string) => {
    setPackages((current) =>
      current.map((item) =>
        item.id === id
          ? {
              ...item,
              milestones: [
                ...(item.milestones ?? []),
                {
                  sequence: (item.milestones?.length ?? 0) + 1,
                  title: `Cột mốc ${item.milestones.length + 1}`,
                  price: 100000,
                  maxRevisions: item.maxRevisions ?? 2,
                },
              ],
            }
          : item
      )
    );
  };

  const removeMilestone = (id: string, index: number) => {
    setPackages((current) =>
      current.map((item) =>
        item.id === id
          ? {
              ...item,
              milestones: (item.milestones ?? [])
                .filter((_, i) => i !== index)
                .map((stage, i) => ({ ...stage, sequence: i + 1 })),
            }
          : item
      )
    );
  };

  const save = async () => {
    setError('');
    const normalized = packages.map((item) => ({
      ...item,
      name: item.name.trim(),
      description: item.description?.trim(),
      sampleUrls: item.sampleUrls ?? [],
      milestones: (item.milestones ?? []).map((stage) => ({
        ...stage,
        title: stage.title.trim(),
        maxRevisions: stage.maxRevisions ?? item.maxRevisions ?? 2,
      })),
    }));

    if (!rateCardSchema.safeParse(normalized).success) {
      const msg = 'Mỗi gói cần tên và 1–10 cột mốc có tên, giá hợp lệ. Tối đa 10 gói.';
      setError(msg);
      toast.error(msg);
      return;
    }

    setSaving(true);
    try {
      const saved = await creatorRateCardService.save(
        normalized.map((item) => ({
          ...item,
          price: (item.milestones ?? []).reduce((sum, stage) => sum + stage.price, 0),
        }))
      );
      setPackages(saved);
      toast.success('Đã lưu bảng giá thành công!');
    } catch (cause) {
      const details = axios.isAxiosError(cause)
        ? cause.response?.data?.error?.details
        : undefined;
      const errMsg =
        Array.isArray(details) && details.length > 0
          ? details.join(' ')
          : 'Không lưu được bảng giá. Vui lòng thử lại.';
      setError(errMsg);
      toast.error(errMsg);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <section className="card panel" style={{ padding: '48px 24px', textAlign: 'center' }}>
        <span className="muted" style={{ fontSize: '13.5px' }}>Đang tải bảng giá…</span>
      </section>
    );
  }

  return (
    <>
      <div className="pagehead">
        <h1>Bảng giá &amp; Dịch vụ</h1>
        <div className="actions">
          <button
            type="button"
            role="switch"
            aria-checked={slotLimitEnabled}
            disabled={togglingSlotLimit}
            onClick={toggleSlotLimit}
            className="limsw"
            style={{ cursor: togglingSlotLimit ? 'wait' : 'pointer' }}
          >
            <span>Giới hạn số lượt nhận đơn</span>
            <span className={`sw ${slotLimitEnabled ? 'on' : ''}`}>
              <i />
            </span>
            <b>{slotLimitEnabled ? 'Đang bật' : 'Không giới hạn'}</b>
          </button>
        </div>
      </div>

      <p className="muted" style={{ margin: '-6px 0 0' }}>
        Thiết lập gói đặt vẽ, số lần sửa, và phụ phí nhận đơn.
      </p>

      {!hasProfile && (
        <div className="box warn" style={{ fontSize: '13px' }}>
          Chưa có hồ sơ họa sĩ. Hãy{' '}
          <Link href="/creator-setup" className="lnk" style={{ fontWeight: 700 }}>
            tạo hồ sơ
          </Link>{' '}
          trước khi thiết lập bảng giá.
        </div>
      )}

      <div className="cpills">
        <button
          type="button"
          onClick={() => setTab('packages')}
          className={`cpill ${tab === 'packages' ? 'on' : ''}`}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <Package className="h-3.5 w-3.5" />
          Gói dịch vụ chính ({packages.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('addons')}
          className={`cpill ${tab === 'addons' ? 'on' : ''}`}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <Sparkles className="h-3.5 w-3.5" />
          Phụ phí Add-ons
        </button>
      </div>

      {tab === 'addons' && !hasProfile && (
        <div className="box soft" style={{ fontSize: '13px' }}>
          Cần tạo hồ sơ họa sĩ trước khi thêm phụ phí. Tab này đang trống vì hồ sơ chưa được khởi tạo.
        </div>
      )}
      {tab === 'addons' && hasProfile && <CreatorAddonManager packages={packages} />}

      {tab === 'packages' && (
        <section className="card panel">
          <div className="sechd" style={{ marginBottom: '14px' }}>
            <span className="muted" style={{ fontSize: '13px' }}>
              Danh sách gói ({packages.length})
            </span>
            {packages.length > 1 && (
              <button
                type="button"
                onClick={toggleAllCollapse}
                className="lnk"
                style={{ border: 0, background: 'none', cursor: 'pointer' }}
              >
                {allCollapsed ? 'Mở rộng tất cả' : 'Thu gọn tất cả'}
              </button>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {packages.map((item, index) => {
              const packageTotal = (item.milestones ?? []).reduce((sum, m) => sum + m.price, 0);
              const isCollapsed = Boolean(collapsedIds[item.id]);
              const slotInfo = getPackageSlotInfo(item);
              const categoryLabel =
                item.categoryName || categories.find((c) => c.id === item.categoryId)?.name;

              return (
                <div key={item.id} className={`pkg ${!isCollapsed ? 'open' : ''}`}>
                  <button
                    type="button"
                    onClick={() => toggleCollapse(item.id)}
                    className="pkgh"
                  >
                    <span className="no">#{index + 1}</span>
                    <b>{item.name || `Gói dịch vụ ${index + 1}`}</b>
                    {categoryLabel && <span className="chipt on sm">{categoryLabel}</span>}
                    <span className="price">{money(packageTotal)}</span>
                    <span
                      className={`st ${
                        !slotInfo.isLimited ? 'b' : slotInfo.isFull ? 'r' : 'g'
                      }`}
                    >
                      {slotInfo.isLimited ? slotInfo.label : '∞ Không giới hạn'}
                    </span>
                    {isCollapsed && (
                      <span className="muted" style={{ fontSize: '12px', fontWeight: 400 }}>
                        · {item.milestones?.length ?? 0} mốc · {item.maxRevisions ?? 2} lần sửa
                      </span>
                    )}
                    <span style={{ flex: 1 }} />
                    {isCollapsed ? (
                      <ChevronDown className="h-4 w-4" style={{ color: '#98A2B3' }} />
                    ) : (
                      <ChevronUp className="h-4 w-4" style={{ color: '#98A2B3' }} />
                    )}
                  </button>

                  {!isCollapsed && (
                    <div className="pkgb">
                      <div className="frow">
                        <div className="field">
                          <label htmlFor={`pkg-name-${item.id}`}>Tên gói</label>
                          <input
                            id={`pkg-name-${item.id}`}
                            className="inp"
                            value={item.name}
                            onChange={(e) => updatePackage(item.id, { name: e.target.value })}
                            placeholder="Ví dụ: Chân dung"
                          />
                        </div>

                        <div className="field">
                          <label htmlFor={`pkg-desc-${item.id}`}>Mô tả phạm vi</label>
                          <input
                            id={`pkg-desc-${item.id}`}
                            className="inp"
                            value={item.description ?? ''}
                            onChange={(e) => updatePackage(item.id, { description: e.target.value })}
                            placeholder="Ví dụ: 1 nhân vật, PNG 300DPI, dùng cá nhân"
                          />
                        </div>
                      </div>

                      <div className="field">
                        <label htmlFor={`pkg-cat-${item.id}`}>
                          Danh mục lớn chuyên môn của gói (Category)
                        </label>
                        <select
                          id={`pkg-cat-${item.id}`}
                          className="inp"
                          value={item.categoryId ?? ''}
                          onChange={(e) => {
                            const nextId = e.target.value || null;
                            const matched = categories.find((c) => c.id === nextId);
                            updatePackage(item.id, {
                              categoryId: nextId,
                              categoryName: matched?.name ?? null,
                            });
                          }}
                        >
                          <option value="">
                            {isVie ? '-- Không gắn danh mục cụ thể --' : '-- No specific category --'}
                          </option>
                          {categories.map((cat) => (
                            <option key={cat.id} value={cat.id}>
                              {cat.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="frow">
                        <div className="field">
                          <label htmlFor={`pkg-rev-${item.id}`}>Số lần sửa miễn phí / mốc</label>
                          <div className="unit">
                            <input
                              id={`pkg-rev-${item.id}`}
                              type="number"
                              min={0}
                              max={20}
                              className="inp"
                              value={item.maxRevisions ?? 2}
                              onChange={(e) =>
                                updatePackage(item.id, {
                                  maxRevisions: Math.max(0, Number(e.target.value)),
                                })
                              }
                              placeholder="2"
                            />
                            <span>lần/mốc</span>
                          </div>
                        </div>

                        <div className="field">
                          <label htmlFor={`pkg-extra-${item.id}`}>Phí sửa thêm khi vượt quá</label>
                          <div className="unit">
                            <input
                              id={`pkg-extra-${item.id}`}
                              type="number"
                              min={0}
                              step={10000}
                              className="inp"
                              value={item.extraRevisionPrice ?? 50000}
                              onChange={(e) =>
                                updatePackage(item.id, {
                                  extraRevisionPrice: Math.max(0, Number(e.target.value)),
                                })
                              }
                              placeholder="50000"
                            />
                            <span>đ/lần</span>
                          </div>
                        </div>
                      </div>

                      <div className="box soft">
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '10px',
                            flexWrap: 'wrap',
                          }}
                        >
                          <b style={{ fontSize: '13.5px' }}>Tùy biến lượt nhận đơn cho riêng gói này</b>
                          <div className="seg">
                            <button
                              type="button"
                              onClick={() => updatePackage(item.id, { maxSlots: null })}
                              className={!slotInfo.isLimited ? 'on' : ''}
                            >
                              Không giới hạn lượt
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updatePackage(item.id, { maxSlots: slotInfo.maxSlots ?? 3 })
                              }
                              className={slotInfo.isLimited ? 'on' : ''}
                            >
                              Giới hạn theo gói
                            </button>
                          </div>
                        </div>

                        {slotInfo.isLimited ? (
                          <div
                            style={{
                              display: 'flex',
                              gap: '10px',
                              alignItems: 'center',
                              marginTop: '10px',
                              fontSize: '13px',
                              flexWrap: 'wrap',
                            }}
                          >
                            <label htmlFor={`pkg-slots-${item.id}`}>Số đơn tối đa đang mở:</label>
                            <input
                              id={`pkg-slots-${item.id}`}
                              type="number"
                              min={0}
                              max={100}
                              className="inp"
                              style={{ width: '78px', height: '32px' }}
                              value={slotInfo.maxSlots ?? 0}
                              onChange={(e) =>
                                updatePackage(item.id, {
                                  maxSlots: Math.min(
                                    100,
                                    Math.max(0, Math.trunc(Number(e.target.value) || 0))
                                  ),
                                })
                              }
                            />
                            <span style={{ color: slotInfo.isFull ? 'var(--err)' : 'var(--ok)', fontWeight: 500 }}>
                              Đang thực hiện: {slotInfo.activeCount} đơn · {slotInfo.label} (tự hoàn lại khi xong hoặc hủy đơn)
                            </span>
                          </div>
                        ) : (
                          <p className="muted" style={{ fontSize: '13px', margin: '8px 0 0' }}>
                            Gói này không giới hạn số lượng đơn đồng thời (chỉ tắt khi bạn tắt nhận đơn toàn xưởng vẽ).
                          </p>
                        )}
                      </div>

                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', flexWrap: 'wrap', gap: '6px' }}>
                          <b style={{ fontSize: '13.5px' }}>Cột mốc thanh toán</b>
                          <span className="muted" style={{ fontSize: '12.5px' }}>
                            Giá chia theo mốc (tổng = giá gói)
                          </span>
                        </div>

                        {(item.milestones ?? []).map((stage, mIndex) => (
                          <div key={mIndex} className="msrow">
                            <span>Mốc {mIndex + 1}</span>
                            <input
                              aria-label={`Tên mốc ${mIndex + 1}`}
                              className="inp"
                              value={stage.title}
                              onChange={(e) =>
                                updateMilestone(item.id, mIndex, { title: e.target.value })
                              }
                              placeholder="Tên mốc"
                            />
                            <div className="unit" style={{ width: '170px', flex: 'none' }}>
                              <input
                                aria-label={`Giá mốc ${mIndex + 1}`}
                                type="number"
                                min={1}
                                step={1000}
                                className="inp"
                                value={stage.price}
                                onChange={(e) =>
                                  updateMilestone(item.id, mIndex, { price: Number(e.target.value) })
                                }
                              />
                              <span>₫</span>
                            </div>
                            <button
                              type="button"
                              disabled={(item.milestones?.length ?? 0) <= 1}
                              onClick={() => removeMilestone(item.id, mIndex)}
                              className="btn sm icon"
                              aria-label="Xóa mốc"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}

                        <button
                          type="button"
                          disabled={(item.milestones?.length ?? 0) >= 10}
                          onClick={() => addMilestone(item.id)}
                          className="lnk"
                          style={{ border: 0, background: 'none', padding: '6px 0', cursor: 'pointer' }}
                        >
                          <Plus className="h-3.5 w-3.5" style={{ display: 'inline', verticalAlign: '-2px', marginRight: '4px' }} />
                          Thêm cột mốc
                        </button>
                      </div>

                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', flexWrap: 'wrap', gap: '6px' }}>
                          <b style={{ fontSize: '13.5px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            <ImageIcon className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                            Ảnh mẫu minh họa ({item.sampleUrls?.length || 0}/10)
                          </b>
                          <span className="muted" style={{ fontSize: '12.5px' }}>
                            Ảnh mẫu giúp khách hàng hình dung rõ phong cách của gói này
                          </span>
                        </div>

                        <div className="thumbs">
                          {item.sampleUrls?.map((url, sIdx) => (
                            <div key={sIdx} className="tth" style={{ position: 'relative' }}>
                              <Image
                                src={url}
                                alt={`${item.name} sample ${sIdx + 1}`}
                                fill
                                unoptimized
                                className="object-cover"
                              />
                              <button
                                type="button"
                                onClick={() => removeSample(item.id, sIdx)}
                                title="Xóa ảnh mẫu này"
                                style={{
                                  position: 'absolute',
                                  top: '4px',
                                  right: '4px',
                                  width: '20px',
                                  height: '20px',
                                  borderRadius: '999px',
                                  border: 0,
                                  background: 'rgba(16,24,40,.72)',
                                  color: '#fff',
                                  display: 'grid',
                                  placeItems: 'center',
                                  cursor: 'pointer',
                                }}
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </div>
                          ))}

                          {(item.sampleUrls?.length || 0) < 10 && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleTriggerUpload(item.id)}
                                disabled={uploadingPkgId === item.id}
                                className="addimg"
                              >
                                {uploadingPkgId === item.id ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <Upload className="h-4 w-4" />
                                )}
                                <span>{uploadingPkgId === item.id ? 'Đang tải…' : 'Tải ảnh'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => openPortfolioPicker(item.id)}
                                className="addimg"
                              >
                                <Layers className="h-4 w-4" />
                                <span>Từ hồ sơ tác phẩm</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          onClick={() => removePackage(item.id)}
                          className="btn ghost danger sm"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Xóa gói
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', flexWrap: 'wrap', gap: '10px' }}>
            <button
              type="button"
              disabled={!hasProfile || packages.length >= 10}
              onClick={addPackage}
              className="btn"
            >
              <Plus className="h-4 w-4" /> Thêm gói mới
            </button>

            <button
              type="button"
              disabled={!hasProfile || saving}
              onClick={save}
              className="btn primary"
            >
              <Check className="h-4 w-4" />
              {saving ? 'Đang lưu…' : 'Lưu bảng giá'}
            </button>
          </div>

          {error && (
            <div role="alert" className="box warn" style={{ marginTop: '12px', fontSize: '13px', color: 'var(--err)' }}>
              {error}
            </div>
          )}
        </section>
      )}

      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
      />

      {pickerPkgId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm">
          <div className="card panel relative w-full max-w-2xl space-y-4 bg-white shadow-2xl">
            <div className="sechd">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span className="chipico">
                  <Layers className="h-4 w-4" />
                </span>
                <div>
                  <h3>Chọn tranh mẫu từ hồ sơ tác phẩm</h3>
                  <small className="muted">
                    Chọn các tác phẩm bạn đã đăng để gắn làm ảnh mẫu cho gói dịch vụ
                  </small>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPickerPkgId(null)}
                className="btn sm icon"
                aria-label="Đóng"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {loadingPortfolio ? (
              <div className="muted" style={{ padding: '42px', textAlign: 'center', fontSize: '13px' }}>
                <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2" style={{ color: 'var(--accent)' }} />
                Đang tải danh sách tác phẩm của bạn…
              </div>
            ) : portfolioArtworks.length === 0 ? (
              <div className="empty" style={{ padding: '36px 20px' }}>
                <div className="ico">
                  <Layers className="h-5 w-5" />
                </div>
                <b>Bạn chưa đăng tác phẩm nào lên hồ sơ</b>
                <small>Bạn có thể dùng nút &quot;Tải ảnh&quot; để tải trực tiếp từ máy tính.</small>
              </div>
            ) : (
              <div className="max-h-[50vh] overflow-y-auto pr-1">
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                  {portfolioArtworks.map((art) => {
                    const url = art.thumbnailUrl || art.imageUrl;
                    const isSelected = selectedArtworkUrls.includes(url);
                    const alreadyAttached =
                      packages.find((p) => p.id === pickerPkgId)?.sampleUrls?.includes(url) ?? false;

                    return (
                      <button
                        key={art.id}
                        type="button"
                        disabled={alreadyAttached}
                        onClick={() => toggleSelectArtwork(url)}
                        className={`group relative aspect-square rounded-xl overflow-hidden border transition text-left ${
                          alreadyAttached
                            ? 'border-[#EAECF0] opacity-40 cursor-not-allowed'
                            : isSelected
                              ? 'border-[#882221] ring-2 ring-[#882221]'
                              : 'border-[#D0D5DD] hover:border-[#98A2B3]'
                        }`}
                      >
                        <Image src={url} alt={art.title} fill unoptimized className="object-cover" />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent flex items-end p-2">
                          <span className="text-[11px] text-white font-medium truncate w-full">
                            {art.title}
                          </span>
                        </div>
                        {isSelected && (
                          <div className="absolute top-1.5 right-1.5 h-5 w-5 rounded-full bg-[#882221] text-white flex items-center justify-center font-bold shadow">
                            <Check className="h-3 w-3 stroke-[3]" />
                          </div>
                        )}
                        {alreadyAttached && (
                          <div className="absolute inset-0 bg-white/75 flex items-center justify-center">
                            <span className="st n">Đã gắn</span>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--line-soft)', paddingTop: '12px' }}>
              <span className="muted" style={{ fontSize: '13px' }}>
                Đã chọn: <strong style={{ color: 'var(--ink)' }}>{selectedArtworkUrls.length}</strong> ảnh
              </span>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setPickerPkgId(null)}
                  className="btn"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={selectedArtworkUrls.length === 0}
                  onClick={confirmPortfolioSelection}
                  className="btn primary"
                >
                  Gắn vào gói ({selectedArtworkUrls.length})
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
