'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { formatUniformDate } from '@/lib/date-utils';
import { useLanguage } from '@/context/language-context';
import { clientOwnedArtworksService } from '../../services/client-owned-artworks.service';
import type {
  OwnedArtworkDto,
  OwnedArtworkFilterType,
  OwnedArtworkSortType,
  OwnedArtworkSourceType,
} from '../../types/owned-artwork.types';

const SRC_LABEL: Record<OwnedArtworkSourceType, { vi: string; en: string }> = {
  Auction: { vi: 'Đấu giá', en: 'Auction' },
  Commission: { vi: 'Đơn đặt vẽ', en: 'Commission' },
  Trade: { vi: 'Trao đổi', en: 'Art Trade' },
};

function fmtVnd(value?: number | null) {
  if (value === null || value === undefined) return '—';
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(value))} ₫`;
}

export function OwnedArtworksScreen() {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [items, setItems] = useState<OwnedArtworkDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<OwnedArtworkFilterType>('ALL');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<OwnedArtworkSortType>('NEWEST');
  const [selected, setSelected] = useState<OwnedArtworkDto | null>(null);
  const [activePreviewUrl, setActivePreviewUrl] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const list = await clientOwnedArtworksService.getOwnedArtworks();
      setItems(list);
    } catch {
      toast.error(
        isVie
          ? 'Không tải được danh sách tác phẩm đã sở hữu.'
          : 'Failed to load owned artworks.',
      );
    } finally {
      setLoading(false);
    }
  }, [isVie]);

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
        if (sort === 'TITLE_AZ') return a.title.localeCompare(b.title, isVie ? 'vi' : 'en');
        return new Date(b.acquiredAt).getTime() - new Date(a.acquiredAt).getTime();
      });
  }, [items, tab, query, sort, isVie]);

  const auctionCount = useMemo(
    () => items.filter((o) => o.sourceType === 'Auction').length,
    [items],
  );
  const uniqueCount = useMemo(
    () => items.filter((o) => Boolean(o.exclusiveBadge || o.sourceType === 'Auction')).length,
    [items],
  );

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>{isVie ? 'Tác phẩm đã sở hữu' : 'Owned Artworks'}</h1>
        </div>
        <div className="tools">
          <button type="button" className="btn" onClick={() => void loadData()} disabled={loading}>
            <svg className="ico" viewBox="0 0 24 24">
              <path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5" />
            </svg>
            {isVie ? 'Làm mới' : 'Refresh'}
          </button>
          <Link className="btn primary" href="/explore">
            {isVie ? 'Khám phá sàn tranh' : 'Explore Marketplace'}
          </Link>
        </div>
      </div>

      <div
        className="card"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
          gap: 16,
          padding: '16px 22px',
          marginTop: 14,
          marginBottom: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
          <b style={{ fontSize: 26, fontWeight: 600 }}>{items.length}</b>
          <span className="muted">{isVie ? 'tác phẩm' : 'artworks'}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
          <b style={{ fontSize: 26, fontWeight: 600 }}>{auctionCount}</b>
          <span className="muted">{isVie ? 'từ đấu giá' : 'from auctions'}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
          <b style={{ fontSize: 26, fontWeight: 600 }}>{uniqueCount}</b>
          <span className="muted">{isVie ? 'độc bản' : 'exclusive'}</span>
        </div>
      </div>

      <section className="card tcard">
        <div className="thead">
          <div className="r">
            <div className="tabs">
              {(
                [
                  ['ALL', isVie ? 'Tất cả' : 'All'],
                  ['Auction', isVie ? 'Đấu giá' : 'Auction'],
                  ['Commission', isVie ? 'Đơn đặt vẽ' : 'Commission'],
                  ['Trade', isVie ? 'Trao đổi' : 'Art Trade'],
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
                  placeholder={isVie ? 'Tìm tên tác phẩm hoặc họa sĩ' : 'Search artwork or artist'}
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
                <option value="NEWEST">{isVie ? 'Mới nhất' : 'Newest'}</option>
                <option value="OLDEST">{isVie ? 'Cũ nhất' : 'Oldest'}</option>
                <option value="PRICE_HIGH">{isVie ? 'Giá cao → thấp' : 'Price high → low'}</option>
                <option value="PRICE_LOW">{isVie ? 'Giá thấp → cao' : 'Price low → high'}</option>
                <option value="TITLE_AZ">{isVie ? 'Tên A → Z' : 'Title A → Z'}</option>
              </select>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="empty sm">
            <b>{isVie ? 'Đang tải tác phẩm…' : 'Loading artworks…'}</b>
          </div>
        ) : filtered.length > 0 ? (
          <div
            className="grid"
            style={{
              gridTemplateColumns: 'repeat(auto-fill, minmax(235px, 1fr))',
              gap: 16,
              padding: 20,
            }}
          >
            {filtered.map((o) => (
              <div
                className="gcard"
                key={o.id}
                onClick={() => {
                  setSelected(o);
                  setActivePreviewUrl(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelected(o);
                    setActivePreviewUrl(null);
                  }
                }}
                role="button"
                tabIndex={0}
                style={{ display: 'flex', flexDirection: 'column' }}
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
                  <span className="aib">{SRC_LABEL[o.sourceType][isVie ? 'vi' : 'en']}</span>
                </div>
                <div
                  className="gb"
                  style={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    padding: '12px 14px 14px',
                  }}
                >
                  <b
                    style={{
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                      lineHeight: 1.35,
                    }}
                  >
                    {o.title}
                  </b>
                  <small style={{ color: 'var(--muted)' }}>
                    {o.creatorName} · {formatUniformDate(o.acquiredAt)}
                  </small>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 6,
                      marginTop: 'auto',
                      paddingTop: 6,
                    }}
                  >
                    <b style={{ fontSize: 14, whiteSpace: 'nowrap' }}>{fmtVnd(o.price)}</b>
                    {(o.exclusiveBadge || o.sourceType === 'Auction') && (
                      <span
                        className="flag"
                        style={{
                          margin: 0,
                          whiteSpace: 'nowrap',
                          maxWidth: '100%',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          fontSize: 11,
                        }}
                      >
                        {o.exclusiveBadge || (isVie ? 'Độc bản 1/1' : '1/1 Exclusive')}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty">
            <b>{isVie ? 'Chưa có tác phẩm nào' : 'No owned artworks yet'}</b>
            <span>
              {isVie
                ? 'Thắng một phiên đấu giá, hoàn tất một đặt vẽ hoặc một đợt trao đổi — tác phẩm sẽ xuất hiện ở đây.'
                : 'Win an auction, complete a commission, or finish an art trade — your artworks will appear here.'}
            </span>
            <div className="eb">
              <Link className="btn primary" href="/auctions">
                {isVie ? 'Vào sàn đấu giá' : 'Browse Auctions'}
              </Link>
              <Link className="btn" href="/explore">
                {isVie ? 'Khám phá sàn tranh' : 'Explore Marketplace'}
              </Link>
            </div>
          </div>
        )}
      </section>

      {selected && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-[#0B0D12]/60 backdrop-blur-xs p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelected(null);
          }}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] rounded-lg border border-[#EDE3D0] bg-[#FCF8EC] shadow-xl overflow-hidden flex flex-col"
            role="dialog"
            aria-modal="true"
          >
            <div className="px-5 py-4 border-b border-[#EDE3D0] bg-[#F7EFDC] flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-[#1D1811] truncate">{selected.title}</h3>
                <p className="text-xs text-[#6E6355] mt-0.5 flex flex-wrap items-center gap-1.5">
                  {selected.creatorAvatarUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={selected.creatorAvatarUrl}
                      alt={selected.creatorName}
                      className="h-4 w-4 rounded-full object-cover shrink-0"
                    />
                  )}
                  {selected.creatorId ? (
                    <Link
                      href={`/creators/${selected.creatorId}`}
                      className="font-semibold text-[#882221] hover:underline"
                    >
                      {selected.creatorName}
                    </Link>
                  ) : (
                    <span>{selected.creatorName}</span>
                  )}
                  <span>
                    · {SRC_LABEL[selected.sourceType][isVie ? 'vi' : 'en']} ·{' '}
                    {isVie ? 'nhận ngày' : 'acquired'} {formatUniformDate(selected.acquiredAt)}
                  </span>
                </p>
              </div>
              <button
                type="button"
                className="w-8 h-8 rounded-lg border border-[#EDE3D0] bg-[#FCF8EC] hover:bg-[#F7EFDC] text-[#5C5142] flex items-center justify-center shrink-0 text-sm"
                onClick={() => setSelected(null)}
                aria-label={isVie ? 'Đóng' : 'Close'}
              >
                ✕
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div className="rounded-lg border border-[#EDE3D0] bg-[#F7EFDC] p-2.5 flex items-center justify-center">
                <img
                  src={activePreviewUrl || selected.imageUrl || selected.thumbnailUrl || '/weblogo.png'}
                  alt={selected.title}
                  className="max-h-[340px] w-auto max-w-full object-contain rounded-md"
                />
              </div>

              {selected.milestonePreviews && selected.milestonePreviews.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#5C5142]">
                    <span>
                      {isVie
                        ? `Tiến trình cột mốc (${selected.milestonePreviews.length} mốc)`
                        : `Milestone Previews (${selected.milestonePreviews.length})`}
                    </span>
                    <span className="text-[11px] font-normal text-[#6E6355]">
                      {isVie ? 'Bấm để xem từng mốc' : 'Click to inspect each milestone'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {selected.milestonePreviews.map((mp) => {
                      const url = mp.previewUrl || '';
                      const currentMain =
                        activePreviewUrl || selected.imageUrl || selected.thumbnailUrl || '';
                      const isActive = Boolean(url) && currentMain === url;
                      return (
                        <button
                          key={mp.id}
                          type="button"
                          onClick={() => setActivePreviewUrl(url)}
                          className={`group text-left rounded-lg border overflow-hidden transition ${
                            isActive
                              ? 'border-[#882221] ring-2 ring-[#882221]/25 bg-[#FFFDF7]'
                              : 'border-[#EDE3D0] bg-[#F7EFDC] hover:border-[#CBBBA0]'
                          }`}
                        >
                          <div className="aspect-[4/3] w-full bg-[#EFE6D2] overflow-hidden">
                            <img
                              src={url}
                              alt={mp.title}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="px-2 py-1.5">
                            <div className="text-[11px] font-bold text-[#1D1811] truncate">
                              {mp.status === 'Final'
                                ? isVie
                                  ? 'Bản cuối'
                                  : 'Final'
                                : isVie
                                  ? `Mốc ${mp.sequence}`
                                  : `Milestone ${mp.sequence}`}
                            </div>
                            <div className="text-[10px] text-[#6E6355] truncate">{mp.title}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="rounded-lg border border-[#EDE3D0] bg-[#F7EFDC] px-3.5 py-2.5">
                  <span className="block text-[11px] font-medium text-[#6E6355] mb-0.5">
                    {isVie ? 'Giá' : 'Price'}
                  </span>
                  <b className="text-xs font-bold text-[#1D1811]">{fmtVnd(selected.price)}</b>
                </div>
                <div className="rounded-lg border border-[#EDE3D0] bg-[#F7EFDC] px-3.5 py-2.5">
                  <span className="block text-[11px] font-medium text-[#6E6355] mb-0.5">
                    {isVie ? 'Nguồn' : 'Source'}
                  </span>
                  <b className="text-xs font-bold text-[#1D1811]">
                    {SRC_LABEL[selected.sourceType][isVie ? 'vi' : 'en']}
                  </b>
                </div>
                <div className="rounded-lg border border-[#EDE3D0] bg-[#F7EFDC] px-3.5 py-2.5">
                  <span className="block text-[11px] font-medium text-[#6E6355] mb-0.5">
                    {isVie ? 'Quyền sử dụng' : 'License'}
                  </span>
                  <b className="text-xs font-bold text-[#1D1811]">
                    {selected.sourceType === 'Auction'
                      ? isVie
                        ? 'Bản quyền thương mại kỹ thuật số'
                        : 'Digital Commercial License'
                      : isVie
                        ? 'Giấy phép cá nhân'
                        : 'Personal License'}
                  </b>
                </div>
                {selected.certificateNumber && (
                  <div className="rounded-lg border border-[#EDE3D0] bg-[#F7EFDC] px-3.5 py-2.5">
                    <span className="block text-[11px] font-medium text-[#6E6355] mb-0.5">
                      {isVie ? 'Mã chứng nhận' : 'Certificate Number'}
                    </span>
                    <b className="text-xs font-bold font-mono text-[#882221] break-all">
                      {selected.certificateNumber}
                    </b>
                  </div>
                )}
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-[#EDE3D0] bg-[#F7EFDC] flex items-center justify-end gap-2.5">
              <button type="button" className="btn" onClick={() => setSelected(null)}>
                {isVie ? 'Đóng' : 'Close'}
              </button>
              {selected.downloadUrl ? (
                <a
                  className="btn primary"
                  href={selected.downloadUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  {isVie ? 'Tải tệp gốc' : 'Download Original'}
                </a>
              ) : (
                <button
                  type="button"
                  className="btn primary"
                  onClick={() =>
                    toast.success(
                      isVie
                        ? 'Liên kết tải tệp gốc được bảo vệ trong chi tiết đơn/phiên.'
                        : 'Original file download link is protected inside the order/auction details.',
                    )
                  }
                >
                  {isVie ? 'Tải tệp gốc' : 'Download Original'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
