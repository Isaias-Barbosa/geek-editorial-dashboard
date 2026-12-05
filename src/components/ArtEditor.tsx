import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Ellipse, Image as KonvaImage, Layer, Rect, Stage, Text, Transformer } from 'react-konva';
import type Konva from 'konva';
import { uploadMedia } from '../api';
import type { ArtDocument, ArtObject, ArtPage, ArtResult } from '../types';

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

const formatPresets: FormatPreset[] = [
  { id: 'feed', label: 'Feed 4:5 · 1080 × 1350', width: 1080, height: 1350 },
  { id: 'square', label: 'Quadrado · 1080 × 1080', width: 1080, height: 1080 },
  { id: 'story', label: 'Story 9:16 · 1080 × 1920', width: 1080, height: 1920 },
];

const fontFamilies = ['Manrope', 'DM Mono', 'Georgia', 'Trebuchet MS', 'Impact', 'Arial'];
const fontStyles: Array<{ value: NonNullable<ArtObject['fontStyle']>; label: string }> = [
  { value: 'normal', label: 'Normal' },
  { value: 'bold', label: 'Negrito' },
  { value: 'italic', label: 'Itálico' },
  { value: 'bold italic', label: 'Negrito itálico' },
];
const palette = ['#f6f4f0', '#ff967b', '#ffd166', '#8be0b9', '#9aa8ff', '#e0b3ff', '#121016'];

function makeId(prefix: string) {
  const value = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(16).slice(2);
  return `${prefix}-${value}`;
}

function pageWithTemplate(width: number, height: number, headline: string, caption: string, hashtags: string): ArtPage {
  const safeHeadline = headline.trim() || 'Sua manchete aqui';
  const footer = hashtags.trim() || 'NEXO GEEK';
  const objects: ArtObject[] = [
    {
      id: makeId('obj'),
      type: 'rect',
      x: 0,
      y: 0,
      width,
      height: 14,
      rotation: 0,
      opacity: 1,
      fill: '#ff967b',
    },
    {
      id: makeId('obj'),
      type: 'text',
      x: 76,
      y: 104,
      width: width - 152,
      height: 0,
      rotation: 0,
      opacity: 1,
      fill: '#ffb39f',
      text: 'NEXO GEEK · CULTURA POP',
      fontSize: 26,
      fontFamily: 'DM Mono',
      fontStyle: 'bold',
      align: 'left',
      lineHeight: 1.2,
    },
    {
      id: makeId('obj'),
      type: 'text',
      x: 76,
      y: Math.round(height * 0.3),
      width: width - 152,
      height: 0,
      rotation: 0,
      opacity: 1,
      fill: '#f6f4f0',
      text: safeHeadline,
      fontSize: Math.round(width * 0.078),
      fontFamily: 'Manrope',
      fontStyle: 'bold',
      align: 'left',
      lineHeight: 1.06,
    },
    {
      id: makeId('obj'),
      type: 'ellipse',
      x: width - 170,
      y: height - 178,
      width: 250,
      height: 250,
      rotation: 0,
      opacity: 0.36,
      fill: '#b8359e',
      radiusX: 125,
      radiusY: 125,
    },
    {
      id: makeId('obj'),
      type: 'text',
      x: 76,
      y: height - 148,
      width: width - 152,
      height: 0,
      rotation: 0,
      opacity: 1,
      fill: '#d8d2df',
      text: footer,
      fontSize: 30,
      fontFamily: 'Manrope',
      fontStyle: 'normal',
      align: 'left',
      lineHeight: 1.25,
    },
  ];

  if (caption.trim() && width > 700) {
    objects.push({
      id: makeId('obj'),
      type: 'text',
      x: 76,
      y: Math.round(height * 0.68),
      width: width - 240,
      height: 0,
      rotation: 0,
      opacity: 0.9,
      fill: '#c9c2d1',
      text: caption.trim().slice(0, 180),
      fontSize: 32,
      fontFamily: 'Manrope',
      fontStyle: 'normal',
      align: 'left',
      lineHeight: 1.3,
    });
  }

  return { id: makeId('page'), background: '#121016', backgroundImage: null, objects };
}

function buildInitialDocument(input: {
  initialDocument?: ArtDocument | null;
  initialImageUrls?: string[];
  headline?: string;
  caption?: string;
  hashtags?: string;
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
        objects: Array.isArray(page.objects) ? page.objects.slice(0, 150) : [],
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
        objects: [],
      })),
    };
  }

  return {
    version: 1,
    width,
    height,
    pages: [pageWithTemplate(width, height, input.headline ?? '', input.caption ?? '', input.hashtags ?? '')],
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
  return (
    <KonvaImage
      {...common}
      image={image ?? undefined}
      width={object.width}
      height={object.height}
    />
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
      image={image}
      width={width}
      height={height}
      crop={{
        x: Math.max(0, (image.width - cropWidth) / 2),
        y: Math.max(0, (image.height - cropHeight) / 2),
        width: Math.min(image.width, cropWidth),
        height: Math.min(image.height, cropHeight),
      }}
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
  const [doc, setDoc] = useState<ArtDocument>(() => buildInitialDocument({
    initialDocument,
    initialImageUrls,
    headline,
    caption,
    hashtags,
  }));
  const [activePageId, setActivePageId] = useState(() => doc.pages[0]?.id ?? '');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [past, setPast] = useState<ArtDocument[]>([]);
  const [future, setFuture] = useState<ArtDocument[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState('Arraste, redimensione e combine textos, formas e imagens.');
  const [dirty, setDirty] = useState(false);
  const [viewport, setViewport] = useState({ width: 760, height: 760 });

  const docRef = useRef<ArtDocument>(doc);
  useEffect(() => {
    docRef.current = doc;
  }, [doc]);

  const stageRef = useRef<Konva.Stage | null>(null);
  const transformerRef = useRef<Konva.Transformer | null>(null);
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

  const scale = Math.max(0.12, Math.min(1, viewport.width / doc.width, viewport.height / doc.height));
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
    if (!selectedId) {
      transformer.nodes([]);
      transformer.getLayer()?.batchDraw();
      return;
    }
    const node = stage.findOne(`#${selectedId}`);
    transformer.nodes(node ? [node] : []);
    transformer.getLayer()?.batchDraw();
  }, [selectedId, page?.objects, activePageId, doc.width, doc.height]);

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

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (!(event.ctrlKey || event.metaKey)) return;
      if (event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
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
      objects: page.objects.map((object) => ({ ...object, id: makeId('obj'), x: object.x + 24, y: object.y + 24 })),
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

  function duplicateObject(id: string) {
    if (!page) return;
    const source = page.objects.find((object) => object.id === id);
    if (!source) return;
    const copy = { ...source, id: makeId('obj'), x: source.x + 28, y: source.y + 28 };
    addObject(copy);
  }

  function deleteObject(id: string) {
    if (!page) return;
    updatePage(page.id, (current) => ({ ...current, objects: current.objects.filter((object) => object.id !== id) }));
    if (selectedId === id) setSelectedId(null);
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
        text: 'NEXO GEEK',
        fontSize: 30,
        fontFamily: 'DM Mono',
        fontStyle: 'bold',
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

  function addShape(type: 'rect' | 'ellipse') {
    const width = Math.round(doc.width * 0.36);
    const height = Math.round(doc.width * 0.36);
    addObject({
      id: makeId('obj'),
      type,
      x: Math.round(doc.width * 0.32),
      y: Math.round(doc.height * 0.42),
      width,
      height,
      rotation: 0,
      opacity: 0.9,
      fill: type === 'rect' ? '#ff967b' : '#b8359e',
      cornerRadius: type === 'rect' ? 18 : undefined,
      radiusX: type === 'ellipse' ? width / 2 : undefined,
      radiusY: type === 'ellipse' ? height / 2 : undefined,
    });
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
    if (object.type === 'ellipse') {
      updateObject(object.id, {
        x: node.x() - width / 2,
        y: node.y() - height / 2,
        rotation: node.rotation(),
        width,
        height,
        radiusX: width / 2,
        radiusY: height / 2,
      });
      return;
    }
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
      draggable: !busy,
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
      onDragEnd: (event: Konva.KonvaEventObject<DragEvent>) => {
        if (object.type === 'ellipse') {
          updateObject(object.id, {
            x: event.target.x() - object.width / 2,
            y: event.target.y() - object.height / 2,
          });
          return;
        }
        updateObject(object.id, { x: event.target.x(), y: event.target.y() });
      },
      onTransformEnd: (event: Konva.KonvaEventObject<Event>) => handleTransformEnd(object, event.target),
    };

    if (object.type === 'text') {
      return (
        <Text
          {...common}
          key={object.id}
          width={object.width}
          text={object.text ?? ''}
          fontSize={object.fontSize ?? 48}
          fontFamily={object.fontFamily ?? 'Manrope'}
          fontStyle={object.fontStyle ?? 'normal'}
          align={object.align ?? 'left'}
          lineHeight={object.lineHeight ?? 1.15}
          fill={object.fill}
        />
      );
    }
    if (object.type === 'rect') {
      return (
        <Rect
          {...common}
          key={object.id}
          width={object.width}
          height={object.height}
          fill={object.fill}
          cornerRadius={object.cornerRadius ?? 0}
        />
      );
    }
    if (object.type === 'ellipse') {
      return (
        <Ellipse
          {...common}
          key={object.id}
          x={object.x + object.width / 2}
          y={object.y + object.height / 2}
          radiusX={Math.max(10, object.width / 2)}
          radiusY={Math.max(10, object.height / 2)}
          fill={object.fill}
        />
      );
    }
    return <ArtImageNode key={object.id} common={common} object={object} />;
  }

  async function waitForPainting() {
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  }

  async function hideSelection() {
    setSelectedId(null);
    transformerRef.current?.nodes([]);
    transformerRef.current?.getLayer()?.batchDraw();
    await waitForPainting();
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
    try {
      await document.fonts.ready.catch(() => undefined);
      await document.fonts.load('700 80px Manrope').catch(() => undefined);
      await hideSelection();
      const urls: string[] = [];
      for (const [index, entry] of doc.pages.entries()) {
        setMessage(`Exportando slide ${index + 1} de ${doc.pages.length}…`);
        const file = await pageToFile(index, entry.id);
        const uploaded = await uploadMedia(file);
        if (!uploaded.path) throw new Error('O servidor não retornou o caminho da arte exportada.');
        urls.push(uploaded.path);
      }
      await onApply({ imageUrls: urls, document: doc });
      setDirty(false);
      setMessage(`${urls.length} ${urls.length === 1 ? 'arte salva' : 'artes salvas'} no post.`);
    } catch (error) {
      setMessage(error instanceof Error
        ? `${error.message} Se uma imagem externa bloquear a exportação, envie o arquivo pelo editor.`
        : 'Não foi possível exportar a arte.');
    } finally {
      flushSync(() => setActivePageId(originalPage));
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
      await hideSelection();
      const url = stageRef.current.toDataURL({ pixelRatio: exportPixelRatio, mimeType: 'image/png' });
      const link = document.createElement('a');
      link.href = url;
      link.download = `arte-${activePageId.slice(-6)}.png`;
      link.click();
      setMessage('PNG baixado.');
    } catch {
      setMessage('Não foi possível baixar o PNG. Verifique se alguma imagem externa bloqueia o canvas.');
    } finally {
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
                  <i style={{ background: entry.background }} />
                  {entry.objects.length} {entry.objects.length === 1 ? 'elemento' : 'elementos'}
                </span>
              </button>
            ))}
            <button className="art-add-page" onClick={addPage} type="button">+ Nova página</button>
          </div>

          <div className="art-panel-heading"><span>Adicionar</span></div>
          <div className="art-add-grid">
            <button onClick={() => addText('title')} type="button"><b>T</b>Título</button>
            <button onClick={() => addText('body')} type="button"><b>¶</b>Texto</button>
            <button onClick={() => addText('label')} type="button"><b>#</b>Etiqueta</button>
            <button onClick={() => addShape('rect')} type="button"><b>▭</b>Retângulo</button>
            <button onClick={() => addShape('ellipse')} type="button"><b>●</b>Círculo</button>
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
              <button
                className={`art-layer ${object.id === selectedId ? 'active' : ''}`}
                key={object.id}
                onClick={() => setSelectedId(object.id)}
                type="button"
              >
                <span>{object.type === 'text' ? 'T' : object.type === 'image' ? '▣' : object.type === 'ellipse' ? '●' : '▭'}</span>
                <span className="art-layer-name">
                  {object.type === 'text' ? (object.text || 'Texto').slice(0, 24) : object.type === 'image' ? 'Imagem' : object.type === 'rect' ? 'Retângulo' : 'Círculo'}
                </span>
              </button>
            )) : <p className="art-empty">Adicione um texto, forma ou imagem para começar.</p>}
          </div>
        </aside>

        <div className="art-canvas-shell" ref={shellRef}>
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
                  fill={page?.background ?? '#121016'}
                  height={doc.height}
                  listening
                  onMouseDown={() => setSelectedId(null)}
                  width={doc.width}
                  x={0}
                  y={0}
                />
                {page?.backgroundImage ? (
                  <ArtBackgroundImage height={doc.height} src={page.backgroundImage} width={doc.width} />
                ) : null}
                {(page?.objects ?? []).map((object) => renderObject(object))}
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
          <div className="art-canvas-hint">
            <span>Slide {pageIndex + 1} de {doc.pages.length}</span>
            <span>{Math.round(scale * 100)}% · clique para selecionar, arraste as alças para redimensionar</span>
          </div>
        </div>

        <aside className="art-inspector">
          {selected ? (
            <>
              <div className="art-panel-heading">
                <span>{selected.type === 'text' ? 'Texto' : selected.type === 'image' ? 'Imagem' : selected.type === 'rect' ? 'Retângulo' : 'Círculo'}</span>
                <small>selecionado</small>
              </div>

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
                    <label className="art-field">
                      <span>Tamanho</span>
                      <input
                        min={8}
                        onChange={(event) => updateObject(selected.id, { fontSize: Math.max(8, Number(event.target.value) || 8) })}
                        type="number"
                        value={selected.fontSize ?? 48}
                      />
                    </label>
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
                  <ColorField
                    label="Cor do texto"
                    onChange={(fill) => updateObject(selected.id, { fill })}
                    value={selected.fill}
                  />
                </>
              ) : null}

              {selected.type !== 'text' ? (
                <ColorField
                  label="Cor"
                  onChange={(fill) => updateObject(selected.id, { fill })}
                  value={selected.fill}
                />
              ) : null}

              {selected.type === 'rect' ? (
                <label className="art-field">
                  <span>Cantos arredondados</span>
                  <input
                    min={0}
                    onChange={(event) => updateObject(selected.id, { cornerRadius: Math.max(0, Number(event.target.value) || 0) })}
                    type="number"
                    value={selected.cornerRadius ?? 0}
                  />
                </label>
              ) : null}

              <div className="art-field-row">
                <label className="art-field">
                  <span>Rotação</span>
                  <input
                    onChange={(event) => updateObject(selected.id, { rotation: Number(event.target.value) || 0 })}
                    type="number"
                    value={Math.round(selected.rotation)}
                  />
                </label>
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

              <div className="art-layer-actions">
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
            label="Cor de fundo"
            onChange={(background) => page && updatePage(page.id, (current) => ({ ...current, background }))}
            value={page?.background ?? '#121016'}
          />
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
