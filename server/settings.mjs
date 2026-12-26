import { publicBaseUrl } from './config.mjs';
import { databaseConfigured, sql } from './db.mjs';
import { ensureSchema } from './migrate.mjs';
import { buildProfile, publicProfile } from './profiles.mjs';

// Configurações editáveis pelo painel. Nada aqui é enviado ao navegador em claro.
const keys = {
  userId: 'instagram_user_id',
  accessToken: 'instagram_access_token',
  graphVersion: 'instagram_graph_version',
  editorial: 'editorial_profile',
};

export const maskedSecret = '••••••••••••••••';

let cachedProfile = null;
let profileVersion = 0;

export function editorialProfileVersion() {
  return profileVersion;
}

async function readSetting(key) {
  if (!databaseConfigured || !sql) return null;
  await ensureSchema();
  const [row] = await sql`SELECT value FROM app_settings WHERE key = ${key} LIMIT 1`;
  return row?.value ?? null;
}

async function writeSetting(key, value) {
  if (!databaseConfigured || !sql) throw new Error('Banco de dados não configurado.');
  await ensureSchema();
  await sql`
    INSERT INTO app_settings (key, value, updated_at)
    VALUES (${key}, ${value}, NOW())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
  `;
}

export async function getInstagramConfig() {
  const [savedUserId, savedToken, savedGraphVersion] = await Promise.all([
    readSetting(keys.userId),
    readSetting(keys.accessToken),
    readSetting(keys.graphVersion),
  ]);

  const userId = savedUserId || process.env.INSTAGRAM_USER_ID || '';
  const accessToken = savedToken || process.env.INSTAGRAM_ACCESS_TOKEN || '';
  const graphVersion = savedGraphVersion || process.env.INSTAGRAM_GRAPH_VERSION || 'v23.0';

  return {
    userId,
    accessToken,
    graphVersion,
    userIdSource: savedUserId ? 'database' : process.env.INSTAGRAM_USER_ID ? 'environment' : 'none',
    tokenSource: savedToken ? 'database' : process.env.INSTAGRAM_ACCESS_TOKEN ? 'environment' : 'none',
  };
}

export async function getSettingsView() {
  const config = await getInstagramConfig();
  return {
    instagramUserId: config.userId,
    instagramAccessTokenMasked: config.accessToken ? maskedSecret : '',
    instagramGraphVersion: config.graphVersion,
    instagramConfigured: Boolean(config.userId && config.accessToken),
    instagramUserIdSource: config.userIdSource,
    instagramTokenSource: config.tokenSource,
    publicBaseUrlConfigured: Boolean(publicBaseUrl),
    publicOrigin: publicBaseUrl || null,
  };
}

export async function saveInstagramConfig({ userId, accessToken, graphVersion } = {}) {
  const updates = [];

  if (userId !== undefined) {
    const clean = String(userId).trim();
    if (clean && !/^\d+$/.test(clean)) throw new Error('O ID do Instagram deve conter apenas números.');
    updates.push(writeSetting(keys.userId, clean));
  }

  if (accessToken !== undefined && accessToken !== maskedSecret) {
    const clean = String(accessToken).trim();
    if (clean && clean.length < 20) throw new Error('O token do Instagram parece incompleto.');
    updates.push(writeSetting(keys.accessToken, clean));
  }

  if (graphVersion !== undefined) {
    const clean = String(graphVersion).trim() || 'v23.0';
    if (!/^v\d+(?:\.\d+)?$/.test(clean)) throw new Error('Versão do Graph inválida. Exemplo: v23.0.');
    updates.push(writeSetting(keys.graphVersion, clean));
  }

  await Promise.all(updates);
  return getSettingsView();
}

// Perfil editorial: única fonte de verdade para nicho, nome e adaptação do painel.
export async function getEditorialProfile() {
  if (cachedProfile) return cachedProfile;
  let stored = null;
  try {
    const raw = await readSetting(keys.editorial);
    if (raw) stored = JSON.parse(raw);
  } catch {
    stored = null;
  }
  cachedProfile = buildProfile(stored && typeof stored === 'object' ? stored : {});
  return cachedProfile;
}

export async function getEditorialView() {
  return publicProfile(await getEditorialProfile());
}

export async function saveEditorialProfile(input = {}) {
  const current = await getEditorialProfile();
  const pick = (key, fallback) => input[key] !== undefined ? input[key] : fallback;

  const rawFeeds = pick('customFeeds', current.customFeeds.map(({ name, feedUrl, category }) => ({
    name, url: feedUrl, category,
  })));
  if (rawFeeds !== undefined && !Array.isArray(rawFeeds)) {
    throw new Error('Lista de feeds personalizados inválida.');
  }
  if (Array.isArray(rawFeeds) && rawFeeds.length > 12) {
    throw new Error('Use no máximo 12 feeds personalizados.');
  }
  for (const item of Array.isArray(rawFeeds) ? rawFeeds : []) {
    const url = String(item?.url ?? '').trim();
    if (url && !/^https:\/\//i.test(url)) {
      throw new Error('Feeds personalizados precisam usar HTTPS.');
    }
  }

  const saved = {
    niche: pick('niche', current.niche),
    brandName: String(pick('brandName', current.brandName) ?? '').trim().slice(0, 60),
    handle: String(pick('handle', current.handle) ?? '').trim().slice(0, 40),
    country: String(pick('country', current.country) ?? '').trim().slice(0, 40),
    topics: pick('topics', current.topics),
    customKeywords: pick('customKeywords', current.customKeywords),
    customExcludeKeywords: pick('customExcludeKeywords', current.customExcludeKeywords),
    customFeeds: rawFeeds,
  };

  await writeSetting(keys.editorial, JSON.stringify(saved));
  cachedProfile = null;
  profileVersion += 1;
  return publicProfile(await getEditorialProfile());
}
