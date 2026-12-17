'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CreatorAddonManager } from '@/features/creator-studio/components/creator-addon-manager';
import axios from 'axios';
import { creatorProfileService } from '@/features/creator-studio/services/creator-profile.service';
import { creatorRateCardService, RateCardPackage } from '@/features/creator-studio/services/creator-rate-card.service';

const money = (value: number) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value);
const field = 'w-full rounded-xl border border-[#221E1A]/10 bg-[#F0E7D8] px-4 py-3 text-xs text-[#241F1A] outline-none focus:border-[#8C3718]';
const label = 'block text-[10px] font-bold uppercase tracking-wider text-[#6E6459]';

export default function CreatorRateCardPage() {
  const [packages, setPackages] = useState<RateCardPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [hasProfile, setHasProfile] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    creatorProfileService.getMyProfile().then(profile => {
      setHasProfile(true);
      return creatorRateCardService.get(profile.id);
    })
      .then(setPackages).catch(cause => setError(
        axios.isAxiosError(cause) && cause.response?.status === 400
          ? 'Tài khoản này chưa có hồ sơ họa sĩ. Hãy tạo hồ sơ trước khi lưu bảng giá.'
          : 'Không tải được bảng giá. Vui lòng tải lại trang.'
      ))
      .finally(() => setLoading(false));
  }, []);

  const updatePackage = (id: string, patch: Partial<RateCardPackage>) => setPackages(current => current.map(item => item.id === id ? { ...item, ...patch } : item));
  const updateMilestone = (id: string, index: number, patch: Partial<RateCardPackage['milestones'][number]>) => setPackages(current => current.map(item => item.id === id ? {
    ...item, milestones: item.milestones.map((stage, i) => i === index ? { ...stage, ...patch } : stage),
  } : item));
  const addPackage = () => setPackages(current => [...current, { id: crypto.randomUUID(), name: '', description: '', price: 0, milestones: [{ sequence: 1, title: 'Bản nháp', price: 0 }] }]);
  const addMilestone = (id: string) => setPackages(current => current.map(item => item.id === id ? { ...item, milestones: [...item.milestones, { sequence: item.milestones.length + 1, title: '', price: 0 }] } : item));
  const removeMilestone = (id: string, index: number) => setPackages(current => current.map(item => item.id === id ? {
    ...item, milestones: item.milestones.filter((_, i) => i !== index).map((stage, i) => ({ ...stage, sequence: i + 1 })),
  } : item));
  const save = async () => {
    setError(''); setMessage('');
    const normalized = packages.map(item => ({ ...item, name: item.name.trim(), description: item.description?.trim(), milestones: item.milestones.map(stage => ({ ...stage, title: stage.title.trim() })) }));
    if (normalized.length > 10 || normalized.some(item => !item.name || item.name.length > 100 || (item.description?.length ?? 0) > 2000 || item.milestones.length < 1 || item.milestones.length > 10 || item.milestones.some(stage => !stage.title || stage.title.length > 200 || !Number.isSafeInteger(stage.price) || stage.price <= 0 || stage.price > 1_000_000_000_000))) {
      setError('Mỗi gói cần tên và 1–10 cột mốc có tên, giá nguyên dương (tối đa 1.000 tỷ VND). Tối đa 10 gói.');
      return;
    }
    setSaving(true);
    try {
      const saved = await creatorRateCardService.save(normalized.map(item => ({ ...item, price: item.milestones.reduce((sum, stage) => sum + stage.price, 0) })));
      setPackages(saved); setMessage('Đã lưu bảng giá. khách hàng sẽ thấy các gói này ở chi tiết tranh.');
    } catch (cause) {
      const details = axios.isAxiosError(cause) ? cause.response?.data?.error?.details : undefined;
      setError(Array.isArray(details) && details.length > 0 ? details.join(' ') : 'Không lưu được bảng giá. Vui lòng thử lại.');
    }
    finally { setSaving(false); }
  };

  return (
    <>
      <div className="pagehead">
        <h1>Bảng giá &amp; Cột mốc thanh toán</h1>
        <div className="actions">
          <Link href="/creator/commissions" className="btn">
            Về xưởng vẽ
          </Link>
          <button
            type="button"
            disabled={!hasProfile || saving}
            onClick={save}
            className="btn primary"
          >
            {saving ? 'Đang lưu…' : 'Lưu bảng giá'}
          </button>
        </div>
      </div>

      <p className="muted" style={{ margin: '-6px 0 0' }}>
        Bạn định giá và chia tiền theo cột mốc. Khách hàng chỉ chọn gói, không sửa các mốc này.
      </p>

      {loading ? (
        <section className="card panel">
          <div aria-busy="true" aria-live="polite">
            <span className="sr-only">Đang tải bảng giá…</span>
            <div className="cols2">
              <div className="skeleton h-40 w-full" style={{ borderRadius: 16 }} />
              <div className="skeleton h-40 w-full" style={{ borderRadius: 16 }} />
            </div>
          </div>
        </section>
      ) : (
        <section className="card panel">
          {!hasProfile && (
            <div className="box warn" style={{ marginBottom: '14px', fontSize: '13px' }}>
              Chưa có hồ sơ họa sĩ.{' '}
              <Link href="/creator-setup" className="lnk" style={{ fontWeight: 700 }}>
                Tạo hồ sơ họa sĩ
              </Link>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {packages.map((item, packageIndex) => {
              const pkgTotal = item.milestones.reduce((sum, stage) => sum + stage.price, 0);
              return (
                <div key={item.id} className="pkg open">
                  <div className="pkgh" style={{ cursor: 'default' }}>
                    <span className="no">#{packageIndex + 1}</span>
                    <b>{item.name || `Gói ${packageIndex + 1}`}</b>
                    <span className="price">{money(pkgTotal)}</span>
                    <span style={{ flex: 1 }} />
                    <button
                      type="button"
                      onClick={() => setPackages((current) => current.filter((entry) => entry.id !== item.id))}
                      className="btn ghost danger sm"
                    >
                      Xóa gói
                    </button>
                  </div>

                  <div className="pkgb">
                    <div className="field">
                      <label htmlFor={`package-name-${item.id}`}>Tên gói</label>
                      <input
                        id={`package-name-${item.id}`}
                        className="inp"
                        value={item.name}
                        onChange={(event) => updatePackage(item.id, { name: event.target.value })}
                        placeholder="Ví dụ: Minh họa nhân vật"
                      />
                    </div>

                    <div className="field">
                      <label htmlFor={`package-description-${item.id}`}>Mô tả phạm vi</label>
                      <textarea
                        id={`package-description-${item.id}`}
                        className="inp"
                        rows={2}
                        value={item.description ?? ''}
                        onChange={(event) => updatePackage(item.id, { description: event.target.value })}
                        placeholder="Phạm vi và quyền sử dụng"
                      />
                    </div>

                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                        <b style={{ fontSize: '13.5px' }}>Cột mốc thanh toán</b>
                        <span className="muted" style={{ fontSize: '12.5px' }}>
                          Giá gói: <strong>{money(pkgTotal)}</strong>
                        </span>
                      </div>

                      {item.milestones.map((stage, index) => (
                        <div key={index} className="msrow">
                          <span>Mốc {index + 1}</span>
                          <input
                            aria-label={`Tên cột mốc ${index + 1} gói ${packageIndex + 1}`}
                            className="inp"
                            value={stage.title}
                            onChange={(event) =>
                              updateMilestone(item.id, index, { title: event.target.value })
                            }
                          />
                          <div className="unit" style={{ width: '170px', flex: 'none' }}>
                            <input
                              aria-label={`Giá cột mốc ${index + 1} gói ${packageIndex + 1}`}
                              type="number"
                              min={1}
                              step={1}
                              className="inp"
                              value={stage.price}
                              onChange={(event) =>
                                updateMilestone(item.id, index, { price: Number(event.target.value) })
                              }
                            />
                            <span>₫</span>
                          </div>
                          <button
                            type="button"
                            disabled={item.milestones.length === 1}
                            onClick={() => removeMilestone(item.id, index)}
                            className="btn sm"
                          >
                            Xóa
                          </button>
                        </div>
                      ))}

                      <button
                        type="button"
                        disabled={item.milestones.length >= 10}
                        onClick={() => addMilestone(item.id)}
                        className="lnk"
                        style={{ border: 0, background: 'none', padding: '6px 0', cursor: 'pointer' }}
                      >
                        + Thêm cột mốc
                      </button>
                    </div>
                  </div>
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
              + Thêm gói giá
            </button>
            <button
              type="button"
              disabled={!hasProfile || saving}
              onClick={save}
              className="btn primary"
            >
              {saving ? 'Đang lưu…' : 'Lưu bảng giá'}
            </button>
          </div>
        </section>
      )}

      {hasProfile && <CreatorAddonManager packages={packages} />}

      {error && (
        <div role="alert" className="box warn" style={{ fontSize: '13px', color: 'var(--err)' }}>
          {error}
        </div>
      )}
      {message && (
        <div role="status" className="box soft" style={{ fontSize: '13px', color: 'var(--ok)', fontWeight: 600 }}>
          {message}
        </div>
      )}
    </>
  );
}
