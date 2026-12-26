import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { getAutomationConfig, maybeRunAutoDrafts, createRadarDrafts, saveAutomationConfig } from './automation.mjs';
import { publicBaseUrl } from './config.mjs';
import { databaseConfigured } from './db.mjs';
import { fetchFeed, mapWithConcurrency } from './feeds.mjs';
import { instagramStatus, publishToInstagram, verifyInstagram, PublishError } from './instagram.mjs';
import {
  getEditorialProfile,
  getEditorialView,
  getSettingsView,
  saveEditorialProfile,
  saveInstagramConfig,
} from './settings.mjs';
import {
  absoluteMediaUrl,
  imageMaxMb,
  loadMedia,
  mediaError,
  mediaMaxMb,
  mediaPublishable,
  normalizeMimeType,
  saveMedia,
  videoMaxMb,
  videoStorage,
} from './media.mjs';
import { getMaintenanceStatus, maintenanceConfig, maybeRunDailyCleanup, runMediaCleanup } from './maintenance.mjs';
import { ensureSchema } from './migrate.mjs';
import {
  claimDuePublication,
  claimPublicationForManual,
  createContentItem,
  attachSourceToContent,
  deleteContentItem,
  deleteUnpublishedContentItems,
  ensureSources,
  getContentItem,
  getSourceContext,
  getSourceItem,
  getStats,
  ignoreSourceItem,
  listContentItems,
  listRadarItems,
  listSourceRows,
  markPublishResult,
  releasePublicationClaim,
  markSourceSync,
  rescoreActiveSourceItems,
  storeSourceItems,
  updateContentItemDetails,
  updateContentSchedule,
  updateContentItemStatus,
} from './repository.mjs';
import { presetList } from './profiles.mjs';
import { generateComparison, generateCuriosity, generateStudio } from './studio.mjs';
import { r2Status, supabaseStatus } from './storage.mjs';

const app = express();
const validContentTypes = new Set(['carousel', 'reel', 'news', 'comparison', 'art']);
const validStatuses = new Set(['draft', 'review', 'approved', 'scheduled', 'published', 'failed']);

app.use(cors());
app.use(express.json({ limit: '1mb' }));

let sourcesPrepared = null;
function prepareSources({ force = false } = {}) {
  if (force) sourcesPrepared = null;
  if (!sourcesPrepared) {
    sourcesPrepared = getEditorialProfile()
      .then((profile) => ensureSources(profile))
      .catch((error) => {
        sourcesPrepared = null;
        throw error;
      });
  }
  return sourcesPrepared;
}

async function syncOneSource(source, { limit = 15, profile = null } = {}) {
  if (!source || source.type !== 'rss' || source.status !== 'active') {
    return { sourceId: source?.id ?? 'desconhecida', skipped: true };
  }
  try {
    const { items } = await fetchFeed(source, { limit });
    const stored = await storeSourceItems(source.id, items, profile ?? await getEditorialProfile());
    await markSourceSync(source.id, { itemCount: items.length });
    return {
      sourceId: source.id,
      sourceName: source.name,
      category: source.category,
      ok: true,
      received: items.length,
      inserted: stored.inserted,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Falha ao ler o feed.';
    await markSourceSync(source.id, { error: message.slice(0, 300), itemCount: 0 }).catch(() => {});
    return {
      sourceId: source.id,
      sourceName: source.name,
      category: source.category,
      ok: false,
      error: message,
    };
  }
}

let syncInFlight = null;
async function syncAll({ limit = 12 } = {}) {
  if (syncInFlight) return syncInFlight;
  syncInFlight = (async () => {
    await prepareSources();
    const profile = await getEditorialProfile();
    const active = profile.sources.filter((source) => source.type === 'rss' && source.status === 'active');
    const results = await mapWithConcurrency(active, 6, (source) => syncOneSource(source, { limit, profile }));
    return {
      results,
      totals: {
        sources: active.length,
        ok: results.filter((result) => result.ok).length,
        failed: results.filter((result) => result.ok === false).length,
        inserted: results.reduce((total, result) => total + (result.inserted ?? 0), 0),
      },
    };
  })().finally(() => {
    syncInFlight = null;
  });
  return syncInFlight;
}

app.get('/api/health', async (_request, response) => {
  response.json({
    status: 'ok',
    databaseConfigured,
    instagram: await instagramStatus(),
    media: {
      maxUploadMb: mediaMaxMb,
      imageMaxUploadMb: imageMaxMb,
      videoMaxUploadMb: videoMaxMb,
      publishable: mediaPublishable,
      publicBaseUrlConfigured: Boolean(publicBaseUrl),
      publicOrigin: publicBaseUrl || null,
      storage: videoStorage,
      r2: r2Status(),
      supabase: supabaseStatus(),
    },
    maintenance: maintenanceConfig(),
    autoSyncMinutes: Number(process.env.SYNC_INTERVAL_MINUTES ?? 60),
    editorial: await getEditorialView(),
  });
});

app.get('/api/editorial', async (_request, response) => {
  try {
    response.json({ profile: await getEditorialView(), presets: presetList });
  } catch (error) {
    response.status(500).json({ error: error instanceof Error ? error.message : 'Não foi possível carregar o perfil editorial.' });
  }
});

app.put('/api/editorial', async (request, response) => {
  try {
    const profile = await saveEditorialProfile(request.body ?? {});
    if (databaseConfigured) {
      await prepareSources({ force: true });
      await rescoreActiveSourceItems(await getEditorialProfile());
      // Começa a popular o radar do novo nicho sem travar a resposta.
      syncAll().catch((error) => console.error('[rss] falha ao sincronizar após troca de perfil:', error));
    }
    response.json({ profile });
  } catch (error) {
    response.status(400).json({ error: error instanceof Error ? error.message : 'Não foi possível salvar o perfil editorial.' });
  }
});

app.get('/api/sources', async (_request, response) => {
  if (!databaseConfigured) return response.status(503).json({ error: 'Banco de dados não configurado.' });
  try {
    await prepareSources();
    const profile = await getEditorialProfile();
    const rows = await listSourceRows();
    const byId = new Map(rows.map((row) => [row.id, row]));
    const merged = profile.sources.map((source) => ({
      ...source,
      ...byId.get(source.id),
      itemCount: byId.get(source.id)?.itemCount ?? 0,
      newCount: byId.get(source.id)?.newCount ?? 0,
    }));
    response.json({
      sources: merged,
      categories: Object.fromEntries(profile.categories.map((category) => [category.id, category.label])),
      categoryOrder: profile.categoryOrder,
    });
  } catch {
    response.status(500).json({ error: 'Não foi possível carregar as fontes.' });
  }
});

app.get('/api/radar', async (request, response) => {
  if (!databaseConfigured) return response.status(503).json({ error: 'Banco de dados não configurado.' });
  try {
    const sourceSlug = typeof request.query.source === 'string' && request.query.source ? request.query.source : null;
    const category = typeof request.query.category === 'string' && request.query.category ? request.query.category : null;
    const onlyUnused = request.query.unused === '1' || request.query.unused === 'true';
    const includeAll = request.query.includeAll === '1' || request.query.includeAll === 'true';
    const limit = Number(request.query.limit ?? 60);
    const items = await listRadarItems({ sourceSlug, category, onlyUnused, includeAll, limit });
    response.json({ items });
  } catch {
    response.status(500).json({ error: 'Não foi possível carregar o radar de notícias.' });
  }
});

app.post('/api/sources/sync-all', async (_request, response) => {
  if (!databaseConfigured) return response.status(503).json({ error: 'Banco de dados não configurado.' });
  try {
    const result = await syncAll();
    response.json(result);
  } catch {
    response.status(502).json({ error: 'Não foi possível atualizar os feeds agora.' });
  }
});

app.post('/api/sources/:sourceId/sync', async (request, response) => {
  if (!databaseConfigured) return response.status(503).json({ error: 'Banco de dados não configurado.' });
  const profile = await getEditorialProfile();
  const source = profile.sources.find((item) => item.id === request.params.sourceId);
  if (!source) return response.status(404).json({ error: 'Fonte não encontrada.' });
  if (source.type !== 'rss') return response.status(409).json({ error: 'Esta fonte não usa RSS automático.' });

  try {
    await prepareSources();
    const result = await syncOneSource(source, { limit: 20 });
    response.json(result);
  } catch {
    response.status(502).json({ error: 'Não foi possível atualizar este feed agora. Tente novamente mais tarde.' });
  }
});

app.post('/api/radar/:itemId/content', async (request, response) => {
  if (!databaseConfigured) return response.status(503).json({ error: 'Banco de dados não configurado.' });
  try {
    const sourceItem = await getSourceItem(request.params.itemId);
    if (!sourceItem) return response.status(404).json({ error: 'Manchete não encontrada no radar.' });
    const item = await createContentItem({
      title: sourceItem.title,
      contentType: 'news',
      brief: sourceItem.summary
        || 'Confirme a fonte primária e defina o ângulo editorial antes de avançar.',
      sourceItemId: sourceItem.id,
    });
    response.status(201).json({ item, sourceItem });
  } catch {
    response.status(500).json({ error: 'Não foi possível criar a pauta a partir da manchete.' });
  }
});

app.post('/api/radar/:itemId/ignore', async (request, response) => {
  if (!databaseConfigured) return response.status(503).json({ error: 'Banco de dados não configurado.' });
  try {
    await ignoreSourceItem(request.params.itemId);
    response.json({ ok: true });
  } catch {
    response.status(500).json({ error: 'Não foi possível arquivar esta manchete.' });
  }
});

app.get('/api/content', async (_request, response) => {
  if (!databaseConfigured) return response.status(503).json({ error: 'Banco de dados não configurado.' });
  try {
    response.json({ items: await listContentItems() });
  } catch {
    response.status(500).json({ error: 'Não foi possível carregar as pautas.' });
  }
});

app.post('/api/content', async (request, response) => {
  if (!databaseConfigured) return response.status(503).json({ error: 'Banco de dados não configurado.' });
  const body = request.body ?? {};
  const { title, contentType, brief, sourceUrl, sourceItemId, scheduledAt, autoPublish } = body;
  if (typeof title !== 'string' || !title.trim() || typeof brief !== 'string' || !validContentTypes.has(contentType)) {
    return response.status(400).json({ error: 'Dados de pauta inválidos.' });
  }

  const parsedSchedule = scheduledAt ? new Date(scheduledAt) : null;
  if (scheduledAt && (!parsedSchedule || Number.isNaN(parsedSchedule.getTime()))) {
    return response.status(400).json({ error: 'Informe uma data e hora válidas para agendar.' });
  }

  const text = (key) => (typeof body[key] === 'string' ? body[key] : null);
  const images = Array.isArray(body.imageUrls)
    ? body.imageUrls.map((value) => String(value ?? '').trim()).filter(Boolean).slice(0, 10)
    : [];
  const artDocument = body.artDocument && typeof body.artDocument === 'object' ? body.artDocument : null;

  try {
    let item = await createContentItem({
      title: title.trim(),
      contentType,
      brief: brief.trim(),
      sourceItemId: typeof sourceItemId === 'string' ? sourceItemId : null,
      imageUrls: images,
      artDocument,
    });

    const hasDetails = ['headline', 'caption', 'hashtags', 'script', 'artPrompt', 'videoUrl'].some((key) => typeof body[key] === 'string');
    if (hasDetails || images.length || artDocument) {
      item = await updateContentItemDetails(item.id, {
        title: item.title,
        brief: item.brief,
        headline: text('headline'),
        caption: text('caption'),
        hashtags: text('hashtags'),
        script: text('script'),
        artPrompt: text('artPrompt'),
        artDocument,
        imageUrl: images[0] ?? null,
        imageUrls: images.length ? images : null,
        videoUrl: text('videoUrl'),
        generationProvider: text('generationProvider'),
      });
    }

    if (parsedSchedule) {
      item = await updateContentSchedule(item.id, parsedSchedule.toISOString(), Boolean(autoPublish));
    }

    if (typeof sourceUrl === 'string' && sourceUrl) {
      const attached = await attachSourceToContent(item.id, sourceUrl);
      if (attached) item.sourceCount = Math.max(item.sourceCount ?? 0, 1);
    }
    response.status(201).json({ item });
  } catch (error) {
    console.error('[pauta] falha ao criar:', error);
    response.status(500).json({ error: 'Não foi possível criar a pauta.' });
  }
});

app.patch('/api/content/:contentId', async (request, response) => {
  if (!databaseConfigured) return response.status(503).json({ error: 'Banco de dados não configurado.' });
  try {
    const existing = await getContentItem(request.params.contentId);
    if (!existing) return response.status(404).json({ error: 'Pauta não encontrada.' });

    const body = request.body ?? {};
    const title = typeof body.title === 'string' && body.title.trim() ? body.title.trim() : existing.title;
    const brief = typeof body.brief === 'string' && body.brief.trim() ? body.brief.trim() : existing.brief;
    const optionalText = (key) => (typeof body[key] === 'string' ? body[key] : null);
    const imageUrls = Array.isArray(body.imageUrls)
      ? body.imageUrls.map((value) => String(value ?? '').trim()).filter(Boolean).slice(0, 10)
      : null;
    const artDocument = body.artDocument && typeof body.artDocument === 'object' ? body.artDocument : null;

    const item = await updateContentItemDetails(existing.id, {
      title,
      brief,
      headline: optionalText('headline'),
      caption: optionalText('caption'),
      hashtags: optionalText('hashtags'),
      script: optionalText('script'),
      artPrompt: optionalText('artPrompt'),
      artDocument,
      imageUrl: optionalText('imageUrl'),
      imageUrls,
      videoUrl: optionalText('videoUrl'),
      generationProvider: optionalText('generationProvider'),
    });
    response.json({ item });
  } catch {
    response.status(500).json({ error: 'Não foi possível salvar a pauta.' });
  }
});

app.delete('/api/content/unpublished', async (_request, response) => {
  if (!databaseConfigured) return response.status(503).json({ error: 'Banco de dados não configurado.' });
  try {
    const removed = await deleteUnpublishedContentItems();
    response.json({ removed });
  } catch (error) {
    console.error('[pauta] falha ao remover não publicadas:', error);
    response.status(500).json({ error: 'Não foi possível remover as pautas.' });
  }
});

app.delete('/api/content/:contentId', async (request, response) => {
  if (!databaseConfigured) return response.status(503).json({ error: 'Banco de dados não configurado.' });
  try {
    const existing = await getContentItem(request.params.contentId);
    if (!existing) return response.status(404).json({ error: 'Pauta não encontrada.' });
    if (existing.status === 'published') {
      return response.status(409).json({
        code: 'published',
        error: 'Pautas publicadas não podem ser excluídas.',
      });
    }
    const deleted = await deleteContentItem(existing.id);
    if (!deleted) return response.status(409).json({ code: 'not-deleted', error: 'Não foi possível excluir esta pauta.' });
    response.json({ ok: true, removed: 1 });
  } catch (error) {
    console.error('[pauta] falha ao excluir:', error);
    response.status(500).json({ error: 'Não foi possível excluir a pauta.' });
  }
});

app.patch('/api/content/:contentId/schedule', async (request, response) => {
  if (!databaseConfigured) return response.status(503).json({ error: 'Banco de dados não configurado.' });
  const { scheduledAt, autoPublish = false } = request.body ?? {};
  const parsed = scheduledAt ? new Date(scheduledAt) : null;
  if (!parsed || Number.isNaN(parsed.getTime())) {
    return response.status(400).json({ error: 'Informe uma data e hora válidas.' });
  }
  try {
    const item = await updateContentSchedule(request.params.contentId, parsed.toISOString(), Boolean(autoPublish));
    if (!item) return response.status(404).json({ error: 'Pauta não encontrada.' });
    response.json({ item });
  } catch {
    response.status(500).json({ error: 'Não foi possível agendar a pauta.' });
  }
});

app.patch('/api/content/:contentId/status', async (request, response) => {
  if (!databaseConfigured) return response.status(503).json({ error: 'Banco de dados não configurado.' });
  const { status, scheduledAt = null, autoPublish = null } = request.body ?? {};
  if (!validStatuses.has(status)) return response.status(400).json({ error: 'Status inválido.' });
  try {
    const item = await updateContentItemStatus(
      request.params.contentId,
      status,
      scheduledAt,
      typeof autoPublish === 'boolean' ? autoPublish : null,
    );
    if (!item) return response.status(404).json({ error: 'Pauta não encontrada.' });
    response.json({ item });
  } catch {
    response.status(500).json({ error: 'Não foi possível atualizar a pauta.' });
  }
});

app.post('/api/content/:contentId/generate', async (request, response) => {
  if (!databaseConfigured) return response.status(503).json({ error: 'Banco de dados não configurado.' });
  try {
    const item = await getContentItem(request.params.contentId);
    if (!item) return response.status(404).json({ error: 'Pauta não encontrada.' });
    const context = await getSourceContext(item.id);
    const generated = await generateStudio(item, context);
    response.json({ generated });
  } catch {
    response.status(500).json({ error: 'Não foi possível gerar o conteúdo agora.' });
  }
});

const studioFormats = {
  carousel: 'Carrossel',
  reel: 'Reel',
  news: 'Notícia',
  comparison: 'Comparativo',
  art: 'Arte',
};

app.post('/api/ai/generate', async (request, response) => {
  const topic = String(request.body?.topic ?? '').trim();
  const angle = String(request.body?.angle ?? '').trim();
  const contentType = validContentTypes.has(request.body?.contentType) ? request.body.contentType : 'carousel';
  if (topic.length < 3) {
    return response.status(400).json({ error: 'Descreva o tema do post com pelo menos 3 caracteres.' });
  }
  try {
    const generated = await generateStudio({
      title: topic.slice(0, 120),
      brief: angle.slice(0, 600) || `Crie um post de ${studioFormats[contentType].toLowerCase()} sobre ${topic}.`,
      format: studioFormats[contentType],
    }, []);
    response.json({ generated, contentType });
  } catch (error) {
    response.status(500).json({ error: error instanceof Error ? error.message : 'Não foi possível gerar o conteúdo com IA.' });
  }
});

app.post('/api/curiosity', async (request, response) => {
  try {
    const profile = await getEditorialProfile();
    const category = String(request.body?.category ?? profile.defaultCategory).trim();
    const topic = String(request.body?.topic ?? '').trim();
    const curiosity = await generateCuriosity({ category, topic });
    response.json({ curiosity });
  } catch (error) {
    response.status(400).json({ error: error instanceof Error ? error.message : 'Não foi possível gerar a curiosidade.' });
  }
});

app.post('/api/comparison', async (request, response) => {
  try {
    const profile = await getEditorialProfile();
    const category = String(request.body?.category ?? profile.defaultCategory).trim();
    const left = String(request.body?.left ?? '').trim();
    const right = String(request.body?.right ?? '').trim();
    if (!left || !right) {
      return response.status(400).json({ error: 'Informe os dois lados do comparativo.' });
    }
    if (left.toLowerCase() === right.toLowerCase()) {
      return response.status(400).json({ error: 'Escolha dois lados diferentes para comparar.' });
    }
    const comparison = await generateComparison({ category, left, right });
    response.json({ comparison });
  } catch (error) {
    response.status(400).json({ error: error instanceof Error ? error.message : 'Não foi possível gerar o comparativo.' });
  }
});

app.get('/api/automation', async (_request, response) => {
  if (!databaseConfigured) return response.status(503).json({ error: 'Banco de dados não configurado.' });
  try {
    response.json({ automation: await getAutomationConfig() });
  } catch {
    response.status(500).json({ error: 'Não foi possível carregar a automação.' });
  }
});

app.put('/api/automation', async (request, response) => {
  if (!databaseConfigured) return response.status(503).json({ error: 'Banco de dados não configurado.' });
  const { enabled, limit, withAi } = request.body ?? {};
  if (enabled !== undefined && typeof enabled !== 'boolean') {
    return response.status(400).json({ error: 'Habilitação inválida.' });
  }
  if (withAi !== undefined && typeof withAi !== 'boolean') {
    return response.status(400).json({ error: 'Opção de IA inválida.' });
  }
  try {
    response.json({ automation: await saveAutomationConfig({ enabled, limit, withAi }) });
  } catch {
    response.status(500).json({ error: 'Não foi possível salvar a automação.' });
  }
});

app.post('/api/automation/radar-drafts', async (request, response) => {
  if (!databaseConfigured) return response.status(503).json({ error: 'Banco de dados não configurado.' });
  const limit = request.body?.limit ?? 2;
  const withAi = request.body?.withAi ?? true;
  if (typeof withAi !== 'boolean') {
    return response.status(400).json({ error: 'Opção de IA inválida.' });
  }
  try {
    const result = await createRadarDrafts({ limit, withAi });
    response.json(result);
  } catch (error) {
    response.status(500).json({ error: error instanceof Error ? error.message : 'Não foi possível criar rascunhos do radar.' });
  }
});

app.post('/api/content/:contentId/publish', async (request, response) => {
  if (!databaseConfigured) return response.status(503).json({ error: 'Banco de dados não configurado.' });
  let claimed = false;
  try {
    const item = await getContentItem(request.params.contentId);
    if (!item) return response.status(404).json({ error: 'Pauta não encontrada.' });
    if (item.status === 'published') return response.status(409).json({ error: 'Esta pauta já foi publicada.', code: 'already_published' });
    claimed = await claimPublicationForManual(item.id);
    if (!claimed) {
      return response.status(409).json({ error: 'Esta pauta já está sendo publicada. Aguarde alguns segundos.', code: 'publish_in_progress' });
    }

    const result = await publishToInstagram(item);
    const updated = await markPublishResult(item.id, { mediaId: result.mediaId });
    response.json({ item: updated, instagram: result });
  } catch (error) {
    if (error instanceof PublishError) {
      if (error.code !== 'not_configured') {
        await markPublishResult(request.params.contentId, { error: error.message }).catch(() => {});
      } else if (claimed) {
        await releasePublicationClaim(request.params.contentId).catch(() => {});
      }
      return response.status(error.status).json({ error: error.message, code: error.code });
    }
    if (claimed) {
      await releasePublicationClaim(request.params.contentId).catch(() => {});
    }
    response.status(500).json({ error: 'Não foi possível publicar no Instagram.' });
  }
});

app.get('/api/calendar', async (_request, response) => {
  if (!databaseConfigured) return response.status(503).json({ error: 'Banco de dados não configurado.' });
  try {
    const items = await listContentItems();
    response.json({
      items: items.filter((item) => item.scheduledAt || item.publishedAt || item.status === 'scheduled' || item.status === 'published'),
    });
  } catch {
    response.status(500).json({ error: 'Não foi possível carregar o calendário.' });
  }
});

app.get('/api/stats', async (_request, response) => {
  if (!databaseConfigured) return response.status(503).json({ error: 'Banco de dados não configurado.' });
  try {
    response.json({ stats: await getStats() });
  } catch {
    response.status(500).json({ error: 'Não foi possível carregar as métricas.' });
  }
});

app.get('/api/instagram', async (_request, response) => {
  response.json({ instagram: await instagramStatus() });
});

app.get('/api/instagram/verify', async (_request, response) => {
  try {
    response.json({ connection: await verifyInstagram() });
  } catch (error) {
    response.status(500).json({ error: error instanceof Error ? error.message : 'Não foi possível testar a conexão.' });
  }
});

app.get('/api/settings', async (_request, response) => {
  try {
    response.json({ settings: await getSettingsView() });
  } catch (error) {
    response.status(500).json({ error: error instanceof Error ? error.message : 'Não foi possível carregar as configurações.' });
  }
});

app.put('/api/settings', async (request, response) => {
  try {
    const settings = await saveInstagramConfig({
      userId: request.body?.instagramUserId,
      accessToken: request.body?.instagramAccessToken,
      graphVersion: request.body?.instagramGraphVersion,
    });
    response.json({ settings });
  } catch (error) {
    response.status(400).json({ error: error instanceof Error ? error.message : 'Não foi possível salvar as configurações.' });
  }
});

app.get('/api/maintenance', async (_request, response) => {
  if (!databaseConfigured) return response.status(503).json({ error: 'Banco de dados não configurado.' });
  try {
    response.json({ maintenance: await getMaintenanceStatus() });
  } catch (error) {
    console.error('[manutenção] falha ao consultar status:', error);
    response.status(500).json({ error: 'Não foi possível carregar o status de armazenamento.' });
  }
});

app.post('/api/maintenance/cleanup', async (request, response) => {
  if (!databaseConfigured) return response.status(503).json({ error: 'Banco de dados não configurado.' });
  try {
    const force = request.query.force === '1' || request.query.force === 'true';
    const result = await runMediaCleanup({ force });
    response.json({ result });
  } catch (error) {
    console.error('[manutenção] falha na limpeza manual:', error);
    response.status(500).json({ error: 'Não foi possível limpar a mídia agora.' });
  }
});

const mediaBody = express.raw({ type: () => true, limit: `${Math.max(imageMaxMb, videoMaxMb)}mb` });

app.post('/api/media', mediaBody, async (request, response) => {
  if (!databaseConfigured) return response.status(503).json({ error: 'Banco de dados não configurado.' });
  const buffer = Buffer.isBuffer(request.body) ? request.body : null;
  if (!buffer || buffer.length === 0) {
    return response.status(400).json({ error: 'Envie o arquivo no corpo da requisição.' });
  }
  const mimeType = normalizeMimeType(request.headers['content-type']);
  const problem = mediaError(mimeType, buffer.length);
  if (problem) return response.status(415).json({ error: problem });
  try {
    const media = await saveMedia({
      buffer,
      mimeType,
      filename: request.headers['x-file-name'],
    });
    response.status(201).json({
      media: {
        ...media,
        url: media.publicUrl || absoluteMediaUrl(media.path),
        publishable: Boolean(media.publicUrl) || Boolean(publicBaseUrl),
      },
    });
  } catch (error) {
    console.error('[mídia] falha ao salvar:', error);
    const message = error instanceof Error ? error.message : 'Não foi possível salvar o arquivo.';
    response.status(500).json({ error: message });
  }
});

// Rota pública de propósito: a Meta precisa baixar a mídia sem autenticação.
app.get('/media/:file', async (request, response) => {
  if (!databaseConfigured) return response.status(503).send('Banco de dados não configurado.');
  const match = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\.[a-z0-9]+)?$/i.exec(request.params.file);
  if (!match) return response.status(404).end();
  try {
    const media = await loadMedia(match[1]);
    if (!media) return response.status(404).end();

    // Vídeos ficam no R2 ou Supabase; redireciona para a URL pública (a Meta segue o 302).
    if ((media.storage === 'r2' || media.storage === 'supabase') && media.publicUrl) {
      response.set('Cache-Control', 'public, max-age=3600');
      return response.redirect(302, media.publicUrl);
    }

    if (!media.buffer) return response.status(404).end();
    const etag = `"${media.id}"`;
    if (request.headers['if-none-match'] === etag) return response.status(304).end();
    response.set({
      'Content-Type': media.mimeType,
      'Content-Length': String(media.buffer.length),
      'Cache-Control': 'public, max-age=31536000, immutable',
      'ETag': etag,
      'Content-Disposition': media.filename ? `inline; filename="${media.filename.replace(/"/g, '')}"` : 'inline',
      'Access-Control-Allow-Origin': '*',
    });
    response.send(media.buffer);
  } catch (error) {
    console.error('[mídia] falha ao ler:', error);
    response.status(500).end();
  }
});

// Em produção o próprio Express serve o build do Vite (dist), então painel,
// API e /media ficam na mesma origem HTTPS.
const distDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
if (fs.existsSync(path.join(distDir, 'index.html'))) {
  app.use(express.static(distDir, {
    index: false,
    setHeaders(response, filePath) {
      response.setHeader(
        'Cache-Control',
        filePath.includes(`${path.sep}assets${path.sep}`)
          ? 'public, max-age=31536000, immutable'
          : 'no-cache',
      );
    },
  }));
  app.use((request, response, next) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') return next();
    if (request.path.startsWith('/api') || request.path.startsWith('/media')) return next();
    response.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use((error, _request, response, _next) => {
  if (error?.type === 'entity.too.large') {
    return response.status(413).json({ error: `Arquivo grande demais. O limite deste servidor é ${mediaMaxMb} MB.` });
  }
  console.error(error);
  response.status(500).json({ error: 'Erro inesperado no servidor.' });
});

let publicationsRunning = false;

async function processDuePublications() {
  if (!databaseConfigured || publicationsRunning) return;
  const status = await instagramStatus().catch(() => null);
  if (!status?.configured) return;
  publicationsRunning = true;
  try {
    // Reserva uma pauta por vez (FOR UPDATE SKIP LOCKED) para nunca publicar
    // duas vezes a mesma pauta, mesmo com ticks simultâneos ou réplicas.
    for (let processed = 0; processed < 5; processed += 1) {
      const item = await claimDuePublication();
      if (!item) break;
      try {
        const result = await publishToInstagram(item);
        await markPublishResult(item.id, { mediaId: result.mediaId });
        console.log(`[publicação] ${item.title} publicada (${result.mediaId ?? 'sem id'})`);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Falha ao publicar.';
        await markPublishResult(item.id, { error: message }).catch((markError) => {
          console.error('[publicação] falha ao registrar erro:', markError);
          return releasePublicationClaim(item.id).catch(() => {});
        });
        console.error(`[publicação] ${item.title}: ${message}`);
      }
    }
  } catch (error) {
    console.error('[publicação] falha ao processar a fila:', error);
  } finally {
    publicationsRunning = false;
  }
}

async function startAutomation() {
  if (!databaseConfigured) {
    console.log('[automação] DATABASE_URL ausente; sincronização automática desligada.');
    return;
  }

  try {
    await ensureSchema();
    await prepareSources();
  } catch (error) {
    console.error('[automação] banco indisponível no início:', error);
    return;
  }

  const minutes = Number(process.env.SYNC_INTERVAL_MINUTES ?? 60);
  if (Number.isFinite(minutes) && minutes > 0) {
    setInterval(() => {
      syncAll().then((result) => {
        console.log(`[rss] ${result.totals.ok}/${result.totals.sources} fontes, ${result.totals.inserted} novas manchetes`);
      }).catch((error) => console.error('[rss] falha na sincronização automática:', error));
    }, minutes * 60_000).unref();
    console.log(`[rss] sincronização automática a cada ${minutes} min`);
  }

  setInterval(processDuePublications, 60_000).unref();
  processDuePublications().catch(() => {});

  // Rascunhos automáticos do radar (opcional): cria apenas rascunhos para revisão.
  setInterval(() => {
    maybeRunAutoDrafts().then((summary) => {
      if (summary) console.log(`[automação] ${summary.created} rascunho(s) do radar criado(s)`);
    }).catch((error) => console.error('[automação] falha ao criar rascunhos:', error));
  }, 60 * 60_000).unref();
  maybeRunAutoDrafts().catch((error) => console.error('[automação] falha na verificação inicial:', error));

  // Limpeza diária: remove vídeos de pautas publicadas e mídias órfãs.
  // O estado fica em app_settings, então reinícios não disparam duas limpezas.
  if (maintenanceConfig().enabled) {
    setInterval(() => {
      maybeRunDailyCleanup().catch((error) => console.error('[limpeza] falha na verificação diária:', error));
    }, 60 * 60_000).unref();
    maybeRunDailyCleanup().catch((error) => console.error('[limpeza] falha na execução inicial:', error));
    console.log('[limpeza] verificação automática de mídia ativa');
  }

  if (process.env.SYNC_ON_START === 'true') {
    syncAll().then((result) => {
      console.log(`[rss] sincronização inicial: ${result.totals.inserted} novas manchetes`);
    }).catch(() => {});
  }
}

const port = Number(process.env.PORT ?? 3001);

app.listen(port, () => {
  console.log(`Central de fontes disponível em http://localhost:${port}`);
  startAutomation();
});
