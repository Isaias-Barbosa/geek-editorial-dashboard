import { useEffect, useState } from 'react';
import { verifyInstagram } from '../api';
import { useEditorial } from '../editorial';
import type { EditorialSaveInput } from '../editorial';
import type { AutomationConfig, EditorialPreset, HealthStatus, InstagramConnection, InstagramStatus, Settings } from '../types';

type SettingsViewProps = {
  settings: Settings | null;
  instagram: InstagramStatus | null;
  health: HealthStatus | null;
  automation: AutomationConfig | null;
  generatingDrafts: boolean;
  onSave: (input: { instagramUserId: string; instagramAccessToken?: string; instagramGraphVersion: string }) => Promise<Settings>;
  onSaveAutomation: (input: { enabled?: boolean; limit?: number; withAi?: boolean }) => Promise<void>;
  onGenerateDrafts: () => Promise<void>;
  onRefresh: () => Promise<void>;
  onSaveEditorial: (input: EditorialSaveInput) => Promise<void>;
};

const staticSteps = [
  {
    step: '02',
    title: 'Criação manual ou com IA',
    text: 'Monte posts em lote na página de publicações manuais ou peça um rascunho completo para a IA na página de criação.',
  },
  {
    step: '03',
    title: 'Revisão humana',
    text: 'Cada pauta passa por rascunho, revisão e aprovação. A publicação automática só acontece se você marcar essa opção.',
  },
  {
    step: '04',
    title: 'Agenda e publicação',
    text: 'O painel publica imagem única, carrossel com até 10 imagens ou Reel pela Graph API do Instagram, no horário escolhido.',
  },
];

const checklist = [
  'Conta do Instagram profissional (comercial ou de criador).',
  'Página do Facebook vinculada à conta do Instagram.',
  'App criado no Meta for Developers com o produto Instagram Graph API.',
  'Token de acesso de longa duração com permissões de conteúdo e publicação.',
  'ID da conta do Instagram no formato numérico.',
  'Servidor público em HTTPS para a Meta baixar imagens e vídeos.',
];

function sourceLabel(source?: string) {
  if (source === 'database') return 'salvo no painel';
  if (source === 'environment') return 'variável de ambiente';
  return 'não configurado';
}

export function SettingsView({ settings, instagram, health, automation, generatingDrafts, onSave, onSaveAutomation, onGenerateDrafts, onRefresh, onSaveEditorial }: SettingsViewProps) {
  const { profile, presets } = useEditorial();
  const [userId, setUserId] = useState(settings?.instagramUserId ?? '');
  const [accessToken, setAccessToken] = useState('');
  const [graphVersion, setGraphVersion] = useState(settings?.instagramGraphVersion ?? 'v23.0');
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [testing, setTesting] = useState(false);
  const [connection, setConnection] = useState<InstagramConnection | null>(null);
  const [message, setMessage] = useState('Configure a conta que vai publicar. O token nunca volta em claro para o navegador.');

  const [niche, setNiche] = useState(profile.niche);
  const [brandName, setBrandName] = useState(profile.form.brandName);
  const [handle, setHandle] = useState(profile.form.handle);
  const [country, setCountry] = useState(profile.form.country);
  const [topics, setTopics] = useState(profile.form.topics);
  const [customKeywords, setCustomKeywords] = useState(profile.form.customKeywords);
  const [customExcludeKeywords, setCustomExcludeKeywords] = useState(profile.form.customExcludeKeywords);
  const [customFeedsText, setCustomFeedsText] = useState(profile.form.customFeeds.map((feed) => `${feed.name} | ${feed.url}`).join('\n'));
  const [savingEditorial, setSavingEditorial] = useState(false);
  const [editorialMessage, setEditorialMessage] = useState('Escolha o nicho da página. O radar, as categorias e a IA passam a seguir essa identidade.');

  useEffect(() => {
    if (!settings) return;
    setUserId(settings.instagramUserId);
    setGraphVersion(settings.instagramGraphVersion);
  }, [settings]);

  useEffect(() => {
    setNiche(profile.niche);
    setBrandName(profile.form.brandName);
    setHandle(profile.form.handle);
    setCountry(profile.form.country);
    setTopics(profile.form.topics);
    setCustomKeywords(profile.form.customKeywords);
    setCustomExcludeKeywords(profile.form.customExcludeKeywords);
    setCustomFeedsText(profile.form.customFeeds.map((feed) => `${feed.name} | ${feed.url}`).join('\n'));
  }, [profile]);

  async function handleSave() {
    setSaving(true);
    setMessage('Salvando configurações…');
    try {
      await onSave({
        instagramUserId: userId.trim(),
        instagramGraphVersion: graphVersion.trim() || 'v23.0',
        ...(accessToken.trim() ? { instagramAccessToken: accessToken.trim() } : {}),
      });
      setAccessToken('');
      setMessage('Configurações salvas. O status da conexão foi atualizado.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível salvar as configurações.');
    } finally {
      setSaving(false);
    }
  }

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await onRefresh();
      setMessage('Status atualizado.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível atualizar o status.');
    } finally {
      setRefreshing(false);
    }
  }

  async function handleTest() {
    setTesting(true);
    setMessage('Falando com a Graph API…');
    try {
      const result = await verifyInstagram();
      setConnection(result);
      setMessage(result.ok
        ? `Conexão validada com @${result.username ?? result.userId}.`
        : result.error ?? 'A Meta recusou a verificação.');
    } catch (error) {
      setConnection(null);
      setMessage(error instanceof Error ? error.message : 'Não foi possível testar a conexão.');
    } finally {
      setTesting(false);
    }
  }

  async function handleSaveEditorial() {
    setSavingEditorial(true);
    setEditorialMessage('Salvando perfil editorial e preparando as fontes do nicho…');
    try {
      const customFeeds = customFeedsText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [name, ...rest] = line.includes('|') ? line.split('|') : [line, line];
          return { name: name.trim(), url: rest.join('|').trim() };
        })
        .filter((item) => item.url);
      await onSaveEditorial({
        niche,
        brandName,
        handle,
        country,
        topics,
        customKeywords,
        customExcludeKeywords,
        customFeeds,
      });
      setEditorialMessage('Perfil editorial salvo. O painel foi adaptado para o novo nicho.');
    } catch (error) {
      setEditorialMessage(error instanceof Error ? error.message : 'Não foi possível salvar o perfil editorial.');
    } finally {
      setSavingEditorial(false);
    }
  }

  const configured = settings?.instagramConfigured ?? instagram?.configured ?? false;
  const mediaOrigin = settings?.publicOrigin ?? health?.media.publicOrigin ?? null;
  const systemSteps = [
    { step: '01', title: 'Radar de fontes', text: profile.settingsStep },
    ...staticSteps,
  ];

  return (
    <section className="settings-view">
      <header className="settings-heading">
        <div>
          <p className="eyebrow">CONFIGURAÇÕES &amp; VENDA</p>
          <h2>Conecte o Instagram e entenda o sistema</h2>
          <p>
            Esta página reúne o que o comprador precisa para colocar o painel no ar. As credenciais ficam no
            servidor, nunca no navegador.
          </p>
        </div>
        <div className={`settings-status ${configured ? 'connected' : ''}`}>
          <span>{configured ? '✓' : '!'}</span>
          <div>
            <strong>{configured ? 'Instagram pronto' : 'Instagram pendente'}</strong>
            <small>{configured ? `Graph API ${settings?.instagramGraphVersion ?? instagram?.graphVersion ?? 'v23.0'}` : 'Preencha o ID e o token abaixo'}</small>
          </div>
        </div>
      </header>

      <div className="settings-layout">
        <div className="settings-form-card">
          <div className="manual-card-heading">
            <div>
              <p className="eyebrow">PERFIL EDITORIAL</p>
              <h3>Identidade e nicho da página</h3>
            </div>
            <span className="manual-step">white-label</span>
          </div>

          <div className="preset-grid" aria-label="Tipos de página">
            {presets.map((preset) => (
              <button
                className={niche === preset.id ? 'preset-card active' : 'preset-card'}
                key={preset.id}
                onClick={() => setNiche(preset.id)}
                type="button"
              >
                <strong>{preset.emoji} {preset.label}</strong>
                <small>{preset.description}</small>
              </button>
            ))}
          </div>

          <div className="form-grid two">
            <label className="field">
              <span>Nome da página</span>
              <input onChange={(event) => setBrandName(event.target.value)} placeholder="Ex.: Clube dos Gatos" value={brandName} />
            </label>
            <label className="field">
              <span>@handle do Instagram</span>
              <input onChange={(event) => setHandle(event.target.value)} placeholder="Ex.: clubedosgatos" value={handle} />
            </label>
          </div>

          <label className="field">
            <span>País / idioma principal</span>
            <input onChange={(event) => setCountry(event.target.value)} placeholder="Brasil" value={country} />
          </label>

          <label className="field">
            <span>Tópicos do radar (separados por vírgula)</span>
            <textarea onChange={(event) => setTopics(event.target.value)} placeholder="Ex.: gatos, adoção de gatos, saúde felina" rows={2} value={topics} />
            <small>Usados para buscas no Google News e para adaptar a IA ao seu nicho.</small>
          </label>

          <label className="field">
            <span>Palavras-chave extras (opcional)</span>
            <input onChange={(event) => setCustomKeywords(event.target.value)} placeholder="Ex.: persa, siamês, ração, veterinário" value={customKeywords} />
          </label>

          <label className="field">
            <span>Palavras para excluir do radar (opcional)</span>
            <input onChange={(event) => setCustomExcludeKeywords(event.target.value)} placeholder="Ex.: cachorro, política, futebol" value={customExcludeKeywords} />
          </label>

          <label className="field">
            <span>Feeds RSS personalizados (um por linha: Nome | URL)</span>
            <textarea onChange={(event) => setCustomFeedsText(event.target.value)} placeholder={'Meu blog | https://exemplo.com/feed/'} rows={4} value={customFeedsText} />
            <small>No modo personalizado, esses feeds viram as fontes do radar. Em outros modos, complementam os tópicos.</small>
          </label>

          <p className="settings-message" role="status">{editorialMessage}</p>

          <button className="primary-button full-width" disabled={savingEditorial} onClick={handleSaveEditorial} type="button">
            {savingEditorial ? 'Salvando perfil…' : 'Salvar perfil editorial'}
          </button>

          <div className="settings-divider" aria-hidden="true" />

          <div className="manual-card-heading">
            <div>
              <p className="eyebrow">CONTA DE PUBLICAÇÃO</p>
              <h3>Dados do Instagram</h3>
            </div>
            <div className="settings-heading-actions">
              <button className="text-button" disabled={testing} onClick={handleTest} type="button">
                {testing ? 'Testando…' : 'Testar conexão'}
              </button>
              <button className="text-button" disabled={refreshing} onClick={handleRefresh} type="button">
                {refreshing ? 'Atualizando…' : 'Atualizar status'}
              </button>
            </div>
          </div>

          <label className="field">
            <span>ID da conta do Instagram</span>
            <input onChange={(event) => setUserId(event.target.value)} placeholder="Ex.: 17841400000000000" value={userId} />
            <small>Somente números. Fonte atual: {sourceLabel(settings?.instagramUserIdSource)}.</small>
          </label>

          <label className="field">
            <span>Token de acesso</span>
            <input
              autoComplete="off"
              onChange={(event) => setAccessToken(event.target.value)}
              placeholder={settings?.instagramAccessTokenMasked || 'Cole o token de longa duração'}
              type="password"
              value={accessToken}
            />
            <small>
              {settings?.instagramAccessTokenMasked
                ? `Token já salvo (${sourceLabel(settings.instagramTokenSource)}). Deixe em branco para manter o atual.`
                : 'O token fica salvo apenas no banco do painel e é usado somente pelo servidor. Ele nunca volta em claro para o navegador.'}
            </small>
          </label>

          <label className="field">
            <span>Versão da Graph API</span>
            <input onChange={(event) => setGraphVersion(event.target.value)} placeholder="v23.0" value={graphVersion} />
            <small>Use a versão indicada no painel do Meta for Developers. Exemplo: v23.0.</small>
          </label>

          <div className="settings-source-grid">
            <div>
              <span>ID</span>
              <strong>{sourceLabel(settings?.instagramUserIdSource)}</strong>
            </div>
            <div>
              <span>Token</span>
              <strong>{sourceLabel(settings?.instagramTokenSource)}</strong>
            </div>
            <div>
              <span>Mídia pública</span>
              <strong>{mediaOrigin ? 'pronta' : 'pendente'}</strong>
            </div>
          </div>

          {mediaOrigin ? <p className="field-hint">Origem pública: <code>{mediaOrigin}</code></p> : null}
          {!mediaOrigin ? (
            <p className="settings-warning">
              Configure a URL pública do servidor para a Meta conseguir baixar imagens e vídeos. No Render, ela é
              detectada automaticamente.
            </p>
          ) : null}

          <p className="settings-message" role="status">{message}</p>

          <button className="primary-button full-width" disabled={saving} onClick={handleSave} type="button">
            {saving ? 'Salvando…' : 'Salvar configurações'}
          </button>

          {connection ? (
            <div className={`settings-connection ${connection.ok ? 'connected' : 'disconnected'}`}>
              <div className="settings-connection-heading">
                <strong>{connection.ok ? 'Conexão validada na Meta' : 'A Meta recusou a conexão'}</strong>
                <small>{new Date(connection.checkedAt).toLocaleString('pt-BR')}</small>
              </div>
              {connection.ok ? (
                <ul>
                  <li><span>Conta</span><strong>@{connection.username ?? connection.userId}</strong></li>
                  <li><span>Tipo</span><strong>{connection.accountType ?? 'não informado'}</strong></li>
                  <li><span>Publicações</span><strong>{connection.mediaCount ?? 0}</strong></li>
                  {connection.publishing ? (
                    <li><span>Cota 24 h</span><strong>{connection.publishing.used}/{connection.publishing.quota || 50}</strong></li>
                  ) : null}
                </ul>
              ) : (
                <>
                  <p>{connection.error}</p>
                  {connection.hints.length ? (
                    <ul className="settings-connection-hints">
                      {connection.hints.map((hint) => <li key={hint}>{hint}</li>)}
                    </ul>
                  ) : null}
                </>
              )}
            </div>
          ) : null}

          <p className="settings-security">
            <strong>Segurança:</strong> o GET de configurações devolve apenas o token mascarado. As chamadas de
            publicação usam o token no servidor e nunca o expõem ao navegador.
          </p>
        </div>

        <aside className="settings-side">
          <div className="settings-side-card">
            <p className="eyebrow">STATUS TÉCNICO</p>
            <ul className="settings-status-list">
              <li><span>Banco de dados</span><strong className={health?.databaseConfigured ? 'connected' : 'disconnected'}>{health?.databaseConfigured ? 'conectado' : 'pendente'}</strong></li>
              <li><span>Instagram</span><strong className={configured ? 'connected' : 'disconnected'}>{configured ? 'conectado' : 'pendente'}</strong></li>
              <li><span>Armazenamento de vídeo</span><strong>{health?.media.storage === 'r2' ? 'Cloudflare R2' : health?.media.storage === 'supabase' ? 'Supabase' : 'Neon'}</strong></li>
              <li><span>Limite de imagem</span><strong>{health?.media.imageMaxUploadMb ?? 8} MB</strong></li>
              <li><span>Limite de vídeo</span><strong>{health?.media.videoMaxUploadMb ?? 20} MB</strong></li>
              <li><span>Limpeza automática</span><strong className={health?.maintenance.enabled ? 'connected' : ''}>{health?.maintenance.enabled ? `${health.maintenance.afterHours}h após publicar` : 'desligada'}</strong></li>
            </ul>
          </div>

          <div className="settings-side-card automation-card">
            <p className="eyebrow">AUTOMAÇÃO DE CRIAÇÃO</p>
            <h3>Rascunhos do radar</h3>
            <p className="automation-copy">
              Transforma as melhores manchetes do radar em rascunhos com IA, uma vez por dia. Nada é agendado
              nem publicado: você revisa e aprova cada pauta.
            </p>
            <label className="toggle-row compact-toggle">
              <input
                checked={automation?.enabled ?? false}
                disabled={!automation}
                onChange={(event) => { void onSaveAutomation({ enabled: event.target.checked }); }}
                type="checkbox"
              />
              <span>
                <strong>Criar rascunhos automaticamente</strong>
                <small>{automation?.enabled ? 'Ativo · 1 execução por dia' : 'Desligado'}</small>
              </span>
            </label>
            <div className="automation-controls">
              <label className="field">
                <span>Rascunhos por dia</span>
                <select
                  onChange={(event) => { void onSaveAutomation({ limit: Number(event.target.value) }); }}
                  value={automation?.limit ?? 2}
                >
                  {[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
              </label>
              <label className="toggle-row compact-toggle">
                <input
                  checked={automation?.withAi ?? true}
                  disabled={!automation}
                  onChange={(event) => { void onSaveAutomation({ withAi: event.target.checked }); }}
                  type="checkbox"
                />
                <span><strong>Preencher com IA</strong><small>Manchete, legenda e prompt</small></span>
              </label>
            </div>
            <button className="secondary-button full-width" disabled={generatingDrafts} onClick={() => { void onGenerateDrafts(); }} type="button">
              {generatingDrafts ? 'Criando rascunhos…' : 'Gerar agora'}
            </button>
            {automation?.lastSummary ? (
              <p className="field-hint">
                Última execução: {automation.lastSummary.created} rascunho(s) criado(s)
                {automation.lastSummary.errors ? ` · ${automation.lastSummary.errors} erro(s)` : ''}.
              </p>
            ) : null}
          </div>

          <div className="settings-side-card">
            <p className="eyebrow">O QUE ESTÁ INCLUÍDO</p>
            <ul className="settings-included">
              <li><span>✓</span>Radar de notícias e fontes oficiais</li>
              <li><span>✓</span>Publicações manuais em lote</li>
              <li><span>✓</span>Criação de conteúdo com IA</li>
              <li><span>✓</span>Carrossel com até 10 imagens</li>
              <li><span>✓</span>Agenda e publicação automática opcional</li>
              <li><span>✓</span>Estúdio de copy, roteiro e arte</li>
              <li><span>✓</span>Preview do post no celular</li>
              <li><span>✓</span>Sugestão de horário pelo histórico</li>
              <li><span>✓</span>Rascunhos automáticos do radar</li>
              <li><span>✓</span>Calendário, métricas e manutenção</li>
            </ul>
          </div>
        </aside>
      </div>

      <section className="settings-how">
        <div className="section-heading">
          <div>
            <p className="eyebrow">COMO FUNCIONA</p>
            <h2>O caminho de uma publicação</h2>
          </div>
          <span className="settings-how-note">Da fonte ao Instagram, com revisão humana no meio.</span>
        </div>
        <div className="settings-steps">
          {systemSteps.map((step) => (
            <article key={step.step}>
              <span>{step.step}</span>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="settings-guide">
        <div>
          <p className="eyebrow">PARA COLOCAR NO AR</p>
          <h2>Checklist de conexão</h2>
          <p className="settings-guide-copy">
            O comprador precisa de uma conta profissional, um app da Meta e um token de longa duração. O restante
            é configurado no servidor e no painel.
          </p>
        </div>
        <ol>
          {checklist.map((item) => <li key={item}>{item}</li>)}
        </ol>
      </section>

      <section className="settings-support">
        <div>
          <p className="eyebrow">SUPORTE</p>
          <h3>Precisa de ajuda para conectar?</h3>
          <p>Revise primeiro o checklist acima. Se o token expirar, gere outro no Meta for Developers e salve novamente aqui.</p>
        </div>
        <a className="primary-button" href="https://developers.facebook.com/docs/instagram-platform" rel="noreferrer" target="_blank">
          Abrir documentação da Meta
        </a>
      </section>
    </section>
  );
}
