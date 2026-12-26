import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  Arrow,
  Group,
  Image as KonvaImage,
  Layer,
  Line,
  Rect,
  Shape,
  Stage,
  Text,
  Transformer,
} from 'react-konva';
import type Konva from 'konva';
import { uploadMedia } from '../api';
import { useEditorial } from '../editorial';
import type { ArtDocument, ArtGradient, ArtObject, ArtObjectType, ArtPage, ArtResult } from '../types';

type ArtEditorProps = {
  initialDocument?: ArtDocument | null;
  initialImageUrls?: string[];
  headline?: string;
  caption?: string;
  hashtags?: string;
  onClose: () => void;
  onApply: (result: ArtResult) => Promise<void> | void;
};

type FormatPreset = { id: string; label: string; width: number; height: number };
type ShapeType = 'rect' | 'ellipse' | 'triangle' | 'diamond' | 'star' | 'line' | 'arrow' | 'ring';
type TemplateId = 'cover' | 'split' | 'list' | 'quote';

const formatPresets: FormatPreset[] = [
  { id: 'feed', label: 'Feed 4:5 · 1080 × 1350', width: 1080, height: 1350 },
  { id: 'square', label: 'Quadrado · 1080 × 1080', width: 1080, height: 1080 },
  { id: 'story', label: 'Story 9:16 · 1080 × 1920', width: 1080, height: 1920 },
];

const templatePresets: Array<{ id: TemplateId; label: string; hint: string }> = [
  { id: 'cover', label: 'Capa', hint: 'Manchete em destaque' },
  { id: 'split', label: 'Split', hint: 'Bloco de cor lateral' },
  { id: 'list', label: 'Lista', hint: 'Três pontos numerados' },
  { id: 'quote', label: 'Citação', hint: 'Frase em serifa' },
];

const fontFamilies = [
  'Manrope',
  'Space Grotesk',
  'Bebas Neue',
  'Playfair Display',
  'DM Mono',
  'Georgia',
  'Trebuchet MS',
  'Impact',
  'Arial',
];

const fontStyles: Array<{ value: NonNullable<ArtObject['fontStyle']>; label: string }> = [
  { value: 'normal', label: 'Normal' },
  { value: 'bold', label: 'Negrito' },
  { value: 'italic', label: 'Itálico' },
  { value: 'bold italic', label: 'Negrito itálico' },
];

const palette = [
  '#f6f4f0',
  '#ff967b',
  '#fa6d50',
  '#ffd166',
  '#8be0b9',
  '#9aa8ff',
  '#e0b3ff',
  '#b8359e',
  '#121016',
  '#2d2935',
];

const typeLabels: Record<ArtObjectType, string> = {
  text: 'Texto',
  rect: 'Retângulo',
  ellipse: 'Elipse',
  image: 'Imagem',
  triangle: 'Triângulo',
  diamond: 'Losango',
  star: 'Estrela',
  line: 'Linha',
  arrow: 'Seta',
  ring: 'Anel',
};

const typeIcons: Record<ArtObjectType, string> = {
  text: 'T',
  rect: '▭',
  ellipse: '●',
  image: '▣',
  triangle: '△',
  diamond: '◇',
  star: '★',
  line: '╱',
  arrow: '➜',
  ring: '◎',
};

function makeId(prefix: string) {
  const value = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(16).slice(2);
  return `${prefix}-${value}`;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function baseObject(type: ArtObjectType, patch: Partial<ArtObject>): ArtObject {
  return {
    id: makeId('obj'),
    type,
    x: 0,
    y: 0,
    width: 200,
    height: 200,
    rotation: 0,
    opacity: 1,
    fill: '#f6f4f0',
    ...patch,
  };
}

function objectLabel(object: ArtObject) {
  if (object.name?.trim()) return object.name.trim();
  if (object.type === 'text') return (object.text || 'Texto').replace(/\s+/g, ' ').slice(0, 26);
  return typeLabels[object.type];
}

function starPoints(width: number, height: number, numPoints = 5, innerRatio = 0.45) {
  const points: number[] = [];
  const centerX = width / 2;
  const centerY = height / 2;
  const radiusX = width / 2;
  const radiusY = height / 2;
  const inner = clamp(innerRatio, 0.08, 0.95);
  const total = Math.max(3, Math.round(numPoints)) * 2;
  for (let index = 0; index < total; index += 1) {
    const angle = -Math.PI / 2 + (index * Math.PI) / Math.max(3, Math.round(numPoints));
    const factor = index % 2 === 0 ? 1 : inner;
    points.push(
      centerX + Math.cos(angle) * radiusX * factor,
      centerY + Math.sin(angle) * radiusY * factor,
    );
  }
  return points;
}

function gradientPoints(width: number, height: number, angle: number) {
  const radians = (angle * Math.PI) / 180;
  const centerX = width / 2;
  const centerY = height / 2;
  const length = Math.abs(width * Math.cos(radians)) + Math.abs(height * Math.sin(radians));
  const offsetX = (Math.cos(radians) * length) / 2;
  const offsetY = (Math.sin(radians) * length) / 2;
  return {
    start: { x: centerX - offsetX, y: centerY - offsetY },
    end: { x: centerX + offsetX, y: centerY + offsetY },
  };
}

function buildTemplate(
  kind: TemplateId,
  width: number,
  height: number,
  headline: string,
  caption: string,
  hashtags: string,
  brandName = 'NEXO GEEK',
  brandLabel = 'CULTURA POP',
): Pick<ArtPage, 'background' | 'backgroundGradient' | 'showGrid' | 'snapEnabled' | 'objects'> {
  const title = headline.trim() || 'Sua manchete aqui';
  const description = caption.trim()
    ? caption.trim().slice(0, 180)
    : 'Uma chamada curta para acompanhar a manchete.';
  const brand = brandName.trim().toUpperCase() || 'NEXO GEEK';
  const footer = hashtags.trim() || brand;
  const pad = Math.round(width * 0.07);
  const objects: ArtObject[] = [];
  const common = { showGrid: true, snapEnabled: true };

  if (kind === 'split') {
    const split = Math.round(width * 0.38);
    objects.push(
      baseObject('rect', { x: 0, y: 0, width: split, height, fill: '#f6f4f0' }),
      baseObject('rect', { x: split, y: 0, width: width - split, height, fill: '#121016' }),
      baseObject('rect', { x: split, y: 0, width: 10, height, fill: '#fa6d50' }),
      baseObject('text', {
        x: pad,
        y: Math.round(height * 0.1),
        width: split - pad * 1.6,
        height: 0,
        fill: '#8b1f8f',
        text: brand,
        fontSize: 24,
        fontFamily: 'DM Mono',
        fontStyle: 'bold',
        letterSpacing: 2,
      }),
      baseObject('text', {
        x: split + pad,
        y: Math.round(height * 0.16),
        width: width - split - pad * 1.7,
        height: 0,
        fill: '#f6f4f0',
        text: title,
        fontSize: Math.round(width * 0.067),
        fontFamily: 'Space Grotesk',
        fontStyle: 'bold',
        lineHeight: 1.02,
      }),
      baseObject('text', {
        x: split + pad,
        y: Math.round(height * 0.7),
        width: width - split - pad * 1.7,
        height: 0,
        fill: '#cfc7d8',
        text: description.slice(0, 150),
        fontSize: 28,
        fontFamily: 'Manrope',
        lineHeight: 1.35,
      }),
      baseObject('text', {
        x: pad,
        y: height - Math.round(height * 0.12),
        width: split - pad * 1.6,
        height: 0,
        fill: '#121016',
        text: footer,
        fontSize: 22,
        fontFamily: 'DM Mono',
        fontStyle: 'bold',
      }),
    );
    return { background: '#121016', backgroundGradient: null, ...common, objects };
  }

  if (kind === 'list') {
    objects.push(
      baseObject('text', {
        x: pad,
        y: Math.round(height * 0.09),
        width: width - pad * 2,
        height: 0,
        fill: '#ff967b',
        text: 'PASSO A PASSO',
        fontSize: 24,
        fontFamily: 'DM Mono',
        fontStyle: 'bold',
        letterSpacing: 3,
      }),
      baseObject('text', {
        x: pad,
        y: Math.round(height * 0.16),
        width: width - pad * 2,
        height: 0,
        fill: '#f6f4f0',
        text: title,
        fontSize: Math.round(width * 0.072),
        fontFamily: 'Manrope',
        fontStyle: 'bold',
        lineHeight: 1.04,
      }),
    );
    const labels = ['Contexto rápido', 'O que muda', 'Por que importa'];
    const colors = ['#fa6d50', '#b8359e', '#6f5bd4'];
    labels.forEach((label, index) => {
      const y = Math.round(height * 0.41) + index * Math.round(height * 0.13);
      objects.push(
        baseObject('ellipse', { x: pad, y: y - 8, width: 58, height: 58, fill: colors[index] }),
        baseObject('text', {
          x: pad + 14,
          y: y + 7,
          width: 32,
          height: 0,
          fill: '#121016',
          text: String(index + 1),
          fontSize: 26,
          fontFamily: 'DM Mono',
          fontStyle: 'bold',
        }),
        baseObject('text', {
          x: pad + 80,
          y,
          width: width - pad * 2 - 80,
          height: 0,
          fill: '#f6f4f0',
          text: label,
          fontSize: 32,
          fontFamily: 'Manrope',
          fontStyle: 'bold',
        }),
        baseObject('text', {
          x: pad + 80,
          y: y + 44,
          width: width - pad * 2 - 80,
          height: 0,
          fill: '#a9a3b2',
          text: 'Explique este ponto em uma ou duas linhas.',
          fontSize: 22,
          fontFamily: 'Manrope',
        }),
      );
    });
    objects.push(baseObject('text', {
      x: pad,
      y: height - Math.round(height * 0.09),
      width: width - pad * 2,
      height: 0,
      fill: '#777181',
      text: footer,
      fontSize: 20,
      fontFamily: 'DM Mono',
    }));
    return { background: '#121016', backgroundGradient: null, ...common, objects };
  }

  if (kind === 'quote') {
    objects.push(
      baseObject('text', {
        x: pad,
        y: Math.round(height * 0.12),
        width: width - pad * 2,
        height: 0,
        fill: '#fa6d50',
        text: '“',
        fontSize: Math.round(width * 0.24),
        fontFamily: 'Playfair Display',
        fontStyle: 'bold',
      }),
      baseObject('text', {
        x: pad,
        y: Math.round(height * 0.33),
        width: width - pad * 2,
        height: 0,
        fill: '#f6f4f0',
        text: title,
        fontSize: Math.round(width * 0.07),
        fontFamily: 'Playfair Display',
        fontStyle: 'bold italic',
        lineHeight: 1.12,
        align: 'left',
      }),
      baseObject('text', {
        x: pad,
        y: Math.round(height * 0.76),
        width: width - pad * 2,
        height: 0,
        fill: '#a9a3b2',
        text: description.slice(0, 160),
        fontSize: 26,
        fontFamily: 'Manrope',
        lineHeight: 1.35,
      }),
      baseObject('text', {
        x: pad,
        y: height - Math.round(height * 0.1),
        width: width - pad * 2,
        height: 0,
        fill: '#ff967b',
        text: footer,
        fontSize: 22,
        fontFamily: 'DM Mono',
        fontStyle: 'bold',
        letterSpacing: 2,
      }),
    );
    return {
      background: '#1b1622',
      backgroundGradient: { from: '#1b1622', to: '#2d1a34', angle: 135 },
      ...common,
      objects,
    };
  }

  objects.push(
    baseObject('rect', { x: 0, y: 0, width, height: 14, fill: '#ff967b' }),
    baseObject('text', {
      x: pad,
      y: Math.round(height * 0.08),
      width: width - pad * 2,
      height: 0,
      fill: '#ffb39f',
      text: `${brand} · ${brandLabel.toUpperCase()}`,
      fontSize: 26,
      fontFamily: 'DM Mono',
      fontStyle: 'bold',
      letterSpacing: 2,
    }),
    baseObject('text', {
      x: pad,
      y: Math.round(height * 0.3),
      width: width - pad * 2,
      height: 0,
      fill: '#f6f4f0',
      text: title,
      fontSize: Math.round(width * 0.078),
      fontFamily: 'Manrope',
      fontStyle: 'bold',
      lineHeight: 1.06,
    }),
    baseObject('ellipse', {
      x: width - 190,
      y: height - 200,
      width: 250,
      height: 250,
      opacity: 0.32,
      fill: '#b8359e',
    }),
    baseObject('text', {
      x: pad,
      y: height - Math.round(height * 0.11),
      width: width - pad * 2,
      height: 0,
      fill: '#d8d2df',
      text: footer,
      fontSize: 30,
      fontFamily: 'Manrope',
    }),
  );
  if (width > 700) {
    objects.push(baseObject('text', {
      x: pad,
      y: Math.round(height * 0.68),
      width: width - pad * 3,
      height: 0,
      fill: '#c9c2d1',
      text: description,
      fontSize: 32,
      fontFamily: 'Manrope',
      lineHeight: 1.3,
    }));
  }
  return { background: '#121016', backgroundGradient: null, ...common, objects };
}

function buildInitialDocument(input: {
  initialDocument?: ArtDocument | null;
  initialImageUrls?: string[];
  headline?: string;
  caption?: string;
  hashtags?: string;
  brandName?: string;
  brandLabel?: string;
}): ArtDocument {
  const source = input.initialDocument;
  if (source && source.version === 1 && Array.isArray(source.pages) && source.pages.length) {
    return {
      version: 1,
      width: Number(source.width) || 1080,
      height: Number(source.height) || 1350,
      pages: source.pages.slice(0, 10).map((page) => ({
        id: page.id || makeId('page'),
        background: page.background || '#121016',
        backgroundImage: page.backgroundImage || null,
        backgroundGradient: page.backgroundGradient ?? null,
        showGrid: page.showGrid ?? false,
        snapEnabled: page.snapEnabled ?? true,
        objects: Array.isArray(page.objects) ? page.objects.slice(0, 150).map((object) => ({ ...object })) : [],
      })),
    };
  }

  const images = (input.initialImageUrls ?? []).filter(Boolean).slice(0, 10);
  const width = 1080;
  const height = 1350;

  if (images.length) {
    return {
      version: 1,
      width,
      height,
      pages: images.map((src) => ({
        id: makeId('page'),
        background: '#121016',
        backgroundImage: src,
        backgroundGradient: null,
        showGrid: false,
        snapEnabled: true,
        objects: [],
      })),
    };
  }

  const template = buildTemplate('cover', width, height, input.headline ?? '', input.caption ?? '', input.hashtags ?? '', input.brandName, input.brandLabel);
  return {
    version: 1,
    width,
    height,
    pages: [{ id: makeId('page'), backgroundImage: null, ...template }],
  };
}

function loadImageSize(src: string) {
  return new Promise<{ width: number; height: number }>((resolve, reject) => {
    const image = new window.Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve({ width: image.naturalWidth || image.width, height: image.naturalHeight || image.height });
    image.onerror = () => reject(new Error('Não foi possível carregar a imagem.'));
    image.src = src;
  });
}

function useImage(src?: string | null) {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!src) {
      setImage(null);
      return;
    }
    const next = new window.Image();
    next.crossOrigin = 'anonymous';
    next.onload = () => setImage(next);
    next.onerror = () => setImage(null);
    next.src = src;
    return () => {
      next.onload = null;
      next.onerror = null;
    };
  }, [src]);
  return image;
}

function ArtImageNode({ object, common }: { object: ArtObject; common: Record<string, unknown> }) {
  const image = useImage(object.src);
  const width = Math.max(1, object.width);
  const height = Math.max(1, object.height);
  const fit = object.imageFit ?? 'cover';
  let drawWidth = width;
  let drawHeight = height;
  let offsetX = 0;
  let offsetY = 0;

  if (image && fit !== 'stretch') {
    const ratio = fit === 'contain'
      ? Math.min(width / image.width, height / image.height)
      : Math.max(width / image.width, height / image.height);
    drawWidth = image.width * ratio;
    drawHeight = image.height * ratio;
    offsetX = (width - drawWidth) / 2;
    offsetY = (height - drawHeight) / 2;
  }

  const flipX = Boolean(object.flipX);
  const flipY = Boolean(object.flipY);
  const radius = Math.max(0, object.cornerRadius ?? 0);

  return (
    <Group
      {...common}
      clipFunc={(context) => {
        const limited = Math.min(radius, width / 2, height / 2);
        context.beginPath();
        if (limited <= 0) {
          context.rect(0, 0, width, height);
          return;
        }
        context.moveTo(limited, 0);
        context.lineTo(width - limited, 0);
        context.arcTo(width, 0, width, limited, limited);
        context.lineTo(width, height - limited);
        context.arcTo(width, height, width - limited, height, limited);
        context.lineTo(limited, height);
        context.arcTo(0, height, 0, height - limited, limited);
        context.lineTo(0, limited);
        context.arcTo(0, 0, limited, 0, limited);
        context.closePath();
      }}
      height={height}
      width={width}
    >
      {image ? (
        <KonvaImage
          height={drawHeight}
          image={image}
          scaleX={flipX ? -1 : 1}
          scaleY={flipY ? -1 : 1}
          width={drawWidth}
          x={offsetX + (flipX ? drawWidth : 0)}
          y={offsetY + (flipY ? drawHeight : 0)}
        />
      ) : (
        <Rect fill="#26222f" height={height} width={width} />
      )}
    </Group>
  );
}

function ArtBackgroundImage({ src, width, height }: { src: string; width: number; height: number }) {
  const image = useImage(src);
  if (!image) return null;
  const scale = Math.max(width / image.width, height / image.height);
  const cropWidth = width / scale;
  const cropHeight = height / scale;
  return (
    <KonvaImage
      crop={{
        x: Math.max(0, (image.width - cropWidth) / 2),
        y: Math.max(0, (image.height - cropHeight) / 2),
        width: Math.min(image.width, cropWidth),
        height: Math.min(image.height, cropHeight),
      }}
      height={height}
      image={image}
      width={width}
    />
  );
}

export function ArtEditor({
  initialDocument,
  initialImageUrls = [],
  headline = '',
  caption = '',
  hashtags = '',
  onClose,
  onApply,
}: ArtEditorProps) {
  const { profile } = useEditorial();
  const brandName = profile.brandName.toUpperCase();
  const brandLabel = profile.label.toUpperCase();
  const [doc, setDoc] = useState<ArtDocument>(() => buildInitialDocument({
    initialDocument,
    initialImageUrls,
    headline,
    caption,
    hashtags,
    brandName,
    brandLabel,
  }));
  const [activePageId, setActivePageId] = useState(() => doc.pages[0]?.id ?? '');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [past, setPast] = useState<ArtDocument[]>([]);
  const [future, setFuture] = useState<ArtDocument[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState('Arraste, redimensione e combine textos, formas e imagens.');
  const [dirty, setDirty] = useState(false);
  const [viewport, setViewport] = useState({ width: 760, height: 760 });
  const [zoom, setZoom] = useState(1);
  const [exporting, setExporting] = useState(false);

  const docRef = useRef<ArtDocument>(doc);
  useEffect(() => {
    docRef.current = doc;
  }, [doc]);

  const stageRef = useRef<Konva.Stage | null>(null);
  const transformerRef = useRef<Konva.Transformer | null>(null);
  const verticalGuideRef = useRef<Konva.Line | null>(null);
  const horizontalGuideRef = useRef<Konva.Line | null>(null);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const textAreaRef = useRef<HTMLTextAreaElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const backgroundInputRef = useRef<HTMLInputElement | null>(null);

  const page = useMemo(
    () => doc.pages.find((entry) => entry.id === activePageId) ?? doc.pages[0],
    [doc.pages, activePageId],
  );
  const selected = useMemo(
    () => page?.objects.find((object) => object.id === selectedId) ?? null,
    [page, selectedId],
  );

  const fitScale = Math.max(0.1, Math.min(1, viewport.width / doc.width, viewport.height / doc.height));
  const scale = Math.max(0.04, fitScale * zoom);
  const displayWidth = Math.max(1, Math.round(doc.width * scale));
  const displayHeight = Math.max(1, Math.round(doc.height * scale));
  const stageScaleX = displayWidth / doc.width;
  const stageScaleY = displayHeight / doc.height;
  const exportPixelRatio = 1 / stageScaleX;

  useEffect(() => {
    const element = shellRef.current;
    if (!element) return;
    const update = () => {
      setViewport({
        width: Math.max(240, element.clientWidth - 48),
        height: Math.max(240, element.clientHeight - 48),
      });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const transformer = transformerRef.current;
    const stage = stageRef.current;
    if (!transformer || !stage) return;
    if (!selectedId || exporting || selected?.locked || selected?.hidden) {
      transformer.nodes([]);
      transformer.getLayer()?.batchDraw();
      return;
    }
    const node = stage.findOne(`#${selectedId}`);
    transformer.nodes(node ? [node] : []);
    transformer.getLayer()?.batchDraw();
  }, [selectedId, page?.objects, activePageId, doc.width, doc.height, exporting, selected?.locked, selected?.hidden]);

  const apply = useCallback((updater: (current: ArtDocument) => ArtDocument) => {
    const current = docRef.current;
    const next = updater(current);
    if (next === current) return;
    docRef.current = next;
    setPast((entries) => [...entries.slice(-39), current]);
    setFuture([]);
    setDirty(true);
    setDoc(next);
  }, []);

  function updatePage(pageId: string, updater: (current: ArtPage) => ArtPage) {
    apply((current) => ({
      ...current,
      pages: current.pages.map((entry) => (entry.id === pageId ? updater(entry) : entry)),
    }));
  }

  function updateObject(id: string, patch: Partial<ArtObject>) {
    if (!page) return;
    updatePage(page.id, (current) => ({
      ...current,
      objects: current.objects.map((object) => (object.id === id ? { ...object, ...patch } : object)),
    }));
  }

  function addObject(object: ArtObject) {
    if (!page) return;
    updatePage(page.id, (current) => ({ ...current, objects: [...current.objects, object] }));
    setSelectedId(object.id);
  }

  function undo() {
    if (!past.length) return;
    const previous = past[past.length - 1];
    docRef.current = previous;
    setPast(past.slice(0, -1));
    setFuture([doc, ...future].slice(0, 40));
    setDoc(previous);
    setDirty(true);
  }

  function redo() {
    if (!future.length) return;
    const next = future[0];
    docRef.current = next;
    setPast([...past.slice(-39), doc]);
    setFuture(future.slice(1));
    setDoc(next);
    setDirty(true);
  }

  function hideGuideLines() {
    const vertical = verticalGuideRef.current;
    const horizontal = horizontalGuideRef.current;
    if (vertical) vertical.visible(false);
    if (horizontal) horizontal.visible(false);
    vertical?.getLayer()?.batchDraw();
  }

  function showGuideLines(vertical: number | null, horizontal: number | null) {
    const verticalLine = verticalGuideRef.current;
    const horizontalLine = horizontalGuideRef.current;
    const current = docRef.current;
    if (verticalLine) {
      verticalLine.visible(vertical !== null);
      if (vertical !== null) verticalLine.points([vertical, 0, vertical, current.height]);
    }
    if (horizontalLine) {
      horizontalLine.visible(horizontal !== null);
      if (horizontal !== null) horizontalLine.points([0, horizontal, current.width, horizontal]);
    }
    verticalLine?.getLayer()?.batchDraw();
  }

  function snapNode(object: ArtObject, node: Konva.Node) {
    const currentPage = page;
    if (!currentPage || currentPage.snapEnabled === false) {
      hideGuideLines();
      return;
    }
    const threshold = 7 / Math.max(0.06, stageScaleX);
    const left = node.x();
    const top = node.y();
    const xEdges = [left, left + object.width / 2, left + object.width];
    const yEdges = [top, top + object.height / 2, top + object.height];
    const verticalTargets: number[] = [0, doc.width / 2, doc.width];
    const horizontalTargets: number[] = [0, doc.height / 2, doc.height];

    for (const other of currentPage.objects) {
      if (other.id === object.id || other.hidden) continue;
      verticalTargets.push(other.x, other.x + other.width / 2, other.x + other.width);
      horizontalTargets.push(other.y, other.y + other.height / 2, other.y + other.height);
    }

    let bestX: { delta: number; guide: number } | null = null;
    for (const target of verticalTargets) {
      for (const edge of xEdges) {
        const delta = target - edge;
        if (Math.abs(delta) <= threshold && (!bestX || Math.abs(delta) < Math.abs(bestX.delta))) {
          bestX = { delta, guide: target };
        }
      }
    }

    let bestY: { delta: number; guide: number } | null = null;
    for (const target of horizontalTargets) {
      for (const edge of yEdges) {
        const delta = target - edge;
        if (Math.abs(delta) <= threshold && (!bestY || Math.abs(delta) < Math.abs(bestY.delta))) {
          bestY = { delta, guide: target };
        }
      }
    }

    if (bestX) node.x(node.x() + bestX.delta);
    if (bestY) node.y(node.y() + bestY.delta);
    showGuideLines(bestX?.guide ?? null, bestY?.guide ?? null);
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) {
        if (event.key === 'Escape') target.blur();
        return;
      }
      const modifier = event.ctrlKey || event.metaKey;
      if (modifier && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (modifier && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        redo();
        return;
      }
      if (modifier && event.key.toLowerCase() === 'd') {
        if (selectedId) {
          event.preventDefault();
          duplicateObject(selectedId);
        }
        return;
      }
      if (modifier && event.key === 'Enter') {
        event.preventDefault();
        void exportPages();
        return;
      }
      if (event.key === 'Delete' || event.key === 'Backspace') {
        if (selectedId) {
          event.preventDefault();
          deleteObject(selectedId);
        }
        return;
      }
      if (event.key === 'Escape') {
        if (selectedId) setSelectedId(null);
        return;
      }
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
        if (!selectedId) return;
        event.preventDefault();
        const step = event.shiftKey ? 20 : 2;
        const deltaX = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
        const deltaY = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
        nudgeSelected(deltaX, deltaY);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  function switchPage(id: string) {
    setActivePageId(id);
    setSelectedId(null);
  }

  function addPage() {
    if (doc.pages.length >= 10) {
      setMessage('O Instagram aceita no máximo 10 imagens por carrossel.');
      return;
    }
    const next: ArtPage = {
      id: makeId('page'),
      background: page?.background ?? '#121016',
      backgroundImage: null,
      backgroundGradient: page?.backgroundGradient ?? null,
      showGrid: page?.showGrid ?? false,
      snapEnabled: page?.snapEnabled ?? true,
      objects: [],
    };
    apply((current) => ({ ...current, pages: [...current.pages, next] }));
    setActivePageId(next.id);
    setSelectedId(null);
  }

  function duplicatePage() {
    if (!page) return;
    if (doc.pages.length >= 10) {
      setMessage('O Instagram aceita no máximo 10 imagens por carrossel.');
      return;
    }
    const copy: ArtPage = {
      ...page,
      id: makeId('page'),
      objects: page.objects.map((object) => ({
        ...object,
        id: makeId('obj'),
        x: object.x + 24,
        y: object.y + 24,
      })),
    };
    apply((current) => ({ ...current, pages: [...current.pages, copy] }));
    setActivePageId(copy.id);
    setSelectedId(null);
  }

  function deletePage() {
    if (!page || doc.pages.length <= 1) return;
    const index = doc.pages.findIndex((entry) => entry.id === page.id);
    const remaining = doc.pages.filter((entry) => entry.id !== page.id);
    apply((current) => ({ ...current, pages: remaining }));
    setActivePageId(remaining[Math.max(0, index - 1)]?.id ?? remaining[0].id);
    setSelectedId(null);
  }

  function moveObject(id: string, direction: -1 | 1) {
    if (!page) return;
    const index = page.objects.findIndex((object) => object.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= page.objects.length) return;
    updatePage(page.id, (current) => {
      const objects = [...current.objects];
      [objects[index], objects[target]] = [objects[target], objects[index]];
      return { ...current, objects };
    });
  }

  function moveObjectTo(id: string, position: 'front' | 'back') {
    if (!page) return;
    const object = page.objects.find((entry) => entry.id === id);
    if (!object) return;
    updatePage(page.id, (current) => ({
      ...current,
      objects: position === 'front'
        ? [...current.objects.filter((entry) => entry.id !== id), object]
        : [object, ...current.objects.filter((entry) => entry.id !== id)],
    }));
  }

  function duplicateObject(id: string) {
    if (!page) return;
    const source = page.objects.find((object) => object.id === id);
    if (!source) return;
    const copy = {
      ...source,
      id: makeId('obj'),
      x: source.x + 28,
      y: source.y + 28,
      name: source.name ? `${source.name} cópia` : undefined,
    };
    addObject(copy);
  }

  function deleteObject(id: string) {
    if (!page) return;
    updatePage(page.id, (current) => ({ ...current, objects: current.objects.filter((object) => object.id !== id) }));
    if (selectedId === id) setSelectedId(null);
  }

  function nudgeSelected(deltaX: number, deltaY: number) {
    if (!selected) return;
    updateObject(selected.id, {
      x: clamp(selected.x + deltaX, -selected.width, doc.width),
      y: clamp(selected.y + deltaY, -selected.height, doc.height),
    });
  }

  function alignSelected(where: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') {
    if (!selected) return;
    if (where === 'left') updateObject(selected.id, { x: 0 });
    if (where === 'center') updateObject(selected.id, { x: Math.round((doc.width - selected.width) / 2) });
    if (where === 'right') updateObject(selected.id, { x: doc.width - selected.width });
    if (where === 'top') updateObject(selected.id, { y: 0 });
    if (where === 'middle') updateObject(selected.id, { y: Math.round((doc.height - selected.height) / 2) });
    if (where === 'bottom') updateObject(selected.id, { y: doc.height - selected.height });
  }

  function addText(preset: 'title' | 'body' | 'label' = 'body') {
    const base = {
      id: makeId('obj'),
      type: 'text' as const,
      x: Math.round(doc.width * 0.1),
      y: Math.round(doc.height * 0.42),
      width: Math.round(doc.width * 0.8),
      height: 0,
      rotation: 0,
      opacity: 1,
      fill: '#f6f4f0',
      align: 'left' as const,
    };
    if (preset === 'title') {
      addObject({
        ...base,
        text: 'Título de impacto',
        fontSize: Math.round(doc.width * 0.085),
        fontFamily: 'Manrope',
        fontStyle: 'bold',
        lineHeight: 1.04,
      });
    } else if (preset === 'label') {
      addObject({
        ...base,
        text: brandName,
        fontSize: 30,
        fontFamily: 'DM Mono',
        fontStyle: 'bold',
        letterSpacing: 2,
        fill: '#ff967b',
      });
    } else {
      addObject({
        ...base,
        text: 'Escreva aqui a informação que precisa aparecer na arte.',
        fontSize: Math.round(doc.width * 0.038),
        fontFamily: 'Manrope',
        fontStyle: 'normal',
        lineHeight: 1.3,
      });
    }
  }

  function addShape(type: ShapeType) {
    const size = Math.round(doc.width * 0.36);
    const x = Math.round((doc.width - size) / 2);
    const y = Math.round((doc.height - size) / 2);
    const object = baseObject(type, {
      x,
      y,
      width: size,
      height: size,
      opacity: 0.92,
      fill: '#ff967b',
    });

    if (type === 'rect') object.cornerRadius = 18;
    if (type === 'ellipse') object.fill = '#b8359e';
    if (type === 'triangle') object.fill = '#ffd166';
    if (type === 'diamond') object.fill = '#9aa8ff';
    if (type === 'star') {
      object.fill = '#ffd166';
      object.numPoints = 5;
      object.innerRadiusRatio = 0.45;
    }
    if (type === 'ring') {
      object.fill = '#8be0b9';
      object.innerRadiusRatio = 0.55;
    }
    if (type === 'line' || type === 'arrow') {
      const lineWidth = Math.round(doc.width * 0.48);
      object.width = lineWidth;
      object.height = type === 'arrow' ? 100 : 56;
      object.x = Math.round((doc.width - lineWidth) / 2);
      object.y = Math.round(doc.height / 2 - object.height / 2);
      object.fill = type === 'arrow' ? '#ff967b' : '#f6f4f0';
      object.strokeWidth = 10;
    }
    addObject(object);
  }

  async function uploadAndAddImage(file: File) {
    setBusy('image');
    setMessage('Enviando imagem para o painel…');
    try {
      const uploaded = await uploadMedia(file);
      const path = uploaded.path || uploaded.url;
      if (!path) throw new Error('O servidor não retornou o caminho da imagem.');
      const size = await loadImageSize(path);
      const maxWidth = doc.width * 0.72;
      const maxHeight = doc.height * 0.72;
      const ratio = Math.min(maxWidth / size.width, maxHeight / size.height, 1);
      const width = Math.max(40, Math.round(size.width * ratio));
      const height = Math.max(40, Math.round(size.height * ratio));
      addObject({
        id: makeId('obj'),
        type: 'image',
        x: Math.round((doc.width - width) / 2),
        y: Math.round((doc.height - height) / 2),
        width,
        height,
        rotation: 0,
        opacity: 1,
        fill: '#000000',
        src: path,
        imageFit: 'cover',
      });
      setMessage(uploaded.publishable
        ? 'Imagem adicionada. Ela já pode ser publicada.'
        : 'Imagem adicionada. Configure a URL pública do painel para publicar pela Meta.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível adicionar a imagem.');
    } finally {
      setBusy(null);
    }
  }

  async function uploadBackground(file: File) {
    setBusy('background');
    setMessage('Enviando imagem de fundo…');
    try {
      const uploaded = await uploadMedia(file);
      const path = uploaded.path || uploaded.url;
      if (!path) throw new Error('O servidor não retornou o caminho da imagem.');
      if (page) updatePage(page.id, (current) => ({ ...current, backgroundImage: path }));
      setMessage('Fundo aplicado.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível aplicar o fundo.');
    } finally {
      setBusy(null);
    }
  }

  function changeFormat(presetId: string) {
    const preset = formatPresets.find((entry) => entry.id === presetId);
    if (!preset) return;
    apply((current) => ({ ...current, width: preset.width, height: preset.height }));
    setMessage(`Formato alterado para ${preset.width} × ${preset.height}. Ajuste os elementos se precisar.`);
  }

  function applyTemplate(kind: TemplateId) {
    if (!page) return;
    const template = buildTemplate(kind, doc.width, doc.height, headline, caption, hashtags, brandName, brandLabel);
    updatePage(page.id, (current) => ({ ...current, ...template, backgroundImage: null }));
    setSelectedId(null);
    const preset = templatePresets.find((entry) => entry.id === kind);
    setMessage(`Modelo "${preset?.label ?? kind}" aplicado. Ajuste os textos e as cores como quiser.`);
  }

  function toggleGradient(enabled: boolean) {
    if (!page) return;
    updatePage(page.id, (current) => ({
      ...current,
      backgroundGradient: enabled
        ? current.backgroundGradient ?? {
          from: current.background || '#121016',
          to: '#b8359e',
          angle: 135,
        }
        : null,
    }));
  }

  function updateGradient(patch: Partial<ArtGradient>) {
    if (!page) return;
    updatePage(page.id, (current) => ({
      ...current,
      backgroundGradient: {
        from: current.backgroundGradient?.from ?? current.background ?? '#121016',
        to: current.backgroundGradient?.to ?? '#b8359e',
        angle: current.backgroundGradient?.angle ?? 135,
        ...patch,
      },
    }));
  }

  function handleTransformEnd(object: ArtObject, node: Konva.Node) {
    const scaleX = node.scaleX();
    const scaleY = node.scaleY();
    node.scaleX(1);
    node.scaleY(1);
    if (object.type === 'text') {
      updateObject(object.id, {
        x: node.x(),
        y: node.y(),
        rotation: node.rotation(),
        width: Math.max(60, Math.round(object.width * scaleX)),
        fontSize: Math.max(9, Math.round((object.fontSize ?? 48) * scaleY)),
      });
      return;
    }
    const width = Math.max(20, Math.round(object.width * scaleX));
    const height = Math.max(20, Math.round(object.height * scaleY));
    updateObject(object.id, {
      x: node.x(),
      y: node.y(),
      rotation: node.rotation(),
      width,
      height,
    });
  }

  function renderObject(object: ArtObject) {
    const common: Record<string, unknown> = {
      id: object.id,
      x: object.x,
      y: object.y,
      rotation: object.rotation,
      opacity: object.opacity,
      draggable: !busy && !object.locked,
      onDragStart: () => hideGuideLines(),
      onClick: (event: Konva.KonvaEventObject<MouseEvent>) => {
        event.cancelBubble = true;
        setSelectedId(object.id);
      },
      onTap: (event: Konva.KonvaEventObject<TouchEvent>) => {
        event.cancelBubble = true;
        setSelectedId(object.id);
      },
      onDblClick: () => {
        setSelectedId(object.id);
        if (object.type === 'text') window.setTimeout(() => textAreaRef.current?.focus(), 30);
      },
      onDragMove: (event: Konva.KonvaEventObject<DragEvent>) => snapNode(object, event.target),
      onDragEnd: (event: Konva.KonvaEventObject<DragEvent>) => {
        hideGuideLines();
        updateObject(object.id, { x: event.target.x(), y: event.target.y() });
      },
      onTransformEnd: (event: Konva.KonvaEventObject<Event>) => handleTransformEnd(object, event.target),
    };

    if (object.type === 'text') {
      const content = object.text ?? '';
      return (
        <Text
          {...common}
          key={object.id}
          align={object.align ?? 'left'}
          fill={object.fill}
          fontFamily={object.fontFamily ?? 'Manrope'}
          fontSize={object.fontSize ?? 48}
          fontStyle={object.fontStyle ?? 'normal'}
          letterSpacing={object.letterSpacing ?? 0}
          lineHeight={object.lineHeight ?? 1.15}
          shadowBlur={object.shadowBlur ?? 0}
          shadowColor={object.shadowColor ?? '#000000'}
          shadowOffsetX={object.shadowOffsetX ?? 0}
          shadowOffsetY={object.shadowOffsetY ?? 0}
          stroke={object.strokeWidth ? object.stroke ?? '#121016' : undefined}
          strokeWidth={object.strokeWidth ?? 0}
          text={object.textCase === 'upper' ? content.toUpperCase() : content}
          textDecoration={object.textDecoration ?? ''}
          width={object.width}
        />
      );
    }
    if (object.type === 'rect') {
      return (
        <Rect
          {...common}
          key={object.id}
          cornerRadius={object.cornerRadius ?? 0}
          fill={object.fill}
          height={object.height}
          stroke={object.strokeWidth ? object.stroke ?? '#121016' : undefined}
          strokeWidth={object.strokeWidth ?? 0}
          width={object.width}
        />
      );
    }
    if (object.type === 'ellipse') {
      return (
        <Shape
          {...common}
          fill={object.fill}
          height={Math.max(1, object.height)}
          key={object.id}
          sceneFunc={(context, shape) => {
            const radiusX = Math.max(1, object.width / 2);
            const radiusY = Math.max(1, object.height / 2);
            context.beginPath();
            context.ellipse(radiusX, radiusY, radiusX, radiusY, 0, 0, Math.PI * 2, false);
            context.fillStrokeShape(shape);
          }}
          stroke={object.strokeWidth ? object.stroke ?? '#121016' : undefined}
          strokeWidth={object.strokeWidth ?? 0}
          width={Math.max(1, object.width)}
        />
      );
    }
    if (object.type === 'triangle' || object.type === 'diamond' || object.type === 'star') {
      const points = object.type === 'triangle'
        ? [object.width / 2, 0, object.width, object.height, 0, object.height]
        : object.type === 'diamond'
          ? [object.width / 2, 0, object.width, object.height / 2, object.width / 2, object.height, 0, object.height / 2]
          : starPoints(object.width, object.height, object.numPoints ?? 5, object.innerRadiusRatio ?? 0.45);
      return (
        <Line
          {...common}
          closed
          fill={object.fill}
          key={object.id}
          points={points}
          stroke={object.strokeWidth ? object.stroke ?? '#121016' : undefined}
          strokeWidth={object.strokeWidth ?? 0}
        />
      );
    }
    if (object.type === 'ring') {
      return (
        <Shape
          {...common}
          fill={object.fill}
          height={Math.max(1, object.height)}
          key={object.id}
          sceneFunc={(context, shape) => {
            const radiusX = Math.max(4, object.width / 2);
            const radiusY = Math.max(4, object.height / 2);
            const inner = clamp(object.innerRadiusRatio ?? 0.55, 0.08, 0.94);
            context.beginPath();
            context.ellipse(radiusX, radiusY, radiusX, radiusY, 0, 0, Math.PI * 2, false);
            context.ellipse(radiusX, radiusY, radiusX * inner, radiusY * inner, 0, 0, Math.PI * 2, true);
            context.fillStrokeShape(shape);
          }}
          stroke={object.strokeWidth ? object.stroke ?? '#121016' : undefined}
          strokeWidth={object.strokeWidth ?? 0}
          width={Math.max(1, object.width)}
        />
      );
    }
    if (object.type === 'line' || object.type === 'arrow') {
      const stroke = object.fill || '#f6f4f0';
      const strokeWidth = Math.max(1, object.strokeWidth ?? 8);
      const middle = object.height / 2;
      if (object.type === 'arrow') {
        return (
          <Arrow
            {...common}
            fill={stroke}
            key={object.id}
            lineCap="round"
            pointerLength={clamp(object.width * 0.12, 12, 46)}
            pointerWidth={clamp(object.width * 0.12, 12, 46)}
            points={[0, middle, object.width, middle]}
            stroke={stroke}
            strokeWidth={strokeWidth}
          />
        );
      }
      return (
        <Line
          {...common}
          key={object.id}
          lineCap="round"
          points={[0, middle, object.width, middle]}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      );
    }
    return <ArtImageNode common={common} key={object.id} object={object} />;
  }

  async function waitForPainting() {
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  }

  async function pageToFile(index: number, pageId: string) {
    const stage = stageRef.current;
    if (!stage) throw new Error('A área de desenho ainda não está pronta.');
    flushSync(() => setActivePageId(pageId));
    await waitForPainting();
    stage.batchDraw();
    const png = stage.toDataURL({ pixelRatio: exportPixelRatio, mimeType: 'image/png' });
    let blob = await (await fetch(png)).blob();
    let extension = 'png';
    let mimeType = 'image/png';
    if (blob.size > 7.2 * 1024 * 1024) {
      const jpeg = stage.toDataURL({ pixelRatio: exportPixelRatio, mimeType: 'image/jpeg', quality: 0.9 });
      blob = await (await fetch(jpeg)).blob();
      extension = 'jpg';
      mimeType = 'image/jpeg';
    }
    return new File([blob], `arte-${index + 1}.${extension}`, { type: mimeType });
  }

  async function exportPages() {
    if (!stageRef.current) return;
    setBusy('export');
    setMessage('Preparando a arte para salvar…');
    const originalPage = activePageId;
    const currentDoc = docRef.current;
    try {
      await document.fonts.ready.catch(() => undefined);
      await Promise.all(
        fontFamilies.map((font) => document.fonts.load(`700 80px "${font}"`).catch(() => undefined)),
      );
      flushSync(() => {
        setExporting(true);
        setSelectedId(null);
      });
      transformerRef.current?.nodes([]);
      hideGuideLines();
      await waitForPainting();
      const urls: string[] = [];
      for (const [index, entry] of currentDoc.pages.entries()) {
        setMessage(`Exportando slide ${index + 1} de ${currentDoc.pages.length}…`);
        const file = await pageToFile(index, entry.id);
        const uploaded = await uploadMedia(file);
        if (!uploaded.path) throw new Error('O servidor não retornou o caminho da arte exportada.');
        urls.push(uploaded.path);
      }
      await onApply({ imageUrls: urls, document: currentDoc });
      setDirty(false);
      setMessage(`${urls.length} ${urls.length === 1 ? 'arte salva' : 'artes salvas'} no post.`);
    } catch (error) {
      setMessage(error instanceof Error
        ? `${error.message} Se uma imagem externa bloquear a exportação, envie o arquivo pelo editor.`
        : 'Não foi possível exportar a arte.');
    } finally {
      flushSync(() => setActivePageId(originalPage));
      flushSync(() => setExporting(false));
      await waitForPainting();
      transformerRef.current?.getLayer()?.batchDraw();
      setBusy(null);
    }
  }

  async function downloadCurrent() {
    if (!stageRef.current) return;
    setBusy('download');
    try {
      await document.fonts.ready.catch(() => undefined);
      flushSync(() => {
        setExporting(true);
        setSelectedId(null);
      });
      transformerRef.current?.nodes([]);
      hideGuideLines();
      await waitForPainting();
      const url = stageRef.current.toDataURL({ pixelRatio: exportPixelRatio, mimeType: 'image/png' });
      const link = document.createElement('a');
      link.href = url;
      link.download = `arte-${activePageId.slice(-6)}.png`;
      link.click();
      setMessage('PNG baixado.');
    } catch {
      setMessage('Não foi possível baixar o PNG. Verifique se alguma imagem externa bloqueia o canvas.');
    } finally {
      flushSync(() => setExporting(false));
      await waitForPainting();
      setBusy(null);
    }
  }

  function requestClose() {
    if (dirty && !window.confirm('Fechar o editor e descartar as alterações que não foram aplicadas ao post?')) return;
    onClose();
  }

  const presetValue = formatPresets.find((entry) => entry.width === doc.width && entry.height === doc.height)?.id ?? 'custom';
  const canUndo = past.length > 0;
  const canRedo = future.length > 0;
  const pageIndex = Math.max(0, doc.pages.findIndex((entry) => entry.id === activePageId));
  const gradientOn = Boolean(page?.backgroundGradient);
  const gridOn = page?.showGrid ?? false;
  const snapOn = page?.snapEnabled !== false;
  const shadowOn = Boolean(selected && (selected.shadowBlur ?? 0) > 0);
  const gradient = page?.backgroundGradient;
  const gradientVector = gradientPoints(doc.width, doc.height, gradient?.angle ?? 135);
  const gridStep = Math.max(40, Math.round(doc.width / 12 / 10) * 10);
  const visibleObjects = (page?.objects ?? []).filter((object) => !object.hidden);

  return (
    <div className="art-editor" role="dialog" aria-modal="true" aria-label="Editor de arte">
      <header className="art-editor-top">
        <div className="art-editor-title">
          <span className="art-editor-mark">✦</span>
          <div>
            <p className="eyebrow">EDITOR DE ARTE</p>
            <strong>{doc.width} × {doc.height} px</strong>
          </div>
        </div>
        <div className="art-editor-tools">
          <select
            aria-label="Formato da arte"
            className="art-select"
            onChange={(event) => changeFormat(event.target.value)}
            value={presetValue}
          >
            {presetValue === 'custom' ? <option value="custom" disabled>Personalizado</option> : null}
            {formatPresets.map((preset) => (
              <option key={preset.id} value={preset.id}>{preset.label}</option>
            ))}
          </select>
          <button className="art-icon-button" disabled={!canUndo} onClick={undo} title="Desfazer (Ctrl+Z)" type="button">↶</button>
          <button className="art-icon-button" disabled={!canRedo} onClick={redo} title="Refazer (Ctrl+Shift+Z)" type="button">↷</button>
          <div className="art-zoom" title="Zoom do canvas">
            <button onClick={() => setZoom((value) => clamp(Number((value - 0.1).toFixed(2)), 0.3, 2.5))} type="button">−</button>
            <span>{Math.round(scale * 100)}%</span>
            <button onClick={() => setZoom((value) => clamp(Number((value + 0.1).toFixed(2)), 0.3, 2.5))} type="button">+</button>
            <button onClick={() => setZoom(1)} title="Ajustar à tela" type="button">Ajustar</button>
          </div>
          <button className="art-ghost-button" onClick={requestClose} type="button">Fechar</button>
        </div>
      </header>

      <div className="art-editor-body">
        <aside className="art-sidebar">
          <div className="art-panel-heading">
            <span>Páginas</span>
            <small>{doc.pages.length}/10</small>
          </div>
          <div className="art-pages">
            {doc.pages.map((entry, index) => (
              <button
                className={`art-page-chip ${entry.id === activePageId ? 'active' : ''}`}
                key={entry.id}
                onClick={() => switchPage(entry.id)}
                type="button"
              >
                <span className="art-page-number">{index + 1}</span>
                <span className="art-page-meta">
                  <i
                    style={{
                      background: entry.backgroundGradient
                        ? `linear-gradient(135deg, ${entry.backgroundGradient.from}, ${entry.backgroundGradient.to})`
                        : entry.background,
                    }}
                  />
                  {entry.objects.length} {entry.objects.length === 1 ? 'elemento' : 'elementos'}
                </span>
              </button>
            ))}
            <button className="art-add-page" onClick={addPage} type="button">+ Nova página</button>
          </div>

          <div className="art-panel-heading"><span>Modelos</span></div>
          <div className="art-template-grid">
            {templatePresets.map((template) => (
              <button key={template.id} onClick={() => applyTemplate(template.id)} type="button">
                <b>{template.label}</b>
                <span>{template.hint}</span>
              </button>
            ))}
          </div>

          <div className="art-panel-heading"><span>Adicionar</span></div>
          <div className="art-add-grid">
            <button onClick={() => addText('title')} type="button"><b>T</b>Título</button>
            <button onClick={() => addText('body')} type="button"><b>¶</b>Texto</button>
            <button onClick={() => addText('label')} type="button"><b>#</b>Etiqueta</button>
            <button onClick={() => addShape('rect')} type="button"><b>▭</b>Retângulo</button>
            <button onClick={() => addShape('ellipse')} type="button"><b>●</b>Círculo</button>
            <button onClick={() => addShape('triangle')} type="button"><b>△</b>Triângulo</button>
            <button onClick={() => addShape('diamond')} type="button"><b>◇</b>Losango</button>
            <button onClick={() => addShape('star')} type="button"><b>★</b>Estrela</button>
            <button onClick={() => addShape('line')} type="button"><b>╱</b>Linha</button>
            <button onClick={() => addShape('arrow')} type="button"><b>➜</b>Seta</button>
            <button onClick={() => addShape('ring')} type="button"><b>◎</b>Anel</button>
            <button disabled={busy === 'image'} onClick={() => imageInputRef.current?.click()} type="button"><b>▣</b>Imagem</button>
          </div>
          <input
            accept="image/jpeg,image/png,image/webp"
            className="art-hidden-input"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void uploadAndAddImage(file);
            }}
            ref={imageInputRef}
            type="file"
          />

          <div className="art-panel-heading">
            <span>Camadas</span>
            <small>{page?.objects.length ?? 0}</small>
          </div>
          <div className="art-layers">
            {page?.objects.length ? [...page.objects].reverse().map((object) => (
              <div
                className={`art-layer ${object.id === selectedId ? 'active' : ''} ${object.hidden ? 'muted' : ''}`}
                key={object.id}
                onClick={() => setSelectedId(object.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') setSelectedId(object.id);
                }}
                role="button"
                tabIndex={0}
              >
                <span>{typeIcons[object.type]}</span>
                <span className="art-layer-name">{objectLabel(object)}</span>
                {object.hidden ? <span className="art-layer-flag">off</span> : null}
                {object.locked ? <span className="art-layer-flag">lock</span> : null}
              </div>
            )) : <p className="art-empty">Adicione um texto, forma ou imagem para começar.</p>}
          </div>
        </aside>

        <div className="art-canvas-shell" ref={shellRef}>
          <div className="art-canvas-stage">
            <div
              className="art-canvas-frame"
              style={{ width: displayWidth, height: displayHeight }}
            >
              <Stage
                height={displayHeight}
                onMouseDown={(event) => {
                  if (event.target === event.target.getStage()) setSelectedId(null);
                }}
                ref={stageRef}
                scaleX={stageScaleX}
                scaleY={stageScaleY}
                width={displayWidth}
              >
                <Layer>
                  <Rect
                    fill={gradient ? undefined : page?.background ?? '#121016'}
                    fillLinearGradientColorStops={gradient ? [0, gradient.from, 1, gradient.to] : undefined}
                    fillLinearGradientEndPoint={gradient ? gradientVector.end : undefined}
                    fillLinearGradientStartPoint={gradient ? gradientVector.start : undefined}
                    height={doc.height}
                    listening
                    onMouseDown={() => setSelectedId(null)}
                    width={doc.width}
                    x={0}
                    y={0}
                  />
                  {!exporting && gridOn ? (
                    <>
                      {Array.from({ length: Math.max(1, Math.floor(doc.width / gridStep) - 1) }, (_, index) => (
                        <Line
                          key={`grid-v-${index}`}
                          listening={false}
                          points={[(index + 1) * gridStep, 0, (index + 1) * gridStep, doc.height]}
                          stroke="rgba(255,255,255,0.08)"
                          strokeWidth={1 / stageScaleX}
                        />
                      ))}
                      {Array.from({ length: Math.max(1, Math.floor(doc.height / gridStep) - 1) }, (_, index) => (
                        <Line
                          key={`grid-h-${index}`}
                          listening={false}
                          points={[0, (index + 1) * gridStep, doc.width, (index + 1) * gridStep]}
                          stroke="rgba(255,255,255,0.08)"
                          strokeWidth={1 / stageScaleX}
                        />
                      ))}
                    </>
                  ) : null}
                  {page?.backgroundImage ? (
                    <ArtBackgroundImage height={doc.height} src={page.backgroundImage} width={doc.width} />
                  ) : null}
                  {visibleObjects.map((object) => renderObject(object))}
                </Layer>
                <Layer listening={false}>
                  <Line
                    ref={verticalGuideRef}
                    points={[0, 0, 0, doc.height]}
                    stroke="#ff967b"
                    strokeWidth={1.5 / stageScaleX}
                    visible={false}
                  />
                  <Line
                    ref={horizontalGuideRef}
                    points={[0, 0, doc.width, 0]}
                    stroke="#ff967b"
                    strokeWidth={1.5 / stageScaleX}
                    visible={false}
                  />
                </Layer>
                <Layer>
                  <Transformer
                    anchorSize={16 / stageScaleX}
                    borderStroke="#ff967b"
                    borderStrokeWidth={2 / stageScaleX}
                    boundBoxFunc={(oldBox, newBox) => (newBox.width < 24 || newBox.height < 24 ? oldBox : newBox)}
                    keepRatio={false}
                    ref={transformerRef}
                    rotateAnchorOffset={32 / stageScaleX}
                  />
                </Layer>
              </Stage>
            </div>
          </div>
          <div className="art-canvas-hint">
            <span>Slide {pageIndex + 1} de {doc.pages.length}</span>
            <span>{Math.round(scale * 100)}% · guias {snapOn ? 'ativas' : 'desligadas'} · grade {gridOn ? 'ligada' : 'desligada'}</span>
          </div>
        </div>

        <aside className="art-inspector">
          {selected ? (
            <>
              <div className="art-panel-heading">
                <span>{typeLabels[selected.type]}</span>
                <small>{selected.hidden ? 'oculta' : selected.locked ? 'bloqueada' : 'selecionado'}</small>
              </div>

              <div className="art-toggle-row">
                <button
                  className={selected.hidden ? 'active' : ''}
                  onClick={() => updateObject(selected.id, { hidden: !selected.hidden })}
                  type="button"
                >
                  {selected.hidden ? 'Mostrar camada' : 'Ocultar camada'}
                </button>
                <button
                  className={selected.locked ? 'active' : ''}
                  onClick={() => updateObject(selected.id, { locked: !selected.locked })}
                  type="button"
                >
                  {selected.locked ? 'Desbloquear' : 'Bloquear'}
                </button>
              </div>

              <label className="art-field">
                <span>Nome da camada</span>
                <input
                  onChange={(event) => updateObject(selected.id, { name: event.target.value })}
                  placeholder={typeLabels[selected.type]}
                  value={selected.name ?? ''}
                />
              </label>

              {selected.type === 'text' ? (
                <>
                  <label className="art-field">
                    <span>Conteúdo</span>
                    <textarea
                      onChange={(event) => updateObject(selected.id, { text: event.target.value })}
                      ref={textAreaRef}
                      rows={4}
                      value={selected.text ?? ''}
                    />
                  </label>
                  <label className="art-field">
                    <span>Fonte</span>
                    <select
                      onChange={(event) => updateObject(selected.id, { fontFamily: event.target.value })}
                      value={selected.fontFamily ?? 'Manrope'}
                    >
                      {fontFamilies.map((font) => <option key={font}>{font}</option>)}
                    </select>
                  </label>
                  <div className="art-field-row">
                    <NumberField
                      label="Tamanho"
                      min={8}
                      onChange={(value) => updateObject(selected.id, { fontSize: Math.max(8, value) || 8 })}
                      value={selected.fontSize ?? 48}
                    />
                    <label className="art-field">
                      <span>Estilo</span>
                      <select
                        onChange={(event) => updateObject(selected.id, { fontStyle: event.target.value as ArtObject['fontStyle'] })}
                        value={selected.fontStyle ?? 'normal'}
                      >
                        {fontStyles.map((style) => <option key={style.value} value={style.value}>{style.label}</option>)}
                      </select>
                    </label>
                  </div>
                  <div className="art-field-row">
                    <NumberField
                      label="Espaço entre letras"
                      min={-20}
                      onChange={(value) => updateObject(selected.id, { letterSpacing: value })}
                      step={0.5}
                      value={selected.letterSpacing ?? 0}
                    />
                    <NumberField
                      label="Altura da linha"
                      min={0.6}
                      onChange={(value) => updateObject(selected.id, { lineHeight: value || 1.15 })}
                      step={0.05}
                      value={selected.lineHeight ?? 1.15}
                    />
                  </div>
                  <div className="art-field">
                    <span>Caixa do texto</span>
                    <div className="art-segment">
                      <button
                        className={(selected.textCase ?? 'none') === 'none' ? 'active' : ''}
                        onClick={() => updateObject(selected.id, { textCase: 'none' })}
                        type="button"
                      >
                        Normal
                      </button>
                      <button
                        className={selected.textCase === 'upper' ? 'active' : ''}
                        onClick={() => updateObject(selected.id, { textCase: 'upper' })}
                        type="button"
                      >
                        CAIXA ALTA
                      </button>
                    </div>
                  </div>
                  <div className="art-field">
                    <span>Alinhamento</span>
                    <div className="art-segment">
                      {(['left', 'center', 'right'] as const).map((align) => (
                        <button
                          className={(selected.align ?? 'left') === align ? 'active' : ''}
                          key={align}
                          onClick={() => updateObject(selected.id, { align })}
                          type="button"
                        >
                          {align === 'left' ? 'Esq.' : align === 'center' ? 'Centro' : 'Dir.'}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="art-field">
                    <span>Decoração</span>
                    <div className="art-segment">
                      {([['', 'Nenhuma'], ['underline', 'Sublinhado'], ['line-through', 'Riscado']] as const).map(([decoration, label]) => (
                        <button
                          className={(selected.textDecoration ?? '') === decoration ? 'active' : ''}
                          key={label}
                          onClick={() => updateObject(selected.id, { textDecoration: decoration })}
                          type="button"
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <ColorField
                    label="Cor do texto"
                    onChange={(fill) => updateObject(selected.id, { fill })}
                    value={selected.fill}
                  />
                  <ColorField
                    label="Contorno do texto"
                    onChange={(stroke) => updateObject(selected.id, {
                      stroke,
                      strokeWidth: selected.strokeWidth || 2,
                    })}
                    value={selected.stroke ?? '#121016'}
                  />
                  <NumberField
                    label="Espessura do contorno"
                    max={24}
                    min={0}
                    onChange={(value) => updateObject(selected.id, { strokeWidth: clamp(value, 0, 24) })}
                    value={selected.strokeWidth ?? 0}
                  />
                  <div className="art-toggle-row">
                    <button
                      className={shadowOn ? 'active' : ''}
                      onClick={() => updateObject(selected.id, shadowOn
                        ? { shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 0 }
                        : { shadowBlur: 16, shadowOffsetX: 0, shadowOffsetY: 8, shadowColor: '#000000' })}
                      type="button"
                    >
                      {shadowOn ? 'Sombra ativa' : 'Adicionar sombra'}
                    </button>
                  </div>
                  {shadowOn ? (
                    <>
                      <ColorField
                        label="Cor da sombra"
                        onChange={(shadowColor) => updateObject(selected.id, { shadowColor })}
                        value={selected.shadowColor ?? '#000000'}
                      />
                      <div className="art-field-row">
                        <NumberField
                          label="Desfoque"
                          max={80}
                          min={0}
                          onChange={(value) => updateObject(selected.id, { shadowBlur: clamp(value, 0, 80) })}
                          value={selected.shadowBlur ?? 16}
                        />
                        <NumberField
                          label="Deslocar Y"
                          max={80}
                          min={-80}
                          onChange={(value) => updateObject(selected.id, { shadowOffsetY: value })}
                          value={selected.shadowOffsetY ?? 8}
                        />
                      </div>
                    </>
                  ) : null}
                </>
              ) : null}

              {selected.type === 'image' ? (
                <>
                  <div className="art-field">
                    <span>Encaixe da imagem</span>
                    <div className="art-segment">
                      {([['cover', 'Cobrir'], ['contain', 'Conter'], ['stretch', 'Esticar']] as const).map(([fit, label]) => (
                        <button
                          className={(selected.imageFit ?? 'cover') === fit ? 'active' : ''}
                          key={fit}
                          onClick={() => updateObject(selected.id, { imageFit: fit })}
                          type="button"
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <NumberField
                    label="Cantos arredondados"
                    min={0}
                    onChange={(value) => updateObject(selected.id, { cornerRadius: Math.max(0, value) })}
                    value={selected.cornerRadius ?? 0}
                  />
                  <div className="art-toggle-row">
                    <button
                      className={selected.flipX ? 'active' : ''}
                      onClick={() => updateObject(selected.id, { flipX: !selected.flipX })}
                      type="button"
                    >
                      Espelhar horizontal
                    </button>
                    <button
                      className={selected.flipY ? 'active' : ''}
                      onClick={() => updateObject(selected.id, { flipY: !selected.flipY })}
                      type="button"
                    >
                      Espelhar vertical
                    </button>
                  </div>
                </>
              ) : null}

              {selected.type !== 'text' && selected.type !== 'image' ? (
                <ColorField
                  label={selected.type === 'line' || selected.type === 'arrow' ? 'Cor da linha' : 'Preenchimento'}
                  onChange={(fill) => updateObject(selected.id, { fill })}
                  value={selected.fill}
                />
              ) : null}

              {selected.type !== 'text' && selected.type !== 'image' && selected.type !== 'line' && selected.type !== 'arrow' ? (
                <>
                  <ColorField
                    label="Contorno"
                    onChange={(stroke) => updateObject(selected.id, {
                      stroke,
                      strokeWidth: selected.strokeWidth || 2,
                    })}
                    value={selected.stroke ?? '#121016'}
                  />
                  <NumberField
                    label="Espessura do contorno"
                    max={40}
                    min={0}
                    onChange={(value) => updateObject(selected.id, { strokeWidth: clamp(value, 0, 40) })}
                    value={selected.strokeWidth ?? 0}
                  />
                </>
              ) : null}

              {selected.type === 'line' || selected.type === 'arrow' ? (
                <NumberField
                  label="Espessura da linha"
                  max={80}
                  min={1}
                  onChange={(value) => updateObject(selected.id, { strokeWidth: clamp(value, 1, 80) })}
                  value={selected.strokeWidth ?? 8}
                />
              ) : null}

              {selected.type === 'rect' ? (
                <NumberField
                  label="Cantos arredondados"
                  min={0}
                  onChange={(value) => updateObject(selected.id, { cornerRadius: Math.max(0, value) })}
                  value={selected.cornerRadius ?? 0}
                />
              ) : null}

              {selected.type === 'star' ? (
                <div className="art-field-row">
                  <NumberField
                    label="Pontas"
                    max={12}
                    min={3}
                    onChange={(value) => updateObject(selected.id, { numPoints: clamp(Math.round(value), 3, 12) })}
                    value={selected.numPoints ?? 5}
                  />
                  <NumberField
                    label="Miolo (%)"
                    max={90}
                    min={10}
                    onChange={(value) => updateObject(selected.id, { innerRadiusRatio: clamp(value / 100, 0.08, 0.95) })}
                    value={Math.round((selected.innerRadiusRatio ?? 0.45) * 100)}
                  />
                </div>
              ) : null}

              {selected.type === 'ring' ? (
                <NumberField
                  label="Miolo do anel (%)"
                  max={90}
                  min={10}
                  onChange={(value) => updateObject(selected.id, { innerRadiusRatio: clamp(value / 100, 0.08, 0.94) })}
                  value={Math.round((selected.innerRadiusRatio ?? 0.55) * 100)}
                />
              ) : null}

              <div className="art-panel-heading art-subheading"><span>Posição e tamanho</span></div>
              <div className="art-field-row">
                <NumberField
                  label="X"
                  onChange={(value) => updateObject(selected.id, { x: value })}
                  value={Math.round(selected.x)}
                />
                <NumberField
                  label="Y"
                  onChange={(value) => updateObject(selected.id, { y: value })}
                  value={Math.round(selected.y)}
                />
              </div>
              <div className="art-field-row">
                <NumberField
                  label="Largura"
                  min={8}
                  onChange={(value) => updateObject(selected.id, { width: Math.max(8, value) })}
                  value={Math.round(selected.width)}
                />
                {selected.type === 'text' ? (
                  <NumberField
                    disabled
                    label="Altura (auto)"
                    onChange={() => undefined}
                    value={Math.round(selected.height)}
                  />
                ) : (
                  <NumberField
                    label="Altura"
                    min={8}
                    onChange={(value) => updateObject(selected.id, { height: Math.max(8, value) })}
                    value={Math.round(selected.height)}
                  />
                )}
              </div>
              <div className="art-field-row">
                <NumberField
                  label="Rotação"
                  onChange={(value) => updateObject(selected.id, { rotation: value })}
                  value={Math.round(selected.rotation)}
                />
                <label className="art-field">
                  <span>Opacidade {Math.round(selected.opacity * 100)}%</span>
                  <input
                    max={1}
                    min={0.05}
                    onChange={(event) => updateObject(selected.id, { opacity: Number(event.target.value) })}
                    step={0.05}
                    type="range"
                    value={selected.opacity}
                  />
                </label>
              </div>

              <div className="art-field">
                <span>Alinhar à página</span>
                <div className="art-align-grid">
                  <button onClick={() => alignSelected('left')} type="button">Esquerda</button>
                  <button onClick={() => alignSelected('center')} type="button">Centro</button>
                  <button onClick={() => alignSelected('right')} type="button">Direita</button>
                  <button onClick={() => alignSelected('top')} type="button">Topo</button>
                  <button onClick={() => alignSelected('middle')} type="button">Meio</button>
                  <button onClick={() => alignSelected('bottom')} type="button">Base</button>
                </div>
              </div>

              <div className="art-layer-actions">
                <button onClick={() => moveObjectTo(selected.id, 'front')} type="button">Trazer à frente</button>
                <button onClick={() => moveObjectTo(selected.id, 'back')} type="button">Enviar ao fundo</button>
                <button onClick={() => moveObject(selected.id, 1)} type="button">↑ Subir</button>
                <button onClick={() => moveObject(selected.id, -1)} type="button">↓ Descer</button>
                <button onClick={() => duplicateObject(selected.id)} type="button">Duplicar</button>
                <button className="danger" onClick={() => deleteObject(selected.id)} type="button">Excluir</button>
              </div>
            </>
          ) : (
            <>
              <div className="art-panel-heading"><span>Arte</span><small>nenhum elemento</small></div>
              <p className="art-empty">Selecione um elemento no canvas ou na lista de camadas para editar.</p>
            </>
          )}

          <div className="art-panel-heading art-background-heading"><span>Fundo da página</span></div>
          <ColorField
            label="Cor base"
            onChange={(background) => page && updatePage(page.id, (current) => ({ ...current, background }))}
            value={page?.background ?? '#121016'}
          />
          <div className="art-toggle-row">
            <button
              className={gradientOn ? 'active' : ''}
              onClick={() => toggleGradient(!gradientOn)}
              type="button"
            >
              {gradientOn ? 'Gradiente ativo' : 'Usar gradiente'}
            </button>
            <button
              className={gridOn ? 'active' : ''}
              onClick={() => page && updatePage(page.id, (current) => ({ ...current, showGrid: !gridOn }))}
              type="button"
            >
              {gridOn ? 'Grade ligada' : 'Mostrar grade'}
            </button>
          </div>
          {gradient ? (
            <>
              <ColorField
                label="Cor inicial"
                onChange={(from) => updateGradient({ from })}
                value={gradient.from}
              />
              <ColorField
                label="Cor final"
                onChange={(to) => updateGradient({ to })}
                value={gradient.to}
              />
              <NumberField
                label="Ângulo do gradiente"
                max={360}
                min={0}
                onChange={(angle) => updateGradient({ angle: clamp(angle, 0, 360) })}
                value={Math.round(gradient.angle)}
              />
            </>
          ) : null}
          <div className="art-toggle-row">
            <button
              className={snapOn ? 'active' : ''}
              onClick={() => page && updatePage(page.id, (current) => ({ ...current, snapEnabled: !snapOn }))}
              type="button"
            >
              {snapOn ? 'Guias magnéticas ativas' : 'Ativar guias magnéticas'}
            </button>
          </div>
          <div className="art-background-actions">
            <button disabled={busy === 'background'} onClick={() => backgroundInputRef.current?.click()} type="button">Enviar imagem de fundo</button>
            {page?.backgroundImage ? (
              <button onClick={() => page && updatePage(page.id, (current) => ({ ...current, backgroundImage: null }))} type="button">Remover fundo</button>
            ) : null}
          </div>
          <input
            accept="image/jpeg,image/png,image/webp"
            className="art-hidden-input"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void uploadBackground(file);
            }}
            ref={backgroundInputRef}
            type="file"
          />

          <div className="art-page-actions">
            <button onClick={duplicatePage} type="button">Duplicar página</button>
            <button className="danger" disabled={doc.pages.length <= 1} onClick={deletePage} type="button">Excluir página</button>
          </div>
        </aside>
      </div>

      <footer className="art-editor-bottom">
        <p className={`art-status ${busy ? 'busy' : ''}`} role="status">{message}</p>
        <div className="art-bottom-actions">
          <button className="art-ghost-button" disabled={Boolean(busy)} onClick={downloadCurrent} type="button">Baixar PNG</button>
          <button className="primary-button" disabled={Boolean(busy)} onClick={exportPages} type="button">
            {busy === 'export' ? 'Salvando arte…' : `Salvar ${doc.pages.length > 1 ? `${doc.pages.length} artes` : 'arte'} no post`}
          </button>
        </div>
      </footer>
    </div>
  );
}

function NumberField({
  label,
  value,
  min,
  max,
  step = 1,
  disabled = false,
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <label className="art-field">
      <span>{label}</span>
      <input
        disabled={disabled}
        max={max}
        min={min}
        onChange={(event) => onChange(Number(event.target.value))}
        step={step}
        type="number"
        value={Number.isFinite(value) ? value : 0}
      />
    </label>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const safeValue = /^#[0-9a-f]{6}$/i.test(value) ? value : '#f6f4f0';
  return (
    <div className="art-field">
      <span>{label}</span>
      <div className="art-color-row">
        <input onChange={(event) => onChange(event.target.value)} type="color" value={safeValue} />
        <input onChange={(event) => onChange(event.target.value)} value={value} />
        <div className="art-swatches">
          {palette.map((color) => (
            <button
              aria-label={color}
              className={value.toLowerCase() === color.toLowerCase() ? 'active' : ''}
              key={color}
              onClick={() => onChange(color)}
              style={{ background: color }}
              type="button"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
