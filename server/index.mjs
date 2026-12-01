import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import Parser from 'rss-parser';
import { databaseConfigured } from './db.mjs';
import { attachSourceToContent, createContentItem, ensureSources, listContentItems, storeSourceItems, updateContentItemDetails, updateContentItemStatus } from './repository.mjs';
import { sources } from './sources.mjs';

const app = express();
const parser = new Parser();

app.use(cors());
app.use(express.json());

app.get('/api/health', (_request, response) => {
  response.json({ status: 'ok', databaseConfigured });
});

app.get('/api/sources', (_request, response) => {
  if (!databaseConfigured) return response.status(503).json({ error: 'Banco de dados não configurado.' });
  ensureSources().then(() => response.json({ sources })).catch(() => response.status(500).json({ error: 'Não foi possível preparar as fontes.' }));
});

app.post('/api/sources/:sourceId/sync', async (request, response) => {
  if (!databaseConfigured) return response.status(503).json({ error: 'Banco de dados não configurado.' });
  const source = sources.find((candidate) => candidate.id === request.params.sourceId);

  if (!source) return response.status(404).json({ error: 'Fonte não encontrada.' });
  if (source.type !== 'rss') return response.status(409).json({ error: 'Esta fonte não usa RSS automático.' });

  try {
    const feed = await parser.parseURL(source.feedUrl);
    const items = (feed.items ?? []).slice(0, 12).map((item) => ({
      title: item.title ?? 'Sem título',
      url: item.link ?? '',
      publishedAt: item.isoDate ?? item.pubDate ?? null,
      summary: item.contentSnippet ?? '',
    }));
    await ensureSources();
    await storeSourceItems(source.id, items);
    response.json({ sourceId: source.id, title: feed.title, items });
  } catch {
    response.status(502).json({ error: 'Não foi possível atualizar este feed agora. Tente novamente mais tarde.' });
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
  const { title, contentType, brief, sourceUrl } = request.body ?? {};
  const validTypes = new Set(['carousel', 'reel', 'news', 'comparison']);
  if (typeof title !== 'string' || !title.trim() || typeof brief !== 'string' || !validTypes.has(contentType)) {
    return response.status(400).json({ error: 'Dados de pauta inválidos.' });
  }
  try {
    const item = await createContentItem({ title: title.trim(), contentType, brief: brief.trim() });
    if (typeof sourceUrl === 'string') item.sourceCount = await attachSourceToContent(item.id, sourceUrl) ? 1 : 0;
    response.status(201).json({ item });
  } catch {
    response.status(500).json({ error: 'Não foi possível criar a pauta.' });
  }
});

app.patch('/api/content/:contentId', async (request, response) => {
  if (!databaseConfigured) return response.status(503).json({ error: 'Banco de dados não configurado.' });
  const { title, brief } = request.body ?? {};
  if (typeof title !== 'string' || !title.trim() || typeof brief !== 'string' || !brief.trim()) {
    return response.status(400).json({ error: 'Título e briefing são obrigatórios.' });
  }
  try {
    const item = await updateContentItemDetails(request.params.contentId, { title: title.trim(), brief: brief.trim() });
    if (!item) return response.status(404).json({ error: 'Pauta não encontrada.' });
    response.json({ item });
  } catch {
    response.status(500).json({ error: 'Não foi possível salvar a pauta.' });
  }
});

app.patch('/api/content/:contentId/status', async (request, response) => {
  if (!databaseConfigured) return response.status(503).json({ error: 'Banco de dados não configurado.' });
  const { status, scheduledAt = null } = request.body ?? {};
  const validStatuses = new Set(['draft', 'review', 'approved', 'scheduled']);
  if (!validStatuses.has(status)) return response.status(400).json({ error: 'Status inválido.' });
  try {
    const item = await updateContentItemStatus(request.params.contentId, status, scheduledAt);
    if (!item) return response.status(404).json({ error: 'Pauta não encontrada.' });
    response.json({ item });
  } catch {
    response.status(500).json({ error: 'Não foi possível atualizar a pauta.' });
  }
});

app.listen(3001, () => {
  console.log('Central de fontes disponível em http://localhost:3001');
});
