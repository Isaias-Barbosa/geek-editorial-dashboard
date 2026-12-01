// Origem pública usada pela Meta para baixar mídias e pelas URLs absolutas.
// Cada provedor define sua própria variável com o domínio público gerado
// automaticamente, então PUBLIC_MEDIA_BASE_URL pode ficar vazio:
// - Koyeb:   KOYEB_PUBLIC_DOMAIN
// - Railway: RAILWAY_PUBLIC_DOMAIN
// - Render:  RENDER_EXTERNAL_URL (já vem com https://)
const configured = (process.env.PUBLIC_MEDIA_BASE_URL ?? '').trim().replace(/\/+$/, '');
const providerDomain = (process.env.KOYEB_PUBLIC_DOMAIN ?? process.env.RAILWAY_PUBLIC_DOMAIN ?? '')
  .trim()
  .replace(/^https?:\/\//, '')
  .replace(/\/+$/, '');
const renderUrl = (process.env.RENDER_EXTERNAL_URL ?? '').trim().replace(/\/+$/, '');

export const publicBaseUrl =
  configured || renderUrl || (providerDomain ? `https://${providerDomain}` : '');
export const publicBaseUrlConfigured = Boolean(publicBaseUrl);
