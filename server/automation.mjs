import { databaseConfigured, sql } from './db.mjs';
import { ensureSchema } from './migrate.mjs';
import {
  createContentItem,
  listRadarItems,
  updateContentItemDetails,
} from './repository.mjs';
import { getEditorialProfile } from './settings.mjs';
import { generateStudio } from './studio.mjs';

// Automação de CRIAÇÃO: transforma manchetes do radar em rascunhos para revisão.
// Nunca agenda nem publica: o fluxo humano (rascunho → revisão → aprovação) continua obrigatório.
const settingKeys = {
  enabled: 'auto_draft_enabled',
  limit: 'auto_draft_limit',
  withAi: 'auto_draft_with_ai',
  lastRun: 'auto_draft_last_run',
  lastSummary: 'auto_draft_last_summary',
};

async function readSetting(key) {
  if (!databaseConfigured || !sql) return null;
  await ensureSchema();
  const [row] = await sql`SELECT value FROM app_settings WHERE key = ${key} LIMIT 1`;
  return row?.value ?? null;
}

async function writeSetting(key, value) {
  if (!databaseConfigured || !sql) throw new Error('Banco de dados não configurado.');
  await ensureSchema();
  await sql`
    INSERT INTO app_settings (key, value, updated_at)
    VALUES (${key}, ${value}, NOW())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
  `;
}

function parseBool(value, fallback = false) {
  if (value === null || value === undefined || value === '') return fallback;
  return String(value).toLowerCase() === 'true' || value === '1';
}

export async function getAutomationConfig() {
  const [enabled, limit, withAi, lastRun, lastSummary] = await Promise.all([
    readSetting(settingKeys.enabled),
    readSetting(settingKeys.limit),
    readSetting(settingKeys.withAi),
    readSetting(settingKeys.lastRun),
    readSetting(settingKeys.lastSummary),
  ]);
  const defaultEnabled = parseBool(process.env.AUTO_DRAFT_ENABLED, false);
  const defaultLimit = Math.min(Math.max(Number(process.env.AUTO_DRAFT_LIMIT ?? 2), 1), 5);
  let summary = null;
  try {
    summary = lastSummary ? JSON.parse(lastSummary) : null;
  } catch {
    summary = null;
  }
  return {
    enabled: parseBool(enabled, defaultEnabled),
    limit: Math.min(Math.max(Number(limit) || defaultLimit, 1), 5),
    withAi: parseBool(withAi, true),
    lastRunAt: lastRun,
    lastSummary: summary,
  };
}

export async function saveAutomationConfig({ enabled, limit, withAi } = {}) {
  const updates = [];
  if (typeof enabled === 'boolean') updates.push(writeSetting(settingKeys.enabled, String(enabled)));
  if (limit !== undefined) {
    const safe = Math.min(Math.max(Number(limit) || 2, 1), 5);
    updates.push(writeSetting(settingKeys.limit, String(safe)));
  }
  if (typeof withAi === 'boolean') updates.push(writeSetting(settingKeys.withAi, String(withAi)));
  await Promise.all(updates);
  return getAutomationConfig();
}

export async function createRadarDrafts({ limit = 2, withAi = true } = {}) {
  if (!databaseConfigured) throw new Error('Banco de dados não configurado.');
  const safeLimit = Math.min(Math.max(Number(limit) || 2, 1), 5);
  const profile = await getEditorialProfile();
  const candidates = await listRadarItems({ onlyUnused: true, limit: 40 });
  const picked = candidates
    .filter((item) => item.title && item.url)
    .sort((a, b) => (b.relevanceScore ?? 50) - (a.relevanceScore ?? 50))
    .slice(0, safeLimit);

  const created = [];
  const errors = [];

  for (const item of picked) {
    try {
      const title = String(item.title).slice(0, 180);
      const brief = item.summary
        ? String(item.summary).slice(0, 1200)
        : `Pauta sugerida pelo radar de ${profile.label} a partir de ${item.sourceName}. Confira a fonte, defina o ângulo e revise antes de publicar.`;
      let content = await createContentItem({
        title,
        contentType: 'news',
        brief,
        sourceItemId: item.id,
      });

      if (withAi) {
        const generated = await generateStudio({ title, brief, format: 'Notícia' }, [{
          title,
          url: item.url,
          summary: item.summary ?? '',
          sourceName: item.sourceName,
          category: item.category,
        }]);
        content = await updateContentItemDetails(content.id, {
          title,
          brief,
          headline: generated.headline,
          caption: generated.caption,
          hashtags: generated.hashtags,
          script: generated.script,
          artPrompt: generated.artPrompt,
          generationProvider: generated.provider,
        });
      }
      created.push(content);
    } catch (error) {
      errors.push({
        title: item.title,
        message: error instanceof Error ? error.message : 'Não foi possível criar o rascunho.',
      });
    }
  }

  return { created, errors, candidates: candidates.length };
}

export async function maybeRunAutoDrafts() {
  const config = await getAutomationConfig();
  if (!config.enabled) return null;
  const today = new Date().toISOString().slice(0, 10);
  if (config.lastRunAt === today) return null;

  const result = await createRadarDrafts({ limit: config.limit, withAi: config.withAi });
  const summary = {
    ranAt: new Date().toISOString(),
    day: today,
    created: result.created.length,
    errors: result.errors.length,
  };
  await writeSetting(settingKeys.lastRun, today);
  await writeSetting(settingKeys.lastSummary, JSON.stringify(summary));
  return summary;
}
