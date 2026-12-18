'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import '@/styles/artora-admin.css';
import { useAuthStore } from '@/store/use-auth-store';
import { useLanguage } from '@/context/language-context';
import { AdminNavItem, AdminNavSection } from '../vertical-navbar/types';
import { AccessDenied } from '@/components/feedback/access-denied';

export interface AdminLayoutProps {
  children: React.ReactNode;
  sidebarItems?: AdminNavItem[];
  sidebarSections?: AdminNavSection[];
  adminBadgeText?: string;
  adminName?: string;
  adminRole?: string;
  showScreenIds?: boolean;
  className?: string;
  contentClassName?: string;
}

interface AdminNavEntry {
  href: string;
  label: string;
  labelEn: string;
  icon: string;
  adminOnly?: boolean;
}

const ADMIN_NAV_GROUPS: { title: string; titleEn: string; items: AdminNavEntry[] }[] = [
  {
    title: 'Tổng quan',
    titleEn: 'Overview',
    items: [{ href: '/admin', label: 'Dashboard', labelEn: 'Dashboard', icon: 'home' }],
  },
  {
    title: 'Người dùng & Creator',
    titleEn: 'Users & Creators',
    items: [
      { href: '/admin/users', label: 'Người dùng', labelEn: 'Users', icon: 'users', adminOnly: true },
      { href: '/admin/creator-verifications', label: 'Duyệt đơn', labelEn: 'Creator Applications', icon: 'shield' },
    ],
  },
  {
    title: 'Nội dung',
    titleEn: 'Content',
    items: [
      { href: '/admin/moderation', label: 'Kiểm duyệt nội dung', labelEn: 'Content Moderation', icon: 'image' },
      { href: '/admin/categories', label: 'Danh mục & thẻ', labelEn: 'Categories & Tags', icon: 'tag' },
      { href: '/admin/forensic', label: 'Kiểm tra watermark', labelEn: 'Watermark Forensics', icon: 'finger' },
    ],
  },
  {
    title: 'Giao dịch',
    titleEn: 'Transactions',
    items: [
      { href: '/admin/disputes', label: 'Tranh chấp & escrow', labelEn: 'Disputes & Escrow', icon: 'scale' },
      { href: '/admin/auctions', label: 'Đấu giá', labelEn: 'Auctions', icon: 'gavel' },
      { href: '/admin/auctions/risk', label: 'Rủi ro gian lận', labelEn: 'Fraud Risk', icon: 'alert' },
      { href: '/admin/deliveries', label: 'Giao nhận & ký quỹ', labelEn: 'Deliveries & Escrow', icon: 'truck' },
      { href: '/admin/penalties', label: 'Án phạt người bán', labelEn: 'Seller Penalties', icon: 'ban' },
      { href: '/admin/trades', label: 'Đổi tranh', labelEn: 'Art Trades', icon: 'swap' },
    ],
  },
  {
    title: 'Tài chính',
    titleEn: 'Finance',
    items: [
      { href: '/admin/payouts', label: 'Duyệt rút tiền', labelEn: 'Payout Approvals', icon: 'card', adminOnly: true },
      { href: '/admin/fee-policy', label: 'Phí & chính sách', labelEn: 'Fees & Policies', icon: 'sliders', adminOnly: true },
    ],
  },
  {
    title: 'Sự kiện',
    titleEn: 'Events',
    items: [{ href: '/admin/events', label: 'Sự kiện & giải thưởng', labelEn: 'Events & Awards', icon: 'trophy' }],
  },
  {
    title: 'Hệ thống',
    titleEn: 'System',
    items: [
      { href: '/admin/platform-config', label: 'Cấu hình nền tảng', labelEn: 'Platform Config', icon: 'cog', adminOnly: true },
      { href: '/admin/bugs', label: 'Báo lỗi & hỗ trợ', labelEn: 'Bug Reports & Support', icon: 'bug' },
    ],
  },
  {
    title: 'Cài đặt & Tài khoản',
    titleEn: 'Settings & Account',
    items: [
      { href: '/profile', label: 'Hồ sơ của tôi', labelEn: 'My Profile', icon: 'users' },
      { href: '/settings', label: 'Cài đặt hồ sơ', labelEn: 'Profile Settings', icon: 'cog' },
    ],
  },
];

function AdminIcon({ name }: { name: string }) {
  switch (name) {
    case 'home':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />
        </svg>
      );
    case 'users':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <circle cx="9" cy="8" r="4" />
          <path d="M2 21a7 7 0 0 1 14 0M16 3.1a4 4 0 0 1 0 7.8M22 21a7 7 0 0 0-4-6.3" />
        </svg>
      );
    case 'shield':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" />
          <path d="M9 12l2 2 4-4" />
        </svg>
      );
    case 'form':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <rect x="4" y="3" width="16" height="18" rx="2" />
          <path d="M8 7h8M8 11h8M8 15h5" />
        </svg>
      );
    case 'image':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <circle cx="9" cy="9" r="2" />
          <path d="M21 15l-3.1-3.1a2 2 0 0 0-2.8 0L6 21" />
        </svg>
      );
    case 'tag':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z" />
          <circle cx="7.5" cy="7.5" r="1.5" />
        </svg>
      );
    case 'finger':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <path d="M12 11v4M9 11a3 3 0 0 1 6 0v3c0 2-1 4-2 5M6 12a6 6 0 0 1 12 0v2M4 10a8 8 0 0 1 16 0" />
        </svg>
      );
    case 'scale':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <path d="M12 3v18M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0zM8 21h8" />
        </svg>
      );
    case 'gavel':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <path d="m14 4 6 6M10 8l6 6M12 6l-8 8 4 4 8-8M3 21h10" />
        </svg>
      );
    case 'alert':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <path d="M12 9v4M12 17h.01M10.3 3.9 2 18a2 2 0 0 0 1.7 3h16.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
        </svg>
      );
    case 'truck':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <path d="M1 3h15v13H1zM16 8h4l3 3v5h-7z" />
          <circle cx="5.5" cy="18.5" r="2.5" />
          <circle cx="18.5" cy="18.5" r="2.5" />
        </svg>
      );
    case 'ban':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="9" />
          <path d="m5.6 5.6 12.8 12.8" />
        </svg>
      );
    case 'swap':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <path d="M16 3l4 4-4 4M20 7H4M8 21l-4-4 4-4M4 17h16" />
        </svg>
      );
    case 'card':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <rect x="2" y="5" width="20" height="14" rx="2" />
          <path d="M2 10h20" />
        </svg>
      );
    case 'sliders':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />
        </svg>
      );
    case 'trophy':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <path d="M6 9H4a2 2 0 0 1-2-2V5h4M18 9h2a2 2 0 0 0 2-2V5h-4M6 3h12v7a6 6 0 0 1-12 0zM12 16v5M8 21h8" />
        </svg>
      );
    case 'bug':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <rect x="8" y="6" width="8" height="13" rx="4" />
          <path d="m4 10 4 2M20 10l-4 2M4 15l4-1M20 15l-4-1M9 6l-2-3M15 6l2-3" />
        </svg>
      );
    default:
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="3" />
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" />
        </svg>
      );
  }
}

function initialsOf(name?: string | null) {
  return (
    (name || 'AD')
      .trim()
      .split(/\s+/)
      .map((w) => w[0] || '')
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'AD'
  );
}

export function AdminLayout({
  children,
  adminName,
  adminRole = 'Quản trị viên',
  className = '',
  contentClassName = '',
}: AdminLayoutProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [navSearch, setNavSearch] = useState('');
  const searchRef = useRef<HTMLInputElement | null>(null);
  const acctRef = useRef<HTMLDivElement | null>(null);

  const authenticated = useAuthStore((state) => state.isAuthenticated);
  const user = useAuthStore((state) => state.user);
  const roles = useAuthStore((state) => state.roles);
  const clearAuth = useAuthStore((state) => state.clearAuth);

  const administrator = roles.some((role) => role.toLowerCase() === 'administrator');
  const moderator = roles.some((role) => role.toLowerCase() === 'moderator');
  const adminOnly = ['/admin/users', '/admin/fee-policy', '/admin/platform-config', '/admin/payouts'].some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );

  useEffect(() => {
    setIsMobileNavOpen(false);
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (acctRef.current && !acctRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, [menuOpen]);

  const filteredGroups = useMemo(() => {
    const q = navSearch.trim().toLowerCase();
    return ADMIN_NAV_GROUPS.map((group) => {
      const groupTitle = isVie ? group.title : group.titleEn;
      return {
        ...group,
        displayTitle: groupTitle,
        items: group.items
          .map((item) => ({
            ...item,
            displayLabel: isVie ? item.label : item.labelEn,
          }))
          .filter((item) => {
            if (item.adminOnly && !administrator) return false;
            if (!q) return true;
            return item.displayLabel.toLowerCase().includes(q) || groupTitle.toLowerCase().includes(q);
          }),
      };
    }).filter((g) => g.items.length > 0);
  }, [navSearch, administrator, isVie]);

  if (!authenticated || (!administrator && (!moderator || adminOnly))) {
    return <AccessDenied authenticated={authenticated} />;
  }

  const displayName = adminName || user?.fullName || user?.email || (isVie ? 'Hệ Thống Quản Trị' : 'System Admin');
  const roleLabel = administrator
    ? adminRole === 'Quản trị viên' && !isVie
      ? 'Administrator'
      : adminRole
    : isVie
      ? 'Kiểm duyệt viên'
      : 'Moderator';

  const handleLogout = () => {
    clearAuth();
    router.push('/login');
  };

  return (
    <div className={`artora-admin ${className}`}>
      <div className={`app${isSidebarCollapsed ? ' collapsed' : ''}${isMobileNavOpen ? ' open' : ''}`} id="app">
        <aside className="side">
          <div className="brand">
            <div>
              <Link
                href="/"
                className="wordmark"
                aria-label={isVie ? 'dillustration — về trang chủ' : 'dillustration — home'}
              >
                <span className="wordmark__text">dillustration</span>
                <span className="wordmark-dot" aria-hidden="true" />
              </Link>
              <span className="wm-sub">Admin Console</span>
            </div>
            <div className="act">
              <button
                type="button"
                className="iconbtn"
                id="menuBtn"
                aria-label="Mở/đóng menu"
                onClick={() => {
                  if (typeof window !== 'undefined' && window.innerWidth <= 860) {
                    setIsMobileNavOpen((v) => !v);
                  } else {
                    setIsSidebarCollapsed((v) => !v);
                  }
                }}
              >
                <svg className="ico" viewBox="0 0 24 24">
                  <rect x="3" y="3" width="18" height="18" rx="2" />
                  <path d="M9 3v18" />
                </svg>
              </button>
            </div>
          </div>

          <label className="sidesearch">
            <svg className="ico" viewBox="0 0 24 24">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <input
              ref={searchRef}
              type="search"
              placeholder={isVie ? 'Tìm kiếm' : 'Search'}
              aria-label={isVie ? 'Tìm kiếm trong menu' : 'Search menu'}
              value={navSearch}
              onChange={(e) => setNavSearch(e.target.value)}
            />
            <kbd>⌘K</kbd>
          </label>

          <nav id="nav" aria-label={isVie ? 'Điều hướng CMS' : 'CMS Navigation'}>
            {(() => {
              const activeHref = filteredGroups.flatMap((g) => g.items)
                .filter((i) =>
                  i.href === '/admin'
                    ? pathname === '/admin'
                    : pathname === i.href || pathname.startsWith(`${i.href}/`),
                )
                .sort((a, b) => b.href.length - a.href.length)[0]?.href;

              return filteredGroups.map((group) => (
                <React.Fragment key={group.title}>
                  <div className="group">{group.displayTitle}</div>
                  {group.items.map((item) => {
                    const isExact = item.href === activeHref;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={`nav${isExact ? ' on' : ''}`}
                        title={item.displayLabel}
                      >
                        <AdminIcon name={item.icon} />
                        <span>{item.displayLabel}</span>
                      </Link>
                    );
                  })}
                </React.Fragment>
              ));
            })()}
          </nav>

          <div className="acct" ref={acctRef}>
            <button
              type="button"
              className="chip"
              id="chip"
              aria-haspopup="true"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
            >
              <span
                className="av"
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: '50%',
                  background: 'var(--accent)',
                  color: '#fff',
                  display: 'grid',
                  placeItems: 'center',
                  fontSize: 13,
                  fontWeight: 600,
                  flexShrink: 0,
                  overflow: 'hidden',
                }}
              >
                {user?.avatarUrl ? (
                  <img src={user.avatarUrl} alt={displayName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  initialsOf(displayName)
                )}
              </span>
              <span className="who2">
                <b>{displayName}</b>
                <small>{roleLabel}</small>
              </span>
              <svg className="ico" viewBox="0 0 24 24" style={{ color: 'var(--muted)' }}>
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>

            <div className={`pop umenu${menuOpen ? ' open' : ''}`} role="menu">
              <div className="hd">
                <div style={{ minWidth: 0 }}>
                  <b>{displayName}</b>
                  <small>{user?.email}</small>
                </div>
              </div>
              <Link href="/profile">
                <AdminIcon name="users" />
                {isVie ? 'Hồ sơ của tôi' : 'My Profile'}
              </Link>
              <Link href="/settings">
                <AdminIcon name="cog" />
                {isVie ? 'Cài đặt hồ sơ' : 'Profile Settings'}
              </Link>
              {administrator && (
                <Link href="/admin/platform-config">
                  <AdminIcon name="sliders" />
                  {isVie ? 'Cấu hình nền tảng' : 'Platform Config'}
                </Link>
              )}
              <div className="sep" />
              <button type="button" onClick={handleLogout}>
                <svg className="ico" viewBox="0 0 24 24">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
                </svg>
                {isVie ? 'Đăng xuất' : 'Sign Out'}
              </button>
              <Link href="/">
                <svg className="ico" viewBox="0 0 24 24">
                  <path d="M15 18l-6-6 6-6" />
                </svg>
                {isVie ? 'Về phòng tranh' : 'Back to Gallery'}
              </Link>
            </div>
          </div>
        </aside>

        <main className={`main ${contentClassName}`}>
          <div className="wrap">{children}</div>
        </main>
      </div>
    </div>
  );
}

export const AdminConsoleLayout = AdminLayout;
