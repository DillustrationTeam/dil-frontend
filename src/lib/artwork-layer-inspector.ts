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
  canvasScale?: number;
  maskCanvas?: HTMLCanvasElement;
  maskPrebaked?: boolean;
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

interface ZipEntryRecord extends ArchiveEntryItem {
  compressionMethod: number;
  localHeaderOffset: number;
}

export interface ArtworkLayerReport {
  fileName: string;
  fileSize: number;
  format:
    | 'PSD'
    | 'PSB'
    | 'AI'
    | 'PDF'
    | 'PNG'
    | 'JPG'
    | 'WEBP'
    | 'GIF'
    | 'BMP'
    | 'ZIP'
    | 'KRA'
    | 'PROCREATE'
    | 'CLIP'
    | 'SAI'
    | 'SAI2'
    | 'BLEND'
    | 'UNKNOWN';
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

const PSD_INTERACTIVE_MAX_SIDE = 1400;

function downscaleAndReleaseCanvas(source: HTMLCanvasElement | undefined, scale: number): HTMLCanvasElement | undefined {
  if (!source || source.width <= 0 || source.height <= 0) return undefined;
  if (scale >= 1 || typeof document === 'undefined') return source;
  const tw = Math.max(1, Math.round(source.width * scale));
  const th = Math.max(1, Math.round(source.height * scale));
  const target = createCanvas(tw, th);
  const ctx = target.getContext('2d');
  if (!ctx) return source;
  ctx.drawImage(source, 0, 0, tw, th);
  // Release full-resolution backing store immediately to keep PSB memory low
  source.width = 0;
  source.height = 0;
  return target;
}

function prebakeMaskCanvas(source: HTMLCanvasElement | undefined, scale: number): HTMLCanvasElement | undefined {
  const scaled = downscaleAndReleaseCanvas(source, scale);
  if (!scaled || typeof document === 'undefined') return scaled;
  const ctx = scaled.getContext('2d');
  if (!ctx) return scaled;
  try {
    const imgData = ctx.getImageData(0, 0, scaled.width, scaled.height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      data[i + 3] = Math.round((data[i] * data[i + 3]) / 255);
    }
    ctx.putImageData(imgData, 0, 0);
  } catch {
    // Fallback if canvas cannot be read
  }
  return scaled;
}

function mapPsdLayers(layers: Layer[] | undefined, prefix = 'psd', previewScale = 1): InspectedLayer[] {
  if (!layers || layers.length === 0) return [];
  return layers.map((layer, index) => {
    const id = `${prefix}-${index}-${layer.id ?? index}`;
    const kind = detectPsdLayerKind(layer);
    const opacityPercent =
      typeof layer.opacity === 'number' ? Math.round(Math.min(1, Math.max(0, layer.opacity)) * 100) : 100;
    const mappedChildren = layer.children ? mapPsdLayers(layer.children, id, previewScale) : undefined;
    const textPreview = layer.text?.text?.trim();
    const hasEffects = Boolean(
      layer.effects && Object.values(layer.effects).some((val) => val !== undefined && val !== false),
    );
    const scaledCanvas = downscaleAndReleaseCanvas(layer.canvas, previewScale);
    const prebakedMask = layer.mask?.disabled
      ? undefined
      : prebakeMaskCanvas(layer.mask?.canvas, previewScale);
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
      canvas: scaledCanvas,
      canvasScale: previewScale,
      maskCanvas: prebakedMask,
      maskPrebaked: Boolean(prebakedMask),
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
  const encode = (c: HTMLCanvasElement) => {
    const webp = c.toDataURL('image/webp', 0.92);
    return webp.startsWith('data:image/webp') ? webp : c.toDataURL('image/png');
  };
  const scale = Math.min(1, maxSide / Math.max(source.width, source.height));
  if (scale >= 1) {
    return encode(source);
  }
  const target = document.createElement('canvas');
  target.width = Math.max(1, Math.round(source.width * scale));
  target.height = Math.max(1, Math.round(source.height * scale));
  const ctx = target.getContext('2d');
  if (!ctx) return encode(source);
  ctx.drawImage(source, 0, 0, target.width, target.height);
  return encode(target);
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

  let alphaMask: HTMLCanvasElement = layer.maskCanvas;
  if (!layer.maskPrebaked) {
    // Convert grayscale mask luminance into alpha channel
    const converted = createCanvas(mw, mh);
    const alphaCtx = converted.getContext('2d');
    if (!alphaCtx) return;
    alphaCtx.drawImage(layer.maskCanvas, 0, 0);
    const imgData = alphaCtx.getImageData(0, 0, mw, mh);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      data[i + 3] = Math.round((data[i] * data[i + 3]) / 255);
    }
    alphaCtx.putImageData(imgData, 0, 0);
    alphaMask = converted;
  }

  const fullMask = createCanvas(outW, outH);
  const fullMaskCtx = fullMask.getContext('2d');
  if (!fullMaskCtx) return;
  if ((layer.maskDefaultColor ?? 0) >= 128) {
    fullMaskCtx.fillStyle = '#ffffff';
    fullMaskCtx.fillRect(0, 0, outW, outH);
  }
  const maskDrawFactor = scale / (layer.canvasScale ?? 1);
  const dx = (layer.maskLeft ?? 0) * scale;
  const dy = (layer.maskTop ?? 0) * scale;
  const dw = Math.round(mw * maskDrawFactor);
  const dh = Math.round(mh * maskDrawFactor);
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
    const drawFactor = scale / (item.canvasScale ?? 1);
    const dx = (item.left ?? 0) * scale;
    const dy = (item.top ?? 0) * scale;
    const dw = item.canvas.width * drawFactor;
    const dh = item.canvas.height * drawFactor;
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

function parseZipEntries(buffer: ArrayBuffer): ZipEntryRecord[] {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const entries: ZipEntryRecord[] = [];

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
      const compressionMethod = view.getUint16(ptr + 10, true);
      const compressedSize = view.getUint32(ptr + 20, true);
      const size = view.getUint32(ptr + 24, true);
      const nameLen = view.getUint16(ptr + 28, true);
      const extraLen = view.getUint16(ptr + 30, true);
      const commentLen = view.getUint16(ptr + 32, true);
      const localHeaderOffset = view.getUint32(ptr + 42, true);
      const name = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
      entries.push({
        name,
        size,
        compressedSize,
        isDirectory: name.endsWith('/'),
        compressionMethod,
        localHeaderOffset,
      });
      ptr += 46 + nameLen + extraLen + commentLen;
    }
  }

  return entries;
}

async function extractZipEntryBytes(buffer: ArrayBuffer, entry: ZipEntryRecord): Promise<Uint8Array | null> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const off = entry.localHeaderOffset;
  if (off + 30 > bytes.length) return null;
  if (bytes[off] !== 0x50 || bytes[off + 1] !== 0x4b || bytes[off + 2] !== 0x03 || bytes[off + 3] !== 0x04) {
    return null;
  }
  const nameLen = view.getUint16(off + 26, true);
  const extraLen = view.getUint16(off + 28, true);
  const dataStart = off + 30 + nameLen + extraLen;
  const dataEnd = Math.min(bytes.length, dataStart + entry.compressedSize);
  if (dataStart >= bytes.length) return null;

  const payload = bytes.slice(dataStart, dataEnd);
  if (entry.compressionMethod === 0) {
    return payload;
  }
  if (entry.compressionMethod === 8 && typeof DecompressionStream !== 'undefined') {
    try {
      const ds = new DecompressionStream('deflate-raw');
      const decompressed = await new Response(new Blob([payload]).stream().pipeThrough(ds)).arrayBuffer();
      return new Uint8Array(decompressed);
    } catch {
      return null;
    }
  }
  return null;
}

function toArchiveEntryItems(entries: ZipEntryRecord[]): ArchiveEntryItem[] {
  return entries.map(({ name, size, compressedSize, isDirectory }) => ({
    name,
    size,
    compressedSize,
    isDirectory,
  }));
}

function inspectZipArchive(buffer: ArrayBuffer, fileName: string, fileSize: number): ArtworkLayerReport {
  const entries = toArchiveEntryItems(parseZipEntries(buffer));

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

function mapKritaLayerKind(nodeType: string | null): InspectedLayerKind {
  switch ((nodeType || '').toLowerCase()) {
    case 'grouplayer':
      return 'group';
    case 'vectorlayer':
    case 'shapelayer':
      return 'vector';
    case 'filterlayer':
    case 'adjustmentlayer':
      return 'adjustment';
    case 'textlayer':
      return 'text';
    default:
      return 'raster';
  }
}

function parseKritaXmlLayers(layersEl: Element | null, prefix = 'kra'): InspectedLayer[] {
  if (!layersEl) return [];
  const result: InspectedLayer[] = [];
  const children = Array.from(layersEl.children).filter((c) => c.tagName.toLowerCase() === 'layer');
  children.forEach((el, idx) => {
    const id = `${prefix}-${idx}`;
    const nodeType = el.getAttribute('nodetype');
    const kind = mapKritaLayerKind(nodeType);
    const nestedLayersEl = Array.from(el.children).find((c) => c.tagName.toLowerCase() === 'layers') ?? null;
    const childLayers = nestedLayersEl ? parseKritaXmlLayers(nestedLayersEl, id) : undefined;
    const rawOpacity = Number(el.getAttribute('opacity') ?? '255');
    const opacityPercent = Number.isFinite(rawOpacity)
      ? Math.max(0, Math.min(100, Math.round((rawOpacity / 255) * 100)))
      : 100;

    result.push({
      id,
      name: el.getAttribute('name') || `Layer ${idx + 1}`,
      kind: childLayers && childLayers.length > 0 ? 'group' : kind,
      visible: el.getAttribute('visible') !== '0',
      opacityPercent,
      blendMode: el.getAttribute('compositeop') || 'normal',
      children: childLayers,
    });
  });
  return result;
}

async function inspectKrita(buffer: ArrayBuffer, fileName: string, fileSize: number): Promise<ArtworkLayerReport> {
  const rawEntries = parseZipEntries(buffer);
  const archiveEntries = toArchiveEntryItems(rawEntries);

  let width: number | undefined;
  let height: number | undefined;
  let dpi: number | undefined;
  let colorMode: string | undefined;
  let layers: InspectedLayer[] = [];
  let previewObjectUrl: string | undefined;

  const previewEntry =
    rawEntries.find((e) => e.name === 'mergedimage.png') ??
    rawEntries.find((e) => e.name === 'preview.png');
  if (previewEntry) {
    const pngBytes = await extractZipEntryBytes(buffer, previewEntry);
    if (pngBytes && typeof URL !== 'undefined') {
      previewObjectUrl = URL.createObjectURL(new Blob([new Uint8Array(pngBytes)], { type: 'image/png' }));
    }
  }

  const mainDocEntry = rawEntries.find((e) => e.name === 'maindoc.xml');
  if (mainDocEntry && typeof DOMParser !== 'undefined') {
    const xmlBytes = await extractZipEntryBytes(buffer, mainDocEntry);
    if (xmlBytes) {
      const xmlText = new TextDecoder('utf-8', { fatal: false }).decode(xmlBytes);
      const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
      const imgEl = doc.querySelector('IMAGE');
      if (imgEl) {
        const w = Number(imgEl.getAttribute('width'));
        const h = Number(imgEl.getAttribute('height'));
        const xRes = Number(imgEl.getAttribute('x-res'));
        if (Number.isFinite(w) && w > 0) width = w;
        if (Number.isFinite(h) && h > 0) height = h;
        if (Number.isFinite(xRes) && xRes > 0) dpi = Math.round(xRes);
        colorMode = imgEl.getAttribute('colorspacename') || undefined;
        const rootLayersEl = Array.from(imgEl.children).find((c) => c.tagName.toLowerCase() === 'layers') ?? null;
        layers = parseKritaXmlLayers(rootLayersEl);
      }
    }
  }

  const stats = countLayerStats(layers);
  const specs: FileSpecItem[] = [
    { label: 'Định dạng', value: 'Krita Document (.kra)' },
    { label: 'Dung lượng', value: formatBytesCompact(fileSize) },
    ...(width && height ? [{ label: 'Kích thước', value: `${width} × ${height} px` }] : []),
    ...(dpi ? [{ label: 'Độ phân giải (DPI)', value: `${dpi} PPI` }] : []),
    ...(colorMode ? [{ label: 'Hệ màu', value: colorMode }] : []),
    {
      label: 'Tổng Layer',
      value: `${stats.totalLayerCount} (${stats.visibleLayerCount} bật${stats.groupCount > 0 ? ` • ${stats.groupCount} nhóm` : ''})`,
    },
  ];

  return {
    fileName,
    fileSize,
    format: 'KRA',
    supported: true,
    interactiveLayers: false,
    width,
    height,
    dimensionUnit: width && height ? 'px' : undefined,
    colorMode,
    dpi,
    creatorTool: 'Krita',
    totalLayerCount: stats.totalLayerCount,
    visibleLayerCount: stats.visibleLayerCount,
    groupCount: stats.groupCount,
    layers,
    specs,
    archiveEntries,
    previewObjectUrl,
    note:
      layers.length > 0
        ? 'Đã đọc cấu trúc cây layer từ maindoc.xml và ảnh xem trước hợp nhất trong tệp Krita (.kra).'
        : 'Đã kiểm tra gói Krita (.kra). Chưa đọc được cây layer từ maindoc.xml.',
  };
}

async function inspectProcreate(buffer: ArrayBuffer, fileName: string, fileSize: number): Promise<ArtworkLayerReport> {
  const rawEntries = parseZipEntries(buffer);
  const archiveEntries = toArchiveEntryItems(rawEntries);

  let previewObjectUrl: string | undefined;
  const thumbEntry =
    rawEntries.find((e) => e.name.toLowerCase() === 'quicklook/thumbnail.png') ??
    rawEntries.find((e) => e.name.toLowerCase().endsWith('.png'));
  if (thumbEntry) {
    const pngBytes = await extractZipEntryBytes(buffer, thumbEntry);
    if (pngBytes && typeof URL !== 'undefined') {
      previewObjectUrl = URL.createObjectURL(new Blob([new Uint8Array(pngBytes)], { type: 'image/png' }));
    }
  }

  // Group chunk directories as layers if Document.archive binary plist cannot be parsed directly
  const layerDirs = Array.from(
    new Set(
      rawEntries
        .map((e) => e.name)
        .filter((n) => n.includes('/') && !n.startsWith('QuickLook/') && !n.startsWith('__MACOSX/'))
        .map((n) => n.split('/')[0])
        .filter((dir) => /^[0-9a-fA-F-]{8,}$/.test(dir)),
    ),
  );

  const layers: InspectedLayer[] = layerDirs.map((dir, idx) => ({
    id: `procreate-${idx}`,
    name: `Layer ${idx + 1} (${dir.slice(0, 8)})`,
    kind: 'raster',
    visible: true,
    opacityPercent: 100,
    blendMode: 'normal',
  }));

  const specs: FileSpecItem[] = [
    { label: 'Định dạng', value: 'Procreate Document (.procreate)' },
    { label: 'Dung lượng', value: formatBytesCompact(fileSize) },
    { label: 'Số tệp đóng gói', value: `${archiveEntries.filter((e) => !e.isDirectory).length} tệp` },
    { label: 'Số thư mục Layer', value: `${layers.length}` },
  ];

  return {
    fileName,
    fileSize,
    format: 'PROCREATE',
    supported: true,
    interactiveLayers: false,
    creatorTool: 'Procreate',
    totalLayerCount: layers.length,
    visibleLayerCount: layers.length,
    groupCount: 0,
    layers,
    specs,
    archiveEntries,
    previewObjectUrl,
    note:
      'Đã đọc ảnh xem trước QuickLook và danh sách khối layer trong tệp .procreate (dữ liệu pixel nén LZO/LZ4 của iPadOS không giải mã trực tiếp trên trình duyệt).',
  };
}

function extractEmbeddedPng(buffer: ArrayBuffer): Uint8Array | null {
  const bytes = new Uint8Array(buffer);
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  let start = -1;
  for (let i = 0; i <= bytes.length - 8; i++) {
    if (
      bytes[i] === sig[0] &&
      bytes[i + 1] === sig[1] &&
      bytes[i + 2] === sig[2] &&
      bytes[i + 3] === sig[3] &&
      bytes[i + 4] === sig[4] &&
      bytes[i + 5] === sig[5] &&
      bytes[i + 6] === sig[6] &&
      bytes[i + 7] === sig[7]
    ) {
      start = i;
      break;
    }
  }
  if (start < 0) return null;

  // Find IEND chunk (IEND + CRC = 8 bytes after 'IEND')
  for (let i = start + 8; i <= bytes.length - 8; i++) {
    if (bytes[i] === 0x49 && bytes[i + 1] === 0x45 && bytes[i + 2] === 0x4e && bytes[i + 3] === 0x44) {
      return bytes.slice(start, Math.min(bytes.length, i + 8));
    }
  }
  return null;
}

async function inspectBlender(buffer: ArrayBuffer, fileName: string, fileSize: number): Promise<ArtworkLayerReport> {
  let rawBytes = new Uint8Array(buffer);

  // Decompress GZIP-compressed .blend if needed
  if (rawBytes.length >= 2 && rawBytes[0] === 0x1f && rawBytes[1] === 0x8b && typeof DecompressionStream !== 'undefined') {
    try {
      const ds = new DecompressionStream('gzip');
      const decompressed = await new Response(new Blob([rawBytes]).stream().pipeThrough(ds)).arrayBuffer();
      rawBytes = new Uint8Array(decompressed);
    } catch {
      // keep original
    }
  }

  const decoder = new TextDecoder('ascii');
  const magic = decoder.decode(rawBytes.subarray(0, 7));
  const isZstd = rawBytes.length >= 4 && rawBytes[0] === 0x28 && rawBytes[1] === 0xb5 && rawBytes[2] === 0x2f && rawBytes[3] === 0xfd;

  if (magic !== 'BLENDER') {
    return {
      fileName,
      fileSize,
      format: 'BLEND',
      supported: true,
      interactiveLayers: false,
      creatorTool: 'Blender',
      totalLayerCount: 0,
      visibleLayerCount: 0,
      groupCount: 0,
      layers: [],
      specs: [
        { label: 'Định dạng', value: isZstd ? 'Blender (.blend nén Zstd)' : 'Blender (.blend)' },
        { label: 'Dung lượng', value: formatBytesCompact(fileSize) },
      ],
      note: isZstd
        ? 'Tệp .blend được nén Zstandard (Blender 3.0+). Trình duyệt chưa giải nén Zstd để đọc danh sách Object/Collection.'
        : 'Không đọc được header BLENDER chuẩn của tệp .blend.',
    };
  }

  const pointerSize = rawBytes[7] === 0x2d ? 8 : 4; // '-' = 64-bit, '_' = 32-bit
  const littleEndian = rawBytes[8] === 0x76; // 'v' = LE, 'V' = BE
  const verRaw = decoder.decode(rawBytes.subarray(9, 12));
  const versionLabel = /^\d{3}$/.test(verRaw) ? `Blender ${Number(verRaw[0])}.${verRaw.slice(1)}` : 'Blender';

  const view = new DataView(rawBytes.buffer, rawBytes.byteOffset, rawBytes.byteLength);
  const bheadSize = 4 + 4 + pointerSize + 4 + 4;
  let ptr = 12;

  const groupBuckets: Record<string, { label: string; kind: InspectedLayerKind; items: string[] }> = {
    SC: { label: 'Scenes', kind: 'group', items: [] },
    GR: { label: 'Collections', kind: 'group', items: [] },
    OB: { label: 'Objects', kind: 'vector', items: [] },
    ME: { label: 'Meshes', kind: 'shape', items: [] },
    CA: { label: 'Cameras', kind: 'shape', items: [] },
    LA: { label: 'Lights', kind: 'adjustment', items: [] },
    MA: { label: 'Materials', kind: 'raster', items: [] },
  };

  let previewImageUrl: string | undefined;
  const utf8 = new TextDecoder('utf-8', { fatal: false });

  while (ptr + bheadSize <= rawBytes.length) {
    const code = decoder.decode(rawBytes.subarray(ptr, ptr + 4)).replace(/\0+$/, '');
    const size = view.getUint32(ptr + 4, littleEndian);
    const dataStart = ptr + bheadSize;
    const dataEnd = dataStart + size;
    if (dataEnd > rawBytes.length || code === 'ENDB') break;

    if (code === 'TEST' && size >= 8 && !previewImageUrl && typeof document !== 'undefined') {
      const tw = view.getInt32(dataStart, littleEndian);
      const th = view.getInt32(dataStart + 4, littleEndian);
      if (tw > 0 && th > 0 && tw <= 1024 && th <= 1024 && dataStart + 8 + tw * th * 4 <= dataEnd) {
        const c = createCanvas(tw, th);
        const ctx = c.getContext('2d');
        if (ctx) {
          const imgData = ctx.createImageData(tw, th);
          const pixels = rawBytes.subarray(dataStart + 8, dataStart + 8 + tw * th * 4);
          // Blender TEST thumbnail is stored bottom-to-top
          for (let y = 0; y < th; y++) {
            const srcRow = (th - 1 - y) * tw * 4;
            const dstRow = y * tw * 4;
            imgData.data.set(pixels.subarray(srcRow, srcRow + tw * 4), dstRow);
          }
          ctx.putImageData(imgData, 0, 0);
          previewImageUrl = canvasToPreviewDataUrl(c);
        }
      }
    } else if (code in groupBuckets && size > 16) {
      // Search first 128 bytes of ID block for 2-byte prefix (e.g. "OB") + printable name
      const scanEnd = Math.min(dataEnd, dataStart + 128);
      for (let i = dataStart; i < scanEnd - 3; i++) {
        if (rawBytes[i] === code.charCodeAt(0) && rawBytes[i + 1] === code.charCodeAt(1)) {
          let end = i + 2;
          while (end < scanEnd && rawBytes[end] !== 0 && end - (i + 2) < 64) end++;
          const candidate = utf8.decode(rawBytes.subarray(i + 2, end)).trim();
          if (candidate.length > 0 && /^[\x20-\x7E\u00A0-\uFFFF]+$/.test(candidate)) {
            if (!groupBuckets[code].items.includes(candidate)) {
              groupBuckets[code].items.push(candidate);
            }
            break;
          }
        }
      }
    }

    ptr = dataEnd;
  }

  const layers: InspectedLayer[] = Object.entries(groupBuckets)
    .filter(([, bucket]) => bucket.items.length > 0)
    .map(([code, bucket]) => ({
      id: `blend-${code}`,
      name: `${bucket.label} (${bucket.items.length})`,
      kind: 'group',
      visible: true,
      opacityPercent: 100,
      blendMode: 'normal',
      children: bucket.items.map((itemName, idx) => ({
        id: `blend-${code}-${idx}`,
        name: itemName,
        kind: bucket.kind === 'group' ? 'shape' : bucket.kind,
        visible: true,
        opacityPercent: 100,
        blendMode: 'normal',
      })),
    }));

  const stats = countLayerStats(layers);
  const specs: FileSpecItem[] = [
    { label: 'Định dạng', value: `Blender 3D (${versionLabel})` },
    { label: 'Dung lượng', value: formatBytesCompact(fileSize) },
    { label: 'Kiến trúc', value: `${pointerSize * 8}-bit • ${littleEndian ? 'Little-Endian' : 'Big-Endian'}` },
    { label: 'Thành phần Scene', value: `${stats.totalLayerCount} mục (${stats.groupCount} nhóm)` },
  ];

  return {
    fileName,
    fileSize,
    format: 'BLEND',
    supported: true,
    interactiveLayers: false,
    creatorTool: versionLabel,
    totalLayerCount: stats.totalLayerCount,
    visibleLayerCount: stats.visibleLayerCount,
    groupCount: stats.groupCount,
    layers,
    specs,
    previewImageUrl,
    note:
      stats.totalLayerCount > 0
        ? 'Đã đọc danh sách Scene, Collection, Object, Mesh, Camera, Light & Material từ tệp .blend.'
        : 'Đã xác thực tệp Blender (.blend).',
  };
}

const SAI2_BLEND_MAP: Record<string, string> = {
  norm: 'normal',
  mult: 'multiply',
  scrn: 'screen',
  over: 'overlay',
  ddge: 'color dodge',
  burn: 'color burn',
  dark: 'darken',
  ligh: 'lighten',
  hard: 'hard light',
  soft: 'soft light',
  diff: 'difference',
  pass: 'pass through',
};

function mapSai2LayerKind(layerType: string): InspectedLayerKind {
  switch (layerType) {
    case 'fold':
      return 'group';
    case 'text':
      return 'text';
    case 'shap':
      return 'shape';
    case 'liwk':
      return 'vector';
    default:
      return 'raster';
  }
}

function parseSai2LayerAt(
  bytes: Uint8Array,
  view: DataView,
  pos: number,
  maxEnd: number,
  index: number,
): InspectedLayer | null {
  if (pos + 56 > maxEnd) return null;
  const ascii = new TextDecoder('ascii');
  const utf8 = new TextDecoder('utf-8', { fatal: false });
  if (ascii.decode(bytes.subarray(pos, pos + 4)) !== 'layr') return null;

  const layerId = view.getUint32(pos + 4, true);
  const layerType = ascii.decode(bytes.subarray(pos + 16, pos + 20)).replace(/\0/g, '');
  const blendRaw = ascii.decode(bytes.subarray(pos + 44, pos + 48)).replace(/\0/g, '');
  const rawOpacity = view.getUint32(pos + 48, true);
  const flags = view.getUint32(pos + 52, true);

  let name = `Layer ${index + 1}`;
  let ptr = pos + 56;
  let guard = 0;
  const utf16le = new TextDecoder('utf-16le', { fatal: false });
  while (ptr + 4 <= maxEnd && guard < 64) {
    guard++;
    const tagNum = view.getUint32(ptr, true);
    if (tagNum === 0) break;
    if (ptr + 8 > maxEnd) break;
    const tag = ascii.decode(bytes.subarray(ptr, ptr + 4));
    const len = view.getUint32(ptr + 4, true);
    ptr += 8;
    if (len > 4096 || ptr + len > maxEnd) break;
    if (tag === 'name') {
      const slice = bytes.subarray(ptr, ptr + len);
      // SAI2 stores layer names in UTF-16LE (or UTF-8 if no null bytes)
      const hasNullEven = slice.length >= 2 && slice[1] === 0;
      const decoded = (hasNullEven ? utf16le.decode(slice) : utf8.decode(slice)).replace(/\0+$/, '').trim();
      if (decoded) name = decoded;
    }
    ptr += len;
  }

  return {
    id: `sai2-${layerId}-${index}`,
    name,
    kind: mapSai2LayerKind(layerType),
    visible: (flags & 1) !== 0,
    opacityPercent: rawOpacity <= 100 ? rawOpacity : Math.min(100, Math.round((rawOpacity / 255) * 100)),
    blendMode: SAI2_BLEND_MAP[blendRaw] ?? (blendRaw || 'normal'),
  };
}

function inspectSai2(buffer: ArrayBuffer, fileName: string, fileSize: number): ArtworkLayerReport {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const ascii = new TextDecoder('ascii');
  const magic = bytes.length >= 16 ? ascii.decode(bytes.subarray(0, 16)) : '';
  const isSai2Magic = magic === 'SAI-CANVAS-TYPE0';

  const embeddedPng = extractEmbeddedPng(buffer);
  const previewObjectUrl =
    embeddedPng && typeof URL !== 'undefined'
      ? URL.createObjectURL(new Blob([new Uint8Array(embeddedPng)], { type: 'image/png' }))
      : undefined;

  if (!isSai2Magic || bytes.length < 64) {
    return {
      fileName,
      fileSize,
      format: 'SAI2',
      supported: true,
      interactiveLayers: false,
      creatorTool: 'PaintTool SAI 2',
      totalLayerCount: 0,
      visibleLayerCount: 0,
      groupCount: 0,
      layers: [],
      specs: [
        { label: 'Định dạng', value: 'PaintTool SAI 2 (.sai2)' },
        { label: 'Dung lượng', value: formatBytesCompact(fileSize) },
      ],
      previewObjectUrl,
      note: 'Đã xác nhận tệp PaintTool SAI 2 (.sai2).',
    };
  }

  const width = view.getUint32(0x14, true);
  const height = view.getUint32(0x18, true);
  const chunkCount = view.getUint32(0x20, true);
  const layers: InspectedLayer[] = [];
  let previewImageUrl: string | undefined;

  const decodeSai2Thumb = (dataOff: number, dataSize: number) => {
    if (previewImageUrl || typeof document === 'undefined' || dataOff + 16 > bytes.length) return;
    if (ascii.decode(bytes.subarray(dataOff, dataOff + 4)) !== 'thum') return;
    const tw = view.getUint32(dataOff + 4, true);
    const th = view.getUint32(dataOff + 8, true);
    if (tw <= 0 || th <= 0 || tw > 2048 || th > 2048) return;
    const pixelByteLen = tw * th * 4;
    const headerLen =
      dataSize >= 12 + pixelByteLen
        ? dataSize - pixelByteLen
        : dataOff + 16 + pixelByteLen <= bytes.length
          ? 16
          : 12;
    const pixelStart = dataOff + (headerLen >= 12 && headerLen <= 32 ? headerLen : 16);
    if (pixelStart + pixelByteLen > bytes.length) return;

    const c = createCanvas(tw, th);
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const imgData = ctx.createImageData(tw, th);
    const dst = imgData.data;
    for (let p = 0; p < pixelByteLen; p += 4) {
      // SAI2 thum stores BGRA -> convert to RGBA
      dst[p] = bytes[pixelStart + p + 2];
      dst[p + 1] = bytes[pixelStart + p + 1];
      dst[p + 2] = bytes[pixelStart + p];
      dst[p + 3] = bytes[pixelStart + p + 3];
    }
    ctx.putImageData(imgData, 0, 0);
    previewImageUrl = canvasToPreviewDataUrl(c);
  };

  // Primary pass: scan Chunk List starting at 0x40 (64)
  const listStart = 64;
  if (chunkCount > 0 && chunkCount < 100_000 && listStart + chunkCount * 16 <= bytes.length) {
    for (let i = 0; i < chunkCount; i++) {
      const entryOff = listStart + i * 16;
      const chunkType = ascii.decode(bytes.subarray(entryOff, entryOff + 4));
      const dataOff = view.getUint32(entryOff + 8, true);
      const dataSize = view.getUint32(entryOff + 12, true);
      if (chunkType === 'thum') {
        decodeSai2Thumb(dataOff, dataSize);
      } else if (chunkType === 'layr' && dataOff + 56 <= bytes.length) {
        const layer = parseSai2LayerAt(bytes, view, dataOff, Math.min(bytes.length, dataOff + Math.max(dataSize, 512)), layers.length);
        if (layer) layers.push(layer);
      }
    }
  }

  // Fallback pass: scan for "thum" if still missing preview
  if (!previewImageUrl) {
    for (let i = 64; i <= bytes.length - 16; i++) {
      if (bytes[i] === 0x74 && bytes[i + 1] === 0x68 && bytes[i + 2] === 0x75 && bytes[i + 3] === 0x6d) {
        decodeSai2Thumb(i, bytes.length - i);
        if (previewImageUrl) break;
      }
    }
  }

  // Fallback pass: scan for "layr" chunk headers if chunk list offsets differed
  if (layers.length === 0) {
    for (let i = 64; i <= bytes.length - 60; i++) {
      if (bytes[i] === 0x6c && bytes[i + 1] === 0x61 && bytes[i + 2] === 0x79 && bytes[i + 3] === 0x72) {
        const layer = parseSai2LayerAt(bytes, view, i, Math.min(bytes.length, i + 4096), layers.length);
        if (layer) {
          layers.push(layer);
          i += 56;
        }
      }
    }
  }

  const stats = countLayerStats(layers);
  const specs: FileSpecItem[] = [
    { label: 'Định dạng', value: 'PaintTool SAI 2 (.sai2)' },
    { label: 'Dung lượng', value: formatBytesCompact(fileSize) },
    ...(width > 0 && height > 0 && width < 100_000 && height < 100_000
      ? [{ label: 'Kích thước', value: `${width} × ${height} px` }]
      : []),
    {
      label: 'Tổng Layer',
      value: `${stats.totalLayerCount} (${stats.visibleLayerCount} bật${stats.groupCount > 0 ? ` • ${stats.groupCount} nhóm` : ''})`,
    },
  ];

  return {
    fileName,
    fileSize,
    format: 'SAI2',
    supported: true,
    interactiveLayers: false,
    width: width > 0 && width < 100_000 ? width : undefined,
    height: height > 0 && height < 100_000 ? height : undefined,
    dimensionUnit: width > 0 && height > 0 ? 'px' : undefined,
    creatorTool: 'PaintTool SAI 2',
    totalLayerCount: stats.totalLayerCount,
    visibleLayerCount: stats.visibleLayerCount,
    groupCount: stats.groupCount,
    layers,
    specs,
    previewImageUrl,
    previewObjectUrl,
    note:
      layers.length > 0
        ? 'Đã đọc kích thước canvas và danh sách layer từ tệp PaintTool SAI 2 (.sai2).'
        : 'Đã xác nhận chữ ký SAI-CANVAS-TYPE0 của PaintTool SAI 2 (.sai2).',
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
    const previewScale = Math.min(1, PSD_INTERACTIVE_MAX_SIDE / Math.max(psd.width || 1, psd.height || 1));
    const layers = mapPsdLayers(psd.children, 'psd', previewScale);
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
    const scaledFallbackCanvas = rawCanvas ? downscaleAndReleaseCanvas(rawCanvas, previewScale) : undefined;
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
      fallbackCanvas: scaledFallbackCanvas,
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

  if (ext === 'kra') {
    return inspectKrita(buffer, fileName, fileSize);
  }

  if (ext === 'procreate') {
    return inspectProcreate(buffer, fileName, fileSize);
  }

  if (ext === 'blend') {
    return inspectBlender(buffer, fileName, fileSize);
  }

  if (ext === 'sai2') {
    return inspectSai2(buffer, fileName, fileSize);
  }

  if (ext === 'clip' || ext === 'sai') {
    const header = new TextDecoder('latin1').decode(new Uint8Array(buffer.slice(0, 24)));
    const isClipMagic = header.startsWith('CSFCHUNK');
    const embeddedPng = extractEmbeddedPng(buffer);
    const previewObjectUrl =
      embeddedPng && typeof URL !== 'undefined'
        ? URL.createObjectURL(new Blob([new Uint8Array(embeddedPng)], { type: 'image/png' }))
        : undefined;

    const formatCode: ArtworkLayerReport['format'] = ext === 'clip' ? 'CLIP' : 'SAI';
    const formatLabel = ext === 'clip' ? 'Clip Studio Paint (.clip)' : 'PaintTool SAI (.sai)';

    const specs: FileSpecItem[] = [
      { label: 'Định dạng', value: formatLabel },
      { label: 'Dung lượng', value: formatBytesCompact(fileSize) },
      {
        label: 'Chữ ký tệp',
        value: ext === 'clip' ? (isClipMagic ? 'CSFCHUNK hợp lệ' : 'Không khớp CSFCHUNK') : 'Nhị phân .sai',
      },
      ...(previewObjectUrl ? [{ label: 'Ảnh xem trước nhúng', value: 'Có sẵn' }] : []),
    ];

    return {
      fileName,
      fileSize,
      format: formatCode,
      supported: true,
      interactiveLayers: false,
      creatorTool: ext === 'clip' ? 'Clip Studio Paint' : 'PaintTool SAI',
      totalLayerCount: 0,
      visibleLayerCount: 0,
      groupCount: 0,
      layers: [],
      specs,
      previewObjectUrl,
      note:
        ext === 'clip'
          ? isClipMagic
            ? 'Đã xác nhận chữ ký Clip Studio Paint (CSFCHUNK)' +
              (previewObjectUrl ? ' và trích xuất ảnh xem trước nhúng.' : '.') +
              ' Cấu trúc layer .clip lưu trong CSDL nhị phân độc quyền.'
            : 'Tệp .clip không khớp chữ ký CSFCHUNK chuẩn.'
          : `Đã xác nhận tệp ${formatLabel}. Định dạng nhị phân độc quyền của PaintTool SAI không mở cây layer trực tiếp trên trình duyệt.`,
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
