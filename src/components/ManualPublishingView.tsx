import { useMemo, useState } from 'react';
import { uploadMedia } from '../api';
import type { CreateContentInput } from '../api';
import { useEditorial } from '../editorial';
import { ArtEditor } from './ArtEditor';
import type { PublishingSuggestion } from '../suggestion';
import type { ArtDocument, ContentFormat, ContentItem } from '../types';

type ManualPublishingViewProps = {
  items: ContentItem[];
  suggestion: PublishingSuggestion;
  onCreate: (input: CreateContentInput) => Promise<ContentItem>;
  onSelect: (item: ContentItem) => void;
};

type QueueEntry = {
  id: string;
  title: string;
  brief: string;
  caption: string;
  hashtags: string;
  format: ContentFormat;
  imageUrls: string[];
  artDocument?: ArtDocument;
  videoUrl: string;
  scheduledAt: string;
  autoPublish: boolean;
};

const formatOptions: Array<{ label: ContentFormat; api: CreateContentInput['contentType'] }> = [
  { label: 'Carrossel', api: 'carousel' },
  { label: 'Reel', api: 'reel' },
  { label: 'Notícia', api: 'news' },
  { label: 'Comparativo', api: 'comparison' },
  { label: 'Arte', api: 'art' },
];

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'data inválida';
  return new Intl.DateTimeFormat('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function ManualPublishingView({ items, suggestion, onCreate, onSelect }: ManualPublishingViewProps) {
  const { profile } = useEditorial();
  const [title, setTitle] = useState('');
  const [brief, setBrief] = useState('');
  const [caption, setCaption] = useState('');
  const [hashtags, setHashtags] = useState('');
  const [format, setFormat] = useState<ContentFormat>('Carrossel');
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [artDocument, setArtDocument] = useState<ArtDocument | undefined>(undefined);
  const [artEditorOpen, setArtEditorOpen] = useState(false);
  const [imageDraft, setImageDraft] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [scheduledAt, setScheduledAt] = useState(() => suggestion.defaultSchedule());
  const [autoPublish, setAutoPublish] = useState(false);
  const [queue, setQueue] = useState<QueueEntry[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('Monte o post, adicione à fila e agende quantos quiser.');

  const scheduled = useMemo(() => {
    return [...items]
      .filter((item) => item.status === 'Agendado' && item.scheduledAtIso)
      .sort((a, b) => (a.scheduledAtIso ?? '').localeCompare(b.scheduledAtIso ?? ''))
      .slice(0, 6);
  }, [items]);

  function resetForm() {
    setTitle('');
    setBrief('');
    setCaption('');
    setHashtags('');
    setImageUrls([]);
    setArtDocument(undefined);
    setImageDraft('');
    setVideoUrl('');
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

  async function handleFiles(files: File[]) {
    if (!files.length) return;
    setUploading(true);
    setMessage('Enviando imagens…');
    try {
      const next = [...imageUrls];
      for (const file of files) {
        const uploaded = await uploadMedia(file);
        if (uploaded.path && !next.includes(uploaded.path)) next.push(uploaded.path);
      }
      setImageUrls(next.slice(0, 10));
      setMessage('Imagens prontas para entrar na fila.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível enviar a imagem.');
    } finally {
      setUploading(false);
    }
  }

  function addToQueue() {
    if (!title.trim()) {
      setMessage('Dê um título para a publicação antes de adicionar à fila.');
      return;
    }
    const date = new Date(scheduledAt);
    if (Number.isNaN(date.getTime())) {
      setMessage('Escolha uma data e hora válidas.');
      return;
    }
    if (format === 'Reel' && !videoUrl.trim()) {
      setMessage('Para Reel, informe a URL pública do vídeo ou envie o MP4 pelo estúdio da pauta.');
      return;
    }
    setQueue((current) => [
      ...current,
      {
        id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        title: title.trim(),
        brief: brief.trim() || `Publicação manual de ${format.toLowerCase()} preparada no painel.`,
        caption: caption.trim(),
        hashtags: hashtags.trim(),
        format,
        imageUrls: format === 'Reel' ? [] : imageUrls,
        artDocument: format === 'Reel' ? undefined : artDocument,
        videoUrl: format === 'Reel' ? videoUrl.trim() : '',
        scheduledAt,
        autoPublish,
      },
    ]);
    const occupied = [...queue.map((entry) => entry.scheduledAt), scheduledAt];
    setMessage('Publicação adicionada à fila. O próximo horário já foi sugerido sem conflito.');
    resetForm();
    setScheduledAt(suggestion.defaultSchedule(occupied, queue.length + 1));
  }

  async function saveQueue() {
    if (!queue.length) {
      setMessage('Adicione pelo menos uma publicação à fila.');
      return;
    }
    setSaving(true);
    const created: ContentItem[] = [];
    try {
      for (const entry of queue) {
        const option = formatOptions.find((item) => item.label === entry.format) ?? formatOptions[0];
        const item = await onCreate({
          title: entry.title,
          brief: entry.brief,
          contentType: option.api,
          caption: entry.caption,
          hashtags: entry.hashtags,
          imageUrls: entry.imageUrls,
          artDocument: entry.artDocument,
          videoUrl: entry.videoUrl || undefined,
          scheduledAt: new Date(entry.scheduledAt).toISOString(),
          autoPublish: entry.autoPublish,
        });
        created.push(item);
      }
      setQueue([]);
      setMessage(`${created.length} ${created.length === 1 ? 'publicação criada' : 'publicações criadas'} e agendadas. Abra a pauta para revisar a mídia.`);
    } catch (error) {
      if (created.length) setQueue((current) => current.slice(created.length));
      setMessage(`${created.length ? `${created.length} criadas; ` : ''}${error instanceof Error ? error.message : 'Não foi possível salvar o lote.'}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="manual-view">
      <header className="manual-heading">
        <div>
          <p className="eyebrow">PUBLICAÇÃO MANUAL</p>
          <h2>Crie várias publicações e deixe a agenda pronta</h2>
          <p>
            Escreva a legenda, monte o carrossel e escolha o horário. A publicação automática é opcional:
            você pode deixar tudo agendado para revisar e postar quando quiser.
          </p>
        </div>
        <div className="manual-badge">
          <strong>{queue.length}</strong>
          <span>na fila local</span>
        </div>
      </header>

      <div className="manual-layout">
        <div className="manual-form-card">
          <div className="manual-card-heading">
            <div>
              <p className="eyebrow">NOVA PUBLICAÇÃO</p>
              <h3>Dados do post</h3>
            </div>
            <span className="manual-step">1 · monte</span>
          </div>

          <div className="form-grid two">
            <label className="field">
              <span>Título interno</span>
              <input onChange={(event) => setTitle(event.target.value)} placeholder={`Ex.: ${profile.examples.title}`} value={title} />
            </label>
            <label className="field">
              <span>Formato</span>
              <select onChange={(event) => setFormat(event.target.value as ContentFormat)} value={format}>
                {formatOptions.map((option) => <option key={option.label}>{option.label}</option>)}
              </select>
            </label>
          </div>

          <label className="field">
            <span>Briefing / roteiro</span>
            <textarea onChange={(event) => setBrief(event.target.value)} placeholder="O que precisa entrar no post, fontes e observações de revisão." rows={3} value={brief} />
          </label>

          <label className="field">
            <span>Legenda do Instagram</span>
            <textarea onChange={(event) => setCaption(event.target.value)} placeholder="Gancho, contexto, opinião e chamada para comentar." rows={5} value={caption} />
          </label>

          <label className="field">
            <span>Hashtags</span>
            <input onChange={(event) => setHashtags(event.target.value)} placeholder={profile.examples.hashtags} value={hashtags} />
          </label>

          {format === 'Reel' ? (
            <label className="field">
              <span>URL pública do vídeo (MP4/MOV)</span>
              <input onChange={(event) => setVideoUrl(event.target.value)} placeholder="https://…/reel.mp4" value={videoUrl} />
              <small>Reels exigem vídeo público em HTTPS. Para enviar o arquivo, use o estúdio da pauta depois de criar.</small>
            </label>
          ) : (
            <>
              <div className="art-entry-card">
                <div>
                  <p className="eyebrow">EDITOR VISUAL</p>
                  <strong>Monte as artes dentro do painel</strong>
                  <p>Textos, formas, imagens e até 10 páginas. O editor exporta os slides e preenche o carrossel abaixo.</p>
                </div>
                <button className="primary-button full-width" onClick={() => setArtEditorOpen(true)} type="button">
                  {artDocument ? 'Continuar editando a arte' : 'Abrir editor de arte'}
                </button>
              </div>

              <div className="field">
                <span>Imagens do carrossel</span>
                <div className="inline-field">
                  <input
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
                <small>{imageUrls.length}/10 imagens. Com 2 ou mais, o post vira carrossel.</small>
              </div>

              {imageUrls.length ? (
                <ol className="carousel-editor compact">
                  {imageUrls.map((url, index) => (
                    <li key={`${url}-${index}`}>
                      <span className="carousel-index">{index + 1}</span>
                      <img alt={`Slide ${index + 1}`} referrerPolicy="no-referrer" src={url} />
                      <span className="carousel-url">{url}</span>
                      <button className="text-button" onClick={() => setImageUrls((current) => current.filter((_, position) => position !== index))} type="button">Remover</button>
                    </li>
                  ))}
                </ol>
              ) : null}

              <label className="field">
                <span>Ou envie imagens do computador</span>
                <input
                  accept="image/jpeg,image/png,image/webp"
                  className="media-file"
                  disabled={uploading}
                  multiple
                  onChange={(event) => {
                    const files = Array.from(event.target.files ?? []);
                    event.target.value = '';
                    if (files.length) void handleFiles(files);
                  }}
                  type="file"
                />
                <small>JPG, PNG ou WebP. Selecione várias para montar o carrossel.</small>
              </label>
            </>
          )}

          <div className="schedule-suggestion compact">
            <div>
              <p className="eyebrow">HORÁRIO SUGERIDO</p>
              <strong>{suggestion.bestLabel}</strong>
              <small>{suggestion.reason}</small>
            </div>
            <button className="text-button" onClick={() => setScheduledAt(suggestion.defaultSchedule(queue.map((entry) => entry.scheduledAt)))} type="button">Aplicar</button>
          </div>

          <div className="form-grid two">
            <label className="field">
              <span>Data e hora</span>
              <input onChange={(event) => setScheduledAt(event.target.value)} type="datetime-local" value={scheduledAt} />
            </label>
            <label className="toggle-row compact-toggle">
              <input checked={autoPublish} onChange={(event) => setAutoPublish(event.target.checked)} type="checkbox" />
              <span>
                <strong>Publicar automaticamente</strong>
                <small>Desligado, fica agendado para você publicar pelo painel.</small>
              </span>
            </label>
          </div>

          <p className="manual-message" role="status">{message}</p>

          <div className="manual-form-actions">
            <button className="primary-button" onClick={addToQueue} type="button">+ Adicionar à fila</button>
            <button className="ghost-button" onClick={resetForm} type="button">Limpar campos</button>
          </div>
        </div>

        <aside className="manual-side">
          <div className="manual-queue-card">
            <div className="manual-card-heading">
              <div>
                <p className="eyebrow">LOTE</p>
                <h3>Fila de publicações</h3>
              </div>
              <span className="manual-step">2 · agende</span>
            </div>

            {queue.length ? (
              <ul className="manual-queue">
                {queue.map((entry) => (
                  <li key={entry.id}>
                    <div>
                      <strong>{entry.title}</strong>
                      <small>{entry.format} · {formatDate(entry.scheduledAt)} · {entry.autoPublish ? 'automática' : 'manual'}</small>
                      {entry.imageUrls.length > 1 ? <small>{entry.imageUrls.length} imagens no carrossel</small> : null}
                    </div>
                    <button className="text-button" onClick={() => setQueue((current) => current.filter((item) => item.id !== entry.id))} type="button">Remover</button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="manual-empty">Nada na fila ainda. Adicione o primeiro post para montar um lote.</p>
            )}

            <button className="primary-button full-width" disabled={!queue.length || saving} onClick={saveQueue} type="button">
              {saving
                ? 'Salvando no banco…'
                : queue.length
                  ? `Criar e agendar ${queue.length} ${queue.length === 1 ? 'publicação' : 'publicações'}`
                  : 'Criar e agendar publicações'}
            </button>
          </div>

          <div className="manual-scheduled-card">
            <div className="manual-card-heading">
              <div>
                <p className="eyebrow">AGENDA</p>
                <h3>Próximas publicações</h3>
              </div>
              <span className="manual-step">{scheduled.length} post(s)</span>
            </div>
            {scheduled.length ? (
              <ul className="manual-upcoming">
                {scheduled.map((item) => (
                  <li key={item.id}>
                    <button onClick={() => onSelect(item)} type="button">
                      <span>{item.scheduledAt}</span>
                      <strong>{item.title}</strong>
                      <small>{item.format} · {item.autoPublish ? 'automática' : 'manual'}</small>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="manual-empty">Nenhuma publicação agendada. A primeira aparece aqui.</p>
            )}
          </div>

          <div className="manual-tip">
            <p className="eyebrow">DICA DE PRODUÇÃO</p>
            <strong>Carrossel com 3 a 5 imagens converte melhor</strong>
            <p>Use a primeira imagem como capa, coloque o contexto no meio e feche com uma pergunta ou CTA. O Instagram aceita até 10 imagens por carrossel.</p>
          </div>
        </aside>
      </div>

      {artEditorOpen ? (
        <ArtEditor
          caption={caption}
          hashtags={hashtags}
          headline={title}
          initialDocument={artDocument}
          initialImageUrls={imageUrls}
          onApply={async ({ imageUrls: nextImages, document }) => {
            setImageUrls(nextImages);
            setArtDocument(document);
            setMessage(`${nextImages.length} ${nextImages.length === 1 ? 'arte pronta' : 'artes prontas'} para entrar na fila.`);
            setArtEditorOpen(false);
          }}
          onClose={() => setArtEditorOpen(false)}
        />
      ) : null}
    </section>
  );
}
