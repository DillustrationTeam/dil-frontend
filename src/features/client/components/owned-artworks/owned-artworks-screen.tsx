'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { useLanguage } from '@/context/language-context';
import { formatUniformDate } from '@/lib/date-utils';
import { clientOwnedArtworksService } from '../../services/client-owned-artworks.service';
import type {
  OwnedArtworkDto,
  OwnedArtworkFilterType,
  OwnedArtworkSortType,
  OwnedArtworkSourceType,
} from '../../types/owned-artwork.types';

const SRC_LABEL_VI: Record<OwnedArtworkSourceType, string> = {
  Auction: 'Đấu giá',
  Commission: 'Đơn đặt vẽ',
  Trade: 'Trao đổi',
};

const SRC_LABEL_EN: Record<OwnedArtworkSourceType, string> = {
  Auction: 'Auction',
  Commission: 'Commission',
  Trade: 'Trade',
};

function fmtVnd(value?: number | null, isEng = false) {
  if (value === null || value === undefined) return '—';
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(value))} ${isEng ? 'VND' : '₫'}`;
}

export function OwnedArtworksScreen() {
  const { lang } = useLanguage();
  const isEng = lang === 'ENG';
  const SRC_LABEL = isEng ? SRC_LABEL_EN : SRC_LABEL_VI;
  const [items, setItems] = useState<OwnedArtworkDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<OwnedArtworkFilterType>('ALL');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<OwnedArtworkSortType>('NEWEST');
  const [selected, setSelected] = useState<OwnedArtworkDto | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const list = await clientOwnedArtworksService.getOwnedArtworks();
      setItems(list);
    } catch {
      toast.error(
        isEng ? 'Unable to load owned artworks.' : 'Không tải được danh sách tác phẩm đã sở hữu.',
      );
    } finally {
      setLoading(false);
    }
  }, [isEng]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!selected) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelected(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [selected]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter((o) => tab === 'ALL' || o.sourceType === tab)
      .filter(
        (o) =>
          !q ||
          o.title.toLowerCase().includes(q) ||
          (o.creatorName || '').toLowerCase().includes(q),
      )
      .sort((a, b) => {
        if (sort === 'OLDEST') {
          return new Date(a.acquiredAt).getTime() - new Date(b.acquiredAt).getTime();
        }
        if (sort === 'PRICE_HIGH') return (b.price ?? 0) - (a.price ?? 0);
        if (sort === 'PRICE_LOW') return (a.price ?? 0) - (b.price ?? 0);
        if (sort === 'TITLE_AZ') return a.title.localeCompare(b.title, 'vi');
        return new Date(b.acquiredAt).getTime() - new Date(a.acquiredAt).getTime();
      });
  }, [items, tab, query, sort]);

  const auctionCount = useMemo(
    () => items.filter((o) => o.sourceType === 'Auction').length,
    [items],
  );
  const uniqueCount = useMemo(
    () => items.filter((o) => Boolean(o.exclusiveBadge || o.sourceType === 'Auction')).length,
    [items],
  );

  return (
    <div data-no-translate="true" style={{ display: 'contents' }}>
      <div className="pagehead">
        <div>
          <h1>{isEng ? 'Owned Artworks' : 'Tác phẩm đã sở hữu'}</h1>
        </div>
        <div className="tools">
          <button type="button" className="btn" onClick={() => void loadData()} disabled={loading}>
            <svg className="ico" viewBox="0 0 24 24">
              <path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5" />
            </svg>
            {isEng ? 'Refresh' : 'Làm mới'}
          </button>
          <Link className="btn primary" href="/explore">
            {isEng ? 'Explore Marketplace' : 'Khám phá sàn tranh'}
          </Link>
        </div>
      </div>

      <div
        className="card"
        style={{ display: 'flex', gap: 40, padding: '18px 22px', flexWrap: 'wrap' }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
          <b style={{ fontSize: 26, fontWeight: 600 }}>{items.length}</b>
          <span className="muted">{isEng ? 'artworks' : 'tác phẩm'}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
          <b style={{ fontSize: 26, fontWeight: 600 }}>{auctionCount}</b>
          <span className="muted">{isEng ? 'from auctions' : 'từ đấu giá'}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
          <b style={{ fontSize: 26, fontWeight: 600 }}>{uniqueCount}</b>
          <span className="muted">{isEng ? 'one-of-a-kind' : 'độc bản'}</span>
        </div>
      </div>

      <section className="card tcard">
        <div className="thead">
          <div className="r">
            <div className="tabs">
              {(
                [
                  ['ALL', isEng ? 'All' : 'Tất cả'],
                  ['Auction', isEng ? 'Auctions' : 'Đấu giá'],
                  ['Commission', isEng ? 'Commissions' : 'Đơn đặt vẽ'],
                  ['Trade', isEng ? 'Trades' : 'Trao đổi'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  className={tab === k ? 'on' : undefined}
                  onClick={() => setTab(k)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="tools">
              <label className="search">
                <svg className="ico" viewBox="0 0 24 24">
                  <circle cx="11" cy="11" r="7" />
                  <path d="M20 20l-3.5-3.5" />
                </svg>
                <input
                  type="search"
                  placeholder={isEng ? 'Search artwork or artist name' : 'Tìm tên tác phẩm hoặc họa sĩ'}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
              <select
                className="inp"
                style={{ width: 'auto', height: 34, fontSize: 13 }}
                value={sort}
                onChange={(e) => setSort(e.target.value as OwnedArtworkSortType)}
              >
                <option value="NEWEST">{isEng ? 'Newest' : 'Mới nhất'}</option>
                <option value="OLDEST">{isEng ? 'Oldest' : 'Cũ nhất'}</option>
                <option value="PRICE_HIGH">{isEng ? 'Price: high → low' : 'Giá cao → thấp'}</option>
                <option value="PRICE_LOW">{isEng ? 'Price: low → high' : 'Giá thấp → cao'}</option>
                <option value="TITLE_AZ">{isEng ? 'Name: A → Z' : 'Tên A → Z'}</option>
              </select>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="empty sm">
            <b>{isEng ? 'Loading artworks…' : 'Đang tải tác phẩm…'}</b>
          </div>
        ) : filtered.length > 0 ? (
          <div className="grid">
            {filtered.map((o) => (
              <div
                className="gcard"
                key={o.id}
                onClick={() => setSelected(o)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelected(o);
                  }
                }}
                role="button"
                tabIndex={0}
              >
                <div style={{ position: 'relative' }}>
                  <img
                    src={o.thumbnailUrl || o.imageUrl || '/weblogo.png'}
                    alt={o.title}
                    style={{
                      width: '100%',
                      aspectRatio: '4/3',
                      objectFit: 'cover',
                      display: 'block',
                      borderRadius: '10px 10px 0 0',
                    }}
                  />
                  <span className="aib">{SRC_LABEL[o.sourceType]}</span>
                </div>
                <div className="gb">
                  <b>{o.title}</b>
                  <small>
                    {o.creatorName} · {formatUniformDate(o.acquiredAt)}
                  </small>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      flexWrap: 'wrap',
                      marginTop: 2,
                    }}
                  >
                    <b style={{ fontSize: 14, whiteSpace: 'nowrap' }}>{fmtVnd(o.price, isEng)}</b>
                    {(o.exclusiveBadge || o.sourceType === 'Auction') && (
                      <span
                        className="flag"
                        style={{
                          margin: 0,
                          whiteSpace: 'nowrap',
                          maxWidth: '100%',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {o.exclusiveBadge === 'Độc bản 1/1' || !o.exclusiveBadge
                          ? isEng
                            ? '1/1 Original'
                            : 'Độc bản 1/1'
                          : o.exclusiveBadge === 'Sở hữu độc quyền'
                            ? isEng
                              ? 'Exclusive Owner'
                              : o.exclusiveBadge
                            : o.exclusiveBadge}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty">
            <b>{isEng ? 'No artworks yet' : 'Chưa có tác phẩm nào'}</b>
            <span>
              {isEng
                ? 'Win an auction, finish a commission, or complete an art trade — your artworks will appear here.'
                : 'Thắng một phiên đấu giá, hoàn tất một đặt vẽ hoặc một đợt trao đổi — tác phẩm sẽ xuất hiện ở đây.'}
            </span>
            <div className="eb">
              <Link className="btn primary" href="/auctions">
                {isEng ? 'Go to Auctions' : 'Vào sàn đấu giá'}
              </Link>
              <Link className="btn" href="/explore">
                {isEng ? 'Explore Marketplace' : 'Khám phá sàn tranh'}
              </Link>
            </div>
          </div>
        )}
      </section>

      {selected && (
        <div
          className="mbg open"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelected(null);
          }}
        >
          <div className="modal" role="dialog" aria-modal="true" style={{ width: 'min(560px, 100%)' }}>
            <div className="mhd">
              <div>
                <h3>{selected.title}</h3>
                <p className="muted" style={{ fontSize: 13 }}>
                  {selected.creatorName} · {SRC_LABEL[selected.sourceType]} ·{' '}
                  {isEng ? 'acquired' : 'nhận ngày'} {formatUniformDate(selected.acquiredAt)}
                </p>
              </div>
              <button
                type="button"
                className="iconbtn"
                aria-label={isEng ? 'Close' : 'Đóng'}
                onClick={() => setSelected(null)}
              >
                ✕
              </button>
            </div>
            <div className="mbd">
              <img
                src={selected.imageUrl || selected.thumbnailUrl || '/weblogo.png'}
                alt={selected.title}
                style={{
                  display: 'block',
                  width: '100%',
                  maxHeight: 340,
                  objectFit: 'contain',
                  borderRadius: 10,
                  background: '#161213',
                }}
              />
              <div className="kv">
                <div>
                  <span>{isEng ? 'Price' : 'Giá'}</span>
                  <b>{fmtVnd(selected.price, isEng)}</b>
                </div>
                <div>
                  <span>{isEng ? 'Source' : 'Nguồn'}</span>
                  <b>{SRC_LABEL[selected.sourceType]}</b>
                </div>
                <div>
                  <span>{isEng ? 'Usage rights' : 'Quyền sử dụng'}</span>
                  <b>
                    {selected.sourceType === 'Auction'
                      ? isEng
                        ? 'Digital commercial license'
                        : 'Bản quyền thương mại kỹ thuật số'
                      : isEng
                        ? 'Personal license'
                        : 'Giấy phép cá nhân'}
                  </b>
                </div>
                {selected.certificateNumber && (
                  <div>
                    <span>{isEng ? 'Certificate ID' : 'Mã chứng nhận'}</span>
                    <b className="mono">{selected.certificateNumber}</b>
                  </div>
                )}
              </div>
            </div>
            <div className="mft">
              <button type="button" className="btn" onClick={() => setSelected(null)}>
                {isEng ? 'Close' : 'Đóng'}
              </button>
              {selected.downloadUrl ? (
                <a
                  className="btn primary"
                  href={selected.downloadUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  {isEng ? 'Download originals' : 'Tải tệp gốc'}
                </a>
              ) : (
                <button
                  type="button"
                  className="btn primary"
                  onClick={() =>
                    toast.success(
                      isEng
                        ? 'Original download links are protected inside the order/auction details.'
                        : 'Liên kết tải tệp gốc được bảo vệ trong chi tiết đơn/phiên.',
                    )
                  }
                >
                  {isEng ? 'Download originals' : 'Tải tệp gốc'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
