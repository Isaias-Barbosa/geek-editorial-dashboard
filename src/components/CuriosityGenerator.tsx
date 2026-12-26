import { useEffect, useState } from 'react';
import { generateCuriosity } from '../api';
import { useEditorial } from '../editorial';
import type { CuriosityResult } from '../types';

type CuriosityGeneratorProps = {
  onCreateContent: (curiosity: CuriosityResult) => Promise<void>;
  embedded?: boolean;
};

export function CuriosityGenerator({ onCreateContent, embedded = false }: CuriosityGeneratorProps) {
  const { profile } = useEditorial();
  const categories = profile.categories.filter((category) => category.id !== 'official');
  const defaultCategory = categories[0]?.id ?? profile.categoryOrder[0] ?? 'geral';
  const [category, setCategory] = useState(defaultCategory);
  const [topic, setTopic] = useState('');
  const [result, setResult] = useState<CuriosityResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!categories.some((item) => item.id === category)) setCategory(defaultCategory);
  }, [categories, category, defaultCategory]);

  async function handleGenerate() {
    setLoading(true);
    setError('');
    setCopied('');
    try {
      const curiosity = await generateCuriosity({ category, topic: topic.trim() || undefined });
      setResult(curiosity);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível gerar a curiosidade.');
    } finally {
      setLoading(false);
    }
  }

  async function handleCopy(label: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setError('');
    } catch {
      setError('O navegador bloqueou a cópia. Selecione o texto manualmente.');
    }
  }

  async function handleCreate() {
    if (!result) return;
    setSaving(true);
    setError('');
    try {
      await onCreateContent(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível criar a pauta.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={embedded ? 'curiosity-panel embedded' : 'curiosity-panel'} aria-label="Gerador de curiosidades">
      {embedded ? null : (
        <header className="curiosity-heading">
          <div>
            <p className="eyebrow">GERADOR DE CURIOSIDADES</p>
            <h2>Um fato que ninguém esperava</h2>
            <p>Pautas que não dependem do radar: escolha uma categoria, opcionalmente um tema, e gere um gancho de curiosidade para {profile.label.toLowerCase()}.</p>
          </div>
          <span className="curiosity-badge">Sem RSS</span>
        </header>
      )}

      <div className="curiosity-form">
        <label>
          <span>Categoria</span>
          <select onChange={(event) => setCategory(event.target.value)} value={category}>
            {categories.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
        <label className="curiosity-topic">
          <span>Tema opcional</span>
          <input
            onChange={(event) => setTopic(event.target.value)}
            placeholder={profile.examples.curiosityTopicPlaceholder}
            type="text"
            value={topic}
          />
        </label>
        <button className="primary-button" disabled={loading} onClick={handleGenerate} type="button">
          {loading ? 'Gerando…' : 'Gerar curiosidade'}
        </button>
      </div>

      {error ? <p className="curiosity-error" role="alert">{error}</p> : null}

      {result ? (
        <article className="curiosity-result">
          <div className="curiosity-result-top">
            <span className="curiosity-kicker">CURIOSIDADE</span>
            <span className="curiosity-provider">{result.provider === 'openrouter' ? 'gerado com IA' : 'modelo local'}</span>
          </div>
          <h3>{result.headline}</h3>
          <p className="curiosity-fact">{result.fact}</p>
          <details className="curiosity-caption">
            <summary>Ver legenda pronta para o Instagram</summary>
            <pre>{result.caption}</pre>
          </details>
          <div className="curiosity-actions">
            <button className="secondary-button" onClick={() => handleCopy('legenda', result.caption)} type="button">
              {copied === 'legenda' ? 'Legenda copiada!' : 'Copiar legenda'}
            </button>
            <button className="secondary-button" onClick={() => handleCopy('hashtags', result.hashtags)} type="button">
              {copied === 'hashtags' ? 'Hashtags copiadas!' : 'Copiar hashtags'}
            </button>
            <button className="primary-button" disabled={saving} onClick={handleCreate} type="button">
              {saving ? 'Criando pauta…' : 'Virar pauta'}
            </button>
          </div>
          <p className="curiosity-note">{result.notes}</p>
        </article>
      ) : (
        <p className="curiosity-placeholder">Escolha a categoria e clique em gerar. Revise o fato na fonte antes de publicar — curiosidade boa é curiosidade conferida.</p>
      )}
    </section>
  );
}
