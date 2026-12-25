import type { ContentItem } from './types';

export type Readiness = {
  score: number;
  label: string;
  tone: 'low' | 'mid' | 'high' | 'ready';
  tips: string[];
};

export function getReadiness(item: ContentItem): Readiness {
  if (item.status === 'Publicado') {
    return { score: 100, label: 'Publicado', tone: 'ready', tips: [] };
  }

  let score = 0;
  const tips: string[] = [];

  const hasHeadline = (item.headline || item.title || '').trim().length >= 18;
  const hasCaption = (item.caption || '').trim().length >= 40;
  const hasHashtags = (item.hashtags || '').split(/[#\s,]+/).filter(Boolean).length >= 3;
  const hasMedia = item.format === 'Reel' ? Boolean(item.videoUrl) : (item.imageUrls ?? []).length > 0;
  const hasSources = item.sourceCount > 0 || item.sources.length > 0;
  const hasScript = item.format === 'Reel' ? (item.script || '').trim().length >= 30 : true;
  const scheduled = item.status === 'Agendado' || item.status === 'Publicado' || Boolean(item.scheduledAtIso);

  if (hasHeadline) score += 18; else tips.push('Escreva uma headline com contexto.');
  if (hasCaption) score += 22; else tips.push('Complete a legenda (40+ caracteres).');
  if (hasHashtags) score += 12; else tips.push('Adicione pelo menos 3 hashtags.');
  if (hasMedia) score += 22; else tips.push(item.format === 'Reel' ? 'Envie o vídeo do Reel.' : 'Adicione a arte/capa.');
  if (hasScript) score += 10; else tips.push('Escreva o roteiro do Reel.');
  if (hasSources) score += 8; else tips.push('Vincule uma fonte de referência.');
  if (scheduled) score += 8; else tips.push('Defina data e horário.');

  score = Math.max(0, Math.min(100, score));

  const tone = score >= 100 ? 'ready' : score >= 75 ? 'high' : score >= 45 ? 'mid' : 'low';
  const label = score >= 100 ? 'Publicado' : score >= 75 ? 'Pronto pra voar' : score >= 45 ? 'Quase lá' : 'Precisa de carinho';
  return { score, label, tone, tips: tips.slice(0, 3) };
}
