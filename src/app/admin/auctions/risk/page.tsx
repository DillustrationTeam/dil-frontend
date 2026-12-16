'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useLanguage } from '@/context/language-context';
import { AdminRiskQueue } from '@/features/auction';

/**
 * Risk queue of AI Bid Fraud Detection (`/admin/auctions/risk`).
 */
export default function AdminAuctionRiskPage() {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  return (
    <div className="wrap">
      <div className="head">
        <div>
          <div className="crumb">{isVie ? 'Giao dịch' : 'Transactions'}</div>
          <h1>{isVie ? 'Hàng chờ rủi ro gian lận' : 'Fraud Risk Queue'}</h1>
        </div>
        <div className="tools">
          <Link href="/admin/auctions" className="btn">
            <ArrowLeft className="w-3.5 h-3.5" />
            {isVie ? 'Phiên đấu giá' : 'Auctions'}
          </Link>
        </div>
      </div>

      <AdminRiskQueue />
    </div>
  );
}
