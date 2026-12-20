'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import '@/styles/pages/explore.css';
import { useLanguage } from '@/context/language-context';
import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api.types';
import type { EventListItemDto } from '@/features/event/types/event.types';
import { categoriesService, type CategoryDto } from '../services/categories.service';
import { marketplaceService, type MarketplaceArtwork } from '../services/marketplace.service';

const PER_PAGE = 12;

function ArrowIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M3 8h10M9 4l4 4-4 4" />
    </svg>
  );
}

function WaveText({ text }: { text: string }) {
  return (
    <em className="wave">
      {[...text].map((ch, i) =>
        ch === ' ' ? (
          ' '
        ) : (
          <span key={i} className="ch" style={{ ['--i' as string]: i }}>
            {ch}
          </span>
        ),
      )}
    </em>
  );
}

function fmtVnd(val?: number | null, isVie = true): string {
  if (!val || val <= 0) return isVie ? 'Trưng bày' : 'Showcase';
  return `${new Intl.NumberFormat(isVie ? 'vi-VN' : 'en-US').format(val)} ${isVie ? '₫' : 'VND'}`;
}

export function ArtDiscovery({
  initialQuery = '',
  initialCategory = '',
  initialTag = '',
  initialSort = 'newest',
}: {
  initialSearch?: boolean;
  initialQuery?: string;
  initialCategory?: string;
  initialTag?: string;
  initialSort?: string;
}) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [artworks, setArtworks] = useState<MarketplaceArtwork[]>([]);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [featuredEvent, setFeaturedEvent] = useState<EventListItemDto | null>(null);
  const [loading, setLoading] = useState(true);

  const [cat, setCat] = useState(initialCategory || 'all');
  const [query, setQuery] = useState(initialQuery || (initialTag ? `#${initialTag}` : ''));
  const [sort, setSort] = useState(
    ['newest', 'views', 'price-asc', 'price-desc'].includes(initialSort) ? initialSort : 'newest',
  );
  const [noAi, setNoAi] = useState(false);
  const [page, setPage] = useState(1);

  useEffect(() => {
    let active = true;
    setLoading(true);
    marketplaceService
      .getArtworks()
      .then((items) => {
        if (!active) return;
        setArtworks(items.filter((a) => a.moderationStatus === 'Approved' && a.imageUrl));
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });

    categoriesService
      .getCategories()
      .then((items) => {
        if (active) setCategories(items);
      })
      .catch(() => undefined);

    apiClient
      .get<ApiResponse<EventListItemDto[] | { items: EventListItemDto[] }>>('/events', {
        params: { page: 1, pageSize: 3 },
      })
      .then((res) => {
        if (!active) return;
        const payload = res.data.data;
        const list = Array.isArray(payload) ? payload : (payload?.items ?? []);
        setFeaturedEvent(list[0] ?? null);
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, []);

  const selectedCategory = useMemo(() => {
    if (cat === 'all') return null;
    const normalized = cat.toLowerCase();
    return (
      categories.find(
        (c) =>
          c.id.toLowerCase() === normalized ||
          c.slug.toLowerCase() === normalized ||
          c.name.toLowerCase() === normalized,
      ) ?? null
    );
  }, [categories, cat]);

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of artworks) {
      if (a.categoryId) {
        map.set(a.categoryId, (map.get(a.categoryId) ?? 0) + 1);
      }
    }
    return map;
  }, [artworks]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^#/, '');
    const list = artworks.filter((a) => {
      if (cat !== 'all') {
        if (selectedCategory) {
          if (a.categoryId !== selectedCategory.id) return false;
        } else if (
          a.categoryId !== cat &&
          (a.categoryName || '').toLowerCase() !== cat.toLowerCase()
        ) {
          return false;
        }
      }
      if (noAi && a.isAiGenerated) return false;
      if (q) {
        const hay = [a.title, a.creatorName, a.categoryName, a.style, ...(a.tags ?? [])]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sort === 'views') return (b.viewCount ?? 0) - (a.viewCount ?? 0);
      if (sort === 'price-asc') return (a.startingPrice ?? 9e12) - (b.startingPrice ?? 9e12);
      if (sort === 'price-desc') return (b.startingPrice ?? -1) - (a.startingPrice ?? -1);
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });
  }, [artworks, cat, noAi, query, selectedCategory, sort]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PER_PAGE, safePage * PER_PAGE);

  const goPage = (p: number) => {
    setPage(p);
    document.getElementById('tools')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="pg-explore">
      <header className="phero">
        <div className="container">
          <span className="tag plain intro" style={{ ['--d' as string]: 80 }}>
            {isVie ? 'Khám phá nghệ thuật' : 'Art Discovery'}
          </span>
          <h1 className="intro" style={{ ['--d' as string]: 200 }}>
            {isVie ? (
              <>
                Chợ tranh <WaveText text="dành riêng" /> cho bạn
              </>
            ) : (
              <>
                An art market <WaveText text="curated" /> for you
              </>
            )}
          </h1>
          <p className="sub intro" style={{ ['--d' as string]: 340 }}>
            {isVie
              ? 'Khám phá tác phẩm và những nghệ sĩ phù hợp với gu thẩm mỹ của bạn — chỉ tác phẩm đã kiểm duyệt.'
              : 'Discover artworks and illustrators that match your taste — moderated and verified works only.'}
          </p>
        </div>
      </header>

      <main className="container">
        <div className="chip-row intro" style={{ ['--d' as string]: 460 }} id="cats">
          <button
            type="button"
            className={`chip${cat === 'all' ? ' on' : ''}`}
            onClick={() => {
              setCat('all');
              setPage(1);
            }}
          >
            {isVie ? 'Tất cả danh mục' : 'All categories'} <b>{artworks.length}</b>
          </button>
          {categories.map((c) => {
            const count = categoryCounts.get(c.id) ?? c.artworkCount ?? 0;
            const active = selectedCategory?.id === c.id || cat.toLowerCase() === c.id.toLowerCase();
            return (
              <button
                key={c.id}
                type="button"
                className={`chip${active ? ' on' : ''}`}
                onClick={() => {
                  setCat(c.id);
                  setPage(1);
                }}
              >
                {c.name} <b>{count}</b>
              </button>
            );
          })}
        </div>

        {featuredEvent && (
          <Link className="feat hov reveal" id="feat" href={`/events/${featuredEvent.id}`}>
            <div className="txt">
              <span className="tag">{isVie ? 'Sự kiện nổi bật' : 'Featured Event'}</span>
              <h2>{featuredEvent.title}</h2>
              <p>
                {featuredEvent.description?.slice(0, 140) ||
                  (isVie
                    ? 'Gửi bài dự thi, chia sẻ cảm hứng nghệ thuật và cùng cộng đồng bình chọn.'
                    : 'Submit your artwork, share artistic inspiration, and join community voting.')}
              </p>
              <div className="meta">
                <span>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22M18 2H6v7a6 6 0 0 0 12 0V2Z" />
                  </svg>
                  {isVie ? 'Sự kiện chính thức' : 'Official Event'}
                </span>
                <span>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <circle cx="12" cy="8" r="4" />
                    <path d="M4 21a8 8 0 0 1 16 0" />
                  </svg>
                  {featuredEvent.submissionCount ?? 0} {isVie ? 'bài dự thi' : 'submissions'}
                </span>
              </div>
              <span className="btn light" style={{ alignSelf: 'flex-start' }}>
                {isVie ? 'Xem sự kiện' : 'View Event'} <ArrowIcon />
              </span>
            </div>
            <div className="im">
              <img
                src={
                  featuredEvent.bannerUrl ||
                  'https://i.pinimg.com/736x/3e/f9/f9/3ef9f958ab2a6734663f1df5944d682b.jpg'
                }
                alt={featuredEvent.title}
              />
            </div>
          </Link>
        )}

        <div className="tools" id="tools">
          <div className="row">
            <label className="input-ico">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                className="input"
                id="q"
                placeholder={isVie ? 'Tìm tác phẩm, họa sĩ, #tag…' : 'Search artworks, creators, #tags…'}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
              />
            </label>
            <select
              className="select"
              id="sort"
              aria-label={isVie ? 'Sắp xếp' : 'Sort by'}
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
            >
              <option value="newest">{isVie ? 'Mới nhất' : 'Newest'}</option>
              <option value="views">{isVie ? 'Xem nhiều nhất' : 'Most viewed'}</option>
              <option value="price-asc">{isVie ? 'Giá tăng dần' : 'Price: Low to High'}</option>
              <option value="price-desc">{isVie ? 'Giá giảm dần' : 'Price: High to Low'}</option>
            </select>
            <label className="switch">
              <input
                type="checkbox"
                id="noAi"
                checked={noAi}
                onChange={(e) => {
                  setNoAi(e.target.checked);
                  setPage(1);
                }}
              />
              <span>{isVie ? 'Ẩn tranh có AI' : 'Hide AI-assisted art'}</span>
            </label>
          </div>
        </div>

        <div className="res">
          <div>
            <h3 id="resTitle">
              {selectedCategory
                ? selectedCategory.name
                : cat !== 'all'
                  ? cat
                  : sort === 'views'
                    ? (isVie ? 'Được xem nhiều nhất' : 'Most viewed')
                    : (isVie ? 'Dành cho bạn' : 'For you')}
            </h3>
            <p id="resInfo">
              {loading
                ? (isVie ? 'Đang tải tác phẩm…' : 'Loading artworks…')
                : isVie
                  ? `${filtered.length} tác phẩm phù hợp · trang ${safePage}/${totalPages}`
                  : `${filtered.length} matching artworks · page ${safePage}/${totalPages}`}
            </p>
          </div>
        </div>

        <div className="grid-wrap" id="gridWrap">
          {pageItems.length > 0 ? (
            <div className="masonry" id="grid">
              {pageItems.map((a) => (
                <Link className="aw reveal" href={`/artworks/${a.id}`} key={a.id}>
                  <div className="im">
                    <img
                      className="fade-img"
                      src={a.thumbnailUrl || a.imageUrl}
                      alt={a.title}
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.src =
                          'https://i.pinimg.com/736x/5f/5a/7d/5f5a7dbb5e6ff15a99de43c6a2476c00.jpg';
                      }}
                    />
                    <div className="badges">
                      {a.isAiGenerated && <span className="badge ai">AI</span>}
                      {typeof a.startingPrice === 'number' && a.startingPrice > 0 && (
                        <span className="badge dark">
                          {isVie ? 'Từ' : 'From'} {fmtVnd(a.startingPrice, isVie)}
                        </span>
                      )}
                    </div>
                    <span className="badge dark views">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        style={{ width: 14 }}
                      >
                        <path d="M2 12s3.8-7 10-7 10 7 10 7-3.8 7-10 7S2 12 2 12Z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>{' '}
                      {(a.viewCount ?? 0).toLocaleString('vi-VN')}
                    </span>
                  </div>
                  <div className="cap">
                    <div>
                      <h3>{a.title}</h3>
                      <small>{a.creatorName || 'Dillustration Creator'}</small>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            !loading && (
              <div className="empty">
                <h3>{isVie ? 'Chưa có tác phẩm phù hợp' : 'No matching artworks'}</h3>
                <p>{isVie ? 'Thử đổi từ khóa hoặc chọn danh mục khác.' : 'Try changing your search keyword or selecting another category.'}</p>
              </div>
            )
          )}
        </div>

        {totalPages > 1 && (
          <div className="pager" id="pager">
            <button type="button" disabled={safePage === 1} onClick={() => goPage(safePage - 1)}>
              {isVie ? 'Trước' : 'Previous'}
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
              <button
                key={p}
                type="button"
                className={p === safePage ? 'on' : undefined}
                onClick={() => goPage(p)}
              >
                {p}
              </button>
            ))}
            <button type="button" disabled={safePage === totalPages} onClick={() => goPage(safePage + 1)}>
              {isVie ? 'Sau' : 'Next'}
            </button>
          </div>
        )}

        <div style={{ height: 120 }} />
      </main>
    </div>
  );
}
