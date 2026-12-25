import { publicBaseUrl } from './config.mjs';
import { getInstagramConfig } from './settings.mjs';

export class PublishError extends Error {
  constructor(message, status = 400, code = 'publish_error') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function instagramStatus() {
  const config = await getInstagramConfig();
  return {
    configured: Boolean(config.userId && config.accessToken),
    graphVersion: config.graphVersion,
    hasUser: Boolean(config.userId),
    hasToken: Boolean(config.accessToken),
    publicBaseUrlConfigured: Boolean(publicBaseUrl),
    userIdSource: config.userIdSource,
    tokenSource: config.tokenSource,
  };
}

function verifyHintsFor(error) {
  const code = Number(error?.code ?? 0);
  const subcode = Number(error?.error_subcode ?? 0);
  const message = String(error?.message ?? '').toLowerCase();

  if (code === 190 || subcode === 460 || subcode === 463 || subcode === 465 || subcode === 467) {
    return [
      'O token expirou, foi revogado ou não pertence a este app.',
      'Gere um token de longa duração no Meta for Developers e salve em Configurações.',
    ];
  }
  if (code === 100 || code === 803) {
    return [
      'O ID da conta do Instagram não confere com o token (ou o objeto não existe).',
      'Copie o ID numérico em Instagram Graph API → conta profissional, não o @usuario.',
    ];
  }
  if (code === 10 || code === 200 || code === 294 || message.includes('permission')) {
    return [
      'O app não tem permissão para ler/publicar nesta conta.',
      'Confirme as permissões instagram_basic e instagram_content_publish e coloque o app em modo Live.',
    ];
  }
  if (code === 4 || code === 17 || code === 32 || code === 613) {
    return ['Limite de chamadas da Meta atingido. Aguarde alguns minutos e teste de novo.'];
  }
  if (message.includes('application does not have permission')) {
    return ['O app está em modo de desenvolvimento: adicione sua conta como testadora (Funções → Funções do app).'];
  }
  return ['Confira ID, token e versão da Graph API no Meta for Developers.'];
}

export async function verifyInstagram() {
  const config = await getInstagramConfig();
  const result = {
    checkedAt: new Date().toISOString(),
    configured: Boolean(config.userId && config.accessToken),
    ok: false,
    graphVersion: config.graphVersion,
    userId: config.userId || null,
    userIdSource: config.userIdSource,
    tokenSource: config.tokenSource,
    username: null,
    accountType: null,
    mediaCount: null,
    publishing: null,
    error: null,
    hints: [],
  };

  if (!result.configured) {
    result.error = 'ID ou token do Instagram ausente no servidor.';
    result.hints = ['Preencha o ID e o token em Configurações ou nas variáveis de ambiente.'];
    return result;
  }

  const { userId, accessToken, graphVersion } = config;
  const id = encodeURIComponent(userId);
  const token = encodeURIComponent(accessToken);

  async function graphGet(host, path) {
    const response = await fetch(`https://${host}/${graphVersion}/${path}`, {
      signal: AbortSignal.timeout(20_000),
    });
    return response.json().catch(() => ({}));
  }

  const standardFields = `${id}?fields=id,username,name,media_count&access_token=${token}`;

  let payload = {};
  try {
    payload = await graphGet('graph.facebook.com', standardFields);
    // Tokens do "Instagram API with Instagram Login" podem exigir o host próprio.
    if (payload?.error && Number(payload.error.code) === 190) {
      const fallback = await graphGet('graph.instagram.com', standardFields);
      if (!fallback?.error) payload = fallback;
    }
  } catch (error) {
    result.error = `Não foi possível falar com a Meta: ${error instanceof Error ? error.message : 'erro de rede'}.`;
    result.hints = ['Verifique a conexão do servidor com graph.facebook.com.'];
    return result;
  }

  if (payload.error) {
    result.error = payload.error.message ?? 'A Meta recusou a verificação.';
    result.hints = verifyHintsFor(payload.error);
    return result;
  }

  result.ok = true;
  result.username = payload.username ?? null;
  result.mediaCount = Number.isFinite(payload.media_count) ? payload.media_count : null;

  // `account_type` não existe em todas as versões/flavors da API: consulta opcional.
  try {
    const typePayload = await graphGet(
      'graph.facebook.com',
      `${id}?fields=account_type&access_token=${token}`,
    );
    if (!typePayload?.error && typePayload.account_type) {
      result.accountType = String(typePayload.account_type);
    }
  } catch {
    // Campo informativo: ausência não invalida a conexão.
  }

  if (result.accountType && !['BUSINESS', 'CREATOR', 'MEDIA_CREATOR'].includes(result.accountType.toUpperCase())) {
    result.ok = false;
    result.error = `A conta está como ${result.accountType}; publicação pela Graph API exige conta comercial ou de criador.`;
    result.hints = ['Converta a conta para profissional no app do Instagram e tente de novo.'];
    return result;
  }

  try {
    const quotaResponse = await fetch(
      `https://graph.facebook.com/${graphVersion}/${encodeURIComponent(userId)}/content_publishing_limit`
      + `?fields=config,quota_usage&access_token=${encodeURIComponent(accessToken)}`,
      { signal: AbortSignal.timeout(20_000) },
    );
    const quotaPayload = await quotaResponse.json().catch(() => ({}));
    if (!quotaPayload.error && Array.isArray(quotaPayload.data) && quotaPayload.data[0]) {
      const entry = quotaPayload.data[0];
      result.publishing = {
        used: Number(entry.quota_usage ?? 0),
        quota: Number(entry.config?.quota_total ?? 0),
      };
    }
  } catch {
    // A cota é informativa: se falhar, a verificação principal continua válida.
  }

  return result;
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
  if (parsed.protocol !== 'https:') {
    throw new PublishError(`${label} precisa usar HTTPS.`, 400, 'invalid_media_url');
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const isPrivate = host === 'localhost'
    || host === '127.0.0.1'
    || host === '0.0.0.0'
    || host === '::1'
    || host === '169.254.169.254'
    || host.endsWith('.local')
    || host.endsWith('.internal')
    || /^10\./.test(host)
    || /^192\.168\./.test(host)
    || /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    || /^f[cd]{2}:/.test(host)
    || /^fe80:/.test(host);
  if (isPrivate) {
    throw new PublishError(`${label} aponta para um endereço privado; a Meta não consegue baixar esse arquivo.`, 400, 'private_media_url');
  }
  return resolved;
}

async function graphFetch(path, body, accessToken, graphVersion) {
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

async function waitForReel(containerId, accessToken, graphVersion) {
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

export function captionFor(content) {
  const caption = String(content.caption ?? '').trim();
  const hashtags = String(content.hashtags ?? '').trim();
  const body = caption || String(content.brief ?? '').trim();
  if (!body) throw new PublishError('Escreva a legenda antes de publicar.', 400, 'missing_caption');
  const full = [body, hashtags].filter(Boolean).join('\n\n');
  if (full.length > 2200) {
    throw new PublishError(`A legenda tem ${full.length} caracteres; o Instagram aceita no máximo 2200.`, 400, 'caption_too_long');
  }
  const hashtagMatches = full.match(/#[\p{L}\p{N}_]+/gu) ?? [];
  if (hashtagMatches.length > 30) {
    throw new PublishError(`A legenda tem ${hashtagMatches.length} hashtags; o Instagram aceita no máximo 30.`, 400, 'too_many_hashtags');
  }
  const mentions = full.match(/@[A-Za-z0-9._]+/g) ?? [];
  if (mentions.length > 20) {
    throw new PublishError(`A legenda marca ${mentions.length} contas; o Instagram aceita no máximo 20.`, 400, 'too_many_mentions');
  }
  return full;
}

function imageUrlsFor(content) {
  const listed = Array.isArray(content.imageUrls) ? content.imageUrls : [];
  return [...listed, content.imageUrl]
    .map((value) => String(value ?? '').trim())
    .filter(Boolean)
    .filter((value, index, all) => all.indexOf(value) === index)
    .slice(0, 10);
}

export async function publishToInstagram(content) {
  const config = await getInstagramConfig();
  if (!config.userId || !config.accessToken) {
    throw new PublishError(
      'Instagram não conectado. Configure o ID e o token em Configurações ou nas variáveis do servidor.',
      409,
      'not_configured',
    );
  }

  const { userId, accessToken, graphVersion } = config;
  const caption = captionFor(content);
  const isReel = content.contentType === 'reel';
  const images = imageUrlsFor(content);

  let containerBody;
  let mediaUrl;

  if (isReel) {
    mediaUrl = assertPublicHttps(content.videoUrl, 'O vídeo do Reel');
    containerBody = {
      media_type: 'REELS',
      video_url: mediaUrl,
      caption,
      share_to_feed: 'true',
      access_token: accessToken,
    };
  } else if (images.length > 1) {
    const children = [];
    for (const [index, image] of images.entries()) {
      const childUrl = assertPublicHttps(image, `A imagem ${index + 1} do carrossel`);
      const child = await graphFetch(`${userId}/media`, {
        media_type: 'IMAGE',
        image_url: childUrl,
        is_carousel_item: 'true',
        access_token: accessToken,
      }, accessToken, graphVersion);
      if (!child.id) throw new PublishError(`A Meta não retornou o slide ${index + 1} do carrossel.`, 502, 'missing_container');
      children.push(child.id);
    }
    containerBody = {
      media_type: 'CAROUSEL',
      children: children.join(','),
      caption,
      access_token: accessToken,
    };
    mediaUrl = images[0];
  } else {
    mediaUrl = assertPublicHttps(images[0], 'A imagem de capa');
    containerBody = {
      media_type: 'IMAGE',
      image_url: mediaUrl,
      caption,
      access_token: accessToken,
    };
  }

  const container = await graphFetch(`${userId}/media`, containerBody, accessToken, graphVersion);
  if (!container.id) throw new PublishError('A Meta não retornou o contêiner da publicação.', 502, 'missing_container');

  if (isReel) await waitForReel(container.id, accessToken, graphVersion);

  const published = await graphFetch(`${userId}/media_publish`, {
    creation_id: container.id,
    access_token: accessToken,
  }, accessToken, graphVersion);

  return {
    mediaId: published.id ?? null,
    containerId: container.id,
    mediaUrl,
    mediaCount: isReel ? 1 : images.length,
  };
}
