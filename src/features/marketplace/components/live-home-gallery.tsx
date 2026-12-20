'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import '@/styles/pages/home.css';
import { useLanguage } from '@/context/language-context';
import { apiClient } from '@/lib/api-client';
import { formatUniformDate } from '@/lib/date-utils';
import type { ApiResponse } from '@/types/api.types';
import type { EventListItemDto } from '@/features/event/types/event.types';
import { categoriesService, type CategoryDto } from '../services/categories.service';
import {
  marketplaceService,
  type MarketplaceArtwork,
  type RelatedCreatorDto,
} from '../services/marketplace.service';

const FALLBACK_HERO = [
  'https://i.pinimg.com/736x/5f/5a/7d/5f5a7dbb5e6ff15a99de43c6a2476c00.jpg',
  'https://i.pinimg.com/736x/63/18/0a/63180ae4ea26794e3047eab348136875.jpg',
  'https://i.pinimg.com/736x/56/60/14/566014bf244ce8e2067fce2d8f56c655.jpg',
  'https://i.pinimg.com/736x/57/cc/43/57cc438cf9de075d1a1af02bdf9b9926.jpg',
  'https://i.pinimg.com/736x/fd/22/7a/fd227a3f80d191c2e828b0147cbe7bf0.jpg',
  'https://i.pinimg.com/736x/2d/85/d7/2d85d71ec023dd2128afa292b4c95b55.jpg',
  'https://i.pinimg.com/736x/c2/22/c9/c222c94b9c0e0d1b1a2fd1d8a963e183.jpg',
  'https://i.pinimg.com/736x/eb/02/b5/eb02b57e277e201c713820be5d16e03b.jpg',
];

const FALLBACK_COVER_IMGS = [
  'https://i.pinimg.com/736x/32/09/d2/3209d24fc9849cef7c7a3398a5c97603.jpg',
  'https://i.pinimg.com/736x/aa/c2/de/aac2deeb0c45260c2a493426c3518d13.jpg',
  'https://i.pinimg.com/736x/3a/55/a7/3a55a706d6b2ce1d738e2568abab7f46.jpg',
  'https://i.pinimg.com/736x/b0/81/db/b081dbecbb519c21d7088dfcc01fe228.jpg',
  'https://i.pinimg.com/736x/d6/ba/d3/d6bad33fee9b635130252e7a018b265d.jpg',
  'https://i.pinimg.com/736x/33/5c/d1/335cd191a7b8a6682aa531a6a184ee8f.jpg',
  'https://i.pinimg.com/736x/0c/44/0e/0c440e84069e482fea0aa56115d25d48.jpg',
];

const FLOAT_POSITIONS = [
  { x: 0, y: 6, w: 170, h: 210, s: 0.35 },
  { x: 11, y: 0, w: 210, h: 130, s: 0.18 },
  { x: 1, y: 40, w: 230, h: 200, s: 0.5 },
  { x: -1, y: 76, w: 120, h: 160, s: 0.3 },
  { x: 15, y: 64, w: 150, h: 190, s: 0.24 },
  { x: 19, y: 26, w: 110, h: 140, s: 0.44 },
  { x: 64, y: 5, w: 250, h: 180, s: 0.26 },
  { x: 88, y: 1, w: 160, h: 150, s: 0.4 },
  { x: 89, y: 38, w: 150, h: 210, s: 0.2 },
  { x: 71, y: 79, w: 230, h: 160, s: 0.46 },
  { x: 79, y: 46, w: 130, h: 170, s: 0.34 },
  { x: 73, y: 26, w: 110, h: 140, s: 0.52 },
  { x: 38, y: 2, w: 150, h: 100, s: 0.28 },
  { x: 30, y: 88, w: 170, h: 110, s: 0.38 },
];

const FALLBACK_ARTISTS: RelatedCreatorDto[] = [
  {
    id: '9dc9c940-7ee1-440c-8ce8-524d5aed38ce',
    displayName: 'AnMei',
    headline: 'Watercolor & Lo-Fi Chill · Romance / Slice of Life',
    specialties: 'Anime Pastel, Màu nước, Slice of Life',
    ratingAverage: 5.0,
    ratingCount: 1,
    followerCount: 1,
    availableSlots: 3,
    avatarUrl: 'https://images.pexels.com/photos/12781142/pexels-photo-12781142.jpeg?auto=compress&cs=tinysrgb&w=900',
  },
  {
    id: 'be2e7e0e-9566-4966-8e22-895e0a155da5',
    displayName: 'Ren MechWorks',
    headline: 'Hard-surface 2D Artist · Mecha & Sci-Fi Vehicles',
    specialties: 'Mecha, Hard-surface, Weapon Concept',
    ratingAverage: 5.0,
    ratingCount: 1,
    followerCount: 0,
    availableSlots: 2,
    avatarUrl: 'https://images.pexels.com/photos/18243527/pexels-photo-18243527.jpeg?auto=compress&cs=tinysrgb&w=900',
  },
  {
    id: '1aaacd89-5329-4e69-b9bf-581a6f04bf61',
    displayName: 'Linh Nguyen (Aura)',
    headline: 'Senior Character Illustrator · Cyberpunk & Dark Fantasy',
    specialties: 'Character Design, Cyberpunk, Dark Fantasy',
    ratingAverage: 4.9,
    ratingCount: 2,
    followerCount: 1,
    availableSlots: 4,
    avatarUrl: 'https://images.pexels.com/photos/7147707/pexels-photo-7147707.jpeg?auto=compress&cs=tinysrgb&w=900',
  },
  {
    id: 'f3e1a826-8346-493e-971b-2e6a3c51fbcc',
    displayName: 'KAI Art Studio',
    headline: 'Concept Artist & Matte Painter · Epic Environments',
    specialties: 'Concept Art, Environment, Sci-Fi World',
    ratingAverage: 0,
    ratingCount: 0,
    followerCount: 1,
    availableSlots: 2,
    avatarUrl: 'https://images.pexels.com/photos/7896727/pexels-photo-7896727.jpeg?auto=compress&cs=tinysrgb&w=900',
  },
  {
    id: '90403085-d64b-4334-86e0-97ffa70df52a',
    displayName: 'Linh Nguyen',
    headline: 'Digital Illustrator · Character Art & Key Visuals',
    specialties: 'Character illustration, Key visual, Anime',
    ratingAverage: 0,
    ratingCount: 0,
    followerCount: 1,
    availableSlots: 3,
    avatarUrl: 'https://images.pexels.com/photos/7148017/pexels-photo-7148017.jpeg?auto=compress&cs=tinysrgb&w=900',
  },
];

function ArrowIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M3 8h10M9 4l4 4-4 4" />
    </svg>
  );
}

function SplitChars({ text }: { text: string }) {
  return (
    <span data-no-translate="true">
      {[...text].map((ch, i) =>
        ch === ' ' ? (
          ' '
        ) : (
          <span key={i} className="ch" style={{ ['--i' as string]: i }}>
            {ch}
          </span>
        ),
      )}
    </span>
  );
}

function initialsOf(name: string): string {
  return (
    name
      .replace(/\(.*?\)/g, '')
      .trim()
      .split(/\s+/)
      .map((w) => w[0] || '')
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'DL'
  );
}

const ENG_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatCalMonth(iso?: string | null, isEng = false): { month: string; day: string } {
  if (!iso) return { month: isEng ? 'Dec' : 'Th12', day: '08' };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { month: isEng ? 'Dec' : 'Th12', day: '08' };
  return {
    month: isEng ? ENG_MONTHS[d.getMonth()] : `Th${d.getMonth() + 1}`,
    day: String(d.getDate()).padStart(2, '0'),
  };
}

export function LiveHomeGallery() {
  const router = useRouter();
  const { lang } = useLanguage();
  const isEng = lang === 'ENG';
  const [artworks, setArtworks] = useState<MarketplaceArtwork[]>([]);
  const [totalArtworkCount, setTotalArtworkCount] = useState<number>(0);
  const [creators, setCreators] = useState<RelatedCreatorDto[]>([]);
  const [totalCreatorCount, setTotalCreatorCount] = useState<number>(0);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [events, setEvents] = useState<EventListItemDto[]>([]);

  const [coverIndex, setCoverIndex] = useState(0);
  const [coverPaused, setCoverPaused] = useState(false);
  const [artistIndex, setArtistIndex] = useState(0);
  const [artistDragging, setArtistDragging] = useState(false);
  const [artistOffsetPx, setArtistOffsetPx] = useState(0);
  const [hoverPreview, setHoverPreview] = useState<{ src: string; x: number; y: number; visible: boolean }>({
    src: '',
    x: 0,
    y: 0,
    visible: false,
  });

  const ringWrapRef = useRef<HTMLDivElement | null>(null);
  const ringRef = useRef<HTMLDivElement | null>(null);
  const coverRef = useRef<HTMLDivElement | null>(null);
  const rvViewRef = useRef<HTMLDivElement | null>(null);
  const rvTrackRef = useRef<HTMLDivElement | null>(null);
  const rvDragStartRef = useRef<number | null>(null);
  const rvDragDxRef = useRef(0);
  const glowRef = useRef<HTMLSpanElement | null>(null);
  const vsecRef = useRef<HTMLElement | null>(null);
  const vboxRef = useRef<HTMLDivElement | null>(null);
  const vshadeRef = useRef<HTMLDivElement | null>(null);
  const eventsRef = useRef<HTMLElement | null>(null);
  const ctaRef = useRef<HTMLElement | null>(null);
  const floatsRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    let active = true;

    marketplaceService
      .getArtworksPage({ page: 1, pageSize: 48 })
      .then((res) => {
        if (!active) return;
        const approved = res.items.filter((item) => item.moderationStatus === 'Approved' && item.imageUrl);
        setTotalArtworkCount(res.totalCount || approved.length);
        setArtworks([...approved].sort((a, b) => (b.viewCount ?? 0) - (a.viewCount ?? 0)));
      })
      .catch(() => undefined);

    marketplaceService
      .getCreators()
      .then((items) => {
        if (!active) return;
        setTotalCreatorCount(items.length);
        setCreators(
          [...items]
            .sort((a, b) => b.ratingAverage - a.ratingAverage || b.followerCount - a.followerCount)
            .slice(0, 8),
        );
      })
      .catch(() => undefined);

    categoriesService
      .getCategories()
      .then((items) => {
        if (active) setCategories(items);
      })
      .catch(() => undefined);

    apiClient
      .get<ApiResponse<EventListItemDto[] | { items: EventListItemDto[] }>>('/events', {
        params: { page: 1, pageSize: 6 },
      })
      .then((response) => {
        if (!active) return;
        const payload = response.data.data;
        setEvents(Array.isArray(payload) ? payload : (payload?.items ?? []));
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, []);

  // 3D Hero Ring spin
  const heroImages = useMemo(() => {
    const live = artworks.slice(0, 8).map((a) => a.thumbnailUrl || a.imageUrl).filter(Boolean);
    return live.length >= 4 ? live : FALLBACK_HERO;
  }, [artworks]);

  useEffect(() => {
    const wrap = ringWrapRef.current;
    const ring = ringRef.current;
    if (!wrap || !ring) return;

    const N = 14;
    const STEP = 360 / N;
    let R = 0;
    let angle = 0;
    let raf = 0;

    const sizeRing = () => {
      const W = wrap.clientWidth || 1200;
      const cw = Math.max(150, Math.min(340, W * 0.22));
      wrap.style.setProperty('--cw', `${cw}px`);
      R = (cw + 28) / (2 * Math.tan(Math.PI / N));
      Array.from(ring.children).forEach((c, i) => {
        (c as HTMLElement).style.transform = `rotateY(${i * STEP}deg) translateZ(${-R}px)`;
      });
    };

    sizeRing();
    window.addEventListener('resize', sizeRing);

    let last = performance.now();
    const spin = (now: number) => {
      angle -= (now - last) * 0.006;
      last = now;
      ring.style.transform = `translateZ(${R * 0.72}px) rotateY(${angle}deg)`;
      raf = requestAnimationFrame(spin);
    };
    raf = requestAnimationFrame(spin);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', sizeRing);
    };
  }, [heroImages]);

  // Coverflow items from live categories
  const coverItems = useMemo(() => {
    if (categories.length > 0) {
      return categories.slice(0, 7).map((cat, idx) => {
        const matchArt = artworks.find((a) => a.categoryId === cat.id);
        const count = cat.artworkCount ?? artworks.filter((a) => a.categoryId === cat.id).length;
        return {
          id: cat.id,
          title: cat.name,
          status: isEng ? 'Art style' : 'Dòng tranh',
          date: isEng ? `${count} artworks` : `${count} tác phẩm`,
          img: matchArt?.thumbnailUrl || matchArt?.imageUrl || FALLBACK_COVER_IMGS[idx % FALLBACK_COVER_IMGS.length],
        };
      });
    }
    return FALLBACK_COVER_IMGS.map((img, i) => ({
      id: String(i),
      title: ['Landscape / Background', 'Anime / Manga', 'Semi-Realistic', 'Mecha / Sci-Fi', 'Concept Art', 'Chibi / Cute', 'Pixel Art'][i],
      status: isEng ? 'Art style' : 'Dòng tranh',
      date: isEng ? 'Curated' : 'Tuyển chọn',
      img,
    }));
  }, [categories, artworks, isEng]);

  // Coverflow layout calculation + 3.5s auto-play
  const [coverSize, setCoverSize] = useState({ w: 1200, h: 480 });
  useEffect(() => {
    const updateSize = () => {
      if (coverRef.current) {
        setCoverSize({ w: coverRef.current.clientWidth, h: coverRef.current.clientHeight });
      }
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  useEffect(() => {
    if (coverPaused || coverItems.length <= 1) return;
    const id = window.setInterval(() => {
      setCoverIndex((c) => (c + 1) % coverItems.length);
    }, 3500);
    return () => window.clearInterval(id);
  }, [coverPaused, coverItems.length]);

  const activeArtistList = creators.length > 0 ? creators : FALLBACK_ARTISTS;
  const safeArtistIdx = activeArtistList.length
    ? ((artistIndex % activeArtistList.length) + activeArtistList.length) % activeArtistList.length
    : 0;

  // Artist slider exact pixel offset + resize + 6.5s auto-play
  useEffect(() => {
    const updateTrack = () => {
      const view = rvViewRef.current;
      const track = rvTrackRef.current;
      if (!view || !track) return;
      const gap = parseFloat(window.getComputedStyle(track).columnGap) || 72;
      setArtistOffsetPx(-safeArtistIdx * (view.clientWidth + gap));
    };
    updateTrack();
    window.addEventListener('resize', updateTrack);
    return () => window.removeEventListener('resize', updateTrack);
  }, [safeArtistIdx, activeArtistList.length]);

  useEffect(() => {
    if (artistDragging || activeArtistList.length <= 1) return;
    const id = window.setInterval(() => {
      setArtistIndex((i) => (i + 1) % activeArtistList.length);
    }, 6500);
    return () => window.clearInterval(id);
  }, [artistDragging, activeArtistList.length, safeArtistIdx]);

  // Video zoom + CTA floating parallax
  useEffect(() => {
    let raf = 0;
    let vIn = 0;
    let vCover = 0;
    let vInS = 0;
    let vCovS = 0;
    let scrollQ = 0;
    let mx = 0;
    let my = 0;
    let tx = 0;
    let ty = 0;

    const onScroll = () => {
      const vh = window.innerHeight || 800;
      const vsec = vsecRef.current;
      const ev = eventsRef.current;
      const cta = ctaRef.current;
      if (vsec) {
        const vr = vsec.getBoundingClientRect();
        vIn = Math.min(1, Math.max(0, 1 - vr.top / vh));
      }
      if (ev) {
        const er = ev.getBoundingClientRect();
        vCover = Math.min(1, Math.max(0, 1 - er.top / vh));
      }
      if (cta) {
        const cr = cta.getBoundingClientRect();
        scrollQ = cr.top + cr.height / 2 - vh / 2;
      }
    };

    const ctaEl = ctaRef.current;
    const onMove = (e: MouseEvent) => {
      if (!ctaEl) return;
      const r = ctaEl.getBoundingClientRect();
      tx = (e.clientX - r.left) / (r.width || 1) - 0.5;
      ty = (e.clientY - r.top) / (r.height || 1) - 0.5;
    };
    const onLeave = () => {
      tx = 0;
      ty = 0;
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    ctaEl?.addEventListener('mousemove', onMove);
    ctaEl?.addEventListener('mouseleave', onLeave);

    const loop = () => {
      vInS += (vIn - vInS) * 0.08;
      vCovS += (vCover - vCovS) * 0.08;
      const vbox = vboxRef.current;
      const vshade = vshadeRef.current;
      if (vbox) {
        const inset = (1 - vInS) * 9;
        const sc = 1.15 - 0.15 * vInS + vCovS * 0.06;
        vbox.style.clipPath = `inset(${inset}% ${inset * 1.4}% round ${(1 - vInS) * 28}px)`;
        vbox.style.transform = `scale(${sc}) translateY(${vCovS * -6}%)`;
      }
      if (vshade) {
        vshade.style.opacity = String(vCovS * 0.55);
      }

      mx += (tx - mx) * 0.06;
      my += (ty - my) * 0.06;
      const floats = floatsRef.current;
      if (floats) {
        Array.from(floats.children).forEach((el, idx) => {
          const d = FLOAT_POSITIONS[idx]?.s ?? 0.3;
          (el as HTMLElement).style.transform = `translate3d(${mx * d * 260}px, ${scrollQ * d + my * d * 180}px, 0) rotate(${mx * d * 6}deg)`;
        });
      }

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      ctaEl?.removeEventListener('mousemove', onMove);
      ctaEl?.removeEventListener('mouseleave', onLeave);
    };
  }, []);

  // Glow title observer
  useEffect(() => {
    const el = glowRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          el.classList.add('lit');
          io.disconnect();
        }
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Video loop range
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const st = 3;
    const en = 48.5;
    let jumping = false;
    const onMeta = () => {
      v.currentTime = st;
      v.play().catch(() => undefined);
    };
    const onTime = () => {
      if (!jumping && v.currentTime >= en - 0.35) {
        jumping = true;
        v.style.opacity = '0.35';
        window.setTimeout(() => {
          v.currentTime = st;
          v.style.opacity = '1';
          jumping = false;
        }, 350);
      }
    };
    v.addEventListener('loadedmetadata', onMeta);
    v.addEventListener('timeupdate', onTime);
    return () => {
      v.removeEventListener('loadedmetadata', onMeta);
      v.removeEventListener('timeupdate', onTime);
    };
  }, []);

  const exhibitions = useMemo(() => artworks.slice(0, 4), [artworks]);
  const curatedRow1 = useMemo(() => artworks.slice(0, 2), [artworks]);
  const curatedRow2 = useMemo(() => artworks.slice(2, 5), [artworks]);
  const ranking = useMemo(() => artworks.slice(0, 5), [artworks]);
  const topViews = Math.max(1, ranking[0]?.viewCount ?? 1);

  return (
    <div className="pg-index">
      {/* ================= HERO ================= */}
      <header className="hero">
        <div className="container">
          <span className="tag plain intro" style={{ ['--d' as string]: 100 }}>
            {isEng ? 'A gallery for dreamers' : 'Phòng tranh của những người mơ mộng'}
          </span>
          <h1>
            <span className="intro" style={{ ['--d' as string]: 220, display: 'block' }}>
              {isEng ? 'Where art connects' : 'Nơi nghệ thuật kết nối'}
            </span>
            <span className="intro l2" style={{ ['--d' as string]: 360, display: 'block' }}>
              {isEng ? (
                <>
                  kindred{' '}
                  <span className="rot" id="rot" data-no-translate="true">
                    <SplitChars text="souls" />
                  </span>
                </>
              ) : (
                <>
                  những tâm hồn{' '}
                  <span className="rot" id="rot" data-no-translate="true">
                    <SplitChars text="đồng điệu" />
                  </span>
                </>
              )}
            </span>
          </h1>
          <p className="hero-sub intro" style={{ ['--d' as string]: 500 }}>
            {isEng
              ? 'Every artwork is a whisper from its creator. At dillustration, every brushstroke is cherished, artists are heard, and every piece finds someone who loves it.'
              : 'Mỗi bức tranh là một lời thì thầm của người vẽ. Ở dillustration, nét cọ được nâng niu, họa sĩ được lắng nghe, và mỗi tác phẩm đều tìm được người thương.'}
          </p>
          <div className="hero-btns intro" style={{ ['--d' as string]: 640 }}>
            <Link className="btn" href="/explore">
              {isEng ? 'Explore marketplace' : 'Khám phá sàn tranh'} <ArrowIcon />
            </Link>
            <Link className="btn outline" href="/auctions">
              {isEng ? 'View auctions' : 'Xem phiên đấu giá'}
            </Link>
          </div>
        </div>

        <div className="ring-wrap intro" id="ringWrap" ref={ringWrapRef} style={{ ['--d' as string]: 760 }}>
          <div className="ring" id="ring" ref={ringRef}>
            {Array.from({ length: 14 }, (_, i) => (
              <div className="card" key={i}>
                <img
                  src={heroImages[i % heroImages.length]}
                  alt="Gallery artwork"
                  onError={(e) => {
                    e.currentTarget.src = FALLBACK_HERO[i % FALLBACK_HERO.length];
                  }}
                />
              </div>
            ))}
          </div>
        </div>
      </header>

      {/* ================= FEATURED EXHIBITIONS ================= */}
      <section className="sec" id="for-you">
        <div className="container">
          <div className="sec-head">
            <div>
              <span className="tag reveal">{isEng ? 'For you' : 'Dành cho bạn'}</span>
              <h2 className="reveal">
                {isEng ? 'Every artwork, a world to get lost in' : 'Mỗi bức tranh, lạc vào một thế giới'}
              </h2>
            </div>
            <div className="side reveal">
              <p>
                {isEng
                  ? 'From a witch’s moonlight to an afternoon steeped in coffee — works with a soul of their own, waiting for you to visit.'
                  : 'Từ ánh trăng của một phù thủy đến buổi chiều thơm mùi cà phê — những tác phẩm mang hơi thở riêng, đang chờ bạn ghé qua.'}
              </p>
              <Link className="btn" href="/explore">
                {isEng ? 'Explore marketplace' : 'Khám phá sàn tranh'} <ArrowIcon />
              </Link>
            </div>
          </div>

          <div className="ex-grid" id="exGrid">
            {exhibitions.map((art) => (
              <Link className="ex-card reveal" href={`/artworks/${art.id}`} key={art.id}>
                <div className="img">
                  <img
                    className="fade-img fg"
                    src={art.thumbnailUrl || art.imageUrl}
                    alt={art.title}
                    loading="lazy"
                    style={{ objectPosition: '50% 20%' }}
                  />
                </div>
                <div className="body">
                  <div className="meta">
                    <b>● {art.categoryName || (isEng ? 'Artwork' : 'Tác phẩm')}</b>
                    <span>{art.creatorName || 'Dillustration Creator'}</span>
                  </div>
                  <h3>{art.title}</h3>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ================= PERMANENT COLLECTIONS (coverflow) ================= */}
      <section className="sec" id="collections" style={{ paddingTop: 40 }}>
        <div className="container">
          <div className="center-head">
            <span className="tag reveal">{isEng ? 'Find your own taste' : 'Tìm gu của riêng bạn'}</span>
            <h2 className="one-line reveal">
              {isEng ? 'Seven doors into the world of art' : 'Bảy cánh cửa dẫn vào thế giới tranh'}
            </h2>
            <p className="center-sub reveal">
              {isEng
                ? 'Each art style is a realm of its own. Choose the door that intrigues you most — behind it lie carefully curated artworks.'
                : 'Mỗi dòng tranh là một vùng trời riêng. Hãy chọn cánh cửa khiến bạn tò mò nhất — phía sau chỉ có những tác phẩm đã được tuyển chọn kỹ lưỡng.'}
            </p>
          </div>

          <div
            className="cover"
            id="cover"
            ref={coverRef}
            onMouseEnter={() => setCoverPaused(true)}
            onMouseLeave={() => setCoverPaused(false)}
          >
            {coverItems.map((c, i) => {
              const n = coverItems.length;
              let d = i - coverIndex;
              if (d > n / 2) d -= n;
              if (d < -n / 2) d += n;
              const a = Math.min(Math.abs(d), 2);
              const sizes = [
                [0.39, 1],
                [0.3, 0.76],
                [0.21, 0.58],
              ];
              const offs = [0, 0.31, 0.5];
              const s = sizes[a];
              const w = coverSize.w * s[0];
              const h = coverSize.h * s[1];
              const x = Math.sign(d) * coverSize.w * offs[a];
              return (
                <div
                  key={c.id}
                  className="c"
                  style={{
                    opacity: Math.abs(d) > 2 ? 0 : 1,
                    pointerEvents: Math.abs(d) > 2 ? 'none' : 'auto',
                    width: `${w}px`,
                    height: `${h}px`,
                    transform: `translate(calc(-50% + ${x}px), -50%)`,
                    zIndex: 10 - a,
                  }}
                  onClick={() => {
                    if (i === coverIndex) {
                      router.push(`/explore?category=${encodeURIComponent(c.id)}`);
                    } else {
                      setCoverIndex(i);
                    }
                  }}
                >
                  <img src={c.img} alt={c.title} />
                </div>
              );
            })}
          </div>

          <div className="cover-ctrl">
            <button
              type="button"
              className="circ"
              aria-label="Previous"
              onClick={() => setCoverIndex((c) => (c - 1 + coverItems.length) % coverItems.length)}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="m15 6-6 6 6 6" />
              </svg>
            </button>
            <div className="cover-info">
              <div className="meta">
                <b>
                  ● <span>{coverItems[coverIndex]?.status}</span>
                </b>
                <span>{coverItems[coverIndex]?.date}</span>
              </div>
              <Link href={`/explore?category=${encodeURIComponent(coverItems[coverIndex]?.id || '')}`}>
                <h3>{coverItems[coverIndex]?.title}</h3>
              </Link>
            </div>
            <button
              type="button"
              className="circ"
              aria-label="Next"
              onClick={() => setCoverIndex((c) => (c + 1) % coverItems.length)}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="m9 6 6 6-6 6" />
              </svg>
            </button>
          </div>
        </div>
      </section>

      {/* ================= ABOUT ================= */}
      <section className="about" id="about">
        <div className="container">
          <div>
            <span className="tag reveal">{isEng ? 'Our story' : 'Câu chuyện của chúng tôi'}</span>
            <Link className="pic reveal" href="/creators" style={{ display: 'block' }}>
              <div className="im">
                <img
                  src={
                    artworks[0]?.thumbnailUrl ||
                    artworks[0]?.imageUrl ||
                    'https://i.pinimg.com/736x/3e/f9/f9/3ef9f958ab2a6734663f1df5944d682b.jpg'
                  }
                  alt={artworks[0]?.title || 'dillustration'}
                />
              </div>
              <div className="addr">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="m12 3 2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6-4.5-4.1 6-.7z" />
                </svg>
                {isEng ? 'Where every brushstroke carries its artist’s name' : 'Nơi mỗi nét vẽ đều có tên người vẽ'}
              </div>
            </Link>
          </div>

          <div>
            <h2 className="reveal about-h">
              {isEng ? (
                <>
                  <span>More than a gallery,</span>{' '}
                  <span>
                    a place where art{' '}
                    <em className="roll" id="roll">
                      <SplitChars text="comes alive" />
                    </em>
                  </span>
                </>
              ) : (
                <>
                  <span>Không chỉ là phòng&nbsp;tranh,</span>{' '}
                  <span>
                    mà là nơi tranh{' '}
                    <em className="roll" id="roll">
                      <SplitChars text="được sống" />
                    </em>
                  </span>
                </>
              )}
            </h2>
            <p className="reveal">
              {isEng
                ? 'dillustration was born from a simple belief: art deserves to be seen, and artists deserve to be valued. Here, you can admire, commission a piece made just for you, or collect your favorites through live auctions.'
                : 'dillustration ra đời từ một niềm tin giản dị: nghệ thuật cần được nhìn thấy, và người họa sĩ xứng đáng được trân trọng. Ở đây, bạn có thể ngắm, đặt vẽ một bức tranh chỉ dành riêng cho mình, hay giữ lại tác phẩm yêu thích qua những phiên đấu giá.'}
            </p>
            <Link className="btn light reveal" href="/explore">
              {isEng ? 'Explore marketplace' : 'Khám phá sàn tranh'} <ArrowIcon />
            </Link>

            <div className="stats">
              <div className="st reveal">
                <span className="k">{isEng ? 'Artworks' : 'Tác phẩm'}</span>
                <div className="n">
                  <span>{totalArtworkCount || artworks.length || 37}</span>
                  <sup>+</sup>
                </div>
                <span className="l">{isEng ? 'cherished' : 'được nâng niu'}</span>
              </div>
              <div className="st reveal">
                <span className="k">{isEng ? 'Artists' : 'Họa sĩ'}</span>
                <div className="n">
                  <span>{totalCreatorCount || creators.length || 8}</span>
                </div>
                <span className="l">{isEng ? 'creative souls' : 'tâm hồn sáng tạo'}</span>
              </div>
              <div className="st reveal">
                <span className="k">{isEng ? 'Art styles' : 'Dòng tranh'}</span>
                <div className="n">
                  <span>{categories.length || 7}</span>
                </div>
                <span className="l">{isEng ? 'artistic genres' : 'phong cách nghệ thuật'}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================= CURATED COLLECTIONS ================= */}
      <section className="sec" id="works" style={{ paddingBottom: 40 }}>
        <div className="container">
          <div className="center-head">
            <span className="tag reveal">{isEng ? 'Most viewed' : 'Được xem nhiều nhất'}</span>
            <h2 className="one-line reveal">
              {isEng ? (
                <>
                  Most <span className="colorshift">viewed</span> artworks
                </>
              ) : (
                <>
                  Các tác phẩm được xem <span className="colorshift">nhiều nhất</span>
                </>
              )}
            </h2>
            <p className="center-sub reveal">
              {isEng
                ? 'The most admired works across the marketplace — each piece a story you can’t look away from.'
                : 'Những tác phẩm được ngắm nhìn nhiều nhất trên sàn — mỗi bức là một câu chuyện khiến người xem không nỡ rời mắt.'}
            </p>
          </div>

          <div id="curated">
            <div className="cur-row r1">
              {curatedRow1.map((c, idx) => (
                <Link className="cur reveal" href={`/artworks/${c.id}`} key={c.id}>
                  <div className="im" style={{ height: idx === 0 ? 620 : 430 }}>
                    <img className="fade-img" src={c.thumbnailUrl || c.imageUrl} alt={c.title} loading="lazy" />
                  </div>
                  <div className="cap">
                    <h3>{c.title}</h3>
                    <span className="cat">{c.categoryName || (isEng ? 'Digital Art' : 'Nghệ thuật số')}</span>
                  </div>
                </Link>
              ))}
            </div>
            <div className="cur-row r2">
              {curatedRow2.map((c, idx) => (
                <Link className="cur reveal" href={`/artworks/${c.id}`} key={c.id}>
                  <div className="im" style={{ height: idx === 1 ? 380 : 560 }}>
                    <img className="fade-img" src={c.thumbnailUrl || c.imageUrl} alt={c.title} loading="lazy" />
                  </div>
                  <div className="cap">
                    <h3>{c.title}</h3>
                    <span className="cat">{c.categoryName || (isEng ? 'Digital Art' : 'Nghệ thuật số')}</span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ================= BẢNG XẾP HẠNG LƯỢT XEM ================= */}
      <section className="rank-sec" id="ranking">
        <div className="container">
          <div className="rank-head">
            <div>
              <span className="tag reveal">{isEng ? 'Ranking' : 'Xếp hạng'}</span>
              <h2 className="reveal">{isEng ? 'Most viewed ranking' : 'Bảng xếp hạng lượt xem'}</h2>
              <p className="reveal">
                {isEng ? 'Ranked by total views across the marketplace.' : 'Xếp theo tổng lượt xem trên toàn sàn.'}
              </p>
            </div>
            <Link className="btn outline reveal" href="/explore?sort=views">
              {isEng ? 'Full ranking' : 'Xếp hạng đầy đủ'} <ArrowIcon />
            </Link>
          </div>

          <ol className="rk-list" id="rkList">
            {ranking.map((r, i) => {
              const pct = Math.max(12, Math.round(((r.viewCount ?? 0) / topViews) * 100));
              const imgUrl = r.thumbnailUrl || r.imageUrl;
              return (
                <li
                  key={r.id}
                  className="rk in"
                  onMouseEnter={(e) => setHoverPreview({ src: imgUrl, x: e.clientX, y: e.clientY, visible: true })}
                  onMouseMove={(e) => setHoverPreview({ src: imgUrl, x: e.clientX, y: e.clientY, visible: true })}
                  onMouseLeave={() => setHoverPreview((p) => ({ ...p, visible: false }))}
                >
                  <Link href={`/artworks/${r.id}`}>
                    <span className="no">{String(i + 1).padStart(2, '0')}</span>
                    <span className="th">
                      <img src={imgUrl} alt={r.title} loading="lazy" />
                    </span>
                    <span>
                      <b>{r.title}</b>
                      <small>
                        {r.creatorName || 'Dillustration Creator'} · {r.categoryName || 'Illustration'}
                      </small>
                    </span>
                    <span className="barw">
                      <span className="bar-l">
                        <span>{isEng ? 'views' : 'lượt xem'}</span>
                        <span>{pct}%</span>
                      </span>
                      <span className="bar">
                        <i style={{ ['--w' as string]: `${pct}%` }} />
                      </span>
                    </span>
                    <span className="go">
                      <ArrowIcon />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </div>

        <div
          className={`rk-preview${hoverPreview.visible ? ' on' : ''}`}
          style={{
            left: `${hoverPreview.x + 140}px`,
            top: `${hoverPreview.y}px`,
          }}
        >
          {hoverPreview.src ? <img src={hoverPreview.src} alt="" /> : null}
        </div>
      </section>

      {/* ================= HỌA SĨ TRÊN SÀN ================= */}
      <section className="reviews" id="artists">
        <div className="container">
          <div>
            <span className="tag reveal">{isEng ? 'Featured artists' : 'Họa sĩ trên sàn'}</span>
            <p className="rv-side reveal">
              {isEng
                ? 'Meet the storytellers in color — every profile is verified on the marketplace.'
                : 'Gặp gỡ những người kể chuyện bằng màu — mỗi hồ sơ đều đã được xác thực trên sàn.'}
            </p>
            <Link className="btn outline reveal" href="/creators">
              {isEng ? 'All artists' : 'Tất cả họa sĩ'}
            </Link>
          </div>

          <div>
            <div
              className={`rv-view${artistDragging ? ' drag' : ''}`}
              id="rvView"
              ref={rvViewRef}
              onPointerDown={(e) => {
                rvDragStartRef.current = e.clientX;
                rvDragDxRef.current = 0;
                setArtistDragging(true);
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (rvDragStartRef.current === null) return;
                rvDragDxRef.current = e.clientX - rvDragStartRef.current;
                const view = rvViewRef.current;
                const track = rvTrackRef.current;
                if (!view || !track) return;
                const gap = parseFloat(window.getComputedStyle(track).columnGap) || 72;
                setArtistOffsetPx(-safeArtistIdx * (view.clientWidth + gap) + rvDragDxRef.current * 0.85);
              }}
              onPointerUp={() => {
                if (rvDragStartRef.current === null) return;
                rvDragStartRef.current = null;
                setArtistDragging(false);
                const dx = rvDragDxRef.current;
                if (Math.abs(dx) > 60) {
                  setArtistIndex((i) => (i + (dx < 0 ? 1 : -1) + activeArtistList.length) % activeArtistList.length);
                } else {
                  const view = rvViewRef.current;
                  const track = rvTrackRef.current;
                  const gap = track ? parseFloat(window.getComputedStyle(track).columnGap) || 72 : 72;
                  setArtistOffsetPx(-safeArtistIdx * ((view?.clientWidth || 0) + gap));
                }
              }}
              onPointerCancel={() => {
                rvDragStartRef.current = null;
                setArtistDragging(false);
              }}
              onClickCapture={(e) => {
                if (Math.abs(rvDragDxRef.current) > 5) {
                  e.preventDefault();
                }
              }}
            >
              <div
                className={`rv-track${artistDragging ? ' drag' : ''}`}
                id="rvTrack"
                ref={rvTrackRef}
                style={{
                  transform: `translateX(${artistOffsetPx}px)`,
                }}
              >
                {activeArtistList.map((m, i) => {
                  const tags = (m.specialties || '')
                    .split(/[,·]/)
                    .map((s) => s.trim())
                    .filter(Boolean);
                  return (
                    <article className={`rv-slide${i === safeArtistIdx ? ' on' : ''}`} key={m.id}>
                      <Link className="im" href={`/creators/${m.id}`} draggable={false}>
                        <img
                          src={
                            m.avatarUrl ||
                            heroImages[i % heroImages.length]
                          }
                          alt={m.displayName}
                          draggable={false}
                        />
                      </Link>
                      <div>
                        <div className="rank">
                          {isEng
                            ? `Artist · ${m.ratingAverage > 0 ? `★ ${m.ratingAverage.toFixed(1)}` : 'New talent'} · ${m.followerCount} followers`
                            : `Họa sĩ · ${m.ratingAverage > 0 ? `★ ${m.ratingAverage.toFixed(1)}` : 'Gương mặt mới'} · ${m.followerCount} theo dõi`}
                        </div>
                        <h3>{m.displayName}</h3>
                        <q>
                          {m.headline ||
                            (isEng
                              ? 'Artworks crafted down to every brushstroke, carrying a distinct creative signature on dillustration.'
                              : 'Những tác phẩm được trau chuốt từng đường nét, mang dấu ấn sáng tạo riêng trên dillustration.')}
                        </q>
                        <div className="who">
                          <span className="ava">{initialsOf(m.displayName)}</span>
                          <div>
                            <b>{m.headline || 'Digital Illustrator'}</b>
                            <span>{tags[0] || 'Digital Art'}</span>
                          </div>
                        </div>
                        <div className="chips">
                          {tags.slice(0, 3).map((tag) => (
                            <span key={tag}>{tag}</span>
                          ))}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>

            {activeArtistList.length > 0 && (
              <div className="rv-foot">
                <div className="rv-count">
                  <b>{String(safeArtistIdx + 1).padStart(2, '0')}</b> /{' '}
                  <span>{String(activeArtistList.length).padStart(2, '0')}</span>
                </div>
                <div className="rv-bar">
                  <i style={{ width: `${((safeArtistIdx + 1) / activeArtistList.length) * 100}%` }} />
                </div>
                <div className="arrows">
                  <button
                    type="button"
                    className="circ"
                    aria-label={isEng ? 'Previous artist' : 'Họa sĩ trước'}
                    onClick={() =>
                      setArtistIndex((i) => (i - 1 + activeArtistList.length) % activeArtistList.length)
                    }
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="m15 6-6 6 6 6" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    className="circ"
                    aria-label={isEng ? 'Next artist' : 'Họa sĩ tiếp theo'}
                    onClick={() => setArtistIndex((i) => (i + 1) % activeArtistList.length)}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="m9 6 6 6-6 6" />
                    </svg>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ================= VIDEO ================= */}
      <section className="vsec" id="vsec" ref={vsecRef}>
        <div className="vbox" id="vbox" ref={vboxRef}>
          <video
            ref={videoRef}
            id="vid"
            src="https://v1.pinimg.com/videos/mc/720p/e6/94/dc/e694dce7224962a6883b063b6092e3d4.mp4"
            autoPlay
            muted
            playsInline
            preload="auto"
          />
        </div>
        <div className="vshade" id="vshade" ref={vshadeRef} />
      </section>

      {/* ================= EVENTS (marquee) ================= */}
      <section className="sec" id="events" ref={eventsRef} style={{ paddingBottom: 140 }}>
        <div className="container">
          <div className="center-head">
            <span className="tag reveal">{isEng ? 'Creative arena' : 'Sân chơi sáng tạo'}</span>
            <h2 className="one-line reveal">
              {isEng ? (
                <>
                  Art contests{' '}
                  <span className="glow" id="glowH" ref={glowRef}>
                    now open
                  </span>
                </>
              ) : (
                <>
                  Cuộc thi tranh{' '}
                  <span className="glow" id="glowH" ref={glowRef}>
                    đang mở
                  </span>
                </>
              )}
            </h2>
            <p className="center-sub reveal">
              {isEng
                ? 'Every contest is a theme to dream, draw, and shine together.'
                : 'Mỗi cuộc thi là một chủ đề để cùng mơ, cùng vẽ, cùng tỏa sáng.'}
            </p>
          </div>
        </div>

        <div className="marquee">
          <div className="mtrack" id="evTrack">
            {[...events, ...events].map((e, idx) => {
              const cal = formatCalMonth(e.submissionEndAt, isEng);
              return (
                <Link className="ev" href={`/events/${e.id}`} key={`${e.id}-${idx}`}>
                  <div className="im">
                    <img
                      src={e.bannerUrl || heroImages[idx % heroImages.length]}
                      alt={e.title}
                      loading="lazy"
                    />
                    <div className="cal">
                      <i>{cal.month}</i>
                      <b>{cal.day}</b>
                    </div>
                  </div>
                  <div className="body">
                    <h3>{e.title}</h3>
                    <div className="info">
                      <span>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                          <circle cx="12" cy="12" r="9" />
                          <path d="M12 7v5l3 2" />
                        </svg>
                        {isEng ? `${e.submissionCount ?? 0} entries` : `${e.submissionCount ?? 0} bài dự thi`}
                      </span>
                      <span>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                          <path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12Z" />
                          <circle cx="12" cy="9" r="2.5" />
                        </svg>
                        {isEng
                          ? `Closes ${formatUniformDate(e.submissionEndAt, { fallback: 'TBA' })}`
                          : `Đóng ${formatUniformDate(e.submissionEndAt, { fallback: 'Đang cập nhật' })}`}
                      </span>
                    </div>
                    <span className="btn outline">
                      {isEng ? 'View event' : 'Xem sự kiện'} <ArrowIcon />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* ================= CTA ================= */}
      <section className="cta" id="cta" ref={ctaRef}>
        <div id="floats" ref={floatsRef}>
          {FLOAT_POSITIONS.map((f, i) => (
            <div
              key={i}
              className="float"
              style={{ left: `${f.x}%`, top: `${f.y}%`, width: `${f.w}px`, height: `${f.h}px` }}
            >
              <img src={heroImages[i % heroImages.length]} alt="" loading="lazy" />
            </div>
          ))}
        </div>
        <div className="content">
          <span className="tag reveal">{isEng ? 'An invitation for you' : 'Lời mời dành cho bạn'}</span>
          <h2 className="reveal">
            {isEng ? (
              <>
                Let your art be{' '}
                <span className="found" id="found">
                  <SplitChars text="found" />
                </span>
              </>
            ) : (
              <>
                Để tranh của bạn được{' '}
                <span className="found" id="found">
                  <SplitChars text="tìm thấy" />
                </span>
              </>
            )}
          </h2>
          <p className="cta-sub reveal">
            {isEng
              ? 'Join the dillustration Collective — where your art is hung, admired, and reaches people who truly love art.'
              : 'Gia nhập dillustration Collective — nơi nét vẽ của bạn được treo lên, được ngắm nhìn, và chạm tới những người thật sự yêu tranh.'}
          </p>
          <Link className="btn light reveal" href="/register">
            {isEng ? 'Join the Collective' : 'Tham gia Collective'} <ArrowIcon />
          </Link>
        </div>
      </section>
    </div>
  );
}
