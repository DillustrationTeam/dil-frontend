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
    const els = Array.from(document.querySelectorAll('.artora-public .reveal, .artora-public .fade-img'));
    if (!els.length) return;

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('in');
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -30px 0px' }
    );

    for (const el of els) {
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.95) {
        el.classList.add('in');
      } else {
        io.observe(el);
      }
    }

    // Re-scan dynamically rendered elements (e.g. after async API fetch)
    const mo = new MutationObserver(() => {
      const added = document.querySelectorAll('.artora-public .reveal:not(.in), .artora-public .fade-img:not(.in)');
      added.forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.top < window.innerHeight * 0.95) {
          el.classList.add('in');
        } else {
          io.observe(el);
        }
      });
    });

    mo.observe(document.body, { childList: true, subtree: true });

    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, [pathname]);

  return null;
}
