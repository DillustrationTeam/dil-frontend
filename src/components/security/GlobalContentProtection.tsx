'use client';

import { useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import { useLanguage } from '@/context/language-context';

export function GlobalContentProtection() {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const isVieRef = useRef(isVie);
  useEffect(() => {
    isVieRef.current = isVie;
  }, [isVie]);
  const lastWarnAtRef = useRef(0);

  useEffect(() => {
    let shieldTimer: ReturnType<typeof setTimeout> | null = null;

    const styleEl = document.createElement('style');
    styleEl.textContent = `
      html.dil-privacy-blur img,
      html.dil-privacy-blur canvas {
        filter: blur(24px) !important;
        transition: filter 0.08s ease !important;
      }
    `;
    document.head.appendChild(styleEl);

    const activatePrivacyShield = (ms = 2500) => {
      document.documentElement.classList.add('dil-privacy-blur');
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText('').catch(() => undefined);
      }
      if (shieldTimer) clearTimeout(shieldTimer);
      shieldTimer = setTimeout(() => {
        document.documentElement.classList.remove('dil-privacy-blur');
      }, ms);
    };

    const warn = (message: string) => {
      const now = Date.now();
      if (now - lastWarnAtRef.current < 3000) return;
      lastWarnAtRef.current = now;
      toast.error(message, { duration: 3000 });
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const key = (e.key || '').toLowerCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;

      const isPrintScreen = e.key === 'PrintScreen' || e.keyCode === 44;
      const isSnippingShortcut =
        (e.metaKey && e.shiftKey && ['s', '3', '4', '5'].includes(key)) ||
        (e.ctrlKey && e.shiftKey && key === 's');

      if (isPrintScreen || isSnippingShortcut) {
        e.preventDefault();
        activatePrivacyShield(2500);
        warn(
          isVieRef.current
            ? 'Thao tác chụp màn hình đã bị chặn và làm mờ ảnh để bảo vệ bản quyền tác phẩm.'
            : 'Screenshot shortcut blocked: artwork has been blurred to protect copyright.'
        );
        return;
      }

      const isF12 = e.key === 'F12' || e.keyCode === 123;
      const isDevToolsShortcut =
        ctrlOrMeta && e.shiftKey && ['i', 'j', 'c', 'k'].includes(key);
      const isMacDevToolsShortcut =
        e.metaKey && e.altKey && ['i', 'j', 'c', 'u'].includes(key);
      const isSaveOrSourceOrPrint =
        ctrlOrMeta && ['s', 'u', 'p'].includes(key);

      if (isF12 || isDevToolsShortcut || isMacDevToolsShortcut || isSaveOrSourceOrPrint) {
        e.preventDefault();
        warn(
          isVieRef.current
            ? 'Thao tác kiểm tra mã nguồn, mở Console (F12) hoặc lưu trang đã bị chặn để bảo vệ bản quyền tác phẩm.'
            : 'Inspecting source, opening DevTools (F12), or saving this page is blocked to protect copyright.'
        );
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'PrintScreen' || e.keyCode === 44) {
        activatePrivacyShield(2500);
        warn(
          isVieRef.current
            ? 'Phát hiện phím chụp màn hình: ảnh đã được làm mờ tạm thời và xóa bộ nhớ tạm.'
            : 'Screenshot key detected: artwork temporarily blurred and clipboard cleared.'
        );
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      const isEditable = Boolean(
        target.closest('input, textarea, [contenteditable="true"]'),
      );
      if (isEditable) return;

      const isMedia = Boolean(
        target.closest('img, canvas, video, svg.protected-media, [data-protected-media]'),
      );
      if (isMedia) {
        e.preventDefault();
        warn(
          isVieRef.current
            ? 'Không thể chuột phải để sao chép hoặc lưu trực tiếp tác phẩm.'
            : 'Right-click is disabled to prevent copying or saving artworks directly.'
        );
      }
    };

    const onDragStart = (e: DragEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('img, canvas')) {
        e.preventDefault();
      }
    };

    window.addEventListener('keydown', onKeyDown, { capture: true });
    window.addEventListener('keyup', onKeyUp, { capture: true });
    window.addEventListener('contextmenu', onContextMenu, { capture: true });
    window.addEventListener('dragstart', onDragStart, { capture: true });

    return () => {
      if (shieldTimer) clearTimeout(shieldTimer);
      document.documentElement.classList.remove('dil-privacy-blur');
      styleEl.remove();
      window.removeEventListener('keydown', onKeyDown, { capture: true });
      window.removeEventListener('keyup', onKeyUp, { capture: true });
      window.removeEventListener('contextmenu', onContextMenu, { capture: true });
      window.removeEventListener('dragstart', onDragStart, { capture: true });
    };
  }, []);

  return null;
}
