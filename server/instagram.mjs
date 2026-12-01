const graphVersion = process.env.INSTAGRAM_GRAPH_VERSION ?? 'v23.0';
const userId = process.env.INSTAGRAM_USER_ID ?? '';
const accessToken = process.env.INSTAGRAM_ACCESS_TOKEN ?? '';
const publicBaseUrl = process.env.PUBLIC_MEDIA_BASE_URL ?? '';

export class PublishError extends Error {
  constructor(message, status = 400, code = 'publish_error') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function instagramStatus() {
  return {
    configured: Boolean(userId && accessToken),
    graphVersion,
    hasUser: Boolean(userId),
    hasToken: Boolean(accessToken),
    publicBaseUrlConfigured: Boolean(publicBaseUrl),
  };
}

function absoluteMediaUrl(value) {
  if (!value) return null;
  if (/^https:\/\//i.test(value)) return value;
  if (publicBaseUrl && value.startsWith('/')) return `${publicBaseUrl.replace(/\/$/, '')}${value}`;
  return null;
}

function assertPublicHttps(value, label) {
  const resolved = absoluteMediaUrl(value);
  if (!resolved) {
    throw new PublishError(`${label} precisa ser uma URL pública HTTPS. Envie o arquivo na aba Arte e configure PUBLIC_MEDIA_BASE_URL com a URL pública deste painel.`, 400, 'invalid_media_url');
  }
  let parsed;
  try {
    parsed = new URL(resolved);
  } catch {
    throw new PublishError(`${label} não é uma URL válida.`, 400, 'invalid_media_url');
  }
  const host = parsed.hostname.toLowerCase();
  const isPrivate = host === 'localhost'
    || host === '127.0.0.1'
    || host === '0.0.0.0'
    || host.endsWith('.local')
    || /^10\./.test(host)
    || /^192\.168\./.test(host)
    || /^172\.(1[6-9]|2\d|3[01])\./.test(host);
  if (isPrivate) {
    throw new PublishError(`${label} aponta para um endereço privado; a Meta não consegue baixar esse arquivo.`, 400, 'private_media_url');
  }
  return resolved;
}

async function graphFetch(path, body) {
  const response = await fetch(`https://graph.facebook.com/${graphVersion}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body),
    signal: AbortSignal.timeout(45_000),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.error) {
    const message = payload?.error?.error_user_msg
      ?? payload?.error?.message
      ?? `A Meta respondeu ${response.status}.`;
    throw new PublishError(`Instagram recusou a publicação: ${message}`, 502, 'instagram_error');
  }
  return payload;
}

async function waitForReel(containerId) {
  for (let attempt = 0; attempt < 15; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 4_000));
    const response = await fetch(
      `https://graph.facebook.com/${graphVersion}/${containerId}?fields=status_code,status&access_token=${encodeURIComponent(accessToken)}`,
      { signal: AbortSignal.timeout(20_000) },
    );
    const payload = await response.json().catch(() => ({}));
    if (payload.status_code === 'FINISHED') return;
    if (payload.status_code === 'ERROR' || payload.status_code === 'EXPIRED') {
      throw new PublishError(`O processamento do Reel falhou (${payload.status ?? payload.status_code}).`, 502, 'reel_processing_failed');
    }
  }
  throw new PublishError('O Reel ainda está processando. Tente publicar novamente em alguns minutos.', 504, 'reel_processing_timeout');
}

function captionFor(content) {
  const caption = String(content.caption ?? '').trim();
  const hashtags = String(content.hashtags ?? '').trim();
  const body = caption || String(content.brief ?? '').trim();
  if (!body) throw new PublishError('Escreva a legenda antes de publicar.', 400, 'missing_caption');
  return [body, hashtags].filter(Boolean).join('\n\n');
}

export async function publishToInstagram(content) {
  if (!instagramStatus().configured) {
    throw new PublishError(
      'Instagram não conectado. Preencha INSTAGRAM_USER_ID e INSTAGRAM_ACCESS_TOKEN no .env para publicar automaticamente.',
      409,
      'not_configured',
    );
  }

  const caption = captionFor(content);
  const isReel = content.contentType === 'reel';
  const mediaSource = isReel ? content.videoUrl : content.imageUrl;
  const label = isReel ? 'O vídeo do Reel' : 'A imagem de capa';
  const mediaUrl = assertPublicHttps(mediaSource, label);

  const containerBody = isReel
    ? { media_type: 'REELS', video_url: mediaUrl, caption, share_to_feed: 'true', access_token: accessToken }
    : { image_url: mediaUrl, caption, access_token: accessToken };

  const container = await graphFetch(`${userId}/media`, containerBody);
  if (!container.id) throw new PublishError('A Meta não retornou o contêiner da publicação.', 502, 'missing_container');

  if (isReel) await waitForReel(container.id);

  const published = await graphFetch(`${userId}/media_publish`, {
    creation_id: container.id,
    access_token: accessToken,
  });

  return { mediaId: published.id ?? null, containerId: container.id, mediaUrl };
}
