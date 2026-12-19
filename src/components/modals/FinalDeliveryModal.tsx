'use client';

import React, { useState, useRef, useMemo, useEffect } from 'react';
import Image from 'next/image';
import {
  X,
  Upload,
  CheckCircle2,
  Clock,
  Printer,
  RefreshCw,
  Search,
  Grid,
  List,
  Plus,
  Trash2,
  HardDrive,
  FolderOpen,
  Download,
  File,
  Eye,
  Layers,
} from 'lucide-react';
import { commissionService } from '@/services/commission.service';
import { getApiErrorMessage } from '@/lib/api-error';
import { formatUniformDate, formatUniformTime } from '@/lib/date-utils';
import {
  inspectArtworkLayers,
  revokeArtworkLayerReportUrls,
  type ArtworkLayerReport,
} from '@/lib/artwork-layer-inspector';
import type { Commission, CommissionStatus } from '@/types/commission.types';
import { ProtectedArtworkViewer } from '@/features/marketplace/components/protected-artwork-viewer';
import DigitalCertificateModal from './DigitalCertificateModal';
import DeliverableLayerModal from './DeliverableLayerModal';

export interface DriveFileItem {
  id: string;
  name: string;
  size: number; // bytes
  sha256?: string;
  type: 'psd' | 'image' | 'zip' | 'pdf' | 'other';
  extension: string;
  updatedAt: string;
  previewUrl?: string | null;
  isCertificate?: boolean;
}

export interface FinalDeliveryActionResult {
  action: 'delivered' | 'deleted' | 'completed';
  summary?: string;
}

interface FinalDeliveryModalProps {
  isOpen: boolean;
  onClose: () => void;
  commissionId: string;
  isCreator?: boolean;
  commissionStatus?: CommissionStatus;
  commission?: Commission | null;
  onOpenReviewModal?: () => void;
  onSuccess?: (result: FinalDeliveryActionResult) => void;
}

function formatFileSize(bytes: number): string {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

const MAX_FINAL_TOTAL_BYTES = 1024 * 1024 * 1024; // 1 GB
const ALLOWED_FINAL_EXTENSIONS = [
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.psd',
  '.psb',
  '.pdf',
  '.ai',
  '.clip',
  '.sai',
  '.sai2',
  '.kra',
  '.procreate',
  '.blend',
  '.zip',
] as const;
const ALLOWED_FINAL_ACCEPT = ALLOWED_FINAL_EXTENSIONS.join(',');

function getFileType(filename: string): 'psd' | 'image' | 'zip' | 'pdf' | 'other' {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  if (['psd', 'psb', 'ai', 'clip', 'sai', 'sai2', 'kra', 'procreate', 'blend'].includes(ext)) return 'psd';
  if (['png', 'jpg', 'jpeg', 'webp', 'bmp'].includes(ext)) return 'image';
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) return 'zip';
  if (ext === 'pdf') return 'pdf';
  return 'other';
}

function isFileInspectable(name: string): boolean {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return Boolean(ext);
}

function getInspectButtonLabel(name: string, compact = false): string {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  if (['psd', 'psb', 'ai', 'pdf', 'clip', 'sai', 'sai2', 'kra', 'procreate', 'blend'].includes(ext)) {
    return compact ? 'Layer' : 'Xem trước & Layer';
  }
  if (ext === 'zip') {
    return compact ? 'Chi tiết' : 'Chi tiết gói ZIP';
  }
  return compact ? 'Thông số' : 'Thông số & Xem trước';
}

export default function FinalDeliveryModal({
  isOpen,
  onClose,
  commissionId,
  isCreator = true,
  commissionStatus = 'InProgress',
  commission,
  onOpenReviewModal,
  onSuccess,
}: FinalDeliveryModalProps) {
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'psd' | 'image' | 'zip' | 'pdf'>('all');
  const [stagedUploads, setStagedUploads] = useState<File[]>([]);
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [isLoadingFiles, setIsLoadingFiles] = useState(isOpen);
  const [manifestLoadError, setManifestLoadError] = useState<string | null>(null);
  const [manifestRetryNonce, setManifestRetryNonce] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const [downloadingFileId, setDownloadingFileId] = useState<string | null>(null);
  const [deletingFileId, setDeletingFileId] = useState<string | null>(null);
  const [manifestVersion, setManifestVersion] = useState('');
  const [inspectedConfirmed, setInspectedConfirmed] = useState(false);
  const [downloadedVersion, setDownloadedVersion] = useState('');
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [downloadExpiresAt, setDownloadExpiresAt] = useState<string | null>(null);
  const [activeDownload, setActiveDownload] = useState<{ url: string; fileName: string } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [, setUploaded] = useState(false);
  const [showCertPreview, setShowCertPreview] = useState(false);
  const [previewLightboxFile, setPreviewLightboxFile] = useState<DriveFileItem | null>(null);
  const [layerModalOpen, setLayerModalOpen] = useState(false);
  const [layerModalFileName, setLayerModalFileName] = useState('');
  const [layerLoading, setLayerLoading] = useState(false);
  const [layerError, setLayerError] = useState<string | null>(null);
  const [layerReport, setLayerReport] = useState<ArtworkLayerReport | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const canUploadDeliverables = isCreator && (commissionStatus === 'InProgress' || commissionStatus === 'Delivered');

  // Derived real data from commission
  const artworkTitle = commission?.title?.trim() || 'Tác phẩm họa sĩ';
  const fileBaseName = useMemo(() => {
    return (
      artworkTitle
        .replace(/[^a-zA-Z0-9_\-\s]/g, '')
        .trim()
        .replace(/\s+/g, '_') || 'Artwork'
    );
  }, [artworkTitle]);
  const certYear = commission?.createdAt ? new Date(commission.createdAt).getFullYear() : 2026;
  const certCode = `COA-${certYear}-DILL-${(commission?.id || commissionId || '99824').slice(0, 8).toUpperCase()}`;

  const applyManifestToDrive = React.useCallback(
    (manifest?: {
      version: string;
      files: Array<{ id: string; name: string; sizeBytes: number; sha256: string; uploadedAt: string; previewUrl?: string | null }>;
    } | null) => {
      const list: DriveFileItem[] = (manifest?.files ?? []).map((f) => ({
        id: f.id,
        name: f.name,
        size: f.sizeBytes,
        sha256: f.sha256,
        type: getFileType(f.name),
        extension: f.name.split('.').pop()?.toLowerCase() || 'file',
        updatedAt: f.uploadedAt,
        previewUrl: f.previewUrl ?? null,
      }));
      if (commissionStatus === 'Completed') {
        list.push({
          id: `file-cert-${commissionId}`,
          name: `Certificate_${certCode}.pdf`,
          size: 0,
          type: 'pdf',
          extension: 'pdf',
          updatedAt: commission?.createdAt || new Date().toISOString(),
          isCertificate: true,
        });
      }
      const nextVer = manifest?.version ?? '';
      setManifestVersion((prev) => {
        if (prev && prev !== nextVer) setInspectedConfirmed(false);
        return nextVer;
      });
      setFiles(list);
      try {
        if (nextVer && localStorage.getItem(`dil_dl_ver_${commissionId}`) === nextVer) {
          setDownloadedVersion(nextVer);
        } else {
          setDownloadedVersion('');
        }
      } catch { }
    },
    [commissionId, certCode, commissionStatus, commission?.createdAt]
  );

  // Hydrate real unbundled deliverables manifest from backend
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        setIsLoadingFiles(true);
        setManifestLoadError(null);
      }
    });
    commissionService
      .getDeliverables(commissionId)
      .then((manifest) => {
        if (!cancelled) {
          setManifestLoadError(null);
          applyManifestToDrive(manifest);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          applyManifestToDrive(null);
          setManifestLoadError(
            getApiErrorMessage(err, 'Không thể tải danh sách tệp bàn giao. Vui lòng thử lại sau.')
          );
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingFiles(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, commissionId, manifestRetryNonce, applyManifestToDrive]);

  useEffect(() => {
    if (!isOpen || !downloadExpiresAt) return;
    const targetMs = new Date(downloadExpiresAt).getTime();
    if (Number.isNaN(targetMs)) return;
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= targetMs) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, downloadExpiresAt]);

  const stageIncomingFiles = (incoming: File[]) => {
    const rejected: string[] = [];
    const oversized: string[] = [];
    const accepted: File[] = [];
    let runningBytes = stagedUploads.reduce((sum, f) => sum + f.size, 0);

    for (const file of incoming) {
      const dotIdx = file.name.lastIndexOf('.');
      const ext = dotIdx >= 0 ? file.name.slice(dotIdx).toLowerCase() : '';
      if (!ext || !(ALLOWED_FINAL_EXTENSIONS as readonly string[]).includes(ext) || file.size <= 0) {
        rejected.push(file.name);
        continue;
      }
      if (runningBytes + file.size > MAX_FINAL_TOTAL_BYTES) {
        oversized.push(file.name);
        continue;
      }
      runningBytes += file.size;
      accepted.push(file);
    }

    const warnings: string[] = [];
    if (rejected.length > 0) {
      warnings.push(`Không hỗ trợ hoặc tệp rỗng (chỉ nhận PNG, JPG, WEBP, PSD, PSB, AI, CLIP, SAI, SAI2, KRA, PROCREATE, BLEND, PDF, ZIP): ${rejected.join(', ')}`);
    }
    if (oversized.length > 0) {
      warnings.push(`Tổng dung lượng vượt quá 1 GB: ${oversized.join(', ')}`);
    }
    setDownloadError(warnings.length > 0 ? warnings.join(' • ') : null);

    if (accepted.length > 0) {
      setStagedUploads((prev) => [...prev, ...accepted]);
    }
  };

  // Handle Multi-file Selection by Creator
  const handleSelectFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canUploadDeliverables) return;
    if (e.target.files && e.target.files.length > 0) {
      stageIncomingFiles(Array.from(e.target.files));
      e.target.value = '';
    }
  };

  const handleDropFiles = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    if (!canUploadDeliverables) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      stageIncomingFiles(Array.from(e.dataTransfer.files));
    }
  };

  const markVersionDownloaded = () => {
    if (!manifestVersion) return;
    setDownloadedVersion(manifestVersion);
    try {
      localStorage.setItem(`dil_dl_ver_${commissionId}`, manifestVersion);
    } catch { }
  };

  // Upload all staged files individually (no forced zipping) so Creator can freely add/remove until Client completes
  const handleUploadStagedFiles = async () => {
    if (stagedUploads.length === 0 || !canUploadDeliverables) return;
    setIsUploading(true);
    setDownloadError(null);

    try {
      const summary = stagedUploads.map((f) => `${f.name} (${formatFileSize(f.size)})`).join(', ');
      await commissionService.deliverFinal(commissionId, stagedUploads);
      const updatedManifest = await commissionService.getDeliverables(commissionId);
      applyManifestToDrive(updatedManifest);
      setStagedUploads([]);
      setUploaded(true);

      onSuccess?.({ action: 'delivered', summary: `${stagedUploads.length} tệp: ${summary}` });
    } catch (error) {
      console.error(error);
      setDownloadError(getApiErrorMessage(error, 'Tải lên bàn giao thất bại. Vui lòng kiểm tra định dạng tệp và thử lại.'));
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemoveStagedFile = (index: number) => {
    setStagedUploads((prev) => prev.filter((_, i) => i !== index));
  };

  const deliverableCount = files.filter((f) => !f.isCertificate).length;

  const handleDeleteDriveFile = async (item: DriveFileItem) => {
    if (!canUploadDeliverables || commissionStatus !== 'Delivered' || item.isCertificate) return;
    if (deliverableCount <= 1) {
      setDownloadError('Phải giữ lại ít nhất 1 tệp bàn giao. Hãy tải tệp mới lên trước khi xóa tệp cũ.');
      return;
    }
    setDeletingFileId(item.id);
    setDownloadError(null);
    try {
      const updatedManifest = await commissionService.deleteDeliverable(commissionId, item.id);
      applyManifestToDrive(updatedManifest);
      onSuccess?.({ action: 'deleted', summary: item.name });
    } catch (err) {
      setDownloadError(getApiErrorMessage(err, 'Không thể xóa tệp khỏi kho bàn giao.'));
    } finally {
      setDeletingFileId(null);
    }
  };

  const triggerDownload = (url: string, fileName: string, expiresAt: string) => {
    window.setTimeout(() => setNowMs(Date.now()), 0);
    setDownloadExpiresAt(expiresAt);
    setActiveDownload({ url, fileName });
    setCopiedLink(false);
    markVersionDownloaded();

    // Hidden iframe avoids popup blockers after async await while Content-Disposition: attachment triggers download safely
    const iframe = document.createElement('iframe');
    iframe.style.display = 'none';
    iframe.src = url;
    document.body.appendChild(iframe);
    window.setTimeout(() => iframe.remove(), 60_000);
  };

  const handleDownloadFile = async (item: DriveFileItem) => {
    if (item.isCertificate) {
      setShowCertPreview(true);
      return;
    }

    setDownloadingFileId(item.id);
    setDownloadError(null);
    try {
      const { downloadUrl, expiresAt } = await commissionService.getFinalDownloadUrl(commissionId, item.id);
      triggerDownload(downloadUrl, item.name, expiresAt);
    } catch (error) {
      setDownloadExpiresAt(null);
      setActiveDownload(null);
      setDownloadError(
        getApiErrorMessage(
          error,
          'Không thể tạo liên kết tải. Có thể họa sĩ chưa upload tệp lên máy chủ hoặc liên kết hết hạn.'
        )
      );
    } finally {
      setDownloadingFileId(null);
    }
  };

  const handleDownloadAllZip = async () => {
    setDownloadingFileId('all-zip');
    setDownloadError(null);
    try {
      const { downloadUrl, expiresAt } = await commissionService.getFinalDownloadUrl(commissionId);
      triggerDownload(downloadUrl, `${fileBaseName}_Deliverables.zip`, expiresAt);
    } catch (error) {
      setDownloadExpiresAt(null);
      setActiveDownload(null);
      setDownloadError(
        getApiErrorMessage(error, 'Chưa thể tạo gói tải toàn bộ. Vui lòng thử lại sau.')
      );
    } finally {
      setDownloadingFileId(null);
    }
  };

  const handleInspectStagedFile = async (staged: File) => {
    revokeArtworkLayerReportUrls(layerReport);
    setLayerModalFileName(staged.name);
    setLayerModalOpen(true);
    setLayerLoading(true);
    setLayerError(null);
    setLayerReport(null);
    try {
      const report = await inspectArtworkLayers(staged);
      setLayerReport(report);
    } catch (err) {
      setLayerError(getApiErrorMessage(err, 'Không thể đọc cấu trúc layer từ tệp này.'));
    } finally {
      setLayerLoading(false);
    }
  };

  const handleInspectDriveFile = async (fileItem: DriveFileItem) => {
    revokeArtworkLayerReportUrls(layerReport);
    setLayerModalFileName(fileItem.name);
    setLayerModalOpen(true);
    setLayerLoading(true);
    setLayerError(null);
    setLayerReport(null);
    try {
      const buffer = await commissionService.streamDeliverableFile(commissionId, fileItem.id);
      const report = await inspectArtworkLayers({
        buffer,
        fileName: fileItem.name,
        fileSize: fileItem.size || buffer.byteLength,
      });
      setLayerReport(report);
    } catch (err) {
      setLayerError(getApiErrorMessage(err, 'Không thể tải hoặc phân tích cấu trúc layer của tệp này.'));
    } finally {
      setLayerLoading(false);
    }
  };

  const handleCompleteCommission = async () => {
    if (!inspectedConfirmed) {
      setDownloadError('Vui lòng tải kiểm tra kỹ toàn bộ tệp và đánh dấu xác nhận trước khi hoàn tất đơn hàng.');
      return;
    }
    setIsCompleting(true);
    setDownloadError(null);
    try {
      await commissionService.complete(commissionId, manifestVersion || undefined);
      onSuccess?.({ action: 'completed' });
    } catch (err) {
      setDownloadError(getApiErrorMessage(err, 'Không thể hoàn tất nghiệm thu. Danh sách tệp có thể vừa được cập nhật.'));
      setInspectedConfirmed(false);
      commissionService.getDeliverables(commissionId).then(applyManifestToDrive).catch(() => null);
    } finally {
      setIsCompleting(false);
    }
  };

  const filteredFiles = files.filter((f) => {
    const matchesSearch = f.name.toLowerCase().includes(searchQuery.toLowerCase().trim());
    const matchesType = typeFilter === 'all' || f.type === typeFilter;
    return matchesSearch && matchesType;
  });

  const totalDriveSize = files.reduce((acc, f) => acc + (f.isCertificate ? 0 : f.size || 0), 0);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-6 bg-[#0B0D12]/45 backdrop-blur-sm animate-fadeIn">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (isCreator) setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDropFiles}
        className={`relative w-full max-w-5xl bg-white border ${
          isDragOver ? 'border-[#882221] shadow-[0_0_24px_rgba(136,34,33,0.18)]' : 'border-[#E7E9EE]'
        } rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[92vh] transition-all`}
      >
        {/* DRIVE HEADER BAR */}
        <div className="px-5 py-3.5 border-b border-[#E7E9EE] flex flex-wrap items-center justify-between gap-3 bg-[#F9FAFB]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#F7ECEC] border border-[#E9CDCC] flex items-center justify-center text-[#882221]">
              <HardDrive className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-[#0B0D12] flex items-center gap-1.5">
                  <FolderOpen className="w-4 h-4 text-[#882221]" /> Kho Tệp Bàn giao (Deliverables Drive) </span>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#ECFDF3] border border-[#ABEFC6] text-[#067647]">
                  {deliverableCount} tệp{files.some((f) => f.isCertificate) ? ' (+ COA)' : ''} • {formatFileSize(totalDriveSize)}
                </span>
              </div>
              <p className="text-xs text-[#5C6578] mt-0.5"> Đơn hàng: <strong className="text-[#344054] font-medium">{artworkTitle}</strong> • Mã #{commissionId.slice(0, 8)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* View Mode Toggle */}
            <div className="flex items-center bg-white p-0.5 rounded-lg border border-[#E7E9EE] shadow-xs">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-md transition-colors ${
                  viewMode === 'grid' ? 'bg-[#F7ECEC] text-[#882221]' : 'text-[#5C6578] hover:text-[#0B0D12]'
                }`}
                title="Dạng ô lưới"
              >
                <Grid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`p-1.5 rounded-md transition-colors ${
                  viewMode === 'list' ? 'bg-[#F7ECEC] text-[#882221]' : 'text-[#5C6578] hover:text-[#0B0D12]'
                }`}
                title="Dạng danh sách"
              >
                <List className="w-4 h-4" />
              </button>
            </div>

            {/* Creator Upload Trigger */}
            {canUploadDeliverables && (
              <>
                <input
                  type="file"
                  multiple
                  accept={ALLOWED_FINAL_ACCEPT}
                  ref={fileInputRef}
                  onChange={handleSelectFiles}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-9 px-3.5 rounded-[9px] bg-[#882221] hover:bg-[#721C1B] text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors"
                >
                  <Plus className="w-4 h-4" /> Thêm tệp </button>
              </>
            )}

            {/* Download All ZIP */}
            <button
              type="button"
              onClick={handleDownloadAllZip}
              disabled={downloadingFileId === 'all-zip' || deliverableCount === 0 || isLoadingFiles}
              className="h-9 px-3.5 rounded-[9px] bg-white hover:bg-[#F5F6F8] text-[#0B0D12] border border-[#E7E9EE] text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors disabled:opacity-45"
            >
              <Download className="w-4 h-4 text-[#882221]" />
              <span className="hidden sm:inline">Tải toàn bộ (.ZIP)</span>
            </button>

            {/* Close Button */}
            <button
              type="button"
              aria-label="Đóng"
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-white border border-[#E7E9EE] text-[#5C6578] hover:text-[#0B0D12] hover:bg-[#F5F6F8] flex items-center justify-center transition-colors ml-0.5"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* DRIVE SEARCH & FILTER TOOLBAR */}
        <div className="px-5 py-3 border-b border-[#E7E9EE] bg-white flex flex-wrap items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search className="w-4 h-4 text-[#5C6578] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Tìm kiếm tệp trong drive..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-9 pl-9 pr-3 rounded-lg bg-white border border-[#E7E9EE] text-xs text-[#0B0D12] placeholder:text-[#5C6578] focus:outline-none focus:border-[#E9CDCC] focus:ring-2 focus:ring-[#882221]/10"
            />
          </div>

          {/* Type Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto text-[11px]">
            <button
              type="button"
              onClick={() => setTypeFilter('all')}
              className={`px-2.5 py-1 rounded-full border font-medium transition-colors ${
                typeFilter === 'all'
                  ? 'bg-[#F7ECEC] text-[#882221] border-[#E9CDCC] font-semibold'
                  : 'bg-white text-[#475467] border-[#E7E9EE] hover:border-[#E9CDCC] hover:text-[#882221]'
              }`}
            >
              Tất cả ({files.length})
            </button>
            <button
              type="button"
              onClick={() => setTypeFilter('psd')}
              className={`px-2.5 py-1 rounded-full border font-medium transition-colors ${
                typeFilter === 'psd'
                  ? 'bg-[#EFF8FF] text-[#175CD3] border-[#B2DDFF] font-semibold'
                  : 'bg-white text-[#475467] border-[#E7E9EE] hover:border-[#B2DDFF] hover:text-[#175CD3]'
              }`}
            >
              Master PSD/AI ({files.filter((f) => f.type === 'psd').length})
            </button>
            <button
              type="button"
              onClick={() => setTypeFilter('image')}
              className={`px-2.5 py-1 rounded-full border font-medium transition-colors ${
                typeFilter === 'image'
                  ? 'bg-[#ECFDF3] text-[#067647] border-[#ABEFC6] font-semibold'
                  : 'bg-white text-[#475467] border-[#E7E9EE] hover:border-[#ABEFC6] hover:text-[#067647]'
              }`}
            >
              Hình ảnh PNG ({files.filter((f) => f.type === 'image').length})
            </button>
            <button
              type="button"
              onClick={() => setTypeFilter('zip')}
              className={`px-2.5 py-1 rounded-full border font-medium transition-colors ${
                typeFilter === 'zip'
                  ? 'bg-[#FFFAEB] text-[#B54708] border-[#FEC84B] font-semibold'
                  : 'bg-white text-[#475467] border-[#E7E9EE] hover:border-[#FEC84B] hover:text-[#B54708]'
              }`}
            >
              Nén ZIP ({files.filter((f) => f.type === 'zip').length})
            </button>
            <button
              type="button"
              onClick={() => setTypeFilter('pdf')}
              className={`px-2.5 py-1 rounded-full border font-medium transition-colors ${
                typeFilter === 'pdf'
                  ? 'bg-[#F7ECEC] text-[#882221] border-[#E9CDCC] font-semibold'
                  : 'bg-white text-[#475467] border-[#E7E9EE] hover:border-[#E9CDCC] hover:text-[#882221]'
              }`}
            >
              Chứng chỉ PDF ({files.filter((f) => f.type === 'pdf').length})
            </button>
          </div>
        </div>

        {/* DRIVE CONTENT WORKSPACE */}
        <div className="flex-1 overflow-y-auto p-5 md:p-6 space-y-6">
          {/* Creator Staged Files Banner (If creator dropped/picked new files) */}
          {canUploadDeliverables && stagedUploads.length > 0 && (
            <div className="p-4 rounded-lg bg-[#F7ECEC] border border-[#E9CDCC] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#882221] flex items-center gap-1.5">
                  <Upload className="w-4 h-4" /> Đã chọn {stagedUploads.length} tệp mới để thêm vào Drive
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setStagedUploads([])}
                    className="h-8 px-3 rounded-lg text-xs font-medium text-[#5C6578] hover:text-[#B42318] hover:bg-white transition-colors"
                  > Hủy bỏ </button>
                  <button
                    type="button"
                    onClick={handleUploadStagedFiles}
                    disabled={isUploading}
                    className="h-8 px-3.5 rounded-[9px] bg-[#882221] hover:bg-[#721C1B] text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs disabled:opacity-45"
                  >
                    {isUploading ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Đang tải lên... </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" /> Lưu &amp; Bàn giao vào Drive
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Staged file chips */}
              <div className="flex flex-wrap gap-2">
                {stagedUploads.map((staged, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-[#E7E9EE] text-xs text-[#0B0D12]"
                  >
                    <File className="w-3.5 h-3.5 text-[#882221]" />
                    <span className="font-medium truncate max-w-[160px]">{staged.name}</span>
                    <span className="text-[10px] text-[#5C6578]">({formatFileSize(staged.size)})</span>
                    {isFileInspectable(staged.name) && (
                      <button
                        type="button"
                        onClick={() => void handleInspectStagedFile(staged)}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#F7ECEC] text-[#882221] hover:bg-[#F1DDDC] text-[10px] font-semibold"
                        title="Xem trước & kiểm tra thông số tệp trước khi tải lên"
                      >
                        <Layers className="w-3 h-3" /> {getInspectButtonLabel(staged.name, true)}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveStagedFile(i)}
                      className="text-[#5C6578] hover:text-[#B42318]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Drag & Drop Hint for Creator */}
          {canUploadDeliverables && stagedUploads.length === 0 && (
            <div
              onClick={() => fileInputRef.current?.click()}
              className="p-3.5 rounded-lg border border-dashed border-[#D0D5DD] hover:border-[#882221]/50 bg-[#F9FAFB] hover:bg-[#F7ECEC]/25 text-center cursor-pointer transition-colors"
            >
              <p className="text-xs text-[#5C6578]">
                <span className="text-[#882221] font-semibold">{commissionStatus === 'Delivered' ? '+ Tải lên gói tệp mới để cập nhật bản bàn giao' : '+ Kéo thả nhiều tệp gốc vào đây'}</span> hoặc bấm để chọn tệp (PSD, PSB, AI, CLIP, SAI/SAI2, KRA, PROCREATE, BLEND, PNG, JPG, WEBP, PDF, ZIP — tổng tối đa 1 GB, không cần tự nén ZIP) </p>
            </div>
          )}

          {manifestLoadError && !isLoadingFiles && (
            <div className="p-4 rounded-lg bg-[#FEF3F2] border border-[#FECDCA] flex flex-wrap items-center justify-between gap-3 text-xs text-[#B42318]">
              <div className="space-y-0.5 min-w-0 flex-1">
                <p className="font-semibold">Không thể tải danh sách tệp bàn giao từ máy chủ lưu trữ</p>
                <p className="opacity-90 break-words">{manifestLoadError}</p>
              </div>
              <button
                type="button"
                onClick={() => setManifestRetryNonce((n) => n + 1)}
                className="h-8 px-3 rounded-lg bg-white hover:bg-[#F9FAFB] border border-[#FECDCA] text-[#B42318] font-semibold flex items-center gap-1.5 shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Thử lại
              </button>
            </div>
          )}

          {/* VIEW: GRID VIEW (Google Drive Style Cards) */}
          {!isLoadingFiles && filteredFiles.length > 0 && viewMode === 'grid' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {filteredFiles.map((fileItem) => {
                const isDownloadingThis = downloadingFileId === fileItem.id;

                return (
                  <div
                    key={fileItem.id}
                    className="group bg-white border border-[#E7E9EE] hover:border-[#E9CDCC] rounded-lg p-4 flex flex-col justify-between transition-all duration-150 shadow-xs hover:shadow-md relative"
                  >
                    {/* Top Tag & Delete (if creator) */}
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <span
                        className={`text-[9px] font-bold tracking-wider uppercase px-2 py-0.5 rounded ${
                          fileItem.type === 'psd'
                            ? 'bg-[#175CD3]/15 text-[#175CD3] border border-[#175CD3]/35'
                            : fileItem.type === 'image'
                            ? 'bg-[#067647]/15 text-[#067647] border border-[#067647]/35'
                            : fileItem.type === 'zip'
                            ? 'bg-[#B54708]/15 text-[#B54708] border border-[#B54708]/35'
                            : fileItem.type === 'pdf'
                            ? 'bg-[#882221]/15 text-[#882221] border border-[#882221]/35'
                            : 'bg-[#F5F6F8] text-[#5C6578]'
                        }`}
                      >
                        {fileItem.extension.toUpperCase() || 'FILE'}
                      </span>

                      {canUploadDeliverables && commissionStatus === 'Delivered' && !fileItem.isCertificate && (
                        <button
                          type="button"
                          onClick={() => handleDeleteDriveFile(fileItem)}
                          disabled={deletingFileId === fileItem.id || deliverableCount <= 1}
                          className="opacity-70 group-hover:opacity-100 p-1 text-[#5C6578] hover:text-[#B42318] transition-opacity disabled:opacity-30 disabled:cursor-not-allowed"
                          title={deliverableCount <= 1 ? 'Phải giữ ít nhất 1 tệp; hãy tải tệp mới trước khi xóa' : 'Gỡ tệp này khỏi kho'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Inline Artwork Preview (for image files) */}
                    {fileItem.type === 'image' && fileItem.previewUrl && (
                      <div
                        onClick={() => setPreviewLightboxFile(fileItem)}
                        className="group/thumb relative mb-3 w-full aspect-[4/3] rounded-xl overflow-hidden bg-[#F5F6F8]/60 border border-[#E7E9EE] cursor-zoom-in"
                        title="Bấm để xem ảnh lớn"
                      >
                        <ProtectedArtworkViewer
                          artworkId={`${commissionId}-${fileItem.id}`}
                          fallbackImageUrl={fileItem.previewUrl}
                          alt={fileItem.name}
                          fitMode="cover"
                          skipViewSession={true}
                          showWatermarkBadge={false}
                          onOpenLightbox={() => setPreviewLightboxFile(fileItem)}
                        />
                        <span className="pointer-events-none absolute inset-0 z-20 bg-[#0B0D12]/0 group-hover/thumb:bg-[#0B0D12]/35 transition-colors flex items-center justify-center">
                          <span className="opacity-0 group-hover/thumb:opacity-100 transition-opacity px-2.5 py-1 rounded-lg bg-[#FFFFFF]/95 text-[#0B0D12] text-[11px] font-semibold flex items-center gap-1 shadow">
                            <Eye className="w-3.5 h-3.5 text-[#882221]" />
                            Xem trước
                          </span>
                        </span>
                      </div>
                    )}

                    {/* File Icon & Name */}
                    <div className="space-y-1.5 flex-1">
                      <h4
                        className="text-[#0B0D12] font-bold text-xs md:text-sm line-clamp-2 break-all group-hover:text-[#882221] transition-colors"
                        title={fileItem.name}
                      >
                        {fileItem.name}
                      </h4>
                      <p className="text-[11px] text-[#5C6578]">
                        {fileItem.isCertificate ? 'Chứng thư điện tử' : formatFileSize(fileItem.size)} •{' '}
                        {formatUniformDate(fileItem.updatedAt)}
                      </p>
                      {fileItem.sha256 && (
                        <p className="text-[10px] font-mono text-[#5C6578]">
                          SHA-256: {fileItem.sha256.slice(0, 12)}
                        </p>
                      )}
                    </div>

                    {/* Action Button */}
                    <div className="mt-4 pt-3 border-t border-[#E7E9EE] space-y-2">
                      {!fileItem.isCertificate && isFileInspectable(fileItem.name) && (
                        <button
                          type="button"
                          onClick={() => void handleInspectDriveFile(fileItem)}
                          className="w-full h-8 px-3 rounded-[9px] bg-[#F9FAFB] hover:bg-[#F5F6F8] text-[#0B0D12] border border-[#E7E9EE] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Layers className="w-3.5 h-3.5 text-[#882221]" />
                          {getInspectButtonLabel(fileItem.name)}
                        </button>
                      )}
                      {fileItem.isCertificate ? (
                        <button
                          type="button"
                          onClick={() => setShowCertPreview(true)}
                          className="w-full h-9 px-3 rounded-[9px] bg-white hover:bg-[#F5F6F8] text-[#0B0D12] border border-[#E7E9EE] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Printer className="w-3.5 h-3.5 text-[#882221]" />
                          Xem &amp; Xuất COA
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleDownloadFile(fileItem)}
                          disabled={isDownloadingThis}
                          className="w-full h-9 px-3 rounded-[9px] bg-[#882221] hover:bg-[#721C1B] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors shadow-xs disabled:opacity-45"
                        >
                          <Download className="w-3.5 h-3.5" />
                          {isDownloadingThis ? 'Đang tạo liên kết...' : 'Tải xuống'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* VIEW: LIST VIEW (Drive Explorer Table) */}
          {!isLoadingFiles && filteredFiles.length > 0 && viewMode === 'list' && (
            <div className="overflow-x-auto rounded-lg border border-[#E7E9EE] bg-white">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F9FAFB] text-[#5C6578] uppercase text-[10px] tracking-wider border-b border-[#E7E9EE]">
                  <tr>
                    <th className="py-3 px-4">Tên tệp</th>
                    <th className="py-3 px-4">Loại</th>
                    <th className="py-3 px-4">Kích thước</th>
                    <th className="py-3 px-4">Ngày cập nhật</th>
                    <th className="py-3 px-4 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E9EE]">
                  {filteredFiles.map((fileItem) => {
                    const isDownloadingThis = downloadingFileId === fileItem.id;

                    return (
                      <tr key={fileItem.id} className="hover:bg-[#FFFFFF] transition-colors">
                        <td className="py-3 px-4 font-medium text-[#0B0D12] flex items-center gap-2.5">
                          {fileItem.type === 'image' && fileItem.previewUrl ? (
                            <button
                              type="button"
                              onClick={() => setPreviewLightboxFile(fileItem)}
                              className="relative w-9 h-9 rounded-lg overflow-hidden border border-[#E7E9EE] shrink-0 hover:opacity-90"
                              title="Bấm để xem ảnh lớn"
                            >
                              <Image src={fileItem.previewUrl} alt={fileItem.name} fill unoptimized className="w-full h-full object-cover" />
                            </button>
                          ) : (
                            <File className="w-4 h-4 text-[#882221] shrink-0" />
                          )}
                          <span className="truncate max-w-[280px]" title={fileItem.name}>
                            {fileItem.name}
                          </span>
                        </td>
                        <td className="py-3 px-4 uppercase text-[10px] text-[#5C6578]">
                          {fileItem.extension}
                        </td>
                        <td className="py-3 px-4 text-[#5C6578]">
                          {fileItem.isCertificate ? 'Chứng thư điện tử' : formatFileSize(fileItem.size)}
                        </td>
                        <td className="py-3 px-4 text-[#5C6578]">
                          {formatUniformDate(fileItem.updatedAt)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            {fileItem.type === 'image' && fileItem.previewUrl && (
                              <button
                                type="button"
                                onClick={() => setPreviewLightboxFile(fileItem)}
                                className="px-2.5 py-1 rounded-lg border border-[#D0D5DD] bg-[#FFFFFF] hover:bg-[#F5F6F8] text-[#0B0D12] text-xs font-semibold flex items-center gap-1"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#882221]" /> Xem
                              </button>
                            )}
                            {!fileItem.isCertificate && isFileInspectable(fileItem.name) && (
                              <button
                                type="button"
                                onClick={() => void handleInspectDriveFile(fileItem)}
                                className="px-2.5 py-1 rounded-lg border border-[#E7E9EE] bg-[#F9FAFB] hover:bg-[#F5F6F8] text-[#0B0D12] text-xs font-semibold flex items-center gap-1"
                              >
                                <Layers className="w-3.5 h-3.5 text-[#882221]" /> {getInspectButtonLabel(fileItem.name, true)}
                              </button>
                            )}
                            {fileItem.isCertificate ? (
                              <button
                                type="button"
                                onClick={() => setShowCertPreview(true)}
                                className="px-3 py-1 rounded-lg bg-[#F5F6F8] hover:bg-[#F5F6F8] text-[#0B0D12] text-xs font-semibold flex items-center gap-1"
                              >
                                <Printer className="w-3.5 h-3.5" /> Xuất COA </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleDownloadFile(fileItem)}
                                disabled={isDownloadingThis}
                                className="px-3 py-1 rounded-lg bg-[#882221] hover:bg-[#721C1B] text-[#FFFFFF] text-xs font-bold flex items-center gap-1 disabled:opacity-50"
                              >
                                <Download className="w-3.5 h-3.5" />
                                {isDownloadingThis ? 'Đang tạo...' : 'Tải về'}
                              </button>
                            )}

                            {canUploadDeliverables && commissionStatus === 'Delivered' && !fileItem.isCertificate && (
                              <button
                                type="button"
                                onClick={() => handleDeleteDriveFile(fileItem)}
                                disabled={deletingFileId === fileItem.id || deliverableCount <= 1}
                                className="p-1 text-[#5C6578] hover:text-[#B42318] disabled:opacity-30 disabled:cursor-not-allowed"
                                title={deliverableCount <= 1 ? 'Phải giữ ít nhất 1 tệp; hãy tải tệp mới trước khi xóa' : 'Gỡ tệp này khỏi kho'}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {isLoadingFiles ? (
            <div className="py-16 text-center space-y-3">
              <div className="w-11 h-11 mx-auto rounded-lg bg-[#F9FAFB] border border-[#E7E9EE] flex items-center justify-center text-[#882221]">
                <RefreshCw className="w-5 h-5 animate-spin" />
              </div>
              <p className="text-sm font-semibold text-[#475467]">Đang tải danh sách tệp bàn giao...</p>
            </div>
          ) : !manifestLoadError && files.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-lg bg-[#F9FAFB] border border-[#E7E9EE] flex items-center justify-center text-[#5C6578]">
                <FolderOpen className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-[#0B0D12]">Kho tệp hiện đang trống</p>
              <p className="text-xs text-[#5C6578] max-w-sm mx-auto">
                {isCreator
                  ? 'Chưa có tệp nào trong kho. Bấm nút "+ Thêm tệp" hoặc kéo thả tệp vào khung để tải lên cho khách hàng.'
                  : 'Họa sĩ chưa tải lên tệp bàn giao nào cho đơn hàng này.'}
              </p>
              {canUploadDeliverables && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-2 inline-flex items-center gap-1.5 h-9 px-4 rounded-[9px] bg-[#882221] hover:bg-[#721C1B] text-white text-xs font-semibold transition-colors shadow-xs"
                >
                  <Plus className="w-4 h-4" /> Bắt đầu thêm tệp </button>
              )}
            </div>
          ) : !manifestLoadError && filteredFiles.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <FolderOpen className="w-10 h-10 mx-auto text-[#5C6578]" />
              <p className="text-sm font-semibold text-[#5C6578]">Không tìm thấy tệp phù hợp</p>
              <p className="text-xs text-[#5C6578]">Hãy thử tìm từ khóa khác hoặc xóa bộ lọc.</p>
            </div>
          ) : null}

          {/* Security & Expiry Reassurance */}
          {(() => {
            const remainingSec = downloadExpiresAt
              ? Math.max(0, Math.ceil((new Date(downloadExpiresAt).getTime() - nowMs) / 1000))
              : null;
            const mm = remainingSec !== null ? String(Math.floor(remainingSec / 60)).padStart(2, '0') : '00';
            const ss = remainingSec !== null ? String(remainingSec % 60).padStart(2, '0') : '00';
            const pct = remainingSec !== null ? Math.min(100, Math.max(0, (remainingSec / 900) * 100)) : 0;
            const isExpiringSoon = remainingSec !== null && remainingSec > 0 && remainingSec <= 120;
            const isExpired = remainingSec === 0;

            return (
              <div className="relative overflow-hidden space-y-2.5 p-3.5 rounded-lg bg-[#F9FAFB] border border-[#E7E9EE] text-xs text-[#5C6578]">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#175CD3] shrink-0" />
                    <span>Mỗi lần tải tệp, hệ thống tạo một liên kết bảo mật có hiệu lực trong 15 phút.</span>
                  </div>
                  {downloadExpiresAt && remainingSec !== null && (
                    <div className="flex items-center gap-2 shrink-0">
                      {isExpired ? (
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#B42318]/40 bg-[#B42318]/10 px-2.5 py-1 text-[#B42318] font-medium"> Liên kết đã hết hạn — bấm Tải xuống để tạo lại </span>
                      ) : (
                        <span
                          className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1 font-medium ${
                            isExpiringSoon
                              ? 'border-[#B54708]/40 bg-[#B54708]/10 text-[#B54708]'
                              : 'border-[#067647]/40 bg-[#067647]/10 text-[#067647]'
                          }`}
                        >
                          <span
                            className={`h-2 w-2 rounded-full animate-pulse ${
                              isExpiringSoon ? 'bg-[#B54708]' : 'bg-[#067647]'
                            }`}
                          />
                          <span className="font-mono tabular-nums font-bold">
                            {mm}:{ss}
                          </span>
                          <span className="text-[11px] opacity-80">
                            (đến {formatUniformTime(downloadExpiresAt)})
                          </span>
                        </span>
                      )}
                    </div>
                  )}
                </div>
                {activeDownload && !isExpired && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E7E9EE] bg-[#F5F6F8]/25 px-3 py-2 text-[11px]">
                    <span className="text-[#5C6578] truncate max-w-[420px]"> Trình duyệt chưa tự tải <strong className="text-[#0B0D12]">{activeDownload.fileName}</strong>?
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={activeDownload.url}
                        download={activeDownload.fileName}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-md bg-[#882221]/20 hover:bg-[#882221]/30 border border-[#882221]/40 px-2.5 py-1 font-semibold text-[#721C1B] transition-colors"
                      > Bấm tải trực tiếp </a>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(activeDownload.url).then(() => {
                            setCopiedLink(true);
                            window.setTimeout(() => setCopiedLink(false), 2000);
                          });
                        }}
                        className="rounded-md bg-[#FFFFFF] hover:bg-[#F5F6F8] border border-[#E7E9EE] px-2.5 py-1 text-[#5C6578] transition-colors"
                      >
                        {copiedLink ? 'Đã copy' : 'Copy link'}
                      </button>
                    </div>
                  </div>
                )}
                {downloadExpiresAt && remainingSec !== null && (
                  <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#FFFFFF]">
                    <div
                      className={`h-full transition-[width] duration-1000 ease-linear ${
                        isExpired ? 'bg-[#B42318]' : isExpiringSoon ? 'bg-[#B54708]' : 'bg-[#067647]'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                )}
              </div>
            );
          })()}

          {downloadError && (
            <div className="p-3.5 bg-[#B42318]/10 border border-[#B42318]/30 rounded-xl text-xs text-[#B42318]">
              {downloadError}
            </div>
          )}

          {/* CREATOR DELIVERABLE NOTICE (distinct from Client warning) */}
          {isCreator && (commissionStatus === 'InProgress' || commissionStatus === 'Delivered') && (
            <div className="space-y-1.5 border border-[#E7E9EE] bg-[#F9FAFB] p-4 rounded-lg text-xs">
              <p className="font-semibold text-[#882221]">Lưu ý dành cho Họa sĩ</p>
              <p className="text-[#5C6578] leading-relaxed">
                {commissionStatus === 'Delivered'
                  ? `Bạn vẫn có thể thêm hoặc gỡ tệp lẻ cho đến khi khách hàng bấm hoàn tất. Mọi thay đổi sẽ tự động cập nhật mã phiên bản bàn giao${manifestVersion ? ` (#${manifestVersion.slice(0, 8)})` : ''} và thông báo cho khách hàng kiểm tra lại — kho tệp sẽ khóa vĩnh viễn ngay khi đơn hoàn tất.`
                  : 'Hãy tải lên đầy đủ các tệp vẽ gốc chất lượng cao (có thể chọn nhiều tệp cùng lúc, không cần tự nén ZIP). Hệ thống tự động kiểm tra chữ ký định dạng và tạo mã kiểm chứng SHA-256 cho từng tệp.'}
              </p>
            </div>
          )}

          {/* CLIENT ACCEPTANCE WORKFLOW */}
          {!isCreator && commissionStatus === 'Delivered' && (
            <div className="space-y-3 border border-[#E7E9EE] bg-[#F9FAFB] p-4 rounded-lg">
              <div className="rounded-lg border border-[#FEC84B] bg-[#FFFAEB] p-3 text-xs text-[#B54708] space-y-1.5">
                <p className="font-bold text-[#B54708]">Lưu ý quan trọng dành cho Khách hàng: Kiểm tra kỹ tệp trước khi xác nhận hoàn tất</p>
                <p className="text-[#B54708] leading-relaxed"> Vui lòng tải xuống và mở kiểm tra từng tệp gốc (đúng kích thước, độ phân giải, đầy đủ lớp và không bị lỗi/giả mạo). Sau khi bạn bấm hoàn tất, tiền ký quỹ sẽ được giải ngân cho họa sĩ, kho tệp sẽ khóa chỉnh sửa và giao dịch không thể hoàn tác. </p>
                {manifestVersion && downloadedVersion !== manifestVersion && (
                  <p className="font-semibold text-[#B42318]">
                    Bạn chưa tải xuống tệp nào từ phiên bản bàn giao mới nhất (#{manifestVersion.slice(0, 8)}).
                  </p>
                )}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <label className="flex items-start gap-2.5 text-xs text-[#475467] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={inspectedConfirmed}
                    onChange={(e) => setInspectedConfirmed(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-[#D0D5DD] bg-[#F5F6F8] accent-[#067647] shrink-0"
                  />
                  <span>
                    Tôi đã tải xuống, mở kiểm tra kỹ toàn bộ tệp ở phiên bản hiện tại{manifestVersion ? ` (#${manifestVersion.slice(0, 8)})` : ''} và đồng ý giải ngân ký quỹ để hoàn tất dịch vụ.
                  </span>
                </label>
                <button
                  type="button"
                  onClick={handleCompleteCommission}
                  disabled={isCompleting || !inspectedConfirmed || deliverableCount === 0 || isLoadingFiles || Boolean(manifestLoadError)}
                  className="w-full sm:w-auto h-10 px-5 rounded-[9px] bg-[#067647] hover:bg-[#05603A] text-white font-semibold text-xs md:text-sm flex items-center justify-center gap-2 transition-colors shadow-xs disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {isCompleting ? 'Đang hoàn tất...' : 'Xác nhận hoàn tất & Nghiệm thu'}
                </button>
              </div>
            </div>
          )}

          {!isCreator && commissionStatus === 'Completed' && onOpenReviewModal && (
            <div className="pt-4 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-[#E7E9EE]">
              <p className="text-xs text-[#067647] flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="w-4 h-4" /> Đơn hàng đã hoàn tất nghiệm thu và lưu trữ an toàn trong Drive. </p>
              {commission?.review ? (
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    disabled
                    className="flex-1 sm:flex-none px-4 py-2 rounded-xl border border-[#E7E9EE] bg-[#FFFFFF] text-[#5C6578] font-semibold text-xs md:text-sm flex items-center justify-center gap-2 cursor-not-allowed opacity-75"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#067647]" />
                    Đã đánh giá ({commission.review.rating}★)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenReviewModal();
                    }}
                    className="flex-1 sm:flex-none px-4 py-2 rounded-xl border border-[#B54708]/40 bg-[#B54708]/10 hover:bg-[#B54708]/20 text-[#B54708] font-semibold text-xs md:text-sm flex items-center justify-center gap-2 transition-all active:scale-95 shadow-sm"
                  >
                    🎁 Gửi Tip họa sĩ
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenReviewModal();
                  }}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-[#882221]/30 bg-[#882221]/10 hover:bg-[#882221]/20 text-[#882221] font-semibold text-xs md:text-sm flex items-center justify-center gap-2 transition-all active:scale-95"
                >
                  ⭐ Đánh giá &amp; Tip Creator
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* CERTIFICATE VIEWER / PRINT SUB-MODAL */}
      <DigitalCertificateModal
        isOpen={showCertPreview}
        onClose={() => setShowCertPreview(false)}
        commission={commission ?? null}
        masterSha256={manifestVersion || files.find((f) => !f.isCertificate)?.sha256}
        artworkPreviewUrl={
          files.find((f) => !f.isCertificate && f.type === 'image' && f.previewUrl)?.previewUrl ??
          undefined
        }
      />

      {/* LAYER STRUCTURE INSPECTOR SUB-MODAL */}
      <DeliverableLayerModal
        isOpen={layerModalOpen}
        fileName={layerModalFileName}
        isLoading={layerLoading}
        error={layerError}
        report={layerReport}
        onClose={() => {
          revokeArtworkLayerReportUrls(layerReport);
          setLayerReport(null);
          setLayerModalOpen(false);
        }}
      />

      {/* IMAGE PREVIEW LIGHTBOX */}
      {previewLightboxFile?.previewUrl && (
        <div
          className="fixed inset-0 z-[130] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewLightboxFile(null)}
        >
          <div
            className="relative max-w-4xl w-full bg-[#FFFFFF] rounded-lg border border-[#D0D5DD] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[#E7E9EE] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#0B0D12] truncate">{previewLightboxFile.name}</p>
                <p className="text-[11px] text-[#5C6578]">
                  {formatFileSize(previewLightboxFile.size)}
                  {previewLightboxFile.sha256 ? ` • SHA-256: ${previewLightboxFile.sha256.slice(0, 12)}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDownloadFile(previewLightboxFile)}
                  disabled={downloadingFileId === previewLightboxFile.id}
                  className="px-3 py-1.5 rounded-xl bg-[#882221] hover:bg-[#721C1B] text-[#FFFFFF] text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  Tải xuống
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewLightboxFile(null)}
                  className="p-1.5 rounded-xl text-[#5C6578] hover:text-[#0B0D12] hover:bg-[#F5F6F8]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-4 bg-[#0B0D12]/5 flex-1 overflow-hidden flex items-center justify-center">
              <div className="w-full h-[70vh] rounded-lg overflow-hidden border border-[#E7E9EE]">
                <ProtectedArtworkViewer
                  artworkId={`${commissionId}-${previewLightboxFile.id}`}
                  fallbackImageUrl={previewLightboxFile.previewUrl}
                  alt={previewLightboxFile.name}
                  fitMode="contain"
                  skipViewSession={true}
                  showWatermarkBadge={true}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
