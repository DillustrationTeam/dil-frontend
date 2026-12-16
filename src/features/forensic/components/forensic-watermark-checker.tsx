'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api.types';
import { formatUniformDateTime } from '@/lib/date-utils';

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

interface DecodeResponse {
  found: boolean;
  matchMethod: string;
  extractedPayload?: string | null;
  numericPayload?: number | null;
  fileSha256: string;
  totalMatches: number;
  matches?: ForensicTraceMatch[];
}

export function ForensicWatermarkChecker({}: { mode?: string } = {}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [boostBlue, setBoostBlue] = useState(false);
  const [decoding, setDecoding] = useState(false);
  const [decodeRes, setDecodeRes] = useState<DecodeResponse | null>(null);

  const [query, setQuery] = useState('');
  const [tracing, setTracing] = useState(false);
  const [traceResults, setTraceResults] = useState<ForensicTraceMatch[] | null>(null);
  const [recentReceipts, setRecentReceipts] = useState<ForensicTraceMatch[]>([]);

  const loadRecent = useCallback(async () => {
    try {
      const res = await apiClient.get<ApiResponse<ForensicTraceMatch[]>>('/artworks/forensic/recent');
      if (res.data?.data) setRecentReceipts(res.data.data);
    } catch {
      // Ignore silent load error
    }
  }, []);

  useEffect(() => {
    void loadRecent();
  }, [loadRecent]);

  const handleDecode = async () => {
    if (!selectedFile) {
      toast.error('Vui lòng chọn hoặc kéo thả tệp cần kiểm tra.');
      return;
    }
    setDecoding(true);
    setDecodeRes(null);
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('boostBlueChannel', String(boostBlue));
      const res = await apiClient.post<ApiResponse<DecodeResponse>>(
        '/artworks/forensic/decode-image',
        formData,
      );
      if (res.data?.data) {
        setDecodeRes(res.data.data);
        if (res.data.data.found) {
          toast.success(`Phát hiện thủy vân (${res.data.data.totalMatches} kết quả khớp)!`);
        } else {
          toast('Không phát hiện thủy vân số trong tệp này.');
        }
      }
    } catch {
      toast.error('Không thể giải mã thủy vân từ tệp này.');
    } finally {
      setDecoding(false);
    }
  };

  const handleTrace = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = query.trim();
    if (!q) {
      toast.error('Nhập mã biên lai, mã tác phẩm hoặc mã đơn hàng.');
      return;
    }
    setTracing(true);
    try {
      const clean = q.replace(/^#/, '');
      const params: Record<string, string> = {};
      if (/^[0-9a-f-]{36}$/i.test(clean)) {
        params.artworkId = clean;
      } else {
        params.receipt = clean;
      }
      const res = await apiClient.get<ApiResponse<ForensicTraceMatch[]>>('/artworks/forensic/trace', {
        params,
      });
      setTraceResults(res.data?.data ?? []);
    } catch {
      toast.error('Không tìm thấy dữ liệu biên lai.');
      setTraceResults([]);
    } finally {
      setTracing(false);
    }
  };

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Kiểm tra thuỷ vân và truy vết nguồn gốc</h1>
        </div>
      </div>

      <div className="cols2" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)' }}>
        <section className="card panel">
          <h3>1. Kiểm tra tệp tin</h3>
          <p className="muted">
            Nhận ảnh (PNG, JPG, WEBP, GIF), tệp kỹ thuật số (PSD, PSB, CLIP, AI, PDF) và tệp .zip.
          </p>

          <div className="form" style={{ marginTop: 14 }}>
            <input
              ref={fileInputRef}
              type="file"
              style={{ display: 'none' }}
              accept=".png,.jpg,.jpeg,.webp,.gif,.psd,.psb,.clip,.ai,.pdf,.zip"
              onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
            />
            <div
              className="drop"
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f) setSelectedFile(f);
              }}
            >
              <svg
                className="ico"
                viewBox="0 0 24 24"
                style={{ width: 22, height: 22, color: '#98A2B3', margin: '0 auto' }}
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" />
              </svg>
              <div style={{ marginTop: 8 }}>
                <b>
                  {selectedFile ? selectedFile.name : 'Kéo thả hoặc bấm để chọn tệp'}
                </b>{' '}
                (tối đa 100 MB)
              </div>
              <div style={{ fontSize: 12, marginTop: 4 }}>
                PNG, JPG, WEBP, GIF, PSD, CLIP, AI, PDF hoặc ZIP
              </div>
            </div>

            <label className="chk-row">
              <input
                type="checkbox"
                className="cbx"
                checked={boostBlue}
                onChange={(e) => setBoostBlue(e.target.checked)}
              />
              Tăng tương phản kênh xanh dương (cho ảnh chụp màn hình)
            </label>

            <div>
              <button
                type="button"
                className="btn primary"
                disabled={decoding}
                onClick={() => void handleDecode()}
              >
                {decoding ? 'Đang giải mã…' : 'Kiểm tra thuỷ vân'}
              </button>
            </div>

            {decodeRes && (
              <div className="box soft" style={{ fontSize: 13.5 }}>
                {decodeRes.found ? (
                  <>
                    <b style={{ color: '#12B76A' }}>
                      Phát hiện thuỷ vân ({decodeRes.matchMethod})
                    </b>
                    <div className="muted" style={{ marginTop: 4 }}>
                      SHA-256: <span className="mono">{decodeRes.fileSha256.slice(0, 16)}…</span>
                    </div>
                    {decodeRes.matches?.slice(0, 3).map((m) => (
                      <div key={m.receiptId} style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--line)' }}>
                        <div>
                          <b>{m.artworkTitle}</b> · <span className="mono">{m.receiptToken}</span>
                        </div>
                        <div className="muted">
                          Người xem/nhận: {m.viewerName || m.viewerEmail || 'Ẩn danh'} ·{' '}
                          {formatUniformDateTime(m.viewedAt)}
                        </div>
                      </div>
                    ))}
                  </>
                ) : (
                  <span>
                    Không phát hiện thủy vân số trong tệp này (SHA-256:{' '}
                    <span className="mono">{decodeRes.fileSha256.slice(0, 16)}…</span>).
                  </span>
                )}
              </div>
            )}
          </div>
        </section>

        <section className="card panel">
          <h3>2. Tra cứu lịch sử biên lai</h3>
          <p className="muted">
            Tìm theo mã biên lai (WR-..., PUB-..., WIP-..., FIN-...), mã tác phẩm hoặc mã đơn hàng.
          </p>

          <form className="form" style={{ marginTop: 14 }} onSubmit={handleTrace}>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="inp"
                placeholder="VD: #CMD-454C01A4 hoặc FIN-..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <button type="submit" className="btn primary" disabled={tracing}>
                {tracing ? 'Đang tìm…' : 'Tra cứu'}
              </button>
            </div>

            <div className="box soft" style={{ fontSize: 13, lineHeight: 1.6 }}>
              <b>Lấy Mã đơn hàng (#CMD-...):</b> vào Phòng làm việc hoặc Đơn vẽ của tôi, copy mã hiển thị trên đầu đơn.
              <br />
              <b>Lấy Mã biên lai (FIN-... / WIP-...):</b> tự động sinh khi nộp phác thảo hoặc tải tệp bàn giao. Hoặc kéo ảnh nghi vấn thả vào mục 1 để quét tự động.
            </div>

            {traceResults !== null && (
              <div className="sec">
                <h4>Kết quả tra cứu ({traceResults.length})</h4>
                {traceResults.length > 0 ? (
                  traceResults.map((h) => (
                    <div className="tg" key={h.receiptId}>
                      <div>
                        <b className="mono" style={{ fontSize: 13 }}>
                          {h.receiptToken}
                        </b>
                        <small>
                          {h.artworkTitle} · {h.viewerName || h.viewerEmail || '—'} ·{' '}
                          {formatUniformDateTime(h.viewedAt)}
                        </small>
                      </div>
                      <span className="st g">Phát hiện</span>
                    </div>
                  ))
                ) : (
                  <p className="muted" style={{ fontSize: 13 }}>
                    Không có biên lai khớp với từ khóa.
                  </p>
                )}
              </div>
            )}

            <div className="sec">
              <h4>Lịch sử tra cứu gần đây</h4>
              {recentReceipts.length > 0 ? (
                recentReceipts.slice(0, 5).map((h) => (
                  <div className="tg" key={h.receiptId}>
                    <div>
                      <b className="mono" style={{ fontSize: 13 }}>
                        {h.receiptToken}
                      </b>
                      <small>
                        {h.artworkTitle} · {formatUniformDateTime(h.viewedAt)}
                      </small>
                    </div>
                    <span className="st g">Phát hiện</span>
                  </div>
                ))
              ) : (
                <p className="muted" style={{ fontSize: 13 }}>
                  Chưa có biên lai gần đây.
                </p>
              )}
            </div>
          </form>
        </section>
      </div>
    </>
  );
}
