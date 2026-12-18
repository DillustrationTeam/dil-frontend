'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/use-auth-store';
import { useLanguage } from '@/context/language-context';
import { NotificationBell } from '@/features/notification';

function NavIcon({ name }: { name: string }) {
  switch (name) {
    case 'bolt':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z" />
        </svg>
      );
    case 'form':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <rect x="4" y="3" width="16" height="18" rx="2" />
          <path d="M8 7h8M8 11h8M8 15h5" />
        </svg>
      );
    case 'send':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <path d="m22 2-7 20-4-9-9-4 20-7z" />
        </svg>
      );
    case 'ticket':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <path d="M3 9V7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z" />
        </svg>
      );
    case 'gavel':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <path d="m14 4 6 6M10 8l6 6M12 6l-8 8 4 4 8-8M3 21h10" />
        </svg>
      );
    case 'chat':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      );
    case 'shield':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" />
          <path d="M9 12l2 2 4-4" />
        </svg>
      );
    case 'wallet':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <rect x="3" y="6" width="18" height="14" rx="2" />
          <path d="M16 13h2M3 10h18M6 6l9-3 2 3" />
        </svg>
      );
    case 'down':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <path d="M12 3v12M7 10l5 5 5-5M5 21h14" />
        </svg>
      );
    case 'up':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <path d="M12 19V7M7 12l5-5 5 5M5 3h14" />
        </svg>
      );
    case 'clock':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case 'users':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21a8 8 0 0 1 16 0" />
        </svg>
      );
    case 'grid':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case 'queue':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <path d="M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18h.01" />
        </svg>
      );
    case 'swap':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <path d="M8 3L4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4" />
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
    case 'trend':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <path d="M3 17l6-6 4 4 8-8M15 7h6v6" />
        </svg>
      );
    case 'arrowUR':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <path d="M7 17 17 7M8 7h9v9" />
        </svg>
      );
    case 'pen':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <path d="M4 20l4-1 11-11-3-3L5 16z" />
          <path d="M14 6l3 3" />
        </svg>
      );
    case 'userpen':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <circle cx="9" cy="8" r="4" />
          <path d="M2 21a7 7 0 0 1 10-6.3M16 21l1-3 4-4-2-2-4 4-1 3z" />
        </svg>
      );
    case 'robot':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <rect x="4" y="8" width="16" height="11" rx="3" />
          <path d="M12 4v4M9 13h.01M15 13h.01M9 16h6M2 13v2M22 13v2" />
        </svg>
      );
    case 'palette':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.8-.9 1.8-1.9 0-.5-.2-.9-.5-1.3-.3-.3-.5-.8-.5-1.3 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3Z" />
          <circle cx="7.5" cy="11" r="1" />
          <circle cx="10" cy="7" r="1" />
          <circle cx="14.5" cy="7" r="1" />
          <circle cx="17" cy="10.5" r="1" />
        </svg>
      );
    case 'briefcase':
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <rect x="3" y="7" width="18" height="13" rx="2" />
          <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18" />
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

const CLIENT_NAV_GROUPS = [
  {
    title: 'Không gian khách hàng',
    titleEn: 'Client Workspace',
    items: [
      { href: '/client/owned-artworks', label: 'Tác phẩm đã sở hữu', labelEn: 'Owned Artworks', icon: 'bolt' },
      { href: '/client/commissions', label: 'Đơn vẽ của tôi', labelEn: 'My Commissions', icon: 'form' },
      { href: '/client/requests', label: 'Yêu cầu đã gửi', labelEn: 'Sent Requests', icon: 'send' },
      { href: '/vouchers', label: 'Mã giảm giá', labelEn: 'My Vouchers', icon: 'ticket' },
      { href: '/my-auctions', label: 'Đấu giá của tôi', labelEn: 'My Auctions', icon: 'gavel' },
      { href: '/workroom', label: 'Phòng làm việc', labelEn: 'Workroom', icon: 'chat' },
      { href: '/forensic', label: 'Thủy vân số', labelEn: 'Forensic Watermark', icon: 'shield' },
    ],
  },
  {
    title: 'Ví & Thanh toán',
    titleEn: 'Wallet & Payment',
    items: [
      { href: '/wallet', label: 'Ví của tôi', labelEn: 'My Wallet', icon: 'wallet' },
      { href: '/deposit', label: 'Nạp tiền', labelEn: 'Deposit', icon: 'down' },
      { href: '/payout', label: 'Rút tiền', labelEn: 'Payout', icon: 'up' },
    ],
  },
  {
    title: 'Cài đặt & Tài khoản',
    titleEn: 'Account & Settings',
    items: [
      { href: '/profile', label: 'Hồ sơ của tôi', labelEn: 'My Profile', icon: 'users' },
      { href: '/settings', label: 'Cài đặt hồ sơ', labelEn: 'Profile Settings', icon: 'cog' },
    ],
  },
];

const CREATOR_NAV_GROUPS = [
  {
    title: 'Đơn hàng & xưởng vẽ',
    titleEn: 'Commissions & Studio',
    items: [
      { href: '/creator/commissions', label: 'Tổng quan xưởng vẽ', labelEn: 'Studio Overview', icon: 'grid' },
      { href: '/creator/requests', label: 'Yêu cầu mới', labelEn: 'Incoming Requests', icon: 'clock' },
      { href: '/creator/waitlist', label: 'Danh sách chờ', labelEn: 'Waitlist', icon: 'queue' },
      { href: '/workroom', label: 'Phòng làm việc', labelEn: 'Workroom', icon: 'chat' },
    ],
  },
  {
    title: 'Trao đổi & Giao lưu',
    titleEn: 'Trade & Exchange',
    items: [
      { href: '/art-trades/create', label: 'Trao đổi', labelEn: 'Create Art Trade', icon: 'swap' },
      { href: '/art-trades', label: 'Trao đổi của tôi', labelEn: 'My Trades', icon: 'image' },
    ],
  },
  {
    title: 'Doanh thu & Rút tiền',
    titleEn: 'Revenue & Payout',
    items: [
      { href: '/creator/dashboard', label: 'Tổng quan doanh thu', labelEn: 'Revenue Overview', icon: 'trend' },
      { href: '/payout', label: 'Yêu cầu rút tiền', labelEn: 'Withdrawal Request', icon: 'arrowUR' },
    ],
  },
  {
    title: 'Khu vực làm việc',
    titleEn: 'Workstation',
    items: [
      { href: '/creator/artworks', label: 'Bộ sưu tập tác phẩm', labelEn: 'Artworks Portfolio', icon: 'pen' },
      { href: '/creator/services', label: 'Bảng giá & Dịch vụ', labelEn: 'Rate Card & Services', icon: 'grid' },
      { href: '/creator/profile/edit', label: 'Hồ sơ họa sĩ', labelEn: 'Creator Profile', icon: 'userpen' },
      { href: '/creator/events/jury', label: 'Giám khảo sự kiện', labelEn: 'Event Jury', icon: 'gavel' },
      { href: '/creator/vouchers', label: 'Mã giảm giá', labelEn: 'Vouchers', icon: 'ticket' },
      { href: '/creator/terms', label: 'Điều khoản & Bản quyền', labelEn: 'Terms & Licensing', icon: 'shield' },
      { href: '/forensic', label: 'Thủy vân số', labelEn: 'Forensic Watermark', icon: 'shield' },
      { href: '/creator/ai-rules', label: 'Tự động phản hồi', labelEn: 'Auto-reply', icon: 'robot' },
      { href: '/creator/assets', label: 'Tài nguyên & Presets', labelEn: 'Asset & Presets', icon: 'palette' },
    ],
  },
  {
    title: 'Cài đặt & Tài khoản',
    titleEn: 'Account & Settings',
    items: [
      { href: '/profile', label: 'Hồ sơ của tôi', labelEn: 'My Profile', icon: 'users' },
      { href: '/settings', label: 'Cài đặt hồ sơ', labelEn: 'Profile Settings', icon: 'cog' },
    ],
  },
];

const CREATOR_ONLY_PREFIXES = ['/creator', '/art-trades'];
const CLIENT_ONLY_PREFIXES = [
  '/client',
  '/vouchers',
  '/my-auctions',
  '/wallet',
  '/deposit',
  '/become-creator',
];

function inferModeFromPath(pathname: string | null): 'client' | 'creator' | null {
  if (!pathname) return null;
  if (CREATOR_ONLY_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return 'creator';
  }
  if (CLIENT_ONLY_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return 'client';
  }
  return null;
}

function initialsOf(name?: string | null) {
  return (
    (name || 'DL')
      .trim()
      .split(/\s+/)
      .map((w) => w[0] || '')
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'DL'
  );
}

export function ArtoraAccountShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { lang } = useLanguage();
  const isEng = lang === 'ENG';
  const user = useAuthStore((s) => s.user);
  const roles = useAuthStore((s) => s.roles);
  const hasHydrated = useAuthStore((s) => s.hasHydrated);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const clearAuth = useAuthStore((s) => s.clearAuth);
  const bellUserId = hasHydrated && isAuthenticated ? (user?.id ?? null) : null;

  const [collapsed, setCollapsed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [storedMode, setStoredMode] = useState<'client' | 'creator'>(() => {
    if (typeof window === 'undefined') return 'client';
    try {
      return window.localStorage.getItem('dil.ui.mode') === 'creator' ? 'creator' : 'client';
    } catch {
      return 'client';
    }
  });
  const acctRef = useRef<HTMLDivElement | null>(null);

  const isCreator = roles.some((r) => r.toLowerCase() === 'creator');
  const inferredMode = inferModeFromPath(pathname);
  const mode: 'client' | 'creator' = isCreator ? inferredMode ?? storedMode : 'client';

  useEffect(() => {
    if (!isCreator || !inferredMode) return;
    setStoredMode(inferredMode);
    try {
      window.localStorage.setItem('dil.ui.mode', inferredMode);
    } catch {
      // ignore storage errors
    }
  }, [isCreator, inferredMode]);

  const navGroups = mode === 'creator' ? CREATOR_NAV_GROUPS : CLIENT_NAV_GROUPS;
  const allNavHrefs = useMemo(
    () => navGroups.flatMap((g) => g.items.map((item) => item.href)),
    [navGroups],
  );

  const isNavActive = (itemHref: string) => {
    if (!pathname) return false;
    if (pathname === itemHref) return true;
    if (!pathname.startsWith(`${itemHref}/`)) return false;
    return !allNavHrefs.some(
      (other) =>
        other !== itemHref &&
        other.length > itemHref.length &&
        (pathname === other || pathname.startsWith(`${other}/`)),
    );
  };

  const displayName = user?.fullName || user?.email || (isEng ? 'Member' : 'Thành viên');
  const roleLabel =
    mode === 'creator'
      ? isEng
        ? 'Artist · Studio'
        : 'Họa sĩ · Xưởng vẽ'
      : isCreator
        ? isEng
          ? 'Artist · Client'
          : 'Họa sĩ · Khách hàng'
        : isEng
          ? 'Client'
          : 'Khách hàng';

  const switchMode = (next: 'client' | 'creator') => {
    if (!isCreator) return;
    setStoredMode(next);
    try {
      window.localStorage.setItem('dil.ui.mode', next);
    } catch {
      // ignore storage errors
    }
    router.push(next === 'creator' ? '/creator/commissions' : '/client/owned-artworks');
  };

  useEffect(() => {
    setMobileOpen(false);
    setMenuOpen(false);
  }, [pathname]);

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

  const handleLogout = () => {
    clearAuth();
    router.push('/login');
  };

  return (
    <div className="artora-account">
      <div className={`app${collapsed ? ' collapsed' : ''}${mobileOpen ? ' open' : ''}`} id="app">
        <aside className="side">
          <div className="brand">
            <div>
              <Link
                href="/"
                className="wordmark"
                aria-label={isEng ? 'dillustration — back to gallery' : 'dillustration — về phòng tranh'}
              >
                <span className="wordmark__text">dillustration</span>
                <span className="wordmark-dot" aria-hidden="true" />
              </Link>
            </div>
            <div className="act">
              <button
                type="button"
                className="iconbtn"
                id="menuBtn"
                aria-label={isEng ? 'Toggle navigation menu' : 'Mở/đóng menu'}
                onClick={() => {
                  if (typeof window !== 'undefined' && window.innerWidth <= 860) {
                    setMobileOpen((v) => !v);
                  } else {
                    setCollapsed((v) => !v);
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

          <nav
            id="nav"
            aria-label={
              mode === 'creator'
                ? isEng
                  ? 'Creator Studio'
                  : 'Xưởng vẽ họa sĩ'
                : isEng
                  ? 'Client Workspace'
                  : 'Không gian khách hàng'
            }
          >
            {navGroups.map((g) => (
              <React.Fragment key={g.title}>
                <div className="group">{isEng ? g.titleEn : g.title}</div>
                {g.items.map((n) => {
                  const active = isNavActive(n.href);
                  const displayLabel = isEng ? n.labelEn : n.label;
                  return (
                    <Link
                      key={n.href}
                      href={n.href}
                      className={`nav${active ? ' on' : ''}`}
                      title={displayLabel}
                    >
                      <NavIcon name={n.icon} />
                      <span>{displayLabel}</span>
                    </Link>
                  );
                })}
              </React.Fragment>
            ))}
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
                  <img
                    src={user.avatarUrl}
                    alt={displayName}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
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
              <Link href="/wallet">
                <NavIcon name="wallet" />
                {isEng ? 'My Wallet' : 'Ví của tôi'}
              </Link>
              {isCreator ? (
                <Link href="/creator/commissions">
                  <NavIcon name="grid" />
                  {isEng ? 'My Studio' : 'Xưởng vẽ của tôi'}
                </Link>
              ) : (
                <Link href="/become-creator" className="hi">
                  <NavIcon name="bolt" />
                  {isEng ? 'Become a Creator' : 'Trở thành họa sĩ'}
                </Link>
              )}
              <Link href="/profile">
                <NavIcon name="users" />
                {isEng ? 'My Profile' : 'Hồ sơ của tôi'}
              </Link>
              <Link href="/settings">
                <NavIcon name="cog" />
                {isEng ? 'Settings' : 'Cài đặt'}
              </Link>
              <div className="sep" />
              <button type="button" onClick={handleLogout}>
                <svg className="ico" viewBox="0 0 24 24">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
                </svg>
                {isEng ? 'Sign Out' : 'Đăng xuất'}
              </button>
              <Link href="/">
                <svg className="ico" viewBox="0 0 24 24">
                  <path d="M15 18l-6-6 6-6" />
                </svg>
                {isEng ? 'Back to Gallery' : 'Về phòng tranh'}
              </Link>
            </div>
          </div>
        </aside>

        <main className="main">
          <div className="wrap">
            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                alignItems: 'center',
                gap: 10,
                marginBottom: -8,
              }}
            >
              {isCreator && (
                <>
                  <span className="muted" style={{ fontSize: 12.5, fontWeight: 500 }}>
                    {mode === 'creator'
                      ? isEng
                        ? 'Creator Studio'
                        : 'Xưởng vẽ họa sĩ'
                      : isEng
                        ? 'Client Workspace'
                        : 'Không gian khách hàng'}
                  </span>
                  <div
                    className="modesw"
                    role="tablist"
                    aria-label={isEng ? 'Switch mode' : 'Chuyển chế độ'}
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === 'client'}
                      className={mode === 'client' ? 'on' : ''}
                      title={isEng ? 'Client Workspace' : 'Không gian khách hàng'}
                      aria-label={isEng ? 'Client Workspace' : 'Không gian khách hàng'}
                      onClick={() => switchMode('client')}
                    >
                      <NavIcon name="briefcase" />
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === 'creator'}
                      className={mode === 'creator' ? 'on' : ''}
                      title={isEng ? 'Creator Studio' : 'Xưởng vẽ họa sĩ'}
                      aria-label={isEng ? 'Creator Studio' : 'Xưởng vẽ họa sĩ'}
                      onClick={() => switchMode('creator')}
                    >
                      <NavIcon name="palette" />
                    </button>
                  </div>
                </>
              )}
              <NotificationBell
                userId={bellUserId}
                triggerClassName="btn bell"
                badgeClassName="dot"
                iconSize={18}
              />
            </div>
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
