'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  File as FileIcon,
  FileCode2,
  Folder,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Loader2,
  RotateCcw,
  Search,
  Shapes,
  Sliders,
  Type,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  renderPsdCompositeToCanvas,
  type ArchiveEntryItem,
  type ArtworkLayerReport,
  type InspectedLayer,
  type InspectedLayerKind,
} from '@/lib/artwork-layer-inspector';

interface DeliverableLayerModalProps {
  isOpen: boolean;
  fileName: string;
  isLoading: boolean;
  error: string | null;
  report: ArtworkLayerReport | null;
  onClose: () => void;
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}

function buildInitialVisibilityMap(
  layers: InspectedLayer[],
  acc: Record<string, boolean> = {},
): Record<string, boolean> {
  for (const layer of layers) {
    acc[layer.id] = layer.visible;
    if (layer.children?.length) {
      buildInitialVisibilityMap(layer.children, acc);
    }
  }
  return acc;
}

function buildAllVisibleMap(
  layers: InspectedLayer[],
  acc: Record<string, boolean> = {},
): Record<string, boolean> {
  for (const layer of layers) {
    acc[layer.id] = true;
    if (layer.children?.length) {
      buildAllVisibleMap(layer.children, acc);
    }
  }
  return acc;
}

function buildAllHiddenMap(
  layers: InspectedLayer[],
  acc: Record<string, boolean> = {},
): Record<string, boolean> {
  for (const layer of layers) {
    acc[layer.id] = false;
    if (layer.children?.length) {
      buildAllHiddenMap(layer.children, acc);
    }
  }
  return acc;
}

function countCurrentlyVisibleLayers(
  layers: InspectedLayer[],
  visibilityMap: Record<string, boolean>,
  parentVisible = true,
): number {
  let count = 0;
  for (const layer of layers) {
    const selfVisible = visibilityMap[layer.id] ?? layer.visible;
    const effectiveVisible = parentVisible && selfVisible;
    if (effectiveVisible) {
      count += 1;
    }
    if (layer.children?.length) {
      count += countCurrentlyVisibleLayers(layer.children, visibilityMap, effectiveVisible);
    }
  }
  return count;
}

function getLayerKindMeta(kind: InspectedLayerKind): {
  label: string;
  icon: React.ReactNode;
  badgeClass: string;
} {
  switch (kind) {
    case 'group':
      return {
        label: 'Nhóm',
        icon: <Folder className="w-3.5 h-3.5 text-[#B54708]" />,
        badgeClass: 'bg-[#FFFAEB] text-[#B54708] border-[#FEC84B]',
      };
    case 'text':
      return {
        label: 'Chữ',
        icon: <Type className="w-3.5 h-3.5 text-[#882221]" />,
        badgeClass: 'bg-[#F7ECEC] text-[#882221] border-[#E9CDCC]',
      };
    case 'adjustment':
      return {
        label: 'Chỉnh màu',
        icon: <Sliders className="w-3.5 h-3.5 text-[#475467]" />,
        badgeClass: 'bg-[#F5F6F8] text-[#475467] border-[#E7E9EE]',
      };
    case 'shape':
      return {
        label: 'Shape',
        icon: <Shapes className="w-3.5 h-3.5 text-[#067647]" />,
        badgeClass: 'bg-[#ECFDF3] text-[#067647] border-[#ABEFC6]',
      };
    case 'vector':
      return {
        label: 'Vector',
        icon: <FileCode2 className="w-3.5 h-3.5 text-[#882221]" />,
        badgeClass: 'bg-[#F7ECEC] text-[#882221] border-[#E9CDCC]',
      };
    default:
      return {
        label: 'Raster',
        icon: <ImageIcon className="w-3.5 h-3.5 text-[#475467]" />,
        badgeClass: 'bg-[#F9FAFB] text-[#475467] border-[#E7E9EE]',
      };
  }
}

function filterLayersByQuery(layers: InspectedLayer[], query: string): InspectedLayer[] {
  const q = query.trim().toLowerCase();
  if (!q) return layers;

  const result: InspectedLayer[] = [];
  for (const layer of layers) {
    const matchedChildren = layer.children ? filterLayersByQuery(layer.children, q) : [];
    const selfMatched =
      layer.name.toLowerCase().includes(q) ||
      (layer.textPreview?.toLowerCase().includes(q) ?? false);
    if (selfMatched || matchedChildren.length > 0) {
      result.push({
        ...layer,
        children: matchedChildren.length > 0 ? matchedChildren : layer.children,
      });
    }
  }
  return result;
}

const CHECKERBOARD_STYLE: React.CSSProperties = {
  backgroundColor: '#F9FAFB',
  backgroundImage:
    'linear-gradient(45deg, #ECEEF2 25%, transparent 25%), linear-gradient(-45deg, #ECEEF2 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #ECEEF2 75%), linear-gradient(-45deg, transparent 75%, #ECEEF2 75%)',
  backgroundSize: '16px 16px',
  backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
};

interface LayerRowProps {
  layer: InspectedLayer;
  depth: number;
  parentVisible: boolean;
  interactiveLayers: boolean;
  visibilityMap: Record<string, boolean>;
  collapsedGroups: Record<string, boolean>;
  onToggleVisibility: (layerId: string) => void;
  onToggleCollapse: (layerId: string) => void;
}

function LayerRow({
  layer,
  depth,
  parentVisible,
  interactiveLayers,
  visibilityMap,
  collapsedGroups,
  onToggleVisibility,
  onToggleCollapse,
}: LayerRowProps) {
  const meta = getLayerKindMeta(layer.kind);
  const hasChildren = Boolean(layer.children && layer.children.length > 0);
  const isCollapsed = Boolean(collapsedGroups[layer.id]);
  const selfVisible = visibilityMap[layer.id] ?? layer.visible;
  const effectiveVisible = parentVisible && selfVisible;

  const orderedChildren = useMemo(
    () => (layer.children ? [...layer.children].reverse() : []),
    [layer.children],
  );

  return (
    <div>
      <div
        className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border transition-colors ${
          effectiveVisible
            ? 'bg-white border-[#E7E9EE] hover:bg-[#F9FAFB]'
            : 'bg-[#F9FAFB] border-[#E7E9EE] opacity-65 hover:opacity-90'
        }`}
        style={{ marginLeft: `${Math.min(depth, 5) * 14}px` }}
      >
        <div className="flex items-center gap-2 min-w-0">
          {hasChildren ? (
            <button
              type="button"
              onClick={() => onToggleCollapse(layer.id)}
              className="w-5 h-5 rounded flex items-center justify-center text-[#5C6578] hover:bg-[#F5F6F8] shrink-0"
              aria-label={isCollapsed ? 'Mở nhóm' : 'Thu gọn nhóm'}
            >
              {isCollapsed ? (
                <ChevronRight className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          ) : (
            <span className="w-5 shrink-0" />
          )}

          {interactiveLayers ? (
            <button
              type="button"
              onClick={() => onToggleVisibility(layer.id)}
              className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                selfVisible
                  ? 'bg-[#F7ECEC] border-[#E9CDCC] text-[#882221] hover:bg-[#F1DDDC]'
                  : 'bg-[#F5F6F8] border-[#E7E9EE] text-[#98A2B3] hover:text-[#475467]'
              }`}
              title={selfVisible ? 'Ẩn layer này' : 'Hiện layer này'}
              aria-label={selfVisible ? `Ẩn ${layer.name}` : `Hiện ${layer.name}`}
            >
              {selfVisible ? (
                <Eye className="w-3.5 h-3.5" />
              ) : (
                <EyeOff className="w-3.5 h-3.5" />
              )}
            </button>
          ) : (
            <span
              className="shrink-0"
              title={selfVisible ? 'Đang hiển thị' : 'Đang ẩn'}
            >
              {selfVisible ? (
                <Eye className="w-3.5 h-3.5 text-[#067647]" />
              ) : (
                <EyeOff className="w-3.5 h-3.5 text-[#98A2B3]" />
              )}
            </span>
          )}

          <span className="shrink-0">
            {layer.kind === 'group' && !isCollapsed ? (
              <FolderOpen className="w-3.5 h-3.5 text-[#B54708]" />
            ) : (
              meta.icon
            )}
          </span>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              {layer.clipping && (
                <span
                  className="text-[10px] font-bold text-[#882221] shrink-0"
                  title="Clipping Mask (cắt theo lớp bên dưới)"
                >
                  ↳
                </span>
              )}
              <p className="text-xs font-semibold text-[#0B0D12] truncate">
                {layer.name}
              </p>
              {layer.hasEffects && (
                <span
                  className="px-1 py-0.2 rounded bg-[#FFFAEB] border border-[#FEC84B] text-[9px] font-bold text-[#B54708] shrink-0"
                  title="Có Layer Style / Hiệu ứng Photoshop (fx)"
                >
                  fx
                </span>
              )}
            </div>
            {layer.textPreview && (
              <p className="text-[11px] text-[#5C6578] truncate">
                &ldquo;{layer.textPreview}&rdquo;
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {layer.blendMode !== 'normal' && (
            <span className="px-1.5 py-0.5 rounded bg-[#F5F6F8] border border-[#E7E9EE] text-[10px] font-medium text-[#475467]">
              {layer.blendMode}
            </span>
          )}
          <span className="text-[10px] font-mono text-[#5C6578]">
            {layer.opacityPercent}%
          </span>
          <span
            className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${meta.badgeClass}`}
          >
            {meta.label}
          </span>
        </div>
      </div>

      {hasChildren && !isCollapsed && (
        <div className="mt-1.5 space-y-1.5">
          {orderedChildren.map((child) => (
            <LayerRow
              key={child.id}
              layer={child}
              depth={depth + 1}
              parentVisible={effectiveVisible}
              interactiveLayers={interactiveLayers}
              visibilityMap={visibilityMap}
              collapsedGroups={collapsedGroups}
              onToggleVisibility={onToggleVisibility}
              onToggleCollapse={onToggleCollapse}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function DeliverableLayerModalBody({
  report,
}: {
  report: ArtworkLayerReport;
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [zoomScale, setZoomScale] = useState(1);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const initialVisibilityMap = useMemo(
    () => buildInitialVisibilityMap(report.layers),
    [report.layers],
  );
  const [visibilityMap, setVisibilityMap] = useState<Record<string, boolean>>(
    () => initialVisibilityMap,
  );

  const isVisibilityModified = useMemo(() => {
    for (const key of Object.keys(initialVisibilityMap)) {
      if ((visibilityMap[key] ?? initialVisibilityMap[key]) !== initialVisibilityMap[key]) {
        return true;
      }
    }
    return false;
  }, [initialVisibilityMap, visibilityMap]);

  const compositeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fallbackCanvasHostRef = useRef<HTMLDivElement | null>(null);

  const staticPreviewUrl = report.previewObjectUrl ?? report.previewImageUrl;
  const showExactPhotoshopOriginal = Boolean(
    report.interactiveLayers && report.previewImageUrl && !isVisibilityModified,
  );
  const showInteractiveCanvas = Boolean(
    report.interactiveLayers && report.width && report.height && !showExactPhotoshopOriginal,
  );
  const canZoom = Boolean(
    showInteractiveCanvas || staticPreviewUrl || report.fallbackCanvas,
  );

  useEffect(() => {
    if (!showInteractiveCanvas || !report.width || !report.height) return;
    const canvas = compositeCanvasRef.current;
    if (!canvas) return;
    renderPsdCompositeToCanvas(
      canvas,
      report.width,
      report.height,
      report.layers,
      visibilityMap,
      1400,
    );
  }, [showInteractiveCanvas, report, visibilityMap]);

  useEffect(() => {
    const host = fallbackCanvasHostRef.current;
    if (!host) return;
    host.innerHTML = '';
    if (report.fallbackCanvas && !report.interactiveLayers && !staticPreviewUrl) {
      const clone = document.createElement('canvas');
      clone.width = report.fallbackCanvas.width;
      clone.height = report.fallbackCanvas.height;
      const ctx = clone.getContext('2d');
      if (ctx) {
        ctx.drawImage(report.fallbackCanvas, 0, 0);
      }
      clone.className = 'max-w-full max-h-[540px] rounded-lg shadow-sm border border-[#E7E9EE]';
      host.appendChild(clone);
    }
  }, [report, staticPreviewUrl]);

  const orderedTopLayers = useMemo(
    () => [...report.layers].reverse(),
    [report.layers],
  );

  const filteredLayers = useMemo(
    () => filterLayersByQuery(orderedTopLayers, searchQuery),
    [orderedTopLayers, searchQuery],
  );

  const filteredArchiveEntries = useMemo<ArchiveEntryItem[]>(() => {
    const entries = report.archiveEntries ?? [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((entry) => entry.name.toLowerCase().includes(q));
  }, [report.archiveEntries, searchQuery]);

  const currentVisibleCount = useMemo(
    () => countCurrentlyVisibleLayers(report.layers, visibilityMap),
    [report.layers, visibilityMap],
  );

  const handleToggleVisibility = (layerId: string) => {
    setVisibilityMap((prev) => ({
      ...prev,
      [layerId]: !(prev[layerId] ?? true),
    }));
  };

  const handleToggleCollapse = (layerId: string) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [layerId]: !prev[layerId],
    }));
  };

  const handleShowAllLayers = () => {
    setVisibilityMap(buildAllVisibleMap(report.layers));
  };

  const handleHideAllLayers = () => {
    setVisibilityMap(buildAllHiddenMap(report.layers));
  };

  const handleResetLayers = () => {
    setVisibilityMap(buildInitialVisibilityMap(report.layers));
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[480px] h-full">
      {/* Left: Interactive Visual Preview */}
      <div className="lg:col-span-7 bg-[#F9FAFB] border-b lg:border-b-0 lg:border-r border-[#E7E9EE] flex flex-col min-h-[340px]">
        <div className="px-4 py-2.5 border-b border-[#E7E9EE] bg-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <span className="text-xs font-semibold text-[#475467]">
              Bản xem trước tác phẩm
            </span>
            {showExactPhotoshopOriginal ? (
              <span className="px-2 py-0.5 rounded-full bg-[#ECFDF3] border border-[#ABEFC6] text-[10px] font-semibold text-[#067647]">
                Bản gốc Photoshop (đầy đủ hiệu ứng)
              </span>
            ) : report.interactiveLayers ? (
              <>
                <span className="px-2 py-0.5 rounded-full bg-[#F7ECEC] border border-[#E9CDCC] text-[10px] font-semibold text-[#882221]">
                  Đang xem theo Layer đã chọn
                </span>
                {report.previewImageUrl && (
                  <button
                    type="button"
                    onClick={handleResetLayers}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-[#E7E9EE] hover:bg-[#F5F6F8] text-[10px] font-semibold text-[#0B0D12]"
                  >
                    <RotateCcw className="w-2.5 h-2.5" /> Về bản gốc Photoshop
                  </button>
                )}
              </>
            ) : null}
          </div>
          {canZoom && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setZoomScale((s) => Math.max(0.5, Number((s - 0.25).toFixed(2))))}
                className="p-1.5 rounded-lg border border-[#E7E9EE] text-[#475467] hover:bg-[#F5F6F8]"
                title="Thu nhỏ"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-mono text-[#5C6578] w-11 text-center">
                {Math.round(zoomScale * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoomScale((s) => Math.min(2.5, Number((s + 0.25).toFixed(2))))}
                className="p-1.5 rounded-lg border border-[#E7E9EE] text-[#475467] hover:bg-[#F5F6F8]"
                title="Phóng to"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {showInteractiveCanvas && report.hasUnsupportedEffects && (
          <div className="px-4 py-2 bg-[#FFFAEB] border-b border-[#FEC84B] text-[11px] text-[#B54708] flex items-center justify-between gap-2">
            <span>
              Tệp PSD có Adjustment Layer hoặc Layer Style (fx) — trình duyệt chỉ mô phỏng được blend mode, mask &amp; clipping mask khi bật/tắt layer.
            </span>
          </div>
        )}

        <div
          className="flex-1 overflow-auto p-4 flex items-center justify-center min-h-[300px]"
          style={CHECKERBOARD_STYLE}
        >
          {showInteractiveCanvas ? (
            <canvas
              ref={compositeCanvasRef}
              style={{
                transform: `scale(${zoomScale})`,
                transformOrigin: 'center center',
              }}
              className="max-w-full max-h-[540px] rounded-lg shadow-sm border border-[#E7E9EE] bg-transparent transition-transform"
            />
          ) : staticPreviewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={staticPreviewUrl}
              alt={report.fileName}
              style={{
                transform: `scale(${zoomScale})`,
                transformOrigin: 'center center',
              }}
              className="max-w-full max-h-[540px] object-contain rounded-lg shadow-sm border border-[#E7E9EE] transition-transform"
            />
          ) : report.previewPdfUrl ? (
            <iframe
              src={report.previewPdfUrl}
              title={report.fileName}
              className="w-full h-[520px] rounded-lg border border-[#E7E9EE] bg-white"
            />
          ) : report.fallbackCanvas ? (
            <div
              ref={fallbackCanvasHostRef}
              style={{
                transform: `scale(${zoomScale})`,
                transformOrigin: 'center center',
              }}
              className="flex items-center justify-center transition-transform"
            />
          ) : (
            <div className="max-w-sm text-center p-6 rounded-lg bg-white border border-[#E7E9EE] shadow-xs space-y-2.5">
              <div className="w-11 h-11 rounded-lg bg-[#F7ECEC] border border-[#E9CDCC] flex items-center justify-center mx-auto">
                {report.format === 'ZIP' ? (
                  <Archive className="w-5 h-5 text-[#882221]" />
                ) : (
                  <Layers className="w-5 h-5 text-[#882221]" />
                )}
              </div>
              <p className="text-xs font-bold text-[#0B0D12]">
                {report.format === 'ZIP'
                  ? 'Gói tệp nén ZIP'
                  : `Tệp định dạng ${report.format}`}
              </p>
              <p className="text-[11px] text-[#5C6578] leading-relaxed">
                {report.note ||
                  'Không có ảnh xem trước nhúng trong tệp này. Bạn vẫn có thể kiểm tra đầy đủ thông số kỹ thuật ở bảng bên cạnh.'}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Right: Specs + Interactive Layer Tree / ZIP Contents */}
      <div className="lg:col-span-5 flex flex-col bg-white min-h-[340px] overflow-hidden">
        {/* Detailed Specs Grid */}
        {report.specs.length > 0 && (
          <div className="p-3.5 border-b border-[#E7E9EE] bg-[#F9FAFB] space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#5C6578]">
                Thông số kỹ thuật tệp
              </p>
              <span className="px-2 py-0.5 rounded bg-white border border-[#E7E9EE] text-[10px] font-bold text-[#882221]">
                {report.format}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {report.specs.map((spec) => (
                <div
                  key={spec.label}
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E7E9EE]"
                >
                  <p className="text-[10px] font-medium text-[#5C6578] truncate">
                    {spec.label}
                  </p>
                  <p className="text-xs font-bold text-[#0B0D12] truncate" title={spec.value}>
                    {spec.value}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Layer Tree OR Archive List */}
        {report.layers.length > 0 ? (
          <>
            <div className="p-3 border-b border-[#E7E9EE] space-y-2.5 bg-white">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#0B0D12]">
                  Cây Layer ({currentVisibleCount}/{report.totalLayerCount} đang hiện)
                </p>
                {report.interactiveLayers && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleShowAllLayers}
                      className="px-2 py-1 rounded-md border border-[#E7E9EE] bg-[#F9FAFB] hover:bg-[#F5F6F8] text-[11px] font-semibold text-[#0B0D12]"
                    >
                      Hiện tất cả
                    </button>
                    <button
                      type="button"
                      onClick={handleHideAllLayers}
                      className="px-2 py-1 rounded-md border border-[#E7E9EE] bg-[#F9FAFB] hover:bg-[#F5F6F8] text-[11px] font-semibold text-[#475467]"
                    >
                      Ẩn tất cả
                    </button>
                    <button
                      type="button"
                      onClick={handleResetLayers}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#E7E9EE] bg-[#F9FAFB] hover:bg-[#F5F6F8] text-[11px] font-semibold text-[#475467]"
                      title="Khôi phục trạng thái ẩn/hiện gốc trong tệp"
                    >
                      <RotateCcw className="w-3 h-3" /> Gốc
                    </button>
                  </div>
                )}
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#5C6578] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm kiếm layer theo tên hoặc nội dung chữ..."
                  className="w-full h-8 pl-8 pr-3 rounded-lg bg-[#F9FAFB] border border-[#E7E9EE] text-xs text-[#0B0D12] placeholder-[#98A2B3] focus:outline-none focus:border-[#882221]"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-1.5 max-h-[420px]">
              {filteredLayers.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#5C6578]">
                  Không tìm thấy layer phù hợp với từ khóa.
                </div>
              ) : (
                filteredLayers.map((layer) => (
                  <LayerRow
                    key={layer.id}
                    layer={layer}
                    depth={0}
                    parentVisible={true}
                    interactiveLayers={report.interactiveLayers}
                    visibilityMap={visibilityMap}
                    collapsedGroups={collapsedGroups}
                    onToggleVisibility={handleToggleVisibility}
                    onToggleCollapse={handleToggleCollapse}
                  />
                ))
              )}
            </div>
          </>
        ) : report.archiveEntries && report.archiveEntries.length > 0 ? (
          <>
            <div className="p-3 border-b border-[#E7E9EE] space-y-2.5 bg-white">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-[#0B0D12]">
                  Tệp bên trong gói nén ({report.archiveEntries.length})
                </p>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#5C6578] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm kiếm tệp trong gói ZIP..."
                  className="w-full h-8 pl-8 pr-3 rounded-lg bg-[#F9FAFB] border border-[#E7E9EE] text-xs text-[#0B0D12] placeholder-[#98A2B3] focus:outline-none focus:border-[#882221]"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-1.5 max-h-[420px]">
              {filteredArchiveEntries.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#5C6578]">
                  Không tìm thấy tệp nào khớp từ khóa.
                </div>
              ) : (
                filteredArchiveEntries.map((entry) => (
                  <div
                    key={entry.name}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-[#E7E9EE] bg-white hover:bg-[#F9FAFB]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {entry.isDirectory ? (
                        <Folder className="w-3.5 h-3.5 text-[#B54708] shrink-0" />
                      ) : (
                        <FileIcon className="w-3.5 h-3.5 text-[#475467] shrink-0" />
                      )}
                      <span className="text-xs font-medium text-[#0B0D12] truncate" title={entry.name}>
                        {entry.name}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-[#5C6578] shrink-0">
                      {entry.isDirectory ? 'Thư mục' : formatBytes(entry.size)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-2">
            <Layers className="w-7 h-7 text-[#98A2B3]" />
            <p className="text-xs font-semibold text-[#0B0D12]">
              Định dạng ảnh phẳng / không tách lớp
            </p>
            <p className="text-[11px] text-[#5C6578] max-w-xs">
              Các thông số kỹ thuật của tệp đã được hiển thị đầy đủ ở bảng phía trên.
            </p>
          </div>
        )}

        {report.note && (
          <div className="px-3.5 py-2.5 bg-[#F9FAFB] border-t border-[#E7E9EE] text-[11px] text-[#475467]">
            {report.note}
          </div>
        )}
      </div>
    </div>
  );
}

export default function DeliverableLayerModal({
  isOpen,
  fileName,
  isLoading,
  error,
  report,
  onClose,
}: DeliverableLayerModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#0B0D12]/65 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[90vh] bg-white rounded-lg border border-[#E7E9EE] shadow-xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#E7E9EE] bg-[#F9FAFB] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#F7ECEC] border border-[#E9CDCC] flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4 text-[#882221]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#0B0D12] truncate">
                Xem trước &amp; Thông số: {fileName}
              </h3>
              <p className="text-xs text-[#5C6578] truncate">
                {report
                  ? `${report.format} • ${formatBytes(report.fileSize)}${
                      report.width && report.height
                        ? ` • ${report.width} × ${report.height} ${report.dimensionUnit ?? 'px'}`
                        : ''
                    }${report.totalLayerCount > 0 ? ` • ${report.totalLayerCount} layer` : ''}`
                  : 'Đang đọc thông số kỹ thuật và cấu trúc tệp...'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg border border-[#E7E9EE] bg-white text-[#475467] hover:bg-[#F5F6F8] flex items-center justify-center shrink-0"
            aria-label="Đóng cửa sổ xem trước"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3 text-[#475467]">
              <Loader2 className="w-7 h-7 animate-spin text-[#882221]" />
              <p className="text-sm font-medium">
                Đang phân tích thông số và dữ liệu tệp...
              </p>
            </div>
          ) : error ? (
            <div className="p-8 flex flex-col items-center justify-center text-center gap-3">
              <div className="w-11 h-11 rounded-lg bg-[#FEF3F2] border border-[#FECDCA] flex items-center justify-center">
                <AlertCircle className="w-5 h-5 text-[#B42318]" />
              </div>
              <p className="text-sm font-bold text-[#0B0D12]">
                Không thể đọc tệp này
              </p>
              <p className="text-xs text-[#475467] max-w-md">{error}</p>
            </div>
          ) : report ? (
            <DeliverableLayerModalBody
              key={`${report.fileName}:${report.fileSize}:${report.format}`}
              report={report}
            />
          ) : null}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#E7E9EE] bg-[#F9FAFB] flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-4 rounded-lg border border-[#E7E9EE] bg-white hover:bg-[#F5F6F8] text-xs font-semibold text-[#0B0D12]"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
