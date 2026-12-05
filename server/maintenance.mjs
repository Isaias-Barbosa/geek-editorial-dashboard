import { sql } from './db.mjs';
import { deleteMedia } from './media.mjs';
import { ensureSchema } from './migrate.mjs';
import { r2Configured, supabaseConfigured } from './storage.mjs';

function clampNumber(value, fallback, min, max) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(Math.max(parsed, min), max);
}

const afterHours = clampNumber(process.env.MEDIA_CLEANUP_AFTER_HOURS, 24, 0, 24 * 30);
const orphanDays = clampNumber(process.env.MEDIA_ORPHAN_DAYS, 7, 1, 365);
const intervalHours = clampNumber(process.env.MEDIA_CLEANUP_INTERVAL_HOURS, 24, 1, 24 * 7);
const cleanupEnabled = process.env.MEDIA_CLEANUP_ENABLED !== 'false';

export function maintenanceConfig() {
  return { enabled: cleanupEnabled, afterHours, orphanDays, intervalHours, r2Configured, supabaseConfigured };
}

async function readSetting(key) {
  const [row] = await sql`SELECT value FROM app_settings WHERE key = ${key} LIMIT 1`;
  return row?.value ?? null;
}

async function writeSetting(key, value) {
  await sql`
    INSERT INTO app_settings (key, value, updated_at)
    VALUES (${key}, ${value}, NOW())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
  `;
}

function parseSummary(value) {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

async function countReferences(mediaId, mediaUrl, contentId) {
  const [row] = await sql`
    SELECT (
      (SELECT COUNT(*)::int
       FROM content_items c
       WHERE c.id <> ${contentId}
         AND (
           c.image_url = ${mediaUrl}
           OR c.video_url = ${mediaUrl}
           OR position(${mediaId}::text in COALESCE(c.image_url, '')) > 0
           OR position(${mediaId}::text in COALESCE(c.video_url, '')) > 0
           OR position(${mediaId}::text in COALESCE(c.image_urls::text, '')) > 0
         ))
      +
      (SELECT COUNT(*)::int
       FROM media_assets a
       WHERE a.storage_url = ${mediaUrl}
         OR position(${mediaId}::text in a.storage_url) > 0)
    ) AS count
  `;
  return Number(row?.count ?? 0);
}

// Remove os vídeos de pautas publicadas há mais tempo que a retenção.
// A cópia oficial já está no Instagram; aqui liberamos Neon e R2.
async function cleanupPublishedVideos(effectiveAfterHours) {
  const rows = await sql`
    SELECT DISTINCT
      c.id AS "contentId",
      c.video_url AS "videoUrl",
      m.id AS "mediaId",
      m.storage,
      m.object_key AS "objectKey"
    FROM content_items c
    LEFT JOIN media_files m
      ON c.video_url = m.public_url
      OR position(m.id::text in c.video_url) > 0
    WHERE c.status = 'published'
      AND c.video_url IS NOT NULL
      AND c.video_url <> ''
      AND c.published_at IS NOT NULL
      AND c.published_at < NOW() - (${effectiveAfterHours}::int * INTERVAL '1 hour')
    ORDER BY c.id
  `;

  const result = { videosRemoved: 0, videosArchived: 0, failures: 0 };

  for (const row of rows) {
    try {
      if (row.mediaId) {
        const references = await countReferences(row.mediaId, row.videoUrl, row.contentId);
        if (references === 0) {
          const removed = await deleteMedia(row.mediaId);
          if (removed) result.videosRemoved += 1;
          else result.videosArchived += 1;
        } else {
          // Outra pauta ainda usa a mídia: preserva o arquivo, só limpa esta pauta.
          result.videosArchived += 1;
        }
      } else if (/\/media\/[0-9a-f-]{36}(?:\.[a-z0-9]+)?$/i.test(row.videoUrl)) {
        // O arquivo já não existe; apaga apenas o link quebrado.
        result.videosArchived += 1;
      } else {
        // URL externa (fora do painel): não temos como remover os bytes.
        continue;
      }

      await sql`
        UPDATE content_items
        SET video_url = NULL, updated_at = NOW()
        WHERE id = ${row.contentId}
      `;
    } catch (error) {
      result.failures += 1;
      console.error(`[limpeza] falha ao remover vídeo da pauta ${row.contentId}:`, error);
    }
  }

  return result;
}

// Mídias sem nenhuma pauta/asset apontando para elas e mais velhas que a carência.
async function cleanupOrphanMedia() {
  const rows = await sql`
    SELECT m.id, m.storage, m.object_key AS "objectKey"
    FROM media_files m
    WHERE m.created_at < NOW() - (${orphanDays}::int * INTERVAL '1 day')
      AND NOT EXISTS (
        SELECT 1 FROM content_items c
        WHERE c.image_url = m.public_url
          OR c.video_url = m.public_url
          OR position(m.id::text in COALESCE(c.image_url, '')) > 0
          OR position(m.id::text in COALESCE(c.video_url, '')) > 0
          OR position(m.id::text in COALESCE(c.image_urls::text, '')) > 0
      )
      AND NOT EXISTS (
        SELECT 1 FROM media_assets a
        WHERE a.storage_url = m.public_url
          OR position(m.id::text in a.storage_url) > 0
      )
    ORDER BY m.created_at ASC
    LIMIT 100
  `;

  let removed = 0;
  let failures = 0;
  for (const row of rows) {
    try {
      if (await deleteMedia(row.id)) removed += 1;
    } catch (error) {
      failures += 1;
      console.error(`[limpeza] falha ao remover mídia órfã ${row.id}:`, error);
    }
  }
  return { orphansRemoved: removed, failures };
}

export async function runMediaCleanup({ force = false } = {}) {
  await ensureSchema();
  const effectiveAfterHours = force ? 0 : afterHours;
  const ranAt = new Date().toISOString();

  const videos = await cleanupPublishedVideos(effectiveAfterHours);
  const orphans = await cleanupOrphanMedia();
  const summary = {
    ranAt,
    forced: force,
    afterHours: effectiveAfterHours,
    orphanDays,
    videosRemoved: videos.videosRemoved,
    videosArchived: videos.videosArchived,
    orphansRemoved: orphans.orphansRemoved,
    failures: videos.failures + orphans.failures,
  };

  await writeSetting('media_cleanup_last_run', ranAt);
  await writeSetting('media_cleanup_last_summary', JSON.stringify(summary));
  console.log(
    `[limpeza] ${summary.videosRemoved} vídeo(s) publicado(s) removido(s), `
    + `${summary.orphansRemoved} órfão(s), ${summary.failures} falha(s)`,
  );
  return summary;
}

let cleanupInFlight = null;

export async function maybeRunDailyCleanup() {
  if (!cleanupEnabled) return null;
  if (cleanupInFlight) return cleanupInFlight;

  cleanupInFlight = (async () => {
    await ensureSchema();
    const lastRun = await readSetting('media_cleanup_last_run');
    const lastMs = lastRun ? Date.parse(lastRun) : Number.NaN;
    const reference = Number.isFinite(lastMs) ? lastMs : 0;
    if (Date.now() - reference < intervalHours * 3_600_000) return null;
    return runMediaCleanup();
  })().finally(() => {
    cleanupInFlight = null;
  });

  return cleanupInFlight;
}

export async function getMaintenanceStatus() {
  await ensureSchema();
  const [lastRunRow] = await sql`SELECT value FROM app_settings WHERE key = 'media_cleanup_last_run' LIMIT 1`;
  const [lastSummaryRow] = await sql`SELECT value FROM app_settings WHERE key = 'media_cleanup_last_summary' LIMIT 1`;
  const storageRows = await sql`
    SELECT storage, COUNT(*)::int AS count, COALESCE(SUM(byte_size), 0)::bigint AS bytes
    FROM media_files
    GROUP BY storage
  `;
  const [pending] = await sql`
    SELECT COUNT(*)::int AS count
    FROM content_items c
    WHERE c.status = 'published'
      AND c.video_url IS NOT NULL
      AND c.video_url <> ''
      AND (
        position('/media/' in c.video_url) > 0
        OR EXISTS (
          SELECT 1 FROM media_files m
          WHERE c.video_url = m.public_url
             OR position(m.id::text in c.video_url) > 0
        )
      )
  `;

  const media = {
    totalCount: 0,
    totalBytes: 0,
    r2Count: 0,
    r2Bytes: 0,
    supabaseCount: 0,
    supabaseBytes: 0,
    dbCount: 0,
    dbBytes: 0,
    pendingPublishedVideos: Number(pending?.count ?? 0),
  };
  for (const row of storageRows) {
    const count = Number(row.count ?? 0);
    const bytes = Number(row.bytes ?? 0);
    media.totalCount += count;
    media.totalBytes += bytes;
    if (row.storage === 'r2') {
      media.r2Count = count;
      media.r2Bytes = bytes;
    } else if (row.storage === 'supabase') {
      media.supabaseCount = count;
      media.supabaseBytes = bytes;
    } else {
      media.dbCount += count;
      media.dbBytes += bytes;
    }
  }

  return {
    ...maintenanceConfig(),
    lastRunAt: lastRunRow?.value ?? null,
    lastSummary: parseSummary(lastSummaryRow?.value),
    media,
  };
}
