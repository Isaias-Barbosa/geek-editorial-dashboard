import 'dotenv/config';

// Cria (ou torna público) o bucket do Supabase Storage usado pelos vídeos.
// Rode uma vez depois de preencher SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY:
//   npm run storage:setup
const url = (process.env.SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
const key = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
const bucket = (process.env.SUPABASE_STORAGE_BUCKET ?? 'media').trim() || 'media';

if (!url || !key) {
  console.error('Preencha SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env antes de rodar o script.');
  process.exit(1);
}

const headers = {
  Authorization: `Bearer ${key}`,
  apikey: key,
  'Content-Type': 'application/json',
};

async function readError(response) {
  const detail = await response.text().catch(() => '');
  return detail ? `: ${detail.slice(0, 240)}` : '.';
}

const existing = await fetch(`${url}/storage/v1/bucket/${encodeURIComponent(bucket)}`, { headers });

if (existing.ok) {
  const info = await existing.json().catch(() => ({}));
  if (info.public) {
    console.log(`Bucket "${bucket}" já existe e é público. Nada a fazer.`);
    process.exit(0);
  }

  const updated = await fetch(`${url}/storage/v1/bucket/${encodeURIComponent(bucket)}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ public: true }),
  });
  if (!updated.ok) {
    console.error(`Não foi possível tornar o bucket público (${updated.status})${await readError(updated)}`);
    process.exit(1);
  }
  console.log(`Bucket "${bucket}" agora é público. Os vídeos já podem ser baixados pela Meta.`);
  process.exit(0);
}

if (existing.status !== 404) {
  console.error(`Não foi possível consultar o bucket (${existing.status})${await readError(existing)}`);
  process.exit(1);
}

const created = await fetch(`${url}/storage/v1/bucket`, {
  method: 'POST',
  headers,
  body: JSON.stringify({ id: bucket, name: bucket, public: true }),
});
if (!created.ok) {
  console.error(`Não foi possível criar o bucket (${created.status})${await readError(created)}`);
  process.exit(1);
}

console.log(`Bucket público "${bucket}" criado. Os vídeos já podem ser enviados pelo painel.`);
