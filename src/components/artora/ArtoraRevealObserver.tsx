'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Observes `.reveal` and `.fade-img` elements inside `.artora-public`
 * and adds `.in` when they enter the viewport (or immediately if above fold).
 */
export function ArtoraRevealObserver() {
  const pathname = usePathname();

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('in');
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.01, rootMargin: '0px 0px 40px 0px' },
    );

    const scan = () => {
      const pending = document.querySelectorAll('.artora-public .reveal:not(.in), .artora-public .fade-img:not(.in)');
      pending.forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.top < window.innerHeight * 0.98 && rect.bottom > 0) {
          el.classList.add('in');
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
