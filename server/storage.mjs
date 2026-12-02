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
      'Cache-Control': 'public, max-age=31536000, immutable',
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
