'use client';
import { useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import { artworkAiService, type ScanStatus } from '../services/artwork-ai.service';
import { extractErrorMessage } from '@/lib/api-client';
import { useLanguage } from '@/context/language-context';
import { formatUniformDateTime } from '@/lib/date-utils';

const labelsVie: Record<ScanStatus['status'], string> = {
  Queued: 'Đang chờ kiểm tra',
  Processing: 'Đang phân tích ảnh',
  Retrying: 'Đang chờ thử lại',
  Failed: 'Kiểm tra thất bại',
  Succeeded: 'Đã có kết quả',
  NotConfigured: 'Chưa cấu hình Sightengine',
  NotRequested: 'Tác phẩm này chưa có yêu cầu kiểm tra AI',
};

const labelsEng: Record<ScanStatus['status'], string> = {
  Queued: 'Queued for inspection',
  Processing: 'Analyzing image',
  Retrying: 'Waiting to retry',
  Failed: 'Inspection failed',
  Succeeded: 'Result available',
  NotConfigured: 'Sightengine not configured',
  NotRequested: 'AI inspection not requested for this artwork',
};

export function formatScanError(err: string, isVie: boolean): string {
  if (isVie) return err;
  return err
    .normalize('NFC')
    .trim()
    .replace(/Quét AI chưa hoàn tất:\s*/gi, 'AI scan incomplete: ')
    .replace(/Không thể tải ảnh tác phẩm từ URL/gi, 'Unable to load artwork image from URL')
    .replace(/Không thể kết nối/gi, 'Unable to connect')
    .replace(/Quá thời gian chờ/gi, 'Request timed out');
}

export function ArtworkScanPanel({ artworkId, canRetry = false, compact = false, onCompleted }: {
  artworkId: string;
  canRetry?: boolean;
  compact?: boolean;
  onCompleted?: () => void;
}) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const labels = isVie ? labelsVie : labelsEng;
  const [scan, setScan] = useState<ScanStatus | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const notified = useRef(false);
  useEffect(() => {
    if (!onCompleted || notified.current || !scan || !['Succeeded', 'Failed', 'NotConfigured'].includes(scan.status)) return;
    notified.current = true;
    if (scan.status === 'Succeeded' && scan.score !== null) {
      toast.success(
        isVie
          ? `Đã kiểm tra ảnh AI. Điểm nghi ngờ: ${(scan.score * 100).toFixed(1)}%.`
          : `AI image scan complete. AI Suspicion Score: ${(scan.score * 100).toFixed(1)}%.`
      );
    } else {
      toast.error(
        scan.status === 'NotConfigured'
          ? (isVie ? 'Chưa thể kiểm tra ảnh AI do dịch vụ chưa được cấu hình.' : 'AI image scan unavailable because the service is not configured.')
          : (isVie ? 'Kiểm tra ảnh AI thất bại. Xem trạng thái trong hồ sơ tác phẩm.' : 'AI image scan failed. Check status in the artwork profile.')
      );
    }
    onCompleted();
  }, [scan, onCompleted, isVie]);
  useEffect(() => {
    const controller = new AbortController(); let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try { const value = await artworkAiService.scan(artworkId, controller.signal); if (controller.signal.aborted) return; setScan(value); setError(''); if (['Queued', 'Processing', 'Retrying'].includes(value.status)) timer = setTimeout(() => { void load(); }, 5000); }
      catch (cause) { if (!controller.signal.aborted) setError(extractErrorMessage(cause, isVie ? 'Không tải được kết quả kiểm tra.' : 'Failed to load inspection result.')); }
    }; void load();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [artworkId, attempt, isVie]);
  const handleRescan = async () => {
    if (error) {
      setError('');
      setAttempt((v) => v + 1);
      return;
    }
    if (!canRetry || !scan || ['NotConfigured', 'Queued', 'Processing', 'Retrying'].includes(scan.status)) return;
    setBusy(true);
    setError('');
    notified.current = false;
    try {
      setScan(await artworkAiService.retry(artworkId));
      setAttempt((v) => v + 1);
    } catch (cause) {
      setError(extractErrorMessage(cause, isVie ? 'Không gửi được yêu cầu quét lại.' : 'Failed to submit re-scan request.'));
    } finally {
      setBusy(false);
    }
  };

  const isScanning = Boolean(scan && ['Queued', 'Processing', 'Retrying'].includes(scan.status));
  const rescanDisabled = busy || (!error && (!scan || scan.status === 'NotConfigured' || isScanning));

  return <section className="ai-scan-panel space-y-3 rounded-2xl border border-[#221E1A]/20 p-4 text-sm text-[#746A5F]" aria-label={isVie ? 'Trạng thái kiểm tra ảnh AI' : 'AI image inspection status'}>
    <div className="flex items-center justify-between gap-2">
      <h3 className="font-semibold text-[#241F1A]">{compact ? (isVie ? 'Kiểm tra ảnh AI' : 'AI Image Check') : (isVie ? 'Phát hiện ảnh AI · Sightengine' : 'AI Image Detection · Sightengine')}</h3>
      {canRetry && (
        <button
          type="button"
          onClick={handleRescan}
          disabled={rescanDisabled}
          className="mod-rescan-btn inline-flex items-center gap-1.5 rounded-lg border border-[#221E1A]/15 bg-[#F0E7D8] px-3 py-1.5 text-[11px] font-semibold text-[#241F1A] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#E5D8C2] active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <RefreshCw className={`h-3 w-3 ${busy || isScanning ? 'animate-spin' : ''}`} />
          <span>{busy ? (isVie ? 'Đang gửi…' : 'Sending…') : (isVie ? 'Quét lại' : 'Re-scan')}</span>
        </button>
      )}
    </div>
    {error ? <div role="alert" className="text-[#A8321C]">{error} <button type="button" className="underline" onClick={() => setAttempt(v => v + 1)}>{isVie ? 'Tải lại' : 'Retry'}</button></div> : <>
      <p role="status" aria-live="polite">{scan ? labels[scan.status] : (isVie ? 'Đang tải trạng thái…' : 'Loading status…')}</p>
      {scan?.status === 'Succeeded' && scan.score !== null && <><p className="text-xl font-bold text-[#B24A26]">{isVie ? 'Điểm nghi ngờ:' : 'AI Suspicion Score:'} {(scan.score * 100).toFixed(1)}%</p><p className="text-xs text-[#746A5F]">{scan.provider} · {scan.model} · {scan.checkedAt && formatUniformDateTime(scan.checkedAt)}</p></>}
      {scan?.error && <p className="text-[#8A6A1F]">{formatScanError(scan.error, isVie)}</p>}
      <p className="text-xs leading-5 text-[#746A5F]">{compact ? (isVie ? 'Điểm nghi ngờ AI chỉ hỗ trợ kiểm duyệt, không phải kết luận cuối cùng.' : 'The AI suspicion score is an advisory moderation signal, not a final verdict.') : (isVie ? 'Kết quả là tín hiệu hỗ trợ, có thể nhận nhầm. Moderator quyết định kiểm duyệt; điểm này không phải tỷ lệ phần trăm bức tranh do AI vẽ.' : 'This score is an advisory signal and may produce false positives. Moderators make the final decision; this is not the percentage of the artwork drawn by AI.')}</p>
    </>}
  </section>;
}
