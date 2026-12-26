import Parser from 'rss-parser';
import { buildProfile } from '../server/profiles.mjs';

const niche = process.argv[2] || process.env.EDITORIAL_NICHE || 'geek';
const profile = buildProfile({ niche });

const parser = new Parser({
  timeout: 20_000,
  headers: { 'User-Agent': 'Mozilla/5.0 (compatible; EditorialDashboard/1.0)' },
});

const feeds = profile.sources.filter((source) => source.type === 'rss' && source.status === 'active');
const limit = Number(process.env.CONCURRENCY ?? 6);
let cursor = 0;
const results = new Array(feeds.length);

async function worker() {
  while (cursor < feeds.length) {
    const index = cursor;
    cursor += 1;
    const source = feeds[index];
    const started = Date.now();
    try {
      const feed = await parser.parseURL(source.feedUrl);
      results[index] = {
        ok: true,
        source,
        items: feed.items?.length ?? 0,
        ms: Date.now() - started,
      };
    } catch (error) {
      results[index] = {
        ok: false,
        source,
        error: error instanceof Error ? error.message.slice(0, 120) : 'erro desconhecido',
        ms: Date.now() - started,
      };
    }
  }
}

await Promise.all(Array.from({ length: Math.min(limit, feeds.length) }, worker));

const ok = results.filter((result) => result.ok);
const failed = results.filter((result) => !result.ok);

for (const result of results) {
  const status = result.ok ? 'OK  ' : 'FALHA';
  const detail = result.ok ? `${String(result.items).padStart(3)} itens` : result.error;
  console.log(`${status} ${result.source.category.padEnd(8)} ${result.source.name.padEnd(28)} ${detail}`);
}

console.log(`\n${ok.length}/${results.length} feeds responderam.`);
if (failed.length) {
  console.log(`Falhas: ${failed.map((result) => result.source.id).join(', ')}`);
  process.exitCode = 1;
}
