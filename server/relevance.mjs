// Filtro de afinidade editorial controlado pelo perfil ativo.
// O radar recebe feeds de nichos variados; esta pontuação separa o assunto da
// página de temas fora do perfil (política, finanças, imóveis, esportes etc.)
// sem descartar a manchete: ela fica oculta por padrão e pode ser revelada.
import { buildProfile, getCategoryBonus, normalizeText } from './profiles.mjs';

function hits(text, terms) {
  let total = 0;
  for (const term of terms) {
    const pattern = new RegExp(`(^|[^a-z0-9])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`);
    if (pattern.test(text)) total += 1;
  }
  return total;
}

function matched(text, terms) {
  return terms.filter((term) => new RegExp(`(^|[^a-z0-9])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(text));
}

export function scoreRelevance({ title, summary = '', categories = '', category = '' } = {}, profile = buildProfile()) {
  const titleText = normalizeText(title);
  const tagText = normalizeText(categories);
  const bodyText = normalizeText(summary);
  const include = profile.includeTerms ?? [];
  const exclude = profile.excludeTerms ?? [];
  const bonus = getCategoryBonus(profile)[category] ?? 0;

  const onTopicTitle = hits(`${titleText} ${tagText}`, include);
  const offTitle = hits(titleText, exclude);
  const onTopicBody = hits(bodyText, include);
  const offBody = hits(bodyText, exclude);

  let score = 50 + bonus;
  score += Math.min(onTopicTitle * 12, 36);
  score += Math.min(onTopicBody * 3, 12);
  score -= Math.min(offTitle * 40, 80);
  score -= Math.min(offBody * 8, 24);

  return Math.max(0, Math.min(100, Math.round(score)));
}

export function relevanceLabel(score) {
  const value = Number(score ?? 50);
  if (value >= 70) return 'alta';
  if (value >= 40) return 'media';
  return 'baixa';
}

export function explainRelevance({ title, summary = '', categories = '', category = '' } = {}, profile = buildProfile()) {
  const titleText = normalizeText(title);
  const tagText = normalizeText(categories);
  const bodyText = normalizeText(summary);
  const include = profile.includeTerms ?? [];
  const exclude = profile.excludeTerms ?? [];
  return {
    score: scoreRelevance({ title, summary, categories, category }, profile),
    onTopicTitle: matched(`${titleText} ${tagText}`, include),
    offTitle: matched(titleText, exclude),
    onTopicBody: matched(bodyText, include),
    offBody: matched(bodyText, exclude),
  };
}

export const RELEVANCE_THRESHOLD = 35;
