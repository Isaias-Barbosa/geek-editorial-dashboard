import type { HealthStatus, InstagramStatus, MaintenanceStatus, Stats } from '../types';

type StatsViewProps = {
  stats: Stats | null;
  instagram: InstagramStatus | null;
  health: HealthStatus | null;
  maintenance: MaintenanceStatus | null;
  cleaning: boolean;
  onCleanup: () => Promise<void>;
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

function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value >= 10 || unit === 0 ? 0 : 1)} ${units[unit]}`;
}

function formatWhen(value?: string | null) {
  if (!value) return 'nunca';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'nunca';
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(date);
}

export function StatsView({ stats, instagram, health, maintenance, cleaning, onCleanup }: StatsViewProps) {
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

        <article className="stats-panel maintenance-panel">
          <div className="stats-panel-heading">
            <h3>Armazenamento e limpeza</h3>
            <span className={maintenance?.r2Configured || maintenance?.supabaseConfigured ? 'connected' : 'disconnected'}>
              {maintenance?.r2Configured ? 'R2 ativo' : maintenance?.supabaseConfigured ? 'Supabase ativo' : 'Neon'}
            </span>
          </div>
          {maintenance ? (
            <>
              <div className="maintenance-cards">
                <div>
                  <span>Vídeos fora do Neon</span>
                  <strong>{formatBytes(maintenance.media.r2Bytes + maintenance.media.supabaseBytes)}</strong>
                  <small>{maintenance.media.r2Count + maintenance.media.supabaseCount} arquivo(s)</small>
                </div>
                <div>
                  <span>Imagens no Neon</span>
                  <strong>{formatBytes(maintenance.media.dbBytes)}</strong>
                  <small>{maintenance.media.dbCount} arquivo(s)</small>
                </div>
                <div>
                  <span>Aguardando limpeza</span>
                  <strong>{maintenance.media.pendingPublishedVideos}</strong>
                  <small>vídeo(s) publicado(s)</small>
                </div>
              </div>
              <p>
                A limpeza automática roda uma vez por dia. Remove vídeos de pautas publicadas há mais de {maintenance.afterHours}h
                {' '}e mídias sem uso há mais de {maintenance.orphanDays} dias.
              </p>
              <p className="muted">
                Última execução: {formatWhen(maintenance.lastRunAt)}
                {maintenance.lastSummary
                  ? ` · ${maintenance.lastSummary.videosRemoved} vídeo(s), ${maintenance.lastSummary.orphansRemoved} órfão(s), ${maintenance.lastSummary.failures} falha(s)`
                  : ''}
              </p>
              <button className="secondary-button" disabled={cleaning || !maintenance.enabled} onClick={() => { void onCleanup(); }} type="button">
                {cleaning ? 'Limpando…' : 'Verificar e limpar agora'}
              </button>
              {!maintenance.enabled ? <p className="muted">Limpeza desativada por MEDIA_CLEANUP_ENABLED=false.</p> : null}
            </>
          ) : (
            <p className="empty-state">Carregando status de armazenamento…</p>
          )}
          <p className="muted">
            Limite atual: {health?.media.videoMaxUploadMb ?? health?.media.maxUploadMb ?? 20} MB por vídeo e{' '}
            {health?.media.imageMaxUploadMb ?? 8} MB por imagem. Uploads de vídeo vão para o Supabase ou R2 quando configurado;
            imagens continuam no Neon.
          </p>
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
