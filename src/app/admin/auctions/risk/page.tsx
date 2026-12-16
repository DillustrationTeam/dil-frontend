'use client';

import { AdminRiskQueue } from '@/features/auction';

/**
 * Risk queue of AI Bid Fraud Detection.
 *
 * Kept as its own route under the admin auctions section so the operator surface stays untouched:
 * the existing page keeps its KPI cards and settlement table, and this page reuses the same shell,
 * tokens and typography. Deep link from the auction detail strip points here.
 */
export default function AdminAuctionRiskPage() {
  return (
    <div className="wrap">
      <div className="pagehead">
        <div>
          <h1>Hàng chờ rủi ro</h1>
          <p className="desc">
            Phiên bị bộ phát hiện gian lận gắn cờ, xếp theo điểm rủi ro. Mở phiếu để xem bằng chứng rồi
            quyết định bỏ qua hoặc xác nhận.
          </p>
        </div>
      </div>

      <AdminRiskQueue />
    </div>
  );
}
