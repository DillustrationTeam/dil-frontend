'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, Check, MapPin, Globe } from 'lucide-react';
import { creatorProfileSchema, CreatorProfileFormValues } from '../types/creator-profile.schema';
import toast from 'react-hot-toast';
import { creatorProfileService } from '@/features/creator-studio/services/creator-profile.service';
import { extractErrorMessage } from '@/lib/api-client';
import { useAuthStore } from '@/store/use-auth-store';

export function CreatorProfileSetup({ mode = 'create' }: { mode?: 'create' | 'edit' }) {
  const editing = mode === 'edit';
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const userId = user?.id;
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState('');

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(creatorProfileSchema),
    defaultValues: {
      displayName: '',
      headline: '',
      bio: '',
      specialties: '',
      location: '',
      websiteUrl: '',
      bannerUrl: '',
      isAcceptingOrders: true,
      availableSlots: 0,
    },
  });

  const [isAcceptingOrders, setIsAcceptingOrders] = useState(true);

  useEffect(() => {
    if (!editing || !isAuthenticated) return;
    let active = true;
    creatorProfileService
      .getMyProfile()
      .then((profile) => {
        if (!active) return;
        reset({
          displayName: profile.displayName,
          headline: profile.headline ?? '',
          bio: profile.bio ?? '',
          specialties: profile.specialties ?? '',
          location: profile.location ?? '',
          websiteUrl: profile.websiteUrl ?? '',
          bannerUrl: profile.bannerUrl ?? '',
          isAcceptingOrders: profile.isAcceptingOrders,
          availableSlots: profile.availableSlots,
        });
        setIsAcceptingOrders(profile.isAcceptingOrders);
        setProfileId(profile.id);
        setLoadedUserId(profile.userId);
      })
      .catch(() => {
        if (active) setLoadError('Không tải được hồ sơ. Vui lòng thử tải lại trang.');
      });
    return () => {
      active = false;
    };
  }, [editing, isAuthenticated, userId, reset]);

  const onSubmit = async (data: CreatorProfileFormValues) => {
    if (editing && loadedUserId !== useAuthStore.getState().user?.id) return;
    try {
      const saveProfile = editing ? creatorProfileService.updateMyProfile : creatorProfileService.createProfile;
      const saved = await saveProfile({
        displayName: data.displayName,
        headline: editing ? data.headline : data.headline || undefined,
        bio: editing ? data.bio : data.bio || undefined,
        specialties: editing ? data.specialties : data.specialties || undefined,
        location: editing ? data.location : data.location || undefined,
        websiteUrl: editing ? data.websiteUrl : data.websiteUrl || undefined,
        bannerUrl: editing ? data.bannerUrl : data.bannerUrl || undefined,
        isAcceptingOrders,
        availableSlots: data.availableSlots,
      });

      toast.success(editing ? 'Đã cập nhật hồ sơ họa sĩ.' : 'Creator profile created successfully.');
      if (editing) router.push(`/creators/${saved.id}`);
    } catch (error: unknown) {
      const message = extractErrorMessage(error, 'Không lưu được hồ sơ. Vui lòng thử lại.');
      toast.error(message);
    }
  };

  if (editing && !isAuthenticated) {
    return (
      <section className="card panel">
        <div className="muted" style={{ padding: '16px' }}>
          Vui lòng <Link href="/login" className="lnk">đăng nhập</Link> để chỉnh sửa hồ sơ.
        </div>
      </section>
    );
  }

  if (editing && (!profileId || loadedUserId !== userId)) {
    return (
      <section className="card panel">
        <div role="status" className="muted" style={{ padding: '16px' }}>
          {loadError || 'Đang tải hồ sơ họa sĩ…'}
        </div>
      </section>
    );
  }

  const previewName = watch('displayName') || user?.fullName || 'Họa sĩ Artora';
  const previewHeadline = watch('headline') || 'Họa sĩ minh họa kỹ thuật số';
  const previewSpecialties = (watch('specialties') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const previewBanner = watch('bannerUrl') || '';
  const previewLocation = watch('location') || '';
  const previewWebsite = watch('websiteUrl') || '';
  const previewSlots = watch('availableSlots') ?? 0;

  return (
    <>
      <div className="pagehead">
        <h1>{editing ? 'Chỉnh sửa hồ sơ họa sĩ' : 'Thiết lập hồ sơ họa sĩ'}</h1>
        <div className="actions">
          {editing && profileId && (
            <Link href={`/creators/${profileId}`} className="btn">
              <Eye className="w-4 h-4" />
              Xem hồ sơ công khai
            </Link>
          )}
          <button
            type="submit"
            form="creator-profile-form"
            disabled={isSubmitting}
            className="btn primary"
          >
            <Check className="w-4 h-4" />
            {isSubmitting ? 'Đang lưu…' : editing ? 'Lưu thay đổi' : 'Tạo hồ sơ'}
          </button>
        </div>
      </div>

      <form id="creator-profile-form" onSubmit={handleSubmit(onSubmit)} className="cols2 apgrid">
        <section className="card panel">
          <div className="lbl" style={{ marginTop: 0, fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--muted)', marginBottom: '12px' }}>
            {editing ? 'Creator profile' : 'Creator onboarding'}
          </div>
          <div className="form">
            <div className="field">
              <label htmlFor="creator-profile-displayName">Tên hiển thị</label>
              <input
                id="creator-profile-displayName"
                className="inp"
                {...register('displayName')}
                placeholder="Etherea Vox"
              />
              {errors.displayName && (
                <span style={{ color: 'var(--err)', fontSize: '12px' }}>{errors.displayName.message}</span>
              )}
            </div>

            <div className="field">
              <label htmlFor="creator-profile-headline">Dòng giới thiệu ngắn</label>
              <input
                id="creator-profile-headline"
                className="inp"
                {...register('headline')}
                placeholder="Fantasy illustrator crafting cinematic worlds"
              />
              {errors.headline && (
                <span style={{ color: 'var(--err)', fontSize: '12px' }}>{errors.headline.message}</span>
              )}
            </div>

            <div className="field">
              <label htmlFor="creator-profile-bio">Giới thiệu</label>
              <textarea
                id="creator-profile-bio"
                className="inp"
                rows={4}
                {...register('bio')}
                placeholder="Chia sẻ với khách hàng về phong cách vẽ, quy trình làm việc và kinh nghiệm của bạn."
              />
              {errors.bio && (
                <span style={{ color: 'var(--err)', fontSize: '12px' }}>{errors.bio.message}</span>
              )}
            </div>

            <div className="field">
              <label htmlFor="creator-profile-specialties">Thế mạnh / phong cách</label>
              <input
                id="creator-profile-specialties"
                className="inp"
                {...register('specialties')}
                placeholder="Anime, fantasy, character design"
              />
              <span className="hint">Phân tách bằng dấu phẩy</span>
              {errors.specialties && (
                <span style={{ color: 'var(--err)', fontSize: '12px' }}>{errors.specialties.message}</span>
              )}
            </div>

            <div className="frow">
              <div className="field">
                <label htmlFor="creator-profile-location">Khu vực</label>
                <input
                  id="creator-profile-location"
                  className="inp"
                  {...register('location')}
                  placeholder="TP. Hồ Chí Minh"
                />
                {errors.location && (
                  <span style={{ color: 'var(--err)', fontSize: '12px' }}>{errors.location.message}</span>
                )}
              </div>

              <div className="field">
                <label htmlFor="creator-profile-websiteUrl">Trang web</label>
                <input
                  id="creator-profile-websiteUrl"
                  className="inp"
                  {...register('websiteUrl')}
                  placeholder="https://example.com"
                />
                {errors.websiteUrl && (
                  <span style={{ color: 'var(--err)', fontSize: '12px' }}>{errors.websiteUrl.message}</span>
                )}
              </div>
            </div>

            <div className="field">
              <label htmlFor="creator-profile-bannerUrl">URL ảnh bìa</label>
              <input
                id="creator-profile-bannerUrl"
                className="inp"
                {...register('bannerUrl')}
                placeholder="https://images.example.com/banner.jpg"
              />
              {errors.bannerUrl && (
                <span style={{ color: 'var(--err)', fontSize: '12px' }}>{errors.bannerUrl.message}</span>
              )}
            </div>
          </div>
        </section>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <section className="card panel">
            <h3>Nhận đơn đặt vẽ</h3>
            <div className="tg" style={{ marginTop: '10px', borderTop: 0 }}>
              <div>
                <b>Đang mở nhận đơn đặt vẽ</b>
                <small>Giúp khách hàng nhận biết ngay lượt trống nhận đơn của bạn.</small>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="Đang mở nhận đơn đặt vẽ"
                aria-checked={isAcceptingOrders}
                onClick={() => setIsAcceptingOrders((previous) => !previous)}
                className={`sw ${isAcceptingOrders ? 'on' : ''}`}
              >
                <i />
              </button>
            </div>

            <div className="field" style={{ marginTop: '12px' }}>
              <label htmlFor="creator-profile-slots">Số lượt nhận đơn</label>
              <input
                id="creator-profile-slots"
                type="number"
                min={0}
                max={100}
                className="inp"
                {...register('availableSlots', { valueAsNumber: true })}
              />
              <span className="hint">Khách hàng thấy tối đa {Number.isFinite(previewSlots) ? previewSlots : 0} lượt nhận đơn khả dụng.</span>
              {errors.availableSlots && (
                <span style={{ color: 'var(--err)', fontSize: '12px' }}>{errors.availableSlots.message}</span>
              )}
            </div>
          </section>

          <section className="card panel apprev">
            <div className="apcov">
              {/^https?:\/\//.test(previewBanner) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={previewBanner} alt="Ảnh bìa hồ sơ" />
              ) : (
                <div
                  style={{
                    width: '100%',
                    height: '100%',
                    background: 'linear-gradient(135deg, rgba(136,34,33,.22), rgba(212,175,55,.22))',
                  }}
                />
              )}
            </div>
            <div style={{ padding: '0 18px 18px' }}>
              <span
                className="av"
                style={{
                  width: '64px',
                  height: '64px',
                  fontSize: '20px',
                  marginTop: '-32px',
                  border: '3px solid var(--card)',
                  position: 'relative',
                }}
              >
                {user?.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.avatarUrl}
                    alt={previewName}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '999px' }}
                  />
                ) : (
                  previewName.slice(0, 2).toUpperCase()
                )}
              </span>

              <b style={{ display: 'block', fontSize: '17px', marginTop: '8px' }}>{previewName}</b>
              <small className="muted" style={{ display: 'block', marginTop: '2px' }}>
                {previewHeadline}
              </small>

              {(previewLocation || previewWebsite) && (
                <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginTop: '8px', fontSize: '12px', color: 'var(--muted)' }}>
                  {previewLocation && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <MapPin className="w-3.5 h-3.5" />
                      {previewLocation}
                    </span>
                  )}
                  {previewWebsite && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Globe className="w-3.5 h-3.5" />
                      {previewWebsite.replace(/^https?:\/\//, '')}
                    </span>
                  )}
                </div>
              )}

              {previewSpecialties.length > 0 && (
                <div className="tagrow" style={{ marginTop: '10px' }}>
                  {previewSpecialties.map((s) => (
                    <span key={s} className="chipt on sm">
                      {s}
                    </span>
                  ))}
                </div>
              )}

              <div style={{ marginTop: '12px', display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                <span className={`st ${isAcceptingOrders ? 'g' : 'n'}`}>
                  {isAcceptingOrders ? 'Đang nhận đơn' : 'Tạm đóng nhận đơn'}
                </span>
                <span className="muted" style={{ fontSize: '12px' }}>
                  {Number.isFinite(previewSlots) ? previewSlots : 0} lượt trống
                </span>
              </div>
            </div>
          </section>
        </div>
      </form>
    </>
  );
}
