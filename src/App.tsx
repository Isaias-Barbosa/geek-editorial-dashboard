import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createContent,
  createFromRadar,
  deleteContent as deleteContentApi,
  deleteUnpublishedContent as deleteUnpublishedContentApi,
  generateRadarDrafts,
  generateStudio,
  loadAutomation,
  loadContent,
  loadHealth,
  loadInstagramStatus,
  loadMaintenance,
  loadSettings,
  loadStats,
  publishContent,
  runMaintenanceCleanup,
  saveAutomation,
  saveSettings as saveSettingsApi,
  scheduleContent,
  syncAllSources,
  toContentItem,
  updateContentDetails,
  updateContentStatus,
} from './api';
import type { CreateContentInput } from './api';
import { AICreationView } from './components/AICreationView';
import { CalendarView } from './components/CalendarView';
import { CommandPalette } from './components/CommandPalette';
import type { CommandAction } from './components/CommandPalette';
import { DetailPanel } from './components/DetailPanel';
import { IdeaGenerator } from './components/IdeaGenerator';
import { ManualPublishingView } from './components/ManualPublishingView';
import { PipelineBoard } from './components/PipelineBoard';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { SourceLibrary } from './components/SourceLibrary';
import { StatsView } from './components/StatsView';
import { getPublishingSuggestion } from './suggestion';
import { useEditorial } from './editorial';
import type { EditorialSaveInput } from './editorial';
import type {
  AutomationConfig,
  ComparisonResult,
  ContentFormat,
  ContentItem,
  ContentStatus,
  CuriosityResult,
  HealthStatus,
  InstagramStatus,
  MaintenanceStatus,
  ProductionFields,
  Settings,
  Stats,
  StudioResult,
} from './types';

export default function App() {
  const { profile: editorialProfile, saveProfile: saveEditorialProfile } = useEditorial();
  const [items, setItems] = useState<ContentItem[]>([]);
  const [selectedItem, setSelectedItem] = useState<ContentItem | null>(null);
  const [currentView, setCurrentView] = useState('Visão geral');
  const [feedback, setFeedback] = useState('Carregando pautas do Neon…');
  const [formatFilter, setFormatFilter] = useState<ContentFormat | 'Todos'>('Todos');
  const [stats, setStats] = useState<Stats | null>(null);
  const [instagram, setInstagram] = useState<InstagramStatus | null>(null);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [maintenance, setMaintenance] = useState<MaintenanceStatus | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [automation, setAutomation] = useState<AutomationConfig | null>(null);
  const [generatingDrafts, setGeneratingDrafts] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [deletingUnpublished, setDeletingUnpublished] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [focusMode, setFocusMode] = useState(false);

  const refreshStats = useCallback(() => {
    loadStats().then(setStats).catch(() => {});
  }, []);

  useEffect(() => {
    let isCurrent = true;
    Promise.all([loadContent(), loadStats(), loadInstagramStatus(), loadHealth()])
      .then(([content, loadedStats, instagramStatus, healthStatus]) => {
        if (!isCurrent) return;
        setItems(content);
        setStats(loadedStats);
        setInstagram(instagramStatus);
        setHealth(healthStatus);
        setFeedback(content.length ? '' : 'Seu banco está pronto. Crie a primeira pauta ou atualize o radar de notícias.');
      })
      .catch((error) => {
        if (isCurrent) setFeedback(error instanceof Error ? error.message : 'Não foi possível carregar as pautas.');
      });
    loadMaintenance().then((status) => {
      if (isCurrent) setMaintenance(status);
    }).catch(() => {});
    loadSettings().then((loaded) => {
      if (isCurrent) setSettings(loaded);
    }).catch(() => {});
    loadAutomation().then((loaded) => {
      if (isCurrent) setAutomation(loaded);
    }).catch(() => {});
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

  async function createManualPublication(input: CreateContentInput) {
    const newItem = await createContent(input);
    setItems((currentItems) => [newItem, ...currentItems]);
    setFeedback('Publicação salva no Neon e agendada.');
    refreshStats();
    return newItem;
  }

  async function handleSaveSettings(input: {
    instagramUserId: string;
    instagramAccessToken?: string;
    instagramGraphVersion: string;
  }) {
    const saved = await saveSettingsApi(input);
    setSettings(saved);
    const status = await loadInstagramStatus().catch(() => null);
    if (status) setInstagram(status);
    setFeedback('Configurações do Instagram salvas no painel.');
    return saved;
  }

  async function refreshSettings() {
    const [loaded, status] = await Promise.all([
      loadSettings(),
      loadInstagramStatus().catch(() => null),
    ]);
    setSettings(loaded);
    if (status) setInstagram(status);
  }

  async function handleSaveEditorial(input: EditorialSaveInput) {
    const saved = await saveEditorialProfile(input);
    setFeedback(`Perfil editorial salvo: ${saved.brandName}. Atualizando radar e fontes…`);
    try {
      const [content, loadedStats, healthStatus] = await Promise.all([
        loadContent().catch(() => items),
        loadStats().catch(() => null),
        loadHealth().catch(() => null),
      ]);
      setItems(content);
      if (loadedStats) setStats(loadedStats);
      if (healthStatus) setHealth(healthStatus);
      setFeedback(`Painel adaptado para ${saved.label}. As fontes do novo nicho estão sendo sincronizadas.`);
    } catch {
      setFeedback(`Perfil salvo para ${saved.label}. Recarregue a página se algum dado não atualizar.`);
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

  async function createFromComparison(comparison: ComparisonResult) {
    const criteriaBrief = comparison.criteria
      .map((criterion) => `- ${criterion.label}: ${comparison.left} — ${criterion.left} | ${comparison.right} — ${criterion.right}`)
      .join('\n');
    const brief = [
      comparison.summary,
      '',
      'Critérios:',
      criteriaBrief,
      '',
      `Veredito: ${comparison.verdict}`,
    ].join('\n');
    const draft = await createContent({
      title: comparison.headline,
      brief,
      contentType: 'comparison',
    });
    const updatedItem = await updateContentDetails(draft.id, {
      title: comparison.headline,
      brief,
      headline: comparison.headline,
      caption: comparison.caption,
      hashtags: comparison.hashtags,
      script: comparison.script,
      artPrompt: comparison.artPrompt,
      generationProvider: comparison.provider,
    });
    setItems((currentItems) => [updatedItem, ...currentItems]);
    setSelectedItem(updatedItem);
    setCurrentView('Visão geral');
    setFeedback('Pauta de comparativo criada. Revise os critérios e o veredito antes de aprovar.');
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

  async function deleteItem(id: string) {
    const target = items.find((item) => item.id === id);
    if (!target) throw new Error('Pauta não encontrada.');
    if (target.status === 'Publicado') throw new Error('Pautas publicadas não podem ser excluídas.');
    await deleteContentApi(id);
    setItems((currentItems) => currentItems.filter((item) => item.id !== id));
    setSelectedItem((current) => (current?.id === id ? null : current));
    setFeedback(`Pauta “${target.headline || target.title}” removida.`);
    refreshStats();
  }

  async function deleteAllUnpublished() {
    const targets = items.filter((item) => item.status !== 'Publicado');
    if (!targets.length) {
      setFeedback('Não há pautas não publicadas para remover.');
      return;
    }
    const confirmed = window.confirm(
      `Excluir ${targets.length} ${targets.length === 1 ? 'pauta não publicada' : 'pautas não publicadas'}?\n\n`
      + 'Rascunhos, falhas, itens em revisão, aprovados e agendados serão removidos. '
      + 'As pautas já publicadas serão mantidas.',
    );
    if (!confirmed) return;
    setDeletingUnpublished(true);
    setFeedback('Removendo pautas não publicadas…');
    try {
      const result = await deleteUnpublishedContentApi();
      setItems((currentItems) => currentItems.filter((item) => item.status === 'Publicado'));
      setSelectedItem((current) => (current && current.status !== 'Publicado' ? null : current));
      setFeedback(`${result.removed} ${result.removed === 1 ? 'pauta removida' : 'pautas removidas'}. As publicadas foram mantidas.`);
      refreshStats();
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Não foi possível remover as pautas.');
    } finally {
      setDeletingUnpublished(false);
    }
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

  async function handleGenerateRadarDrafts() {
    setGeneratingDrafts(true);
    setFeedback('Criando rascunhos a partir das melhores manchetes do radar…');
    try {
      const result = await generateRadarDrafts({
        limit: automation?.limit ?? 2,
        withAi: automation?.withAi ?? true,
      });
      if (result.created.length) {
        const created = result.created.map((item) => toContentItem(item));
        setItems((current) => [...created, ...current]);
      }
      setFeedback(result.created.length
        ? `${result.created.length} ${result.created.length === 1 ? 'rascunho criado' : 'rascunhos criados'} para revisão. Nada foi agendado nem publicado.`
        : 'Nenhuma manchete nova do radar disponível para criar rascunhos.');
      refreshStats();
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Não foi possível criar rascunhos do radar.');
    } finally {
      setGeneratingDrafts(false);
    }
  }

  async function handleSaveAutomation(input: { enabled?: boolean; limit?: number; withAi?: boolean }) {
    const saved = await saveAutomation(input);
    setAutomation(saved);
    setFeedback(saved.enabled
      ? `Rascunhos automáticos ligados: até ${saved.limit} por dia, sempre em rascunho para revisão.`
      : 'Rascunhos automáticos desligados.');
  }

  async function handleCleanup() {
    setCleaning(true);
    setFeedback('Verificando vídeos publicados e mídias órfãs…');
    try {
      const result = await runMaintenanceCleanup();
      const status = await loadMaintenance().catch(() => null);
      if (status) setMaintenance(status);
      setFeedback(
        `Limpeza concluída: ${result.videosRemoved} vídeo(s) publicado(s) removido(s), `
        + `${result.orphansRemoved} mídia(s) órfã(s) e ${result.failures} falha(s).`,
      );
      refreshStats();
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Não foi possível executar a limpeza.');
    } finally {
      setCleaning(false);
    }
  }

  const visibleItems = formatFilter === 'Todos' ? items : items.filter((item) => item.format === formatFilter);
  const unpublishedCount = items.filter((item) => item.status !== 'Publicado').length;

  const suggestion = useMemo(() => getPublishingSuggestion(items), [items]);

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

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((value) => !value);
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'b') {
        const tag = (event.target as HTMLElement | null)?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || (event.target as HTMLElement | null)?.isContentEditable) return;
        event.preventDefault();
        setFocusMode((value) => !value);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const commandActions = useMemo<CommandAction[]>(() => {
    const nav = ['Visão geral', 'Publicações manuais', 'Criação com IA', 'Pautas', 'Calendário', 'Fontes', 'Métricas', 'Configurações'];
    const actions: CommandAction[] = nav.map((view) => ({
      id: `nav-${view}`,
      label: view,
      hint: 'Ir para',
      group: 'Navegação',
      run: () => setCurrentView(view),
    }));
    actions.push(
      { id: 'new', label: 'Nova pauta', hint: 'Criar rascunho', group: 'Ações', keywords: 'criar draft', run: () => { void createDraft(); } },
      { id: 'sync', label: 'Atualizar feeds', hint: 'Sincronizar radar', group: 'Ações', keywords: 'rss sync', run: () => { void handleSyncAll(); } },
      { id: 'radar-drafts', label: 'Gerar rascunhos do radar', hint: 'Automação de criação', group: 'Ações', keywords: 'auto drafts ia', run: () => { void handleGenerateRadarDrafts(); } },
      { id: 'focus', label: focusMode ? 'Sair do modo foco' : 'Entrar no modo foco', hint: 'Ctrl+B', group: 'Ações', keywords: 'zen sidebar', run: () => setFocusMode((v) => !v) },
      { id: 'settings-instagram', label: 'Testar conexão do Instagram', hint: 'Abrir configurações', group: 'Ações', keywords: 'meta token', run: () => setCurrentView('Configurações') },
    );
    for (const item of items.slice(0, 8)) {
      actions.push({
        id: `item-${item.id}`,
        label: item.headline || item.title,
        hint: item.status,
        group: 'Pautas recentes',
        keywords: `${item.format} ${item.status}`,
        run: () => { setSelectedItem(item); setCurrentView('Visão geral'); },
      });
    }
    return actions;
  }, [items, focusMode]);

  return (
    <main className={focusMode ? 'app-shell focus-mode' : 'app-shell'}>
      <Sidebar currentView={currentView} instagram={instagram} onChangeView={setCurrentView} onOpenCommands={() => setPaletteOpen(true)} />
      <section className="workspace">
        <header className="topbar">
          <div>
            <p className="eyebrow">
              <span className="live-dot" aria-hidden="true" />
              {currentView === 'Publicações manuais'
                ? 'PUBLICAÇÃO MANUAL'
                : currentView === 'Criação com IA'
                  ? 'CRIAÇÃO COM IA'
                  : currentView === 'Configurações'
                    ? 'CONFIGURAÇÕES DO PAINEL'
                    : `PAINEL EDITORIAL · ${todayLabel}`}
            </p>
            <h1>
              {currentView === 'Publicações manuais'
                ? <>Crie e agende <span className="headline-accent">em lote</span></>
                : currentView === 'Criação com IA'
                  ? <>Sua próxima pauta, <span className="headline-accent">com IA</span></>
                  : currentView === 'Configurações'
                    ? <>Configure e <span className="headline-accent">publique</span></>
                    : <>Olá, criador <span className="spark">✦</span></>}
            </h1>
            <p className="topbar-subtitle">
              {currentView === 'Publicações manuais'
                ? 'Escreva, monte o carrossel e deixe várias publicações prontas na agenda.'
                : currentView === 'Criação com IA'
                  ? 'Gere headline, legenda, roteiro e arte. Revise e agende sem sair da página.'
                  : currentView === 'Configurações'
                    ? 'Conecte o Instagram, acompanhe o status técnico e explique o fluxo para o comprador.'
                    : 'Radar, estúdio e agenda em uma página só. O próximo post começa aqui.'}
            </p>
          </div>
          <div className="topbar-actions">
            <button className="command-trigger" onClick={() => setPaletteOpen(true)} type="button" title="Paleta de comandos (Ctrl+K)">
              <span>⌘</span> Comandos <kbd>Ctrl K</kbd>
            </button>
            <button className="ghost-button focus-toggle" onClick={() => setFocusMode((v) => !v)} type="button" title="Modo foco (Ctrl+B)">
              {focusMode ? '◱ Sair do foco' : '◰ Modo foco'}
            </button>
            {currentView !== 'Configurações' ? (
              <button className="secondary-button" disabled={syncing} onClick={handleSyncAll} type="button">
                {syncing ? 'Atualizando…' : '↻ Atualizar feeds'}
              </button>
            ) : null}
            {(currentView === 'Visão geral' || currentView === 'Pautas') ? (
              <button className="ghost-button" disabled={generatingDrafts} onClick={handleGenerateRadarDrafts} type="button" title="Cria rascunhos para revisão, sem agendar nem publicar">
                {generatingDrafts ? 'Criando…' : '✧ Rascunhos do radar'}
              </button>
            ) : null}
            {currentView !== 'Publicações manuais' && currentView !== 'Criação com IA' && currentView !== 'Configurações' ? (
              <button className="primary-button new-post" onClick={createDraft} type="button"><span>+</span> Nova pauta</button>
            ) : null}
          </div>
        </header>
        {feedback ? <p className="app-feedback" role="status">{feedback}</p> : null}

        {currentView === 'Fontes' ? (
          <SourceLibrary onCreateFromRadar={createFromRadarItem} onStatsChanged={refreshStats} />
        ) : currentView === 'Calendário' ? (
          <CalendarView items={items} onSelect={setSelectedItem} />
        ) : currentView === 'Métricas' ? (
          <StatsView
            cleaning={cleaning}
            health={health}
            instagram={instagram}
            maintenance={maintenance}
            onCleanup={handleCleanup}
            stats={stats}
          />
        ) : currentView === 'Publicações manuais' ? (
          <ManualPublishingView items={items} suggestion={suggestion} onCreate={createManualPublication} onSelect={setSelectedItem} />
        ) : currentView === 'Criação com IA' ? (
          <AICreationView items={items} suggestion={suggestion} onCreate={createManualPublication} onSelect={setSelectedItem} />
        ) : currentView === 'Configurações' ? (
          <SettingsView
            automation={automation}
            generatingDrafts={generatingDrafts}
            health={health}
            instagram={instagram}
            onGenerateDrafts={handleGenerateRadarDrafts}
            onRefresh={refreshSettings}
            onSave={handleSaveSettings}
            onSaveAutomation={handleSaveAutomation}
            onSaveEditorial={handleSaveEditorial}
            settings={settings}
          />
        ) : (
          <>
            <section className="summary-grid" aria-label="Resumo editorial">
              {statistics.map(([label, value, detail], index) => (
                <article className={`summary-card accent-${index % 4}`} key={label}>
                  <p>{label}</p>
                  <strong>{value}</strong>
                  <small>{detail}</small>
                </article>
              ))}
            </section>
            <section className="momentum-strip" aria-label="Pulso editorial">
              <div className="momentum-main">
                <p className="eyebrow">PULSO DO DIA</p>
                <strong>{items.filter((item) => item.status === 'Publicado').length} posts publicados</strong>
                <span>Seu painel está {instagram?.configured ? 'conectado ao Instagram e pronto para publicar.' : 'em modo manual — conecte o Instagram para publicar direto.'}</span>
              </div>
              <div className="momentum-pills">
                <div className="momentum-pill"><span className="dot lime" />{items.filter((item) => ['Rascunho', 'Em revisão'].includes(item.status)).length} em produção</div>
                <div className="momentum-pill"><span className="dot coral" />{items.filter((item) => item.status === 'Agendado').length} agendados</div>
                <div className="momentum-pill"><span className="dot cyan" />{stats?.radarNew ?? 0} novidades no radar</div>
                <div className="momentum-pill" title={suggestion.reason}><span className="dot lime" />Melhor horário: {suggestion.bestLabel}</div>
                <button className="momentum-pill action" onClick={handleGenerateRadarDrafts} type="button"><span className="dot violet" />✧ Gerar rascunhos</button>
                <button className="momentum-pill action" onClick={() => setPaletteOpen(true)} type="button"><span className="dot violet" />Ctrl+K comandos</button>
              </div>
            </section>
            <IdeaGenerator onCreateComparison={createFromComparison} onCreateCuriosity={createFromCuriosity} />
            <div className="section-heading">
              <div>
                <p className="eyebrow">{currentView === 'Pautas' ? 'TODAS AS PAUTAS' : 'SEU FLUXO'}</p>
                <h2>{currentView === 'Pautas' ? 'Do rascunho ao publicado' : 'Da ideia ao post, com controle'}</h2>
              </div>
              <div className="section-tools">
                <select aria-label="Filtrar pautas por formato" className="format-filter" onChange={(event) => setFormatFilter(event.target.value as ContentFormat | 'Todos')} value={formatFilter}>
                  <option>Todos</option>
                  <option>Carrossel</option>
                  <option>Reel</option>
                  <option>Notícia</option>
                  <option>Comparativo</option>
                  <option>Arte</option>
                </select>
                <button
                  className="ghost-button danger-ghost"
                  disabled={!unpublishedCount || deletingUnpublished}
                  onClick={deleteAllUnpublished}
                  title="Remove rascunhos, falhas, itens em revisão, aprovados e agendados. Publicados são mantidos."
                  type="button"
                >
                  {deletingUnpublished ? 'Removendo…' : `Remover não publicadas${unpublishedCount ? ` (${unpublishedCount})` : ''}`}
                </button>
              </div>
            </div>
            <PipelineBoard items={visibleItems} onSelect={setSelectedItem} />
          </>
        )}
      </section>
      <DetailPanel
        health={health}
        instagram={instagram}
        item={selectedItem}
        suggestion={suggestion}
        key={selectedItem?.id ?? 'empty'}
        onClose={() => setSelectedItem(null)}
        onDelete={deleteItem}
        onGenerate={generateForItem}
        onMove={moveItem}
        onPublish={publishItem}
        onSave={saveContent}
        onSchedule={scheduleItem}
      />
      <CommandPalette actions={commandActions} onClose={() => setPaletteOpen(false)} open={paletteOpen} />
    </main>
  );
}
