'use client';

import React, { useEffect, useState, useRef, useCallback } from 'react';
import Link from 'next/link';
import {
  Upload,
  Search,
  ShieldCheck,
  ShieldAlert,
  FileArchive,
  Image as ImageIcon,
  FileCode2,
  Loader2,
  Copy,
  Check,
  History,
  Eye,
  Download,
  RefreshCw,
  FlaskConical,
  ExternalLink,
  X,
  LogIn,
  Fingerprint,
  HelpCircle,
} from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { ApiResponse } from '@/types/api.types';
import { useAuthStore } from '@/store/use-auth-store';
import { useLanguage } from '@/context/language-context';
import { formatUniformDateTime } from '@/lib/date-utils';
import { StatusBadge } from '@/features/admin/components/shared/status-badge';
import { ChevronLeftIcon, ChevronRightIcon } from '@/features/admin/components/shared/admin-icons';

const RECEIPT_PAGE_SIZE = 5;

const API_ORIGIN = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5075/api/v1').trim().replace(/\/api\/v1\/?$/, '');

interface ForensicTraceMatch {
  receiptId: string;
  receiptToken: string;
  numericPayload: number | null;
  artworkId: string | null;
  artworkTitle: string;
  creatorName: string;
  viewerUserId: string | null;
  viewerEmail: string | null;
  viewerName: string | null;
  ipAddress: string;
  userAgent: string | null;
  viewedAt: string;
  status: string;
  commissionId?: string | null;
  milestoneId?: string | null;
  watermarkType?: string | null;
  fileName?: string | null;
  fileSha256?: string | null;
}

interface SecurityEventItem {
  id: string;
  artworkId?: string | null;
  targetId: string;
  artworkTitle?: string | null;
  receiptToken?: string | null;
  userId?: string | null;
  userEmail?: string | null;
  userName?: string | null;
  eventType: string;
  source: string;
  ipAddress: string;
  userAgent?: string | null;
  details?: string | null;
  createdAt: string;
  penaltyDelta?: number;
  userTrustScore?: number | null;
  userTrustTier?: string | null;
  userTrustTierLabel?: string | null;
}

function getSecurityEventLabel(eventType: string, isVie: boolean): { label: string; badgeClass: string } {
  switch (eventType) {
    case 'print_screen':
      return {
        label: isVie ? 'Phím PrintScreen' : 'PrintScreen Key',
        badgeClass: 'border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]',
      };
    case 'snipping_shortcut':
      return {
        label: isVie ? 'Phím tắt chụp màn hình' : 'Snipping Shortcut',
        badgeClass: 'border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]',
      };
    case 'save_or_inspect':
      return {
        label: isVie ? 'Lưu / DevTools' : 'Save / DevTools',
        badgeClass: 'border-[#FEC84B] bg-[#FFFAEB] text-[#B54708]',
      };
    case 'context_menu':
      return {
        label: isVie ? 'Chuột phải lưu ảnh' : 'Context Menu',
        badgeClass: 'border-[#FEC84B] bg-[#FFFAEB] text-[#B54708]',
      };
    case 'window_blur':
      return {
        label: isVie ? 'Mất focus khi xem tranh' : 'Window Blur',
        badgeClass: 'border-[#E7E9EE] bg-[#F5F6F8] text-[#475467]',
      };
    default:
      return {
        label: eventType,
        badgeClass: 'border-[#E7E9EE] bg-[#F5F6F8] text-[#475467]',
      };
  }
}

interface DecodeResponse {
  found: boolean;
  matchMethod: string;
  extractedPayload?: string | null;
  numericPayload?: number | null;
  fileSha256: string;
  totalMatches: number;
  message?: string;
  matches: ForensicTraceMatch[];
}

function getWatermarkTypeInfo(type: string | null | undefined, isVie: boolean) {
  switch (type) {
    case 'DwtPublish':
      return {
        label: isVie ? 'Ảnh trưng bày' : 'Gallery Artwork',
        accountLabel: isVie ? 'Người đăng' : 'Publisher',
        badgeClass: 'border-[#B24A26]/35 bg-[#B24A26]/10 text-[#A8321C]',
      };
    case 'DwtForensic':
      return {
        label: isVie ? 'Phiên xem tranh' : 'Viewing Session',
        accountLabel: isVie ? 'Người xem' : 'Viewer',
        badgeClass: 'border-[#2C6A86]/40 bg-[#2C6A86]/10 text-[#2C6A86]',
      };
    case 'DwtCommissionWip':
      return {
        label: isVie ? 'Bản nháp WIP' : 'WIP Draft',
        accountLabel: isVie ? 'Khách hàng' : 'Client',
        badgeClass: 'border-[#8A6A1F]/40 bg-[#8A6A1F]/10 text-[#8A6A1F]',
      };
    case 'DwtCommissionFinal':
      return {
        label: isVie ? 'Bàn giao cuối (ảnh)' : 'Final Delivery (Image)',
        accountLabel: isVie ? 'Khách nhận' : 'Recipient',
        badgeClass: 'border-[#2F6B63]/40 bg-[#2F6B63]/10 text-[#2F6B63]',
      };
    case 'HashCommissionFinal':
      return {
        label: isVie ? 'Bàn giao cuối (tệp gốc / ZIP)' : 'Final Delivery (Source / ZIP)',
        accountLabel: isVie ? 'Khách nhận' : 'Recipient',
        badgeClass: 'border-[#5F3F86]/40 bg-[#5F3F86]/10 text-[#5F3F86]',
      };
    default:
      return {
        label: type || (isVie ? 'Phiên xem tranh' : 'Viewing Session'),
        accountLabel: isVie ? 'Tài khoản' : 'Account',
        badgeClass: 'border-[#221E1A]/10 bg-[#FFFCF6] text-[#6E6459]',
      };
  }
}

function getSourceLabel(ip: string, isVie: boolean): string {
  switch (ip) {
    case 'publish':
      return isVie ? 'Đăng công khai' : 'Public Publish';
    case 'backfill':
      return isVie ? 'Đồng bộ hệ thống' : 'System Backfill';
    case 'commission-wip':
      return isVie ? 'Nộp bản nháp' : 'WIP Submission';
    case 'commission-final':
      return isVie ? 'Bàn giao đơn' : 'Commission Delivery';
    case 'commission-bundle':
      return isVie ? 'Gói tải về' : 'Download Bundle';
    default:
      return ip;
  }
}

function isImageFile(file: File | null): boolean {
  if (!file) return false;
  return /\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name) || file.type.startsWith('image/');
}

function extractErrorMessage(err: unknown, fallback: string, isVie: boolean): string {
  const axiosErr = err as { response?: { status?: number; data?: { error?: { details?: string[] } } } };
  if (axiosErr?.response?.status === 401) {
    return isVie
      ? 'Phiên đăng nhập đã hết hạn hoặc chưa đăng nhập.'
      : 'Your session has expired or you are not signed in.';
  }
  const details = axiosErr?.response?.data?.error?.details;
  if (details && details.length > 0) {
    return details.join(', ');
  }
  return err instanceof Error ? err.message : fallback;
}

interface ForensicWatermarkCheckerProps {
  mode?: 'user' | 'admin';
}

export function ForensicWatermarkChecker({ mode = 'user' }: ForensicWatermarkCheckerProps = {}) {
  const isAdminMode = mode === 'admin';
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const hasHydrated = useAuthStore((s) => s.hasHydrated);
  const roles = useAuthStore((s) => s.roles);
  const isStaff = roles.includes('Administrator') || roles.includes('Moderator');

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [boostScreenshot, setBoostScreenshot] = useState(false);
  const [decoding, setDecoding] = useState(false);
  const [decodeError, setDecodeError] = useState<string | null>(null);
  const [decodeResult, setDecodeResult] = useState<DecodeResponse | null>(null);

  const [traceMode, setTraceMode] = useState<'token' | 'artwork' | 'commission'>('token');
  const [traceInput, setTraceInput] = useState('');
  const [tracing, setTracing] = useState(false);
  const [traceError, setTraceError] = useState<string | null>(null);
  const [traceResults, setTraceResults] = useState<ForensicTraceMatch[] | null>(null);
  const [tracePage, setTracePage] = useState(0);

  const [recentReceipts, setRecentReceipts] = useState<ForensicTraceMatch[]>([]);
  const [recentPage, setRecentPage] = useState(0);
  const [receiptTypeFilter, setReceiptTypeFilter] = useState<string>('');
  const [loadingRecent, setLoadingRecent] = useState(false);
  const [securityEvents, setSecurityEvents] = useState<SecurityEventItem[]>([]);
  const [securityEventFilter, setSecurityEventFilter] = useState<string>('');
  const [loadingSecurityEvents, setLoadingSecurityEvents] = useState(false);
  const [actingUserId, setActingUserId] = useState<string | null>(null);
  const [securityActionNotice, setSecurityActionNotice] = useState<string | null>(null);
  const [testingToken, setTestingToken] = useState<string | null>(null);
  const [copiedSha, setCopiedSha] = useState<string | null>(null);
  const [adminTab, setAdminTab] = useState<'inspect' | 'trace' | 'security'>('inspect');
  const [userTab, setUserTab] = useState<'inspect' | 'trace'>('inspect');
  const [showGuide, setShowGuide] = useState(false);
  const [backfilling, setBackfilling] = useState(false);
  const [backfillMsg, setBackfillMsg] = useState<string | null>(null);

  // Admin "Kiểm tra ảnh" panel — single-dropzone + URL + pick-from-profile entry point.
  const [urlInput, setUrlInput] = useState('');
  const [urlDecoding, setUrlDecoding] = useState(false);
  const [pickedArtworkId, setPickedArtworkId] = useState('');
  /** Session-only lookup audit trail — no backend endpoint persists this, so it resets on reload. */
  const [lookupHistory, setLookupHistory] = useState<
    { id: string; label: string; at: string; status: 'found' | 'none' }[]
  >([]);

  const pushLookupHistory = useCallback((label: string, found: boolean) => {
    setLookupHistory((prev) =>
      [{ id: `${Date.now()}-${Math.random()}`, label, at: new Date().toISOString(), status: found ? 'found' as const : 'none' as const }, ...prev].slice(0, 20),
    );
  }, []);

  const loadRecentReceipts = useCallback(async () => {
    if (!isAuthenticated || !isAdminMode) return;
    setLoadingRecent(true);
    try {
      const res = await apiClient.get<ApiResponse<ForensicTraceMatch[]>>('/artworks/forensic/recent');
      if (res.data?.data) {
        setRecentReceipts(res.data.data);
        setRecentPage(0);
      }
    } catch {
      // Ignore silently when unauthenticated or network interrupted
    } finally {
      setLoadingRecent(false);
    }
  }, [isAuthenticated, isAdminMode]);

  const loadSecurityEvents = useCallback(
    async (filterOverride?: string) => {
      if (!isAuthenticated || !isAdminMode) return;
      setLoadingSecurityEvents(true);
      try {
        const filterVal = filterOverride !== undefined ? filterOverride : securityEventFilter;
        const res = await apiClient.get<ApiResponse<SecurityEventItem[]>>('/artworks/forensic/security-events', {
          params: filterVal ? { eventType: filterVal, limit: 50 } : { limit: 50 },
        });
        if (res.data?.data) {
          setSecurityEvents(res.data.data);
        }
      } catch {
        // Ignore silently
      } finally {
        setLoadingSecurityEvents(false);
      }
    },
    [isAuthenticated, isAdminMode, securityEventFilter],
  );

  useEffect(() => {
    if (!hasHydrated || !isAuthenticated || !isAdminMode) return;
    let active = true;
    apiClient
      .get<ApiResponse<ForensicTraceMatch[]>>('/artworks/forensic/recent')
      .then((res) => {
        if (active && res.data?.data) {
          setRecentReceipts(res.data.data);
        }
      })
      .catch(() => {
        // Ignore silently when unauthenticated or network interrupted
      });
    apiClient
      .get<ApiResponse<SecurityEventItem[]>>('/artworks/forensic/security-events', { params: { limit: 50 } })
      .then((res) => {
        if (active && res.data?.data) {
          setSecurityEvents(res.data.data);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [hasHydrated, isAuthenticated, isAdminMode]);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !isImageFile(selectedFile) || !selectedFile) return;

    const url = URL.createObjectURL(selectedFile);
    const img = new window.Image();
    let cancelled = false;

    img.onload = () => {
      if (cancelled) return;
      const maxW = 900;
      const scale = img.naturalWidth > maxW ? maxW / img.naturalWidth : 1;
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, w, h);

      if (boostScreenshot) {
        const frame = ctx.getImageData(0, 0, w, h);
        const d = frame.data;
        for (let i = 0; i < d.length; i += 4) {
          const blueExcess = d[i + 2] - (d[i] + d[i + 1]) * 0.5;
          const boosted = Math.min(255, Math.max(0, Math.round(128 + blueExcess * 28)));
          const edge = Math.min(255, Math.max(0, Math.round((d[i + 2] % 8) * 32)));
          d[i] = boosted;
          d[i + 1] = boosted;
          d[i + 2] = Math.min(255, Math.round(boosted * 0.7 + edge * 0.3));
        }
        ctx.putImageData(frame, 0, 0);
      }
    };
    img.src = url;

    return () => {
      cancelled = true;
      URL.revokeObjectURL(url);
    };
  }, [selectedFile, boostScreenshot]);

  const runDecodeOnFile = async (file: File, historyLabel?: string) => {
    setDecoding(true);
    setDecodeError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await apiClient.post<ApiResponse<DecodeResponse>>(
        '/artworks/forensic/decode-image',
        formData
      );
      if (res.data?.error || !res.data?.data) {
        throw new Error(res.data?.error?.details?.join(', ') || (isVie ? 'Không thể kiểm tra tệp này.' : 'Unable to inspect this file.'));
      }
      setDecodeResult(res.data.data);
      if (isAdminMode) {
        pushLookupHistory(historyLabel || file.name, res.data.data.found && res.data.data.matches.length > 0);
      }
    } catch (err: unknown) {
      setDecodeError(extractErrorMessage(err, isVie ? 'Không thể kiểm tra tệp này.' : 'Unable to inspect this file.', isVie));
      if (isAdminMode) pushLookupHistory(historyLabel || file.name, false);
    } finally {
      setDecoding(false);
    }
  };

  const handleFilePick = (file: File | null) => {
    if (!file) return;
    setSelectedFile(file);
    setDecodeError(null);
    setDecodeResult(null);
  };

  const handleClearFile = (e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedFile(null);
    setBoostScreenshot(false);
    setDecodeError(null);
    setDecodeResult(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDecodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) return;
    await runDecodeOnFile(selectedFile);
  };

  const handleQuickTestReceipt = async (receipt: ForensicTraceMatch) => {
    if (!receipt.artworkId) return;
    setTestingToken(receipt.receiptToken);
    try {
      const imgUrl = `${API_ORIGIN}/api/v1/artworks/${receipt.artworkId}/protected-image?token=${encodeURIComponent(
        receipt.receiptToken
      )}`;
      const resp = await fetch(imgUrl);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const blob = await resp.blob();
      const testFile = new File([blob], `${receipt.receiptToken}.png`, { type: blob.type || 'image/png' });
      setSelectedFile(testFile);
      setBoostScreenshot(false);
      await runDecodeOnFile(testFile);
    } catch (err: unknown) {
      setDecodeError(extractErrorMessage(err, isVie ? 'Không tải được ảnh mẫu để kiểm tra.' : 'Failed to load sample image for inspection.', isVie));
    } finally {
      setTestingToken(null);
    }
  };

  const handleUrlDecode = async () => {
    const url = urlInput.trim();
    if (!url) return;
    setUrlDecoding(true);
    setDecodeError(null);
    try {
      const resp = await fetch(url);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const blob = await resp.blob();
      const guessedName = url.split('/').pop()?.split('?')[0] || 'url-image';
      const file = new File([blob], guessedName, { type: blob.type || 'image/png' });
      await runDecodeOnFile(file, isVie ? `Ảnh từ URL ${new URL(url).hostname}` : `Image from URL ${new URL(url).hostname}`);
    } catch (err: unknown) {
      setDecodeError(
        extractErrorMessage(
          err,
          isVie
            ? 'Không tải được ảnh từ URL này (có thể do CORS hoặc liên kết không hợp lệ).'
            : 'Could not fetch the image from this URL (possibly CORS or an invalid link).',
          isVie,
        ),
      );
      if (isAdminMode) pushLookupHistory(isVie ? `Ảnh từ URL` : 'Image from URL', false);
    } finally {
      setUrlDecoding(false);
    }
  };

  /** Distinct artworks already visible in the admin's recent-receipts feed, reused as the "pick from profile" source. */
  const artworkPickerOptions = React.useMemo(() => {
    const seen = new Map<string, string>();
    for (const r of recentReceipts) {
      if (r.artworkId && !seen.has(r.artworkId)) seen.set(r.artworkId, r.artworkTitle);
    }
    return [...seen.entries()].map(([artworkId, title]) => ({ artworkId, title }));
  }, [recentReceipts]);

  const handleRunAdminCheck = async () => {
    if (selectedFile) {
      await runDecodeOnFile(selectedFile);
      return;
    }
    if (urlInput.trim()) {
      await handleUrlDecode();
      return;
    }
    if (pickedArtworkId) {
      const receipt = recentReceipts.find((r) => r.artworkId === pickedArtworkId);
      if (receipt) await handleQuickTestReceipt(receipt);
    }
  };

  const handleTraceSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = traceInput.trim();
    if (!q) return;

    setTracing(true);
    setTraceError(null);
    try {
      const cleanQuery = q;
      const params: Record<string, string> = {};

      // Tự động nhận diện định dạng không cần người dùng chọn dropdown
      if (cleanQuery.toUpperCase().startsWith('#CMD-') || cleanQuery.toUpperCase().startsWith('CMD-')) {
        params.commissionId = cleanQuery;
      } else if (cleanQuery.toUpperCase().startsWith('WR-') || cleanQuery.toUpperCase().startsWith('FIN-') || cleanQuery.toUpperCase().startsWith('WIP-') || cleanQuery.toUpperCase().startsWith('PUB-') || cleanQuery.toUpperCase().startsWith('BND-')) {
        params.receiptToken = cleanQuery;
      } else {
        // Mặc định truyền cả receiptToken và commissionId nếu không rõ
        params.receiptToken = cleanQuery;
        params.commissionId = cleanQuery;
      }

      const res = await apiClient.get<ApiResponse<ForensicTraceMatch[]>>('/artworks/forensic/trace', {
        params,
      });
      if (res.data?.error || !res.data?.data) {
        throw new Error(res.data?.error?.details?.join(', ') || (isVie ? 'Không thể tra cứu biên lai.' : 'Unable to trace receipt.'));
      }
      setTraceResults(res.data.data);
      setTracePage(0);
      pushLookupHistory(cleanQuery, res.data.data.length > 0);
    } catch (err: unknown) {
      setTraceError(extractErrorMessage(err, isVie ? 'Lỗi tra cứu biên lai.' : 'Error tracing receipt.', isVie));
      pushLookupHistory(q, false);
    } finally {
      setTracing(false);
    }
  };

  const handleBackfillPreviews = async () => {
    setBackfilling(true);
    setBackfillMsg(null);
    try {
      const res = await apiClient.post<
        ApiResponse<{ totalPending: number; processed: number; visualHashesUpdated?: number; skippedCount: number }>
      >('/artworks/forensic/backfill-previews', {});
      const d = res.data?.data;
      if (!d) throw new Error(isVie ? 'Không nhận được kết quả xử lý.' : 'No processing result returned.');
      setBackfillMsg(
        isVie
          ? `Đã xử lý ${d.processed}/${d.totalPending} tranh chưa có bản xem trước và cập nhật ${d.visualHashesUpdated ?? 0} dấu vân tay ảnh${
              d.skippedCount > 0 ? ` (bỏ qua ${d.skippedCount} tranh không đọc được tệp gốc)` : ''
            }.`
          : `Processed ${d.processed}/${d.totalPending} artworks without previews and updated ${d.visualHashesUpdated ?? 0} image fingerprints${
              d.skippedCount > 0 ? ` (skipped ${d.skippedCount} artworks with unreadable source files)` : ''
            }.`
      );
      await loadRecentReceipts();
    } catch (err: unknown) {
      setBackfillMsg(extractErrorMessage(err, isVie ? 'Không thể xử lý danh sách tranh cũ.' : 'Unable to process legacy artworks.', isVie));
    } finally {
      setBackfilling(false);
    }
  };

  const copyValue = async (val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedSha(val);
      setTimeout(() => setCopiedSha(null), 1500);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const getTypeInfo = (type?: string | null) => getWatermarkTypeInfo(type, isVie);

  const formatSource = (ip: string) => getSourceLabel(ip, isVie);

  const renderMatchesTable = (matches: ForensicTraceMatch[], showActions = false) => {
    if (matches.length === 0) {
      return (
        <div className="rounded-lg border border-[#E7E9EE] bg-white p-5 text-sm text-[#5C6578]">
          {isVie ? 'Chưa có biên lai nào khớp.' : 'No matching receipts found.'}
        </div>
      );
    }

    return (
      <div className="space-y-3">
        {matches.map((m) => {
          const typeInfo = getTypeInfo(m.watermarkType);
          const targetHref = m.artworkId
            ? `/artworks/${m.artworkId}`
            : m.commissionId
              ? `/workroom/${m.commissionId}`
              : null;

          const accountDisplay = m.viewerName && m.viewerEmail
            ? `${m.viewerName} (${m.viewerEmail})`
            : m.viewerName || m.viewerEmail || (isVie ? 'Khách vãng lai (chưa đăng nhập)' : 'Guest (not signed in)');

          return (
            <div
              key={m.receiptId}
              className="rounded-lg border border-[#E7E9EE] bg-white p-4 transition-colors hover:border-[#D0D5DD]"
            >
              {/* Hàng 1: Tên tác phẩm / đơn (bấm mở trang) + Loại + Thời gian */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  {targetHref ? (
                    <Link
                      href={targetHref}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B0D12] hover:text-[#882221] hover:underline"
                    >
                      <span>{m.artworkTitle}</span>
                      <ExternalLink className="h-3.5 w-3.5 text-[#882221]" />
                    </Link>
                  ) : (
                    <span className="text-sm font-semibold text-[#0B0D12]">{m.artworkTitle}</span>
                  )}
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${typeInfo.badgeClass}`}
                  >
                    {typeInfo.label}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {showActions && m.artworkId && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleQuickTestReceipt(m)}
                        disabled={testingToken === m.receiptToken}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E9CDCC] bg-[#F7ECEC] px-2.5 py-1 text-[11px] font-semibold text-[#882221] transition hover:bg-[#F1DDDC] disabled:opacity-50"
                        title={isVie ? 'Tải ảnh của biên lai này và chạy kiểm tra ngay' : 'Download this receipt image and run inspection now'}
                      >
                        {testingToken === m.receiptToken ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <FlaskConical className="h-3 w-3" />
                        )}
                        <span>{isVie ? 'Kiểm tra nhanh' : 'Quick Test'}</span>
                      </button>
                      <a
                        href={`${API_ORIGIN}/api/v1/artworks/${m.artworkId}/protected-image?token=${encodeURIComponent(
                          m.receiptToken
                        )}`}
                        download={`${m.receiptToken}.png`}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E7E9EE] bg-white px-2.5 py-1 text-[11px] font-medium text-[#475467] transition hover:bg-[#F5F6F8] hover:text-[#0B0D12]"
                        title={isVie ? 'Tải ảnh PNG đã gắn thuỷ vân' : 'Download watermarked PNG'}
                      >
                        <Download className="h-3 w-3" />
                        <span>{isVie ? 'Tải PNG' : 'Download PNG'}</span>
                      </a>
                    </>
                  )}
                  <span className="text-xs text-[#5C6578]">
                    {formatUniformDateTime(m.viewedAt)}
                  </span>
                </div>
              </div>

              {/* Hàng 2: Thông tin chính dễ đọc (Tác giả - Tài khoản - Nguồn) */}
              <div className="mt-3 grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-3">
                <div>
                  <span className="text-[#5C6578]">{isVie ? 'Tác giả: ' : 'Creator: '}</span>
                  <span className="font-medium text-[#0B0D12]">{m.creatorName}</span>
                </div>
                <div>
                  <span className="text-[#5C6578]">{typeInfo.accountLabel}: </span>
                  <span className="font-medium text-[#0B0D12]">{accountDisplay}</span>
                </div>
                <div>
                  <span className="text-[#5C6578]">{isVie ? 'Nguồn: ' : 'Source: '}</span>
                  <span className="font-mono text-[#475467]">{formatSource(m.ipAddress)}</span>
                </div>
              </div>

              {/* Hàng 3: Thông số đối chiếu kỹ thuật (gọn nhẹ ở cuối card) */}
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[#E7E9EE] pt-2.5 text-[11px] text-[#5C6578]">
                <span> {isVie ? 'Biên lai: ' : 'Receipt: '}<code className="font-mono text-[#475467]">{m.receiptToken}</code>
                </span>
                {m.fileName && (
                  <span> {isVie ? 'Tệp: ' : 'File: '}<code className="font-mono text-[#475467]">{m.fileName}</code>
                  </span>
                )}
                {m.numericPayload != null && (
                  <span> {isVie ? 'Mã DWT: ' : 'DWT ID: '}<code className="font-mono text-[#882221]">{m.numericPayload}</code>
                  </span>
                )}
                {m.fileSha256 && (
                  <span className="inline-flex items-center gap-1">
                    SHA-256: <code className="font-mono text-[#475467]">{m.fileSha256.slice(0, 16)}…</code>
                    <button
                      type="button"
                      onClick={() => copyValue(m.fileSha256!)}
                      className="rounded p-0.5 text-[#5C6578] hover:bg-[#F5F6F8] hover:text-[#0B0D12]"
                      title={isVie ? 'Sao chép đủ mã SHA-256' : 'Copy full SHA-256 hash'}
                    >
                      {copiedSha === m.fileSha256 ? (
                        <Check className="h-3 w-3 text-[#067647]" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                    </button>
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  if (isAdminMode) {
    const runDisabled = decoding || urlDecoding || testingToken !== null || !isAuthenticated || (!selectedFile && !urlInput.trim() && !pickedArtworkId);

    return (
      <div className="wrap">
        <div className="pagehead">
          <div>
            <h1>{isVie ? 'Kiểm tra watermark' : 'Watermark inspection'}</h1>
            <p className="desc">
              {isVie
                ? 'Truy vết watermark ẩn để xác định chủ sở hữu và người nhận file khi có tranh chấp bản quyền.'
                : 'Trace hidden watermarks to identify ownership and recipients when a copyright dispute arises.'}
            </p>
          </div>
          {isStaff ? (
            <button type="button" className="btn" onClick={handleBackfillPreviews} disabled={backfilling}>
              {backfilling ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              {backfilling ? (isVie ? 'Đang xử lý...' : 'Processing...') : isVie ? 'Cập nhật tranh cũ' : 'Backfill legacy artworks'}
            </button>
          ) : null}
        </div>
        {backfillMsg ? <p className="muted" style={{ fontSize: 13 }}>{backfillMsg}</p> : null}

        <div className="tabs" role="tablist" style={{ marginBottom: 16 }}>
          <button
            type="button"
            role="tab"
            aria-selected={adminTab === 'inspect'}
            className={`tab ${adminTab === 'inspect' ? 'on' : ''}`}
            onClick={() => setAdminTab('inspect')}
          >
            {isVie ? 'Kiểm tra ảnh' : 'Inspect image'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={adminTab === 'trace'}
            className={`tab ${adminTab === 'trace' ? 'on' : ''}`}
            onClick={() => setAdminTab('trace')}
          >
            {isVie ? `Tra cứu & Biên lai (${recentReceipts.length})` : `Trace & Receipts (${recentReceipts.length})`}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={adminTab === 'security'}
            className={`tab ${adminTab === 'security' ? 'on' : ''}`}
            onClick={() => setAdminTab('security')}
          >
            {isVie ? `Nhật ký nghi vấn (${securityEvents.length})` : `Security Log (${securityEvents.length})`}
          </button>
        </div>

        {adminTab === 'inspect' && (
          <div className="cols2">
          <section className="card panel">
            <h3>{isVie ? 'Kiểm tra ảnh' : 'Inspect image'}</h3>
            <p className="muted">
              {isVie ? 'Tải ảnh, dán URL hoặc chọn từ hồ sơ có sẵn' : 'Upload an image, paste a URL, or pick an existing artwork'}
            </p>

            <div className="form">
              <div
                className="drop"
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleFilePick(e.dataTransfer.files?.[0] || null);
                }}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp,.gif,.bmp,.psd,.psb,.clip,.ai,.pdf,.zip"
                  onChange={(e) => handleFilePick(e.target.files?.[0] || null)}
                  className="hidden"
                />
                {selectedFile ? (
                  <>
                    {isImageFile(selectedFile) ? (
                      <canvas ref={previewCanvasRef} style={{ maxHeight: 220, width: 'auto', margin: '0 auto', borderRadius: 10 }} />
                    ) : (
                      <Upload style={{ width: 22, height: 22, color: '#98A2B3' }} />
                    )}
                    <div style={{ marginTop: 8, fontWeight: 600, color: 'var(--ink)' }}>
                      {selectedFile.name} · {(selectedFile.size / 1024).toFixed(1)}KB
                    </div>
                    <button type="button" className="btn sm" onClick={handleClearFile} style={{ marginTop: 8 }}>
                      <X className="h-3 w-3" />
                      {isVie ? 'Xoá tệp' : 'Remove'}
                    </button>
                  </>
                ) : (
                  <>
                    <Upload style={{ width: 22, height: 22, color: '#98A2B3' }} />
                    <div style={{ marginTop: 8 }}>
                      <b>{isVie ? 'Bấm để chọn ảnh' : 'Click to choose a file'}</b> {isVie ? 'hoặc kéo thả vào đây' : 'or drag it here'}
                    </div>
                    <div style={{ fontSize: 12, marginTop: 4 }}>
                      {isVie
                        ? 'PNG, JPG, WEBP, GIF, PSD, CLIP, AI, PDF, ZIP · tối đa 100MB'
                        : 'PNG, JPG, WEBP, GIF, PSD, CLIP, AI, PDF, ZIP · up to 100MB'}
                    </div>
                  </>
                )}
              </div>

              {isImageFile(selectedFile) && selectedFile ? (
                <label className="chk-row">
                  <input type="checkbox" className="cbx" checked={boostScreenshot} onChange={() => setBoostScreenshot((v) => !v)} />
                  {isVie ? 'Soi chữ chìm ảnh chụp màn hình' : 'Boost screenshot watermark'}
                </label>
              ) : null}

              <div className="frow">
                <div className="field">
                  <label>{isVie ? 'Hoặc URL ảnh' : 'Or image URL'}</label>
                  <input
                    className="inp"
                    placeholder="https://…"
                    value={urlInput}
                    onChange={(e) => {
                      setUrlInput(e.target.value);
                      if (e.target.value) setPickedArtworkId('');
                    }}
                  />
                </div>
                <div className="field">
                  <label>{isVie ? 'Hoặc thử nhanh biên lai gần đây' : 'Or quick-test recent receipt'}</label>
                  <select
                    className="inp"
                    value={pickedArtworkId}
                    onChange={(e) => {
                      setPickedArtworkId(e.target.value);
                      if (e.target.value) setUrlInput('');
                    }}
                  >
                    <option value="">—</option>
                    {artworkPickerOptions.map((opt) => (
                      <option key={opt.artworkId} value={opt.artworkId}>
                        {opt.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <button type="button" className="btn primary" disabled={runDisabled} onClick={() => void handleRunAdminCheck()}>
                  {decoding || urlDecoding || testingToken !== null ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Fingerprint className="h-4 w-4" />
                  )}
                  {isVie ? 'Chạy kiểm tra' : 'Run check'}
                </button>
              </div>

              {decodeError ? (
                <div className="box soft" style={{ color: 'var(--red)' }}>
                  {decodeError}
                </div>
              ) : null}

              {decodeResult ? (
                <div style={{ marginTop: 6 }}>
                  <div
                    className="box soft"
                    style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12 }}
                  >
                    <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                      {decodeResult.found && decodeResult.matches.length > 0 ? (
                        <ShieldCheck className="h-5 w-5" style={{ color: 'var(--green)', flexShrink: 0 }} />
                      ) : (
                        <ShieldAlert className="h-5 w-5" style={{ color: '#DC6803', flexShrink: 0 }} />
                      )}
                      <div>
                        <b>
                          {decodeResult.found && decodeResult.matches.length > 0
                            ? isVie
                              ? `Khớp nguồn gốc (${decodeResult.matchMethod})`
                              : `Origin matched (${decodeResult.matchMethod})`
                            : isVie
                              ? 'Không tìm thấy biên lai nào khớp'
                              : 'No matching receipt found'}
                        </b>
                        {decodeResult.message ? <p className="muted" style={{ fontSize: 12.5 }}>{decodeResult.message}</p> : null}
                      </div>
                    </div>
                    <StatusBadge
                      label={isVie ? `${decodeResult.totalMatches} biên lai khớp` : `${decodeResult.totalMatches} matches`}
                      tone={decodeResult.totalMatches > 0 ? 'g' : 'n'}
                    />
                  </div>
                  {decodeResult.matches.length > 0 ? <div style={{ marginTop: 12 }}>{renderMatchesTable(decodeResult.matches, true)}</div> : null}
                </div>
              ) : null}

              <div className="box soft" style={{ marginTop: 6, fontSize: 12.5, lineHeight: 1.55 }}>
                <b style={{ display: 'block', marginBottom: 4 }}>
                  {isVie ? 'Lưu ý phạm vi nhận diện' : 'Detection scope & limits'}
                </b>
                <ul className="muted" style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 3 }}>
                  <li>
                    {isVie
                      ? 'Hỗ trợ tốt: cắt xén, xoay nghiêng, chụp qua màn hình, chỉnh sáng/tối vừa (±40%), làm mờ nhẹ–vừa (blur ≤ 4px), đổi màu / đen trắng / đảo màu, nén JPEG và vẽ đè che dưới ~55%.'
                      : 'Handles well: cropping, tilt/rotation, screen photos, moderate brightness (±40%), light-to-medium blur (≤ 4px), hue/grayscale/inverted colors, JPEG compression, and up to ~55% overpaint.'}
                  </li>
                  <li>
                    {isVie
                      ? 'Có thể không khớp: cháy sáng/tối cực đoan, làm mờ quá nặng (blur ≥ 6px), vẽ đè che trên ~75% diện tích hoặc ảnh bị lật ngang (mirror).'
                      : 'May miss: extreme exposure clipping, heavy blur (≥ 6px), overpainting covering >75% of the area, or horizontally mirrored images.'}
                  </li>
                  <li>
                    {isVie
                      ? 'Ảnh chụp màn hình / chỉnh sửa mạnh thường làm lệch lưới DWT nên SIFT chỉ xác định tác phẩm gốc; cần tệp gốc tải từ hệ thống để đối chiếu chính xác từng biên lai.'
                      : 'Screenshots or heavy edits shift the DWT grid so SIFT identifies the source artwork only; use the original downloaded file for exact per-receipt matching.'}
                  </li>
                </ul>
              </div>
            </div>
          </section>

          <section className="card panel">
            <h3>{isVie ? 'Lịch sử tra cứu' : 'Lookup history'}</h3>
            <p className="muted">
              {isVie
                ? 'Dữ liệu nhạy cảm — ghi lại trong phiên làm việc này'
                : 'Sensitive data — recorded for this working session'}
            </p>
            {lookupHistory.length === 0 ? (
              <div className="empty sm">
                <span>{isVie ? 'Chưa có lượt tra cứu nào trong phiên này.' : 'No lookups performed in this session yet.'}</span>
              </div>
            ) : (
              lookupHistory.map((h) => (
                <div className="tg" key={h.id}>
                  <div>
                    <b>{h.label}</b>
                    <small>{formatUniformDateTime(h.at)}</small>
                  </div>
                  <StatusBadge
                    label={h.status === 'found' ? (isVie ? 'Phát hiện' : 'Found') : isVie ? 'Không có' : 'None'}
                    tone={h.status === 'found' ? 'g' : 'n'}
                  />
                </div>
              ))
            )}
          </section>
        </div>
        )}

        {adminTab === 'trace' && (
        <section className="card panel">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <History className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            <h3 style={{ margin: 0 }}>{isVie ? 'Tra cứu theo mã biên lai / đơn hàng' : 'Trace by receipt / commission ID'}</h3>
          </div>
          <p className="muted">
            {isVie
              ? 'Tìm theo mã biên lai (WR-..., PUB-..., WIP-..., FIN-...), mã tác phẩm hoặc mã đơn hàng.'
              : 'Search by receipt token (WR-..., PUB-..., WIP-..., FIN-...), artwork ID, or commission ID.'}
          </p>
          <form onSubmit={handleTraceSearch} className="flex items-center gap-2.5" style={{ marginTop: 10 }}>
            <input
              type="text"
              className="inp flex-1 min-w-0"
              value={traceInput}
              onChange={(e) => setTraceInput(e.target.value)}
              placeholder={isVie ? 'Mã đơn hàng hoặc mã biên lai...' : 'Commission ID or receipt token...'}
            />
            <button type="submit" className="btn primary shrink-0" disabled={!traceInput.trim() || tracing || !isAuthenticated}>
              {tracing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              {isVie ? 'Tra cứu' : 'Trace'}
            </button>
          </form>
          {traceError ? (
            <div className="box soft" style={{ marginTop: 10, color: 'var(--red)' }}>
              {traceError}
            </div>
          ) : null}
          {traceResults ? (() => {
            const totalPages = Math.max(1, Math.ceil(traceResults.length / RECEIPT_PAGE_SIZE));
            const safePage = Math.min(tracePage, totalPages - 1);
            const paged = traceResults.slice(safePage * RECEIPT_PAGE_SIZE, (safePage + 1) * RECEIPT_PAGE_SIZE);
            return (
              <div style={{ marginTop: 14 }}>
                {renderMatchesTable(paged, true)}
                {traceResults.length > 0 ? (
                  <div className="tfoot" style={{ margin: '12px -20px -4px', borderTop: '1px solid var(--line)' }}>
                    <span>
                      {`${safePage * RECEIPT_PAGE_SIZE + 1}–${Math.min(traceResults.length, (safePage + 1) * RECEIPT_PAGE_SIZE)} ${isVie ? 'trên' : 'of'} ${traceResults.length.toLocaleString(isVie ? 'vi-VN' : 'en-US')}`}
                    </span>
                    <div className="pg">
                      <button
                        type="button"
                        className="btn"
                        aria-label={isVie ? 'Trang trước' : 'Previous page'}
                        disabled={safePage <= 0}
                        onClick={() => setTracePage((p) => Math.max(0, p - 1))}
                      >
                        <ChevronLeftIcon />
                      </button>
                      <button
                        type="button"
                        className="btn"
                        aria-label={isVie ? 'Trang sau' : 'Next page'}
                        disabled={safePage >= totalPages - 1}
                        onClick={() => setTracePage((p) => Math.min(totalPages - 1, p + 1))}
                      >
                        <ChevronRightIcon />
                      </button>
                      <span style={{ marginLeft: 4 }}>
                        {isVie ? `Trang ${safePage + 1} / ${totalPages}` : `Page ${safePage + 1} / ${totalPages}`}
                      </span>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })() : null}

          <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--line)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div>
                <b>{isVie ? 'Biên lai gần đây trên hệ thống' : 'Recent system receipts'}</b>
                <p className="muted" style={{ fontSize: 12.5, margin: '4px 0 0' }}>
                  {isVie
                    ? '15 biên lai mới nhất dùng để kiểm tra nhanh hoặc tải PNG đối chiếu.'
                    : 'Latest 15 receipts for quick-testing or downloading PNGs for verification.'}
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <select
                  value={receiptTypeFilter}
                  onChange={(e) => {
                    setReceiptTypeFilter(e.target.value);
                    setRecentPage(0);
                  }}
                  className="inp"
                  style={{ width: 'auto', minWidth: 175 }}
                >
                  <option value="">{isVie ? 'Tất cả loại biên lai' : 'All receipt types'}</option>
                  <option value="DwtForensic">{isVie ? 'Phiên xem tranh' : 'Viewing Session'}</option>
                  <option value="DwtCommissionWip">{isVie ? 'Bản nháp WIP' : 'WIP Draft'}</option>
                  <option value="FINAL">{isVie ? 'Phiên bàn giao cuối' : 'Final Delivery'}</option>
                  <option value="DwtPublish">{isVie ? 'Ảnh trưng bày' : 'Gallery Artwork'}</option>
                </select>
                <button type="button" className="btn sm" onClick={loadRecentReceipts} disabled={loadingRecent || !isAuthenticated}>
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingRecent ? 'animate-spin' : ''}`} />
                  {isVie ? 'Làm mới' : 'Refresh'}
                </button>
              </div>
            </div>
            {(() => {
              const filteredRecent = recentReceipts.filter((r) => {
                if (!receiptTypeFilter) return true;
                if (receiptTypeFilter === 'FINAL') {
                  return r.watermarkType === 'DwtCommissionFinal' || r.watermarkType === 'HashCommissionFinal';
                }
                return r.watermarkType === receiptTypeFilter;
              });
              const totalPages = Math.max(1, Math.ceil(filteredRecent.length / RECEIPT_PAGE_SIZE));
              const safePage = Math.min(recentPage, totalPages - 1);
              const paged = filteredRecent.slice(safePage * RECEIPT_PAGE_SIZE, (safePage + 1) * RECEIPT_PAGE_SIZE);
              return (
                <div style={{ marginTop: 12 }}>
                  {renderMatchesTable(paged, true)}
                  <div className="tfoot" style={{ margin: '12px -20px -18px', borderTop: '1px solid var(--line)' }}>
                    <span>
                      {filteredRecent.length
                        ? `${safePage * RECEIPT_PAGE_SIZE + 1}–${Math.min(filteredRecent.length, (safePage + 1) * RECEIPT_PAGE_SIZE)} ${isVie ? 'trên' : 'of'} ${filteredRecent.length.toLocaleString(isVie ? 'vi-VN' : 'en-US')}`
                        : isVie
                          ? '0 kết quả'
                          : '0 results'}
                    </span>
                    <div className="pg">
                      <button
                        type="button"
                        className="btn"
                        aria-label={isVie ? 'Trang trước' : 'Previous page'}
                        disabled={safePage <= 0}
                        onClick={() => setRecentPage((p) => Math.max(0, p - 1))}
                      >
                        <ChevronLeftIcon />
                      </button>
                      <button
                        type="button"
                        className="btn"
                        aria-label={isVie ? 'Trang sau' : 'Next page'}
                        disabled={safePage >= totalPages - 1}
                        onClick={() => setRecentPage((p) => Math.min(totalPages - 1, p + 1))}
                      >
                        <ChevronRightIcon />
                      </button>
                      <span style={{ marginLeft: 4 }}>
                        {isVie ? `Trang ${safePage + 1} / ${totalPages}` : `Page ${safePage + 1} / ${totalPages}`}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </section>
        )}

        {adminTab === 'security' && (() => {
          const captureCount = securityEvents.filter(
            (e) => e.eventType === 'print_screen' || e.eventType === 'snipping_shortcut',
          ).length;
          const inspectCount = securityEvents.filter(
            (e) => e.eventType === 'context_menu' || e.eventType === 'save_or_inspect',
          ).length;

          return (
            <section className="card panel">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
                <div>
                  <h3>{isVie ? 'Nhật ký nghi vấn chụp & sao chép' : 'Security Event Log'}</h3>
                  <p className="muted">
                    {isVie
                      ? 'Theo dõi riêng hành vi bấm PrintScreen, phím tắt chụp, chuột phải hoặc mất focus khi xem tranh.'
                      : 'Tracks PrintScreen, snipping shortcuts, right-clicks, and focus loss separately from view receipts.'}
                  </p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <select
                    value={securityEventFilter}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSecurityEventFilter(val);
                      void loadSecurityEvents(val);
                    }}
                    className="inp"
                    style={{ width: 'auto', minWidth: 165 }}
                  >
                    <option value="">{isVie ? 'Tất cả hành vi nghi vấn' : 'All suspicious events'}</option>
                    <option value="print_screen">{isVie ? 'Phím PrintScreen' : 'PrintScreen'}</option>
                    <option value="snipping_shortcut">{isVie ? 'Phím tắt chụp' : 'Snipping Shortcut'}</option>
                    <option value="context_menu">{isVie ? 'Chuột phải' : 'Context Menu'}</option>
                    <option value="save_or_inspect">{isVie ? 'Lưu / DevTools' : 'Save / DevTools'}</option>
                    <option value="drag_attempt">{isVie ? 'Kéo thả ảnh' : 'Drag Attempt'}</option>
                  </select>
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() => void loadSecurityEvents()}
                    disabled={loadingSecurityEvents || !isAuthenticated}
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loadingSecurityEvents ? 'animate-spin' : ''}`} />
                    {isVie ? 'Làm mới' : 'Refresh'}
                  </button>
                </div>
              </div>

              <div className="mb-4 rounded-lg border border-[#E7E9EE] bg-[#F9FAFB] px-3.5 py-2.5 text-xs text-[#475467]">
                <div className="font-semibold text-[#0B0D12] mb-1">
                  {isVie ? 'Cơ chế điểm uy tín & xử phạt tự động (0–100đ, mặc định 100)' : 'Trust Score & Auto-Escalation Policy (0–100, default 100)'}
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  <span>• PrintScreen / Phím tắt chụp: <b className="text-[#B42318]">-5đ</b></span>
                  <span>• Lưu / DevTools: <b className="text-[#B54708]">-3đ</b></span>
                  <span>• Chuột phải / Kéo thả: <b>-1đ</b> <span className="text-[#98A2B3]">(cooldown 60s)</span></span>
                  <span>• Ngưỡng: <b>80–100</b> Tốt → <b>&lt;80</b> Cảnh báo → <b>&lt;50</b> Hạn chế xem tranh → <b>&lt;20</b> Tự đình chỉ 7 ngày</span>
                </div>
              </div>

              {securityActionNotice && (
                <div className="mb-3 rounded-lg border border-[#ABEFC6] bg-[#ECFDF3] px-3.5 py-2 text-xs font-medium text-[#067647] flex items-center justify-between">
                  <span>{securityActionNotice}</span>
                  <button type="button" className="underline ml-2" onClick={() => setSecurityActionNotice(null)}>
                    {isVie ? 'Đóng' : 'Dismiss'}
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
                <div className="rounded-lg border border-[#E7E9EE] bg-[#F9FAFB] px-3.5 py-2.5">
                  <span className="block text-[11px] font-medium text-[#5C6578]">
                    {isVie ? 'Tổng nghi vấn' : 'Total suspicious'}
                  </span>
                  <b className="text-lg font-bold text-[#0B0D12] tnum">{securityEvents.length}</b>
                </div>
                <div className="rounded-lg border border-[#FECDCA] bg-[#FEF3F2] px-3.5 py-2.5">
                  <span className="block text-[11px] font-medium text-[#B42318]">
                    {isVie ? 'Chụp màn hình' : 'Screen capture'}
                  </span>
                  <b className="text-lg font-bold text-[#B42318] tnum">{captureCount}</b>
                </div>
                <div className="rounded-lg border border-[#FEC84B] bg-[#FFFAEB] px-3.5 py-2.5">
                  <span className="block text-[11px] font-medium text-[#B54708]">
                    {isVie ? 'Chuột phải / DevTools' : 'Right-click / Inspect'}
                  </span>
                  <b className="text-lg font-bold text-[#B54708] tnum">{inspectCount}</b>
                </div>
                <div className="rounded-lg border border-[#E7E9EE] bg-[#F9FAFB] px-3.5 py-2.5">
                  <span className="block text-[11px] font-medium text-[#5C6578]">
                    {isVie ? 'Kéo thả ảnh' : 'Drag attempts'}
                  </span>
                  <b className="text-lg font-bold text-[#475467] tnum">
                    {securityEvents.filter((e) => e.eventType === 'drag_attempt').length}
                  </b>
                </div>
              </div>

              {securityEvents.length === 0 ? (
                <div className="empty sm">
                  <span>{isVie ? 'Chưa ghi nhận sự kiện nghi vấn nào.' : 'No security events recorded yet.'}</span>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-[#E7E9EE]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F9FAFB] border-b border-[#E7E9EE] text-[11px] font-semibold text-[#5C6578]">
                      <tr>
                        <th className="px-3.5 py-2.5">{isVie ? 'Hành vi' : 'Event'}</th>
                        <th className="px-3.5 py-2.5">{isVie ? 'Người dùng' : 'User'}</th>
                        <th className="px-3.5 py-2.5">{isVie ? 'Điểm uy tín' : 'Trust Score'}</th>
                        <th className="px-3.5 py-2.5">{isVie ? 'Tác phẩm / Biên lai' : 'Artwork / Receipt'}</th>
                        <th className="px-3.5 py-2.5">{isVie ? 'IP / Nguồn' : 'IP / Source'}</th>
                        <th className="px-3.5 py-2.5 text-right">{isVie ? 'Thời gian / Xử lý' : 'Time / Action'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E7E9EE] bg-white">
                      {securityEvents.map((ev) => {
                        const evMeta = getSecurityEventLabel(ev.eventType, isVie);
                        const who = ev.userName && ev.userEmail
                          ? `${ev.userName} (${ev.userEmail})`
                          : ev.userName || ev.userEmail || (isVie ? 'Khách vãng lai' : 'Guest');
                        return (
                          <tr key={ev.id} className="hover:bg-[#F9FAFB]">
                            <td className="px-3.5 py-2.5 whitespace-nowrap">
                              <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${evMeta.badgeClass}`}>
                                {evMeta.label}
                              </span>
                              {typeof ev.penaltyDelta === 'number' && ev.penaltyDelta < 0 && (
                                <span className="ml-1.5 text-[11px] font-semibold text-[#B42318]">
                                  {ev.penaltyDelta}đ
                                </span>
                              )}
                            </td>
                            <td className="px-3.5 py-2.5 font-semibold text-[#0B0D12]">
                              {who}
                            </td>
                            <td className="px-3.5 py-2.5 whitespace-nowrap">
                              {typeof ev.userTrustScore === 'number' ? (
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                                    ev.userTrustScore >= 80
                                      ? 'border-[#ABEFC6] bg-[#ECFDF3] text-[#067647]'
                                      : ev.userTrustScore >= 50
                                        ? 'border-[#FEDF89] bg-[#FFFAEB] text-[#B54708]'
                                        : 'border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]'
                                  }`}
                                >
                                  {ev.userTrustScore}/100 · {ev.userTrustTierLabel || ev.userTrustTier}
                                </span>
                              ) : (
                                <span className="text-[#98A2B3]">—</span>
                              )}
                            </td>
                            <td className="px-3.5 py-2.5">
                              <div className="font-medium text-[#0B0D12]">
                                {ev.artworkTitle || ev.targetId.slice(0, 8)}
                              </div>
                              {ev.receiptToken && (
                                <code className="text-[11px] font-mono text-[#882221]">
                                  {ev.receiptToken}
                                </code>
                              )}
                            </td>
                            <td className="px-3.5 py-2.5 text-[#5C6578]">
                              <span className="font-mono">{ev.ipAddress}</span>
                              <span className="block text-[10px]">{ev.source}</span>
                            </td>
                            <td className="px-3.5 py-2.5 text-right text-[#5C6578] whitespace-nowrap">
                              <div>{formatUniformDateTime(ev.createdAt)}</div>
                              {ev.userId && (
                                <div className="mt-1 inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={actingUserId === ev.userId}
                                    onClick={async () => {
                                      if (!ev.userId) return;
                                      setActingUserId(ev.userId);
                                      try {
                                        await apiClient.post(`/admin/users/${ev.userId}/sanction`, {
                                          actionType: 'Warn',
                                          reason: `Cảnh cáo vi phạm bảo mật (${evMeta.label}) trên ${ev.artworkTitle || ev.targetId.slice(0, 8)}`,
                                        });
                                        setSecurityActionNotice(isVie ? `Đã cảnh cáo (-10đ) tài khoản ${who}.` : `Warned (-10 pts) ${who}.`);
                                        await loadSecurityEvents(securityEventFilter);
                                      } catch {
                                        setSecurityActionNotice(isVie ? 'Không thể áp dụng cảnh cáo cho tài khoản này.' : 'Failed to warn user.');
                                      } finally {
                                        setActingUserId(null);
                                      }
                                    }}
                                    className="rounded border border-[#FEC84B] bg-[#FFFAEB] px-1.5 py-0.5 text-[10px] font-semibold text-[#B54708] hover:bg-[#FEF0C7] disabled:opacity-50"
                                  >
                                    {isVie ? 'Cảnh cáo (-10đ)' : 'Warn (-10)'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={actingUserId === ev.userId}
                                    onClick={async () => {
                                      if (!ev.userId) return;
                                      setActingUserId(ev.userId);
                                      try {
                                        await apiClient.post(`/admin/users/${ev.userId}/sanction`, {
                                          actionType: 'Suspend',
                                          durationDays: 7,
                                          reason: `Đình chỉ 7 ngày do vi phạm bảo mật (${evMeta.label})`,
                                        });
                                        setSecurityActionNotice(isVie ? `Đã đình chỉ 7 ngày (-30đ) tài khoản ${who}.` : `Suspended 7d (-30 pts) ${who}.`);
                                        await loadSecurityEvents(securityEventFilter);
                                      } catch {
                                        setSecurityActionNotice(isVie ? 'Không thể đình chỉ tài khoản này.' : 'Failed to suspend user.');
                                      } finally {
                                        setActingUserId(null);
                                      }
                                    }}
                                    className="rounded border border-[#FECDCA] bg-[#FEF3F2] px-1.5 py-0.5 text-[10px] font-semibold text-[#B42318] hover:bg-[#FEE4E2] disabled:opacity-50"
                                  >
                                    {isVie ? 'Đình chỉ 7d' : 'Suspend 7d'}
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          );
        })()}
      </div>
    );
  }

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>{isVie ? 'Kiểm tra thuỷ vân & Nguồn gốc' : 'Watermark & Provenance Check'}</h1>
          <p className="desc">
            {isVie
              ? 'Quét tệp nghi vấn để đọc mã thuỷ vân DWT/SHA-256 hoặc tra cứu nhanh lịch sử biên lai.'
              : 'Scan a suspect file for DWT/SHA-256 watermark payloads or trace receipt history.'}
          </p>
        </div>

        <div className="tools">
          <button
            type="button"
            className={`btn ${showGuide ? 'primary' : ''}`}
            onClick={() => setShowGuide((v) => !v)}
            title={isVie ? 'Xem hướng dẫn lấy mã & quét ảnh' : 'View quick guide'}
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span>{isVie ? 'Hướng dẫn' : 'Guide'}</span>
          </button>
        </div>
      </div>

      {showGuide && (
        <div className="grid grid-cols-1 gap-3 rounded-lg border border-[#E7E9EE] bg-[#F9FAFB] p-4 text-xs sm:grid-cols-3">
          <div className="rounded-lg border border-[#E7E9EE] bg-white p-3 text-[#475467]">
            <p className="mb-1 font-bold text-[#0B0D12]">
              {isVie ? '1. Quét tệp gốc vs Ảnh chụp' : '1. Original vs Screenshot'}
            </p>
            <p>
              {isVie
                ? 'DWT cần tệp tải trực tiếp từ hệ thống. Nếu dùng ảnh chụp màn hình, bật "Soi chữ chìm" để nhìn rõ lớp chữ ẩn.'
                : 'DWT requires original downloaded files. For screenshots, enable "Boost Watermark" to reveal faint text.'}
            </p>
          </div>
          <div className="rounded-lg border border-[#E7E9EE] bg-white p-3 text-[#475467]">
            <p className="mb-1 font-bold text-[#0B0D12]">
              {isVie ? '2. Mã đơn hàng (#CMD-...)' : '2. Commission ID (#CMD-...)'}
            </p>
            <p>
              {isVie ? (
                <>Mở <strong>Phòng làm việc</strong> hoặc <strong>Đơn vẽ của tôi</strong>, copy mã đầu đơn (vd: <code className="font-mono text-[#882221]">#CMD-454C01A4</code>).</>
              ) : (
                <>Open <strong>Workroom</strong> or <strong>My Commissions</strong> and copy the order code (e.g. <code className="font-mono text-[#882221]">#CMD-454C01A4</code>).</>
              )}
            </p>
          </div>
          <div className="rounded-lg border border-[#E7E9EE] bg-white p-3 text-[#475467]">
            <p className="mb-1 font-bold text-[#0B0D12]">
              {isVie ? '3. Mã biên lai (FIN-... / WIP-...)' : '3. Receipt Token (FIN-... / WIP-...)'}
            </p>
            <p>
              {isVie
                ? 'Tự động sinh khi nộp bản phác thảo hoặc tải tệp bàn giao. Hỗ trợ tra cả ID tác phẩm.'
                : 'Generated automatically on WIP submissions or deliverable downloads. Artwork IDs also work.'}
            </p>
          </div>
        </div>
      )}

      {hasHydrated && !isAuthenticated && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#FEC84B] bg-[#FFFAEB] px-5 py-3.5">
          <div className="space-y-0.5">
            <p className="text-sm font-semibold text-[#0B0D12]">
              {isVie ? 'Bạn chưa đăng nhập' : 'You are not signed in'}
            </p>
            <p className="text-xs text-[#475467]">
              {isVie
                ? 'Cần đăng nhập để tải tệp kiểm tra thuỷ vân và xem lịch sử biên lai của bạn.'
                : 'Sign in to upload files for watermark inspection and view your receipt history.'}
            </p>
          </div>
          <Link href="/login" className="btn primary">
            <LogIn className="h-3.5 w-3.5" />
            <span>{isVie ? 'Đăng nhập' : 'Sign In'}</span>
          </Link>
        </div>
      )}

      <section className="card tcard" style={{ flex: '0 0 auto' }}>
        <div className="thead">
          <div className="r">
            <div className="tabs">
              <button
                type="button"
                className={`tab ${userTab === 'inspect' ? 'on' : ''}`}
                onClick={() => setUserTab('inspect')}
              >
                {isVie ? 'Quét tệp nghi vấn' : 'Inspect File'}
              </button>
              <button
                type="button"
                className={`tab ${userTab === 'trace' ? 'on' : ''}`}
                onClick={() => setUserTab('trace')}
              >
                {isVie ? 'Tra cứu mã biên lai' : 'Trace Receipt Code'}
              </button>
            </div>
          </div>
        </div>

        <div className="p-5">
          {/* Tab 1: Decode Suspect File */}
          {userTab === 'inspect' && (
            <div className="space-y-4">
          <form onSubmit={handleDecodeSubmit} className="space-y-4">
            <div
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFilePick(e.dataTransfer.files?.[0] || null);
              }}
              className="relative flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-[#221E1A]/20 bg-[#F7F2E9] px-6 py-6 text-center transition-colors hover:border-[#882221]/60 hover:bg-[#F7ECEC]/25"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".png,.jpg,.jpeg,.webp,.gif,.bmp,.psd,.psb,.clip,.ai,.pdf,.zip"
                onChange={(e) => handleFilePick(e.target.files?.[0] || null)}
                className="hidden"
              />
              {selectedFile && (
                <button
                  type="button"
                  onClick={handleClearFile}
                  className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-lg border border-[#E7E9EE] bg-white px-2.5 py-1 text-[11px] font-medium text-[#475467] transition hover:bg-[#F5F6F8] hover:text-[#0B0D12]"
                  title={isVie ? 'Xoá tệp đã chọn' : 'Remove selected file'}
                >
                  <X className="h-3 w-3" />
                  <span>{isVie ? 'Xoá tệp' : 'Remove'}</span>
                </button>
              )}
              <div className="mb-2 flex items-center gap-2 text-[#882221]">
                <ImageIcon className="h-5 w-5" />
                <FileCode2 className="h-5 w-5" />
                <FileArchive className="h-5 w-5" />
              </div>
              {selectedFile ? (
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-[#0B0D12]">{selectedFile.name}</p>
                  <p className="text-xs text-[#5C6578]">
                    {(selectedFile.size / 1024).toFixed(1)} KB • {isVie ? 'Bấm để đổi tệp khác' : 'Click to replace'}
                  </p>
                </div>
              ) : (
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-[#0B0D12]">
                    {isVie ? 'Kéo thả hoặc bấm chọn tệp (tối đa 100 MB)' : 'Drop or click to choose a file (max 100 MB)'}
                  </p>
                  <p className="text-xs text-[#5C6578]">
                    {isVie ? 'Hỗ trợ PNG, JPG, WEBP, GIF, PSD, PSB, CLIP, AI, PDF, ZIP' : 'Supports PNG, JPG, WEBP, GIF, PSD, PSB, CLIP, AI, PDF, ZIP'}
                  </p>
                </div>
              )}
            </div>

            {selectedFile && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                {isImageFile(selectedFile) ? (
                  <button
                    type="button"
                    onClick={() => setBoostScreenshot((v) => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                      boostScreenshot
                        ? 'border-[#E9CDCC] bg-[#F7ECEC] text-[#882221]'
                        : 'border-[#E7E9EE] bg-white text-[#475467] hover:bg-[#F5F6F8] hover:text-[#0B0D12]'
                    }`}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>
                      {boostScreenshot
                        ? (isVie ? 'Tắt soi chữ chìm' : 'Disable Boost')
                        : (isVie ? 'Soi chữ chìm ảnh chụp màn hình' : 'Boost Screenshot Watermark')}
                    </span>
                  </button>
                ) : (
                  <span />
                )}

                <button
                  type="submit"
                  disabled={!selectedFile || decoding || !isAuthenticated}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#882221] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#721C1B] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {decoding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                  <span>
                    {decoding
                      ? (isVie ? 'Đang kiểm tra...' : 'Inspecting...')
                      : (isVie ? 'Kiểm tra thuỷ vân' : 'Inspect Watermark')}
                  </span>
                </button>
              </div>
            )}
          </form>

          {decodeError && (
            <div className="rounded-lg border border-[#FECDCA] bg-[#FEF3F2] p-3.5 text-xs text-[#B42318]">
              {decodeError}
            </div>
          )}

          {(isImageFile(selectedFile) || decodeResult) && (
            <div className={`grid grid-cols-1 gap-4 border-t border-[#E7E9EE] pt-4 ${isImageFile(selectedFile) && decodeResult ? 'md:grid-cols-12' : ''}`}>
              {isImageFile(selectedFile) && (
                <div className={`${decodeResult ? 'md:col-span-5' : ''} min-w-0 overflow-hidden rounded-lg border border-[#221E1A]/15 bg-[#F7F2E9] p-3 flex flex-col items-center justify-center`}>
                  <canvas
                    ref={previewCanvasRef}
                    className="mx-auto max-h-64 max-w-full w-auto rounded-md border border-[#E7E9EE] bg-white object-contain"
                  />
                </div>
              )}

              {decodeResult && (
                <div className={`${isImageFile(selectedFile) ? 'md:col-span-7' : ''} min-w-0 space-y-3`}>
                  <div
                    className={`rounded-lg border p-4 space-y-2.5 ${
                      decodeResult.found && decodeResult.matches.length > 0
                        ? 'border-[#ABEFC6] bg-[#ECFDF3]'
                        : 'border-[#FEC84B] bg-[#FFFAEB]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5">
                        {decodeResult.found && decodeResult.matches.length > 0 ? (
                          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#067647]" />
                        ) : (
                          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#B54708]" />
                        )}
                        <div className="space-y-1">
                          <p className="text-sm font-bold text-[#0B0D12]">
                            {decodeResult.found && decodeResult.matches.length > 0
                              ? (isVie ? `Khớp nguồn gốc (${decodeResult.matchMethod})` : `Origin Matched (${decodeResult.matchMethod})`)
                              : (isVie ? 'Không tìm thấy biên lai khớp' : 'No matching receipt found')}
                          </p>
                          <p className="text-xs text-[#475467]">
                            {decodeResult.found && decodeResult.matches.length > 0
                              ? decodeResult.message
                              : isVie
                                ? 'Ảnh chụp màn hình hoặc ảnh đã co giãn thường làm lệch lưới DWT. Hãy dùng trực tiếp tệp tải từ hệ thống.'
                                : 'Screenshots or resized images shift the DWT grid. Use the original downloaded file from the system.'}
                          </p>
                        </div>
                      </div>

                      <span className="shrink-0 rounded-full border border-[#E7E9EE] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#0B0D12]">
                        {isVie
                          ? `${decodeResult.totalMatches} khớp`
                          : `${decodeResult.totalMatches} match`}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-[11px] text-[#5C6578]">
                      {decodeResult.extractedPayload && (
                        <span>
                          DWT: <code className="font-mono font-semibold text-[#882221]">{decodeResult.extractedPayload}</code>
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        SHA-256: <code className="font-mono text-[#0B0D12]">{decodeResult.fileSha256.slice(0, 12)}…</code>
                        <button
                          type="button"
                          onClick={() => copyValue(decodeResult.fileSha256)}
                          className="rounded p-0.5 text-[#5C6578] hover:bg-white hover:text-[#0B0D12]"
                          title={isVie ? 'Sao chép đủ SHA-256' : 'Copy full SHA-256'}
                        >
                          {copiedSha === decodeResult.fileSha256 ? (
                            <Check className="h-3 w-3 text-[#067647]" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      </span>
                      {!(decodeResult.found && decodeResult.matches.length > 0) && isImageFile(selectedFile) && !boostScreenshot && (
                        <button
                          type="button"
                          onClick={() => setBoostScreenshot(true)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#E9CDCC] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#882221] hover:bg-[#F7ECEC]"
                        >
                          <Eye className="h-3 w-3" />
                          <span>{isVie ? 'Soi chữ chìm ngay' : 'Boost now'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {decodeResult.matches.length > 0 && renderMatchesTable(decodeResult.matches)}
                </div>
              )}
            </div>
          )}

              <div className="rounded-lg border border-[#E7E9EE] bg-[#F9FAFB] px-3.5 py-2.5 text-xs text-[#475467]">
                <p className="font-semibold text-[#0B0D12] mb-1">
                  {isVie ? 'Lưu ý phạm vi nhận diện' : 'Detection scope & limits'}
                </p>
                <ul className="list-disc pl-4 space-y-1">
                  <li>
                    {isVie
                      ? 'Hỗ trợ tốt: cắt xén, xoay nghiêng, chụp qua màn hình, chỉnh sáng/tối vừa (±40%), làm mờ nhẹ–vừa (blur ≤ 4px), đổi màu / đen trắng / đảo màu, nén JPEG và vẽ đè che dưới ~55%.'
                      : 'Handles well: cropping, tilt/rotation, screen photos, moderate brightness (±40%), light-to-medium blur (≤ 4px), hue/grayscale/inverted colors, JPEG compression, and up to ~55% overpaint.'}
                  </li>
                  <li>
                    {isVie
                      ? 'Có thể không khớp: cháy sáng/tối cực đoan, làm mờ quá nặng (blur ≥ 6px), vẽ đè che trên ~75% diện tích hoặc ảnh bị lật ngang (mirror).'
                      : 'May miss: extreme exposure clipping, heavy blur (≥ 6px), overpainting covering >75% of the area, or horizontally mirrored images.'}
                  </li>
                  <li>
                    {isVie
                      ? 'Ảnh chụp màn hình / chỉnh sửa mạnh thường làm lệch lưới DWT nên chỉ xác định tác phẩm gốc; cần tệp gốc tải từ hệ thống để đối chiếu chính xác từng biên lai.'
                      : 'Screenshots or heavy edits shift the DWT grid so only the source artwork is identified; use the original downloaded file for exact per-receipt matching.'}
                  </li>
                </ul>
              </div>
            </div>
          )}

          {/* Tab 2: Trace Receipt History */}
          {userTab === 'trace' && (
            <div className="space-y-4">
              <form onSubmit={handleTraceSearch} className="flex flex-col gap-2.5 sm:flex-row">
                <input
                  type="text"
                  value={traceInput}
                  onChange={(e) => setTraceInput(e.target.value)}
                  placeholder={
                    isVie
                      ? 'Nhập #CMD-454C01A4, FIN-..., WIP-..., PUB-... hoặc ID tác phẩm...'
                      : 'Enter #CMD-454C01A4, FIN-..., WIP-..., PUB-... or artwork ID...'
                  }
                  className="flex-1 rounded-lg border border-[#D0D5DD] bg-white px-3.5 py-2 text-sm text-[#0B0D12] placeholder-[#98A2B3] outline-none focus:border-[#882221]"
                />

                <button
                  type="submit"
                  disabled={!traceInput.trim() || tracing || !isAuthenticated}
                  className="btn primary"
                >
                  {tracing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
                  <span>{isVie ? 'Tra cứu' : 'Trace'}</span>
                </button>
              </form>

              {lookupHistory.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-[#5C6578] mr-1">{isVie ? 'Vừa tra:' : 'Recent:'}</span>
                  {lookupHistory.slice(0, 6).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTraceInput(item.label)}
                      className="inline-flex items-center gap-1 rounded-md border border-[#E7E9EE] bg-[#F9FAFB] px-2 py-0.5 font-mono text-[#0B0D12] hover:border-[#E9CDCC] hover:bg-[#F7ECEC]"
                    >
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              )}

              {traceError && (
                <div className="rounded-lg border border-[#FECDCA] bg-[#FEF3F2] p-3.5 text-xs text-[#B42318]">
                  {traceError}
                </div>
              )}

              {traceResults ? (
                renderMatchesTable(traceResults, false)
              ) : !tracing && !traceError ? (
                <div className="rounded-lg border border-dashed border-[#E7E9EE] bg-[#F9FAFB] px-4 py-8 text-center text-xs text-[#5C6578]">
                  {isVie
                    ? 'Nhập mã đơn hàng (#CMD-...), mã biên lai (FIN-..., WIP-..., PUB-...) hoặc ID tác phẩm ở trên rồi bấm Tra cứu.'
                    : 'Enter a commission ID (#CMD-...), receipt token (FIN-..., WIP-..., PUB-...), or artwork ID above to trace.'}
                </div>
              ) : null}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
