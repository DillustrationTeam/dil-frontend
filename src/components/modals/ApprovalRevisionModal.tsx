'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import Image from 'next/image';
import { ProtectedArtworkViewer } from '@/features/marketplace/components/protected-artwork-viewer';
import {
  X,
  CheckCircle2,
  MessageSquare,
  AlertTriangle,
  ShieldCheck,
  Sparkles,
  Loader2,
  MapPin,
  Edit3,
  Undo2,
  Trash2,
  Eye,
  EyeOff,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from 'lucide-react';
import { commissionService } from '@/services/commission.service';
import { aiService } from '@/features/ai-assistant/services/ai.service';
import { extractErrorMessage } from '@/lib/api-client';
import toast from 'react-hot-toast';
import type { CommissionStatus, MilestoneStatus, PinAnnotation } from '@/types/commission.types';

interface ApprovalRevisionModalProps {
  isOpen: boolean;
  onClose: () => void;
  commissionId: string;
  milestoneId: string;
  wipPreviewUrl: string;
  maxRevisions: number;
  revisionCount: number;
  milestoneSequence?: number;
  commissionStatus?: CommissionStatus;
  isCreator?: boolean;
  revisionFeedback?: string | null;
  revisionFeedbackImageUrl?: string | null;
  revisionAnnotationsJson?: string | null;
  milestoneStatus?: MilestoneStatus;
  onOpenSubmitModal?: () => void;
  onSuccess?: (result: { action: 'approved' | 'revision_requested'; feedback?: string }) => void;
}

export default function ApprovalRevisionModal({
  isOpen,
  onClose,
  commissionId,
  milestoneId,
  wipPreviewUrl,
  maxRevisions,
  revisionCount,
  commissionStatus = 'InProgress',
  isCreator = false,
  revisionFeedback,
  revisionFeedbackImageUrl,
  revisionAnnotationsJson,
  milestoneStatus,
  onOpenSubmitModal,
  onSuccess,
}: ApprovalRevisionModalProps) {
  const [mode, setMode] = useState<'view' | 'revise'>('view');
  const [feedback, setFeedback] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isStandardizing, setIsStandardizing] = useState(false);

  // Zoom state
  const [zoomScale, setZoomScale] = useState(1);

  // Redline & Pin annotation state
  const [activeTool, setActiveTool] = useState<'pin' | 'draw'>('pin');
  const [showRedlineLayer, setShowRedlineLayer] = useState(true);
  const [pins, setPins] = useState<PinAnnotation[]>([]);
  const [hasDrawn, setHasDrawn] = useState(false);
  const [dismissedSavedRedline, setDismissedSavedRedline] = useState(false);

  // Canvas drawing state
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawingRef = useRef(false);
  const strokeHistoryRef = useRef<ImageData[]>([]);

  // Parse existing annotations if creator or viewing submitted feedback
  useEffect(() => {
    if (revisionAnnotationsJson) {
      try {
        const parsed = JSON.parse(revisionAnnotationsJson);
        if (Array.isArray(parsed)) {
          setPins(parsed);
        }
      } catch {
        // ignore parse error
      }
    } else {
      setPins([]);
    }
  }, [revisionAnnotationsJson]);

  // Reset zoom and drawing/annotation state when modal closes or switches milestone/WIP
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    strokeHistoryRef.current = [];
    isDrawingRef.current = false;
    setHasDrawn(false);
    setDismissedSavedRedline(false);
    setShowRedlineLayer(true);

    if (!isOpen) {
      setZoomScale(1);
      setMode('view');
      setFeedback('');
      setActiveTool('pin');
    } else {
      setMode('view');
      setFeedback('');
      setActiveTool('pin');
    }
  }, [isOpen, milestoneId, wipPreviewUrl]);

  // Synchronize canvas size with unscaled preview container
  const syncCanvasSize = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const width = container.clientWidth;
    const height = container.clientHeight;
    if (width > 0 && height > 0) {
      if (canvas.width !== width || canvas.height !== height) {
        const ctx = canvas.getContext('2d');
        let tempImage: HTMLCanvasElement | null = null;
        if (canvas.width > 0 && canvas.height > 0) {
          tempImage = document.createElement('canvas');
          tempImage.width = canvas.width;
          tempImage.height = canvas.height;
          tempImage.getContext('2d')?.drawImage(canvas, 0, 0);
        }

        canvas.width = width;
        canvas.height = height;

        if (tempImage && ctx) {
          ctx.drawImage(tempImage, 0, 0, width, height);
        }
      }
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    syncCanvasSize();
    const container = containerRef.current;
    const observer = typeof ResizeObserver !== 'undefined' && container
      ? new ResizeObserver(() => syncCanvasSize())
      : null;
    if (observer && container) {
      observer.observe(container);
    }
    window.addEventListener('resize', syncCanvasSize);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', syncCanvasSize);
    };
  }, [isOpen, syncCanvasSize, mode]);

  if (!isOpen) return null;

  const revisionsLeft = maxRevisions - revisionCount;

  const getRelativeCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return null;
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;
    return {
      x: relX * canvas.width,
      y: relY * canvas.height,
      pctX: Math.round(relX * 1000) / 10,
      pctY: Math.round(relY * 1000) / 10,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (mode !== 'revise') return;
    const canvas = canvasRef.current;
    const coords = getRelativeCoords(e);
    if (!canvas || !coords) return;

    if (activeTool === 'pin') {
      const newPinId = pins.length > 0 ? Math.max(...pins.map((p) => p.id)) + 1 : 1;
      const newPin: PinAnnotation = { id: newPinId, x: coords.pctX, y: coords.pctY };
      setPins((prev) => [...prev, newPin]);

      setFeedback((prev) => {
        const marker = `[Điểm ${newPinId}]: `;
        return prev.trim() ? `${prev.trim()}\n${marker}` : marker;
      });
      return;
    }

    if (activeTool === 'draw') {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      try {
        const snapshot = ctx.getImageData(0, 0, canvas.width, canvas.height);
        strokeHistoryRef.current.push(snapshot);
        if (strokeHistoryRef.current.length > 20) strokeHistoryRef.current.shift();
      } catch {
        // ignore
      }

      isDrawingRef.current = true;
      ctx.beginPath();
      ctx.moveTo(coords.x, coords.y);
      ctx.strokeStyle = '#FF3344';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      setHasDrawn(true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (mode !== 'revise' || activeTool !== 'draw' || !isDrawingRef.current) return;
    const canvas = canvasRef.current;
    const coords = getRelativeCoords(e);
    if (!canvas || !coords) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.lineTo(coords.x, coords.y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    if (isDrawingRef.current) {
      isDrawingRef.current = false;
    }
  };

  const handleUndo = () => {
    if (activeTool === 'draw') {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const previous = strokeHistoryRef.current.pop();
      if (previous) {
        ctx.putImageData(previous, 0, 0);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        setHasDrawn(false);
      }
    } else if (pins.length > 0) {
      setPins((prev) => prev.slice(0, prev.length - 1));
    }
  };

  const handleClearAll = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    strokeHistoryRef.current = [];
    setPins([]);
    setHasDrawn(false);
    setDismissedSavedRedline(true);
  };

  const removePin = (id: number) => {
    setPins((prev) => prev.filter((p) => p.id !== id));
  };

  const handleStandardizeFeedback = async () => {
    if (!feedback.trim()) return;
    setIsStandardizing(true);
    try {
      const res = await aiService.standardizeRevision({ feedback });
      if (res?.content) {
        setFeedback(res.content);
      }
    } catch (err) {
      console.error('Failed to standardize revision', err);
      toast.error('Không thể chuẩn hóa phản hồi lúc này.');
    } finally {
      setIsStandardizing(false);
    }
  };

  const handleApprove = async () => {
    setIsSubmitting(true);
    try {
      await commissionService.approveMilestone(commissionId, milestoneId);
      if (onSuccess) onSuccess({ action: 'approved' });
    } catch (error) {
      console.error(error);
      toast.error(extractErrorMessage(error, 'Không thể phê duyệt cột mốc. Vui lòng thử lại.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRequestRevision = async () => {
    if (!feedback.trim()) {
      toast.error('Vui lòng nhập nội dung góp ý cần chỉnh sửa.');
      return;
    }
    setIsSubmitting(true);
    try {
      let redlineDataUrl: string | undefined = undefined;
      const canvas = canvasRef.current;
      if (canvas && hasDrawn) {
        redlineDataUrl = canvas.toDataURL('image/png');
      }

      const annotationsJson = pins.length > 0 ? JSON.stringify(pins) : undefined;

      await commissionService.requestRevision(
        commissionId,
        milestoneId,
        feedback.trim(),
        redlineDataUrl,
        annotationsJson
      );
      if (onSuccess) onSuccess({ action: 'revision_requested', feedback: feedback.trim() });
    } catch (error) {
      console.error(error);
      toast.error(
        extractErrorMessage(
          error,
          'Gửi yêu cầu chỉnh sửa thất bại. Có thể bạn đã vượt quá số lần sửa tối đa.'
        )
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-[#0B0D12]/45 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-5xl bg-white border border-[#E7E9EE] rounded-lg shadow-2xl overflow-hidden flex flex-col md:flex-row max-h-[90vh]">

        {/* Left Side: Protected Image Viewer + Zoom + Redline Canvas */}
        <div className="w-full md:w-3/5 bg-[#F9FAFB] border-r border-[#E7E9EE] p-5 flex flex-col justify-center items-center relative min-h-[360px] overflow-hidden select-none">
          {/* Top-Left Badge */}
          <div className="absolute top-4 left-4 z-30 flex items-center gap-2">
            <div className="bg-white px-2.5 py-1 rounded-lg border border-[#E7E9EE] shadow-sm flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#067647]" />
              <span className="text-[10px] text-[#067647] font-semibold tracking-wide uppercase">
                Bản xem trước có thủy vân
              </span>
            </div>
          </div>

          {/* Top-Right Zoom Controls */}
          <div className="absolute top-4 right-4 z-30 flex items-center gap-1 bg-white border border-[#E7E9EE] rounded-lg p-1 shadow-sm">
            <button
              type="button"
              onClick={() => setZoomScale((prev) => Math.max(1, Math.round((prev - 0.25) * 100) / 100))}
              disabled={zoomScale <= 1}
              className="p-1.5 rounded-lg text-[#5C6578] hover:text-[#0B0D12] hover:bg-[#F5F6F8] transition disabled:opacity-30"
              title="Thu nhỏ"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 text-[11px] font-mono font-bold text-[#475467] min-w-[44px] text-center">
              {Math.round(zoomScale * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoomScale((prev) => Math.min(2.5, Math.round((prev + 0.25) * 100) / 100))}
              disabled={zoomScale >= 2.5}
              className="p-1.5 rounded-lg text-[#5C6578] hover:text-[#0B0D12] hover:bg-[#F5F6F8] transition disabled:opacity-30"
              title="Phóng to tranh"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            {zoomScale > 1 && (
              <button
                type="button"
                onClick={() => setZoomScale(1)}
                className="p-1.5 rounded-lg text-[#5C6578] hover:text-[#0B0D12] hover:bg-[#F5F6F8] transition"
                title="Đặt lại 100%"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Scrollable Zoom Viewport */}
          <div className="w-full h-[65vh] overflow-auto flex items-center justify-center rounded-lg">
            <div
              ref={containerRef}
              style={{
                transform: `scale(${zoomScale})`,
                transformOrigin: 'center center',
              }}
              className="relative w-full h-full flex items-center justify-center rounded-lg border border-[#E7E9EE] bg-white overflow-hidden shadow-sm transition-transform duration-150"
            >
              {wipPreviewUrl ? (
                <div className="relative z-0 isolate w-full h-full pointer-events-none">
                  <ProtectedArtworkViewer
                    artworkId={milestoneId || commissionId}
                    fallbackImageUrl={wipPreviewUrl}
                    alt="Milestone Preview"
                    fitMode="contain"
                    skipViewSession
                    showWatermarkBadge={false}
                    className="h-full w-full bg-white"
                  />
                </div>
              ) : (
                <p className="text-[#5C6578] text-sm">Chưa có bản xem trước.</p>
              )}

              {/* Saved Redline Image Layer (for Creator or Historical view) */}
              {revisionFeedbackImageUrl && showRedlineLayer && !dismissedSavedRedline && (isCreator || mode === 'view') && (
                <Image
                  src={revisionFeedbackImageUrl}
                  alt="Client Redline Layer"
                  fill
                  unoptimized
                  className="absolute inset-0 w-full h-full object-contain pointer-events-none z-20"
                />
              )}

              {/* Active Drawing Canvas Layer (Client Revise Mode) */}
              {mode === 'revise' && showRedlineLayer && (
                <canvas
                  ref={canvasRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  className="absolute inset-0 w-full h-full z-30 cursor-crosshair"
                />
              )}

              {/* Pin Badges Overlay */}
              {showRedlineLayer &&
                pins.map((pin) => (
                  <div
                    key={pin.id}
                    style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (mode === 'revise') removePin(pin.id);
                    }}
                    title={mode === 'revise' ? `Điểm ${pin.id} (Bấm để xóa điểm)` : `Điểm ${pin.id}`}
                    className="absolute -translate-x-1/2 -translate-y-1/2 z-40 flex items-center justify-center w-7 h-7 rounded-full bg-[#B42318] text-[#FFFFFF] font-bold text-xs shadow-lg border-2 border-[#FFFFFF] select-none cursor-pointer group hover:scale-125 transition-transform"
                  >
                    <span>{pin.id}</span>
                    {mode === 'revise' && (
                      <span className="absolute -top-1.5 -right-1.5 hidden group-hover:flex w-4 h-4 bg-[#0B0D12] rounded-full items-center justify-center text-[10px] text-[#FFFFFF] border border-[#FFFFFF]">
                        ×
                      </span>
                    )}
                  </div>
                ))}
            </div>
          </div>

          {/* Redline Visibility Toggle (Bottom-Right corner of viewer) */}
          {(((revisionFeedbackImageUrl && !dismissedSavedRedline && (isCreator || mode === 'view')) || hasDrawn || pins.length > 0)) && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowRedlineLayer((prev) => !prev);
              }}
              title={showRedlineLayer ? 'Ẩn nét vẽ Redline' : 'Hiện nét vẽ Redline'}
              className={`absolute bottom-4 right-4 z-30 w-8 h-8 rounded-lg border flex items-center justify-center transition-all shadow-sm ${
                showRedlineLayer
                  ? 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]'
                  : 'bg-white text-[#5C6578] border-[#E7E9EE] hover:text-[#0B0D12] hover:bg-[#F5F6F8]'
              }`}
            >
              {showRedlineLayer ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            </button>
          )}

          {/* Floating Toolbar when in Revise Mode */}
          {mode === 'revise' && (
            <div className="absolute bottom-4 z-50 flex items-center gap-1 p-1.5 bg-white border border-[#E7E9EE] rounded-lg shadow-lg">
              <button
                type="button"
                onClick={() => setActiveTool('pin')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                  activeTool === 'pin'
                    ? 'bg-[#882221] text-white'
                    : 'text-[#5C6578] hover:text-[#0B0D12] hover:bg-[#F5F6F8]'
                }`}
                title="Bấm lên tranh để đánh dấu điểm cần chỉnh sửa"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Ghim vị trí ({pins.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTool('draw')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                  activeTool === 'draw'
                    ? 'bg-[#882221] text-white'
                    : 'text-[#5C6578] hover:text-[#0B0D12] hover:bg-[#F5F6F8]'
                }`}
                title="Vẽ nét đỏ khoanh vùng lên tranh"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Bút đỏ</span>
              </button>

              <div className="w-[1px] h-4 bg-[#E7E9EE] mx-1" />

              <button
                type="button"
                onClick={handleUndo}
                className="p-1.5 rounded-md text-[#5C6578] hover:text-[#0B0D12] hover:bg-[#F5F6F8] transition-colors"
                title="Hoàn tác nét vẽ / ghim gần nhất"
              >
                <Undo2 className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleClearAll}
                className="p-1.5 rounded-md text-[#5C6578] hover:text-[#B42318] hover:bg-[#FEF3F2] transition-colors"
                title="Xóa tất cả nét vẽ & ghim"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Right Side: Actions & Feedback */}
        <div className="w-full md:w-2/5 flex flex-col justify-between overflow-y-auto bg-white">
          <div className="px-5 py-3.5 border-b border-[#E7E9EE] bg-[#F9FAFB] flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#0B0D12]">Kiểm tra &amp; Duyệt cột mốc</h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="w-8 h-8 rounded-lg bg-white border border-[#E7E9EE] text-[#5C6578] hover:bg-[#F5F6F8] hover:text-[#0B0D12] flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 flex-1 space-y-4">
            {isCreator ? (
              <div className="space-y-4 text-sm text-[#5C6578]">
                <div className="p-4 bg-[#FFFAEB] border border-[#FEC84B] rounded-lg space-y-2">
                  <div className="flex items-center gap-2 text-[#B54708] font-semibold text-xs uppercase">
                    <MessageSquare className="w-4 h-4 text-[#B54708]" />
                    <span>Góp ý chỉnh sửa từ khách hàng:</span>
                  </div>
                  <p className="whitespace-pre-wrap text-sm text-[#344054] leading-relaxed">
                    {revisionFeedback || 'Đang chờ khách hàng duyệt bản vẽ.'}
                  </p>
                  {pins.length > 0 && (
                    <p className="text-[11px] text-[#B54708] pt-2 border-t border-[#FEC84B]">
                      * Khách có ghim <strong>{pins.length} vị trí</strong> trên tranh. Bấm nút Redline ở góc dưới để bật/tắt xem điểm ghim.
                    </p>
                  )}
                </div>
                {milestoneStatus === 'RevisionRequested' ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenSubmitModal?.();
                    }}
                    className="w-full h-9 rounded-[9px] bg-[#882221] hover:bg-[#721C1B] px-4 text-[13px] font-semibold text-white shadow-sm transition-colors"
                  >
                    Nộp bản chỉnh sửa mới
                  </button>
                ) : null}
              </div>
            ) : commissionStatus !== 'InProgress' || (milestoneStatus && milestoneStatus !== 'Submitted') ? (
              <div className="p-4 bg-[#F9FAFB] border border-[#E7E9EE] rounded-lg text-xs text-[#475467] leading-relaxed">
                {commissionStatus === 'Disputed'
                  ? 'Đơn hàng đang trong trạng thái tranh chấp, tạm khóa phê duyệt hoặc yêu cầu chỉnh sửa.'
                  : 'Chỉ có thể duyệt hoặc yêu cầu chỉnh sửa khi bản vẽ đang chờ duyệt.'}
              </div>
            ) : mode === 'view' ? (
              <div className="space-y-3.5">
                <div className="p-4 bg-white border border-[#E7E9EE] rounded-lg space-y-3">
                  <div className="flex items-start gap-2.5">
                    <div className="w-7 h-7 rounded-md bg-[#ECFDF3] border border-[#ABEFC6] text-[#067647] flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-[13px] font-semibold text-[#0B0D12]">Phê duyệt bản phác thảo này</h4>
                      <p className="text-xs text-[#475467] mt-0.5 leading-relaxed">
                        Nếu bạn hài lòng với bản phác thảo, hãy phê duyệt để giải ngân cho cột mốc này và mở khóa giai đoạn tiếp theo.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleApprove}
                    disabled={isSubmitting}
                    className="w-full h-9 rounded-[9px] text-[13px] font-semibold bg-[#067647] hover:bg-[#05603A] text-white shadow-sm transition-colors disabled:opacity-45"
                  >
                    {isSubmitting ? 'Đang phê duyệt...' : 'Phê duyệt & Giải ngân'}
                  </button>
                </div>

                <div className="p-4 bg-white border border-[#E7E9EE] rounded-lg space-y-3">
                  <div className="flex items-start gap-2.5">
                    <div className="w-7 h-7 rounded-md bg-[#F7ECEC] border border-[#E9CDCC] text-[#882221] flex items-center justify-center shrink-0">
                      <MessageSquare className="w-4 h-4" />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-[13px] font-semibold text-[#0B0D12]">Yêu cầu chỉnh sửa (Redline)</h4>
                        <span className="text-[11px] font-mono font-medium text-[#5C6578] bg-[#F5F6F8] px-2 py-0.5 rounded">
                          {revisionsLeft}/{maxRevisions} lượt
                        </span>
                      </div>
                      <p className="text-xs text-[#475467] mt-0.5 leading-relaxed">
                        Chưa ưng ý? Bạn có thể khoanh vùng, ghim điểm trực tiếp lên tranh và yêu cầu họa sĩ chỉnh sửa.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMode('revise')}
                    disabled={revisionsLeft <= 0}
                    className="w-full h-9 rounded-[9px] text-[13px] font-semibold bg-[#882221] hover:bg-[#721C1B] text-white shadow-sm transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {revisionsLeft > 0 ? 'Mở Redline Canvas & Góp ý' : 'Đã hết lượt sửa miễn phí'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4 animate-fadeIn">
                <div className="p-3 bg-[#F9FAFB] border border-[#E7E9EE] rounded-lg text-xs text-[#475467] leading-relaxed">
                  <strong className="text-[#0B0D12]">Mẹo:</strong> Dùng công cụ <strong className="text-[#882221]">Ghim vị trí</strong> hoặc <strong className="text-[#882221]">Bút đỏ</strong> bên khung tranh để đánh dấu trực tiếp chỗ cần sửa.
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <label className="text-[11px] font-semibold text-[#5C6578] uppercase tracking-wider flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-[#882221]" /> Chi tiết cần sửa đổi
                    </label>
                    <button
                      type="button"
                      disabled={isStandardizing || !feedback.trim()}
                      onClick={handleStandardizeFeedback}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E9CDCC] bg-[#F7ECEC] hover:bg-[#F1DDDC] text-[#882221] px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      title="AI chuyển đổi phản hồi của bạn thành danh mục cần kiểm kỹ thuật rõ ràng cho họa sĩ"
                    >
                      {isStandardizing ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#882221]" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5 text-[#882221]" />
                      )}
                      <span>{isStandardizing ? 'Đang chuẩn hóa…' : 'AI Chuẩn hóa'}</span>
                    </button>
                  </div>
                  <textarea
                    rows={6}
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    placeholder="Ví dụ: [Điểm 1]: Chỉnh lại ánh sáng phần tóc cho mềm hơn..."
                    className="w-full p-3.5 bg-white border border-[#E7E9EE] rounded-lg text-sm text-[#0B0D12] placeholder:text-[#5C6578] focus:outline-none focus:border-[#E9CDCC] focus:ring-2 focus:ring-[#882221]/15"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setMode('view')}
                    className="flex-1 h-9 rounded-[9px] text-[13px] font-semibold border border-[#E7E9EE] bg-white text-[#0B0D12] hover:bg-[#F5F6F8] transition-colors"
                  >
                    Quay lại
                  </button>
                  <button
                    type="button"
                    onClick={handleRequestRevision}
                    disabled={isSubmitting || !feedback.trim()}
                    className="flex-1 h-9 rounded-[9px] text-[13px] font-semibold bg-[#882221] hover:bg-[#721C1B] text-white shadow-sm transition-colors disabled:opacity-45"
                  >
                    {isSubmitting ? 'Đang gửi...' : 'Gửi yêu cầu sửa'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
