import { useState } from 'react';
import { uploadMedia } from '../api';
import { ArtEditor } from './ArtEditor';
import { InstagramPreview } from './InstagramPreview';
import { getReadiness } from '../readiness';
import type { PublishingSuggestion } from '../suggestion';
import type { ArtDocument, ContentItem, ContentStatus, HealthStatus, InstagramStatus, ProductionFields, StudioResult } from '../types';

type DetailPanelProps = {
  item: ContentItem | null;
  instagram: InstagramStatus | null;
  health: HealthStatus | null;
  suggestion: PublishingSuggestion;
  onClose: () => void;
  onMove: (id: string, status: ContentStatus) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onSave: (id: string, fields: ProductionFields) => Promise<void>;
  onSchedule: (id: string, scheduledAt: string, autoPublish: boolean) => Promise<void>;
  onGenerate: (id: string) => Promise<StudioResult>;
  onPublish: (id: string) => Promise<void>;
};

type Tab = 'pauta' | 'copy' | 'reel' | 'arte' | 'preview' | 'agenda';

const tabLabels: Array<[Tab, string]> = [
  ['pauta', 'Pauta'],
  ['copy', 'Copy'],
  ['reel', 'Reel'],
  ['arte', 'Arte'],
  ['preview', 'Preview'],
  ['agenda', 'Agenda'],
];

function toLocalInput(value?: string, fallback?: string) {
  if (value) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      const pad = (number: number) => String(number).padStart(2, '0');
      return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}T${pad(parsed.getHours())}:${pad(parsed.getMinutes())}`;
    }
  }
  return fallback ?? '';
}

export function DetailPanel({ item, instagram, health, suggestion, onClose, onMove, onDelete, onSave, onSchedule, onGenerate, onPublish }: DetailPanelProps) {
  const [title, setTitle] = useState(item?.title ?? '');
  const [description, setDescription] = useState(item?.description ?? '');
  const [headline, setHeadline] = useState(item?.headline ?? '');
  const [caption, setCaption] = useState(item?.caption ?? '');
  const [hashtags, setHashtags] = useState(item?.hashtags ?? '');
  const [script, setScript] = useState(item?.script ?? '');
  const [artPrompt, setArtPrompt] = useState(item?.artPrompt ?? '');
  const [imageUrls, setImageUrls] = useState<string[]>(() => {
    const listed = item?.imageUrls?.filter(Boolean) ?? [];
    if (listed.length) return listed;
    return item?.imageUrl ? [item.imageUrl] : [];
  });
  const [imageDraft, setImageDraft] = useState('');
  const [artDocument, setArtDocument] = useState<ArtDocument | undefined>(item?.artDocument);
  const [artEditorOpen, setArtEditorOpen] = useState(false);
  const [videoUrl, setVideoUrl] = useState(item?.videoUrl ?? '');
  const [provider, setProvider] = useState(item?.generationProvider ?? '');
  const [scheduledInput, setScheduledInput] = useState(toLocalInput(item?.scheduledAtIso, suggestion.defaultSchedule()));
  const [autoPublish, setAutoPublish] = useState(item?.autoPublish ?? false);
  const [tab, setTab] = useState<Tab>('pauta');
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState('');

  if (!item) return null;

  const status = item.status;
  const canReview = status === 'Rascunho';
  const canApprove = status === 'Em revisão';
  const canSchedule = status === 'Aprovado';
  const canPublish = status === 'Agendado' || status === 'Falhou';
  const isPublished = status === 'Publicado';
  const hasImage = imageUrls.some((value) => Boolean(value.trim()));
  const hasVideo = Boolean(videoUrl.trim());
  const hasMedia = item.format === 'Reel' ? hasVideo : hasImage;
  const imageLimitMb = health?.media.imageMaxUploadMb ?? Math.min(8, health?.media.maxUploadMb ?? 20);
  const videoLimitMb = health?.media.videoMaxUploadMb ?? health?.media.maxUploadMb ?? 20;
  const videoStorage = health?.media.storage ?? 'neon';
  const cleanupHours = health?.maintenance.afterHours ?? 24;
  const fullCaption = [caption.trim(), hashtags.trim()].filter(Boolean).join('\n\n');
  const hashtagCount = (fullCaption.match(/#[\p{L}\p{N}_]+/gu) ?? []).length;
  const mentionCount = (fullCaption.match(/@[A-Za-z0-9._]+/g) ?? []).length;
  const captionLimits = [
    fullCaption.length > 2200 ? `Legenda com ${fullCaption.length}/2200 caracteres.` : null,
    hashtagCount > 30 ? `${hashtagCount}/30 hashtags.` : null,
    mentionCount > 20 ? `${mentionCount}/20 marcações.` : null,
  ].filter(Boolean) as string[];

  function fields(): ProductionFields {
    return {
      title: title.trim() || item!.title,
      brief: description,
      headline,
      caption,
      hashtags,
      script,
      artPrompt,
      artDocument,
      imageUrl: imageUrls[0] ?? '',
      imageUrls,
      videoUrl,
      generationProvider: provider,
    };
  }

  async function handleSave() {
    setBusy('save');
    setMessage('');
    try {
      await onSave(item!.id, fields());
      setMessage('Alterações salvas.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível salvar.');
    } finally {
      setBusy(null);
    }
  }

  async function handleGenerate() {
    setBusy('generate');
    setMessage('Gerando manchete, legenda, roteiro e prompt de arte…');
    try {
      const generated = await onGenerate(item!.id);
      setHeadline(generated.headline);
      setCaption(generated.caption);
      setHashtags(generated.hashtags);
      setScript(generated.script);
      setArtPrompt(generated.artPrompt);
      setProvider(generated.provider);
      setMessage(generated.notes);
      if (tab === 'pauta') setTab('copy');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível gerar o conteúdo.');
    } finally {
      setBusy(null);
    }
  }

  async function handleSchedule() {
    if (!scheduledInput) {
      setMessage('Escolha uma data e um horário.');
      return;
    }
    setBusy('schedule');
    setMessage('');
    try {
      await onSchedule(item!.id, new Date(scheduledInput).toISOString(), autoPublish);
      setMessage(autoPublish && instagram?.configured
        ? 'Agendado. O painel publica automaticamente no horário.'
        : 'Agendado. A publicação será manual no horário.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível agendar.');
    } finally {
      setBusy(null);
    }
  }

  async function handleImageUploads(files: File[]) {
    if (!files.length) return;
    setBusy('upload-image');
    setMessage(files.length > 1 ? 'Enviando imagens do carrossel…' : 'Enviando imagem…');
    try {
      const next = [...imageUrls];
      let lastUploaded = null;
      for (const file of files) {
        const uploaded = await uploadMedia(file);
        lastUploaded = uploaded;
        const url = uploaded.path;
        if (url && !next.includes(url)) next.push(url);
      }
      const limited = next.slice(0, 10);
      setImageUrls(limited);
      await onSave(item!.id, { ...fields(), imageUrl: limited[0] ?? '', imageUrls: limited });
      if (limited.length > imageUrls.length) {
        setMessage(limited.length > 1
          ? `${limited.length} imagens prontas. A publicação sairá como carrossel.`
          : 'Imagem enviada e salva.');
      }
      if (lastUploaded && !lastUploaded.publishable) {
        setMessage('Arquivo salvo no painel. Configure a URL pública do servidor para a Meta conseguir baixar esta mídia.');
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível enviar a imagem.');
    } finally {
      setBusy(null);
    }
  }

  async function handleVideoUpload(file: File) {
    setBusy('upload-video');
    setMessage('Enviando vídeo…');
    try {
      const uploaded = await uploadMedia(file);
      // Vídeos usam a URL direta do R2/Supabase quando disponível: ela é estável
      // mesmo se o domínio do painel mudar, e a Meta baixa o MP4 sem passar pela API.
      const nextVideo = uploaded.url || uploaded.path;
      setVideoUrl(nextVideo);
      await onSave(item!.id, { ...fields(), imageUrl: imageUrls[0] ?? '', imageUrls, videoUrl: nextVideo });
      if (uploaded.storage === 'r2') {
        setMessage('Vídeo enviado ao Cloudflare R2. A Meta já consegue baixar esta mídia pela URL pública.');
      } else if (uploaded.storage === 'supabase') {
        setMessage('Vídeo enviado ao Supabase Storage. A Meta já consegue baixar esta mídia pela URL pública.');
      } else {
        setMessage(uploaded.publishable
          ? 'Arquivo enviado e salvo. A Meta já consegue baixar esta mídia.'
          : 'Arquivo salvo no armazenamento do painel. Falta configurar PUBLIC_MEDIA_BASE_URL com a URL pública deste painel para a Meta conseguir baixar a mídia.');
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível enviar o vídeo.');
    } finally {
      setBusy(null);
    }
  }

  function addImageUrl(value: string) {
    const clean = value.trim();
    if (!clean) return;
    if (!/^(https?:\/\/|\/media\/)/i.test(clean)) {
      setMessage('Use uma URL https ou envie o arquivo pelo painel.');
      return;
    }
    if (imageUrls.length >= 10) {
      setMessage('O Instagram aceita no máximo 10 imagens por carrossel.');
      return;
    }
    setImageUrls((current) => (current.includes(clean) ? current : [...current, clean]));
    setImageDraft('');
  }

  function removeImage(index: number) {
    setImageUrls((current) => current.filter((_, position) => position !== index));
  }

  async function handlePublish() {
    setBusy('publish');
    setMessage('Enviando para o Instagram…');
    try {
      await onPublish(item!.id);
      setMessage('Publicado no Instagram.');
    } catch (error) {
      const typed = error as Error & { code?: string };
      setMessage(typed.code === 'not_configured'
        ? 'Instagram não conectado. Configure as variáveis no .env para publicar pelo painel.'
        : typed.message || 'Não foi possível publicar.');
    } finally {
      setBusy(null);
    }
  }

  async function handleDelete() {
    if (!item || isPublished) return;
    const label = item.headline || item.title;
    const confirmed = window.confirm(
      `Excluir a pauta “${label}”?\n\nEssa ação não pode ser desfeita.`,
    );
    if (!confirmed) return;
    setBusy('delete');
    setMessage('Excluindo pauta…');
    try {
      await onDelete(item.id);
      onClose();
    } catch (error) {
      const typed = error as Error & { code?: string };
      setMessage(typed.code === 'published'
        ? 'Pautas publicadas não podem ser excluídas.'
        : typed.message || 'Não foi possível excluir a pauta.');
    } finally {
      setBusy(null);
    }
  }

  async function move(next: ContentStatus) {
    setBusy('move');
    setMessage('');
    try {
      await onMove(item!.id, next);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível avançar a pauta.');
    } finally {
      setBusy(null);
    }
  }

  async function copy(label: string, value: string) {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      window.setTimeout(() => setCopied(''), 1800);
    } catch {
      setMessage('Não foi possível copiar. Selecione o texto e copie manualmente.');
    }
  }

  return (
    <aside className="detail-panel" aria-label="Estúdio da pauta">
      <button className="close-button" onClick={onClose} type="button" aria-label="Fechar estúdio">×</button>
      <div className="detail-scroll">
        <span className="eyebrow">{item.format} · {status}{item.generationProvider ? ` · ${item.generationProvider}` : ''}</span>
        <h2>{headline || title}</h2>

        <div className="studio-tabs" role="tablist" aria-label="Etapas do estúdio">
          {tabLabels.map(([key, label]) => (
            <button className={tab === key ? 'active' : ''} key={key} onClick={() => setTab(key)} role="tab" type="button">{label}</button>
          ))}
        </div>

        {message ? <p className="studio-message" role="status">{message}</p> : null}

        {tab === 'pauta' ? (
          <div className="studio-pane">
            <label className="editor-label" htmlFor="content-title">Título interno</label>
            <input className="editor-input" id="content-title" onChange={(event) => setTitle(event.target.value)} value={title} />

            <label className="editor-label" htmlFor="content-brief">Briefing editorial</label>
            <textarea className="editor-textarea" id="content-brief" onChange={(event) => setDescription(event.target.value)} rows={6} value={description} />

            {(() => {
              const readiness = getReadiness({
                ...item,
                ...fields(),
                sourceCount: item.sourceCount,
                sources: item.sources,
              });
              return (
                <div className="readiness-card">
                  <div className="readiness-card-top">
                    <div>
                      <p className="eyebrow">PRONTIDÃO DO POST</p>
                      <strong>{readiness.label}</strong>
                    </div>
                    <div className={`readiness-score ${readiness.tone}`}>{readiness.score}<small>%</small></div>
                  </div>
                  <div className="readiness-track big"><span className={`readiness-fill ${readiness.tone}`} style={{ width: `${readiness.score}%` }} /></div>
                  {readiness.tips.length ? <p className="readiness-tips">Próximo passo: {readiness.tips[0]}</p> : <p className="readiness-tips ready">Tudo pronto para publicar.</p>}
                </div>
              );
            })()}

            <div className="source-count">
              <span>⌁</span>
              <div><strong>{item.sourceCount} fontes registradas</strong><small>Confira os links antes de aprovar</small></div>
            </div>

            {item.sources.length > 0 ? (
              <ul className="source-links">
                {item.sources.map((source) => (
                  <li key={source.url}>
                    <a href={source.url} rel="noreferrer" target="_blank">{source.title}</a>
                    <small>{source.sourceName}</small>
                  </li>
                ))}
              </ul>
            ) : <p className="muted">Nenhuma manchete vinculada. Crie a pauta pelo radar para manter a origem registrada.</p>}

            <h3>Checklist de publicação</h3>
            <ul className="checklist">
              {item.checklist.map((task) => <li key={task}><span>✓</span>{task}</li>)}
            </ul>

            <div className="studio-generate-card">
              <div>
                <p className="eyebrow">ESTÚDIO DE CONTEÚDO</p>
                <strong>Uma pauta, quatro saídas</strong>
                <p>Gere manchete, legenda, roteiro de Reel e prompt de capa a partir do briefing e das fontes.</p>
              </div>
              <button className="primary-button" disabled={busy === 'generate'} onClick={handleGenerate} type="button">
                {busy === 'generate' ? 'Gerando…' : 'Gerar conteúdo'}
              </button>
            </div>
          </div>
        ) : null}

        {tab === 'copy' ? (
          <div className="studio-pane">
            <div className="pane-heading">
              <div><p className="eyebrow">MANCHETE E LEGENDA</p><h3>Copy pronta para revisar</h3></div>
              <button className="secondary-button" disabled={busy === 'generate'} onClick={handleGenerate} type="button">{busy === 'generate' ? 'Gerando…' : 'Gerar com IA'}</button>
            </div>
            {provider ? <p className="provider-note">Gerado por: {provider}. Revise fatos e direitos antes de publicar.</p> : null}

            <label className="editor-label" htmlFor="studio-headline">Manchete</label>
            <div className="inline-field">
              <input className="editor-input" id="studio-headline" onChange={(event) => setHeadline(event.target.value)} value={headline} />
              <button className="text-button" onClick={() => copy('manchete', headline)} type="button">{copied === 'manchete' ? 'Copiado' : 'Copiar'}</button>
            </div>
            <small className="field-hint">{headline.length}/80 caracteres</small>

            <label className="editor-label" htmlFor="studio-caption">Legenda do Instagram</label>
            <textarea className="editor-textarea" id="studio-caption" onChange={(event) => setCaption(event.target.value)} rows={10} value={caption} />
            <div className="field-row">
              <small className="field-hint">{caption.length}/2200 caracteres</small>
              <button className="text-button" onClick={() => copy('legenda', caption)} type="button">{copied === 'legenda' ? 'Copiado' : 'Copiar legenda'}</button>
            </div>

            <label className="editor-label" htmlFor="studio-hashtags">Hashtags</label>
            <div className="inline-field">
              <input className="editor-input" id="studio-hashtags" onChange={(event) => setHashtags(event.target.value)} value={hashtags} />
              <button className="text-button" onClick={() => copy('hashtags', hashtags)} type="button">{copied === 'hashtags' ? 'Copiado' : 'Copiar'}</button>
            </div>
            <div className="field-row">
              <p className="field-hint">Use de 8 a 10 hashtags por post. Repetir sempre as mesmas reduz o alcance.</p>
              <small className={`field-hint ${hashtagCount > 30 ? 'limit-warning' : ''}`}>{hashtagCount}/30 hashtags · {mentionCount}/20 @</small>
            </div>
            {captionLimits.length ? <p className="publish-error">Ajuste antes de publicar: {captionLimits.join(' ')}</p> : null}
            <button className="secondary-button" onClick={() => setTab('preview')} type="button">Ver no celular →</button>
          </div>
        ) : null}

        {tab === 'reel' ? (
          <div className="studio-pane">
            <div className="pane-heading">
              <div><p className="eyebrow">REEL SEM APRESENTADOR</p><h3>Roteiro de 30 segundos</h3></div>
              <button className="secondary-button" disabled={busy === 'generate'} onClick={handleGenerate} type="button">{busy === 'generate' ? 'Gerando…' : 'Gerar roteiro'}</button>
            </div>
            <textarea className="editor-textarea script-area" onChange={(event) => setScript(event.target.value)} rows={20} value={script} />
            <div className="field-row">
              <small className="field-hint">Narração sintetizada e imagens próprias ou licenciadas.</small>
              <button className="text-button" onClick={() => copy('roteiro', script)} type="button">{copied === 'roteiro' ? 'Copiado' : 'Copiar roteiro'}</button>
            </div>
            <div className="production-plan">
              <p className="eyebrow">CHECKLIST DE PRODUÇÃO</p>
              <ul>
                <li>4 cenas de 5–8 segundos com movimento.</li>
                <li>Voz sintetizada com uso comercial liberado.</li>
                <li>Trilha original ou licenciada; nunca áudio de terceiros.</li>
                <li>Vídeo final hospedado em URL pública HTTPS (Cloudflare R2 ou Supabase) para publicar pelo painel.</li>
              </ul>
            </div>
          </div>
        ) : null}

        {tab === 'arte' ? (
          <div className="studio-pane">
            <div className="pane-heading">
              <div><p className="eyebrow">CAPA E ARTE</p><h3>Prompt + mídia final</h3></div>
              <button className="secondary-button" disabled={busy === 'generate'} onClick={handleGenerate} type="button">{busy === 'generate' ? 'Gerando…' : 'Gerar prompt'}</button>
            </div>
            <label className="editor-label" htmlFor="studio-art">Prompt de arte 1080x1350</label>
            <textarea className="editor-textarea" id="studio-art" onChange={(event) => setArtPrompt(event.target.value)} rows={10} value={artPrompt} />
            <button className="text-button" onClick={() => copy('prompt', artPrompt)} type="button">{copied === 'prompt' ? 'Copiado' : 'Copiar prompt'}</button>

            <div className="art-entry-card">
              <div>
                <p className="eyebrow">EDITOR VISUAL</p>
                <strong>Monte a arte dentro do painel</strong>
                <p>Textos, formas, imagens e várias páginas. O editor exporta PNG/JPG e já envia os slides para este post.</p>
              </div>
              <button className="primary-button full-width" onClick={() => setArtEditorOpen(true)} type="button">
                {artDocument ? 'Continuar editando a arte' : 'Abrir editor de arte'}
              </button>
            </div>

            <label className="editor-label" htmlFor="studio-image">Imagens do post (carrossel)</label>
            <div className="inline-field">
              <input
                className="editor-input"
                id="studio-image"
                onChange={(event) => setImageDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    addImageUrl(imageDraft);
                  }
                }}
                placeholder="https://…/slide-1.jpg"
                value={imageDraft}
              />
              <button className="text-button" onClick={() => addImageUrl(imageDraft)} type="button">Adicionar</button>
            </div>
            <p className="field-hint">
              {imageUrls.length}/10 imagens. Com 2 ou mais, o Instagram publica como carrossel. A Meta precisa abrir cada URL via HTTPS.
            </p>

            {imageUrls.length ? (
              <ol className="carousel-editor">
                {imageUrls.map((url, index) => (
                  <li key={`${url}-${index}`}>
                    <span className="carousel-index">{index + 1}</span>
                    <img alt={`Slide ${index + 1}`} referrerPolicy="no-referrer" src={url} />
                    <span className="carousel-url">{url}</span>
                    <button className="text-button" onClick={() => removeImage(index)} type="button">Remover</button>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="muted">Nenhuma imagem adicionada. Você pode colar URLs ou enviar arquivos abaixo.</p>
            )}

            <label className="editor-label" htmlFor="upload-image">Ou envie imagens para o armazenamento do painel</label>
            <input
              accept="image/jpeg,image/png,image/webp"
              className="editor-input media-file"
              disabled={busy === 'upload-image'}
              id="upload-image"
              multiple
              onChange={(event) => {
                const files = Array.from(event.target.files ?? []);
                event.target.value = '';
                if (files.length) void handleImageUploads(files);
              }}
              type="file"
            />
            <p className="field-hint">JPG, PNG ou WebP até {imageLimitMb} MB cada. Selecione várias para montar o carrossel.</p>

            <label className="editor-label" htmlFor="studio-video">URL pública do vídeo (Reels)</label>
            <input className="editor-input" id="studio-video" onChange={(event) => setVideoUrl(event.target.value)} placeholder="https://…/reel.mp4" value={videoUrl} />
            <p className="field-hint">Obrigatório apenas para publicar Reels pelo painel. Aceita URL do R2 ou de outro armazenamento público.</p>

            <label className="editor-label" htmlFor="upload-video">
              {videoStorage === 'r2'
                ? 'Ou envie o vídeo do Reel para o Cloudflare R2'
                : videoStorage === 'supabase'
                  ? 'Ou envie o vídeo do Reel para o Supabase Storage'
                  : 'Ou envie o vídeo do Reel para o armazenamento do painel'}
            </label>
            <input
              accept="video/mp4,video/quicktime"
              className="editor-input media-file"
              disabled={busy === 'upload-video'}
              id="upload-video"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void handleVideoUpload(file);
              }}
              type="file"
            />
            <p className="field-hint">
              MP4 ou MOV até {videoLimitMb} MB.
              {videoStorage === 'r2'
                ? ' O vídeo vai para o R2 e a limpeza diária remove cópias publicadas depois de ' + cleanupHours + 'h.'
                : videoStorage === 'supabase'
                  ? ' O vídeo vai para o Supabase Storage e a limpeza diária remove cópias publicadas depois de ' + cleanupHours + 'h.'
                  : ' Sem Supabase ou R2 configurado, o vídeo fica no Neon e tem limite de 20 MB.'}
            </p>

            <div className="production-plan">
              <p className="eyebrow">DIREITOS DE IMAGEM</p>
              <ul>
                <li>Arte gerada por IA não pode imitar personagem, logo ou rosto protegido.</li>
                <li>Fan art de terceiros exige autorização do autor.</li>
                <li>Imagens de estúdio entram só com release ou uso editorial confirmado.</li>
              </ul>
            </div>
          </div>
        ) : null}

        {tab === 'preview' ? (
          <div className="studio-pane preview-pane">
            <div className="pane-heading">
              <div><p className="eyebrow">PRÉVIA MOBILE</p><h3>Como vai aparecer no feed</h3></div>
              <button className="secondary-button" onClick={() => setTab('agenda')} type="button">Ir para agenda →</button>
            </div>
            <div className="preview-layout">
              <InstagramPreview
                caption={caption}
                format={item.format}
                hashtags={hashtags}
                imageUrls={imageUrls}
                title={headline || title}
                videoUrl={videoUrl}
              />
              <div className="preview-notes">
                <p className="eyebrow">CHECAGEM RÁPIDA</p>
                <ul>
                  <li className={fullCaption.length > 2200 ? 'warn' : ''}>{fullCaption.length}/2200 caracteres na legenda</li>
                  <li className={hashtagCount > 30 ? 'warn' : ''}>{hashtagCount}/30 hashtags</li>
                  <li className={mentionCount > 20 ? 'warn' : ''}>{mentionCount}/20 marcações</li>
                  <li>{imageUrls.length}/10 imagens{imageUrls.length > 1 ? ' · carrossel' : ''}</li>
                  <li className={hasMedia ? 'ok' : 'warn'}>{hasMedia ? 'Mídia pronta para a Meta' : 'Falta anexar mídia'}</li>
                </ul>
                <p className="preview-hint">A prévia usa a legenda e as imagens atuais do estúdio. Salve as alterações para manter o rascunho atualizado.</p>
                {captionLimits.length ? <p className="publish-error">{captionLimits.join(' ')}</p> : null}
              </div>
            </div>
          </div>
        ) : null}

        {tab === 'agenda' ? (
          <div className="studio-pane">
            <div className="pane-heading">
              <div><p className="eyebrow">AGENDA</p><h3>Quando isso vai ao ar</h3></div>
              <button className="secondary-button" onClick={() => setTab('preview')} type="button">Ver no celular</button>
            </div>

            <div className="schedule-suggestion">
              <div>
                <p className="eyebrow">MELHOR HORÁRIO SUGERIDO</p>
                <strong>{suggestion.bestLabel}</strong>
                <small>{suggestion.reason}</small>
              </div>
              <button className="text-button" onClick={() => setScheduledInput(suggestion.defaultSchedule())} type="button">Aplicar</button>
            </div>

            <label className="editor-label" htmlFor="studio-schedule">Data e hora</label>
            <input className="editor-input" id="studio-schedule" onChange={(event) => setScheduledInput(event.target.value)} type="datetime-local" value={scheduledInput} />

            <label className="toggle-row">
              <input checked={autoPublish} onChange={(event) => setAutoPublish(event.target.checked)} type="checkbox" />
              <span>
                <strong>Publicar automaticamente neste horário</strong>
                <small>{instagram?.configured ? 'A fila verifica a cada minuto e publica pela Graph API.' : 'Requer INSTAGRAM_USER_ID e INSTAGRAM_ACCESS_TOKEN no .env.'}</small>
              </span>
            </label>

            <button className="primary-button full-width" disabled={busy === 'schedule'} onClick={handleSchedule} type="button">
              {busy === 'schedule' ? 'Salvando…' : item.scheduledAtIso ? 'Reagendar pauta' : 'Agendar pauta'}
            </button>

            {item.scheduledAt ? <p className="field-hint">Agendado para {item.scheduledAt}.</p> : null}
            {item.publishedAt ? <p className="field-hint">Publicado em {item.publishedAt}.</p> : null}
            {item.publishError ? <p className="publish-error">Erro na publicação: {item.publishError}</p> : null}

            <div className={`instagram-card ${instagram?.configured ? 'connected' : ''}`}>
              <div>
                <p className="eyebrow">INSTAGRAM</p>
                <strong>{instagram?.configured ? 'Conta conectada' : 'Modo manual'}</strong>
                <p>{instagram?.configured ? `Graph API ${instagram.graphVersion}. A publicação sai direto do painel.` : 'Copie a legenda e a arte, ou configure a API para automatizar.'}</p>
              </div>
              {canPublish ? (
                <button className="primary-button" disabled={busy === 'publish'} onClick={handlePublish} type="button">
                  {busy === 'publish' ? 'Publicando…' : 'Publicar agora'}
                </button>
              ) : null}
            </div>

            {!hasMedia && instagram?.configured ? <p className="field-hint">Adicione a imagem (ou o vídeo, para Reels) na aba Arte antes de publicar.</p> : null}
          </div>
        ) : null}
      </div>

      <div className="detail-actions">
        <button className="primary-button full-width" disabled={busy === 'save'} onClick={handleSave} type="button">
          {busy === 'save' ? 'Salvando…' : 'Salvar alterações'}
        </button>
        <div className="flow-actions">
          {canReview ? <button className="secondary-button" disabled={busy === 'move'} onClick={() => move('Em revisão')} type="button">Enviar para revisão</button> : null}
          {canApprove ? <button className="secondary-button" disabled={busy === 'move'} onClick={() => move('Aprovado')} type="button">Aprovar pauta</button> : null}
          {canSchedule ? <button className="secondary-button" onClick={() => setTab('agenda')} type="button">Definir horário</button> : null}
          {status === 'Agendado' ? <button className="secondary-button" onClick={() => setTab('agenda')} type="button">Reagendar</button> : null}
          {status === 'Falhou' ? <button className="secondary-button" disabled={busy === 'move'} onClick={() => move('Rascunho')} type="button">Voltar para rascunho</button> : null}
          {isPublished ? <span className="published-pill">Publicado ✓</span> : null}
          {!isPublished ? (
            <button className="danger-button" disabled={busy === 'delete'} onClick={handleDelete} type="button">
              {busy === 'delete' ? 'Excluindo…' : 'Excluir pauta'}
            </button>
          ) : null}
          <button className="ghost-button" onClick={onClose} type="button">Fechar</button>
        </div>
      </div>

      {artEditorOpen ? (
        <ArtEditor
          caption={caption}
          hashtags={hashtags}
          headline={headline || title}
          initialDocument={artDocument}
          initialImageUrls={imageUrls}
          onApply={async ({ imageUrls: nextImages, document }) => {
            setImageUrls(nextImages);
            setArtDocument(document);
            await onSave(item.id, {
              ...fields(),
              imageUrl: nextImages[0] ?? '',
              imageUrls: nextImages,
              artDocument: document,
            });
            setMessage(`${nextImages.length} ${nextImages.length === 1 ? 'arte salva' : 'artes salvas'} no post.`);
            setArtEditorOpen(false);
          }}
          onClose={() => setArtEditorOpen(false)}
        />
      ) : null}
    </aside>
  );
}
