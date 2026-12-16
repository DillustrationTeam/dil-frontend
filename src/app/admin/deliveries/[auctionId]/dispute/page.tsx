'use client';

import { useParams } from 'next/navigation';
import { AuctionDisputeArbitration } from '@/features/auction/components/auction-dispute-arbitration';

export default function AdminAuctionDisputeArbitrationPage() {
  const params = useParams<{ auctionId: string }>();
  return <AuctionDisputeArbitration auctionId={params.auctionId} />;
}
