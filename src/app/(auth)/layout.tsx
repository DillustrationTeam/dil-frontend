'use client';

import React from 'react';
import '@/styles/artora-public.css';
import '@/styles/pages/auth.css';
import { ArtoraRevealObserver } from '@/components/artora/ArtoraRevealObserver';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="artora-public min-h-screen">
      <ArtoraRevealObserver />
      {children}
    </div>
  );
}
