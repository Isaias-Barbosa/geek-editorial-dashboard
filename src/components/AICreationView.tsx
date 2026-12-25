import { useMemo, useState } from 'react';
import { generateAiContent, uploadMedia } from '../api';
import type { CreateContentInput } from '../api';
import { ArtEditor } from './ArtEditor';
import type { PublishingSuggestion } from '../suggestion';
import type { ArtDocument, ContentFormat, ContentItem, StudioResult } from '../types';

type AICreationViewProps = {
  items: ContentItem[];
  suggestion: PublishingSuggestion;
  onCreate: (input: CreateContentInput) => Promise<ContentItem>;
  onSelect: (item: ContentItem) => void;
};

const formatOptions: Array<{ label: ContentFormat; api: CreateContentInput['contentType'] }> = [
  { label: 'Carrossel', api: 'carousel' },
  { label: 'Reel', api: 'reel' },
  { label: 'Notícia', api: 'news' },
  { label: 'Comparativo', api: 'comparison' },
  { label: 'Arte', api: 'art' },
];

const ideaPrompts = [
  'Curiosidades de bastidores que pouca gente conhece',
  'Comparativo entre dois clássicos da cultura geek',
  'Notícia recente explicada em 5 slides',
  'Lista de recomendações para começar em um gênero',
  'Mito x verdade sobre produção de games e animes',
];

export function AICreationView({ items, suggestion, onCreate, onSelect }: AICreationViewProps) {
  const [topic, setTopic] = useState('');
  const [angle, setAngle] = useState('');
  const [format, setFormat] = useState<ContentFormat>('Carrossel');
  const [generated, setGenerated] = useState<StudioResult | null>(null);
  const [headline, setHeadline] = useState('');
  const [caption, setCaption] = useState('');
  const [hashtags, setHashtags] = useState('');
  const [script, setScript] = useState('');
  const [artPrompt, setArtPrompt] = useState('');
  const [provider, setProvider] = useState('');
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [artDocument, setArtDocument] = useState<ArtDocument | undefined>(undefined);
  const [artEditorOpen, setArtEditorOpen] = useState(false);
  const [imageDraft, setImageDraft] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [scheduledAt, setScheduledAt] = useState(() => suggestion.defaultSchedule());
  const [autoPublish, setAutoPublish] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('Descreva o tema e a IA monta manchete, legenda, roteiro e prompt de arte.');

  const aiItems = useMemo(() => {
    return items.filter((item) => Boolean(item.generationProvider)).slice(0, 5);
  }, [items]);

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
      setMessage('Imagens prontas. Elas entram no carrossel ao criar a pauta.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível enviar a imagem.');
    } finally {
      setUploading(false);
    }
  }

  async function handleGenerate() {
    if (topic.trim().length < 3) {
      setMessage('Descreva o tema com pelo menos 3 caracteres.');
      return;
    }
    setGenerating(true);
    setMessage('A IA está montando o conteúdo. Isso pode levar alguns segundos…');
    try {
      const option = formatOptions.find((item) => item.label === format) ?? formatOptions[0];
      const result = await generateAiContent({
        topic: topic.trim(),
        angle: angle.trim(),
        contentType: option.api,
      });
      setGenerated(result.generated);
      setHeadline(result.generated.headline);
      setCaption(result.generated.caption);
      setHashtags(result.generated.hashtags);
      setScript(result.generated.script);
      setArtPrompt(result.generated.artPrompt);
      setProvider(result.generated.provider);
      setMessage(result.generated.notes);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível gerar o conteúdo.');
    } finally {
      setGenerating(false);
    }
  }

  async function handleCreate() {
    if (!generated) {
      setMessage('Gere o conteúdo com IA antes de criar a pauta.');
      return;
    }
    if (!topic.trim()) {
      setMessage('Informe o tema da pauta.');
      return;
    }
    const date = new Date(scheduledAt);
    if (Number.isNaN(date.getTime())) {
      setMessage('Escolha uma data e hora válidas.');
      return;
    }
    if (format === 'Reel' && !videoUrl.trim()) {
      setMessage('Para Reel, informe a URL pública do vídeo. Você também pode enviar o arquivo no estúdio depois.');
      return;
    }
    const option = formatOptions.find((item) => item.label === format) ?? formatOptions[0];
    setSaving(true);
    setMessage('Criando a pauta e agendando…');
    try {
      const item = await onCreate({
        title: topic.trim(),
        brief: angle.trim() || caption.slice(0, 320) || generated.headline,
        contentType: option.api,
        headline,
        caption,
        hashtags,
        script,
        artPrompt,
        imageUrls: format === 'Reel' ? [] : imageUrls,
        artDocument: format === 'Reel' ? undefined : artDocument,
        videoUrl: format === 'Reel' ? videoUrl.trim() : undefined,
        generationProvider: provider,
        scheduledAt: date.toISOString(),
        autoPublish,
      });
      setMessage(`Pauta criada e agendada para ${item.scheduledAt ?? 'o horário escolhido'}.`);
      setGenerated(null);
      setTopic('');
      setAngle('');
      setHeadline('');
      setCaption('');
      setHashtags('');
      setScript('');
      setArtPrompt('');
      setProvider('');
      setImageUrls([]);
      setArtDocument(undefined);
      setVideoUrl('');
      onSelect(item);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível criar a pauta.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="ai-view">
      <header className="ai-heading">
        <div>
          <p className="eyebrow">CRIAÇÃO COM IA</p>
          <h2>Da ideia ao post agendado em uma página</h2>
          <p>
            Peça um tema, revise o que a IA escreveu e escolha o horário. O conteúdo continua com revisão humana
            antes de qualquer publicação automática.
          </p>
        </div>
        <div className="ai-badge">
          <span>✦</span>
          <strong>OpenRouter</strong>
          <small>modelo configurado no servidor</small>
        </div>
      </header>

      <div className="ai-layout">
        <div className="ai-prompt-card">
          <div className="manual-card-heading">
            <div>
              <p className="eyebrow">BRIEFING PARA A IA</p>
              <h3>O que o post precisa comunicar?</h3>
            </div>
            <span className="manual-step">1 · descreva</span>
          </div>

          <label className="field">
            <span>Tema</span>
            <textarea
              onChange={(event) => setTopic(event.target.value)}
              placeholder="Ex.: como os estúdios escolhem o opening de um anime"
              rows={3}
              value={topic}
            />
          </label>

          <label className="field">
            <span>Ângulo e observações (opcional)</span>
            <textarea
              onChange={(event) => setAngle(event.target.value)}
              placeholder="Tom, público, fatos que precisam entrar e o que evitar."
              rows={3}
              value={angle}
            />
          </label>

          <div className="form-grid two">
            <label className="field">
              <span>Formato</span>
              <select onChange={(event) => setFormat(event.target.value as ContentFormat)} value={format}>
                {formatOptions.map((option) => <option key={option.label}>{option.label}</option>)}
              </select>
            </label>
            <div className="field">
              <span>Ideias rápidas</span>
              <select
                onChange={(event) => {
                  if (event.target.value) setTopic(event.target.value);
                }}
                value=""
              >
                <option value="">Escolher uma ideia</option>
                {ideaPrompts.map((idea) => <option key={idea} value={idea}>{idea}</option>)}
              </select>
            </div>
          </div>

          <button className="primary-button full-width" disabled={generating} onClick={handleGenerate} type="button">
            {generating ? 'Gerando com IA…' : '✦ Gerar conteúdo'}
          </button>

          <p className="ai-message" role="status">{message}</p>

          <div className="ai-note">
            <strong>A IA não publica sozinha</strong>
            <p>
              Ela cria uma sugestão. Você revisa fatos, direitos de imagem e tom. Só depois a pauta é agendada e,
              se quiser, entra na publicação automática.
            </p>
          </div>
        </div>

        <div className="ai-result-column">
          {generated ? (
            <div className="ai-result-card">
              <div className="manual-card-heading">
                <div>
                  <p className="eyebrow">RASCUNHO GERADO</p>
                  <h3>Revise antes de agendar</h3>
                </div>
                <span className={`source-status ${provider === 'openrouter' ? 'active' : 'manual'}`}>{provider}</span>
              </div>

              <label className="field">
                <span>Manchete</span>
                <input onChange={(event) => setHeadline(event.target.value)} value={headline} />
              </label>

              <label className="field">
                <span>Legenda</span>
                <textarea onChange={(event) => setCaption(event.target.value)} rows={6} value={caption} />
              </label>

              <label className="field">
                <span>Hashtags</span>
                <input onChange={(event) => setHashtags(event.target.value)} value={hashtags} />
              </label>

              <details className="ai-details">
                <summary>Ver roteiro de Reel e prompt de arte</summary>
                <label className="field">
                  <span>Roteiro</span>
                  <textarea onChange={(event) => setScript(event.target.value)} rows={8} value={script} />
                </label>
                <label className="field">
                  <span>Prompt de arte</span>
                  <textarea onChange={(event) => setArtPrompt(event.target.value)} rows={5} value={artPrompt} />
                </label>
              </details>

              {format === 'Reel' ? (
                <label className="field">
                  <span>URL pública do vídeo (MP4/MOV)</span>
                  <input onChange={(event) => setVideoUrl(event.target.value)} placeholder="https://…/reel.mp4" value={videoUrl} />
                </label>
              ) : (
                <>
                  <div className="art-entry-card">
                    <div>
                      <p className="eyebrow">EDITOR VISUAL</p>
                      <strong>Transforme o rascunho em arte</strong>
                      <p>O editor abre com a manchete e a legenda preenchidas. Ajuste textos, formas e imagens e salve o carrossel.</p>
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
                  </label>
                </>
              )}

              <div className="schedule-suggestion compact">
                <div>
                  <p className="eyebrow">HORÁRIO SUGERIDO</p>
                  <strong>{suggestion.bestLabel}</strong>
                  <small>{suggestion.reason}</small>
                </div>
                <button className="text-button" onClick={() => setScheduledAt(suggestion.defaultSchedule())} type="button">Aplicar</button>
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
                    <small>Desligado, fica agendado para revisão manual.</small>
                  </span>
                </label>
              </div>

              <button className="primary-button full-width" disabled={saving} onClick={handleCreate} type="button">
                {saving ? 'Criando pauta…' : 'Criar pauta e agendar'}
              </button>
            </div>
          ) : (
            <div className="ai-empty-card">
              <span>✦</span>
              <h3>Seu rascunho aparece aqui</h3>
              <p>Descreva o tema ao lado e clique em “Gerar conteúdo”. Você poderá editar tudo antes de criar a pauta.</p>
              <div className="ai-idea-list">
                {ideaPrompts.slice(0, 3).map((idea) => (
                  <button key={idea} onClick={() => setTopic(idea)} type="button">{idea}</button>
                ))}
              </div>
            </div>
          )}

          <div className="manual-scheduled-card">
            <div className="manual-card-heading">
              <div>
                <p className="eyebrow">HISTÓRICO</p>
                <h3>Últimas pautas com IA</h3>
              </div>
              <span className="manual-step">{aiItems.length} post(s)</span>
            </div>
            {aiItems.length ? (
              <ul className="manual-upcoming">
                {aiItems.map((item) => (
                  <li key={item.id}>
                    <button onClick={() => onSelect(item)} type="button">
                      <span>{item.status}{item.scheduledAt ? ` · ${item.scheduledAt}` : ''}</span>
                      <strong>{item.headline || item.title}</strong>
                      <small>{item.generationProvider} · {item.format}</small>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="manual-empty">Nenhuma pauta gerada com IA ainda. A primeira aparece aqui.</p>
            )}
          </div>
        </div>
      </div>

      {artEditorOpen ? (
        <ArtEditor
          caption={caption}
          hashtags={hashtags}
          headline={headline}
          initialDocument={artDocument}
          initialImageUrls={imageUrls}
          onApply={async ({ imageUrls: nextImages, document }) => {
            setImageUrls(nextImages);
            setArtDocument(document);
            setMessage(`${nextImages.length} ${nextImages.length === 1 ? 'arte pronta' : 'artes prontas'}. Revise e crie a pauta.`);
            setArtEditorOpen(false);
          }}
          onClose={() => setArtEditorOpen(false)}
        />
      ) : null}
    </section>
  );
}
