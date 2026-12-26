import { useEffect, useState } from 'react';
import { generateComparison } from '../api';
import { useEditorial } from '../editorial';
import type { ComparisonResult } from '../types';

type ComparisonGeneratorProps = {
  onCreateContent: (comparison: ComparisonResult) => Promise<void>;
  embedded?: boolean;
};

function winnerLabel(winner: ComparisonResult['criteria'][number]['winner']) {
  if (winner === 'left') return 'lado A';
  if (winner === 'right') return 'lado B';
  return 'empate';
}

export function ComparisonGenerator({ onCreateContent, embedded = false }: ComparisonGeneratorProps) {
  const { profile } = useEditorial();
  const categories = profile.categories.filter((category) => category.id !== 'official');
  const defaultCategory = categories[0]?.id ?? profile.categoryOrder[0] ?? 'geral';
  const [category, setCategory] = useState(defaultCategory);
  const [left, setLeft] = useState('');
  const [right, setRight] = useState('');
  const [result, setResult] = useState<ComparisonResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!categories.some((item) => item.id === category)) setCategory(defaultCategory);
  }, [categories, category, defaultCategory]);

  async function handleGenerate() {
    if (!left.trim() || !right.trim()) {
      setError('Preencha os dois lados do comparativo.');
      return;
    }
    setLoading(true);
    setError('');
    setCopied('');
    try {
      const comparison = await generateComparison({ category, left: left.trim(), right: right.trim() });
      setResult(comparison);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível gerar o comparativo.');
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
    <section className={embedded ? 'comparison-panel embedded' : 'comparison-panel'} aria-label="Gerador de comparativos">
      {embedded ? null : (
        <header className="comparison-heading">
          <div>
            <p className="eyebrow">GERADOR DE COMPARATIVOS</p>
            <h2>Dois lados, um veredito</h2>
            <p>Monte comparativos com critérios claros, legenda, slides de carrossel e roteiro de Reel. Use dados conferidos e deixe o veredito honesto.</p>
          </div>
          <span className="comparison-badge">Critérios + veredito</span>
        </header>
      )}

      <div className="comparison-form">
        <label>
          <span>Categoria</span>
          <select onChange={(event) => setCategory(event.target.value)} value={category}>
            {categories.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
        <label>
          <span>Lado A</span>
          <input
            onChange={(event) => setLeft(event.target.value)}
            placeholder={`Ex.: ${profile.examples.comparisonSuggestions[0] ?? 'Opção A'}`}
            type="text"
            value={left}
          />
        </label>
        <label>
          <span>Lado B</span>
          <input
            onChange={(event) => setRight(event.target.value)}
            placeholder={`Ex.: ${profile.examples.comparisonSuggestions[1] ?? 'Opção B'}`}
            type="text"
            value={right}
          />
        </label>
        <button className="primary-button" disabled={loading} onClick={handleGenerate} type="button">
          {loading ? 'Gerando…' : 'Gerar comparativo'}
        </button>
      </div>

      {error ? <p className="comparison-error" role="alert">{error}</p> : null}

      {result ? (
        <article className="comparison-result">
          <div className="comparison-result-top">
            <span className="comparison-kicker">COMPARATIVO</span>
            <span className="comparison-provider">{result.provider === 'openrouter' ? 'gerado com IA' : 'modelo local'}</span>
          </div>
          <h3>{result.headline}</h3>
          <p className="comparison-summary">{result.summary}</p>

          <div className="comparison-table" role="table" aria-label="Critérios do comparativo">
            <div className="comparison-row comparison-row-head" role="row">
              <span role="columnheader">Critério</span>
              <strong role="columnheader">{result.left}</strong>
              <strong role="columnheader">{result.right}</strong>
            </div>
            {result.criteria.map((criterion) => (
              <div className="comparison-row" key={criterion.label} role="row">
                <span className="comparison-criterion" role="cell">{criterion.label}</span>
                <p className={criterion.winner === 'left' ? 'winning' : ''} role="cell">{criterion.left}</p>
                <p className={criterion.winner === 'right' ? 'winning' : ''} role="cell">{criterion.right}</p>
                <small className={`comparison-winner ${criterion.winner}`} role="cell">{winnerLabel(criterion.winner)}</small>
              </div>
            ))}
          </div>

          <div className="comparison-verdict">
            <p className="eyebrow">VEREDITO</p>
            <p>{result.verdict}</p>
          </div>

          <details className="comparison-caption">
            <summary>Ver legenda pronta para o Instagram</summary>
            <pre>{result.caption}</pre>
          </details>

          <details className="comparison-caption">
            <summary>Ver carrossel ({result.carousel.length} slides)</summary>
            <ol className="comparison-carousel">
              {result.carousel.map((slide, index) => <li key={`${index}-${slide.slice(0, 20)}`}>{slide}</li>)}
            </ol>
          </details>

          <details className="comparison-caption">
            <summary>Ver roteiro de Reel</summary>
            <pre>{result.script}</pre>
          </details>

          <div className="comparison-actions">
            <button className="secondary-button" onClick={() => handleCopy('legenda', result.caption)} type="button">
              {copied === 'legenda' ? 'Legenda copiada!' : 'Copiar legenda'}
            </button>
            <button className="secondary-button" onClick={() => handleCopy('hashtags', result.hashtags)} type="button">
              {copied === 'hashtags' ? 'Hashtags copiadas!' : 'Copiar hashtags'}
            </button>
            <button className="secondary-button" onClick={() => handleCopy('roteiro', result.script)} type="button">
              {copied === 'roteiro' ? 'Roteiro copiado!' : 'Copiar roteiro'}
            </button>
            <button className="primary-button" disabled={saving} onClick={handleCreate} type="button">
              {saving ? 'Criando pauta…' : 'Virar pauta'}
            </button>
          </div>
          <p className="comparison-note">{result.notes}</p>
        </article>
      ) : (
        <p className="comparison-placeholder">Escolha a categoria e os dois lados. O gerador monta critérios, veredito, legenda, carrossel e roteiro — você revisa os fatos antes de publicar.</p>
      )}
    </section>
  );
}
