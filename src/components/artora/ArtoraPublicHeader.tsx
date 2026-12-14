'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuthStore } from '@/store/use-auth-store';
import { useLanguage } from '@/context/language-context';

export function ArtoraPublicHeader() {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { lang, setLang } = useLanguage();
  const language = lang === 'ENG' ? 'en' : 'vi';
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const user = useAuthStore((s) => s.user);
  const roles = useAuthStore((s) => s.roles);
  const hasHydrated = useAuthStore((s) => s.hasHydrated);

  const isAdmin = roles.some((r) => ['admin', 'moderator', 'staff'].includes(r.toLowerCase()));
  const workspaceHref = isAdmin ? '/admin' : '/client/owned-artworks';

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  const navItems = [
    { href: '/explore', label: language === 'en' ? 'Gallery' : 'Bộ sưu tập' },
    { href: '/creators', label: language === 'en' ? 'Artists' : 'Họa sĩ' },
    { href: '/auctions', label: language === 'en' ? 'Auctions' : 'Đấu giá' },
    { href: '/events', label: language === 'en' ? 'Events' : 'Sự kiện' },
    { href: '/guide', label: language === 'en' ? 'Guide' : 'Hướng dẫn' },
  ];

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
              {language === 'en' ? 'Live Auctions' : 'Phiên đấu giá đang mở'}
            </Link>
            {hasHydrated && isAuthenticated ? (
              <Link href={workspaceHref}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <circle cx="12" cy="8" r="4" />
                  <path d="M4 21a8 8 0 0 1 16 0" />
                </svg>
                {user?.fullName || user?.email || 'Không gian của tôi'}
              </Link>
            ) : (
              <Link href="/login">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <circle cx="12" cy="8" r="4" />
                  <path d="M4 21a8 8 0 0 1 16 0" />
                </svg>
                {language === 'en' ? 'Sign in' : 'Đăng nhập'}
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
            <div className="lang" id="lang" data-l={language} aria-label="Ngôn ngữ / Language">
              <i />
              <button
                type="button"
                data-l="vi"
                className={language === 'vi' ? 'on' : undefined}
                onClick={() => setLang('VIE')}
              >
                VI
              </button>
              <button
                type="button"
                data-l="en"
                className={language === 'en' ? 'on' : undefined}
                onClick={() => setLang('ENG')}
              >
                EN
              </button>
            </div>

            {hasHydrated && isAuthenticated ? (
              <Link className="btn navbtn" href={workspaceHref}>
                {isAdmin
                  ? 'Admin CMS'
                  : language === 'en'
                    ? 'My Workspace'
                    : 'Không gian của tôi'}
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d="M3 8h10M9 4l4 4-4 4" />
                </svg>
              </Link>
            ) : (
              <Link className="btn navbtn" href="/register">
                {language === 'en' ? 'Join Collective' : 'Tham gia Collective'}
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d="M3 8h10M9 4l4 4-4 4" />
                </svg>
              </Link>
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
