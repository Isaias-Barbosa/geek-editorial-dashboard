import { createHash } from 'node:crypto';
import { sql } from './db.mjs';
import { sources } from './sources.mjs';

function requireDatabase() {
  if (!sql) throw new Error('Banco de dados não configurado.');
  return sql;
}

export async function ensureSources() {
  const database = requireDatabase();
  await Promise.all(sources.map((source) => database`
    INSERT INTO news_sources (slug, name, source_type, role, feed_url, language, is_active)
    VALUES (${source.id}, ${source.name}, ${source.type}, ${source.role}, ${source.feedUrl ?? null}, ${source.language}, ${source.status === 'active'})
    ON CONFLICT (slug) DO UPDATE SET
      name = EXCLUDED.name,
      source_type = EXCLUDED.source_type,
      role = EXCLUDED.role,
      feed_url = EXCLUDED.feed_url,
      language = EXCLUDED.language,
      is_active = EXCLUDED.is_active,
      updated_at = NOW()
  `));
}

export async function storeSourceItems(sourceSlug, items) {
  const database = requireDatabase();
  const [source] = await database`SELECT id FROM news_sources WHERE slug = ${sourceSlug}`;
  if (!source) throw new Error('Fonte não encontrada no banco de dados.');

  await Promise.all(items.filter((item) => item.url).map((item) => {
    const contentHash = createHash('sha256').update(`${item.url}|${item.title}|${item.publishedAt ?? ''}`).digest('hex');
    return database`
      INSERT INTO source_items (source_id, external_url, title, summary, published_at, content_hash)
      VALUES (${source.id}, ${item.url}, ${item.title}, ${item.summary}, ${item.publishedAt}, ${contentHash})
      ON CONFLICT (source_id, external_url) DO UPDATE SET
        title = EXCLUDED.title,
        summary = EXCLUDED.summary,
        published_at = EXCLUDED.published_at,
        content_hash = EXCLUDED.content_hash
    `;
  }));
}

export async function listContentItems() {
  const database = requireDatabase();
  return database`
    SELECT
      content_items.id,
      content_items.title,
      content_items.content_type AS "contentType",
      content_items.status,
      content_items.brief,
      content_items.scheduled_at AS "scheduledAt",
      COUNT(content_sources.source_item_id)::int AS "sourceCount"
    FROM content_items
    LEFT JOIN content_sources ON content_sources.content_item_id = content_items.id
    GROUP BY content_items.id
    ORDER BY content_items.created_at DESC
  `;
}

export async function createContentItem({ title, contentType, brief }) {
  const database = requireDatabase();
  const [item] = await database`
    INSERT INTO content_items (title, content_type, brief)
    VALUES (${title}, ${contentType}, ${brief})
    RETURNING id, title, content_type AS "contentType", status, brief, scheduled_at AS "scheduledAt", (SELECT COUNT(*)::int FROM content_sources WHERE content_item_id = content_items.id) AS "sourceCount"
  `;
  return item;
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

export async function updateContentItemDetails(id, { title, brief }) {
  const database = requireDatabase();
  const [item] = await database`
    UPDATE content_items
    SET title = ${title}, brief = ${brief}, updated_at = NOW()
    WHERE id = ${id}
    RETURNING id, title, content_type AS "contentType", status, brief, scheduled_at AS "scheduledAt", (SELECT COUNT(*)::int FROM content_sources WHERE content_item_id = content_items.id) AS "sourceCount"
  `;
  return item ?? null;
}

export async function updateContentItemStatus(id, status, scheduledAt) {
  const database = requireDatabase();
  const [item] = await database`
    UPDATE content_items
    SET
      status = ${status},
      scheduled_at = ${scheduledAt},
      approved_at = CASE WHEN ${status} = 'approved' THEN NOW() ELSE approved_at END,
      updated_at = NOW()
    WHERE id = ${id}
    RETURNING id, title, content_type AS "contentType", status, brief, scheduled_at AS "scheduledAt", (SELECT COUNT(*)::int FROM content_sources WHERE content_item_id = content_items.id) AS "sourceCount"
  `;
  return item ?? null;
}
