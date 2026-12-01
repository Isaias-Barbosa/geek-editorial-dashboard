import Parser from 'rss-parser';

const parser = new Parser({
  timeout: 18_000,
  headers: {
    'User-Agent': 'Mozilla/5.0 (compatible; NexoGeek/1.0; +https://github.com/Isaias-Barbosa/geek-editorial-dashboard)',
    Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*',
  },
  customFields: {
    item: [
      ['media:content', 'mediaContent'],
      ['media:thumbnail', 'mediaThumbnail'],
      ['content:encoded', 'contentEncoded'],
    ],
  },
});

const entities = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
};

export function cleanText(value, maxLength = 420) {
  if (!value) return '';
  const withoutTags = String(value)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, (entity) => entities[entity.toLowerCase()] ?? ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return withoutTags.length > maxLength ? `${withoutTags.slice(0, maxLength - 1).trimEnd()}…` : withoutTags;
}

function firstUrl(...values) {
  for (const value of values) {
    const candidate = Array.isArray(value) ? value[0] : value;
    const raw = typeof candidate === 'string' ? candidate : candidate?.url ?? candidate?.$?.url;
    if (typeof raw !== 'string') continue;
    const url = raw.replace(/&amp;/gi, '&').replace(/&quot;/gi, '"').replace(/&#0*38;/g, '&');
    if (/^https?:\/\//i.test(url)) return url;
  }
  return null;
}

function imageFromHtml(html) {
  if (!html) return null;
  const match = String(html).match(/<img[^>]+src=["']([^"']+)["']/i);
  return match && /^https?:\/\//i.test(match[1]) ? match[1] : null;
}

function itemImage(item) {
  return firstUrl(
    item.enclosure?.url,
    item.mediaContent,
    item.mediaThumbnail,
    item.image,
    imageFromHtml(item.contentEncoded),
    imageFromHtml(item.content),
    imageFromHtml(item.summary),
  );
}

function itemCategories(item) {
  const raw = item.categories ?? [];
  const values = Array.isArray(raw) ? raw : [raw];
  const tags = values
    .map((value) => (typeof value === 'string' ? value : value?._ ?? value?.term ?? value?.name ?? ''))
    .map((value) => cleanText(value, 40))
    .filter(Boolean);
  return [...new Set(tags)].slice(0, 6).join(', ');
}

export async function fetchFeed(source, { limit = 15 } = {}) {
  const feed = await parser.parseURL(source.feedUrl);
  const items = (feed.items ?? [])
    .slice(0, limit)
    .map((item) => {
      const url = item.link ?? item.guid ?? '';
      if (!url) return null;
      const publishedAt = item.isoDate ?? item.pubDate ?? null;
      return {
        title: cleanText(item.title ?? 'Sem título', 240),
        url,
        publishedAt: publishedAt ? new Date(publishedAt).toISOString() : null,
        summary: cleanText(item.contentSnippet ?? item.summary ?? item.content ?? item.contentEncoded, 420),
        imageUrl: itemImage(item),
        categories: itemCategories(item),
      };
    })
    .filter(Boolean);

  return { title: cleanText(feed.title ?? source.name, 120), items };
}

export async function mapWithConcurrency(items, concurrency, handler) {
  const results = new Array(items.length);
  let cursor = 0;

  async function worker() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await handler(items[index], index);
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}
