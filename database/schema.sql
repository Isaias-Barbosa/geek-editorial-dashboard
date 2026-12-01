CREATE TABLE IF NOT EXISTS news_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('rss', 'manual', 'social')),
  role TEXT NOT NULL CHECK (role IN ('primary', 'editorial', 'watch')),
  feed_url TEXT,
  language TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS source_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id UUID NOT NULL REFERENCES news_sources(id) ON DELETE CASCADE,
  external_url TEXT NOT NULL,
  external_id TEXT,
  title TEXT NOT NULL,
  summary TEXT,
  published_at TIMESTAMPTZ,
  discovered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  content_hash TEXT NOT NULL,
  UNIQUE (source_id, external_url)
);

CREATE TABLE IF NOT EXISTS content_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  content_type TEXT NOT NULL CHECK (content_type IN ('carousel', 'reel', 'news', 'comparison')),
  status TEXT NOT NULL CHECK (status IN ('draft', 'review', 'approved', 'scheduled', 'published', 'failed')) DEFAULT 'draft',
  brief TEXT NOT NULL,
  caption TEXT,
  scheduled_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  published_media_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS content_sources (
  content_item_id UUID NOT NULL REFERENCES content_items(id) ON DELETE CASCADE,
  source_item_id UUID NOT NULL REFERENCES source_items(id) ON DELETE RESTRICT,
  is_primary_confirmation BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (content_item_id, source_item_id)
);

CREATE TABLE IF NOT EXISTS media_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content_item_id UUID NOT NULL REFERENCES content_items(id) ON DELETE CASCADE,
  asset_type TEXT NOT NULL CHECK (asset_type IN ('image', 'video', 'voice', 'music', 'cover')),
  storage_url TEXT NOT NULL,
  source_url TEXT,
  license_name TEXT NOT NULL,
  license_checked_at TIMESTAMPTZ NOT NULL,
  commercial_use_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS source_items_discovered_at_idx ON source_items (discovered_at DESC);
CREATE INDEX IF NOT EXISTS content_items_status_scheduled_at_idx ON content_items (status, scheduled_at);
