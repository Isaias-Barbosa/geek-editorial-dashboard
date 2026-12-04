import { AwsClient } from 'aws4fetch';

// Cloudflare R2 é S3-compatível. As credenciais ficam só no servidor.
const accountId = (process.env.R2_ACCOUNT_ID ?? '').trim();
const accessKeyId = (process.env.R2_ACCESS_KEY_ID ?? '').trim();
const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY ?? '').trim();
const bucket = (process.env.R2_BUCKET ?? '').trim();
const publicBase = (process.env.R2_PUBLIC_BASE_URL ?? '').trim().replace(/\/+$/, '');
const endpoint = (process.env.R2_ENDPOINT ?? (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : ''))
  .trim()
  .replace(/\/+$/, '');

export const r2Configured = Boolean(endpoint && accessKeyId && secretAccessKey && bucket && publicBase);

// Supabase Storage é a alternativa sem cartão para vídeos de Reel.
// O upload passa pelo servidor; a service role key nunca vai ao navegador.
const supabaseUrl = (process.env.SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
const supabaseServiceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
const supabaseBucket = (process.env.SUPABASE_STORAGE_BUCKET ?? 'media').trim() || 'media';
const supabasePublicBase = (process.env.SUPABASE_PUBLIC_BASE_URL ?? '').trim().replace(/\/+$/, '');

export const supabaseConfigured = Boolean(supabaseUrl && supabaseServiceKey);

const client = r2Configured
  ? new AwsClient({
      accessKeyId,
      secretAccessKey,
      service: 's3',
      region: (process.env.R2_REGION ?? 'auto').trim() || 'auto',
    })
  : null;

function encodeKey(key) {
  return key.split('/').map((part) => encodeURIComponent(part)).join('/');
}

export function r2PublicUrl(key) {
  if (!publicBase) return null;
  return `${publicBase}/${encodeKey(key)}`;
}

export function r2Status() {
  return {
    configured: r2Configured,
    bucket: bucket || null,
    publicBaseUrlConfigured: Boolean(publicBase),
  };
}

export async function uploadToR2({ key, buffer, mimeType }) {
  if (!r2Configured || !client) throw new Error('Cloudflare R2 não configurado.');
  const response = await client.fetch(`${endpoint}/${bucket}/${encodeKey(key)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': mimeType,
      'Content-Length': String(buffer.length),
      // Cache curto: se o vídeo for removido, a cópia pública não fica presa no CDN por meses.
      'Cache-Control': 'public, max-age=3600',
    },
    body: buffer,
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`R2 recusou o upload (${response.status})${detail ? `: ${detail.slice(0, 180)}` : '.'}`);
  }
  return r2PublicUrl(key);
}

export async function deleteFromR2(key) {
  if (!r2Configured || !client) throw new Error('Cloudflare R2 não configurado.');
  const response = await client.fetch(`${endpoint}/${bucket}/${encodeKey(key)}`, {
    method: 'DELETE',
    signal: AbortSignal.timeout(30_000),
  });
  // 404 significa que o objeto já não existe: o objetivo foi cumprido.
  if (!response.ok && response.status !== 404) {
    throw new Error(`R2 recusou a remoção (${response.status}).`);
  }
}

export function supabasePublicUrl(key) {
  if (!supabaseConfigured) return null;
  if (supabasePublicBase) return `${supabasePublicBase}/${encodeKey(key)}`;
  return `${supabaseUrl}/storage/v1/object/public/${supabaseBucket}/${encodeKey(key)}`;
}

export function supabaseStatus() {
  const keyKind = supabaseServiceKey.startsWith('sb_secret_')
    ? 'secret'
    : supabaseServiceKey.startsWith('sb_publishable_')
      ? 'publishable'
      : supabaseServiceKey.split('.').length === 3
        ? 'jwt'
        : 'unknown';
  return {
    configured: supabaseConfigured,
    bucket: supabaseConfigured ? supabaseBucket : null,
    // 'publishable' aqui explica erros de RLS: o upload exige a secret key.
    keyKind,
    // O bucket precisa ser público para a Meta baixar o vídeo sem token.
    publicBaseUrlConfigured: supabaseConfigured,
  };
}

export async function uploadToSupabase({ key, buffer, mimeType }) {
  if (!supabaseConfigured) throw new Error('Supabase Storage não configurado.');
  const response = await fetch(`${supabaseUrl}/storage/v1/object/${supabaseBucket}/${encodeKey(key)}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${supabaseServiceKey}`,
      apikey: supabaseServiceKey,
      'Content-Type': mimeType,
      'Cache-Control': 'public, max-age=3600',
      'x-upsert': 'false',
    },
    body: buffer,
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Supabase recusou o upload (${response.status})${detail ? `: ${detail.slice(0, 180)}` : '.'}`);
  }
  return supabasePublicUrl(key);
}

export async function deleteFromSupabase(key) {
  if (!supabaseConfigured) throw new Error('Supabase Storage não configurado.');
  const response = await fetch(`${supabaseUrl}/storage/v1/object/${supabaseBucket}/${encodeKey(key)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${supabaseServiceKey}`,
      apikey: supabaseServiceKey,
    },
    signal: AbortSignal.timeout(30_000),
  });
  // 404 significa que o objeto já não existe: o objetivo foi cumprido.
  if (!response.ok && response.status !== 404) {
    throw new Error(`Supabase recusou a remoção (${response.status}).`);
  }
}
