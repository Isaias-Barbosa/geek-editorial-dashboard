// Recalcula a afinidade editorial das manchetes já gravadas no radar.
// Uso: npm run radar:backfill
import 'dotenv/config';
import { databaseConfigured, sql } from '../server/db.mjs';
import { ensureSchema } from '../server/migrate.mjs';
import { scoreRelevance } from '../server/relevance.mjs';

if (!databaseConfigured || !sql) {
  console.error('DATABASE_URL não configurada. Nada para atualizar.');
  process.exit(1);
}

await ensureSchema();

const rows = await sql`
  SELECT source_items.id, source_items.title, source_items.summary, source_items.categories,
         news_sources.category
  FROM source_items
  JOIN news_sources ON news_sources.id = source_items.source_id
`;

const scored = rows.map((row) => ({
  id: row.id,
  relevance_score: scoreRelevance(row),
}));

let updated = 0;
const batchSize = 250;
for (let index = 0; index < scored.length; index += batchSize) {
  const batch = scored.slice(index, index + batchSize);
  await sql`
    UPDATE source_items
    SET relevance_score = x.relevance_score
    FROM jsonb_to_recordset(${JSON.stringify(batch)}::jsonb) AS x(id UUID, relevance_score INTEGER)
    WHERE source_items.id = x.id
  `;
  updated += batch.length;
}

const [summary] = await sql`
  SELECT COUNT(*)::int AS total,
         COUNT(*) FILTER (WHERE relevance_score >= 35)::int AS visible,
         COUNT(*) FILTER (WHERE relevance_score < 35)::int AS hidden
  FROM source_items
`;

console.log(`Afinidade recalculada: ${updated} manchetes.`);
console.log(`Radar: ${summary.visible} visíveis · ${summary.hidden} ocultas de ${summary.total}.`);
