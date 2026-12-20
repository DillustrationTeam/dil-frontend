'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import Image from 'next/image';
import { ShieldCheck, RefreshCw, AlertTriangle, X, EyeOff } from 'lucide-react';
import toast from 'react-hot-toast';
import { apiClient } from '@/lib/api-client';
import { formatUniformDate } from '@/lib/date-utils';
import { ApiResponse } from '@/types/api.types';

/**
 * KHÔNG có ảnh thay thế.
 *
 * Bản cũ thay bằng một ảnh Unsplash khi tác phẩm thiếu ảnh hoặc ảnh lỗi — người
 * xem thấy một bức tranh KHÔNG PHẢI của họa sĩ, kèm badge "Ảnh có dấu chìm bảo vệ".
 * Thiếu ảnh thì phải nói thẳng là thiếu, không mượn ảnh của người khác.
 */
const NO_IMAGE = '';

const API_ORIGIN = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5075/api/v1').trim().replace(/\/api\/v1\/?$/, '');

interface ViewReceipt {
  receiptId: string;
  receiptToken: string;
  watermarkedImageUrl: string;
  displayTitle: string;
  creatorName: string;
  createdAt: string;
  overlayMaskText: string;
}

interface ProtectedArtworkViewerProps {
  artworkId: string;
  fallbackImageUrl?: string | null;
  alt: string;
  className?: string;
  fitMode?: 'cover' | 'contain';
  onOpenLightbox?: () => void;
  skipViewSession?: boolean;
  showWatermarkBadge?: boolean;
  /** Chữ watermark chìm (mờ, rải chéo) vẽ đè lên ảnh; bỏ trống = chỉ có thuỷ vân vô hình. */
  overlayWatermark?: string | null;
}

export function ProtectedArtworkViewer({
  artworkId,
  fallbackImageUrl,
  alt,
  className = '',
  fitMode = 'cover',
  onOpenLightbox,
  skipViewSession = false,
  showWatermarkBadge = true,
  overlayWatermark = null,
}: ProtectedArtworkViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);
  const lastSecurityReportRef = useRef<Record<string, number>>({});

  const [receipt, setReceipt] = useState<ViewReceipt | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [imageLoading, setImageLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [copyWarning, setCopyWarning] = useState<boolean>(false);
  const [warningText, setWarningText] = useState(
    'Tác phẩm được bảo vệ bản quyền số. Không thể tải hoặc sao chép trực tiếp.',
  );
  const attemptCountRef = useRef(0);
  const [screenshotBlocked, setScreenshotBlocked] = useState<boolean>(false);

  // 1. Tạo phiên xem bảo mật & nhận Biên lai số từ Backend API (hoặc dùng bảo vệ cục bộ cho WIP Workroom)
  useEffect(() => {
    // Ảnh dự phòng duy nhất được phép: chính ảnh của tác phẩm này.
    const validFallback = fallbackImageUrl || NO_IMAGE;

    let isMounted = true;
    if (skipViewSession) {
      Promise.resolve().then(() => {
        if (!isMounted) return;
        setReceipt({
          receiptId: 'workroom-session',
          receiptToken: `WIP-${artworkId.replace(/-/g, "").slice(0, 12).toUpperCase()}`,
          watermarkedImageUrl: validFallback,
          displayTitle: alt,
          creatorName: 'DIL Workroom',
          createdAt: new Date().toISOString(),
          overlayMaskText: `DIL Workroom • WIP-${artworkId.slice(0, 8).toUpperCase()} • ${formatUniformDate(new Date())}`,
        });
        setLoading(false);
      });
      return () => {
        isMounted = false;
      };
    }

    const fetchSession = async () => {
      try {
        setLoading(true);
        setError(null);
        const res = await apiClient.post<ApiResponse<ViewReceipt>>(
          `/artworks/${artworkId}/view-session`,
          {}
        );

        if (isMounted && res.data?.data) {
          setReceipt(res.data.data);
        }
      } catch (err: unknown) {
        const axiosLike = err as { response?: { status?: number; data?: { error?: { title?: string } } } };
        if (axiosLike?.response?.status === 403) {
          if (isMounted) {
            setReceipt(null);
            setError(
              axiosLike.response.data?.error?.title ||
                'Bạn tạm thời bị hạn chế quyền xem tác phẩm bảo vệ do vi phạm bảo mật.',
            );
          }
          return;
        }
        console.warn('Không thể kết nối lấy view-session, sử dụng fallback bảo vệ cục bộ:', err);
        if (isMounted) {
          setReceipt({
            receiptId: 'local-session',
            receiptToken: `WR-${artworkId.replace(/-/g, "").slice(0, 12).toUpperCase()}`,
            watermarkedImageUrl: validFallback,
            displayTitle: alt,
            creatorName: '',
            createdAt: new Date().toISOString(),
            overlayMaskText: `DIL Protected • WR-${artworkId.slice(0, 8).toUpperCase()} • ${formatUniformDate(new Date())}`,
          });
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchSession();
    return () => {
      isMounted = false;
    };
  }, [artworkId, fallbackImageUrl, alt, skipViewSession]);

  // Không nạp ảnh fallback sạch trong lúc đang chờ /view-session để tránh:
  // (1) hiện ảnh chưa có watermark rồi mới nhảy sang ảnh có watermark, và
  // (2) gửi thêm request ảnh chưa watermark trong Network Tab.
  const awaitingSession = !skipViewSession && loading && !receipt && !error;
  const rawUrl = receipt?.watermarkedImageUrl || (awaitingSession ? '' : fallbackImageUrl);
  const isFallbackGif = Boolean(fallbackImageUrl && /\.gif(\?|#|$)/i.test(fallbackImageUrl));
  const isRawGif = Boolean(rawUrl && /\.gif(\?|#|$)/i.test(rawUrl));
  const isAnimatedGif = isRawGif || isFallbackGif;

  const effectiveUrl = React.useMemo(() => {
    if (awaitingSession) {
      return NO_IMAGE;
    }
    if (isFallbackGif && !isRawGif && fallbackImageUrl) {
      return fallbackImageUrl;
    }
    if (!rawUrl) {
      return NO_IMAGE;
    }
    if (rawUrl.startsWith('/api/v1/')) {
      return `${API_ORIGIN}${rawUrl}`;
    }
    return rawUrl;
  }, [awaitingSession, rawUrl, fallbackImageUrl, isFallbackGif, isRawGif]);

  // 2. Hàm vẽ ảnh SẠCH 100% với mắt thường + Nhúng thuỷ vân VÔ HÌNH cấp độ vi mô (Micro-Steganography)
  const paintCanvas = useCallback(
    (img: HTMLImageElement) => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container || !img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) return;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const containerW = container.clientWidth || 720;
      const containerH = container.clientHeight || 640;

      // Sử dụng devicePixelRatio để ảnh sắc nét tuyệt đối trên màn hình Retina/HiDPI
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = containerW * dpr;
      canvas.height = containerH * dpr;

      ctx.save();
      ctx.scale(dpr, dpr);

      const imgRatio = img.naturalWidth / (img.naturalHeight || 1);
      const containerRatio = containerW / (containerH || 1);

      let drawW = containerW;
      let drawH = containerH;
      let offsetX = 0;
      let offsetY = 0;

      if (fitMode === 'contain') {
        if (imgRatio > containerRatio) {
          drawW = containerW;
          drawH = containerW / imgRatio;
          offsetY = (containerH - drawH) / 2;
        } else {
          drawH = containerH;
          drawW = containerH * imgRatio;
          offsetX = (containerW - drawW) / 2;
        }
      } else {
        if (imgRatio > containerRatio) {
          drawH = containerH;
          drawW = containerH * imgRatio;
          offsetX = (containerW - drawW) / 2;
        } else {
          drawW = containerW;
          drawH = containerW / imgRatio;
          offsetY = (containerH - drawH) / 2;
        }
      }

      ctx.clearRect(0, 0, containerW, containerH);

      // Với ảnh tĩnh (PNG/JPG/WebP tĩnh), vẽ trực tiếp lên Canvas.
      // Với ảnh động GIF, thẻ <img> bên dưới đảm nhiệm phát chuyển động mượt mà,
      // còn Canvas chỉ phủ lớp thuỷ vân vi mô trong suốt phía trên để không làm đứng hình GIF.
      if (!isAnimatedGif) {
        try {
          ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
        } catch {
          ctx.restore();
          setError('Không thể hiển thị ảnh tác phẩm.');
          return;
        }
      }

      ctx.save();
      ctx.beginPath();
      ctx.rect(offsetX, offsetY, drawW, drawH);
      ctx.clip();

      // Nhúng Thuỷ vân VÔ HÌNH (Micro-Steganography, alpha = 0.008 ~ lệch chỉ 2/255 đơn vị RGB):
      // Mắt người hoàn toàn KHÔNG THỂ nhìn thấy (tranh sạch 100% nguyên bản),
      // nhưng khi đưa ảnh chụp màn hình vào bộ lọc khuếch đại tương phản (Equalize/Levels) sẽ hiện rõ mã biên lai!
      const overlayText =
        receipt?.overlayMaskText ||
        `DIL • ${receipt?.receiptToken || 'PROTECTED'} • ${formatUniformDate(new Date())}`;

      ctx.save();
      ctx.rotate((-22 * Math.PI) / 180);
      ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
      ctx.fillStyle = 'rgba(128, 128, 255, 0.008)'; // Vô hình với mắt người (0.8% alpha trên kênh Blue)

      const stepX = 280;
      const stepY = 110;
      for (let y = -containerH; y < containerH * 2; y += stepY) {
        for (let x = -containerW; x < containerW * 2; x += stepX) {
          ctx.fillText(overlayText, x, y);
        }
      }
      ctx.restore();

      // Watermark CHÌM (nhìn thấy nhưng mờ): chữ rải chéo lặp lại, chỉ vẽ trong vùng ảnh
      // (đã clip theo drawW/drawH) nên chế độ contain không bị lem ra nền. Chỉ bật khi
      // màn hình truyền `overlayWatermark` (trang đấu giá), màn hình khác giữ tranh sạch.
      const faintLabel = overlayWatermark?.trim();
      if (faintLabel) {
        const diag = Math.hypot(drawW, drawH);
        const maxSide = Math.max(drawW, drawH);
        // Watermark trang đấu giá: chữ to & rõ hơn hẳn để khó cắt/che khi chụp màn hình.
        let fontSize = Math.max(16, Math.round(Math.min(drawW, drawH) / 14));
        ctx.save();
        ctx.translate(offsetX + drawW / 2, offsetY + drawH / 2);
        ctx.rotate((-24 * Math.PI) / 180);
        ctx.font = `700 ${fontSize}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        // Chuỗi watermark dài (tên tác giả + chủ sở hữu) thì thu nhỏ cỡ chữ để vẫn nằm gọn trong ảnh.
        const widthAtBase = ctx.measureText(faintLabel).width;
        if (widthAtBase > maxSide * 0.8) {
          fontSize = Math.max(12, Math.floor((fontSize * maxSide * 0.8) / widthAtBase));
          ctx.font = `700 ${fontSize}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
        }
        const labelWidth = ctx.measureText(faintLabel).width || fontSize * 8;
        const gapX = labelWidth + fontSize * 3;
        const gapY = fontSize * 4.2;
        // Bóng tối mờ để chữ vẫn đọc được trên cả nền sáng lẫn nền tối.
        ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
        ctx.shadowBlur = Math.max(1, fontSize * 0.25);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
        let row = 0;
        for (let y = -diag; y <= diag; y += gapY, row++) {
          const shift = row % 2 === 0 ? 0 : gapX / 2;
          for (let x = -diag - shift; x <= diag + gapX; x += gapX) {
            ctx.fillText(faintLabel, x, y);
          }
        }
        ctx.restore();
      }

      ctx.restore();
      ctx.restore();
    },
    [receipt, fitMode, isAnimatedGif, overlayWatermark]
  );

  // 3. Nạp ảnh
  useEffect(() => {
    let isCancelled = false;
    let retriedWithoutCors = false;

    if (!effectiveUrl) {
      loadedImageRef.current = null;
      if (!awaitingSession) {
        setImageLoading(false);
        setLoading(false);
        setError('');
      }
      return;
    }

    setImageLoading(true);
    const img = new window.Image();
    if (effectiveUrl.startsWith(API_ORIGIN)) {
      img.crossOrigin = 'anonymous';
    }

    const handleImageLoaded = (loadedImg: HTMLImageElement) => {
      if (isCancelled) return;
      setImageLoading(false);
      if (loadedImg.naturalWidth <= 0 || loadedImg.naturalHeight <= 0) {
        setError('Không tải được ảnh tác phẩm.');
        return;
      }
      loadedImageRef.current = loadedImg;
      setError(null);
      paintCanvas(loadedImg);
    };

    img.onload = () => handleImageLoaded(img);

    // Ảnh lỗi thì báo lỗi — KHÔNG thay bằng ảnh mẫu của người khác.
    img.onerror = () => {
      if (isCancelled) return;
      if (img.crossOrigin && !retriedWithoutCors) {
        retriedWithoutCors = true;
        const retryImg = new window.Image();
        retryImg.onload = () => handleImageLoaded(retryImg);
        retryImg.onerror = () => {
          if (isCancelled) return;
          setImageLoading(false);
          setError('Không tải được ảnh tác phẩm.');
        };
        retryImg.src = effectiveUrl;
        return;
      }
      setImageLoading(false);
      setError('Không tải được ảnh tác phẩm.');
    };

    img.src = effectiveUrl;

    return () => {
      isCancelled = true;
    };
  }, [effectiveUrl, awaitingSession, paintCanvas]);

  // Vẽ lại khi thay đổi kích thước khung nhìn
  useEffect(() => {
    const handleResize = () => {
      if (loadedImageRef.current) {
        paintCanvas(loadedImageRef.current);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [paintCanvas]);

  // 4. Chặn hành vi sao chép & BẪY PHẢN XẠ CHỐNG CHỤP MÀN HÌNH (Reactive Anti-Screenshot)
  const triggerWarning = useCallback((customMsg?: string) => {
    if (customMsg) setWarningText(customMsg);
    setCopyWarning(true);
    setTimeout(() => setCopyWarning(false), 4500);
  }, []);

  const reportSecurityEvent = useCallback(
    (
      eventType:
        | 'print_screen'
        | 'snipping_shortcut'
        | 'context_menu'
        | 'save_or_inspect'
        | 'window_blur'
        | 'drag_attempt',
      details?: string,
    ) => {
      if (!artworkId) return;
      const now = Date.now();
      const prev = lastSecurityReportRef.current[eventType] ?? 0;
      if (now - prev < 4000) return;
      lastSecurityReportRef.current[eventType] = now;

      attemptCountRef.current += 1;
      const attempt = attemptCountRef.current;
      const localMsg =
        attempt === 1
          ? 'Cảnh báo lần 1: Hành vi chụp/lưu tác phẩm đã bị chặn và đang được ghi nhận.'
          : attempt === 2
            ? 'Cảnh báo lần 2: Tái phạm có thể bị trừ điểm uy tín và hạn chế quyền xem tranh!'
            : `Cảnh báo lần ${attempt}: Vui lòng dừng thao tác chụp/lưu tác phẩm để tránh bị đình chỉ tài khoản!`;

      triggerWarning(localMsg);

      void apiClient
        .post<
          ApiResponse<{
            trustScore?: {
              warningMessage?: string | null;
              autoPenaltyAction?: string | null;
            } | null;
            guestRestriction?: {
              violationCount: number;
              blocked: boolean;
              warningMessage?: string | null;
            } | null;
          }>
        >(`/artworks/${artworkId}/security-events`, {
          eventType,
          receiptToken: receipt?.receiptToken ?? null,
          source: skipViewSession ? 'workroom_wip' : 'marketplace',
          details: details ?? null,
        })
        .then((res) => {
          const ts = res.data?.data?.trustScore;
          const guest = res.data?.data?.guestRestriction;
          const serverMsg = ts?.warningMessage || guest?.warningMessage;
          if (serverMsg) {
            triggerWarning(serverMsg);
            toast.error(serverMsg, { duration: 5000 });
          } else {
            toast.error(localMsg, { duration: 4000 });
          }

          if (
            guest?.blocked ||
            ts?.autoPenaltyAction === 'RestrictView' ||
            ts?.autoPenaltyAction === 'AutoSuspend7Days'
          ) {
            setReceipt(null);
            setError(
              serverMsg ||
                'Quyền xem tác phẩm đã bị tạm khóa do vi phạm bảo mật nhiều lần.',
            );
          }
        })
        .catch(() => {
          toast.error(localMsg, { duration: 4000 });
        });
    },
    [artworkId, receipt?.receiptToken, skipViewSession, triggerWarning],
  );

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const lockTemporarily = (ms = 2500) => {
      setScreenshotBlocked(true);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setScreenshotBlocked(false), ms);
    };

    const onWindowBlur = () => {
      setScreenshotBlocked(true);
    };
    const onWindowFocus = () => setScreenshotBlocked(false);
    const onVisibilityChange = () => {
      setScreenshotBlocked(document.hidden);
    };
    const clearClipboard = () => {
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText('').catch(() => undefined);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const isPrintScreen = e.key === 'PrintScreen' || e.code === 'PrintScreen';
      const isSnipShortcut = (e.ctrlKey || e.metaKey) && e.shiftKey && ['s', '3', '4', '5'].includes(key);
      const isSaveOrInspect = ((e.ctrlKey || e.metaKey) && ['p', 's', 'u'].includes(key)) || e.key === 'F12';
      if (isPrintScreen || isSnipShortcut || isSaveOrInspect) {
        e.preventDefault();
        lockTemporarily(3000);
        triggerWarning();
        if (isPrintScreen) {
          clearClipboard();
          reportSecurityEvent('print_screen', 'Nhấn phím PrintScreen');
        } else if (isSnipShortcut) {
          reportSecurityEvent('snipping_shortcut', `Tổ hợp phím chụp màn hình (${e.key})`);
        } else {
          reportSecurityEvent('save_or_inspect', `Phím tắt lưu/kiểm tra (${e.key})`);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'PrintScreen' || e.code === 'PrintScreen') {
        lockTemporarily(3000);
        triggerWarning();
        clearClipboard();
        reportSecurityEvent('print_screen', 'Nhả phím PrintScreen');
      }
    };

    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('focus', onWindowFocus);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('focus', onWindowFocus);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [triggerWarning, reportSecurityEvent]);

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    triggerWarning();
    reportSecurityEvent('context_menu', 'Chuột phải vào vùng tác phẩm');
  };

  const handleDragStart = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    reportSecurityEvent('drag_attempt', 'Kéo thả ảnh tác phẩm');
  };


  return (
    <div
      ref={containerRef}
      onContextMenu={handleContextMenu}
      onDragStart={handleDragStart}
      className={`relative h-full w-full select-none overflow-hidden bg-[#FFFCF6] ${className}`}
      style={{ userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}
    >
      {/* Nếu là ảnh động GIF, hiển thị lớp <img> khóa tương tác nằm dưới Canvas thuỷ vân & Kính chắn để giữ nguyên chuyển động */}
      {isAnimatedGif && (
        <Image
          src={effectiveUrl}
          alt=""
          fill
          unoptimized
          draggable={false}
          className={`pointer-events-none z-0 h-full w-full select-none ${
            fitMode === 'contain' ? 'object-contain' : 'object-cover'
          }`}
        />
      )}

      {/* Canvas hiển thị tranh SẠCH 100% (chỉ chứa thuỷ vân vi mô vô hình):
          Đặt pointer-events-none để trình duyệt và extension (AI Image Tools) KHÔNG thể chạm vào */}
      <canvas
        ref={canvasRef}
        className={`pointer-events-none relative z-[5] block h-full w-full ${
          screenshotBlocked ? 'blur-2xl brightness-50 scale-105' : 'transition-all duration-150'
        }`}
      />

      {/* LỚP KÍNH CHẮN BẢO VỆ VÔ HÌNH (Glass Shield Overlay):
          Che phủ 100% bề mặt phía trên Canvas. Chuột phải chỉ chạm vào <div> rỗng nên KHÔNG thể lưu ảnh */}
      <div
        onClick={() => {
          if (onOpenLightbox) onOpenLightbox();
        }}
        onContextMenu={handleContextMenu}
        onDragStart={handleDragStart}
        className={`absolute inset-0 z-10 bg-transparent ${onOpenLightbox ? 'cursor-zoom-in' : 'cursor-default'}`}
        aria-label={alt}
      />


      {/* Badge bảo vệ: chỉ hiện khi THẬT SỰ có ảnh để bảo vệ */}
      {showWatermarkBadge && effectiveUrl && !error ? (
        <div className="pointer-events-none absolute bottom-4 left-4 z-20 inline-flex items-center gap-2 rounded-full bg-[#FFFCF6]/80 px-3.5 py-1.5 text-xs text-[#241F1A] backdrop-blur-md border border-[#221E1A]/10 shadow-lg">
          <ShieldCheck className="h-3.5 w-3.5 text-[#B24A26] shrink-0" />
          <span>Ảnh có dấu chìm bảo vệ</span>
        </div>
      ) : null}

      {/* Cảnh báo khi người dùng cố tình chuột phải hoặc nhấn phím tắt sao chép */}
      {copyWarning && (
        <div className="pointer-events-none absolute inset-x-4 top-14 z-50 flex items-center justify-center animate-fade-in">
          <div className="flex items-center gap-2 rounded-xl bg-[#A8321C]/20 border border-[#A8321C]/40 px-4 py-2.5 text-xs font-medium text-[#A8321C] shadow-2xl backdrop-blur-md">
            <AlertTriangle className="h-4 w-4 text-[#A8321C] shrink-0" />
            <span>{warningText}</span>
          </div>
        </div>
      )}

      {/* Lớp phủ phản xạ chống chụp màn hình khi mất focus / chuyển tab / nhấn PrintScreen */}
      {screenshotBlocked && effectiveUrl && !error && (
        <div
          onClick={() => setScreenshotBlocked(false)}
          className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-2 bg-[#241F1A]/90 text-[#F7F2E9] backdrop-blur-2xl p-4 text-center cursor-pointer select-none"
        >
          <EyeOff className="h-7 w-7 text-[#F0E7D8]" />
          <p className="text-xs font-semibold">Đã kích hoạt lớp phủ chống chụp màn hình</p>
          <p className="text-[11px] text-[#F0E7D8]/75">Chạm vào màn chắn hoặc quay lại cửa sổ để tiếp tục xem tác phẩm.</p>
        </div>
      )}

      {/* Trạng thái đang tải */}
      {(loading || imageLoading) && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#FFFCF6]/70 backdrop-blur-sm text-[#6E6459] gap-2">
          <RefreshCw className="h-6 w-6 animate-spin text-[#B24A26]" />
          <span className="text-xs">Đang khởi tạo biên lai thuỷ vân ẩn...</span>
        </div>
      )}

      {/* Trạng thái lỗi */}
      {error && !loading && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-2 bg-[#FFFCF6]/95 p-4 text-center text-[#6E6459]">
          <AlertTriangle className="h-8 w-8 text-[#8A6A1F]" />
          <p className="text-sm font-medium">{error}</p>
          <p className="text-xs">Hệ thống không thay bằng ảnh khác, để bạn không xem nhầm tác phẩm.</p>
        </div>
      )}

      {/* Không có ảnh: nói thẳng, không mượn ảnh mẫu */}
      {!effectiveUrl && !loading ? (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-[#F0E7D8] p-4 text-center text-[#6E6459]">
          <ShieldCheck className="h-8 w-8 text-[#746A5F]" aria-hidden />
          <p className="text-sm font-medium text-[#241F1A]">Tác phẩm chưa có ảnh gốc</p>
          <p className="text-xs">Họa sĩ chưa tải tệp lên, nên không có gì để hiển thị.</p>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Modal phóng to toàn màn hình có bảo vệ thuỷ vân ẩn & kính chắn chống lưu ảnh.
 */
export function ProtectedArtworkLightbox({
  artworkId,
  imageUrl,
  alt,
  onClose,
  overlayWatermark,
  showWatermarkBadge = true,
}: {
  artworkId: string;
  imageUrl?: string | null;
  alt: string;
  onClose: () => void;
  overlayWatermark?: string | null;
  showWatermarkBadge?: boolean;
}) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#F0E7D8]/92 p-4 sm:p-8 backdrop-blur-md select-none"
      onClick={onClose}
      onContextMenu={(e) => e.preventDefault()}
      role="dialog"
      aria-modal="true"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Đóng"
        className="absolute right-5 top-5 z-[110] flex h-11 w-11 items-center justify-center rounded-full bg-[#F0E7D8] text-[#241F1A] transition hover:bg-[#F0E7D8] border border-[#221E1A]/10"
      >
        <X className="h-5 w-5" />
      </button>

      <div
        className="relative h-[86vh] w-full max-w-5xl overflow-hidden rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onContextMenu={(e) => e.preventDefault()}
      >
        <ProtectedArtworkViewer
          artworkId={artworkId}
          fallbackImageUrl={imageUrl}
          alt={alt}
          fitMode="contain"
          className="h-full w-full"
          overlayWatermark={overlayWatermark}
          showWatermarkBadge={showWatermarkBadge}
        />
      </div>
    </div>
  );
}
