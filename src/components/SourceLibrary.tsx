import { useCallback, useEffect, useMemo, useState } from 'react';
import { ignoreRadarItem, loadRadar, loadSources, syncAllSources, syncSource } from '../api';
import { useEditorial } from '../editorial';
import type { NewsSource, RadarItem } from '../types';

type SourceLibraryProps = {
  onCreateFromRadar: (itemId: string) => Promise<void>;
  onStatsChanged: () => void;
};

const fallbackCategories: Record<string, string> = {
  anime: 'Anime e mangá',
  games: 'Games',
  cinema: 'Cinema e séries',
  comics: 'Quadrinhos',
  tech: 'Tecnologia',
  geek: 'Cultura pop',
  official: 'Fontes primárias',
};

function relativeDate(value?: string | null) {
  if (!value) return 'nunca';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'sem data';
  const diffMinutes = Math.round((date.getTime() - Date.now()) / 60_000);
  const formatter = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' });
  if (Math.abs(diffMinutes) < 60) return formatter.format(diffMinutes, 'minute');
  const diffHours = Math.round(diffMinutes / 60);
  if (Math.abs(diffHours) < 24) return formatter.format(diffHours, 'hour');
  const diffDays = Math.round(diffHours / 24);
  if (Math.abs(diffDays) < 30) return formatter.format(diffDays, 'day');
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' }).format(date);
}

function feedDate(value?: string | null) {
  if (!value) return 'Sem data';
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(value));
}

export function SourceLibrary({ onCreateFromRadar, onStatsChanged }: SourceLibraryProps) {
  const { profile } = useEditorial();
  const [sources, setSources] = useState<NewsSource[]>([]);
  const [categories, setCategories] = useState<Record<string, string>>(fallbackCategories);
  const [categoryOrder, setCategoryOrder] = useState<string[]>(profile.categoryOrder);
  const [radar, setRadar] = useState<RadarItem[]>([]);
  const [tab, setTab] = useState<'radar' | 'fontes'>('radar');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [unusedOnly, setUnusedOnly] = useState(false);
  const [includeAll, setIncludeAll] = useState(false);
  const [loadingRadar, setLoadingRadar] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState('Buscando manchetes no radar…');
  const [radarVersion, setRadarVersion] = useState(0);
  const [creating, setCreating] = useState<string | null>(null);

  const refreshSources = useCallback(async () => {
    try {
      const payload = await loadSources();
      setSources(payload.sources);
      setCategories({ ...fallbackCategories, ...payload.categories });
      if (payload.categoryOrder?.length) setCategoryOrder(payload.categoryOrder);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível carregar as fontes.');
    }
  }, []);

  useEffect(() => {
    refreshSources();
  }, [refreshSources]);

  useEffect(() => {
    let current = true;
    setLoadingRadar(true);
    loadRadar({
      category: categoryFilter === 'all' ? undefined : categoryFilter,
      source: sourceFilter === 'all' ? undefined : sourceFilter,
      unused: unusedOnly,
      includeAll,
      limit: 80,
    }).then((items) => {
      if (!current) return;
      setRadar(items);
      setLoadingRadar(false);
      setMessage(items.length
        ? `${items.length} manchetes no radar${includeAll ? ' (incluindo temas fora do nicho)' : ` de ${profile.label.toLowerCase()}`}. Escolha uma para virar pauta.`
        : 'Nenhuma manchete neste filtro ainda. Clique em "Atualizar todos" para buscar agora.');
    }).catch((error) => {
      if (!current) return;
      setLoadingRadar(false);
      setMessage(error instanceof Error ? error.message : 'Falha ao carregar o radar.');
    });
    return () => { current = false; };
  }, [categoryFilter, sourceFilter, unusedOnly, includeAll, radarVersion]);

  const totals = useMemo(() => {
    const active = sources.filter((source) => source.type === 'rss' && source.active).length;
    const items = sources.reduce((total, source) => total + (source.itemCount ?? 0), 0);
    const fresh = sources.reduce((total, source) => total + (source.newCount ?? 0), 0);
    return { active, items, fresh };
  }, [sources]);

  async function handleSyncAll() {
    setBusy('all');
    setMessage('Atualizando todos os feeds RSS. Isso pode levar alguns segundos…');
    try {
      const result = await syncAllSources();
      setMessage(`${result.totals.ok} fontes atualizadas, ${result.totals.failed} com falha e ${result.totals.inserted} manchetes novas.`);
      setRadarVersion((version) => version + 1);
      await refreshSources();
      onStatsChanged();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível atualizar os feeds.');
    } finally {
      setBusy(null);
    }
  }

  async function handleSyncSource(source: NewsSource) {
    setBusy(source.id);
    setMessage(`Atualizando ${source.name}…`);
    try {
      const result = await syncSource(source.id);
      setMessage(result.ok === false
        ? `${source.name}: ${result.error ?? 'falha ao ler o feed.'}`
        : `${source.name}: ${result.inserted ?? 0} novas de ${result.received ?? 0} manchetes lidas.`);
      setRadarVersion((version) => version + 1);
      await refreshSources();
      onStatsChanged();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Falha ao atualizar a fonte.');
    } finally {
      setBusy(null);
    }
  }

  async function handleCreate(item: RadarItem) {
    setCreating(item.id);
    try {
      await onCreateFromRadar(item.id);
      setRadar((current) => current.map((candidate) => candidate.id === item.id ? { ...candidate, used: true } : candidate));
      onStatsChanged();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível criar a pauta.');
    } finally {
      setCreating(null);
    }
  }

  async function handleIgnore(item: RadarItem) {
    try {
      await ignoreRadarItem(item.id);
      setRadar((current) => current.filter((candidate) => candidate.id !== item.id));
      setMessage('Manchete arquivada. Ela não volta a aparecer no radar.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível arquivar a manchete.');
    }
  }

  const groupedSources = categoryOrder
    .map((key) => ({
      key,
      label: categories[key] ?? fallbackCategories[key] ?? key,
      items: sources.filter((source) => source.category === key),
    }))
    .filter((group) => group.items.length > 0);

  const categoryEmoji = Object.fromEntries(profile.categories.map((category) => [category.id, category.emoji]));

  return (
    <section className="sources-view" aria-label="Central de fontes">
      <header className="sources-header">
        <div>
          <p className="eyebrow">RADAR DE NOTÍCIAS</p>
          <h2>O furo chega primeiro aqui</h2>
          <p>Feeds e fontes do seu nicho alimentam a fila. A revisão humana confirma fatos, direitos e ângulo antes de publicar.</p>
        </div>
        <div className="sources-header-actions">
          <button className="primary-button" disabled={busy === 'all'} onClick={handleSyncAll} type="button">
            {busy === 'all' ? 'Atualizando…' : 'Atualizar todos'}
          </button>
          <span>{totals.active} fontes ativas · {totals.items} manchetes guardadas · {totals.fresh} novas em 48h</span>
        </div>
      </header>

      <div className="source-tabs" role="tablist" aria-label="Visões da central de fontes">
        <button className={tab === 'radar' ? 'active' : ''} onClick={() => setTab('radar')} type="button">Radar</button>
        <button className={tab === 'fontes' ? 'active' : ''} onClick={() => setTab('fontes')} type="button">Fontes <span>{sources.length}</span></button>
      </div>

      <p className="feed-message radar-message" aria-live="polite">{message}</p>

      {tab === 'radar' ? (
        <>
          <div className="radar-filters">
            <select aria-label="Filtrar por categoria" onChange={(event) => setCategoryFilter(event.target.value)} value={categoryFilter}>
              <option value="all">Todas as categorias</option>
              {categoryOrder.map((key) => <option key={key} value={key}>{categories[key] ?? key}</option>)}
            </select>
            <select aria-label="Filtrar por fonte" onChange={(event) => setSourceFilter(event.target.value)} value={sourceFilter}>
              <option value="all">Todas as fontes</option>
              {sources.filter((source) => source.type === 'rss').map((source) => <option key={source.id} value={source.id}>{source.name}</option>)}
            </select>
            <label className="radar-check">
              <input checked={unusedOnly} onChange={(event) => setUnusedOnly(event.target.checked)} type="checkbox" />
              Só manchetes sem pauta
            </label>
            <label className="radar-check" title={profile.offTopicHint}>
              <input checked={includeAll} onChange={(event) => setIncludeAll(event.target.checked)} type="checkbox" />
              Mostrar temas fora do nicho
            </label>
          </div>

          {loadingRadar ? <p className="empty-state">Carregando radar…</p> : (
            <div className="radar-grid">
              {radar.map((item) => (
                <article className={item.used ? 'radar-card used' : 'radar-card'} key={item.id}>
                  <div className="radar-thumb">
                    {item.imageUrl ? <img alt="" loading="lazy" referrerPolicy="no-referrer" src={item.imageUrl} /> : <span aria-hidden="true">{categoryEmoji[item.category] ?? profile.emoji ?? '✦'}</span>}
                    <small>{categories[item.category] ?? item.category}</small>
                  </div>
                  <div className="radar-copy">
                    <div className="radar-source">
                      <strong>{item.sourceName}</strong>
                      <span>{feedDate(item.publishedAt ?? item.discoveredAt)}</span>
                      {typeof item.relevanceScore === 'number' && item.relevanceScore < 35 ? <span className="offtopic-badge">Fora do nicho</span> : null}
                      {item.used ? <span className="used-badge">Já virou pauta</span> : null}
                    </div>
                    <h3>{item.title}</h3>
                    {item.summary ? <p>{item.summary}</p> : null}
                    <div className="radar-actions">
                      <a href={item.url} rel="noreferrer" target="_blank">Abrir original ↗</a>
                      <button className="text-button" disabled={creating === item.id} onClick={() => handleCreate(item)} type="button">
                        {creating === item.id ? 'Criando…' : 'Criar pauta'}
                      </button>
                      <button className="muted-button" onClick={() => handleIgnore(item)} type="button">Arquivar</button>
                    </div>
                  </div>
                </article>
              ))}
              {radar.length === 0 && !loadingRadar ? <p className="empty-state">Nada novo por aqui. Tente outro filtro ou atualize os feeds.</p> : null}
            </div>
          )}
        </>
      ) : (
        <div className="source-groups">
          {groupedSources.map((group) => (
            <section className="source-group" key={group.key}>
              <div className="source-group-heading">
                <h3>{group.label}</h3>
                <span>{group.items.length} fontes</span>
              </div>
              <div className="source-list">
                {group.items.map((source) => (
                  <article className="source-row" key={source.id}>
                    <div className="source-badge" aria-hidden="true">{source.type === 'rss' ? '⌁' : source.type === 'social' ? '◎' : '✓'}</div>
                    <div className="source-copy">
                      <div>
                        <strong>{source.name}</strong>
                        <span className={`source-status ${source.status}`}>
                          {source.status === 'active' ? 'Ativa' : source.status === 'manual' ? 'Manual' : 'Configurar'}
                        </span>
                        {source.role === 'primary' ? <span className="primary-badge">Fonte primária</span> : null}
                      </div>
                      <small>{source.language} · {source.region} · {source.itemCount} itens · {source.newCount} novos em 48h</small>
                      <p>{source.note}</p>
                      {source.lastSyncError ? <p className="sync-error">Último erro: {source.lastSyncError}</p> : null}
                      {source.lastSyncedAt ? <small>Última atualização: {relativeDate(source.lastSyncedAt)}</small> : null}
                    </div>
                    <div className="source-row-actions">
                      {source.type === 'rss' ? (
                        <button className="secondary-button source-action" disabled={busy === source.id} onClick={() => handleSyncSource(source)} type="button">
                          {busy === source.id ? 'Lendo…' : 'Atualizar'}
                        </button>
                      ) : <span className="manual-pill">Manual</span>}
                      {source.website ? <a className="text-button" href={source.website} rel="noreferrer" target="_blank">Visitar ↗</a> : null}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}
          {groupedSources.length === 0 ? <p className="empty-state">Carregando fontes…</p> : null}
        </div>
      )}
    </section>
  );
}
