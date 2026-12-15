'use client';

import { useEffect, useState } from 'react';
import { ShieldAlert, Truck } from 'lucide-react';
import { AdminDeliveryDashboard, AuctionPenaltyConsole } from '@/features/auction';

type ShippingTab = 'deliveries' | 'penalties';

/**
 * "Giao nhận & Ký quỹ" gộp hai mặt của cùng một nghiệp vụ:
 *   - Đơn giao nhận: theo dõi vận đơn, ký quỹ và phân xử khiếu nại.
 *   - Án phạt người bán: hệ quả của những khiếu nại đã được xác nhận.
 *
 * Án phạt trước đây là một mục riêng trên sidebar; gộp vào đây để người vận hành đi từ
 * "đơn này có vấn đề" sang "người bán này đã bị phạt mấy lần" trong một màn.
 */
export default function AdminDeliveriesPage() {
  const [tab, setTab] = useState<ShippingTab>('deliveries');

  // Deep link: /admin/deliveries?tab=penalties (route cũ /admin/penalties chuyển về đây).
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get('tab');
    if (requested === 'penalties' || requested === 'deliveries') {
      setTab(requested);
    }
  }, []);

  function selectTab(next: ShippingTab) {
    setTab(next);
    const url = new URL(window.location.href);
    if (next === 'deliveries') url.searchParams.delete('tab');
    else url.searchParams.set('tab', next);
    window.history.replaceState(null, '', url.toString());
  }

  return (
    <div className="wrap">
      <div className="seg" role="tablist" aria-label="Giao nhận và án phạt" style={{ marginBottom: 16 }}>
        <button type="button" role="tab" aria-selected={tab === 'deliveries'} className={tab === 'deliveries' ? 'on' : undefined} onClick={() => selectTab('deliveries')}>
          <Truck size={14} style={{ display: 'inline', marginRight: 6 }} /> Đơn giao nhận &amp; ký quỹ
        </button>
        <button type="button" role="tab" aria-selected={tab === 'penalties'} className={tab === 'penalties' ? 'on' : undefined} onClick={() => selectTab('penalties')}>
          <ShieldAlert size={14} style={{ display: 'inline', marginRight: 6 }} /> Án phạt người bán
        </button>
      </div>

      {tab === 'deliveries' ? <AdminDeliveryDashboard /> : <AuctionPenaltyConsole />}
    </div>
  );
}
