import { readPsd, type ColorMode, type Layer } from 'ag-psd';

export type InspectedLayerKind = 'group' | 'text' | 'adjustment' | 'shape' | 'vector' | 'raster';

export interface InspectedLayer {
  id: string;
  name: string;
  kind: InspectedLayerKind;
  visible: boolean;
  opacityPercent: number;
  blendMode: string;
  clipping?: boolean;
  hasEffects?: boolean;
  textPreview?: string;
  left?: number;
  top?: number;
  canvas?: HTMLCanvasElement;
  maskCanvas?: HTMLCanvasElement;
  maskLeft?: number;
  maskTop?: number;
  maskDisabled?: boolean;
  maskDefaultColor?: number;
  children?: InspectedLayer[];
}

export interface FileSpecItem {
  label: string;
  value: string;
}

export interface ArchiveEntryItem {
  name: string;
  size: number;
  compressedSize: number;
  isDirectory: boolean;
}

export interface ArtworkLayerReport {
  fileName: string;
  fileSize: number;
  format: 'PSD' | 'PSB' | 'AI' | 'PDF' | 'PNG' | 'JPG' | 'WEBP' | 'GIF' | 'BMP' | 'ZIP' | 'CLIP' | 'SAI' | 'UNKNOWN';
  supported: boolean;
  interactiveLayers: boolean;
  width?: number;
  height?: number;
  dimensionUnit?: 'px' | 'pt';
  colorMode?: string;
  bitsPerChannel?: number;
  dpi?: number;
  pageCount?: number;
  creatorTool?: string;
  totalLayerCount: number;
  visibleLayerCount: number;
  groupCount: number;
  hasUnsupportedEffects?: boolean;
  layers: InspectedLayer[];
  specs: FileSpecItem[];
  archiveEntries?: ArchiveEntryItem[];
  previewImageUrl?: string;
  previewObjectUrl?: string;
  previewPdfUrl?: string;
  fallbackCanvas?: HTMLCanvasElement;
  note?: string;
}

const COLOR_MODE_LABELS: Partial<Record<ColorMode, string>> = {
  0: 'Bitmap',
  1: 'Grayscale',
  2: 'Indexed',
  3: 'RGB',
  4: 'CMYK',
  7: 'Multichannel',
  8: 'Duotone',
  9: 'Lab',
};

const BLEND_MODE_MAP: Record<string, GlobalCompositeOperation> = {
  normal: 'source-over',
  multiply: 'multiply',
  screen: 'screen',
  overlay: 'overlay',
  darken: 'darken',
  lighten: 'lighten',
  'color dodge': 'color-dodge',
  'color burn': 'color-burn',
  'linear dodge': 'lighter',
  'darker color': 'darken',
  'lighter color': 'lighten',
  'hard light': 'hard-light',
  'soft light': 'soft-light',
  difference: 'difference',
  exclusion: 'exclusion',
  hue: 'hue',
  saturation: 'saturation',
  color: 'color',
  luminosity: 'luminosity',
};

export function revokeArtworkLayerReportUrls(report: ArtworkLayerReport | null | undefined): void {
  if (report?.previewPdfUrl) URL.revokeObjectURL(report.previewPdfUrl);
  if (report?.previewObjectUrl) URL.revokeObjectURL(report.previewObjectUrl);
}

function formatBytesCompact(bytes: number): string {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

function formatAspectRatio(w: number, h: number): string {
  if (!w || !h) return '—';
  const d = gcd(w, h);
  const rw = Math.round(w / d);
  const rh = Math.round(h / d);
  if (rw <= 32 && rh <= 32) return `${rw}:${rh}`;
  return `${(w / h).toFixed(2)}:1`;
}

function countLayerStats(layers: InspectedLayer[]): {
  totalLayerCount: number;
  visibleLayerCount: number;
  groupCount: number;
  hasLeafCanvas: boolean;
} {
  let totalLayerCount = 0;
  let visibleLayerCount = 0;
  let groupCount = 0;
  let hasLeafCanvas = false;

  const walk = (items: InspectedLayer[]) => {
    for (const item of items) {
      totalLayerCount += 1;
      if (item.visible) visibleLayerCount += 1;
      if (item.kind === 'group') groupCount += 1;
      if (item.canvas) hasLeafCanvas = true;
      if (item.children?.length) walk(item.children);
    }
  };

  walk(layers);
  return { totalLayerCount, visibleLayerCount, groupCount, hasLeafCanvas };
}

function detectPsdLayerKind(layer: Layer): InspectedLayerKind {
  if (Array.isArray(layer.children) && !layer.text && !layer.adjustment) {
    return 'group';
  }
  if (layer.text) return 'text';
  if (layer.adjustment) return 'adjustment';
  if (layer.vectorMask || layer.vectorFill || layer.vectorStroke) return 'shape';
  return 'raster';
}

function mapPsdLayers(layers: Layer[] | undefined, prefix = 'psd'): InspectedLayer[] {
  if (!layers || layers.length === 0) return [];
  return layers.map((layer, index) => {
    const id = `${prefix}-${index}-${layer.id ?? index}`;
    const kind = detectPsdLayerKind(layer);
    const opacityPercent =
      typeof layer.opacity === 'number' ? Math.round(Math.min(1, Math.max(0, layer.opacity)) * 100) : 100;
    const mappedChildren = layer.children ? mapPsdLayers(layer.children, id) : undefined;
    const textPreview = layer.text?.text?.trim();
    const hasEffects = Boolean(
      layer.effects && Object.values(layer.effects).some((val) => val !== undefined && val !== false),
    );
    return {
      id,
      name: layer.name?.trim() || `Layer ${index + 1}`,
      kind,
      visible: !layer.hidden,
      opacityPercent,
      blendMode: layer.blendMode || 'normal',
      clipping: Boolean(layer.clipping),
      hasEffects,
      textPreview: textPreview ? textPreview.slice(0, 120) : undefined,
      left: layer.left ?? 0,
      top: layer.top ?? 0,
      canvas: layer.canvas,
      maskCanvas: layer.mask?.canvas,
      maskLeft: layer.mask?.left ?? 0,
      maskTop: layer.mask?.top ?? 0,
      maskDisabled: layer.mask?.disabled,
      maskDefaultColor: layer.mask?.defaultColor ?? 0,
      children: mappedChildren,
    };
  });
}

function canvasToPreviewDataUrl(source: HTMLCanvasElement, maxSide = 1600): string | undefined {
  if (typeof document === 'undefined' || source.width <= 0 || source.height <= 0) return undefined;
  const scale = Math.min(1, maxSide / Math.max(source.width, source.height));
  if (scale >= 1) {
    return source.toDataURL('image/png');
  }
  const target = document.createElement('canvas');
  target.width = Math.max(1, Math.round(source.width * scale));
  target.height = Math.max(1, Math.round(source.height * scale));
  const ctx = target.getContext('2d');
  if (!ctx) return source.toDataURL('image/png');
  ctx.drawImage(source, 0, 0, target.width, target.height);
  return target.toDataURL('image/png');
}

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  return c;
}

function applyRasterMaskToContext(
  targetCtx: CanvasRenderingContext2D,
  outW: number,
  outH: number,
  scale: number,
  layer: InspectedLayer,
): void {
  if (!layer.maskCanvas || layer.maskDisabled) return;
  const mw = layer.maskCanvas.width;
  const mh = layer.maskCanvas.height;
  if (mw <= 0 || mh <= 0) return;

  // Convert grayscale mask luminance into alpha channel
  const alphaMask = createCanvas(mw, mh);
  const alphaCtx = alphaMask.getContext('2d');
  if (!alphaCtx) return;
  alphaCtx.drawImage(layer.maskCanvas, 0, 0);
  const imgData = alphaCtx.getImageData(0, 0, mw, mh);
  const data = imgData.data;
  for (let i = 0; i < data.length; i += 4) {
    data[i + 3] = Math.round((data[i] * data[i + 3]) / 255);
  }
  alphaCtx.putImageData(imgData, 0, 0);

  const fullMask = createCanvas(outW, outH);
  const fullMaskCtx = fullMask.getContext('2d');
  if (!fullMaskCtx) return;
  if ((layer.maskDefaultColor ?? 0) >= 128) {
    fullMaskCtx.fillStyle = '#ffffff';
    fullMaskCtx.fillRect(0, 0, outW, outH);
  }
  const dx = (layer.maskLeft ?? 0) * scale;
  const dy = (layer.maskTop ?? 0) * scale;
  const dw = Math.round(mw * scale);
  const dh = Math.round(mh * scale);
  if (dw <= 0 || dh <= 0) return;
  fullMaskCtx.clearRect(dx, dy, dw, dh);
  fullMaskCtx.drawImage(alphaMask, dx, dy, dw, dh);

  targetCtx.save();
  targetCtx.globalCompositeOperation = 'destination-in';
  targetCtx.globalAlpha = 1;
  targetCtx.drawImage(fullMask, 0, 0);
  targetCtx.restore();
}

/**
 * Render PSD layers interactively to a target canvas based on user visibility toggles.
 * Supports clipping masks, raster layer masks, group isolation, and Canvas blend modes.
 * Note: `layers` in ag-psd are stored bottom-to-top, so index 0 is drawn first.
 */
export function renderPsdCompositeToCanvas(
  target: HTMLCanvasElement,
  docWidth: number,
  docHeight: number,
  layers: InspectedLayer[],
  visibilityMap: Record<string, boolean>,
  maxSide = 1400,
): void {
  if (!docWidth || !docHeight) return;
  const scale = Math.min(1, maxSide / Math.max(docWidth, docHeight));
  const outW = Math.max(1, Math.round(docWidth * scale));
  const outH = Math.max(1, Math.round(docHeight * scale));
  if (target.width !== outW) target.width = outW;
  if (target.height !== outH) target.height = outH;

  const rootCtx = target.getContext('2d');
  if (!rootCtx) return;
  rootCtx.clearRect(0, 0, outW, outH);

  const renderSingleItem = (
    destCtx: CanvasRenderingContext2D,
    item: InspectedLayer,
    opacityOverride?: number,
    blendOverride?: GlobalCompositeOperation,
  ) => {
    const opacity = Math.max(0, Math.min(1, opacityOverride ?? item.opacityPercent / 100));
    const blend = blendOverride ?? (BLEND_MODE_MAP[item.blendMode.toLowerCase()] ?? 'source-over');

    if (item.children && item.children.length > 0) {
      const needsIsolation =
        (item.blendMode.toLowerCase() !== 'pass through' && item.blendMode.toLowerCase() !== 'pass-through') ||
        opacity < 1 ||
        Boolean(item.maskCanvas && !item.maskDisabled);

      if (!needsIsolation) {
        drawLayerList(destCtx, item.children);
        return;
      }

      const groupCanvas = createCanvas(outW, outH);
      const groupCtx = groupCanvas.getContext('2d');
      if (!groupCtx) return;
      drawLayerList(groupCtx, item.children);
      applyRasterMaskToContext(groupCtx, outW, outH, scale, item);

      destCtx.save();
      destCtx.globalAlpha = opacity;
      destCtx.globalCompositeOperation = blend;
      destCtx.drawImage(groupCanvas, 0, 0);
      destCtx.restore();
      return;
    }

    if (!item.canvas || item.canvas.width <= 0 || item.canvas.height <= 0) return;
    const dx = (item.left ?? 0) * scale;
    const dy = (item.top ?? 0) * scale;
    const dw = item.canvas.width * scale;
    const dh = item.canvas.height * scale;
    if (dw <= 0 || dh <= 0) return;

    if (item.maskCanvas && !item.maskDisabled) {
      const layerCanvas = createCanvas(outW, outH);
      const layerCtx = layerCanvas.getContext('2d');
      if (!layerCtx) return;
      layerCtx.drawImage(item.canvas, dx, dy, dw, dh);
      applyRasterMaskToContext(layerCtx, outW, outH, scale, item);

      destCtx.save();
      destCtx.globalAlpha = opacity;
      destCtx.globalCompositeOperation = blend;
      destCtx.drawImage(layerCanvas, 0, 0);
      destCtx.restore();
      return;
    }

    destCtx.save();
    destCtx.globalAlpha = opacity;
    destCtx.globalCompositeOperation = blend;
    destCtx.drawImage(item.canvas, dx, dy, dw, dh);
    destCtx.restore();
  };

  const drawLayerList = (destCtx: CanvasRenderingContext2D, items: InspectedLayer[]) => {
    let i = 0;
    while (i < items.length) {
      const base = items[i];
      const baseVisible = visibilityMap[base.id] ?? base.visible;

      // Collect any consecutive clipping layers above `base`
      const clippedFollowers: InspectedLayer[] = [];
      let j = i + 1;
      while (j < items.length && items[j].clipping) {
        clippedFollowers.push(items[j]);
        j++;
      }

      if (!baseVisible) {
        i = j;
        continue;
      }

      if (clippedFollowers.length === 0) {
        try {
          renderSingleItem(destCtx, base);
        } catch {
          // Skip malformed layer instead of aborting entire composite
        }
        i = j;
        continue;
      }

      // Render base + clipped layers onto a temp canvas, then mask to base alpha
      const baseMaskCanvas = createCanvas(outW, outH);
      const baseMaskCtx = baseMaskCanvas.getContext('2d');
      const compositeCanvas = createCanvas(outW, outH);
      const compositeCtx = compositeCanvas.getContext('2d');
      if (!baseMaskCtx || !compositeCtx) {
        renderSingleItem(destCtx, base);
        i = j;
        continue;
      }

      renderSingleItem(baseMaskCtx, base, 1, 'source-over');
      compositeCtx.drawImage(baseMaskCanvas, 0, 0);

      for (const clipped of clippedFollowers) {
        const clippedVisible = visibilityMap[clipped.id] ?? clipped.visible;
        if (!clippedVisible) continue;
        renderSingleItem(compositeCtx, clipped);
      }

      // Clip composite strictly to base layer's alpha
      compositeCtx.save();
      compositeCtx.globalCompositeOperation = 'destination-in';
      compositeCtx.globalAlpha = 1;
      compositeCtx.drawImage(baseMaskCanvas, 0, 0);
      compositeCtx.restore();

      destCtx.save();
      destCtx.globalAlpha = Math.max(0, Math.min(1, base.opacityPercent / 100));
      destCtx.globalCompositeOperation = BLEND_MODE_MAP[base.blendMode.toLowerCase()] ?? 'source-over';
      destCtx.drawImage(compositeCanvas, 0, 0);
      destCtx.restore();

      i = j;
    }
  };

  drawLayerList(rootCtx, layers);
}

function decodePdfLiteralString(raw: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '\\' && i + 1 < raw.length) {
      const next = raw[i + 1];
      if (next === 'n') {
        bytes.push(10);
        i++;
      } else if (next === 'r') {
        bytes.push(13);
        i++;
      } else if (next === 't') {
        bytes.push(9);
        i++;
      } else if (next === 'b') {
        bytes.push(8);
        i++;
      } else if (next === 'f') {
        bytes.push(12);
        i++;
      } else if (next === '(' || next === ')' || next === '\\') {
        bytes.push(next.charCodeAt(0));
        i++;
      } else if (/[0-7]/.test(next)) {
        const oct = raw.slice(i + 1, i + 4).match(/^[0-7]{1,3}/)?.[0] ?? next;
        bytes.push(parseInt(oct, 8));
        i += oct.length;
      } else {
        bytes.push(next.charCodeAt(0));
        i++;
      }
    } else {
      bytes.push(ch.charCodeAt(0) & 0xff);
    }
  }

  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    let out = '';
    for (let i = 2; i + 1 < bytes.length; i += 2) {
      const code = (bytes[i] << 8) | bytes[i + 1];
      if (code > 0) out += String.fromCharCode(code);
    }
    return out.trim();
  }

  try {
    return new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(bytes)).trim();
  } catch {
    return String.fromCharCode(...bytes).trim();
  }
}

function decodePdfHexString(hex: string): string {
  const clean = hex.replace(/\s+/g, '');
  const bytes: number[] = [];
  for (let i = 0; i + 1 < clean.length; i += 2) {
    bytes.push(parseInt(clean.slice(i, i + 2), 16));
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    let out = '';
    for (let i = 2; i + 1 < bytes.length; i += 2) {
      const code = (bytes[i] << 8) | bytes[i + 1];
      if (code > 0) out += String.fromCharCode(code);
    }
    return out.trim();
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(bytes)).trim();
}

function extractBalancedPdfParens(text: string, openIdx: number): string | null {
  if (text[openIdx] !== '(') return null;
  let depth = 0;
  let out = '';
  for (let i = openIdx; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\\' && i + 1 < text.length) {
      out += ch + text[i + 1];
      i++;
      continue;
    }
    if (ch === '(') {
      depth++;
      if (depth > 1) out += ch;
    } else if (ch === ')') {
      depth--;
      if (depth === 0) return out;
      out += ch;
    } else {
      out += ch;
    }
  }
  return null;
}

function inspectPdfOrAi(
  buffer: ArrayBuffer,
  fileName: string,
  fileSize: number,
  ext: 'ai' | 'pdf',
): ArtworkLayerReport {
  const latin = new TextDecoder('latin1').decode(new Uint8Array(buffer));
  const pdfVerMatch = latin.slice(0, 1024).match(/%PDF-(\d+\.\d+)/);
  const isPdf = Boolean(pdfVerMatch);
  const isPs = latin.startsWith('%!PS-Adobe-');
  const format: 'AI' | 'PDF' = ext === 'ai' ? 'AI' : 'PDF';

  const xmpCreator = latin.match(/<xmp:CreatorTool>([^<]+)<\/xmp:CreatorTool>/i)?.[1]?.trim();
  const pdfCreatorMatch = latin.match(/\/Creator\s*\(/);
  const pdfCreator =
    pdfCreatorMatch && pdfCreatorMatch.index !== undefined
      ? decodePdfLiteralString(
          extractBalancedPdfParens(latin, pdfCreatorMatch.index + pdfCreatorMatch[0].length - 1) ?? '',
        )
      : undefined;
  const creatorTool = xmpCreator || pdfCreator || undefined;

  let colorMode: string | undefined;
  if (/\/DeviceCMYK/i.test(latin) || /<illustrator:ColorMode>CMYK/i.test(latin)) {
    colorMode = 'CMYK';
  } else if (/\/DeviceRGB/i.test(latin) || /<illustrator:ColorMode>RGB/i.test(latin)) {
    colorMode = 'RGB';
  } else if (/\/DeviceGray/i.test(latin)) {
    colorMode = 'Grayscale';
  }

  let width: number | undefined;
  let height: number | undefined;
  const mediaBoxMatch = latin.match(
    /\/MediaBox\s*\[\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s*\]/,
  );
  if (mediaBoxMatch) {
    const x1 = parseFloat(mediaBoxMatch[1]);
    const y1 = parseFloat(mediaBoxMatch[2]);
    const x2 = parseFloat(mediaBoxMatch[3]);
    const y2 = parseFloat(mediaBoxMatch[4]);
    width = Math.round(Math.abs(x2 - x1));
    height = Math.round(Math.abs(y2 - y1));
  }

  const xmpPages = latin.match(/<xmpTPg:NPages>(\d+)<\/xmpTPg:NPages>/i)?.[1];
  const pdfPageMatches = latin.match(/\/Type\s*\/Page\b(?!s)/g);
  const pageCount = xmpPages ? parseInt(xmpPages, 10) : pdfPageMatches?.length || 1;

  const offRefs = new Set<string>();
  const offBlockRegex = /\/OFF\s*\[([^\]]*)\]/g;
  let offMatch: RegExpExecArray | null;
  while ((offMatch = offBlockRegex.exec(latin)) !== null) {
    const refs = offMatch[1].match(/\d+\s+\d+\s+R/g) ?? [];
    for (const r of refs) offRefs.add(r.replace(/\s+/g, ' '));
  }

  const layers: InspectedLayer[] = [];
  const seenNames = new Set<string>();
  const ocgObjRegex = /(\d+\s+\d+)\s+obj\b([\s\S]{0,1500}?)\bendobj\b/g;
  let objMatch: RegExpExecArray | null;
  while ((objMatch = ocgObjRegex.exec(latin)) !== null) {
    const objId = `${objMatch[1].replace(/\s+/g, ' ')} R`;
    const body = objMatch[2];
    if (!/\/Type\s*\/OCG\b/.test(body)) continue;

    let name = '';
    const nameParenIdx = body.search(/\/Name\s*\(/);
    if (nameParenIdx >= 0) {
      const parenPos = body.indexOf('(', nameParenIdx);
      const raw = extractBalancedPdfParens(body, parenPos);
      if (raw !== null) name = decodePdfLiteralString(raw);
    } else {
      const hexMatch = body.match(/\/Name\s*<([0-9A-Fa-f\s]+)>/);
      if (hexMatch) name = decodePdfHexString(hexMatch[1]);
    }

    if (!name) continue;
    const key = `${objId}:${name}`;
    if (seenNames.has(key)) continue;
    seenNames.add(key);

    layers.push({
      id: `ocg-${layers.length}-${objId}`,
      name,
      kind: 'vector',
      visible: !offRefs.has(objId),
      opacityPercent: 100,
      blendMode: 'normal',
    });
  }

  if (layers.length === 0) {
    const psLayerRegex = /%%BeginLayer:\s*(.+)|%AI5_BeginLayer[\s\S]{0,200}?\(([^)]+)\)\s*Ln/g;
    let psMatch: RegExpExecArray | null;
    while ((psMatch = psLayerRegex.exec(latin)) !== null) {
      const rawName = (psMatch[1] ?? psMatch[2] ?? '').trim();
      if (!rawName) continue;
      const decoded = rawName.startsWith('(') ? decodePdfLiteralString(rawName.slice(1, -1)) : rawName;
      if (decoded && !seenNames.has(decoded)) {
        seenNames.add(decoded);
        layers.push({
          id: `ps-layer-${layers.length}`,
          name: decoded,
          kind: 'vector',
          visible: true,
          opacityPercent: 100,
          blendMode: 'normal',
        });
      }
    }
  }

  const stats = countLayerStats(layers);
  const previewPdfUrl =
    isPdf && typeof URL !== 'undefined'
      ? URL.createObjectURL(new Blob([buffer], { type: 'application/pdf' }))
      : undefined;

  const specs: FileSpecItem[] = [
    { label: 'Định dạng', value: `${format}${pdfVerMatch ? ` (PDF ${pdfVerMatch[1]})` : ''}` },
    { label: 'Dung lượng', value: formatBytesCompact(fileSize) },
    {
      label: 'Kích thước Artboard',
      value:
        width && height
          ? `${width} × ${height} pt (${Math.round(width * 0.352778)} × ${Math.round(height * 0.352778)} mm)`
          : 'Chưa xác định',
    },
    { label: 'Số trang / Artboard', value: `${pageCount}` },
    { label: 'Hệ màu', value: colorMode ?? 'Chưa xác định' },
    { label: 'Layer (OCG)', value: `${stats.totalLayerCount} (${stats.visibleLayerCount} bật)` },
  ];
  if (creatorTool) {
    specs.push({ label: 'Phần mềm tạo', value: creatorTool });
  }

  let note: string | undefined;
  if (layers.length === 0) {
    if (format === 'AI' && !isPdf && !isPs) {
      note = 'Tệp .AI không chứa dữ liệu PDF tương thích (Create PDF Compatible File) nên không đọc được danh sách layer.';
    } else if (format === 'AI') {
      note = 'Không tìm thấy nhóm layer (OCG) riêng biệt trong tệp .AI — tệp có thể chỉ gồm 1 layer phẳng hoặc lưu nén private data.';
    } else {
      note = 'Tệp PDF này không chứa các lớp Optional Content Group (OCG).';
    }
  }

  return {
    fileName,
    fileSize,
    format,
    supported: true,
    interactiveLayers: false,
    width,
    height,
    dimensionUnit: width && height ? 'pt' : undefined,
    colorMode,
    pageCount,
    creatorTool,
    totalLayerCount: stats.totalLayerCount,
    visibleLayerCount: stats.visibleLayerCount,
    groupCount: stats.groupCount,
    layers,
    specs,
    previewPdfUrl,
    note,
  };
}

function inspectRasterImage(
  buffer: ArrayBuffer,
  fileName: string,
  fileSize: number,
  ext: string,
): ArtworkLayerReport {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  let width: number | undefined;
  let height: number | undefined;
  let colorMode: string | undefined;
  let bitsPerChannel: number | undefined;
  let encodingDetail: string | undefined;
  let format: ArtworkLayerReport['format'] = 'PNG';
  let mime = 'image/png';

  if (ext === 'png' && bytes.length >= 26 && bytes[0] === 0x89 && bytes[1] === 0x50) {
    format = 'PNG';
    mime = 'image/png';
    width = view.getUint32(16, false);
    height = view.getUint32(20, false);
    bitsPerChannel = bytes[24];
    const colorType = bytes[25];
    const colorMap: Record<number, string> = {
      0: 'Grayscale',
      2: 'RGB (Không kênh Alpha)',
      3: 'Indexed Palette',
      4: 'Grayscale + Alpha',
      6: 'RGBA (Có kênh trong suốt)',
    };
    colorMode = colorMap[colorType] ?? `PNG Type ${colorType}`;
  } else if ((ext === 'jpg' || ext === 'jpeg') && bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    format = 'JPG';
    mime = 'image/jpeg';
    let offset = 2;
    while (offset + 4 < bytes.length) {
      if (bytes[offset] !== 0xff) break;
      const marker = bytes[offset + 1];
      offset += 2;
      if (marker === 0xd9 || marker === 0xda) break;
      const len = view.getUint16(offset, false);
      if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
        bitsPerChannel = bytes[offset + 2];
        height = view.getUint16(offset + 3, false);
        width = view.getUint16(offset + 5, false);
        const components = bytes[offset + 7];
        colorMode = components === 4 ? 'CMYK' : components === 3 ? 'RGB / YCbCr' : components === 1 ? 'Grayscale' : `${components} kênh`;
        encodingDetail = marker === 0xc2 ? 'Progressive JPEG' : 'Baseline JPEG';
        break;
      }
      offset += len;
    }
  } else if (ext === 'webp' && bytes.length >= 30) {
    format = 'WEBP';
    mime = 'image/webp';
    const chunk = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
    if (chunk === 'VP8X' && bytes.length >= 30) {
      const flags = bytes[20];
      width = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
      height = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
      const hasAlpha = Boolean(flags & 0x10);
      colorMode = hasAlpha ? 'RGBA (Có kênh trong suốt)' : 'RGB';
      encodingDetail = 'Extended WebP (VP8X)';
    } else if (chunk === 'VP8L' && bytes.length >= 25) {
      const b0 = bytes[21], b1 = bytes[22], b2 = bytes[23], b3 = bytes[24];
      width = 1 + (b0 | ((b1 & 0x3f) << 8));
      height = 1 + (((b1 & 0xc0) >> 6) | (b2 << 2) | ((b3 & 0x0f) << 10));
      colorMode = 'RGBA Lossless';
      encodingDetail = 'Lossless WebP (VP8L)';
    } else if (chunk === 'VP8 ' && bytes.length >= 30) {
      width = view.getUint16(26, true) & 0x3fff;
      height = view.getUint16(28, true) & 0x3fff;
      colorMode = 'RGB';
      encodingDetail = 'Lossy WebP (VP8)';
    }
  } else if (ext === 'gif' && bytes.length >= 10) {
    format = 'GIF';
    mime = 'image/gif';
    width = view.getUint16(6, true);
    height = view.getUint16(8, true);
    colorMode = 'Indexed Palette (256 màu)';
  } else if (ext === 'bmp' && bytes.length >= 26) {
    format = 'BMP';
    mime = 'image/bmp';
    width = Math.abs(view.getInt32(18, true));
    height = Math.abs(view.getInt32(22, true));
    bitsPerChannel = view.getUint16(28, true);
    colorMode = 'RGB Bitmap';
  }

  const previewObjectUrl =
    typeof URL !== 'undefined' ? URL.createObjectURL(new Blob([buffer], { type: mime })) : undefined;

  const mp = width && height ? ((width * height) / 1_000_000).toFixed(2) : undefined;
  const specs: FileSpecItem[] = [
    { label: 'Định dạng', value: encodingDetail ? `${format} (${encodingDetail})` : format },
    { label: 'Dung lượng', value: formatBytesCompact(fileSize) },
    { label: 'Kích thước', value: width && height ? `${width} × ${height} px` : 'Chưa xác định' },
    { label: 'Tỷ lệ / Độ phân giải', value: width && height ? `${formatAspectRatio(width, height)} • ${mp} MP` : '—' },
    {
      label: 'Hệ màu / Độ sâu',
      value: `${colorMode ?? 'RGB'}${bitsPerChannel ? ` • ${bitsPerChannel}-bit` : ''}`,
    },
  ];

  return {
    fileName,
    fileSize,
    format,
    supported: true,
    interactiveLayers: false,
    width,
    height,
    dimensionUnit: width && height ? 'px' : undefined,
    colorMode,
    bitsPerChannel,
    totalLayerCount: 0,
    visibleLayerCount: 0,
    groupCount: 0,
    layers: [],
    specs,
    previewObjectUrl,
  };
}

function inspectZipArchive(buffer: ArrayBuffer, fileName: string, fileSize: number): ArtworkLayerReport {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const entries: ArchiveEntryItem[] = [];

  // Locate End of Central Directory (PK\x05\x06) scanning backwards from end
  let eocdOffset = -1;
  const minOffset = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (bytes[i] === 0x50 && bytes[i + 1] === 0x4b && bytes[i + 2] === 0x05 && bytes[i + 3] === 0x06) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset >= 0) {
    const totalEntries = view.getUint16(eocdOffset + 10, true);
    const cdOffset = view.getUint32(eocdOffset + 16, true);
    let ptr = cdOffset;
    const decoder = new TextDecoder('utf-8', { fatal: false });

    for (let i = 0; i < totalEntries && ptr + 46 <= bytes.length; i++) {
      if (bytes[ptr] !== 0x50 || bytes[ptr + 1] !== 0x4b || bytes[ptr + 2] !== 0x01 || bytes[ptr + 3] !== 0x02) {
        break;
      }
      const compressedSize = view.getUint32(ptr + 20, true);
      const size = view.getUint32(ptr + 24, true);
      const nameLen = view.getUint16(ptr + 28, true);
      const extraLen = view.getUint16(ptr + 30, true);
      const commentLen = view.getUint16(ptr + 32, true);
      const name = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
      entries.push({
        name,
        size,
        compressedSize,
        isDirectory: name.endsWith('/'),
      });
      ptr += 46 + nameLen + extraLen + commentLen;
    }
  }

  const fileEntries = entries.filter((e) => !e.isDirectory);
  const totalUncompressed = fileEntries.reduce((sum, e) => sum + e.size, 0);
  const ratio =
    totalUncompressed > 0 ? Math.max(0, Math.round((1 - fileSize / totalUncompressed) * 100)) : 0;

  const specs: FileSpecItem[] = [
    { label: 'Định dạng', value: 'ZIP Archive' },
    { label: 'Dung lượng nén', value: formatBytesCompact(fileSize) },
    { label: 'Dung lượng giải nén', value: formatBytesCompact(totalUncompressed) },
    { label: 'Số tệp bên trong', value: `${fileEntries.length} tệp` },
    { label: 'Tỷ lệ nén', value: `${ratio}%` },
  ];

  return {
    fileName,
    fileSize,
    format: 'ZIP',
    supported: true,
    interactiveLayers: false,
    totalLayerCount: 0,
    visibleLayerCount: 0,
    groupCount: 0,
    layers: [],
    specs,
    archiveEntries: entries,
    note: entries.length === 0 ? 'Không đọc được danh mục tệp trong gói ZIP (có thể dùng Zip64 hoặc tệp bị lỗi).' : undefined,
  };
}

export async function inspectArtworkLayers(
  source: File | { buffer: ArrayBuffer; fileName: string; fileSize?: number },
): Promise<ArtworkLayerReport> {
  const fileName = source instanceof File ? source.name : source.fileName;
  const fileSize = source instanceof File ? source.size : source.fileSize ?? source.buffer.byteLength;
  const buffer = source instanceof File ? await source.arrayBuffer() : source.buffer;
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';

  if (ext === 'psd' || ext === 'psb') {
    const canRenderCanvas = typeof document !== 'undefined';
    const psd = readPsd(buffer, {
      skipLayerImageData: !canRenderCanvas,
      skipCompositeImageData: !canRenderCanvas,
      skipThumbnail: !canRenderCanvas,
    });
    const layers = mapPsdLayers(psd.children);
    const stats = countLayerStats(layers);
    const hasUnsupportedEffects = (function checkEffects(items: InspectedLayer[]): boolean {
      return items.some(
        (it) =>
          (it.visible && (it.kind === 'adjustment' || it.hasEffects)) ||
          (it.children ? checkEffects(it.children) : false),
      );
    })(layers);
    const rawCanvas = psd.canvas ?? psd.imageResources?.thumbnail;
    const previewImageUrl = rawCanvas ? canvasToPreviewDataUrl(rawCanvas) : undefined;
    const resInfo = psd.imageResources?.resolutionInfo;
    const dpi = resInfo
      ? resInfo.horizontalResolutionUnit === 'PPCM'
        ? Math.round(resInfo.horizontalResolution * 2.54)
        : Math.round(resInfo.horizontalResolution)
      : undefined;
    const colorMode =
      psd.colorMode !== undefined ? (COLOR_MODE_LABELS[psd.colorMode] ?? `Mode ${psd.colorMode}`) : undefined;

    const specs: FileSpecItem[] = [
      { label: 'Định dạng', value: ext === 'psb' ? 'PSB (Large Document)' : 'PSD (Photoshop)' },
      { label: 'Dung lượng', value: formatBytesCompact(fileSize) },
      { label: 'Kích thước', value: `${psd.width} × ${psd.height} px` },
      { label: 'Độ phân giải (DPI)', value: dpi ? `${dpi} PPI` : 'Chưa gắn thẻ DPI' },
      {
        label: 'Hệ màu / Độ sâu',
        value: `${colorMode ?? '—'}${psd.bitsPerChannel ? ` • ${psd.bitsPerChannel}-bit` : ''}`,
      },
      {
        label: 'Tổng Layer',
        value: `${stats.totalLayerCount} (${stats.visibleLayerCount} bật${stats.groupCount > 0 ? ` • ${stats.groupCount} nhóm` : ''})`,
      },
    ];

    return {
      fileName,
      fileSize,
      format: ext === 'psb' ? 'PSB' : 'PSD',
      supported: true,
      interactiveLayers: stats.hasLeafCanvas,
      width: psd.width,
      height: psd.height,
      dimensionUnit: 'px',
      colorMode,
      bitsPerChannel: psd.bitsPerChannel,
      dpi,
      totalLayerCount: stats.totalLayerCount,
      visibleLayerCount: stats.visibleLayerCount,
      groupCount: stats.groupCount,
      hasUnsupportedEffects,
      layers,
      specs,
      previewImageUrl,
      fallbackCanvas: rawCanvas,
      note:
        layers.length === 0
          ? 'Tệp chỉ có lớp nền hợp nhất (Background / Flattened), không có layer tách rời.'
          : !stats.hasLeafCanvas && !previewImageUrl
            ? 'Tệp PSD chưa bật Maximize Compatibility nên không có ảnh composite nhúng sẵn.'
            : undefined,
    };
  }

  if (ext === 'ai' || ext === 'pdf') {
    return inspectPdfOrAi(buffer, fileName, fileSize, ext);
  }

  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'].includes(ext)) {
    return inspectRasterImage(buffer, fileName, fileSize, ext);
  }

  if (ext === 'zip') {
    return inspectZipArchive(buffer, fileName, fileSize);
  }

  if (ext === 'clip' || ext === 'sai') {
    const header = new TextDecoder('latin1').decode(new Uint8Array(buffer.slice(0, 16)));
    const isClipMagic = header.startsWith('CSFCHUNK');
    const specs: FileSpecItem[] = [
      { label: 'Định dạng', value: ext === 'clip' ? 'Clip Studio Paint (.clip)' : 'PaintTool SAI (.sai)' },
      { label: 'Dung lượng', value: formatBytesCompact(fileSize) },
      {
        label: 'Chữ ký tệp',
        value: ext === 'clip' ? (isClipMagic ? 'CSFCHUNK hợp lệ' : 'Không khớp CSFCHUNK') : 'Nhị phân .sai',
      },
    ];
    return {
      fileName,
      fileSize,
      format: ext === 'clip' ? 'CLIP' : 'SAI',
      supported: false,
      interactiveLayers: false,
      totalLayerCount: 0,
      visibleLayerCount: 0,
      groupCount: 0,
      layers: [],
      specs,
      note:
        ext === 'clip'
          ? isClipMagic
            ? 'Đã xác nhận chữ ký Clip Studio Paint (CSFCHUNK). Định dạng .clip lưu cấu trúc layer trong cơ sở dữ liệu nhị phân độc quyền nên hiện chỉ hỗ trợ kiểm tra chữ ký & dung lượng tệp gốc.'
            : 'Tệp .clip không khớp chữ ký CSFCHUNK chuẩn.'
          : 'Định dạng .sai dùng cấu trúc nhị phân độc quyền, chưa hỗ trợ đọc danh sách layer trên trình duyệt.',
    };
  }

  return {
    fileName,
    fileSize,
    format: 'UNKNOWN',
    supported: false,
    interactiveLayers: false,
    totalLayerCount: 0,
    visibleLayerCount: 0,
    groupCount: 0,
    layers: [],
    specs: [
      { label: 'Định dạng', value: ext.toUpperCase() || 'FILE' },
      { label: 'Dung lượng', value: formatBytesCompact(fileSize) },
    ],
    note: 'Định dạng này không hỗ trợ đọc cấu trúc layer.',
  };
}
