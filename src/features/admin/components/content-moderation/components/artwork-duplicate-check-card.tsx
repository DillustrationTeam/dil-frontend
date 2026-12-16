'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { AlertTriangle, CheckCircle2, ExternalLink, Loader2, RefreshCw } from 'lucide-react';
import { adminModerationService } from '@/features/admin/services/moderation.service';
import { ArtworkDuplicateCheckResultDto } from '@/features/admin/types/moderation.types';
import { useLanguage } from '@/context/language-context';
import { formatUniformDate } from '@/lib/date-utils';

const MATCH_TYPE_LABELS: Record<string, [string, string]> = {
  ExactFile: ['Trùng tệp gốc', 'Exact file match'],
  ReuploadedWatermark: ['Dính thuỷ vân cũ trên sàn', 'Reuploaded with existing watermark'],
  VisualSimilar: ['Hình ảnh tương đồng', 'Visually similar'],
};

const STATUS_LABELS: Record<string, [string, string]> = {
  Approved: ['Đã duyệt', 'Approved'],
  Pending: ['Chờ duyệt', 'Pending'],
  Flagged: ['Bị gắn cờ', 'Flagged'],
  Rejected: ['Đã từ chối', 'Rejected'],
  Hidden: ['Đang ẩn', 'Hidden'],
};

export function ArtworkDuplicateCheckCard({
  artworkId,
  reportedTitle,
  reportedThumbnailUrl,
  reportedCreatorName,
}: {
  artworkId: string;
  reportedTitle: string;
  reportedThumbnailUrl: string | null | undefined;
  reportedCreatorName: string;
}) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [data, setData] = useState<ArtworkDuplicateCheckResultDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const runCheck = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminModerationService.checkArtworkDuplicates(artworkId);
      setData(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : isVie ? 'Không kiểm tra được trùng lặp.' : 'Could not check for duplicates.');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artworkId]);

  useEffect(() => {
    void runCheck();
  }, [runCheck]);

  const topMatch = data?.matches[0];
  const restMatches = data?.matches.slice(1) ?? [];

  return (
    <div className="sec">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <h4 style={{ margin: 0 }}>{isVie ? 'So sánh với tác phẩm tương tự' : 'Compare with similar artwork'}</h4>
        <button type="button" className="btn sm" onClick={() => void runCheck()} disabled={loading}>
          <RefreshCw className={`w-3.5 h-3.5${loading ? ' animate-spin' : ''}`} />
          {isVie ? 'Quét lại' : 'Rescan'}
        </button>
      </div>

      {loading ? (
        <div className="empty sm">
          <span>{isVie ? 'Đang đối chiếu tệp gốc, thuỷ vân và hình ảnh...' : 'Comparing source file, watermark, and image...'}</span>
        </div>
      ) : error ? (
        <div className="box soft" style={{ color: 'var(--red)' }}>
          {error}
        </div>
      ) : !data?.hasDuplicates || !topMatch ? (
        <div className="box soft" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <CheckCircle2 className="w-4 h-4" style={{ color: 'var(--green)' }} />
          <span>{isVie ? 'Không phát hiện tranh trùng lặp trên hệ thống.' : 'No duplicate artwork detected on the platform.'}</span>
        </div>
      ) : (
        <>
          <div className="side2">
            <div>
              <div className="art md" style={{ position: 'relative' }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={reportedThumbnailUrl || ''} alt={reportedTitle} />
              </div>
              <div className="muted" style={{ fontSize: 12.5, marginTop: 6 }}>
                {isVie ? 'Bị báo cáo' : 'Reported'} · {reportedCreatorName}
              </div>
            </div>
            <div>
              <div className="art md" style={{ position: 'relative' }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={topMatch.thumbnailUrl || topMatch.imageUrl} alt={topMatch.title} />
              </div>
              <div className="muted" style={{ fontSize: 12.5, marginTop: 6 }}>
                {isVie ? 'Bản gốc' : 'Original'} · {topMatch.creatorName} · {formatUniformDate(topMatch.createdAt)} ·{' '}
                {isVie ? 'độ giống' : 'similarity'} {topMatch.similarityPercent}%
              </div>
            </div>
          </div>

          <div className="box soft" style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle className="w-4 h-4" style={{ color: '#DC6803' }} />
            <span>
              {isVie
                ? `Tìm thấy ${data.matches.length} tác phẩm có dấu hiệu trùng khớp. Kiểm tra kỹ trước khi duyệt.`
                : `Found ${data.matches.length} artwork(s) with a possible match. Review carefully before approving.`}
            </span>
          </div>

          {restMatches.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
              {restMatches.map((m) => (
                <div key={m.artworkId} className="who" style={{ gap: 10 }}>
                  <div className="art sm" style={{ position: 'relative' }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={m.thumbnailUrl || m.imageUrl} alt={m.title} />
                  </div>
                  <span style={{ minWidth: 0 }}>
                    <Link href={`/artworks/${m.artworkId}`} target="_blank">
                      <b>{m.title}</b>
                      <ExternalLink className="w-3 h-3" style={{ display: 'inline', marginLeft: 4 }} />
                    </Link>
                    <small>
                      {m.creatorName} · {m.similarityPercent}% · {isVie ? MATCH_TYPE_LABELS[m.matchType]?.[0] : MATCH_TYPE_LABELS[m.matchType]?.[1] || m.matchType} ·{' '}
                      {isVie ? STATUS_LABELS[m.moderationStatus]?.[0] : STATUS_LABELS[m.moderationStatus]?.[1] || m.moderationStatus}
                    </small>
                  </span>
                </div>
              ))}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

export default ArtworkDuplicateCheckCard;
