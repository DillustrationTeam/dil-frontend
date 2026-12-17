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

  if (compact) {
    const pct = scan?.status === 'Succeeded' && scan.score !== null ? scan.score * 100 : null;
    const isHighRisk = pct !== null && pct >= 50;
    return (
      <section className="space-y-1 text-xs text-[#5C6578]" aria-label={isVie ? 'Trạng thái kiểm tra ảnh AI' : 'AI image inspection status'}>
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-[#0B0D12]">{isVie ? 'Kiểm tra ảnh AI' : 'AI Image Check'}</span>
          {pct !== null ? (
            <span
              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold tnum ${
                isHighRisk
                  ? 'border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]'
                  : 'border-[#ABEFC6] bg-[#ECFDF3] text-[#067647]'
              }`}
            >
              {isVie ? `Nghi ngờ ${pct.toFixed(1)}%` : `${pct.toFixed(1)}%`}
            </span>
          ) : (
            <span className="text-[11px] font-medium text-[#5C6578]">
              {scan ? labels[scan.status] : (isVie ? 'Đang tải…' : 'Loading…')}
            </span>
          )}
        </div>
        {error ? (
          <div role="alert" className="text-[11px] text-[#B42318]">
            {error}{' '}
            <button type="button" className="font-semibold underline" onClick={() => setAttempt((v) => v + 1)}>
              {isVie ? 'Tải lại' : 'Retry'}
            </button>
          </div>
        ) : scan?.status === 'Succeeded' ? (
          <p className="truncate text-[11px] text-[#5C6578]">
            {scan.provider} · {scan.model}
            {scan.checkedAt ? ` · ${formatUniformDateTime(scan.checkedAt)}` : ''}
          </p>
        ) : scan?.error ? (
          <p className="text-[11px] text-[#B54708]">{formatScanError(scan.error, isVie)}</p>
        ) : null}
      </section>
    );
  }

  return <section className="ai-scan-panel space-y-3 rounded-xl border border-[#E7E9EE] bg-white p-4 text-sm text-[#5C6578]" aria-label={isVie ? 'Trạng thái kiểm tra ảnh AI' : 'AI image inspection status'}>
    <div className="flex items-center justify-between gap-2">
      <h3 className="font-semibold text-[#0B0D12]">{isVie ? 'Phát hiện ảnh AI · Sightengine' : 'AI Image Detection · Sightengine'}</h3>
      {canRetry && (
        <button
          type="button"
          onClick={handleRescan}
          disabled={rescanDisabled}
          className="mod-rescan-btn inline-flex items-center gap-1.5 rounded-lg border border-[#E7E9EE] bg-[#F9FAFB] px-3 py-1.5 text-[11px] font-semibold text-[#0B0D12] transition-all duration-200 hover:bg-[#E7E9EE]/60 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <RefreshCw className={`h-3 w-3 ${busy || isScanning ? 'animate-spin' : ''}`} />
          <span>{busy ? (isVie ? 'Đang gửi…' : 'Sending…') : (isVie ? 'Quét lại' : 'Re-scan')}</span>
        </button>
      )}
    </div>
    {error ? <div role="alert" className="text-[#B42318]">{error} <button type="button" className="underline" onClick={() => setAttempt(v => v + 1)}>{isVie ? 'Tải lại' : 'Retry'}</button></div> : <>
      <p role="status" aria-live="polite">{scan ? labels[scan.status] : (isVie ? 'Đang tải trạng thái…' : 'Loading status…')}</p>
      {scan?.status === 'Succeeded' && scan.score !== null && <><p className="text-xl font-bold text-[#882221]">{isVie ? 'Điểm nghi ngờ:' : 'AI Suspicion Score:'} {(scan.score * 100).toFixed(1)}%</p><p className="text-xs text-[#5C6578]">{scan.provider} · {scan.model} · {scan.checkedAt && formatUniformDateTime(scan.checkedAt)}</p></>}
      {scan?.error && <p className="text-[#B54708]">{formatScanError(scan.error, isVie)}</p>}
      <p className="text-xs leading-5 text-[#5C6578]">{isVie ? 'Kết quả là tín hiệu hỗ trợ, có thể nhận nhầm. Moderator quyết định kiểm duyệt; điểm này không phải tỷ lệ phần trăm bức tranh do AI vẽ.' : 'This score is an advisory signal and may produce false positives. Moderators make the final decision; this is not the percentage of the artwork drawn by AI.'}</p>
    </>}
  </section>;
}
