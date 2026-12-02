import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createContent,
  createFromRadar,
  generateStudio,
  loadContent,
  loadInstagramStatus,
  loadStats,
  publishContent,
  scheduleContent,
  syncAllSources,
  toContentItem,
  updateContentDetails,
  updateContentStatus,
} from './api';
import { CalendarView } from './components/CalendarView';
import { CuriosityGenerator } from './components/CuriosityGenerator';
import { DetailPanel } from './components/DetailPanel';
import { PipelineBoard } from './components/PipelineBoard';
import { Sidebar } from './components/Sidebar';
import { SourceLibrary } from './components/SourceLibrary';
import { StatsView } from './components/StatsView';
import type { ContentFormat, ContentItem, ContentStatus, CuriosityResult, InstagramStatus, ProductionFields, Stats, StudioResult } from './types';

export default function App() {
  const [items, setItems] = useState<ContentItem[]>([]);
  const [selectedItem, setSelectedItem] = useState<ContentItem | null>(null);
  const [currentView, setCurrentView] = useState('Visão geral');
  const [feedback, setFeedback] = useState('Carregando pautas do Neon…');
  const [formatFilter, setFormatFilter] = useState<ContentFormat | 'Todos'>('Todos');
  const [stats, setStats] = useState<Stats | null>(null);
  const [instagram, setInstagram] = useState<InstagramStatus | null>(null);
  const [syncing, setSyncing] = useState(false);

  const refreshStats = useCallback(() => {
    loadStats().then(setStats).catch(() => {});
  }, []);

  useEffect(() => {
    let isCurrent = true;
    Promise.all([loadContent(), loadStats(), loadInstagramStatus()])
      .then(([content, loadedStats, instagramStatus]) => {
        if (!isCurrent) return;
        setItems(content);
        setStats(loadedStats);
        setInstagram(instagramStatus);
        setFeedback(content.length ? '' : 'Seu banco está pronto. Crie a primeira pauta ou atualize o radar de notícias.');
      })
      .catch((error) => {
        if (isCurrent) setFeedback(error instanceof Error ? error.message : 'Não foi possível carregar as pautas.');
      });
    return () => { isCurrent = false; };
  }, []);

  async function createDraft() {
    try {
      const newItem = await createContent();
      setItems((currentItems) => [newItem, ...currentItems]);
      setSelectedItem(newItem);
      setFeedback('Pauta salva no Neon.');
      refreshStats();
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Não foi possível criar a pauta.');
    }
  }

  async function createFromRadarItem(itemId: string) {
    const contentItem = await createFromRadar(itemId);
    setItems((currentItems) => [contentItem, ...currentItems]);
    setSelectedItem(contentItem);
    setCurrentView('Visão geral');
    setFeedback('Pauta criada a partir da manchete, com a fonte vinculada.');
    refreshStats();
  }

  async function createFromCuriosity(curiosity: CuriosityResult) {
    const draft = await createContent({
      title: curiosity.headline,
      brief: curiosity.fact,
      contentType: 'carousel',
    });
    const updatedItem = await updateContentDetails(draft.id, {
      title: curiosity.headline,
      brief: curiosity.fact,
      headline: curiosity.headline,
      caption: curiosity.caption,
      hashtags: curiosity.hashtags,
      artPrompt: curiosity.artPrompt,
      generationProvider: curiosity.provider,
    });
    setItems((currentItems) => [updatedItem, ...currentItems]);
    setSelectedItem(updatedItem);
    setCurrentView('Visão geral');
    setFeedback('Pauta criada a partir de uma curiosidade. Revise os fatos e aprove.');
    refreshStats();
  }

  function replaceItem(updatedItem: ContentItem) {
    setItems((currentItems) => currentItems.map((item) => item.id === updatedItem.id ? updatedItem : item));
    setSelectedItem((current) => current?.id === updatedItem.id ? updatedItem : current);
  }

  async function saveContent(id: string, fields: ProductionFields) {
    const updatedItem = await updateContentDetails(id, fields);
    replaceItem(updatedItem);
    setFeedback('Alterações salvas no Neon.');
  }

  async function moveItem(id: string, status: ContentStatus) {
    const updatedItem = await updateContentStatus(id, status);
    replaceItem(updatedItem);
    setFeedback(`Pauta movida para ${status.toLowerCase()} e salva no Neon.`);
    refreshStats();
  }

  async function scheduleItem(id: string, scheduledAt: string, autoPublish: boolean) {
    const updatedItem = await scheduleContent(id, scheduledAt, autoPublish);
    replaceItem(updatedItem);
    setFeedback(autoPublish ? 'Pauta agendada com publicação automática.' : 'Pauta agendada para publicação manual.');
    refreshStats();
  }

  async function generateForItem(id: string): Promise<StudioResult> {
    return generateStudio(id);
  }

  async function publishItem(id: string) {
    const result = await publishContent(id);
    const updatedItem = toContentItem(result.item);
    replaceItem(updatedItem);
    setFeedback('Publicado no Instagram.');
    refreshStats();
  }

  async function handleSyncAll() {
    setSyncing(true);
    setFeedback('Atualizando todos os feeds…');
    try {
      const result = await syncAllSources();
      setFeedback(`${result.totals.ok} fontes atualizadas e ${result.totals.inserted} manchetes novas no radar.`);
      refreshStats();
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Não foi possível atualizar os feeds.');
    } finally {
      setSyncing(false);
    }
  }

  const visibleItems = formatFilter === 'Todos' ? items : items.filter((item) => item.format === formatFilter);

  const nextScheduled = useMemo(() => {
    return [...items]
      .filter((item) => item.status === 'Agendado' && item.scheduledAtIso)
      .sort((a, b) => (a.scheduledAtIso ?? '').localeCompare(b.scheduledAtIso ?? ''))[0];
  }, [items]);

  const statistics = [
    ['Pautas ativas', String(stats?.totalContent ?? items.length).padStart(2, '0'), 'Salvas no Neon'],
    ['Em revisão', String(items.filter((item) => item.status === 'Em revisão').length).padStart(2, '0'), 'Aguardam sua decisão'],
    ['Radar agora', String(stats?.radarNew ?? 0).padStart(2, '0'), `${stats?.activeSources ?? 0} fontes ativas`],
    ['Próxima publicação', nextScheduled?.scheduledAt ?? '—', nextScheduled ? nextScheduled.format.toLowerCase() : 'Nada agendado'],
  ];

  const todayLabel = useMemo(() => new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
  }).format(new Date()), []);

  return (
    <main className="app-shell">
      <Sidebar currentView={currentView} onChangeView={setCurrentView} />
      <section className="workspace">
        <header className="topbar">
          <div>
            <p className="eyebrow">PAINEL EDITORIAL · {todayLabel}</p>
            <h1>Olá, criador <span>✦</span></h1>
            <p className="topbar-subtitle">Radar, estúdio e agenda em uma página só. O próximo post começa aqui.</p>
          </div>
          <div className="topbar-actions">
            <button className="secondary-button" disabled={syncing} onClick={handleSyncAll} type="button">
              {syncing ? 'Atualizando…' : '↻ Atualizar feeds'}
            </button>
            <button className="primary-button new-post" onClick={createDraft} type="button"><span>+</span> Nova pauta</button>
          </div>
        </header>
        {feedback ? <p className="app-feedback" role="status">{feedback}</p> : null}

        {currentView === 'Fontes' ? (
          <SourceLibrary onCreateFromRadar={createFromRadarItem} onStatsChanged={refreshStats} />
        ) : currentView === 'Calendário' ? (
          <CalendarView items={items} onSelect={setSelectedItem} />
        ) : currentView === 'Métricas' ? (
          <StatsView instagram={instagram} stats={stats} />
        ) : (
          <>
            <section className="summary-grid" aria-label="Resumo editorial">
              {statistics.map(([label, value, detail]) => (
                <article className="summary-card" key={label}><p>{label}</p><strong>{value}</strong><small>{detail}</small></article>
              ))}
            </section>
            <CuriosityGenerator onCreateContent={createFromCuriosity} />
            <div className="section-heading">
              <div>
                <p className="eyebrow">{currentView === 'Pautas' ? 'TODAS AS PAUTAS' : 'SEU FLUXO'}</p>
                <h2>{currentView === 'Pautas' ? 'Do rascunho ao publicado' : 'Da ideia ao post, com controle'}</h2>
              </div>
              <select aria-label="Filtrar pautas por formato" className="format-filter" onChange={(event) => setFormatFilter(event.target.value as ContentFormat | 'Todos')} value={formatFilter}>
                <option>Todos</option>
                <option>Carrossel</option>
                <option>Reel</option>
                <option>Notícia</option>
                <option>Comparativo</option>
                <option>Arte</option>
              </select>
            </div>
            <PipelineBoard items={visibleItems} onSelect={setSelectedItem} />
          </>
        )}
      </section>
      <DetailPanel
        instagram={instagram}
        item={selectedItem}
        key={selectedItem?.id ?? 'empty'}
        onClose={() => setSelectedItem(null)}
        onGenerate={generateForItem}
        onMove={moveItem}
        onPublish={publishItem}
        onSave={saveContent}
        onSchedule={scheduleItem}
      />
    </main>
  );
}
