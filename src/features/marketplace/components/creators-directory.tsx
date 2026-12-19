'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import '@/styles/pages/creators.css';
import { useLanguage } from '@/context/language-context';
import { categoriesService, type CategoryDto } from '../services/categories.service';
import {
  marketplaceService,
  type MarketplaceArtwork,
  type RelatedCreatorDto,
} from '../services/marketplace.service';

const FALLBACK_ART =
  'https://i.pinimg.com/736x/5f/5a/7d/5f5a7dbb5e6ff15a99de43c6a2476c00.jpg';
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

function initialsOf(name?: string | null) {
  return (
    (name || 'DL')
      .replace(/\(.*?\)/g, '')
      .trim()
      .split(/\s+/)
      .map((w) => w[0] || '')
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'DL'
  );
}

export function CreatorsDirectory({ initialCategory = '' }: { initialCategory?: string }) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [creators, setCreators] = useState<RelatedCreatorDto[]>([]);
  const [artworks, setArtworks] = useState<MarketplaceArtwork[]>([]);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [cat, setCat] = useState(initialCategory || 'all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<'slots' | 'rating' | 'followers' | 'works'>('slots');
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [page, setPage] = useState(1);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      marketplaceService.getCreators().catch(() => []),
      marketplaceService.getArtworks().catch(() => []),
      categoriesService.getCategories().catch(() => []),
    ])
      .then(([crList, allArts, catList]) => {
        if (!active) return;
        setCreators(crList);
        setArtworks(allArts.filter((a) => a.moderationStatus === 'Approved' && a.imageUrl));
        setCategories(catList);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const worksByCreator = useMemo(() => {
    const map = new Map<string, MarketplaceArtwork[]>();
    for (const a of artworks) {
      const list = map.get(a.creatorProfileId) ?? [];
      list.push(a);
      map.set(a.creatorProfileId, list);
    }
    return map;
  }, [artworks]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return creators
      .filter((c) => {
        if (onlyOpen && c.availableSlots <= 0) return false;
        if (cat !== 'all') {
          const matchesCat =
            c.categories?.some((x) => x.name.toLowerCase() === cat.toLowerCase() || x.slug === cat) ||
            (c.specialties || '').toLowerCase().includes(cat.toLowerCase());
          if (!matchesCat) return false;
        }
        if (q) {
          const hay = [
            c.displayName,
            c.headline,
            c.specialties,
            ...(c.categories ?? []).map((x) => x.name),
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sort === 'rating') return b.ratingAverage - a.ratingAverage || b.ratingCount - a.ratingCount;
        if (sort === 'followers') return b.followerCount - a.followerCount;
        if (sort === 'works') return (worksByCreator.get(b.id)?.length ?? 0) - (worksByCreator.get(a.id)?.length ?? 0);
        return b.availableSlots - a.availableSlots || b.ratingCount - a.ratingCount;
      });
  }, [creators, cat, onlyOpen, query, sort, worksByCreator]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PER_PAGE, safePage * PER_PAGE);

  const goPage = (p: number) => {
    setPage(p);
    document.getElementById('tools')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="pg-creators">
      <header className="phero">
        <div className="container">
          <span className="tag plain intro" style={{ ['--d' as string]: 80 }}>
            {isVie ? 'Họa sĩ nhận đặt vẽ' : 'Commission Creators'}
          </span>
          <h1 className="intro" style={{ ['--d' as string]: 200 }}>
            {isVie ? (
              <>
                Tìm họa sĩ <WaveText text="phù hợp" /> yêu cầu đặt vẽ
              </>
            ) : (
              <>
                Find an illustrator <WaveText text="tailored" /> to your brief
              </>
            )}
          </h1>
          <p className="sub intro" style={{ ['--d' as string]: 340 }}>
            {isVie
              ? 'Lọc theo danh mục chuyên môn từ bảng giá dịch vụ và hồ sơ tác phẩm để chọn đúng họa sĩ cho dự án của bạn.'
              : 'Filter by specialty from service rate cards and portfolios to find the right artist for your project.'}
          </p>
          <div className="faces intro" style={{ ['--d' as string]: 460 }} id="faces">
            <div className="st">
              {creators.slice(0, 7).map((c) => (
                <img
                  key={c.id}
                  src={c.avatarUrl || FALLBACK_ART}
                  alt={c.displayName}
                  title={c.displayName}
                  onError={(e) => {
                    e.currentTarget.src = FALLBACK_ART;
                  }}
                />
              ))}
            </div>
            <span>{creators.length} {isVie ? 'họa sĩ đã xác thực' : 'verified creators'}</span>
          </div>
          <div className="acts intro" style={{ ['--d' as string]: 560 }}>
            <Link className="btn outline" href="/explore">
              {isVie ? 'Khám phá tác phẩm' : 'Explore artworks'}
            </Link>
          </div>
        </div>
      </header>

      <main className="container">
        <div className="chip-row reveal" id="cats" style={{ marginBottom: 18 }}>
          <button
            type="button"
            className={`chip${cat === 'all' ? ' on' : ''}`}
            onClick={() => {
              setCat('all');
              setPage(1);
            }}
          >
            {isVie ? 'Tất cả họa sĩ' : 'All creators'}
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`chip${cat.toLowerCase() === c.name.toLowerCase() ? ' on' : ''}`}
              onClick={() => {
                setCat(c.name);
                setPage(1);
              }}
            >
              {c.name}
            </button>
          ))}
        </div>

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
                placeholder={isVie ? 'Tìm tên họa sĩ, phong cách, chuyên môn…' : 'Search creators, styles, specialties…'}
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
                setSort(e.target.value as 'slots' | 'rating' | 'followers' | 'works');
                setPage(1);
              }}
            >
              <option value="slots">{isVie ? 'Còn lượt nhận đơn' : 'Available slots'}</option>
              <option value="rating">{isVie ? 'Đánh giá cao nhất' : 'Highest rated'}</option>
              <option value="followers">{isVie ? 'Nhiều người theo dõi' : 'Most followed'}</option>
              <option value="works">{isVie ? 'Nhiều tác phẩm nhất' : 'Most artworks'}</option>
            </select>
            <label className="switch">
              <input
                type="checkbox"
                id="open"
                checked={onlyOpen}
                onChange={(e) => {
                  setOnlyOpen(e.target.checked);
                  setPage(1);
                }}
              />
              <span>{isVie ? 'Chỉ hiện họa sĩ còn lượt nhận đơn' : 'Only show creators with open slots'}</span>
            </label>
          </div>
        </div>

        <div className="res">
          <div>
            <h3 id="resTitle">
              {cat !== 'all'
                ? cat
                : isVie
                  ? 'Danh sách họa sĩ'
                  : 'Creators Directory'}
            </h3>
            <p id="info">
              {loading
                ? (isVie ? 'Đang tải danh sách họa sĩ…' : 'Loading creators…')
                : isVie
                  ? `${filtered.length} họa sĩ đã xác thực · trang ${safePage}/${totalPages}`
                  : `${filtered.length} verified creators · page ${safePage}/${totalPages}`}
            </p>
          </div>
        </div>

        <div className="cr-grid" id="grid">
          {pageItems.length > 0 ? (
            pageItems.map((c) => {
              const works = worksByCreator.get(c.id) ?? [];
              const mainImg = c.bannerUrl || works[0]?.thumbnailUrl || works[0]?.imageUrl || FALLBACK_ART;
              const fanImgs = works.slice(0, 3).map((w) => w.thumbnailUrl || w.imageUrl);
              const tags =
                c.categories && c.categories.length > 0
                  ? c.categories.slice(0, 3).map((x) => x.name)
                  : (c.specialties || 'Digital Illustration')
                      .split(/[,·]/)
                      .map((s) => s.trim())
                      .filter(Boolean)
                      .slice(0, 3);

              return (
                <Link className="cr hov reveal" href={`/creators/${c.id}`} key={c.id}>
                  <div className="stage">
                    <img
                      className="main"
                      src={mainImg}
                      alt={c.displayName}
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.src = FALLBACK_ART;
                      }}
                    />
                    {fanImgs.length > 0 && (
                      <div className="fan">
                        {fanImgs.map((u, idx) => (
                          <img
                            key={idx}
                            src={u}
                            alt=""
                            loading="lazy"
                            onError={(e) => {
                              e.currentTarget.src = FALLBACK_ART;
                            }}
                          />
                        ))}
                      </div>
                    )}
                    <span className={`slot badge ${c.availableSlots > 0 ? 'ok' : 'dark'}`}>
                      {c.availableSlots > 0
                        ? (isVie ? `Còn ${c.availableSlots} slot` : `${c.availableSlots} slots open`)
                        : (isVie ? 'Đang kín lịch' : 'Waitlist full')}
                    </span>
                    <span className="cnt">
                      {works.length > 0
                        ? (isVie ? `${works.length} tác phẩm trên sàn` : `${works.length} artworks`)
                        : (isVie ? 'Portfolio tuyển chọn' : 'Curated portfolio')}
                    </span>
                  </div>

                  <div className="who">
                    <span className="ring">
                      <span className="ava">
                        {c.avatarUrl ? (
                          <img
                            src={c.avatarUrl}
                            alt={c.displayName}
                            style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }}
                          />
                        ) : (
                          initialsOf(c.displayName)
                        )}
                      </span>
                    </span>
                    <span className="vf">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                        <path d="m5 12 4.5 4.5L19 7" />
                      </svg>
                      {isVie ? 'Đã xác thực' : 'Verified'}
                    </span>
                  </div>

                  <div className="bd">
                    <h3>{c.displayName}</h3>
                    <p className="hl">{c.headline || c.specialties || 'Digital Illustrator'}</p>
                    <div className="mini-chips">
                      {tags.map((t) => (
                        <span key={t}>{t}</span>
                      ))}
                    </div>
                    <div className="stats">
                      <div>
                        <b>
                          <svg viewBox="0 0 24 24" fill="currentColor">
                            <path d="M12 2.8 14.6 8l5.7.8-4.1 4 1 5.7L12 15.8l-5.2 2.7 1-5.7-4.1-4L9.4 8z" opacity=".25" />
                            <path d="M12 5.6 13.7 9l3.8.6-2.7 2.7.6 3.7L12 14.2 8.6 16l.6-3.7-2.7-2.7 3.8-.6z" />
                          </svg>
                          {c.ratingAverage > 0 ? c.ratingAverage.toFixed(1) : (isVie ? 'Mới' : 'New')}
                        </b>
                        <span>{c.ratingCount} {isVie ? 'đánh giá' : 'reviews'}</span>
                      </div>
                      <div>
                        <b>{c.followerCount}</b>
                        <span>{isVie ? 'theo dõi' : 'followers'}</span>
                      </div>
                      <div>
                        <b>{works.length}</b>
                        <span>{isVie ? 'tác phẩm' : 'artworks'}</span>
                      </div>
                    </div>
                    <span className="btn block">
                      {isVie ? 'Xem hồ sơ & Đặt vẽ' : 'View Profile & Commission'} <ArrowIcon />
                    </span>
                  </div>
                </Link>
              );
            })
          ) : (
            !loading && (
              <div className="empty" style={{ gridColumn: '1/-1' }}>
                <h3>{isVie ? 'Chưa có họa sĩ phù hợp' : 'No matching creators'}</h3>
                <p>{isVie ? 'Thử bỏ bộ lọc hoặc chọn danh mục khác.' : 'Try clearing the filter or choosing another category.'}</p>
              </div>
            )
          )}
        </div>

        {totalPages > 1 && (
          <div className="pager" id="pager" style={{ marginBottom: 32 }}>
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
      </main>

      <section className="flow">
        <div className="container">
          <span className="tag reveal">{isVie ? 'Quy trình đặt vẽ' : 'Commission workflow'}</span>
          <h2 className="reveal">
            {isVie
              ? 'Ký quỹ theo từng cột mốc — chỉ giải ngân khi bạn duyệt'
              : 'Milestone-based escrow — funds released only when you approve'}
          </h2>
          <div className="steps">
            <div className="reveal">
              <b>01</b>
              <h4>{isVie ? 'Chọn họa sĩ' : 'Choose a creator'}</h4>
              <p>{isVie ? 'So sánh phong cách, bảng giá và đánh giá.' : 'Compare styles, rate cards, and reviews.'}</p>
            </div>
            <div className="reveal">
              <b>02</b>
              <h4>{isVie ? 'Ký quỹ theo bảng giá' : 'Escrow per rate card'}</h4>
              <p>{isVie ? 'Nạp ký quỹ an toàn theo lộ trình mốc của họa sĩ.' : 'Deposit safely into escrow following the creator’s milestones.'}</p>
            </div>
            <div className="reveal">
              <b>03</b>
              <h4>{isVie ? 'Duyệt WIP từng mốc' : 'Approve milestone WIPs'}</h4>
              <p>{isVie ? 'Kiểm tra tiến độ, yêu cầu chỉnh sửa nếu cần.' : 'Review progress and request revisions if needed.'}</p>
            </div>
            <div className="reveal">
              <b>04</b>
              <h4>{isVie ? 'Nghiệm thu tệp gốc' : 'Accept final source files'}</h4>
              <p>{isVie ? 'Xác nhận hoàn tất và nhận tệp gốc độ phân giải cao.' : 'Confirm completion and receive high-resolution source files.'}</p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
