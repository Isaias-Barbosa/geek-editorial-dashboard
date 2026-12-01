import type { InstagramStatus, Stats } from '../types';

type StatsViewProps = {
  stats: Stats | null;
  instagram: InstagramStatus | null;
};

const formatLabels: Record<string, string> = {
  carousel: 'Carrossel',
  reel: 'Reel',
  news: 'Notícia',
  comparison: 'Comparativo',
  art: 'Arte',
};

const categoryLabels: Record<string, string> = {
  anime: 'Anime e mangá',
  games: 'Games',
  cinema: 'Cinema e séries',
  comics: 'Quadrinhos',
  tech: 'Tecnologia',
  geek: 'Cultura pop',
  official: 'Fontes primárias',
};

export function StatsView({ stats, instagram }: StatsViewProps) {
  if (!stats) return <p className="empty-state">Carregando métricas…</p>;

  const totalByFormat = stats.byFormat.reduce((total, row) => total + row.count, 0) || 1;
  const totalByCategory = stats.byCategory.reduce((total, row) => total + row.count, 0) || 1;

  return (
    <section className="stats-view" aria-label="Métricas de produção">
      <header className="section-heading">
        <div>
          <p className="eyebrow">MÉTRICAS DE PRODUÇÃO</p>
          <h2>O que a página já construiu</h2>
        </div>
        <span className="stats-note">Números internos do painel, não do Instagram</span>
      </header>

      <div className="stats-cards">
        <article><p>Publicados</p><strong>{stats.published}</strong><small>saíram pelo painel</small></article>
        <article><p>Agendados</p><strong>{stats.scheduled}</strong><small>na fila de saída</small></article>
        <article><p>Em produção</p><strong>{stats.inProgress}</strong><small>rascunho + revisão</small></article>
        <article><p>Radar</p><strong>{stats.radarNew}</strong><small>novas manchetes em 24h</small></article>
      </div>

      <div className="stats-grid">
        <article className="stats-panel">
          <div className="stats-panel-heading"><h3>Produção por formato</h3><span>{stats.totalContent} pautas</span></div>
          {stats.byFormat.length === 0 ? <p className="empty-state">Crie a primeira pauta para ver a distribuição.</p> : (
            <ul className="bar-list">
              {stats.byFormat.map((row) => (
                <li key={row.format}>
                  <span>{formatLabels[row.format] ?? row.format}</span>
                  <div><i style={{ width: `${Math.max(6, (row.count / totalByFormat) * 100)}%` }} /></div>
                  <strong>{row.count}</strong>
                </li>
              ))}
            </ul>
          )}
        </article>

        <article className="stats-panel">
          <div className="stats-panel-heading"><h3>Pautas por categoria</h3><span>{stats.byCategory.length} categorias</span></div>
          {stats.byCategory.length === 0 ? <p className="empty-state">As categorias aparecem quando uma pauta é vinculada a uma manchete do radar.</p> : (
            <ul className="bar-list">
              {stats.byCategory.map((row) => (
                <li key={row.category ?? 'sem-categoria'}>
                  <span>{categoryLabels[row.category ?? ''] ?? row.category ?? 'Sem categoria'}</span>
                  <div><i style={{ width: `${Math.max(6, (row.count / totalByCategory) * 100)}%` }} /></div>
                  <strong>{row.count}</strong>
                </li>
              ))}
            </ul>
          )}
        </article>

        <article className="stats-panel instagram-panel">
          <div className="stats-panel-heading"><h3>Conexão Instagram</h3><span className={instagram?.configured ? 'connected' : 'disconnected'}>{instagram?.configured ? 'Conectada' : 'Manual'}</span></div>
          {instagram?.configured ? (
            <p>Publicação automática ativa na Graph API {instagram.graphVersion}. Pautas agendadas com "publicar automaticamente" saem sozinhas quando chega o horário.</p>
          ) : (
            <>
              <p>O painel funciona em modo manual. Para publicar sozinho, configure no <code>.env</code>:</p>
              <ul className="env-list">
                <li><code>INSTAGRAM_USER_ID</code></li>
                <li><code>INSTAGRAM_ACCESS_TOKEN</code></li>
                <li><code>PUBLIC_MEDIA_BASE_URL</code></li>
              </ul>
              <p className="muted">A imagem precisa estar em uma URL pública HTTPS acessível pela Meta. Conta profissional do Instagram e permissões de conteúdo são obrigatórias.</p>
            </>
          )}
        </article>

        <article className="stats-panel">
          <div className="stats-panel-heading"><h3>Fontes ativas</h3><span>{stats.activeSources}</span></div>
          <p>{stats.radarTotal} manchetes já passaram pelo radar. A sincronização automática roda a cada 60 minutos enquanto o servidor estiver ligado.</p>
          <p className="muted">Novas fontes entram pelo catálogo em <code>server/sources.mjs</code>. Toda manchete é referência, nunca texto final.</p>
        </article>
      </div>
    </section>
  );
}
