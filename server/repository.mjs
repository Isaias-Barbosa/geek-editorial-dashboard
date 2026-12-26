import { createHash } from 'node:crypto';
import { sql } from './db.mjs';
import { ensureSchema } from './migrate.mjs';
import { RELEVANCE_THRESHOLD, scoreRelevance } from './relevance.mjs';
import { getEditorialProfile } from './settings.mjs';

function requireDatabase() {
  if (!sql) throw new Error('Banco de dados não configurado.');
  return sql;
}

const contentProjection = sql`
  content_items.id,
  content_items.title,
  content_items.content_type AS "contentType",
  content_items.status,
  content_items.brief,
  content_items.headline,
  content_items.caption,
  content_items.hashtags,
  content_items.script,
  content_items.art_prompt AS "artPrompt",
  content_items.art_document AS "artDocument",
  content_items.image_url AS "imageUrl",
  content_items.image_urls AS "imageUrls",
  content_items.video_url AS "videoUrl",
  content_items.auto_publish AS "autoPublish",
  content_items.scheduled_at AS "scheduledAt",
  content_items.published_at AS "publishedAt",
  content_items.publish_error AS "publishError",
  content_items.publish_claimed_at AS "publishClaimedAt",
  content_items.generation_provider AS "generationProvider",
  content_items.created_at AS "createdAt",
  content_items.updated_at AS "updatedAt",
  (SELECT COUNT(*)::int FROM content_sources WHERE content_item_id = content_items.id) AS "sourceCount",
  (SELECT COALESCE(json_agg(json_build_object('title', si.title, 'url', si.external_url, 'sourceName', ns.name)), '[]'::json)
    FROM content_sources cs
    JOIN source_items si ON si.id = cs.source_item_id
    JOIN news_sources ns ON ns.id = si.source_id
    WHERE cs.content_item_id = content_items.id) AS sources
`;

export async function ensureSources(profile = null) {
  const database = requireDatabase();
  profile ??= await getEditorialProfile();
  await ensureSchema();
  const slugs = profile.sources.map((source) => source.id);
  await Promise.all(profile.sources.map((source) => database`
    INSERT INTO news_sources (slug, name, source_type, role, feed_url, language, is_active, category, region, website)
    VALUES (
      ${source.id},
      ${source.name},
      ${source.type},
      ${source.role},
      ${source.feedUrl ?? null},
      ${source.language},
      ${source.status === 'active'},
      ${source.category},
      ${source.region},
      ${source.website ?? null}
    )
    ON CONFLICT (slug) DO UPDATE SET
      name = EXCLUDED.name,
      source_type = EXCLUDED.source_type,
      role = EXCLUDED.role,
      feed_url = EXCLUDED.feed_url,
      language = EXCLUDED.language,
      is_active = EXCLUDED.is_active,
      category = EXCLUDED.category,
      region = EXCLUDED.region,
      website = EXCLUDED.website,
      updated_at = NOW()
  `));
  // Trocar de nicho desativa as fontes antigas sem apagar pautas nem manchetes.
  await database`
    UPDATE news_sources
    SET is_active = FALSE, updated_at = NOW()
    WHERE NOT (slug = ANY(${slugs}::text[])) AND is_active = TRUE
  `;
}

export async function rescoreActiveSourceItems(profile = null) {
  const database = requireDatabase();
  profile ??= await getEditorialProfile();
  const rows = await database`
    SELECT source_items.id, source_items.title, source_items.summary, source_items.categories, news_sources.category
    FROM source_items
    JOIN news_sources ON news_sources.id = source_items.source_id
    WHERE news_sources.is_active = TRUE
  `;
  const scored = rows.map((row) => ({
    id: row.id,
    score: scoreRelevance({
      title: row.title,
      summary: row.summary,
      categories: row.categories,
      category: row.category,
    }, profile),
  }));
  for (let offset = 0; offset < scored.length; offset += 200) {
    const batch = scored.slice(offset, offset + 200);
    await database`
      UPDATE source_items si
      SET relevance_score = x.score
      FROM jsonb_to_recordset(${JSON.stringify(batch)}::jsonb) AS x(id TEXT, score INTEGER)
      WHERE si.id = x.id::uuid
    `;
  }
  return scored.length;
}

export async function listSourceRows() {
  const database = requireDatabase();
  return database`
    SELECT
      news_sources.slug AS id,
      news_sources.name,
      news_sources.category,
      news_sources.region,
      news_sources.website,
      news_sources.feed_url AS "feedUrl",
      news_sources.source_type AS type,
      news_sources.role,
      news_sources.language,
      news_sources.is_active AS active,
      news_sources.last_synced_at AS "lastSyncedAt",
      news_sources.last_sync_error AS "lastSyncError",
      news_sources.last_item_count AS "lastItemCount",
      COUNT(source_items.id)::int AS "itemCount",
      COUNT(source_items.id) FILTER (WHERE source_items.discovered_at > NOW() - INTERVAL '48 hours')::int AS "newCount"
    FROM news_sources
    LEFT JOIN source_items ON source_items.source_id = news_sources.id
    GROUP BY news_sources.id
  `;
}

export async function storeSourceItems(sourceSlug, items, profile = null) {
  const database = requireDatabase();
  profile ??= await getEditorialProfile();
  const [source] = await database`SELECT id, category FROM news_sources WHERE slug = ${sourceSlug}`;
  if (!source) throw new Error('Fonte não encontrada no banco de dados.');

  const unique = new Map();
  for (const item of items) {
    if (!item.url || !/^https?:\/\//i.test(item.url)) continue;
    const contentHash = createHash('sha256')
      .update(`${item.url}|${item.title}|${item.publishedAt ?? ''}`)
      .digest('hex');
    unique.set(item.url, {
      external_url: item.url,
      title: item.title,
      summary: item.summary ?? '',
      published_at: item.publishedAt,
      image_url: item.imageUrl ?? null,
      categories: item.categories ?? null,
      content_hash: contentHash,
      relevance_score: scoreRelevance({
        title: item.title,
        summary: item.summary,
        categories: item.categories,
        category: source.category,
      }, profile),
    });
  }

  const records = [...unique.values()];
  if (records.length === 0) return { inserted: 0, received: 0 };

  const rows = await database`
    INSERT INTO source_items (
      source_id, external_url, title, summary, published_at, image_url, categories, content_hash, relevance_score, last_seen_at
    )
    SELECT
      ${source.id}::uuid, x.external_url, x.title, x.summary, x.published_at, x.image_url,
      x.categories, x.content_hash, x.relevance_score, NOW()
    FROM jsonb_to_recordset(${JSON.stringify(records)}::jsonb) AS x(
      external_url TEXT,
      title TEXT,
      summary TEXT,
      published_at TIMESTAMPTZ,
      image_url TEXT,
      categories TEXT,
      content_hash TEXT,
      relevance_score INTEGER
    )
    ON CONFLICT (source_id, external_url) DO UPDATE SET
      title = EXCLUDED.title,
      summary = EXCLUDED.summary,
      published_at = EXCLUDED.published_at,
      image_url = COALESCE(EXCLUDED.image_url, source_items.image_url),
      categories = EXCLUDED.categories,
      content_hash = EXCLUDED.content_hash,
      relevance_score = EXCLUDED.relevance_score,
      last_seen_at = NOW()
    RETURNING (xmax = 0) AS inserted
  `;

  return { inserted: rows.filter((row) => row.inserted).length, received: rows.length };
}

export async function markSourceSync(sourceSlug, { error = null, itemCount = 0 }) {
  const database = requireDatabase();
  await database`
    UPDATE news_sources
    SET last_synced_at = NOW(),
        last_sync_error = ${error},
        last_item_count = ${itemCount},
        updated_at = NOW()
    WHERE slug = ${sourceSlug}
  `;
}

export async function listRadarItems({ sourceSlug = null, category = null, onlyUnused = false, includeAll = false, limit = 60 } = {}) {
  const database = requireDatabase();
  const safeLimit = Math.min(Math.max(Number(limit) || 60, 1), 200);
  return database`
    SELECT
      source_items.id,
      source_items.title,
      source_items.summary,
      source_items.external_url AS url,
      source_items.published_at AS "publishedAt",
      source_items.discovered_at AS "discoveredAt",
      source_items.image_url AS "imageUrl",
      source_items.categories,
      source_items.relevance_score AS "relevanceScore",
      news_sources.slug AS "sourceId",
      news_sources.name AS "sourceName",
      news_sources.category,
      news_sources.role,
      EXISTS (
        SELECT 1 FROM content_sources WHERE content_sources.source_item_id = source_items.id
      ) AS used
    FROM source_items
    JOIN news_sources ON news_sources.id = source_items.source_id
    WHERE source_items.is_ignored = FALSE
      AND news_sources.is_active = TRUE
      AND (${includeAll}::boolean = TRUE OR source_items.relevance_score >= ${RELEVANCE_THRESHOLD})
      AND (${sourceSlug}::text IS NULL OR news_sources.slug = ${sourceSlug})
      AND (${category}::text IS NULL OR news_sources.category = ${category})
      AND (${onlyUnused}::boolean = FALSE OR NOT EXISTS (
        SELECT 1 FROM content_sources WHERE content_sources.source_item_id = source_items.id
      ))
    ORDER BY COALESCE(source_items.published_at, source_items.discovered_at) DESC
    LIMIT ${safeLimit}
  `;
}

export async function getSourceItem(id) {
  const database = requireDatabase();
  const [item] = await database`
    SELECT
      source_items.id,
      source_items.title,
      source_items.summary,
      source_items.external_url AS url,
      source_items.published_at AS "publishedAt",
      source_items.image_url AS "imageUrl",
      source_items.categories,
      news_sources.slug AS "sourceId",
      news_sources.name AS "sourceName",
      news_sources.category
    FROM source_items
    JOIN news_sources ON news_sources.id = source_items.source_id
    WHERE source_items.id = ${id}
  `;
  return item ?? null;
}

export async function ignoreSourceItem(id) {
  const database = requireDatabase();
  await database`UPDATE source_items SET is_ignored = TRUE WHERE id = ${id}`;
}

export async function listContentItems() {
  const database = requireDatabase();
  return database`
    SELECT ${contentProjection}
    FROM content_items
    ORDER BY content_items.created_at DESC
  `;
}

export async function getContentItem(id) {
  const database = requireDatabase();
  const [item] = await database`SELECT ${contentProjection} FROM content_items WHERE content_items.id = ${id}`;
  return item ?? null;
}

export async function getSourceContext(contentId) {
  const database = requireDatabase();
  return database`
    SELECT source_items.title, source_items.external_url AS url, source_items.summary, news_sources.name AS "sourceName", news_sources.category
    FROM content_sources
    JOIN source_items ON source_items.id = content_sources.source_item_id
    JOIN news_sources ON news_sources.id = source_items.source_id
    WHERE content_sources.content_item_id = ${contentId}
  `;
}

function normalizeImageUrls(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value
    .map((item) => String(item ?? '').trim())
    .filter((item) => /^(https?:\/\/|\/media\/)/i.test(item)))]
    .slice(0, 10);
}

// Guarda só o estado editável do canvas (nunca imagens em base64).
// O limite evita que um documento malformado estoure a coluna/JSON da API.
function normalizeArtDocument(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  if (value.version !== 1 || !Array.isArray(value.pages)) return null;
  const width = Number(value.width);
  const height = Number(value.height);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 200 || height < 200) return null;
  const pages = value.pages.slice(0, 10).map((page) => ({
    id: String(page?.id ?? ''),
    background: typeof page?.background === 'string' ? page.background : '#121016',
    backgroundImage: typeof page?.backgroundImage === 'string' ? page.backgroundImage : null,
    objects: Array.isArray(page?.objects)
      ? page.objects.filter((object) => object && typeof object === 'object').slice(0, 150)
      : [],
  }));
  const document = { version: 1, width: Math.round(width), height: Math.round(height), pages };
  return JSON.stringify(document).length <= 600_000 ? document : null;
}

export async function createContentItem({ title, contentType, brief, sourceItemId = null, imageUrls = [], artDocument = null }) {
  const database = requireDatabase();
  const images = normalizeImageUrls(imageUrls);
  const art = normalizeArtDocument(artDocument);
  const [created] = await database`
    INSERT INTO content_items (title, content_type, brief, image_url, image_urls, art_document)
    VALUES (${title}, ${contentType}, ${brief}, ${images[0] ?? null}, ${JSON.stringify(images)}::jsonb, ${art ? JSON.stringify(art) : null}::jsonb)
    RETURNING id
  `;
  if (sourceItemId) {
    await database`
      INSERT INTO content_sources (content_item_id, source_item_id)
      VALUES (${created.id}, ${sourceItemId})
      ON CONFLICT DO NOTHING
    `;
  }
  return getContentItem(created.id);
}

export async function attachSourceToContent(contentId, sourceUrl) {
  const database = requireDatabase();
  const [sourceItem] = await database`
    SELECT id FROM source_items WHERE external_url = ${sourceUrl} ORDER BY discovered_at DESC LIMIT 1
  `;
  if (!sourceItem) return false;
  await database`
    INSERT INTO content_sources (content_item_id, source_item_id)
    VALUES (${contentId}, ${sourceItem.id})
    ON CONFLICT DO NOTHING
  `;
  return true;
}

export async function updateContentItemDetails(id, fields) {
  const database = requireDatabase();
  const {
    title,
    brief,
    headline = null,
    caption = null,
    hashtags = null,
    script = null,
    artPrompt = null,
    artDocument = null,
    imageUrl = null,
    imageUrls = null,
    videoUrl = null,
    generationProvider = null,
  } = fields;
  const images = Array.isArray(imageUrls) ? normalizeImageUrls(imageUrls) : null;
  const hasImages = images !== null;
  const nextImageUrl = hasImages ? (images[0] ?? null) : imageUrl;
  const art = normalizeArtDocument(artDocument);

  await database`
    UPDATE content_items
    SET title = ${title},
        brief = ${brief},
        headline = COALESCE(${headline}, headline),
        caption = COALESCE(${caption}, caption),
        hashtags = COALESCE(${hashtags}, hashtags),
        script = COALESCE(${script}, script),
        art_prompt = COALESCE(${artPrompt}, art_prompt),
        art_document = COALESCE(${art ? JSON.stringify(art) : null}::jsonb, art_document),
        image_url = CASE WHEN ${hasImages} THEN ${nextImageUrl} ELSE COALESCE(${imageUrl}, image_url) END,
        image_urls = CASE WHEN ${hasImages} THEN ${JSON.stringify(images ?? [])}::jsonb ELSE image_urls END,
        video_url = COALESCE(${videoUrl}, video_url),
        generation_provider = COALESCE(${generationProvider}, generation_provider),
        updated_at = NOW()
    WHERE id = ${id}
  `;
  return getContentItem(id);
}

export async function updateContentItemStatus(id, status, scheduledAt, autoPublish = null) {
  const database = requireDatabase();
  await database`
    UPDATE content_items
    SET status = ${status},
        scheduled_at = ${scheduledAt},
        auto_publish = COALESCE(${autoPublish}, auto_publish),
        approved_at = CASE WHEN ${status} = 'approved' THEN NOW() ELSE approved_at END,
        published_at = CASE WHEN ${status} = 'published' THEN COALESCE(published_at, NOW()) ELSE published_at END,
        publish_error = CASE WHEN ${status} = 'failed' THEN publish_error ELSE NULL END,
        publish_claimed_at = NULL,
        updated_at = NOW()
    WHERE id = ${id}
  `;
  return getContentItem(id);
}

export async function deleteContentItem(id) {
  const database = requireDatabase();
  const rows = await database`
    DELETE FROM content_items
    WHERE id = ${id} AND status <> 'published'
    RETURNING id
  `;
  return rows.length > 0;
}

export async function deleteUnpublishedContentItems() {
  const database = requireDatabase();
  const rows = await database`
    DELETE FROM content_items
    WHERE status <> 'published'
    RETURNING id
  `;
  return rows.length;
}

export async function updateContentSchedule(id, scheduledAt, autoPublish = false) {
  const database = requireDatabase();
  await database`
    UPDATE content_items
    SET scheduled_at = ${scheduledAt},
        auto_publish = ${autoPublish},
        status = CASE WHEN status IN ('draft', 'review', 'approved') THEN 'scheduled' ELSE status END,
        approved_at = COALESCE(approved_at, NOW()),
        publish_claimed_at = NULL,
        updated_at = NOW()
    WHERE id = ${id}
  `;
  return getContentItem(id);
}

// Reserva atomicamente a próxima pauta da fila antes de chamar a Graph API.
// Sem essa reserva, dois ticks do intervalo (ou duas instâncias do serviço)
// poderiam publicar o mesmo post duas vezes.
export async function claimDuePublication(staleAfterMinutes = 10) {
  const database = requireDatabase();
  const rows = await database`
    WITH candidate AS (
      SELECT id
      FROM content_items
      WHERE status = 'scheduled'
        AND auto_publish = TRUE
        AND scheduled_at IS NOT NULL
        AND scheduled_at <= NOW()
        AND (
          publish_claimed_at IS NULL
          OR publish_claimed_at < NOW() - (${staleAfterMinutes}::int * INTERVAL '1 minute')
        )
      ORDER BY scheduled_at ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    UPDATE content_items ci
    SET publish_claimed_at = NOW(),
        updated_at = NOW()
    FROM candidate
    WHERE ci.id = candidate.id
    RETURNING ci.id
  `;
  if (!rows.length) return null;
  return getContentItem(rows[0].id);
}

export async function claimPublicationForManual(id, staleAfterMinutes = 3) {
  const database = requireDatabase();
  const rows = await database`
    UPDATE content_items
    SET publish_claimed_at = NOW(),
        updated_at = NOW()
    WHERE id = ${id}
      AND status <> 'published'
      AND (
        publish_claimed_at IS NULL
        OR publish_claimed_at < NOW() - (${staleAfterMinutes}::int * INTERVAL '1 minute')
      )
    RETURNING id
  `;
  return rows.length > 0;
}

export async function releasePublicationClaim(id) {
  const database = requireDatabase();
  await database`UPDATE content_items SET publish_claimed_at = NULL WHERE id = ${id}`;
}

export async function markPublishResult(id, { mediaId = null, error = null }) {
  const database = requireDatabase();
  await database`
    UPDATE content_items
    SET status = ${error ? 'failed' : 'published'},
        published_media_id = ${mediaId},
        published_at = CASE WHEN ${Boolean(error)} THEN published_at ELSE NOW() END,
        publish_error = ${error},
        publish_claimed_at = NULL,
        updated_at = NOW()
    WHERE id = ${id}
  `;
  return getContentItem(id);
}

export async function getStats() {
  const database = requireDatabase();
  const [totals] = await database`
    SELECT
      (SELECT COUNT(*)::int FROM content_items) AS "totalContent",
      (SELECT COUNT(*)::int FROM content_items WHERE status IN ('draft', 'review')) AS "inProgress",
      (SELECT COUNT(*)::int FROM content_items WHERE status = 'approved') AS "approved",
      (SELECT COUNT(*)::int FROM content_items WHERE status = 'scheduled') AS "scheduled",
      (SELECT COUNT(*)::int FROM content_items WHERE status = 'published') AS "published",
      (SELECT COUNT(*)::int FROM source_items si JOIN news_sources ns ON ns.id = si.source_id WHERE si.relevance_score >= ${RELEVANCE_THRESHOLD} AND ns.is_active = TRUE) AS "radarTotal",
      (SELECT COUNT(*)::int FROM source_items si JOIN news_sources ns ON ns.id = si.source_id WHERE si.relevance_score < ${RELEVANCE_THRESHOLD} AND ns.is_active = TRUE) AS "radarHidden",
      (SELECT COUNT(*)::int FROM source_items si JOIN news_sources ns ON ns.id = si.source_id WHERE si.discovered_at > NOW() - INTERVAL '24 hours' AND si.relevance_score >= ${RELEVANCE_THRESHOLD} AND ns.is_active = TRUE) AS "radarNew",
      (SELECT COUNT(*)::int FROM news_sources WHERE is_active = TRUE) AS "activeSources"
  `;
  const byFormat = await database`
    SELECT content_type AS format, COUNT(*)::int AS count
    FROM content_items
    GROUP BY content_type
  `;
  const byCategory = await database`
    SELECT news_sources.category, COUNT(DISTINCT content_items.id)::int AS count
    FROM content_items
    JOIN content_sources ON content_sources.content_item_id = content_items.id
    JOIN source_items ON source_items.id = content_sources.source_item_id
    JOIN news_sources ON news_sources.id = source_items.source_id
    GROUP BY news_sources.category
  `;
  return { ...totals, byFormat, byCategory };
}
