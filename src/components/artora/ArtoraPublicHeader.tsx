'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/use-auth-store';
import { useLanguage } from '@/context/language-context';
import { NotificationBell } from '@/features/notification';

function initialsOf(name?: string | null) {
  const parts = (name || '?')
    .replace(/\(.*?\)/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function ArtoraPublicHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  const { lang } = useLanguage();
  const language = lang === 'ENG' ? 'en' : 'vi';
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const user = useAuthStore((s) => s.user);
  const roles = useAuthStore((s) => s.roles);
  const hasHydrated = useAuthStore((s) => s.hasHydrated);
  const clearAuth = useAuthStore((s) => s.clearAuth);

  const isAdmin = roles.some((r) => ['admin', 'administrator', 'moderator', 'staff'].includes(r.toLowerCase()));
  const isCreator = roles.some((r) => r.toLowerCase() === 'creator');
  const studioHref = isAdmin ? '/admin' : isCreator ? '/creator/commissions' : '/client/commissions';
  const roleLabel = isAdmin
    ? language === 'en'
      ? 'Administrator'
      : 'Quản trị viên'
    : isCreator
      ? language === 'en'
        ? 'Artist'
        : 'Họa sĩ'
      : language === 'en'
        ? 'Client'
        : 'Khách hàng';
  const displayName = user?.fullName || user?.email || (language === 'en' ? 'Member' : 'Thành viên');

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
    setUserMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!userMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, [userMenuOpen]);

  const navItems = [
    { href: '/explore', label: language === 'en' ? 'Collections' : 'Bộ sưu tập' },
    { href: '/creators', label: language === 'en' ? 'Artists' : 'Họa sĩ' },
    { href: '/auctions', label: language === 'en' ? 'Auctions' : 'Đấu giá' },
    { href: '/events', label: language === 'en' ? 'Events' : 'Sự kiện' },
    { href: '/guide', label: language === 'en' ? 'Guide' : 'Hướng dẫn' },
  ];

  const handleLogout = () => {
    setUserMenuOpen(false);
    clearAuth();
    router.push('/');
  };

  return (
    <>
      <div className="topbar">
        <div className="container">
          <span>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <path d="m3 16 5-5 4 4 3-3 6 6" />
              <circle cx="15.5" cy="8.5" r="1.5" />
            </svg>
            Digital Gallery &amp; Art Marketplace
          </span>
          <div className="r">
            <Link href="/auctions">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="m14 4 6 6M10 8l6 6M12 6l-8 8 4 4 8-8M3 21h10" />
              </svg>
              {language === 'en' ? 'Live auctions' : 'Phiên đấu giá đang mở'}
            </Link>
            {hasHydrated && isAuthenticated ? (
              <Link href={isAdmin ? '/admin' : '/client/commissions'}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <circle cx="12" cy="8" r="4" />
                  <path d="M4 21a8 8 0 0 1 16 0" />
                </svg>
                {isAdmin
                  ? language === 'en'
                    ? 'Admin Console'
                    : 'Trang quản trị'
                  : language === 'en'
                    ? 'My Workspace'
                    : 'Xưởng vẽ của tôi'}
              </Link>
            ) : (
              <Link href="/login">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <circle cx="12" cy="8" r="4" />
                  <path d="M4 21a8 8 0 0 1 16 0" />
                </svg>
                {language === 'en' ? 'Log in' : 'Đăng nhập'}
              </Link>
            )}
          </div>
        </div>
      </div>

      <nav className={`nav${scrolled ? ' scrolled' : ''}`} id="nav">
        <div className="container">
          <Link className="logo" href="/">
            <em>dillustration</em>
            <sup>®</sup>
          </Link>

          <div className={`menu${menuOpen ? ' open' : ''}`} id="menu">
            {navItems.map((item) => {
              const active = pathname === item.href || pathname?.startsWith(`${item.href}/`);
              return (
                <Link key={item.href} href={item.href} className={active ? 'on' : undefined}>
                  {item.label}
                </Link>
              );
            })}
          </div>

          <div className="nav-r">
            {hasHydrated && isAuthenticated ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Link className="dl-studio" href={studioHref}>
                  {isAdmin ? (
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="M12 3 4 6v6c0 5 3.4 8.3 8 9 4.6-.7 8-4 8-9V6z" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <rect x="3" y="3" width="7" height="7" rx="1.5" />
                      <rect x="14" y="3" width="7" height="7" rx="1.5" />
                      <rect x="3" y="14" width="7" height="7" rx="1.5" />
                      <rect x="14" y="14" width="7" height="7" rx="1.5" />
                    </svg>
                  )}
                  {isAdmin
                    ? language === 'en'
                      ? 'Admin'
                      : 'Quản trị'
                    : language === 'en'
                      ? 'Studio'
                      : 'Xưởng vẽ'}
                </Link>

                <NotificationBell
                  userId={user?.id ?? null}
                  triggerClassName="dl-bell"
                  badgeClassName="dl-bell-dot"
                  iconSize={18}
                />

                <div className={`dl-user${userMenuOpen ? ' open' : ''}`} ref={userMenuRef}>
                  <button
                    className="dl-chip"
                    type="button"
                    aria-haspopup="true"
                    aria-expanded={userMenuOpen}
                    onClick={() => setUserMenuOpen((v) => !v)}
                  >
                    <span className="dl-av">{initialsOf(displayName)}</span>
                    <span>
                      <b>{displayName}</b>
                      <small>{roleLabel}</small>
                    </span>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </button>

                  <div className="dl-menu" role="menu">
                    <div className="hd">
                      <b>{displayName}</b>
                      <small>{user?.email}</small>
                    </div>
                    {isAdmin ? (
                      <>
                        <Link href="/admin" className="hi">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                            <path d="M12 3 4 6v6c0 5 3.4 8.3 8 9 4.6-.7 8-4 8-9V6z" />
                          </svg>
                          {language === 'en' ? 'Admin Console' : 'Trang quản trị'}
                        </Link>
                        <Link href="/settings">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                            <circle cx="12" cy="12" r="3" />
                            <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" />
                          </svg>
                          {language === 'en' ? 'Settings' : 'Cài đặt'}
                        </Link>
                      </>
                    ) : (
                      <>
                        <Link href="/wallet">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                            <rect x="3" y="6" width="18" height="14" rx="2" />
                            <path d="M16 13h2M3 10h18" />
                          </svg>
                          {language === 'en' ? 'My Wallet' : 'Ví của tôi'}
                        </Link>
                        <Link href="/client/commissions">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                            <rect x="3" y="3" width="7" height="7" rx="1.5" />
                            <rect x="14" y="3" width="7" height="7" rx="1.5" />
                            <rect x="3" y="14" width="7" height="7" rx="1.5" />
                            <rect x="14" y="14" width="7" height="7" rx="1.5" />
                          </svg>
                          {language === 'en' ? 'My Studio' : 'Xưởng vẽ của tôi'}
                        </Link>
                        <Link href="/profile">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                            <circle cx="12" cy="8" r="4" />
                            <path d="M4 21a8 8 0 0 1 16 0" />
                          </svg>
                          {language === 'en' ? 'My Profile' : 'Hồ sơ của tôi'}
                        </Link>
                        <Link href="/settings">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                            <circle cx="12" cy="12" r="3" />
                            <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" />
                          </svg>
                          {language === 'en' ? 'Settings' : 'Cài đặt'}
                        </Link>
                        {!isCreator && (
                          <Link href="/become-creator" className="hi">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                              <path d="M9.5 14.5 3 21M14 4l6 6-7.5 7.5-6-6z" />
                            </svg>
                            {language === 'en' ? 'Become a Creator' : 'Trở thành họa sĩ'}
                          </Link>
                        )}
                      </>
                    )}
                    <div className="sep" />
                    <button type="button" onClick={handleLogout}>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
                      </svg>
                      {language === 'en' ? 'Sign Out' : 'Đăng xuất'}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <>
                <Link className="dl-login" href="/login">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3" />
                  </svg>
                  <span>{language === 'en' ? 'Log in' : 'Đăng nhập'}</span>
                </Link>
                <Link className="btn navbtn" href="/register">
                  {language === 'en' ? 'Join the Collective' : 'Tham gia Collective'}
                  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
                    <path d="M3 8h10M9 4l4 4-4 4" />
                  </svg>
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            className="burger"
            id="burger"
            aria-label="Menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <span />
            <span />
          </button>
        </div>
      </nav>
    </>
  );
}
