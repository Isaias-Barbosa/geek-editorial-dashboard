import type {
  ArtDocument,
  AutomationConfig,
  ComparisonResult,
  ContentFormat,
  EditorialPreset,
  EditorialProfile,
  ContentItem,
  ContentStatus,
  HealthStatus,
  InstagramConnection,
  InstagramStatus,
  MaintenanceStatus,
  NewsSource,
  ProductionFields,
  RadarItem,
  Settings,
  Stats,
  StudioResult,
} from './types';

type ApiContentItem = {
  id: string;
  title: string;
  contentType: 'carousel' | 'reel' | 'news' | 'comparison' | 'art';
  status: 'draft' | 'review' | 'approved' | 'scheduled' | 'published' | 'failed';
  brief: string;
  headline: string | null;
  caption: string | null;
  hashtags: string | null;
  script: string | null;
  artPrompt: string | null;
  artDocument: ArtDocument | null;
  imageUrl: string | null;
  imageUrls: string[] | null;
  videoUrl: string | null;
  autoPublish: boolean;
  scheduledAt: string | null;
  publishedAt: string | null;
  publishError: string | null;
  generationProvider: string | null;
  sourceCount: number;
  sources: Array<{ title: string; url: string; sourceName: string }> | null;
};

const formats: Record<ApiContentItem['contentType'], ContentFormat> = {
  carousel: 'Carrossel',
  reel: 'Reel',
  news: 'Notícia',
  comparison: 'Comparativo',
  art: 'Arte',
};

const statuses: Record<ApiContentItem['status'], ContentStatus> = {
  draft: 'Rascunho',
  review: 'Em revisão',
  approved: 'Aprovado',
  scheduled: 'Agendado',
  published: 'Publicado',
  failed: 'Falhou',
};

const apiStatus: Record<ContentStatus, ApiContentItem['status']> = {
  Rascunho: 'draft',
  'Em revisão': 'review',
  Aprovado: 'approved',
  Agendado: 'scheduled',
  Publicado: 'published',
  Falhou: 'failed',
};

function checklistFor(status: ContentStatus): string[] {
  if (status === 'Rascunho') return ['Definir tema e público', 'Registrar fontes', 'Criar briefing visual'];
  if (status === 'Em revisão') return ['Confirmar fontes', 'Checar direitos de mídia', 'Revisar legenda'];
  if (status === 'Aprovado') return ['Briefing aprovado', 'Assets registrados', 'Pronto para agendar'];
  if (status === 'Publicado') return ['Publicado no Instagram', 'Métricas sendo acompanhadas', 'Responder comentários'];
  if (status === 'Falhou') return ['Revisar erro de publicação', 'Conferir mídia e legenda', 'Tentar novamente'];
  return ['Data registrada', 'Assets aprovados', 'Publicação automática ou manual'];
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

export function toContentItem(item: ApiContentItem): ContentItem {
  const status = statuses[item.status];
  return {
    id: item.id,
    title: item.title,
    format: formats[item.contentType],
    status,
    scheduledAt: item.scheduledAt ? formatDateTime(item.scheduledAt) : undefined,
    scheduledAtIso: item.scheduledAt ?? undefined,
    publishedAt: item.publishedAt ? formatDateTime(item.publishedAt) : undefined,
    publishedAtIso: item.publishedAt ?? undefined,
    sourceCount: Number(item.sourceCount),
    risk: item.contentType === 'news' ? 'médio' : 'baixo',
    description: item.brief,
    checklist: checklistFor(status),
    headline: item.headline ?? undefined,
    caption: item.caption ?? undefined,
    hashtags: item.hashtags ?? undefined,
    script: item.script ?? undefined,
    artPrompt: item.artPrompt ?? undefined,
    artDocument: item.artDocument ?? undefined,
    imageUrl: item.imageUrl ?? undefined,
    imageUrls: Array.isArray(item.imageUrls)
      ? item.imageUrls.filter(Boolean)
      : item.imageUrl
        ? [item.imageUrl]
        : [],
    videoUrl: item.videoUrl ?? undefined,
    autoPublish: Boolean(item.autoPublish),
    publishError: item.publishError ?? undefined,
    generationProvider: item.generationProvider ?? undefined,
    sources: item.sources ?? [],
  };
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const text = await response.text();
  let payload: (T & { error?: string; code?: string }) | null = null;
  try {
    payload = text ? JSON.parse(text) as T & { error?: string; code?: string } : null;
  } catch {
    throw new Error('O servidor da API não respondeu (veio HTML em vez de JSON). Use npm run dev, npm run preview com a API ligada, ou abra a URL do Render.');
  }
  if (!response.ok) {
    const error = new Error(payload?.error ?? 'Não foi possível concluir a operação.') as Error & { code?: string };
    error.code = payload?.code;
    throw error;
  }
  return payload as T;
}

export async function loadContent() {
  const payload = await request<{ items: ApiContentItem[] }>('/api/content');
  return payload.items.map(toContentItem);
}

export async function loadSources() {
  return request<{ sources: NewsSource[]; categories: Record<string, string>; categoryOrder?: string[] }>('/api/sources');
}

export async function loadEditorial() {
  return request<{ profile: EditorialProfile; presets: EditorialPreset[] }>('/api/editorial');
}

export async function saveEditorial(input: {
  niche?: string;
  brandName?: string;
  handle?: string;
  country?: string;
  topics?: string | string[];
  customKeywords?: string | string[];
  customExcludeKeywords?: string | string[];
  customFeeds?: Array<{ name?: string; url: string; category?: string }>;
}) {
  const payload = await request<{ profile: EditorialProfile }>('/api/editorial', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return payload.profile;
}

export async function loadRadar(params: { category?: string; source?: string; unused?: boolean; includeAll?: boolean; limit?: number } = {}) {
  const query = new URLSearchParams();
  if (params.category) query.set('category', params.category);
  if (params.source) query.set('source', params.source);
  if (params.unused) query.set('unused', '1');
  if (params.includeAll) query.set('includeAll', '1');
  query.set('limit', String(params.limit ?? 60));
  const payload = await request<{ items: RadarItem[] }>(`/api/radar?${query.toString()}`);
  return payload.items;
}

export async function syncAllSources() {
  return request<{
    results: Array<{ sourceId: string; sourceName?: string; ok?: boolean; inserted?: number; error?: string }>;
    totals: { sources: number; ok: number; failed: number; inserted: number };
  }>('/api/sources/sync-all', { method: 'POST' });
}

export async function syncSource(sourceId: string) {
  return request<{ sourceId: string; sourceName?: string; ok?: boolean; received?: number; inserted?: number; error?: string }>(
    `/api/sources/${sourceId}/sync`,
    { method: 'POST' },
  );
}

export type CreateContentInput = {
  title?: string;
  brief?: string;
  contentType?: ApiContentItem['contentType'];
  sourceUrl?: string;
  sourceItemId?: string;
  headline?: string;
  caption?: string;
  hashtags?: string;
  script?: string;
  artPrompt?: string;
  artDocument?: ArtDocument;
  imageUrls?: string[];
  videoUrl?: string;
  generationProvider?: string;
  scheduledAt?: string;
  autoPublish?: boolean;
};

export async function createContent(input: CreateContentInput = {}) {
  const payload = await request<{ item: ApiContentItem }>('/api/content', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: input.title ?? 'Nova pauta sem título',
      contentType: input.contentType ?? 'carousel',
      brief: input.brief ?? 'Adicione seu ângulo editorial, fontes e briefing visual antes de enviar para revisão.',
      sourceUrl: input.sourceUrl,
      sourceItemId: input.sourceItemId,
      headline: input.headline,
      caption: input.caption,
      hashtags: input.hashtags,
      script: input.script,
      artPrompt: input.artPrompt,
      artDocument: input.artDocument,
      imageUrls: input.imageUrls,
      videoUrl: input.videoUrl,
      generationProvider: input.generationProvider,
      scheduledAt: input.scheduledAt,
      autoPublish: input.autoPublish,
    }),
  });
  return toContentItem(payload.item);
}

export async function createFromRadar(sourceItemId: string) {
  const payload = await request<{ item: ApiContentItem }>(`/api/radar/${sourceItemId}/content`, { method: 'POST' });
  return toContentItem(payload.item);
}

export async function ignoreRadarItem(sourceItemId: string) {
  await request<{ ok: boolean }>(`/api/radar/${sourceItemId}/ignore`, { method: 'POST' });
}

export async function updateContentDetails(id: string, fields: ProductionFields) {
  const payload = await request<{ item: ApiContentItem }>(`/api/content/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(fields),
  });
  return toContentItem(payload.item);
}

export async function updateContentStatus(id: string, status: ContentStatus, scheduledAt: string | null = null, autoPublish: boolean | null = null) {
  const payload = await request<{ item: ApiContentItem }>(`/api/content/${id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: apiStatus[status], scheduledAt, autoPublish }),
  });
  return toContentItem(payload.item);
}

export async function scheduleContent(id: string, scheduledAt: string, autoPublish: boolean) {
  const payload = await request<{ item: ApiContentItem }>(`/api/content/${id}/schedule`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scheduledAt, autoPublish }),
  });
  return toContentItem(payload.item);
}

export async function generateStudio(id: string) {
  const payload = await request<{ generated: StudioResult }>(`/api/content/${id}/generate`, { method: 'POST' });
  return payload.generated;
}

export async function publishContent(id: string) {
  return request<{ item: ApiContentItem; instagram: { mediaId: string | null } }>(`/api/content/${id}/publish`, {
    method: 'POST',
  });
}

export async function deleteContent(id: string) {
  return request<{ ok: boolean; removed: number }>(`/api/content/${id}`, {
    method: 'DELETE',
  });
}

export async function deleteUnpublishedContent() {
  return request<{ removed: number }>('/api/content/unpublished', {
    method: 'DELETE',
  });
}

export async function loadStats() {
  const payload = await request<{ stats: Stats }>('/api/stats');
  return payload.stats;
}

export async function loadInstagramStatus() {
  const payload = await request<{ instagram: InstagramStatus }>('/api/instagram');
  return payload.instagram;
}

export async function verifyInstagram() {
  const payload = await request<{ connection: InstagramConnection }>('/api/instagram/verify');
  return payload.connection;
}

export async function loadSettings() {
  const payload = await request<{ settings: Settings }>('/api/settings');
  return payload.settings;
}

export async function saveSettings(input: {
  instagramUserId: string;
  instagramAccessToken?: string;
  instagramGraphVersion: string;
}) {
  const payload = await request<{ settings: Settings }>('/api/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return payload.settings;
}

export async function generateAiContent(input: {
  topic: string;
  angle?: string;
  contentType?: ApiContentItem['contentType'];
}) {
  const payload = await request<{ generated: StudioResult; contentType: ApiContentItem['contentType'] }>('/api/ai/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return payload;
}

export async function loadHealth() {
  return request<HealthStatus>('/api/health');
}

export async function loadMaintenance() {
  const payload = await request<{ maintenance: MaintenanceStatus }>('/api/maintenance');
  return payload.maintenance;
}

export async function runMaintenanceCleanup() {
  const payload = await request<{ result: import('./types').MaintenanceSummary }>('/api/maintenance/cleanup', {
    method: 'POST',
  });
  return payload.result;
}

export type UploadedMedia = {
  id: string;
  filename: string | null;
  mimeType: string;
  byteSize: number;
  path: string;
  url: string;
  storage: 'r2' | 'supabase' | 'db' | string;
  publicUrl?: string | null;
  publishable: boolean;
};

export async function uploadMedia(file: File) {
  const payload = await request<{ media: UploadedMedia }>('/api/media', {
    method: 'POST',
    headers: {
      'Content-Type': file.type || 'application/octet-stream',
      'X-File-Name': encodeURIComponent(file.name),
    },
    body: file,
  });
  return payload.media;
}

export async function generateCuriosity(input: { category?: string; topic?: string }) {
  const payload = await request<{ curiosity: import('./types').CuriosityResult }>('/api/curiosity', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return payload.curiosity;
}

export async function generateComparison(input: { category?: string; left: string; right: string }) {
  const payload = await request<{ comparison: ComparisonResult }>('/api/comparison', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return payload.comparison;
}

export async function loadAutomation() {
  const payload = await request<{ automation: AutomationConfig }>('/api/automation');
  return payload.automation;
}

export async function saveAutomation(input: { enabled?: boolean; limit?: number; withAi?: boolean }) {
  const payload = await request<{ automation: AutomationConfig }>('/api/automation', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return payload.automation;
}

export async function generateRadarDrafts(input: { limit?: number; withAi?: boolean } = {}) {
  return request<{
    created: ApiContentItem[];
    errors: Array<{ title: string; message: string }>;
    candidates: number;
  }>('/api/automation/radar-drafts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
}
