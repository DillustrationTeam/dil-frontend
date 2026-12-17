'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { formatUniformDateTime } from '@/lib/date-utils';
import { auctionService, auctionError } from '../services/auction.service';
import type { AuctionListItemDto, MyActiveBidDto } from '../types/auction.types';
import { useAuthStore } from '@/store/use-auth-store';

type DashboardTab = 'all' | 'leading' | 'outbid' | 'watching';

type DashboardRow =
  | { key: string; kind: 'bid'; bid: MyActiveBidDto }
  | { key: string; kind: 'watch'; watched: AuctionListItemDto };

function fmtVnd(value: number) {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(value))} ₫`;
}

const WATCHED_STATUS: Record<string, { label: string; tone: string }> = {
  Scheduled: { label: 'Sắp diễn ra', tone: 'b' },
  Active: { label: 'Đang diễn ra', tone: 'g' },
  Ended: { label: 'Đã kết thúc', tone: 'o' },
  Settled: { label: 'Đã chốt', tone: 'g' },
  Cancelled: { label: 'Đã hủy', tone: 'r' },
  Expired: { label: 'Hết hạn thanh toán', tone: 'r' },
  AwaitingPhysical: { label: 'Chờ xác nhận tranh vật lý', tone: 'o' },
  InTransit: { label: 'Đang giao tranh vật lý', tone: 'b' },
  Completed: { label: 'Hoàn tất giao dịch', tone: 'g' },
  Disputed: { label: 'Đang khiếu nại', tone: 'r' },
};

export function BiddingDashboardScreen({
  initialTab = 'all',
}: {
  initialTab?: DashboardTab;
}) {
  const accessToken = useAuthStore((s) => s.accessToken);
  const [bids, setBids] = useState<MyActiveBidDto[]>([]);
  const [watched, setWatched] = useState<AuctionListItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<DashboardTab>(initialTab);
  const [unwatchingId, setUnwatchingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const [bidsRes, watchRes] = await Promise.all([
        auctionService.getMyActiveBids(undefined, 24).catch(() => ({ items: [] })),
        auctionService.getMyWatched(undefined, 24).catch(() => ({ items: [] })),
      ]);
      setBids(bidsRes.items);
      setWatched(watchRes.items);
    } catch (err) {
      toast.error(auctionError(err) || 'Không tải được danh sách đấu giá.');
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleUnwatch = async (auctionId: string) => {
    setUnwatchingId(auctionId);
    try {
      await auctionService.watch(auctionId, false);
      setWatched((prev) => prev.filter((w) => w.auctionId !== auctionId));
      toast.success('Đã bỏ theo dõi phiên');
    } catch (err) {
      toast.error(auctionError(err) || 'Không thể bỏ theo dõi.');
    } finally {
      setUnwatchingId(null);
    }
  };

  const leadCount = useMemo(
    () => bids.filter((b) => b.participationStatus === 'Leading').length,
    [bids],
  );
  const outbidCount = useMemo(
    () => bids.filter((b) => b.participationStatus !== 'Leading').length,
    [bids],
  );
  const totalLocked = useMemo(
    () => bids.reduce((sum, b) => sum + (b.lockedAmount ?? 0), 0),
    [bids],
  );

  // "Tất cả" = phiên tôi có đặt giá + phiên tôi đang theo dõi (không trùng nhau).
  const rows = useMemo<DashboardRow[]>(() => {
    const picked =
      tab === 'leading'
        ? bids.filter((b) => b.participationStatus === 'Leading')
        : tab === 'outbid'
          ? bids.filter((b) => b.participationStatus !== 'Leading')
          : bids;
    const bidRows: DashboardRow[] = picked.map((b) => ({
      key: `bid:${b.auctionId}`,
      kind: 'bid',
      bid: b,
    }));
    if (tab !== 'all') return bidRows;
    const seen = new Set(picked.map((b) => b.auctionId));
    return [
      ...bidRows,
      ...watched
        .filter((w) => !seen.has(w.auctionId))
        .map((w) => ({ key: `watch:${w.auctionId}`, kind: 'watch' as const, watched: w })),
    ];
  }, [bids, watched, tab]);

  const watchedOnlyCount = useMemo(() => {
    const bidIds = new Set(bids.map((b) => b.auctionId));
    return watched.filter((w) => !bidIds.has(w.auctionId)).length;
  }, [bids, watched]);

  const statusPill = (status: string) => {
    const st = WATCHED_STATUS[status] ?? { label: status, tone: 'n' };
    return <span className={`st ${st.tone}`}>{st.label}</span>;
  };

  const watchActions = (auctionId: string) => (
    <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
      <button
        type="button"
        className="btn sm"
        disabled={unwatchingId === auctionId}
        onClick={() => void handleUnwatch(auctionId)}
      >
        Bỏ theo dõi
      </button>
      <Link className="btn sm primary" href={`/auctions/${auctionId}`}>
        Xem phiên
      </Link>
    </div>
  );

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Phiên Đấu Giá Của Tôi</h1>
        </div>
        <div className="tools">
          <Link className="btn" href="/my-auctions/statistics">
            Thống kê
          </Link>
          <Link className="btn" href="/my-auctions/deliveries">
            Đơn giao tranh vật lý
          </Link>
          <Link className="btn" href="/my-auctions/penalties">
            Tôi bị báo cáo
          </Link>
          <button type="button" className="btn" onClick={() => void loadData()} disabled={loading}>
            Cập nhật
          </button>
        </div>
      </div>

      <div className="stats">
        <div className="card stat">
          <div className="l">Tổng tiền đang khóa cọc</div>
          <div className="v">{fmtVnd(totalLocked)}</div>
        </div>
        <div className="card stat">
          <div className="l">Đang dẫn đầu</div>
          <div className="v">{leadCount} phiên</div>
        </div>
        <div className="card stat">
          <div className="l">Bị đè giá</div>
          <div className="v">{outbidCount} phiên</div>
        </div>
      </div>

      <section className="card tcard">
        <div className="thead">
          <div className="r">
            <div className="tabs">
              {(
                [
                  ['all', 'Tất cả', bids.length + watchedOnlyCount],
                  ['leading', 'Đang dẫn đầu', leadCount],
                  ['outbid', 'Bị đè giá', outbidCount],
                  ['watching', 'Phiên tôi đang theo dõi', watched.length],
                ] as const
              ).map(([k, label, cnt]) => (
                <button
                  key={k}
                  type="button"
                  className={tab === k ? 'on' : undefined}
                  onClick={() => setTab(k)}
                >
                  {label}
                  <span>{cnt}</span>
                </button>
              ))}
            </div>
            <span className="live">Cập nhật thời gian thực</span>
          </div>
        </div>

        {loading ? (
          <div className="empty sm">
            <b>Đang tải phiên đấu giá…</b>
          </div>
        ) : tab === 'watching' ? (
          watched.length > 0 ? (
            <div className="tscroll">
              <table>
                <thead>
                  <tr>
                    <th>Tác phẩm</th>
                    <th className="num">Giá hiện tại</th>
                    <th>Kết thúc</th>
                    <th>Trạng thái</th>
                    <th style={{ width: '1%' }}></th>
                  </tr>
                </thead>
                <tbody>
                  {watched.map((w) => (
                    <tr key={w.auctionId}>
                      <td>
                        <b>{w.artwork?.artworkTitle || 'Phiên đấu giá'}</b>
                        <div className="muted mono" style={{ fontSize: 12 }}>
                          #{w.auctionId.slice(0, 8).toUpperCase()}
                        </div>
                      </td>
                      <td className="num" style={{ fontWeight: 600 }}>
                        {fmtVnd(w.currentPrice)}
                      </td>
                      <td>{formatUniformDateTime(w.endAt)}</td>
                      <td>{statusPill(w.auctionStatus)}</td>
                      <td style={{ width: '1%', whiteSpace: 'nowrap' }}>
                        {watchActions(w.auctionId)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty">
              <b>Chưa theo dõi phiên đấu giá nào</b>
              <div className="eb">
                <Link className="btn primary" href="/auctions">
                  Khám phá các phiên đấu giá đang diễn ra
                </Link>
              </div>
            </div>
          )
        ) : rows.length > 0 ? (
          <div className="tscroll">
            <table>
              <thead>
                <tr>
                  <th>Tác phẩm</th>
                  <th className="num">Giá hiện tại</th>
                  <th className="num">Cọc đang khoá</th>
                  <th>Kết thúc</th>
                  <th>Trạng thái</th>
                  <th style={{ width: '1%' }}></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  if (row.kind === 'watch') {
                    const w = row.watched;
                    return (
                      <tr key={row.key}>
                        <td>
                          <b>{w.artwork?.artworkTitle || 'Phiên đấu giá'}</b>
                          <div className="muted mono" style={{ fontSize: 12 }}>
                            #{w.auctionId.slice(0, 8).toUpperCase()}
                          </div>
                        </td>
                        <td className="num" style={{ fontWeight: 600 }}>
                          {fmtVnd(w.currentPrice)}
                        </td>
                        <td className="num">
                          <span className="muted">—</span>
                        </td>
                        <td>{formatUniformDateTime(w.endAt)}</td>
                        <td>{statusPill(w.auctionStatus)}</td>
                        <td style={{ width: '1%', whiteSpace: 'nowrap' }}>
                          {watchActions(w.auctionId)}
                        </td>
                      </tr>
                    );
                  }
                  const a = row.bid;
                  const isLead = a.participationStatus === 'Leading';
                  return (
                    <tr key={row.key}>
                      <td>
                        <b>{a.artworkTitle}</b>
                        <div className="muted mono" style={{ fontSize: 12 }}>
                          #{a.auctionId.slice(0, 8).toUpperCase()}
                        </div>
                      </td>
                      <td className="num" style={{ fontWeight: 600 }}>
                        {fmtVnd(a.currentPrice)}
                      </td>
                      <td className="num">
                        {a.lockedAmount > 0 ? (
                          fmtVnd(a.lockedAmount)
                        ) : (
                          <span className="muted">Đã hoàn</span>
                        )}
                      </td>
                      <td>{formatUniformDateTime(a.endAt)}</td>
                      <td>
                        <span className={`st ${isLead ? 'g' : 'r'}`}>
                          {isLead ? 'Đang dẫn đầu' : 'Bị đè giá'}
                        </span>
                      </td>
                      <td style={{ width: '1%', whiteSpace: 'nowrap' }}>
                        <Link
                          className={`btn sm${isLead ? '' : ' primary'}`}
                          href={`/auctions/${a.auctionId}`}
                        >
                          {isLead ? 'Xem phiên' : 'Đặt giá lại'}
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">
            <b>Không có phiên đấu giá nào trong mục này.</b>
            <div className="eb">
              <Link className="btn primary" href="/auctions">
                Khám phá các phiên đấu giá đang diễn ra
              </Link>
            </div>
          </div>
        )}
      </section>
    </>
  );
}
