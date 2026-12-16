'use client';

import { useEffect, useState } from 'react';
import { Eye } from 'lucide-react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuthStore } from '@/store/use-auth-store';
import { ProfileSettingsForm } from '@/features/profile-settings/components/profile-settings-form';
import { SecuritySettingsForm } from '@/features/profile-settings/components/security-settings-form';
import { ProfileTabsSettingsForm } from '@/features/profile-settings/components/profile-tabs-settings-form';
import { DangerZoneForm } from '@/features/profile-settings/components/danger-zone-form';

type SettingsTab = 'profile' | 'security' | 'display' | 'danger';

// Tạm ẩn — chờ hoàn thiện migration DB (PublicVisibleTabs) và trang hồ sơ công khai
// trước khi bật lại cho user chỉnh sửa.
const SHOW_PROFILE_TABS_SETTINGS = false;

const tabs: Array<{ value: SettingsTab; label: string }> = [
  { value: 'profile', label: 'Hồ sơ' },
  { value: 'security', label: 'Tài khoản & Bảo mật' },
  ...(SHOW_PROFILE_TABS_SETTINGS ? [{ value: 'display' as const, label: 'Danh mục hồ sơ' }] : []),
  { value: 'danger', label: 'Xóa tài khoản' },
];

export default function SettingsPage() {
  const router = useRouter();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const hasHydrated = useAuthStore((state) => state.hasHydrated);
  const user = useAuthStore((state) => state.user);
  const [tab, setTab] = useState<SettingsTab>('profile');

  useEffect(() => {
    // Chờ Zustand persist đọc xong localStorage rồi mới quyết định — kiểm tra
    // isAuthenticated ngay khi mount sẽ luôn thấy false (giá trị mặc định) và
    // đá nhầm người dùng đã đăng nhập ra /login mỗi lần F5 hoặc mở link thẳng.
    if (hasHydrated && !isAuthenticated) {
      router.push('/login');
    }
  }, [hasHydrated, isAuthenticated, router]);

  if (!hasHydrated || !isAuthenticated) {
    return null;
  }

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Cài đặt hồ sơ</h1>
          <p className="sub">Quản lý thông tin cá nhân, bảo mật tài khoản và hiển thị hồ sơ.</p>
        </div>
        <div className="tools">
          {user?.id && (
            <Link href="/profile" className="btn">
              <Eye size={14} aria-hidden /> Xem hồ sơ công khai
            </Link>
          )}
        </div>
      </div>

      <div className="subtabs page">
        {tabs.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            className={tab === value ? 'active' : undefined}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="card panel">
        {tab === 'profile' && <ProfileSettingsForm />}
        {tab === 'security' && <SecuritySettingsForm />}
        {tab === 'display' && <ProfileTabsSettingsForm />}
        {tab === 'danger' && <DangerZoneForm />}
      </div>
    </>
  );
}
