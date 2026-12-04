import { publicBaseUrl } from './config.mjs';
import { databaseConfigured, sql } from './db.mjs';
import { ensureSchema } from './migrate.mjs';

// Configurações editáveis pelo painel. Nada aqui é enviado ao navegador em claro.
const keys = {
  userId: 'instagram_user_id',
  accessToken: 'instagram_access_token',
  graphVersion: 'instagram_graph_version',
};

export const maskedSecret = '••••••••••••••••';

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
