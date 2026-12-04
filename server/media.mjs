import { randomUUID } from 'node:crypto';
import { publicBaseUrl } from './config.mjs';
import { databaseConfigured, sql } from './db.mjs';
import { ensureSchema } from './migrate.mjs';
import {
  deleteFromR2,
  deleteFromSupabase,
  r2Configured,
  supabaseConfigured,
  uploadToR2,
  uploadToSupabase,
} from './storage.mjs';

// Imagens pequenas continuam no Neon (limite de 8 MB da Meta).
// Vídeos vão para o R2 ou Supabase quando configurados; sem eles, caem no Neon com teto de 20 MB.
const dbVideoLimitMb = 20;
const supabaseVideoLimitMb = 50;
const defaultVideoLimitMb = r2Configured ? 100 : supabaseConfigured ? supabaseVideoLimitMb : dbVideoLimitMb;
const configuredMaxMb = Number(process.env.MEDIA_MAX_MB ?? defaultVideoLimitMb);
export const mediaMaxMb = Number.isFinite(configuredMaxMb) && configuredMaxMb > 0 ? configuredMaxMb : defaultVideoLimitMb;
export const imageMaxMb = Math.min(8, mediaMaxMb);
export const videoMaxMb = r2Configured
  ? mediaMaxMb
  : supabaseConfigured
    ? Math.min(mediaMaxMb, supabaseVideoLimitMb)
    : Math.min(mediaMaxMb, dbVideoLimitMb);
export const imageMaxBytes = imageMaxMb * 1024 * 1024;
export const mediaMaxBytes = mediaMaxMb * 1024 * 1024;
export const videoStorage = r2Configured ? 'r2' : supabaseConfigured ? 'supabase' : 'neon';

export const mediaPublishable = Boolean(publicBaseUrl) || r2Configured || supabaseConfigured;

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
  const limit = isImage ? imageMaxBytes : videoMaxMb * 1024 * 1024;
  if (byteSize > limit) {
    const limitMb = Math.round((limit / (1024 * 1024)) * 10) / 10;
    return isImage
      ? `Imagem grande demais (máximo ${limitMb} MB).`
      : `Vídeo grande demais (máximo ${limitMb} MB). Configure o Supabase Storage ou o Cloudflare R2 para enviar Reels maiores.`;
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
  const id = randomUUID();
  const isVideo = mimeType.startsWith('video/');

  if (isVideo && r2Configured) {
    if (buffer.length > mediaMaxBytes) {
      throw new Error(`Vídeo acima do limite de ${mediaMaxMb} MB.`);
    }
    const objectKey = `media/${id}.${extensionByMime[mimeType]}`;
    const publicUrl = await uploadToR2({ key: objectKey, buffer, mimeType });
    try {
      await sql`
        INSERT INTO media_files (id, filename, mime_type, byte_size, data, storage, object_key, public_url)
        VALUES (${id}, ${safeName}, ${mimeType}, ${buffer.length}, NULL, 'r2', ${objectKey}, ${publicUrl})
      `;
    } catch (error) {
      // Se o banco falhar depois do upload, não deixe um objeto pago/órfão no R2.
      await deleteFromR2(objectKey).catch((cleanupError) => {
        console.error(`[mídia] falha ao remover objeto órfão ${objectKey} do R2:`, cleanupError);
      });
      throw error;
    }
    return {
      id,
      filename: safeName,
      mimeType,
      byteSize: buffer.length,
      path: mediaPath(id, mimeType),
      publicUrl,
      storage: 'r2',
    };
  }

  if (isVideo && supabaseConfigured) {
    if (buffer.length > supabaseVideoLimitMb * 1024 * 1024) {
      throw new Error(`Vídeo acima do limite de ${supabaseVideoLimitMb} MB do Supabase Storage.`);
    }
    const objectKey = `${id}.${extensionByMime[mimeType]}`;
    const publicUrl = await uploadToSupabase({ key: objectKey, buffer, mimeType });
    try {
      await sql`
        INSERT INTO media_files (id, filename, mime_type, byte_size, data, storage, object_key, public_url)
        VALUES (${id}, ${safeName}, ${mimeType}, ${buffer.length}, NULL, 'supabase', ${objectKey}, ${publicUrl})
      `;
    } catch (error) {
      // Se o banco falhar depois do upload, não deixe um objeto órfão no Supabase.
      await deleteFromSupabase(objectKey).catch((cleanupError) => {
        console.error(`[mídia] falha ao remover objeto órfão ${objectKey} do Supabase:`, cleanupError);
      });
      throw error;
    }
    return {
      id,
      filename: safeName,
      mimeType,
      byteSize: buffer.length,
      path: mediaPath(id, mimeType),
      publicUrl,
      storage: 'supabase',
    };
  }

  if (isVideo && buffer.length > dbVideoLimitMb * 1024 * 1024) {
    throw new Error('Vídeos acima de 20 MB exigem o Supabase Storage ou o Cloudflare R2 configurado.');
  }

  const base64 = buffer.toString('base64');
  await sql`
    INSERT INTO media_files (id, filename, mime_type, byte_size, data, storage)
    VALUES (${id}, ${safeName}, ${mimeType}, ${buffer.length}, decode(${base64}, 'base64'), 'db')
  `;
  return {
    id,
    filename: safeName,
    mimeType,
    byteSize: buffer.length,
    path: mediaPath(id, mimeType),
    publicUrl: null,
    storage: 'db',
  };
}

export async function loadMedia(id) {
  if (!databaseConfigured || !sql) return null;
  await ensureSchema();
  const rows = await sql`
    SELECT id, filename, mime_type AS "mimeType", byte_size AS "byteSize",
           storage, object_key AS "objectKey", public_url AS "publicUrl",
           encode(data, 'base64') AS data
    FROM media_files
    WHERE id = ${id}
    LIMIT 1
  `;
  const row = rows[0];
  if (!row) return null;
  return {
    ...row,
    buffer: row.data ? Buffer.from(row.data, 'base64') : null,
  };
}

export async function deleteMedia(id) {
  if (!databaseConfigured || !sql) return false;
  const [row] = await sql`
    SELECT storage, object_key AS "objectKey"
    FROM media_files
    WHERE id = ${id}
    LIMIT 1
  `;
  if (!row) return false;
  if (row.storage === 'r2' && row.objectKey) {
    await deleteFromR2(row.objectKey);
  } else if (row.storage === 'supabase' && row.objectKey) {
    await deleteFromSupabase(row.objectKey);
  }
  const rows = await sql`DELETE FROM media_files WHERE id = ${id} RETURNING id`;
  return rows.length > 0;
}
