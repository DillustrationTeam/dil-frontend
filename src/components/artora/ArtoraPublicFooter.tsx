'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { categoriesService, type CategoryDto } from '@/features/marketplace/services/categories.service';
import { useLanguage } from '@/context/language-context';

export function ArtoraPublicFooter() {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [categories, setCategories] = useState<CategoryDto[]>([]);

  useEffect(() => {
    let active = true;
    categoriesService
      .getCategories()
      .then((items) => {
        if (active) setCategories(items.slice(0, 4));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);
  return (
    <footer id="contact">
      <div className="container">
        <div className="fgrid">
          <div className="about-f">
            <Link className="logo" href="/">
              <em>dillustration</em>
              <sup>®</sup>
            </Link>
            <p>
              {isVie
                ? 'Nơi nghệ thuật kết nối những tâm hồn — ngắm, đặt vẽ và lưu giữ những tác phẩm chạm tới bạn.'
                : 'Where art connects kindred spirits — discover, commission, and collect works that move you.'}
            </p>
          </div>
          <div>
            <h4>{isVie ? 'Khám phá' : 'Explore'}</h4>
            <ul>
              <li><Link href="/explore">{isVie ? 'Bộ sưu tập' : 'Collections'}</Link></li>
              <li><Link href="/creators">{isVie ? 'Họa sĩ trên sàn' : 'Artists'}</Link></li>
              <li><Link href="/auctions">{isVie ? 'Đấu giá' : 'Auctions'}</Link></li>
              <li><Link href="/events">{isVie ? 'Sự kiện' : 'Events'}</Link></li>
            </ul>
          </div>
          <div>
            <h4>{isVie ? 'Sàn tranh' : 'Gallery'}</h4>
            <ul>
              <li><Link href="/explore">{isVie ? 'Tất cả tác phẩm' : 'All artworks'}</Link></li>
              <li><Link href="/#ranking">{isVie ? 'Xếp hạng' : 'Rankings'}</Link></li>
              <li><Link href="/creators">{isVie ? 'Tất cả họa sĩ' : 'All artists'}</Link></li>
            </ul>
          </div>
          <div>
            <h4>{isVie ? 'Tài khoản' : 'Account'}</h4>
            <ul>
              <li><Link href="/login">{isVie ? 'Đăng nhập' : 'Sign in'}</Link></li>
              <li><Link href="/register">{isVie ? 'Tham gia Collective' : 'Join Collective'}</Link></li>
              <li><Link href="/guide">{isVie ? 'Hướng dẫn' : 'Guide'}</Link></li>
            </ul>
          </div>
          <div>
            <h4>{isVie ? 'Dòng tranh' : 'Genres'}</h4>
            <ul>
              {categories.length > 0 ? (
                categories.map((c) => (
                  <li key={c.id}>
                    <Link href={`/explore?category=${encodeURIComponent(c.id)}`}>{c.name}</Link>
                  </li>
                ))
              ) : (
                <li>
                  <Link href="/explore">{isVie ? 'Tất cả dòng tranh' : 'All genres'}</Link>
                </li>
              )}
            </ul>
          </div>
        </div>

        <div className="fbot">
          <div>
            <h5>dillustration</h5>
            <div className="h">Digital Gallery &amp; Art Marketplace</div>
            <div className="cp">
              {isVie ? '© 2026 dillustration. Bảo lưu mọi quyền.' : '© 2026 dillustration. All rights reserved.'}
            </div>
          </div>
          <div className="social">
            <a href="#contact" aria-label="Facebook">
              <svg viewBox="0 0 24 24" fill="currentColor">
                <path d="M14 8h3V4h-3c-2.8 0-4.5 1.8-4.5 4.6V11H7v4h2.5v6h4v-6H16l.5-4h-3V8.8c0-.5.3-.8.5-.8Z" />
              </svg>
            </a>
            <a href="#contact" aria-label="Instagram">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <rect x="3" y="3" width="18" height="18" rx="5" />
                <circle cx="12" cy="12" r="4" />
                <circle cx="17.5" cy="6.5" r="1" fill="currentColor" />
              </svg>
            </a>
            <a href="#contact" aria-label="Behance">
              <svg viewBox="0 0 24 24" fill="currentColor">
                <path d="M8.3 11.3c1-.5 1.6-1.3 1.6-2.5C9.9 6.5 8.2 6 6.3 6H1v12h5.5c2.1 0 4.1-1 4.1-3.4 0-1.5-.7-2.6-2.3-3.3ZM3.4 8h2.3c.9 0 1.7.2 1.7 1.2 0 .9-.6 1.3-1.5 1.3H3.4V8Zm2.6 8H3.4v-3.3h2.7c1.1 0 1.8.5 1.8 1.6 0 1.2-.8 1.7-1.9 1.7ZM15 7h5v1.3h-5zm2.6 2.8c-2.8 0-4.6 2-4.6 4.6 0 2.7 1.7 4.6 4.6 4.6 2.2 0 3.6-1 4.3-3.1h-2.2c-.3.8-1.2 1.2-2 1.2-1.4 0-2.2-.8-2.2-2.2h6.6c.2-2.9-1.4-5.1-4.5-5.1Zm-2.1 3.6c.1-1.1.8-1.8 2-1.8s1.8.7 1.9 1.8h-3.9Z" />
              </svg>
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
