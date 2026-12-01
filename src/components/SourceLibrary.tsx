import { useState } from 'react';
import { initialSources, type NewsSource } from '../sources';

type FeedItem = { title: string; url: string; publishedAt: string | null; summary: string };

type SourceLibraryProps = {
  onCreateFromFeed: (item: FeedItem) => void;
};

const roleLabel: Record<NewsSource['role'], string> = {
  primary: 'Fonte primária',
  editorial: 'Descoberta editorial',
  watch: 'Monitoramento',
};

export function SourceLibrary({ onCreateFromFeed }: SourceLibraryProps) {
  const [sources] = useState(initialSources);
  const [feedItems, setFeedItems] = useState<FeedItem[]>([]);
  const [selectedSource, setSelectedSource] = useState<string | null>(null);
  const [message, setMessage] = useState('Selecione uma fonte RSS para buscar até 12 manchetes recentes.');

  async function syncSource(source: NewsSource) {
    if (source.type !== 'rss') {
      setMessage('Esta fonte só entra manualmente: registre o link e confirme o contexto antes de criar a pauta.');
      return;
    }

    setSelectedSource(source.id);
    setMessage('Atualizando manchetes…');
    try {
      const response = await fetch(`/api/sources/${source.id}/sync`, { method: 'POST' });
      const body = await response.text();
      if (!body) throw new Error('A central de fontes não respondeu. Reinicie o painel com npm run dev e tente novamente.');
      let payload: { items?: FeedItem[]; error?: string };
      try {
        payload = JSON.parse(body) as { items?: FeedItem[]; error?: string };
      } catch {
        throw new Error('A central de fontes retornou uma resposta inválida. Reinicie o painel com npm run dev e tente novamente.');
      }
      if (!response.ok) throw new Error(payload.error ?? 'Falha ao atualizar fonte.');
      setFeedItems(payload.items ?? []);
      setMessage('Manchetes carregadas. Escolha uma e confirme a fonte primária antes de aprovar.');
    } catch (error) {
      setMessage(error instanceof TypeError ? 'Não foi possível alcançar a central de fontes. Confirme que npm run dev está em execução.' : error instanceof Error ? error.message : 'Falha ao atualizar fonte.');
    }
  }

  return (
    <section className="sources-view" aria-label="Central de fontes">
      <header className="sources-header"><div><p className="eyebrow">CENTRAL DE FONTES</p><h2>Notícia nasce como pauta, não como post</h2><p>Feeds descobrem tendências; a revisão humana confirma a informação e a licença.</p></div></header>
      <div className="sources-grid">
        <div className="source-list">
          {sources.map((source) => (
            <article className="source-row" key={source.id}>
              <div className="source-badge" aria-hidden="true">{source.type === 'rss' ? '⌁' : source.type === 'social' ? '𝕏' : '✓'}</div>
              <div className="source-copy"><div><strong>{source.name}</strong><span className={`source-status ${source.status}`}>{source.status === 'active' ? 'Ativa' : source.status === 'manual' ? 'Manual' : 'Configurar'}</span></div><small>{roleLabel[source.role]} · {source.language}</small><p>{source.note}</p></div>
              <button className="secondary-button source-action" onClick={() => syncSource(source)} type="button">{source.type === 'rss' ? 'Atualizar' : 'Ver regra'}</button>
            </article>
          ))}
        </div>
        <aside className="feed-preview"><p className="eyebrow">PRÉVIA DO FEED</p><p className="feed-message" aria-live="polite">{message}</p>
          {selectedSource && feedItems.length > 0 ? <ul className="feed-items">{feedItems.map((item) => <li key={item.url || item.title}><strong>{item.title}</strong><small>{item.publishedAt ? new Date(item.publishedAt).toLocaleDateString('pt-BR') : 'Sem data'}</small><button className="text-button create-from-feed" onClick={() => onCreateFromFeed(item)} type="button">Criar pauta</button></li>)}</ul> : null}
        </aside>
      </div>
    </section>
  );
}
