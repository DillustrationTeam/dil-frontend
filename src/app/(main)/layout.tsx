'use client';

import React from 'react';
import '@/styles/artora-account.css';
import { useAuthStore } from '@/store/use-auth-store';
import { useLanguage } from '@/context/language-context';
import { SignInRequired } from '@/components/feedback/sign-in-required';
import { ArtoraAccountShell } from '@/components/artora/ArtoraAccountShell';

export default function MainLayout({ children }: { children: React.ReactNode }) {
  const authenticated = useAuthStore((state) => state.isAuthenticated);
  const hasHydrated = useAuthStore((state) => state.hasHydrated);
  const { lang } = useLanguage();
  const isEng = lang === 'ENG';

  if (!hasHydrated) {
    return (
      <div
        className="artora-account flex min-h-[100dvh] items-center justify-center p-6"
        aria-busy="true"
        aria-live="polite"
      >
        <span className="sr-only">{isEng ? 'Restoring session…' : 'Đang khôi phục phiên đăng nhập…'}</span>
        <div className="card p-6 text-center">
          {isEng ? 'Loading workspace…' : 'Đang tải không gian làm việc…'}
        </div>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="min-h-[100dvh] bg-[#fffcf1] text-[#2e0206]">
        <SignInRequired
          fullPage
          title={isEng ? 'Sign in to open workspace' : 'Đăng nhập để mở không gian làm việc'}
          description={
            isEng
              ? 'Commissions, collections, wallet, and workroom are tied to your account — sign in to continue.'
              : 'Đơn vẽ, bộ sưu tập, ví và phòng làm việc đều gắn với tài khoản của bạn — đăng nhập để tiếp tục.'
          }
        />
      </div>
    );
  }

  return <ArtoraAccountShell>{children}</ArtoraAccountShell>;
}
