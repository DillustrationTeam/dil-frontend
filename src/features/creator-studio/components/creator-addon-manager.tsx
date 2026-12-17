'use client';

import { useEffect, useState, useMemo } from 'react';
import {
  addonService,
  addonSchema,
  type CreatorAddon,
  type AddonPreset,
} from '@/services/addon.service';
import { creatorProfileService } from '../services/creator-profile.service';
import { extractErrorMessage } from '@/lib/api-client';
import { useLanguage } from '@/context/language-context';
import type { RateCardPackage } from '../services/creator-rate-card.service';
import {
  Edit2,
  Plus,
  RefreshCw,
  Sparkles,
  Layers,
  Clock,
  Check,
  Package,
  Search,
  AlertCircle,
  X,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import toast from 'react-hot-toast';

interface Props {
  packages: RateCardPackage[];
}

type StageCategory = 'All' | 'Sketch' | 'Lineart' | 'Final' | 'Any';

export function CreatorAddonManager({ packages }: Props) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [items, setItems] = useState<CreatorAddon[]>([]);
  const [presets, setPresets] = useState<AddonPreset[]>([]);
  const [profileId, setProfileId] = useState('');
  const [loading, setLoading] = useState(true);

  // Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [presetKey, setPresetKey] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [stage, setStage] = useState<string>('Sketch');
  const [days, setDays] = useState('0');
  const [packageId, setPackageId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Preset browser tab inside the creation panel
  const [presetTab, setPresetTab] = useState<'Sketch' | 'Lineart' | 'Final'>('Sketch');

  // List filter state
  const [listFilterStage, setListFilterStage] = useState<StageCategory>('All');
  const [listSearch, setListSearch] = useState('');
  const [listFilterStatus, setListFilterStatus] = useState<'All' | 'Active' | 'Inactive'>('All');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        setLoading(true);
        const profile = await creatorProfileService.getMyProfile();
        const [addons, catalog] = await Promise.all([
          addonService.creator(profile.id),
          addonService.presets(),
        ]);
        if (active) {
          setProfileId(profile.id);
          setItems(addons);
          setPresets(catalog);
        }
      } catch (e) {
        if (active) setError(extractErrorMessage(e, 'Không tải được danh sách phụ phí.'));
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setPresetKey(null);
    setTitle('');
    setPrice('');
    setDays('0');
    setPackageId('');
    setStage('Sketch');
    setError('');
  };

  const handleSelectPreset = (p: AddonPreset) => {
    if (presetKey === p.key && !editingId) {
      resetForm();
    } else {
      setEditingId(null);
      setPresetKey(p.key);
      setTitle(p.title);
      setStage(p.allowedMilestone);
      setError('');
    }
  };

  const startEdit = (item: CreatorAddon) => {
    setEditingId(item.id);
    setPresetKey(item.presetKey || null);
    setTitle(item.title);
    setPrice(item.price.toString());
    setDays(item.extendDays.toString());
    setStage(item.allowedMilestone);
    setPackageId(item.packageId || '');
    setError('');

    // Smooth scroll to form on mobile or small screens
    const formElement = document.getElementById('addon-form-panel');
    if (formElement) {
      formElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const toggleItemActive = async (addon: CreatorAddon) => {
    const nextStatus = !addon.isActive;
    // Optimistic UI update
    setItems((prev) =>
      prev.map((i) => (i.id === addon.id ? { ...i, isActive: nextStatus } : i))
    );

    try {
      await addonService.save({
        id: addon.id,
        title: addon.title,
        price: addon.price,
        allowedMilestone: addon.allowedMilestone,
        extendDays: addon.extendDays,
        packageId: addon.packageId || null,
        presetKey: addon.presetKey || null,
        isActive: nextStatus,
      });
      toast.success(nextStatus ? `Đã bật phụ phí "${addon.title}"` : `Đã tạm tắt phụ phí "${addon.title}"`);
    } catch (cause) {
      // Revert optimistic update
      setItems((prev) =>
        prev.map((i) => (i.id === addon.id ? { ...i, isActive: !nextStatus } : i))
      );
      toast.error(extractErrorMessage(cause, 'Không đổi được trạng thái phụ phí.'));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const parsed = addonSchema.safeParse({
      title,
      price: Number(price),
      allowedMilestone: stage,
      extendDays: Number(days),
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }

    setBusy(true);
    try {
      await addonService.save({
        ...parsed.data,
        id: editingId || undefined,
        presetKey,
        packageId: packageId || null,
        isActive: items.find((item) => item.id === editingId)?.isActive ?? true,
      });

      // Refresh list
      const refreshed = await addonService.creator(profileId);
      setItems(refreshed);
      resetForm();
      toast.success(editingId ? 'Đã cập nhật phụ phí!' : 'Đã thêm phụ phí mới vào danh sách!');
    } catch (cause) {
      const msg = extractErrorMessage(cause, 'Không lưu được phụ phí.');
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  // Filtered List
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      // Stage filter
      if (listFilterStage !== 'All') {
        const itemStages = item.allowedMilestone.split(',');
        if (listFilterStage === 'Any' && item.allowedMilestone !== 'Any') return false;
        if (listFilterStage !== 'Any' && !itemStages.includes(listFilterStage) && item.allowedMilestone !== 'Any') {
          return false;
        }
      }

      // Status filter
      if (listFilterStatus === 'Active' && !item.isActive) return false;
      if (listFilterStatus === 'Inactive' && item.isActive) return false;

      // Search keyword
      if (listSearch.trim()) {
        const term = listSearch.toLowerCase();
        return item.title.toLowerCase().includes(term);
      }

      return true;
    });
  }, [items, listFilterStage, listFilterStatus, listSearch]);

  const activeCount = items.filter((i) => i.isActive).length;

  const stageBadge = (milestone: string) => {
    if (milestone === 'Any') {
      return <span className="st b">Toàn bộ quy trình</span>;
    }
    const tags = milestone.split(',');
    return (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
        {tags.map((t) => {
          if (t === 'Sketch') {
            return (
              <span key={t} className="st y">
                Phác thảo
              </span>
            );
          }
          if (t === 'Lineart') {
            return (
              <span key={t} className="st b">
                Nét &amp; Màu
              </span>
            );
          }
          if (t === 'Final') {
            return (
              <span key={t} className="st g">
                Hoàn thiện
              </span>
            );
          }
          return (
            <span key={t} className="st n">
              {t}
            </span>
          );
        })}
      </div>
    );
  };

  const presetsByStage = useMemo(() => {
    return {
      Sketch: presets.filter((p) => p.allowedMilestone === 'Sketch'),
      Lineart: presets.filter((p) => p.allowedMilestone === 'Lineart'),
      Final: presets.filter((p) => p.allowedMilestone === 'Final' || p.allowedMilestone === 'Any'),
    };
  }, [presets]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <section className="card panel addhd">
        <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
          <span className="chipico">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <h3>Quản lý Phụ phí Dịch vụ (Add-ons)</h3>
            <p className="muted" style={{ margin: '4px 0 0', fontSize: '13px' }}>
              Thêm các tùy chọn vẽ thêm (thêm nhân vật, vũ khí, giao gấp, bản quyền) để khách hàng chọn khi đặt vẽ.
            </p>
          </div>
        </div>
        <div className="chipt">
          Tổng phụ phí: <b>{items.length}</b> ·{' '}
          <span style={{ color: 'var(--green)', fontWeight: 700 }}>{activeCount} đang bật</span>
        </div>
      </section>

      <div className="cols2">
        <section className="card panel">
          <div className="tools" style={{ flexWrap: 'wrap', gap: '8px', justifyContent: 'space-between' }}>
            <label className="search" style={{ flex: 1, minWidth: '180px' }}>
              <Search className="h-4 w-4" />
              <input
                type="search"
                value={listSearch}
                onChange={(e) => setListSearch(e.target.value)}
                placeholder="Tìm phụ phí theo tên…"
              />
              {listSearch && (
                <button
                  type="button"
                  onClick={() => setListSearch('')}
                  style={{ border: 0, background: 'none', cursor: 'pointer', color: 'var(--muted)', display: 'grid', placeItems: 'center' }}
                  aria-label="Xóa từ khóa"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </label>

            <div className="cpills">
              {(['All', 'Active', 'Inactive'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setListFilterStatus(status)}
                  className={`cpill ${listFilterStatus === status ? 'on' : ''}`}
                >
                  {status === 'All' ? 'Tất cả' : status === 'Active' ? 'Đang bật' : 'Tạm tắt'}
                </button>
              ))}
            </div>
          </div>

          <div className="cpills" style={{ margin: '12px 0' }}>
            {[
              { id: 'All', label: 'Tất cả mốc' },
              { id: 'Sketch', label: 'Phác thảo' },
              { id: 'Lineart', label: 'Nét & Màu' },
              { id: 'Final', label: 'Hoàn thiện' },
              { id: 'Any', label: 'Toàn bộ quy trình' },
            ].map(({ id, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => setListFilterStage(id as StageCategory)}
                className={`cpill ${listFilterStage === id ? 'on' : ''}`}
              >
                {label}
              </button>
            ))}
          </div>

          {loading ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  style={{
                    height: '72px',
                    borderRadius: '12px',
                    background: 'var(--bg-muted)',
                    border: '1px solid var(--line)',
                  }}
                />
              ))}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="empty" style={{ padding: '40px 20px' }}>
              <div className="ico">
                <Layers className="h-5 w-5" />
              </div>
              <b>
                {items.length === 0
                  ? 'Chưa có phụ phí nào trong danh sách'
                  : 'Không tìm thấy phụ phí nào phù hợp'}
              </b>
              <small>
                {items.length === 0
                  ? 'Chọn mẫu gợi ý bên phải hoặc điền biểu mẫu để tạo phụ phí đầu tiên của bạn.'
                  : 'Hãy thử xóa bộ lọc hoặc từ khóa tìm kiếm để xem toàn bộ phụ phí.'}
              </small>
            </div>
          ) : (
            <div className="rows">
              {filteredItems.map((item) => {
                const pkg = packages.find((p) => p.id === item.packageId);
                const isCurrentEditing = editingId === item.id;

                return (
                  <div
                    key={item.id}
                    className="tg"
                    style={{
                      opacity: item.isActive ? 1 : 0.65,
                      borderColor: isCurrentEditing ? 'var(--accent)' : undefined,
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        <b>{item.title}</b>
                        {item.presetKey && <span className="chipt on sm">Mẫu chuẩn</span>}
                        {!item.isActive && <span className="st n">Tạm tắt</span>}
                      </div>

                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px', marginTop: '6px' }}>
                        {stageBadge(item.allowedMilestone)}
                        <span className="chipt sm">
                          <Package className="h-3 w-3" />
                          {pkg ? pkg.name : 'Áp dụng mọi gói'}
                        </span>
                        <span className="chipt sm">
                          <Clock className="h-3 w-3" />
                          {item.extendDays > 0 ? `+${item.extendDays} ngày` : 'Không tăng hạn'}
                        </span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
                      <span style={{ fontWeight: 700, color: 'var(--green)', fontVariantNumeric: 'tabular-nums' }}>
                        {item.price.toLocaleString('vi-VN')} ₫
                      </span>
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        title="Chỉnh sửa phụ phí này"
                        className="btn sm icon"
                        aria-label={`Sửa ${item.title}`}
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={item.isActive}
                        onClick={() => toggleItemActive(item)}
                        title={item.isActive ? 'Bấm để tắt phụ phí' : 'Bấm để bật phụ phí'}
                        className={`sw ${item.isActive ? 'on' : ''}`}
                      >
                        <i />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section id="addon-form-panel" className="card panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
              <span className="chipico">
                {editingId ? <Edit2 className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              </span>
              <div>
                <b style={{ fontSize: '13px', letterSpacing: '0.04em', display: 'block' }}>
                  {editingId ? 'CHỈNH SỬA PHỤ PHÍ' : 'THÊM PHỤ PHÍ MỚI'}
                </b>
                <small className="muted" style={{ fontSize: '12.5px' }}>
                  {editingId ? 'Cập nhật giá hoặc mốc áp dụng' : 'Tạo tùy chọn thanh toán thêm cho đơn'}
                </small>
              </div>
            </div>

            {(editingId || presetKey || title || price) && (
              <button
                type="button"
                onClick={resetForm}
                className="lnk"
                style={{ border: 0, background: 'none', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                <RefreshCw className="h-3 w-3" /> Làm mới
              </button>
            )}
          </div>

          <div className="box soft" style={{ margin: '14px 0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
              <b style={{ fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Sparkles className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                Mẫu gợi ý theo quy trình:
              </b>
              {presetKey && <span className="chipt on sm">Đã chọn mẫu</span>}
            </div>

            <div className="cpills" style={{ margin: '10px 0' }}>
              <button
                type="button"
                onClick={() => setPresetTab('Sketch')}
                className={`cpill ${presetTab === 'Sketch' ? 'on' : ''}`}
              >
                Phác thảo ({presetsByStage.Sketch.length})
              </button>
              <button
                type="button"
                onClick={() => setPresetTab('Lineart')}
                className={`cpill ${presetTab === 'Lineart' ? 'on' : ''}`}
              >
                Lineart ({presetsByStage.Lineart.length})
              </button>
              <button
                type="button"
                onClick={() => setPresetTab('Final')}
                className={`cpill ${presetTab === 'Final' ? 'on' : ''}`}
              >
                Hoàn thiện ({presetsByStage.Final.length})
              </button>
            </div>

            <div>
              {presetsByStage[presetTab].map((p) => {
                const isSelected = presetKey === p.key;
                return (
                  <div key={p.key} className="tg" style={{ padding: '8px 0' }}>
                    <span style={{ fontSize: '13px' }}>{p.title}</span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSelectPreset(p)}
                      className="lnk"
                      style={{ border: 0, background: 'none', cursor: 'pointer' }}
                    >
                      {isSelected ? '✓ Đang chọn' : '+ Áp dụng'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="form">
            <div className="field">
              <label>Tên phụ phí</label>
              <input
                className="inp"
                value={title}
                disabled={!!presetKey || busy}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ví dụ: Thêm nhân vật phụ"
                required
                maxLength={200}
              />
              {presetKey && (
                <span className="hint">* Đang áp dụng tên chuẩn từ mẫu sàn.</span>
              )}
            </div>

            <div className="field">
              <label>Mốc tiến độ áp dụng</label>
              <div className="cpills">
                {[
                  { id: 'Sketch', label: 'Phác thảo' },
                  { id: 'Lineart', label: 'Nét & Màu' },
                  { id: 'Final', label: 'Hoàn thiện' },
                  { id: 'Any', label: 'Toàn bộ quy trình' },
                ].map(({ id, label }) => {
                  const isChecked = stage.split(',').includes(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      disabled={!!presetKey || busy}
                      onClick={() => {
                        if (id === 'Any') {
                          setStage(isChecked ? '' : 'Any');
                        } else {
                          const selected = stage.split(',').filter((s) => s !== 'Any' && s !== id);
                          if (!isChecked) selected.push(id);
                          setStage(
                            ['Sketch', 'Lineart', 'Final']
                              .filter((s) => selected.includes(s))
                              .join(',')
                          );
                        }
                      }}
                      className={`cpill ${isChecked ? 'on' : ''}`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="frow">
              <div className="field">
                <label>Đơn giá (VND)</label>
                <div className="unit">
                  <input
                    className="inp"
                    type="number"
                    min={1}
                    step={1}
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="150000"
                    required
                    disabled={busy}
                  />
                  <span>₫</span>
                </div>
                <div className="cpills" style={{ marginTop: '6px' }}>
                  {[50000, 100000, 200000, 500000].map((quickPrice) => (
                    <button
                      key={quickPrice}
                      type="button"
                      onClick={() => setPrice(quickPrice.toString())}
                      className={`cpill ${price === quickPrice.toString() ? 'on' : ''}`}
                      style={{ padding: '4px 10px', fontSize: '11.5px' }}
                    >
                      {quickPrice >= 1000000
                        ? `${quickPrice / 1000000}Tr`
                        : `${quickPrice / 1000}k`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <label>Gia hạn thêm</label>
                <div className="unit">
                  <input
                    className="inp"
                    type="number"
                    min={0}
                    max={365}
                    step={1}
                    value={days}
                    onChange={(e) => setDays(e.target.value)}
                    required
                    disabled={busy}
                  />
                  <span>ngày</span>
                </div>
                <span className="hint">0 = Không đổi deadline</span>
              </div>
            </div>

            <div className="field">
              <label>Gắn vào gói dịch vụ</label>
              <select
                className="inp"
                value={packageId}
                onChange={(e) => setPackageId(e.target.value)}
                disabled={busy}
              >
                <option value="">{isVie ? 'Tất cả gói dịch vụ' : 'All service packages'}</option>
                {packages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            {error && (
              <div className="box warn" style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', color: 'var(--err)' }}>
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div style={{ display: 'flex', gap: '8px' }}>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="btn"
                >
                  Hủy sửa
                </button>
              )}
              <button
                type="submit"
                disabled={busy || !profileId}
                className="btn primary"
                style={{ flex: 1, justifyContent: 'center' }}
              >
                {editingId ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                {busy
                  ? 'Đang lưu…'
                  : editingId
                    ? 'Cập nhật phụ phí'
                    : 'Thêm phụ phí'}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
