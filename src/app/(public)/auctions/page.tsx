'use client';

import { useSyncExternalStore } from 'react';
import { AuctionListScreen } from '@/features/auction';
import { useAuthStore } from '@/store/use-auth-store';

function subscribeHydration(listener: () => void) {
  const unsubscribeStart = useAuthStore.persist.onHydrate(listener);
  const unsubscribeFinish = useAuthStore.persist.onFinishHydration(listener);
  return () => { unsubscribeStart(); unsubscribeFinish(); };
}

export default function AuctionsPage() {
  const ready = useSyncExternalStore(subscribeHydration, () => useAuthStore.persist.hasHydrated(), () => false);
  const user = useAuthStore((state) => state.user);
  const accessToken = useAuthStore((state) => state.accessToken);
  const roles = useAuthStore((state) => state.roles);
  const userId = ready && accessToken ? user?.id ?? null : null;
  const isCreator = ready && !!accessToken && roles.some((r) => r.toLowerCase() === 'creator');

  return <AuctionListScreen userId={userId} isCreator={isCreator} />;
}
