'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { formatUniformDateTime } from '@/lib/date-utils';
import { useLanguage } from '@/context/language-context';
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

const WATCHED_STATUS: Record<string, { vi: string; en: string; tone: string }> = {
  Scheduled: { vi: 'Sắp diễn ra', en: 'Scheduled', tone: 'b' },
  Active: { vi: 'Đang diễn ra', en: 'Active', tone: 'g' },
  Ended: { vi: 'Đã kết thúc', en: 'Ended', tone: 'o' },
  Settled: { vi: 'Đã chốt', en: 'Settled', tone: 'g' },
  Cancelled: { vi: 'Đã hủy', en: 'Cancelled', tone: 'r' },
  Expired: { vi: 'Hết hạn thanh toán', en: 'Payment Expired', tone: 'r' },
  AwaitingPhysical: { vi: 'Chờ xác nhận tranh vật lý', en: 'Awaiting Physical Confirmation', tone: 'o' },
  InTransit: { vi: 'Đang giao tranh vật lý', en: 'In Transit', tone: 'b' },
  Completed: { vi: 'Hoàn tất giao dịch', en: 'Completed', tone: 'g' },
  Disputed: { vi: 'Đang khiếu nại', en: 'Disputed', tone: 'r' },
};

export function BiddingDashboardScreen({
  initialTab = 'all',
}: {
  initialTab?: DashboardTab;
}) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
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
      toast.error(
        auctionError(err) || (isVie ? 'Không tải được danh sách đấu giá.' : 'Failed to load auctions.'),
      );
    } finally {
      setLoading(false);
    }
  }, [accessToken, isVie]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleUnwatch = async (auctionId: string) => {
    setUnwatchingId(auctionId);
    try {
      await auctionService.watch(auctionId, false);
      setWatched((prev) => prev.filter((w) => w.auctionId !== auctionId));
      toast.success(isVie ? 'Đã bỏ theo dõi phiên' : 'Removed from watchlist');
    } catch (err) {
      toast.error(auctionError(err) || (isVie ? 'Không thể bỏ theo dõi.' : 'Unable to unwatch.'));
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
    const st = WATCHED_STATUS[status];
    return (
      <span className={`st ${st?.tone ?? 'n'}`}>
        {st ? (isVie ? st.vi : st.en) : status}
      </span>
    );
  };

  const watchActions = (auctionId: string) => (
    <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
      <button
        type="button"
        className="btn sm"
        disabled={unwatchingId === auctionId}
        onClick={() => void handleUnwatch(auctionId)}
      >
        {isVie ? 'Bỏ theo dõi' : 'Unwatch'}
      </button>
      <Link className="btn sm primary" href={`/auctions/${auctionId}`}>
        {isVie ? 'Xem phiên' : 'View Auction'}
      </Link>
    </div>
  );

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>{isVie ? 'Phiên Đấu Giá Của Tôi' : 'My Auctions'}</h1>
        </div>
        <div className="tools">
          <Link className="btn" href="/my-auctions/statistics">
            {isVie ? 'Thống kê' : 'Statistics'}
          </Link>
          <Link className="btn" href="/my-auctions/deliveries">
            {isVie ? 'Đơn giao tranh vật lý' : 'Physical Deliveries'}
          </Link>
          <Link className="btn" href="/my-auctions/penalties">
            {isVie ? 'Tôi bị báo cáo' : 'My Penalties'}
          </Link>
          <button type="button" className="btn" onClick={() => void loadData()} disabled={loading}>
            {isVie ? 'Cập nhật' : 'Refresh'}
          </button>
        </div>
      </div>

      <div className="stats">
        <div className="card stat">
          <div className="l">{isVie ? 'Tổng tiền đang khóa cọc' : 'Total Locked Deposit'}</div>
          <div className="v">{fmtVnd(totalLocked)}</div>
        </div>
        <div className="card stat">
          <div className="l">{isVie ? 'Đang dẫn đầu' : 'Leading'}</div>
          <div className="v">
            {leadCount} {isVie ? 'phiên' : leadCount === 1 ? 'auction' : 'auctions'}
          </div>
        </div>
        <div className="card stat">
          <div className="l">{isVie ? 'Bị đè giá' : 'Outbid'}</div>
          <div className="v">
            {outbidCount} {isVie ? 'phiên' : outbidCount === 1 ? 'auction' : 'auctions'}
          </div>
        </div>
      </div>

      <section className="card tcard">
        <div className="thead">
          <div className="r">
            <div className="tabs">
              {(
                [
                  ['all', isVie ? 'Tất cả' : 'All', bids.length + watchedOnlyCount],
                  ['leading', isVie ? 'Đang dẫn đầu' : 'Leading', leadCount],
                  ['outbid', isVie ? 'Bị đè giá' : 'Outbid', outbidCount],
                  ['watching', isVie ? 'Phiên tôi đang theo dõi' : 'Watching', watched.length],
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
            <span className="live">{isVie ? 'Cập nhật thời gian thực' : 'Live updates'}</span>
          </div>
        </div>

        {loading ? (
          <div className="empty sm">
            <b>{isVie ? 'Đang tải phiên đấu giá…' : 'Loading auctions…'}</b>
          </div>
        ) : tab === 'watching' ? (
          watched.length > 0 ? (
            <div className="tscroll">
              <table>
                <thead>
                  <tr>
                    <th>{isVie ? 'Tác phẩm' : 'Artwork'}</th>
                    <th className="num">{isVie ? 'Giá hiện tại' : 'Current Bid'}</th>
                    <th>{isVie ? 'Kết thúc' : 'Ends At'}</th>
                    <th>{isVie ? 'Trạng thái' : 'Status'}</th>
                    <th style={{ width: '1%' }}></th>
                  </tr>
                </thead>
                <tbody>
                  {watched.map((w) => (
                    <tr key={w.auctionId}>
                      <td>
                        <b>{w.artwork?.artworkTitle || (isVie ? 'Phiên đấu giá' : 'Auction')}</b>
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
              <b>{isVie ? 'Chưa theo dõi phiên đấu giá nào' : 'Not watching any auctions yet'}</b>
              <div className="eb">
                <Link className="btn primary" href="/auctions">
                  {isVie ? 'Khám phá các phiên đấu giá đang diễn ra' : 'Explore Live Auctions'}
                </Link>
              </div>
            </div>
          )
        ) : rows.length > 0 ? (
          <div className="tscroll">
            <table>
              <thead>
                <tr>
                  <th>{isVie ? 'Tác phẩm' : 'Artwork'}</th>
                  <th className="num">{isVie ? 'Giá hiện tại' : 'Current Bid'}</th>
                  <th className="num">{isVie ? 'Cọc đang khoá' : 'Locked Deposit'}</th>
                  <th>{isVie ? 'Kết thúc' : 'Ends At'}</th>
                  <th>{isVie ? 'Trạng thái' : 'Status'}</th>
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
                          <b>{w.artwork?.artworkTitle || (isVie ? 'Phiên đấu giá' : 'Auction')}</b>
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
                          <span className="muted">{isVie ? 'Đã hoàn' : 'Refunded'}</span>
                        )}
                      </td>
                      <td>{formatUniformDateTime(a.endAt)}</td>
                      <td>
                        <span className={`st ${isLead ? 'g' : 'r'}`}>
                          {isLead ? (isVie ? 'Đang dẫn đầu' : 'Leading') : isVie ? 'Bị đè giá' : 'Outbid'}
                        </span>
                      </td>
                      <td style={{ width: '1%', whiteSpace: 'nowrap' }}>
                        <Link
                          className={`btn sm${isLead ? '' : ' primary'}`}
                          href={`/auctions/${a.auctionId}`}
                        >
                          {isLead ? (isVie ? 'Xem phiên' : 'View Auction') : isVie ? 'Đặt giá lại' : 'Bid Again'}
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
            <b>{isVie ? 'Không có phiên đấu giá nào trong mục này.' : 'No auctions in this tab.'}</b>
            <div className="eb">
              <Link className="btn primary" href="/auctions">
                {isVie ? 'Khám phá các phiên đấu giá đang diễn ra' : 'Explore Live Auctions'}
              </Link>
            </div>
          </div>
        )}
      </section>
    </>
  );
}
