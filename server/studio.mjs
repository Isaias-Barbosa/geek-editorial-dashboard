const categoryTags = {
  anime: ['#anime', '#manga', '#otaku'],
  games: ['#games', '#gamer', '#videogame'],
  cinema: ['#cinema', '#series', '#streaming'],
  comics: ['#quadrinhos', '#hq', '#comics'],
  tech: ['#tecnologia', '#gadgets', '#inovacao'],
  geek: ['#culturageek', '#geek', '#nerd'],
  official: ['#culturageek', '#nerd'],
};

const formatTags = {
  Reel: ['#reels', '#viral'],
  Carrossel: ['#carrossel', '#conteudo'],
  Notícia: ['#noticias', '#fiqueinformado'],
  Comparativo: ['#comparativo', '#dicas'],
  Arte: ['#arte', '#fanart'],
};

const categoryLabels = {
  anime: 'anime e mangá',
  games: 'games',
  cinema: 'cinema e séries',
  comics: 'quadrinhos',
  tech: 'tecnologia',
  geek: 'cultura pop',
  official: 'cultura geek',
};

function trimSentence(value, max = 220) {
  const clean = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastStop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  return lastStop > 80 ? cut.slice(0, lastStop + 1) : `${cut.trimEnd()}…`;
}

function titleCase(value) {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

function hashtagsFor(content, context = []) {
  const category = context[0]?.category ?? 'geek';
  const format = content.format ?? 'Notícia';
  const tags = [
    ...(categoryTags[category] ?? categoryTags.geek),
    ...(formatTags[format] ?? []),
    '#culturageek',
    '#geekbrasil',
    '#nexogeek',
  ];
  return [...new Set(tags)].slice(0, 10).join(' ');
}

function sourceLine(context = []) {
  if (!context.length) return '';
  const names = [...new Set(context.map((item) => item.sourceName).filter(Boolean))];
  return names.length ? `Fontes: ${names.slice(0, 3).join(', ')}.` : '';
}

export function buildTemplateStudio(content, context = []) {
  const category = context[0]?.category ?? 'geek';
  const label = categoryLabels[category] ?? categoryLabels.geek;
  const title = trimSentence(content.title, 92);
  const rawBrief = trimSentence(content.brief, 300);
  const brief = rawBrief.toLowerCase().startsWith(title.toLowerCase())
    ? rawBrief.slice(title.length).replace(/^[\s:–—-]+/, '').trim()
    : rawBrief;
  const hashtags = hashtagsFor(content, context);
  const format = content.format ?? 'Notícia';
  const source = sourceLine(context);

  const headline = title.length > 74 ? `${title.slice(0, 71).trimEnd()}…` : title;

  const caption = [
    `👀 ${headline}`,
    '',
    brief || `A pauta de ${label} que a comunidade precisa comentar hoje.`,
    '',
    `O que você acha? Comenta aqui e marca alguém que precisa ver isso. 👇`,
    '',
    source,
    hashtags,
  ].filter((line, index, lines) => line !== '' || (index > 0 && lines[index - 1] !== '')).join('\n').trim();

  const script = [
    `ROTEIRO DE REEL · ${format.toUpperCase()} · 30 SEGUNDOS`,
    '',
    `CENA 1 · 0–3s · GANCHO`,
    `Texto na tela: "${headline}"`,
    `Narração: "Presta atenção nisso: ${headline}"`,
    `Visual: fundo escuro com recorte da notícia, zoom lento e tipografia grande.`,
    '',
    `CENA 2 · 3–10s · CONTEXTO`,
    `Narração: "${brief || 'Entenda o contexto em poucos segundos.'}"`,
    `Visual: três cards com a informação principal, ícones originais e transições rápidas.`,
    '',
    `CENA 3 · 10–22s · DETALHE`,
    `Narração: "O ponto que muda tudo é este: confirme os detalhes na fonte e veja o que isso significa para os fãs."`,
    `Visual: comparação antes/depois ou lista curta com no máximo 3 itens.`,
    '',
    `CENA 4 · 22–30s · CTA`,
    `Narração: "Salva este vídeo, comenta sua opinião e segue o Nexo Geek para não perder o próximo capítulo."`,
    `Visual: logo do perfil, botão de seguir e espaço para o @.`,
    '',
    `LEGENDA: ${caption}`,
    '',
    source ? `CRÉDITOS: ${source}` : 'CRÉDITOS: registrar fonte e licença das imagens antes de publicar.',
  ].join('\n');

  const artPrompt = [
    'Editorial Instagram cover, 1080x1350, premium geek culture magazine style, dark charcoal background,',
    'bold modern typography area at the top, glowing coral and magenta accents, subtle grain, depth of field,',
    `visual theme: ${label}, original abstract illustration inspired by the story (no copyrighted characters, no logos),`,
    'high contrast, clean composition, room for headline text, no text baked into the image, no watermarks.',
    '',
    `Tema da matéria: ${headline}.`,
    `Prompt negativo: texto ilegível, marcas registradas, personagens protegidos, rostos reconhecíveis, watermark, baixa resolução.`,
  ].join(' ');

  return {
    headline,
    caption,
    hashtags,
    script,
    artPrompt,
    provider: 'template',
    notes: 'Rascunho gerado por modelo local. Revise fatos, direitos de imagem e tom antes de publicar.',
  };
}

function buildAiPrompt(content, context, fallback) {
  const sources = context
    .map((item) => `- ${item.sourceName}: ${item.title} (${item.url})`)
    .join('\n') || '- Nenhuma fonte vinculada; não invente fatos.';

  return [
    'Você é editor de uma página brasileira de cultura geek no Instagram.',
    'Escreva em português do Brasil, com energia, clareza e sem sensacionalismo.',
    'Nunca invente fatos, datas, números ou declarações. Se faltar informação, use apenas o que foi fornecido.',
    'Não copie o texto das fontes. Reescreva com palavras próprias.',
    '',
    'Responda SOMENTE com um objeto JSON válido com as chaves:',
    '{"headline": "...", "caption": "...", "hashtags": "...", "script": "...", "artPrompt": "..."}',
    '',
    'Regras:',
    '- headline: manchete de até 80 caracteres, sem emoji no início.',
    '- caption: legenda pronta para Instagram, 3 a 5 parágrafos curtos, com gancho, contexto, opinião provocada e CTA. Não inclua hashtags dentro da legenda.',
    '- hashtags: 8 a 10 hashtags em português, separadas por espaço.',
    '- script: roteiro de Reel de 30 segundos dividido em 4 cenas com tempo, narração e descrição visual.',
    '- artPrompt: prompt em inglês para gerar uma capa editorial 1080x1350 original, sem personagens ou logos protegidos e sem texto embutido.',
    '',
    `FORMATO: ${content.format ?? 'Notícia'}`,
    `TÍTULO INTERNO: ${content.title}`,
    `BRIEFING: ${content.brief}`,
    `FONTES:\n${sources}`,
    '',
    `REFERÊNCIA DE ESTILO (não copie literalmente):\n${JSON.stringify(fallback).slice(0, 1800)}`,
  ].join('\n');
}

function parseJsonResponse(text) {
  if (!text) return null;
  const cleaned = text.trim().replace(/^```json\s*/i, '').replace(/```$/, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start === -1 || end <= start) return null;
    try {
      return JSON.parse(cleaned.slice(start, end + 1));
    } catch {
      return null;
    }
  }
}

async function generateWithOpenRouter(content, context, fallback) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return null;

  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': process.env.OPENROUTER_SITE_URL ?? 'http://localhost:5173',
      'X-Title': 'Nexo Geek',
    },
    body: JSON.stringify({
      model: process.env.OPENROUTER_EDITORIAL_MODEL ?? 'openai/gpt-4o-mini',
      temperature: 0.7,
      max_tokens: 1600,
      messages: [{ role: 'user', content: buildAiPrompt(content, context, fallback) }],
    }),
    signal: AbortSignal.timeout(35_000),
  });

  if (!response.ok) throw new Error(`OpenRouter respondeu ${response.status}.`);
  const payload = await response.json();
  const parsed = parseJsonResponse(payload?.choices?.[0]?.message?.content);
  if (!parsed) throw new Error('A resposta da IA não veio em JSON válido.');
  return parsed;
}

export async function generateStudio(content, context = []) {
  const fallback = buildTemplateStudio(content, context);
  if (!process.env.OPENROUTER_API_KEY) return fallback;

  try {
    const generated = await generateWithOpenRouter(content, context, fallback);
    if (!generated) return fallback;
    return {
      headline: trimSentence(generated.headline || fallback.headline, 90),
      caption: String(generated.caption || fallback.caption).trim(),
      hashtags: String(generated.hashtags || fallback.hashtags).trim(),
      script: String(generated.script || fallback.script).trim(),
      artPrompt: String(generated.artPrompt || fallback.artPrompt).trim(),
      provider: 'openrouter',
      notes: 'Rascunho gerado com IA. Revise fatos, direitos de imagem e tom antes de publicar.',
    };
  } catch (error) {
    return {
      ...fallback,
      notes: `A IA não respondeu (${error instanceof Error ? error.message : 'erro desconhecido'}). Usei o modelo local; revise antes de publicar.`,
    };
  }
}
