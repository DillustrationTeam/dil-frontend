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

function ArrowIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M3 8h10M9 4l4 4-4 4" />
    </svg>
  );
}

function WaveText({ text }: { text: string }) {
  return (
    <em className="wave" data-no-translate="true">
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
  const isEng = lang === 'ENG';
  const [creators, setCreators] = useState<RelatedCreatorDto[]>([]);
  const [artworks, setArtworks] = useState<MarketplaceArtwork[]>([]);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [cat, setCat] = useState(initialCategory || 'all');
  const [onlyOpen, setOnlyOpen] = useState(false);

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
    return creators
      .filter((c) => {
        if (onlyOpen && c.availableSlots <= 0) return false;
        if (cat !== 'all') {
          const matchesCat =
            c.categories?.some((x) => x.name.toLowerCase() === cat.toLowerCase() || x.slug === cat) ||
            (c.specialties || '').toLowerCase().includes(cat.toLowerCase());
          if (!matchesCat) return false;
        }
        return true;
      })
      .sort((a, b) => b.availableSlots - a.availableSlots || b.ratingCount - a.ratingCount);
  }, [creators, cat, onlyOpen]);

  return (
    <div className="pg-creators">
      <header className="phero">
        <div className="container">
          <span className="tag plain intro" style={{ ['--d' as string]: 80 }}>
            {isEng ? 'Commission Artists' : 'Họa sĩ nhận đặt vẽ'}
          </span>
          <h1 className="intro" style={{ ['--d' as string]: 200 }}>
            {isEng ? (
              <>
                Find the <WaveText text="right artist" /> for your commission
              </>
            ) : (
              <>
                Tìm họa sĩ <WaveText text="phù hợp" /> yêu cầu đặt vẽ
              </>
            )}
          </h1>
          <p className="sub intro" style={{ ['--d' as string]: 340 }}>
            {isEng
              ? 'Filter by specialty from rate cards and artwork portfolios to pick the right artist for your project.'
              : 'Lọc theo danh mục chuyên môn từ bảng giá dịch vụ và hồ sơ tác phẩm để chọn đúng họa sĩ cho dự án của bạn.'}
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
            <span>
              {isEng ? `${creators.length} verified artists` : `${creators.length} họa sĩ đã xác thực`}
            </span>
          </div>
          <div className="acts intro" style={{ ['--d' as string]: 560 }}>
            <Link className="btn outline" href="/explore">
              {isEng ? 'Explore artworks' : 'Khám phá tác phẩm'}
            </Link>
          </div>
        </div>
      </header>

      <main className="container">
        <div className="chip-row reveal" id="cats" style={{ marginBottom: 18 }}>
          <button
            type="button"
            className={`chip${cat === 'all' ? ' on' : ''}`}
            onClick={() => setCat('all')}
          >
            {isEng ? 'All artists' : 'Tất cả họa sĩ'}
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`chip${cat.toLowerCase() === c.name.toLowerCase() ? ' on' : ''}`}
              onClick={() => setCat(c.name)}
            >
              {c.name}
            </button>
          ))}
        </div>

        <div className="bar reveal">
          <p className="muted" id="info">
            {loading
              ? isEng
                ? 'Loading artists…'
                : 'Đang tải danh sách họa sĩ…'
              : isEng
                ? `${filtered.length} verified artists on the marketplace`
                : `${filtered.length} họa sĩ đã xác thực trên sàn`}
          </p>
          <label className="switch">
            <input
              type="checkbox"
              id="open"
              checked={onlyOpen}
              onChange={(e) => setOnlyOpen(e.target.checked)}
            />
            <span>{isEng ? 'Only show artists with open slots' : 'Chỉ hiện họa sĩ còn lượt nhận đơn'}</span>
          </label>
        </div>

        <div className="cr-grid" id="grid">
          {filtered.length > 0 ? (
            filtered.map((c) => {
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
                        ? isEng
                          ? `${c.availableSlots} slots open`
                          : `Còn ${c.availableSlots} slot`
                        : isEng
                          ? 'Fully booked'
                          : 'Đang kín lịch'}
                    </span>
                    <span className="cnt">
                      {works.length > 0
                        ? isEng
                          ? `${works.length} listed artworks`
                          : `${works.length} tác phẩm trên sàn`
                        : isEng
                          ? 'Curated portfolio'
                          : 'Portfolio tuyển chọn'}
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
                      {isEng ? 'Verified' : 'Đã xác thực'}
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
                          {c.ratingAverage > 0 ? c.ratingAverage.toFixed(1) : isEng ? 'New' : 'Mới'}
                        </b>
                        <span>{isEng ? `${c.ratingCount} reviews` : `${c.ratingCount} đánh giá`}</span>
                      </div>
                      <div>
                        <b>{c.followerCount}</b>
                        <span>{isEng ? 'followers' : 'theo dõi'}</span>
                      </div>
                      <div>
                        <b>{works.length}</b>
                        <span>{isEng ? 'artworks' : 'tác phẩm'}</span>
                      </div>
                    </div>
                    <span className="btn block">
                      {isEng ? 'View profile & Commission' : 'Xem hồ sơ & Đặt vẽ'} <ArrowIcon />
                    </span>
                  </div>
                </Link>
              );
            })
          ) : (
            !loading && (
              <div className="empty" style={{ gridColumn: '1/-1' }}>
                <h3>{isEng ? 'No matching artists found' : 'Chưa có họa sĩ phù hợp'}</h3>
                <p>{isEng ? 'Try clearing filters or choosing another category.' : 'Thử bỏ bộ lọc hoặc chọn danh mục khác.'}</p>
              </div>
            )
          )}
        </div>
      </main>

      <section className="flow">
        <div className="container">
          <span className="tag reveal">{isEng ? 'Commission process' : 'Quy trình đặt vẽ'}</span>
          <h2 className="reveal">
            {isEng ? 'Three-stage escrow, released only when you approve' : 'Ký quỹ ba chặng, chỉ giải ngân khi bạn duyệt'}
          </h2>
          <div className="steps">
            <div className="reveal">
              <b>01</b>
              <h4>{isEng ? 'Choose artist' : 'Chọn họa sĩ'}</h4>
              <p>{isEng ? 'Compare styles, rate cards, and reviews.' : 'So sánh phong cách, bảng giá và đánh giá.'}</p>
            </div>
            <div className="reveal">
              <b>30%</b>
              <h4>{isEng ? 'Sketch' : 'Phác thảo'}</h4>
              <p>{isEng ? 'Approve the composition or request revisions.' : 'Duyệt bố cục, yêu cầu chỉnh sửa nếu cần.'}</p>
            </div>
            <div className="reveal">
              <b>30%</b>
              <h4>{isEng ? 'Lineart' : 'Nét viền'}</h4>
              <p>{isEng ? 'Review clean linework before coloring begins.' : 'Kiểm tra nét viền sạch trước khi lên màu.'}</p>
            </div>
            <div className="reveal">
              <b>40%</b>
              <h4>{isEng ? 'Coloring' : 'Lên màu'}</h4>
              <p>{isEng ? 'Sign off and receive high-resolution original files.' : 'Nghiệm thu và nhận tệp gốc độ phân giải cao.'}</p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
