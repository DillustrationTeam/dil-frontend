'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

const SPRING = 'cubic-bezier(.16,1,.3,1)';

/** Khớp với khai báo `.artora-public .reveal` trong artora-public.css. */
const REVEAL_FRAMES: Keyframe[] = [
  { opacity: 0, transform: 'translateY(50px)', filter: 'blur(6px)' },
  { opacity: 1, transform: 'none', filter: 'blur(0px)' },
];

/** Khớp với `.artora-public .fade-img:not(.in)`. */
const FADE_FRAMES: Keyframe[] = [
  { opacity: 0, transform: 'scale(1.12)' },
  { opacity: 1, transform: 'none' },
];

/**
 * Cho các phần tử `.reveal` / `.fade-img` trong `.artora-public` hiện dần khi
 * vào khung nhìn (hoặc hiện ngay nếu đã ở trong khung nhìn).
 *
 * VÌ SAO dùng Web Animations API thay vì `classList.add('in')`:
 * React sở hữu `class` và các attribute của node do nó render. Trang công khai
 * được SSR stream theo từng Suspense boundary (root `loading.tsx`, loading của
 * nhóm route), nên effect của layout (component này) chạy TRƯỚC khi boundary
 * của trang hydrate xong. Thêm class `in` (hoặc một attribute lạ) vào node lúc
 * đó làm DOM lệch với props React render ⇒ React báo
 * "A tree hydrated but some attributes of the server rendered HTML didn't match
 * the client properties".
 * `element.animate(...)` chỉ tạo một Animation gắn vào node, không sửa class,
 * attribute hay inline style mà React đang quản lý — hết cảnh báo hydration,
 * hiệu ứng nhìn thấy giữ nguyên.
 */
export function ArtoraRevealObserver() {
  const pathname = usePathname();

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const seen = new WeakSet<Element>();

    const reveal = (el: Element) => {
      if (seen.has(el)) return;
      seen.add(el);
      if (reducedMotion) return; // CSS đã bật opacity:1!important cho reduced motion
      const node = el as HTMLElement;
      if (typeof node.animate !== 'function') return;
      const isFade = el.classList.contains('fade-img');
      node.animate(isFade ? FADE_FRAMES : REVEAL_FRAMES, {
        duration: isFade ? 1400 : 1300,
        easing: SPRING,
        fill: 'both',
      });
    };

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            reveal(entry.target);
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.01, rootMargin: '0px 0px 40px 0px' },
    );

    const scan = () => {
      const pending = document.querySelectorAll(
        '.artora-public .reveal:not(.in), .artora-public .fade-img:not(.in)',
      );
      pending.forEach((el) => {
        if (seen.has(el)) return;
        const rect = el.getBoundingClientRect();
        if (rect.top < window.innerHeight * 0.98 && rect.bottom > 0) {
          reveal(el);
          io.unobserve(el);
        } else {
          io.observe(el);
        }
      });
    };

    scan();

    let raf = 0;
    const mo = new MutationObserver(() => {
      scan();
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(scan);
    });

    mo.observe(document.body, { childList: true, subtree: true });

    return () => {
      if (raf) cancelAnimationFrame(raf);
      io.disconnect();
      mo.disconnect();
    };
  }, [pathname]);

  return null;
}