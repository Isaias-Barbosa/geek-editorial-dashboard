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

if (key.startsWith('sb_publishable_')) {
  console.error(
    'A chave em SUPABASE_SERVICE_ROLE_KEY é a publishable key. Use a secret key do Supabase ' +
      '(Project Settings → API Keys → secret / service_role), que pode criar buckets e enviar arquivos.',
  );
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

// A API devolve 400 "Bucket not found" para bucket inexistente em algumas versões,
// então listar os buckets é mais confiável do que consultar um bucket específico.
const list = await fetch(`${url}/storage/v1/bucket`, { headers });
if (!list.ok) {
  console.error(`Não foi possível consultar os buckets (${list.status})${await readError(list)}`);
  process.exit(1);
}
const buckets = await list.json().catch(() => []);
const existing = Array.isArray(buckets) ? buckets.find((item) => item.id === bucket || item.name === bucket) : null;

if (existing) {
  if (existing.public) {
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
