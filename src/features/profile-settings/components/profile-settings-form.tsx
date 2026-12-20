'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Loader2, Pencil, Trash2, Upload, X } from 'lucide-react';
import type { Point } from 'react-easy-crop';
import toast from 'react-hot-toast';
import { useLanguage } from '@/context/language-context';
import { useAuthStore } from '@/store/use-auth-store';
import { useCloudinaryUpload } from '@/features/creator-studio/hooks/use-cloudinary-upload';
import { creatorProfileService } from '@/features/creator-studio/services/creator-profile.service';
import { authService } from '@/features/auth';
import { profileSettingsService } from '@/features/profile-settings/services/profile-settings.service';
import { clientProfileService } from '@/features/marketplace/services/client-profile.service';
import { ImageCropModal } from '@/components/image-crop-modal';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const AVATAR_TRANSFORMATION = 'c_fill,w_400,h_400,q_auto,f_auto';
const COVER_TRANSFORMATION = 'c_fill,w_1600,h_533,q_auto,f_auto';

function buildProfileSchema(isVie: boolean) {
  return z.object({
    fullName: z
      .string()
      .trim()
      .min(2, isVie ? 'Tên hiển thị phải từ 2-50 ký tự.' : 'Display name must be 2-50 characters.')
      .max(50, isVie ? 'Tên hiển thị phải từ 2-50 ký tự.' : 'Display name must be 2-50 characters.'),
    bio: z
      .string()
      .max(1000, isVie ? 'Giới thiệu bản thân tối đa 1000 ký tự.' : 'Bio must be at most 1000 characters.'),
    avatarUrl: z.string(),
    coverUrl: z.string(),
    socialLinks: z.array(z.string()),
    interestTags: z.array(z.string()),
    country: z.string(),
    timezone: z.string(),
    preferredLanguages: z.array(z.string()),
  });
}

type ProfileFormValues = z.infer<ReturnType<typeof buildProfileSchema>>;

const inputClass =
  'w-full rounded-xl border border-[#221E1A]/10 bg-[#FFFCF6] px-4 py-3 text-[#241F1A] outline-none focus:border-[#B24A26]';

const interestTagOptions = [
  'OC',
  'Fanart',
  'VTuber',
  'D&D',
  'Original',
  'Anime',
  'Furry',
  'Concept Art',
  'Cosplay Reference',
  'Chibi',
];

const languageOptions = ['Tiếng Việt', 'English', '日本語', '한국어', '中文'];

const countryOptions = [
  'Việt Nam',
  'United States',
  'Japan',
  'South Korea',
  'China',
  'Singapore',
  'Thailand',
  'Philippines',
  'Indonesia',
  'Australia',
];

const timezoneOptions = ['GMT+7', 'GMT+8', 'GMT+9', 'GMT+0', 'GMT-5', 'GMT-8', 'GMT+1', 'GMT+5:30'];

function ChipToggleGroup({
  options,
  selected,
  onToggle,
}: {
  options: string[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((option) => {
        const isSelected = selected.includes(option);
        return (
          <button
            key={option}
            type="button"
            onClick={() => onToggle(option)}
            className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
              isSelected
                ? 'border-[#B24A26] bg-[#B24A26]/15 text-[#241F1A]'
                : 'border-[#221E1A]/10 text-[#6E6459] hover:border-[#221E1A]/20'
            }`}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Nút thao tác ảnh (đổi / chỉnh / xoá) ẩn mặc định, chỉ hiện khi rê chuột vào ô ảnh
 * hoặc khi focus bàn phím vào trong ô. Thiết bị cảm ứng (không có hover) luôn hiện,
 * nếu không người dùng điện thoại sẽ không bao giờ thấy nút.
 */
const REVEAL_ON_COVER_HOVER =
  'opacity-0 transition-opacity duration-200 group-hover/cover:opacity-100 group-focus-within/cover:opacity-100 [@media(hover:none)]:opacity-100';
const REVEAL_ON_AVATAR_HOVER =
  'opacity-0 transition-opacity duration-200 group-hover/avatar:opacity-100 group-focus-within/avatar:opacity-100 [@media(hover:none)]:opacity-100';
const imageActionButton =
  'flex cursor-pointer items-center justify-center rounded-full bg-[#FFFCF6]/90 text-[#241F1A] shadow-sm backdrop-blur-sm transition-colors hover:bg-[#FFFCF6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B24A26]';

function ImageUploadSlot({
  label,
  hideLabel,
  value,
  isUploading,
  sizeClassName,
  rounded = 'rounded-xl',
  isVie,
  onSelectNewFile,
  onEditExisting,
  onRemove,
}: {
  label: string;
  hideLabel?: boolean;
  value: string;
  isUploading: boolean;
  sizeClassName: string;
  rounded?: string;
  isVie: boolean;
  onSelectNewFile: (file: File) => void;
  onEditExisting: () => void;
  onRemove: () => void;
}) {
  const inputId = `profile-upload-${label.replace(/\s+/g, '-').toLowerCase()}`;

  return (
    <div className="space-y-2">
      {!hideLabel && <label className="text-xs uppercase tracking-wider text-[#6E6459]">{label}</label>}
      <div
        className={`group/cover relative flex ${sizeClassName} w-full items-center justify-center overflow-hidden ${rounded} border border-dashed border-[#221E1A]/20 bg-[#FFFCF6] transition ${
          !value ? 'hover:border-[#B24A26]' : ''
        }`}
      >
        {value ? (
          <Image src={value} alt={label} fill unoptimized className="object-cover" />
        ) : (
          <label htmlFor={inputId} className="flex h-full w-full cursor-pointer flex-col items-center justify-center gap-2 text-[#6E6459]">
            {isUploading ? <Loader2 className="animate-spin" size={28} aria-hidden /> : <Upload size={28} aria-hidden />}
            <span className="text-xs">
              {isUploading
                ? isVie
                  ? 'Đang tải lên...'
                  : 'Uploading...'
                : isVie
                  ? 'Bấm để tải ảnh lên'
                  : 'Click to upload image'}
            </span>
          </label>
        )}
        {value && !isUploading && (
          <>
            {/* Lớp tối nhẹ để nút nổi trên mọi ảnh bìa, chỉ hiện cùng lúc với nút. */}
            <div aria-hidden className={`pointer-events-none absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-black/20 ${REVEAL_ON_COVER_HOVER}`} />
            <button
              type="button"
              title={isVie ? 'Xóa ảnh, quay về mặc định' : 'Remove image and reset to default'}
              aria-label={isVie ? 'Xóa ảnh bìa' : 'Remove cover image'}
              onClick={onRemove}
              className={`absolute right-2 top-2 h-8 w-8 ${imageActionButton} hover:text-[#A8321C] ${REVEAL_ON_COVER_HOVER}`}
            >
              <Trash2 className="h-4 w-4" />
            </button>
            {/* Góc dưới-trái bị avatar che nên gom "đổi ảnh" và "chỉnh sửa" về góc dưới-phải. */}
            <div className={`absolute bottom-2 right-2 flex items-center gap-2 ${REVEAL_ON_COVER_HOVER}`}>
              <label
                htmlFor={inputId}
                title={isVie ? 'Chọn ảnh khác' : 'Choose another image'}
                aria-label={isVie ? 'Chọn ảnh bìa khác' : 'Choose another cover image'}
                className={`h-8 w-8 ${imageActionButton}`}
              >
                <Upload className="h-4 w-4" />
              </label>
              <button
                type="button"
                title={isVie ? 'Chỉnh sửa vùng cắt' : 'Edit crop'}
                onClick={onEditExisting}
                className={`h-8 gap-1.5 px-3 ${imageActionButton}`}
              >
                <Pencil className="h-4 w-4" />
                <span className="text-xs font-medium">{isVie ? 'Chỉnh sửa' : 'Edit'}</span>
              </button>
            </div>
          </>
        )}
        <input
          id={inputId}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          disabled={isUploading}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onSelectNewFile(file);
            event.target.value = '';
          }}
        />
      </div>
    </div>
  );
}

function AvatarUploadSlot({
  value,
  isUploading,
  isVie,
  onSelectNewFile,
  onEditExisting,
  onRemove,
}: {
  value: string;
  isUploading: boolean;
  isVie: boolean;
  onSelectNewFile: (file: File) => void;
  onEditExisting: () => void;
  onRemove: () => void;
}) {
  const inputId = 'profile-upload-avatar-circle';

  return (
    <div className="group/avatar relative h-24 w-24 sm:h-32 sm:w-32">
      <div
        className={`relative h-full w-full overflow-hidden rounded-full border-4 border-[#F7F2E9] bg-[#F0E7D8] transition ${
          !value ? 'hover:border-[#B24A26]' : ''
        }`}
      >
        {value ? (
          <Image src={value} alt={isVie ? 'Ảnh đại diện' : 'Avatar'} fill unoptimized className="object-cover" />
        ) : (
          <label
            htmlFor={inputId}
            className="flex h-full w-full cursor-pointer flex-col items-center justify-center text-[#6E6459]"
          >
            {isUploading ? <Loader2 className="animate-spin" size={22} aria-hidden /> : <Upload size={22} aria-hidden />}
          </label>
        )}
        <input
          id={inputId}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          disabled={isUploading}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onSelectNewFile(file);
            event.target.value = '';
          }}
        />
        {value && !isUploading && (
          // Nút nằm gọn TRONG vòng tròn ảnh, trên lớp tối, chỉ hiện khi hover/focus.
          <div className={`absolute inset-0 flex items-center justify-center gap-1 bg-black/40 sm:gap-1.5 ${REVEAL_ON_AVATAR_HOVER}`}>
            <label
              htmlFor={inputId}
              title={isVie ? 'Chọn ảnh khác' : 'Choose another image'}
              aria-label={isVie ? 'Chọn ảnh đại diện khác' : 'Choose another avatar'}
              className={`h-7 w-7 sm:h-8 sm:w-8 ${imageActionButton}`}
            >
              <Upload className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </label>
            <button
              type="button"
              title={isVie ? 'Chỉnh sửa vùng cắt' : 'Edit crop'}
              aria-label={isVie ? 'Chỉnh sửa vùng cắt ảnh đại diện' : 'Edit avatar crop'}
              onClick={onEditExisting}
              className={`h-7 w-7 sm:h-8 sm:w-8 ${imageActionButton}`}
            >
              <Pencil className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>
            <button
              type="button"
              title={isVie ? 'Xóa ảnh, quay về mặc định' : 'Remove image and reset to default'}
              aria-label={isVie ? 'Xóa ảnh đại diện' : 'Remove avatar'}
              onClick={onRemove}
              className={`h-7 w-7 sm:h-8 sm:w-8 ${imageActionButton} hover:text-[#A8321C]`}
            >
              <Trash2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function ProfileSettingsForm() {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const profileSchema = useMemo(() => buildProfileSchema(isVie), [isVie]);
  const user = useAuthStore((state) => state.user);
  const roles = useAuthStore((state) => state.roles);
  const setUser = useAuthStore((state) => state.setUser);
  const isCreator = roles.some((role) => role.toLowerCase() === 'creator');
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);

  const {
    register,
    handleSubmit,
    control,
    setValue,
    reset,
    getValues,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      fullName: user?.fullName ?? '',
      bio: user?.bio ?? '',
      avatarUrl: user?.avatarUrl ?? '',
      coverUrl: user?.coverUrl ?? '',
      socialLinks: user?.socialLinks && user.socialLinks.length > 0 ? user.socialLinks : [''],
      interestTags: [],
      country: '',
      timezone: '',
      preferredLanguages: [],
    },
  });

  const avatarUrl = useWatch({ control, name: 'avatarUrl' });
  const coverUrl = useWatch({ control, name: 'coverUrl' });
  const socialLinks = useWatch({ control, name: 'socialLinks' });
  const interestTags = useWatch({ control, name: 'interestTags' });
  const preferredLanguages = useWatch({ control, name: 'preferredLanguages' });
  const bio = useWatch({ control, name: 'bio' });

  const avatarUpload = useCloudinaryUpload('profile-avatars');
  const coverUpload = useCloudinaryUpload('profile-covers');

  type CropSession = { src: string; crop: Point; zoom: number; rotation: number };
  const [cropSessions, setCropSessions] = useState<{ avatar: CropSession | null; cover: CropSession | null }>({
    avatar: null,
    cover: null,
  });
  const [cropTarget, setCropTargetKind] = useState<'avatar' | 'cover' | null>(null);

  const [customTagInput, setCustomTagInput] = useState('');
  const [customLanguageInput, setCustomLanguageInput] = useState('');

  // Nạp dữ liệu THẬT của hồ sơ. Ba nguồn, gộp một lần rồi reset form:
  //   1. GET /auth/me           → tên, avatar, ảnh bìa, bio, social links (bảng Users)
  //   2. GET /creator/me        → nghệ sĩ: displayName/bio/banner/specialties/location (CreatorProfiles)
  //   3. GET /clients/{id}      → sở thích, quốc gia, múi giờ, ngôn ngữ (ClientProfiles, có thể 404)
  useEffect(() => {
    if (!user?.id) {
      setIsLoadingProfile(false);
      return;
    }

    let cancelled = false;

    const loadProfile = async () => {
      setIsLoadingProfile(true);
      const next: ProfileFormValues = {
        ...getValues(),
        fullName: user.fullName ?? '',
        bio: user.bio ?? '',
        avatarUrl: user.avatarUrl ?? '',
        coverUrl: user.coverUrl ?? '',
        socialLinks: user.socialLinks && user.socialLinks.length > 0 ? user.socialLinks : [''],
        interestTags: [],
        country: '',
        timezone: '',
        preferredLanguages: [],
      };

      // 1. Người dùng mới nhất từ server (localStorage có thể là bản cũ thiếu bio/ảnh)
      try {
        const { user: fresh, roles: freshRoles } = await authService.getCurrentUser();
        if (cancelled) return;
        next.fullName = fresh.fullName ?? next.fullName;
        next.bio = fresh.bio ?? next.bio;
        next.avatarUrl = fresh.avatarUrl ?? next.avatarUrl;
        next.coverUrl = fresh.coverUrl ?? next.coverUrl;
        if (fresh.socialLinks && fresh.socialLinks.length > 0) next.socialLinks = fresh.socialLinks;
        setUser(fresh, freshRoles);
      } catch {
        // Mất mạng — dùng bản trong store
      }

      // 2. Hồ sơ nghệ sĩ: bio/ảnh bìa/specialties sống ở đây, không phải bảng Users
      if (isCreator) {
        try {
          const creatorProfile = await creatorProfileService.getMyProfile();
          if (cancelled) return;
          // Tên công khai của nghệ sĩ nằm ở CreatorProfiles.DisplayName → ưu tiên hiển thị
          if (creatorProfile.displayName) next.fullName = creatorProfile.displayName;
          if (!next.bio.trim() && creatorProfile.bio) next.bio = creatorProfile.bio;
          if (!next.coverUrl && creatorProfile.bannerUrl) next.coverUrl = creatorProfile.bannerUrl;
          if (!next.country && creatorProfile.location) next.country = creatorProfile.location;
          if (creatorProfile.specialties) {
            next.interestTags = creatorProfile.specialties
              .split(',')
              .map((tag) => tag.trim())
              .filter(Boolean);
          }
        } catch {
          // Chưa tạo Creator Profile
        }
      }

      // 3. Hồ sơ người dùng (sở thích/quốc gia/ngôn ngữ) — có thể chưa tồn tại
      try {
        const clientProfile = await clientProfileService.getClientById(user.id);
        if (cancelled) return;
        if (clientProfile.interestTags?.length) next.interestTags = clientProfile.interestTags;
        next.country = clientProfile.country ?? next.country;
        next.timezone = clientProfile.timezone ?? next.timezone;
        if (clientProfile.preferredLanguages?.length) next.preferredLanguages = clientProfile.preferredLanguages;
      } catch {
        // Chưa thiết lập Client Profile — giữ giá trị đã có
      }

      if (cancelled) return;
      reset(next);
      setIsLoadingProfile(false);
    };

    void loadProfile();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, isCreator]);

  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (isDirty) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  const handleSelectNewFile = (kind: 'avatar' | 'cover', file: File) => {
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      toast.error(isVie ? 'Chỉ nhận tệp JPG, PNG hoặc WebP.' : 'Only JPG, PNG, or WebP files are allowed.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast.error(isVie ? 'Dung lượng ảnh tối đa 5MB.' : 'Maximum image size is 5MB.');
      return;
    }

    setCropSessions((previous) => {
      const old = previous[kind];
      if (old?.src.startsWith('blob:')) URL.revokeObjectURL(old.src);
      return { ...previous, [kind]: { src: URL.createObjectURL(file), crop: { x: 0, y: 0 }, zoom: 1, rotation: 0 } };
    });
    setCropTargetKind(kind);
  };

  const handleEditExisting = (kind: 'avatar' | 'cover') => {
    setCropSessions((previous) => {
      if (previous[kind]) return previous;
      const currentValue = kind === 'avatar' ? avatarUrl : coverUrl;
      if (!currentValue) return previous;
      return { ...previous, [kind]: { src: currentValue, crop: { x: 0, y: 0 }, zoom: 1, rotation: 0 } };
    });
    setCropTargetKind(kind);
  };

  const handleCropCancel = () => {
    setCropTargetKind(null);
  };

  const handleCropConfirm = async (blob: Blob) => {
    if (!cropTarget) return;
    const kind = cropTarget;
    setCropTargetKind(null);

    const file = new File([blob], `${kind}.jpg`, { type: 'image/jpeg' });
    const transformation = kind === 'avatar' ? AVATAR_TRANSFORMATION : COVER_TRANSFORMATION;
    const upload = kind === 'avatar' ? avatarUpload : coverUpload;
    const url = await upload.upload(file, transformation);
    if (url) {
      setValue(kind === 'avatar' ? 'avatarUrl' : 'coverUrl', url, { shouldDirty: true });
    } else {
      toast.error(upload.error ?? (isVie ? 'Không thể tải ảnh lên.' : 'Failed to upload image.'));
    }
  };

  const updateCropSession = (kind: 'avatar' | 'cover', patch: Partial<CropSession>) => {
    setCropSessions((previous) => (previous[kind] ? { ...previous, [kind]: { ...previous[kind]!, ...patch } } : previous));
  };

  const updateSocialLink = (index: number, value: string) => {
    const next = [...socialLinks];
    next[index] = value;
    setValue('socialLinks', next, { shouldDirty: true });
  };

  const addSocialLink = () => {
    setValue('socialLinks', [...socialLinks, ''], { shouldDirty: true });
  };

  const removeSocialLink = (index: number) => {
    setValue(
      'socialLinks',
      socialLinks.filter((_, i) => i !== index),
      { shouldDirty: true }
    );
  };

  const toggleInterestTag = (tag: string) => {
    setValue(
      'interestTags',
      interestTags.includes(tag) ? interestTags.filter((t) => t !== tag) : [...interestTags, tag],
      { shouldDirty: true }
    );
  };

  const addCustomTag = () => {
    const tag = customTagInput.trim();
    if (!tag) return;
    if (!interestTags.includes(tag)) {
      setValue('interestTags', [...interestTags, tag], { shouldDirty: true });
    }
    setCustomTagInput('');
  };

  const removeInterestTag = (tag: string) => {
    setValue(
      'interestTags',
      interestTags.filter((t) => t !== tag),
      { shouldDirty: true }
    );
  };

  const toggleLanguage = (lang: string) => {
    setValue(
      'preferredLanguages',
      preferredLanguages.includes(lang)
        ? preferredLanguages.filter((l) => l !== lang)
        : [...preferredLanguages, lang],
      { shouldDirty: true }
    );
  };

  const addCustomLanguage = () => {
    const lang = customLanguageInput.trim();
    if (!lang) return;
    if (!preferredLanguages.includes(lang)) {
      setValue('preferredLanguages', [...preferredLanguages, lang], { shouldDirty: true });
    }
    setCustomLanguageInput('');
  };

  const onSubmit = async (values: ProfileFormValues) => {
    const cleanedSocialLinks = values.socialLinks.map((link) => link.trim()).filter((link) => link.length > 0);

    try {
      const updatedUser = await profileSettingsService.updateProfile({
        fullName: values.fullName.trim(),
        bio: values.bio.trim(),
        avatarUrl: values.avatarUrl,
        coverUrl: values.coverUrl,
        socialLinks: cleanedSocialLinks,
      });
      setUser(updatedUser, roles);

      // Nghệ sĩ: hồ sơ công khai đọc từ CreatorProfiles → phải ghi cả ở đó,
      // nếu không bio/ảnh bìa vừa sửa sẽ không hiện trên trang hồ sơ.
      if (isCreator) {
        try {
          await creatorProfileService.updateMyProfile({
            displayName: values.fullName.trim(),
            bio: values.bio.trim(),
            bannerUrl: values.coverUrl || undefined,
            location: values.country.trim() || undefined,
            specialties: values.interestTags.join(', ') || undefined,
          });
        } catch {
          toast.error(
            isVie
              ? 'Đã lưu tài khoản, nhưng chưa cập nhật được hồ sơ nghệ sĩ công khai.'
              : 'Account saved, but failed to update public creator profile.',
          );
        }
      }

      // Hồ sơ người dùng là tuỳ chọn — 404 với tài khoản chưa tạo Client Profile,
      // không được làm hỏng lượt lưu.
      try {
        await clientProfileService.updateMyProfile({
          interestTags: values.interestTags,
          country: values.country.trim() || undefined,
          timezone: values.timezone.trim() || undefined,
          preferredLanguages: values.preferredLanguages,
        });
      } catch {
        // bỏ qua
      }

      toast.success(isVie ? 'Đã lưu thay đổi hồ sơ.' : 'Profile changes saved.');
      reset({ ...values, socialLinks: cleanedSocialLinks.length > 0 ? cleanedSocialLinks : [''] });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : isVie ? 'Không thể lưu hồ sơ.' : 'Failed to save profile.',
      );
    }
  };

  if (isLoadingProfile) {
    return (
      <div className="glass-container rounded-[32px] p-6 md:p-8 max-w-3xl mx-auto space-y-6">
        <div className="skeleton h-40 w-full rounded-2xl" />
        <div className="space-y-2">
          <div className="skeleton h-3 w-28" />
          <div className="skeleton h-11 w-full rounded-xl" />
        </div>
        <div className="space-y-2">
          <div className="skeleton h-3 w-40" />
          <div className="skeleton h-28 w-full rounded-xl" />
        </div>
        <p className="text-xs text-[var(--ash-dim)]">
          {isVie ? 'Đang tải hồ sơ của bạn…' : 'Loading your profile…'}
        </p>
      </div>
    );
  }

  return (
    <>
      <form onSubmit={handleSubmit(onSubmit)} className="glass-container rounded-[32px] p-6 md:p-8 max-w-3xl mx-auto space-y-8">
        <div className="space-y-2">
          <label className="text-xs uppercase tracking-wider text-[#6E6459]">
            {isVie ? 'Ảnh đại diện & ảnh bìa' : 'Avatar & Cover Image'}
          </label>
          <div className="relative mb-12 sm:mb-16">
            <ImageUploadSlot
              label={isVie ? 'Ảnh bìa' : 'Cover Image'}
              hideLabel
              rounded="rounded-2xl"
              value={coverUrl}
              isUploading={coverUpload.isUploading}
              sizeClassName="h-40 sm:h-56"
              isVie={isVie}
              onSelectNewFile={(file) => handleSelectNewFile('cover', file)}
              onEditExisting={() => handleEditExisting('cover')}
              onRemove={() => {
                setValue('coverUrl', '', { shouldDirty: true });
                setCropSessions((previous) => ({ ...previous, cover: null }));
              }}
            />
            <div className="absolute -bottom-10 left-5 sm:-bottom-14 sm:left-7">
              <AvatarUploadSlot
                value={avatarUrl}
                isUploading={avatarUpload.isUploading}
                isVie={isVie}
                onSelectNewFile={(file) => handleSelectNewFile('avatar', file)}
                onEditExisting={() => handleEditExisting('avatar')}
                onRemove={() => {
                  setValue('avatarUrl', '', { shouldDirty: true });
                  setCropSessions((previous) => ({ ...previous, avatar: null }));
                }}
              />
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-xs uppercase tracking-wider text-[#6E6459]">
            {isVie ? 'Tên hiển thị' : 'Display Name'}
          </label>
          <input
            {...register('fullName')}
            className={inputClass}
            placeholder={isVie ? 'Tên hiển thị của bạn' : 'Your display name'}
          />
          {errors.fullName && <p className="text-[#A8321C] text-xs">{errors.fullName.message}</p>}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs uppercase tracking-wider text-[#6E6459]">
              {isVie ? 'Giới thiệu bản thân (Bio)' : 'Bio'}
            </label>
            <span className="text-[10px] text-[var(--ash-dim)]">{bio.length}/1000</span>
          </div>
          <textarea
            {...register('bio')}
            className={`${inputClass} min-h-[120px] resize-y`}
            placeholder={isVie ? 'Vài dòng giới thiệu về bạn...' : 'A few lines about yourself...'}
          />
          {errors.bio && <p className="text-[#A8321C] text-xs">{errors.bio.message}</p>}
        </div>

        <div className="space-y-3">
          <label className="text-xs uppercase tracking-wider text-[#6E6459]">
            {isVie ? 'Liên kết mạng xã hội' : 'Social Links'}
          </label>
          {socialLinks.map((link, index) => (
            <div key={index} className="flex gap-2">
              <input
                value={link}
                onChange={(event) => updateSocialLink(index, event.target.value)}
                className={inputClass}
                placeholder="https://facebook.com/..."
              />
              {socialLinks.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeSocialLink(index)}
                  className="rounded-xl border border-[#221E1A]/10 px-3 text-[#6E6459] hover:border-[#A8321C]/30 hover:text-[#A8321C]"
                  aria-label={isVie ? 'Xóa liên kết' : 'Remove link'}
                >
                  <X size={18} aria-hidden />
                </button>
              )}
            </div>
          ))}
          <button type="button" onClick={addSocialLink} className="text-xs font-semibold text-[#B24A26] hover:underline">
            {isVie ? '+ Thêm link khác' : '+ Add another link'}
          </button>
        </div>

        <div className="space-y-6 border-t border-[#221E1A]/10 pt-8">
          <p className="text-xs uppercase tracking-wider text-[#B24A26]">
            {isVie ? 'Hồ sơ công khai (hiện trên trang profile)' : 'Public Profile (shown on your profile page)'}
          </p>

          <div className="space-y-2">
            <label className="text-xs uppercase tracking-wider text-[#6E6459]">
              {isVie ? 'Phong cách / Thể loại quan tâm' : 'Interested Styles / Genres'}
            </label>
            <ChipToggleGroup options={interestTagOptions} selected={interestTags} onToggle={toggleInterestTag} />
            {interestTags.filter((tag) => !interestTagOptions.includes(tag)).length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {interestTags
                  .filter((tag) => !interestTagOptions.includes(tag))
                  .map((tag) => (
                    <span
                      key={tag}
                      className="flex items-center gap-1.5 rounded-full border border-[#B24A26] bg-[#B24A26]/15 px-3 py-1.5 text-xs font-medium text-[#241F1A]"
                    >
                      {tag}
                      <button
                        type="button"
                        onClick={() => removeInterestTag(tag)}
                        aria-label={isVie ? `Xóa tag ${tag}` : `Remove tag ${tag}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
              </div>
            )}
            <div className="flex gap-2 pt-1">
              <input
                value={customTagInput}
                onChange={(event) => setCustomTagInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    addCustomTag();
                  }
                }}
                className={inputClass}
                placeholder={isVie ? 'Tự thêm phong cách khác...' : 'Add a custom style...'}
              />
              <button
                type="button"
                onClick={addCustomTag}
                className="shrink-0 rounded-xl border border-[#221E1A]/10 px-4 text-xs font-semibold text-[#B24A26] hover:border-[#B24A26]"
              >
                {isVie ? 'Thêm' : 'Add'}
              </button>
            </div>
          </div>

          <div className="grid gap-6 sm:grid-cols-2">
            <div className="space-y-2">
              <label className="text-xs uppercase tracking-wider text-[#6E6459]">
                {isVie ? 'Quốc gia' : 'Country'}{' '}
                <span className="normal-case text-[var(--ash-dim)]">
                  {isVie ? '(để trống nếu không muốn hiển thị)' : '(leave blank to hide)'}
                </span>
              </label>
              <input
                {...register('country')}
                list="country-suggestions"
                className={inputClass}
                placeholder={isVie ? 'vd: Việt Nam' : 'e.g. Viet Nam'}
              />
              <datalist id="country-suggestions">
                {countryOptions.map((option) => (
                  <option key={option} value={option} />
                ))}
              </datalist>
            </div>
            <div className="space-y-2">
              <label className="text-xs uppercase tracking-wider text-[#6E6459]">
                {isVie ? 'Múi giờ' : 'Timezone'}{' '}
                <span className="normal-case text-[var(--ash-dim)]">
                  {isVie ? '(để trống nếu không muốn hiển thị)' : '(leave blank to hide)'}
                </span>
              </label>
              <input
                {...register('timezone')}
                list="timezone-suggestions"
                className={inputClass}
                placeholder={isVie ? 'vd: GMT+7' : 'e.g. GMT+7'}
              />
              <datalist id="timezone-suggestions">
                {timezoneOptions.map((option) => (
                  <option key={option} value={option} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs uppercase tracking-wider text-[#6E6459]">
              {isVie ? 'Ngôn ngữ giao tiếp' : 'Preferred Languages'}{' '}
              <span className="normal-case text-[var(--ash-dim)]">
                {isVie ? '(để trống nếu không muốn hiển thị)' : '(leave blank to hide)'}
              </span>
            </label>
            <ChipToggleGroup options={languageOptions} selected={preferredLanguages} onToggle={toggleLanguage} />
            {preferredLanguages.filter((lang) => !languageOptions.includes(lang)).length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {preferredLanguages
                  .filter((lang) => !languageOptions.includes(lang))
                  .map((lang) => (
                    <span
                      key={lang}
                      className="flex items-center gap-1.5 rounded-full border border-[#B24A26] bg-[#B24A26]/15 px-3 py-1.5 text-xs font-medium text-[#241F1A]"
                    >
                      {lang}
                      <button
                        type="button"
                        onClick={() => toggleLanguage(lang)}
                        aria-label={isVie ? `Xóa ngôn ngữ ${lang}` : `Remove language ${lang}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
              </div>
            )}
            <div className="flex gap-2 pt-1">
              <input
                value={customLanguageInput}
                onChange={(event) => setCustomLanguageInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    addCustomLanguage();
                  }
                }}
                className={inputClass}
                placeholder={isVie ? 'Tự thêm ngôn ngữ khác...' : 'Add another language...'}
              />
              <button
                type="button"
                onClick={addCustomLanguage}
                className="shrink-0 rounded-xl border border-[#221E1A]/10 px-4 text-xs font-semibold text-[#B24A26] hover:border-[#B24A26]"
              >
                {isVie ? 'Thêm' : 'Add'}
              </button>
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={isSubmitting || !isDirty}
          className="w-full rounded-xl bg-[#B24A26] py-3.5 text-sm font-bold text-[#F7F2E9] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? (isVie ? 'Đang lưu...' : 'Saving...') : isVie ? 'Lưu thay đổi' : 'Save Changes'}
        </button>
      </form>

      {cropTarget && cropSessions[cropTarget] && (
        <ImageCropModal
          imageSrc={cropSessions[cropTarget]!.src}
          aspect={cropTarget === 'avatar' ? 1 : 3}
          crop={cropSessions[cropTarget]!.crop}
          zoom={cropSessions[cropTarget]!.zoom}
          rotation={cropSessions[cropTarget]!.rotation}
          onCropChange={(crop) => updateCropSession(cropTarget, { crop })}
          onZoomChange={(zoom) => updateCropSession(cropTarget, { zoom })}
          onRotationChange={(rotation) => updateCropSession(cropTarget, { rotation })}
          onCancel={handleCropCancel}
          onConfirm={handleCropConfirm}
        />
      )}
    </>
  );
}
