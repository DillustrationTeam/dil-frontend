'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/use-auth-store';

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
    default:
      return (
        <svg className="ico" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="3" />
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" />
        </svg>
      );
  }
}

const NAV_GROUPS = [
  {
    title: 'Không gian khách hàng',
    items: [
      { href: '/client/owned-artworks', label: 'Tác phẩm đã sở hữu', icon: 'bolt' },
      { href: '/client/commissions', label: 'Đơn vẽ của tôi', icon: 'form' },
      { href: '/client/requests', label: 'Yêu cầu đã gửi', icon: 'send' },
      { href: '/vouchers', label: 'Mã giảm giá', icon: 'ticket' },
      { href: '/my-auctions', label: 'Đấu giá của tôi', icon: 'gavel' },
      { href: '/workroom', label: 'Phòng làm việc', icon: 'chat' },
      { href: '/forensic', label: 'Thủy vân số', icon: 'shield' },
    ],
  },
  {
    title: 'Ví & Thanh toán',
    items: [
      { href: '/wallet', label: 'Ví của tôi', icon: 'wallet' },
      { href: '/deposit', label: 'Nạp tiền', icon: 'down' },
      { href: '/payout', label: 'Rút tiền', icon: 'up' },
    ],
  },
  {
    title: 'Cài đặt & Tài khoản',
    items: [
      { href: '/profile', label: 'Hồ sơ của tôi', icon: 'users' },
      { href: '/settings', label: 'Cài đặt hồ sơ', icon: 'cog' },
    ],
  },
];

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
  const user = useAuthStore((s) => s.user);
  const roles = useAuthStore((s) => s.roles);
  const clearAuth = useAuthStore((s) => s.clearAuth);

  const [collapsed, setCollapsed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const acctRef = useRef<HTMLDivElement | null>(null);

  const isCreator = roles.some((r) => r.toLowerCase() === 'creator');
  const displayName = user?.fullName || user?.email || 'Thành viên';
  const roleLabel = isCreator ? 'Họa sĩ · Khách hàng' : 'Khách hàng';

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
              <Link href="/" className="wordmark" aria-label="dillustration — về phòng tranh">
                <span className="wordmark__text">dillustration</span>
                <span className="wordmark-dot" aria-hidden="true" />
              </Link>
            </div>
            <div className="act">
              <button
                type="button"
                className="iconbtn"
                id="menuBtn"
                aria-label="Mở/đóng menu"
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

          <nav id="nav" aria-label="Không gian khách hàng">
            {NAV_GROUPS.map((g) => (
              <React.Fragment key={g.title}>
                <div className="group">{g.title}</div>
                {g.items.map((n) => {
                  const active = pathname === n.href || pathname?.startsWith(`${n.href}/`);
                  return (
                    <Link
                      key={n.href}
                      href={n.href}
                      className={`nav${active ? ' on' : ''}`}
                      title={n.label}
                    >
                      <NavIcon name={n.icon} />
                      <span>{n.label}</span>
                    </Link>
                  );
                })}
              </React.Fragment>
            ))}

            {isCreator && (
              <>
                <div className="group">Xưởng vẽ Họa sĩ</div>
                <Link
                  href="/creator/dashboard"
                  className={`nav${pathname?.startsWith('/creator') ? ' on' : ''}`}
                  title="Xưởng vẽ của tôi"
                >
                  <NavIcon name="form" />
                  <span>Xưởng vẽ của tôi</span>
                </Link>
              </>
            )}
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
                Ví của tôi
              </Link>
              {isCreator ? (
                <Link href="/creator/commissions">
                  <NavIcon name="form" />
                  Xưởng vẽ của tôi
                </Link>
              ) : (
                <Link href="/become-creator" className="hi">
                  <NavIcon name="bolt" />
                  Trở thành họa sĩ
                </Link>
              )}
              <Link href="/profile">
                <NavIcon name="users" />
                Hồ sơ của tôi
              </Link>
              <Link href="/settings">
                <NavIcon name="cog" />
                Cài đặt
              </Link>
              <div className="sep" />
              <button type="button" onClick={handleLogout}>
                <svg className="ico" viewBox="0 0 24 24">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
                </svg>
                Đăng xuất
              </button>
              <Link href="/">
                <svg className="ico" viewBox="0 0 24 24">
                  <path d="M15 18l-6-6 6-6" />
                </svg>
                Về phòng tranh
              </Link>
            </div>
          </div>
        </aside>

        <main className="main">
          <div className="wrap">{children}</div>
        </main>
      </div>
    </div>
  );
}
