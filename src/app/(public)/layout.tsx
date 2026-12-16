'use client';

import React, { Suspense } from 'react';
import '@/styles/artora-public.css';
import { ArtoraPublicHeader } from '@/components/artora/ArtoraPublicHeader';
import { ArtoraPublicFooter } from '@/components/artora/ArtoraPublicFooter';
import { ArtoraRevealObserver } from '@/components/artora/ArtoraRevealObserver';

export default function PublicLayout({
  children,
  artworkModal,
}: {
  children: React.ReactNode;
  artworkModal: React.ReactNode;
}) {
  return (
    <Suspense fallback={children}>
      <div className="artora-public min-h-screen flex flex-col">
        <ArtoraRevealObserver />
        <ArtoraPublicHeader />
        <main className="flex-1">{children}</main>
        <ArtoraPublicFooter />
      </div>
      {artworkModal}
    </Suspense>
  );
}
