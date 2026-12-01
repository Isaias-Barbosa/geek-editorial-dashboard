import type { ContentFormat, ContentItem, ContentStatus } from './types';

type ApiContentItem = {
  id: string;
  title: string;
  contentType: 'carousel' | 'reel' | 'news' | 'comparison';
  status: 'draft' | 'review' | 'approved' | 'scheduled';
  brief: string;
  scheduledAt: string | null;
  sourceCount: number;
};

const formats: Record<ApiContentItem['contentType'], ContentFormat> = {
  carousel: 'Carrossel',
  reel: 'Reel',
  news: 'Notícia',
  comparison: 'Comparativo',
};

const statuses: Record<ApiContentItem['status'], ContentStatus> = {
  draft: 'Rascunho',
  review: 'Em revisão',
  approved: 'Aprovado',
  scheduled: 'Agendado',
};

const apiStatus: Record<ContentStatus, ApiContentItem['status']> = {
  Rascunho: 'draft',
  'Em revisão': 'review',
  Aprovado: 'approved',
  Agendado: 'scheduled',
};

function checklistFor(status: ContentStatus): string[] {
  if (status === 'Rascunho') return ['Definir tema e público', 'Registrar fontes', 'Criar briefing visual'];
  if (status === 'Em revisão') return ['Confirmar fontes', 'Checar direitos de mídia', 'Revisar legenda'];
  if (status === 'Aprovado') return ['Briefing aprovado', 'Assets registrados', 'Pronto para agendar'];
  return ['Data registrada', 'Assets aprovados', 'Aguardando publicação manual'];
}

export function toContentItem(item: ApiContentItem): ContentItem {
  const status = statuses[item.status];
  return {
    id: item.id,
    title: item.title,
    format: formats[item.contentType],
    status,
    scheduledAt: item.scheduledAt ? new Intl.DateTimeFormat('pt-BR', { weekday: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(item.scheduledAt)) : undefined,
    sourceCount: Number(item.sourceCount),
    risk: item.contentType === 'news' ? 'médio' : 'baixo',
    description: item.brief,
    checklist: checklistFor(status),
  };
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const payload = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(payload.error ?? 'Não foi possível concluir a operação.');
  return payload;
}

export async function loadContent() {
  const payload = await request<{ items: ApiContentItem[] }>('/api/content');
  return payload.items.map(toContentItem);
}

type CreateContentInput = { title?: string; brief?: string; contentType?: ApiContentItem['contentType']; sourceUrl?: string };

export async function createContent(input: CreateContentInput = {}) {
  const payload = await request<{ item: ApiContentItem }>('/api/content', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: input.title ?? 'Nova pauta sem título', contentType: input.contentType ?? 'carousel', brief: input.brief ?? 'Adicione seu ângulo editorial, fontes e briefing visual antes de enviar para revisão.', sourceUrl: input.sourceUrl }),
  });
  return toContentItem(payload.item);
}

export async function updateContentDetails(id: string, title: string, brief: string) {
  const payload = await request<{ item: ApiContentItem }>(`/api/content/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, brief }),
  });
  return toContentItem(payload.item);
}

export async function updateContentStatus(id: string, status: ContentStatus) {
  const scheduledAt = status === 'Agendado' ? new Date(Date.now() + 86_400_000).toISOString() : null;
  const payload = await request<{ item: ApiContentItem }>(`/api/content/${id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: apiStatus[status], scheduledAt }),
  });
  return toContentItem(payload.item);
}
