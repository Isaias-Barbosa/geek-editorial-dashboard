import { databaseConfigured, sql } from './db.mjs';
import { ensureSchema } from './migrate.mjs';

// A Meta aceita imagens de até 8 MB. Para vídeos, o teto é configurável
// porque o Reel costuma ser bem maior que uma capa.
const configuredMaxMb = Number(process.env.MEDIA_MAX_MB ?? 20);
export const mediaMaxMb = Number.isFinite(configuredMaxMb) && configuredMaxMb > 0 ? configuredMaxMb : 20;
export const imageMaxBytes = Math.min(8, mediaMaxMb) * 1024 * 1024;
export const mediaMaxBytes = mediaMaxMb * 1024 * 1024;

// Origem pública do próprio painel/servidor. Nunca é a URL do Neon.
export const publicBaseUrl = (process.env.PUBLIC_MEDIA_BASE_URL ?? '').replace(/\/+$/, '');
export const mediaPublishable = Boolean(publicBaseUrl);

const extensionByMime = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
};

const aliasMime = {
  'image/jpg': 'image/jpeg',
  'image/pjpeg': 'image/jpeg',
  'video/x-m4v': 'video/mp4',
};

export function normalizeMimeType(value) {
  const raw = String(value ?? '').split(';')[0].trim().toLowerCase();
  const mime = aliasMime[raw] ?? raw;
  return extensionByMime[mime] ? mime : null;
}

export function mediaError(mimeType, byteSize) {
  if (!mimeType) return 'Formato não aceito. Envie JPG, PNG, WebP, MP4 ou MOV.';
  if (!Number.isFinite(byteSize) || byteSize <= 0) return 'O arquivo está vazio.';
  const isImage = mimeType.startsWith('image/');
  const limit = isImage ? imageMaxBytes : mediaMaxBytes;
  if (byteSize > limit) {
    const limitMb = Math.round((limit / (1024 * 1024)) * 10) / 10;
    return `Arquivo grande demais para este tipo (máximo ${limitMb} MB). Para Reels maiores, use uma URL pública de armazenamento.`;
  }
  return null;
}

export function sanitizeFilename(value) {
  const decoded = (() => {
    try {
      return decodeURIComponent(String(value ?? ''));
    } catch {
      return String(value ?? '');
    }
  })();
  const cleaned = decoded.replace(/[\\/\u0000-\u001f\u007f]/g, '-').trim();
  return cleaned.slice(0, 120) || null;
}

export function mediaPath(id, mimeType) {
  const extension = extensionByMime[mimeType] ?? 'bin';
  return `/media/${id}.${extension}`;
}

export function absoluteMediaUrl(path) {
  if (!path) return path;
  if (!publicBaseUrl) return path;
  return `${publicBaseUrl}${path.startsWith('/') ? '' : '/'}${path}`;
}

export async function saveMedia({ buffer, mimeType, filename }) {
  if (!databaseConfigured || !sql) throw new Error('Banco de dados não configurado.');
  await ensureSchema();
  const safeName = sanitizeFilename(filename);
  const base64 = buffer.toString('base64');
  const rows = await sql`
    INSERT INTO media_files (filename, mime_type, byte_size, data)
    VALUES (${safeName}, ${mimeType}, ${buffer.length}, decode(${base64}, 'base64'))
    RETURNING id
  `;
  const id = rows[0]?.id;
  if (!id) throw new Error('O banco não retornou o identificador da mídia.');
  return {
    id,
    filename: safeName,
    mimeType,
    byteSize: buffer.length,
    path: mediaPath(id, mimeType, safeName),
  };
}

export async function loadMedia(id) {
  if (!databaseConfigured || !sql) return null;
  await ensureSchema();
  const rows = await sql`
    SELECT id, filename, mime_type AS "mimeType", byte_size AS "byteSize",
           encode(data, 'base64') AS data
    FROM media_files
    WHERE id = ${id}
    LIMIT 1
  `;
  const row = rows[0];
  if (!row) return null;
  return {
    ...row,
    buffer: Buffer.from(row.data, 'base64'),
  };
}

export async function deleteMedia(id) {
  if (!databaseConfigured || !sql) return false;
  const rows = await sql`DELETE FROM media_files WHERE id = ${id} RETURNING id`;
  return rows.length > 0;
}
