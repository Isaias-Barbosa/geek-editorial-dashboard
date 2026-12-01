import { useEffect, useState } from 'react';
import { createContent, loadContent, updateContentDetails, updateContentStatus } from './api';
import { DetailPanel } from './components/DetailPanel';
import { PipelineBoard } from './components/PipelineBoard';
import { Sidebar } from './components/Sidebar';
import { SourceLibrary } from './components/SourceLibrary';
import type { ContentFormat, ContentItem, ContentStatus } from './types';

export default function App() {
  const [items, setItems] = useState<ContentItem[]>([]);
  const [selectedItem, setSelectedItem] = useState<ContentItem | null>(null);
  const [currentView, setCurrentView] = useState('Visão geral');
  const [feedback, setFeedback] = useState('Carregando pautas do Neon…');
  const [formatFilter, setFormatFilter] = useState<ContentFormat | 'Todos'>('Todos');

  useEffect(() => {
    let isCurrent = true;
    loadContent().then((content) => {
      if (!isCurrent) return;
      setItems(content);
      setFeedback(content.length ? '' : 'Seu banco está pronto. Crie a primeira pauta para começar.');
    }).catch((error) => {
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
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Não foi possível criar a pauta.');
    }
  }

  async function createFromFeed(item: { title: string; summary: string; url: string }) {
    try {
      const contentItem = await createContent({
        title: item.title,
        brief: item.summary || 'Confirme a fonte primária e defina o ângulo editorial antes de avançar.',
        contentType: 'news',
        sourceUrl: item.url,
      });
      setItems((currentItems) => [contentItem, ...currentItems]);
      setSelectedItem(contentItem);
      setCurrentView('Visão geral');
      setFeedback('Pauta criada a partir do feed e vinculada à manchete de origem.');
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Não foi possível criar a pauta a partir do feed.');
    }
  }

  async function saveContent(id: string, title: string, description: string) {
    try {
      const updatedItem = await updateContentDetails(id, title, description);
      setItems((currentItems) => currentItems.map((item) => item.id === id ? updatedItem : item));
      setSelectedItem(updatedItem);
      setFeedback('Alterações salvas no Neon.');
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Não foi possível salvar as alterações.');
    }
  }

  async function moveItem(id: string, status: ContentStatus) {
    try {
      const updatedItem = await updateContentStatus(id, status);
      setItems((currentItems) => currentItems.map((item) => item.id === id ? updatedItem : item));
      setSelectedItem(updatedItem);
      setFeedback(`Pauta movida para ${status.toLowerCase()} e salva no Neon.`);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Não foi possível atualizar a pauta.');
    }
  }

  const scheduledItem = items.find((item) => item.status === 'Agendado');
  const statistics = [
    ['Pautas ativas', String(items.length).padStart(2, '0'), 'Salvas no Neon'],
    ['Prontas para revisar', String(items.filter((item) => item.status === 'Em revisão').length).padStart(2, '0'), 'Aguardam sua decisão'],
    ['Próxima publicação', scheduledItem?.scheduledAt ?? '—', scheduledItem ? scheduledItem.format.toLowerCase() : 'Nada agendado'],
  ];
  const visibleItems = formatFilter === 'Todos' ? items : items.filter((item) => item.format === formatFilter);

  return (
    <main className="app-shell">
      <Sidebar currentView={currentView} onChangeView={setCurrentView} />
      <section className="workspace">
        <header className="topbar">
          <div><p className="eyebrow">PAINEL EDITORIAL</p><h1>Olá, criador <span>✦</span></h1></div>
          <button className="primary-button new-post" onClick={createDraft} type="button"><span>+</span> Nova pauta</button>
        </header>
        {feedback ? <p className="app-feedback" role="status">{feedback}</p> : null}
        {currentView === 'Fontes' ? <SourceLibrary onCreateFromFeed={createFromFeed} /> : <>
        <section className="summary-grid" aria-label="Resumo editorial">
          {statistics.map(([label, value, detail]) => <article className="summary-card" key={label}><p>{label}</p><strong>{value}</strong><small>{detail}</small></article>)}
          <article className="summary-card source-card"><div><p>Radar de notícias</p><strong>12</strong><small>itens novos no RSS</small></div><button type="button" onClick={() => setCurrentView('Fontes')}>Ver fontes →</button></article>
        </section>
        <div className="section-heading"><div><p className="eyebrow">SEU FLUXO</p><h2>Da ideia ao post, com controle</h2></div><select aria-label="Filtrar pautas por formato" className="format-filter" onChange={(event) => setFormatFilter(event.target.value as ContentFormat | 'Todos')} value={formatFilter}><option>Todos</option><option>Carrossel</option><option>Reel</option><option>Notícia</option><option>Comparativo</option></select></div>
        <PipelineBoard items={visibleItems} onSelect={setSelectedItem} />
        </>}
      </section>
      <DetailPanel item={selectedItem} key={selectedItem?.id ?? 'empty'} onClose={() => setSelectedItem(null)} onMove={moveItem} onSave={saveContent} />
    </main>
  );
}
