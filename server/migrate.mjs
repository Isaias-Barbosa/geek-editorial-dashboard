import { databaseConfigured, sql } from './db.mjs';

let migration;

async function applyMigrations() {
  if (!databaseConfigured || !sql) return false;

  // news_sources: metadados do catálogo editorial e estado da última sincronização.
  await sql`ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS category TEXT`;
  await sql`ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS region TEXT`;
  await sql`ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS website TEXT`;
  await sql`ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS last_synced_at TIMESTAMPTZ`;
  await sql`ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS last_sync_error TEXT`;
  await sql`ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS last_item_count INTEGER`;

  // source_items: imagem de capa, categorias do feed e controle de descarte no radar.
  await sql`ALTER TABLE source_items ADD COLUMN IF NOT EXISTS image_url TEXT`;
  await sql`ALTER TABLE source_items ADD COLUMN IF NOT EXISTS categories TEXT`;
  await sql`ALTER TABLE source_items ADD COLUMN IF NOT EXISTS is_ignored BOOLEAN NOT NULL DEFAULT FALSE`;
  await sql`ALTER TABLE source_items ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`;
  await sql`ALTER TABLE source_items ADD COLUMN IF NOT EXISTS relevance_score INTEGER NOT NULL DEFAULT 50`;

  // content_items: campos de produção do estúdio e publicação.
  await sql`ALTER TABLE content_items ADD COLUMN IF NOT EXISTS headline TEXT`;
  await sql`ALTER TABLE content_items ADD COLUMN IF NOT EXISTS caption TEXT`;
  await sql`ALTER TABLE content_items ADD COLUMN IF NOT EXISTS hashtags TEXT`;
  await sql`ALTER TABLE content_items ADD COLUMN IF NOT EXISTS script TEXT`;
  await sql`ALTER TABLE content_items ADD COLUMN IF NOT EXISTS art_prompt TEXT`;
  await sql`ALTER TABLE content_items ADD COLUMN IF NOT EXISTS art_document JSONB`;
  await sql`ALTER TABLE content_items ADD COLUMN IF NOT EXISTS image_url TEXT`;
  await sql`ALTER TABLE content_items ADD COLUMN IF NOT EXISTS image_urls JSONB NOT NULL DEFAULT '[]'::jsonb`;
  await sql`ALTER TABLE content_items ADD COLUMN IF NOT EXISTS video_url TEXT`;
  await sql`ALTER TABLE content_items ADD COLUMN IF NOT EXISTS auto_publish BOOLEAN NOT NULL DEFAULT FALSE`;
  await sql`ALTER TABLE content_items ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ`;
  await sql`ALTER TABLE content_items ADD COLUMN IF NOT EXISTS publish_error TEXT`;
  await sql`ALTER TABLE content_items ADD COLUMN IF NOT EXISTS publish_claimed_at TIMESTAMPTZ`;
  await sql`ALTER TABLE content_items ADD COLUMN IF NOT EXISTS generation_provider TEXT`;

  // Novos formatos (arte) e estados de publicação (publicado/falhou).
  await sql`ALTER TABLE content_items DROP CONSTRAINT IF EXISTS content_items_content_type_check`;
  await sql`ALTER TABLE content_items ADD CONSTRAINT content_items_content_type_check CHECK (content_type IN ('carousel', 'reel', 'news', 'comparison', 'art'))`;
  await sql`ALTER TABLE content_items DROP CONSTRAINT IF EXISTS content_items_status_check`;
  await sql`ALTER TABLE content_items ADD CONSTRAINT content_items_status_check CHECK (status IN ('draft', 'review', 'approved', 'scheduled', 'published', 'failed'))`;

  // media_files: metadados de imagem/vídeo. Imagens pequenas podem ficar no
  // próprio Neon; vídeos vão para o Cloudflare R2 e só a referência fica aqui.
  await sql`
    CREATE TABLE IF NOT EXISTS media_files (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      filename TEXT,
      mime_type TEXT NOT NULL,
      byte_size INTEGER NOT NULL,
      data BYTEA,
      storage TEXT NOT NULL DEFAULT 'db',
      object_key TEXT,
      public_url TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`ALTER TABLE media_files ALTER COLUMN data DROP NOT NULL`;
  await sql`ALTER TABLE media_files ADD COLUMN IF NOT EXISTS storage TEXT NOT NULL DEFAULT 'db'`;
  await sql`ALTER TABLE media_files ADD COLUMN IF NOT EXISTS object_key TEXT`;
  await sql`ALTER TABLE media_files ADD COLUMN IF NOT EXISTS public_url TEXT`;
  await sql`CREATE INDEX IF NOT EXISTS media_files_created_at_idx ON media_files (created_at DESC)`;

  // Preferências internas do painel (ex.: data da última limpeza de mídia).
  await sql`
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`CREATE INDEX IF NOT EXISTS source_items_published_at_idx ON source_items (published_at DESC)`;
  await sql`CREATE INDEX IF NOT EXISTS source_items_relevance_idx ON source_items (relevance_score DESC, published_at DESC)`;
  await sql`CREATE INDEX IF NOT EXISTS content_items_auto_publish_idx ON content_items (status, auto_publish, scheduled_at)`;

  return true;
}

export function ensureSchema() {
  if (!migration) {
    migration = applyMigrations().catch((error) => {
      migration = undefined;
      throw error;
    });
  }
  return migration;
}
