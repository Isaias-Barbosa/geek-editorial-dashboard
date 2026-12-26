import { hashtagsForProfile } from './profiles.mjs';
import { getEditorialProfile } from './settings.mjs';

const genericCriteria = ['Contexto', 'Qualidade', 'Custo e acesso', 'Atualidade', 'Opinião da comunidade', 'Impacto'];

function categoryOf(profile, category) {
  return profile.categoryMap?.[category] ? category : profile.defaultCategory;
}

function labelOf(profile, category) {
  return profile.categoryMap?.[categoryOf(profile, category)]?.label ?? profile.label.toLowerCase();
}

function criteriaOf(profile, category) {
  return profile.categoryMap?.[categoryOf(profile, category)]?.criteria ?? genericCriteria;
}

function curiositySeedsOf(profile, category) {
  return profile.categoryMap?.[categoryOf(profile, category)]?.curiositySeeds ?? [];
}

function hashtagsFor(content, context = [], profile) {
  return hashtagsForProfile(profile, {
    category: context[0]?.category,
    format: content.format ?? 'Notícia',
  });
}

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

function sourceLine(context = []) {
  if (!context.length) return '';
  const names = [...new Set(context.map((item) => item.sourceName).filter(Boolean))];
  return names.length ? `Fontes: ${names.slice(0, 3).join(', ')}.` : '';
}

export function buildTemplateStudio(content, context = [], profile) {
  const category = categoryOf(profile, context[0]?.category);
  const label = labelOf(profile, category);
  const title = trimSentence(content.title, 92);
  const rawBrief = trimSentence(content.brief, 300);
  const brief = rawBrief.toLowerCase().startsWith(title.toLowerCase())
    ? rawBrief.slice(title.length).replace(/^[\s:–—-]+/, '').trim()
    : rawBrief;
  const hashtags = hashtagsFor(content, context, profile);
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
    `Narração: "Salva este vídeo, comenta sua opinião e ${profile.cta}."`,
    `Visual: logo do perfil, botão de seguir e espaço para o @.`,
    '',
    `LEGENDA: ${caption}`,
    '',
    source ? `CRÉDITOS: ${source}` : 'CRÉDITOS: registrar fonte e licença das imagens antes de publicar.',
  ].join('\n');

  const artPrompt = [
    `Editorial Instagram cover, 1080x1350, ${profile.visualStyle},`,
    `bold modern typography area at the top, visual theme: ${label},`,
    'original abstract illustration inspired by the story (no copyrighted characters, no logos),',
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

function buildAiPrompt(content, context, fallback, profile) {
  const sources = context
    .map((item) => `- ${item.sourceName}: ${item.title} (${item.url})`)
    .join('\n') || '- Nenhuma fonte vinculada; não invente fatos.';

  return [
    `Você é editor da página brasileira ${profile.brandName} (@${profile.handle}) no Instagram, especializada em ${profile.label}.`,
    `Público: ${profile.audience}.`,
    `Tom: ${profile.tone}. CTA preferido: ${profile.cta}.`,
    `Hashtags de assinatura (use quando fizer sentido): ${profile.signatureTags.join(' ') || 'nenhuma obrigatória'}.`,
    'Escreva em português do Brasil, com clareza e sem sensacionalismo.',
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

async function generateWithOpenRouter(content, context, fallback, profile) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return null;

  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': process.env.OPENROUTER_SITE_URL ?? 'http://localhost:5173',
      'X-Title': profile.brandName,
    },
    body: JSON.stringify({
      model: process.env.OPENROUTER_EDITORIAL_MODEL ?? 'openai/gpt-4o-mini',
      temperature: 0.7,
      max_tokens: 1600,
      messages: [{ role: 'user', content: buildAiPrompt(content, context, fallback, profile) }],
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
  const profile = await getEditorialProfile();
  const fallback = buildTemplateStudio(content, context, profile);
  if (!process.env.OPENROUTER_API_KEY) return fallback;

  try {
    const generated = await generateWithOpenRouter(content, context, fallback, profile);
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

function pickCuriositySeed(category, topic, profile) {
  const seeds = curiositySeedsOf(profile, category);
  if (seeds.length) return seeds[Math.floor(Math.random() * seeds.length)];
  const focus = topic.trim() || profile.topics[0] || profile.label.toLowerCase();
  return {
    headline: `O que pouca gente percebe sobre ${focus}`,
    fact: `Antes de aceitar qualquer afirmação sobre ${focus}, vale conferir a fonte original e o contexto. Essa atenção aos detalhes faz diferença em ${profile.label.toLowerCase()} e rende boas conversas na comunidade. Complete com um fato verificado antes de publicar.`,
    topic: focus,
  };
}

function buildTemplateCuriosity({ category, topic = '' }, profile) {
  const safeCategory = categoryOf(profile, category);
  const seed = pickCuriositySeed(safeCategory, topic, profile);
  const label = labelOf(profile, safeCategory);
  const focus = topic.trim() ? trimSentence(topic, 70) : seed.topic;
  const headline = topic.trim()
    ? `Curiosidade sobre ${trimSentence(topic, 62)}`
    : seed.headline;
  const fact = seed.fact;
  const hashtags = hashtagsFor({ format: 'Notícia' }, [{ category: safeCategory }], profile);
  const caption = [
    `🧠 ${headline}`,
    '',
    fact,
    '',
    topic.trim() ? `Tema: ${focus}.` : `Área: ${titleCase(label)}.`,
    '',
    `Você já sabia dessa? Comenta aqui e ${profile.cta}.`,
    '',
    hashtags,
  ].join('\n');

  const artPrompt = [
    `Editorial Instagram cover, 1080x1350, ${profile.visualStyle}, bold headline space, clean composition,`,
    `abstract original illustration inspired by ${label}, theme: ${focus}, no copyrighted characters, no logos, no text baked into image.`,
  ].join(' ');

  return {
    headline: trimSentence(headline, 90),
    fact,
    caption,
    hashtags,
    artPrompt,
    provider: 'template',
    notes: 'Curiosidade gerada localmente. Confirme o fato antes de publicar.',
  };
}

async function generateCuriosityWithOpenRouter({ category, topic = '' }, fallback, profile) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return null;
  const label = labelOf(profile, category);
  const prompt = [
    `Você é editor da página brasileira ${profile.brandName} (@${profile.handle}), especializada em ${profile.label}.`,
    `Tom: ${profile.tone}. Público: ${profile.audience}. CTA preferido: ${profile.cta}.`,
    'Crie UMA curiosidade interessante e verificável, estritamente dentro da categoria e do nicho informados, sem depender de notícia de RSS.',
    'Não invente números específicos, datas exatas, citações ou fatos incertos. Se não tiver certeza, escolha uma curiosidade geral segura.',
    'Responda SOMENTE com JSON válido: {"headline":"...","fact":"...","caption":"...","hashtags":"...","artPrompt":"..."}',
    '',
    `Categoria: ${label}`,
    `Tema opcional: ${topic || 'livre dentro da categoria'}`,
    'caption: texto pronto para Instagram, curto, com gancho e CTA; não inclua hashtags dentro da legenda.',
    `hashtags: 8 a 10 hashtags separadas por espaço, incluindo ${profile.signatureTags.join(' ') || 'hashtags do nicho'}.`,
    'artPrompt: prompt em inglês para capa 1080x1350, sem personagens/logos protegidos e sem texto embutido.',
    '',
    `Referência de estilo: ${JSON.stringify(fallback).slice(0, 900)}`,
  ].join('\n');

  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': process.env.OPENROUTER_SITE_URL ?? 'http://localhost:5173',
      'X-Title': profile.brandName,
    },
    body: JSON.stringify({
      model: process.env.OPENROUTER_EDITORIAL_MODEL ?? 'openai/gpt-4o-mini',
      temperature: 0.8,
      max_tokens: 700,
      messages: [{ role: 'user', content: prompt }],
    }),
    signal: AbortSignal.timeout(35_000),
  });
  if (!response.ok) throw new Error(`OpenRouter respondeu ${response.status}.`);
  const payload = await response.json();
  return parseJsonResponse(payload?.choices?.[0]?.message?.content);
}

export async function generateCuriosity(input = {}) {
  const profile = await getEditorialProfile();
  const category = categoryOf(profile, input.category);
  const topic = String(input.topic ?? '').trim().slice(0, 120);
  const fallback = buildTemplateCuriosity({ category, topic }, profile);
  if (!process.env.OPENROUTER_API_KEY) return fallback;
  try {
    const generated = await generateCuriosityWithOpenRouter({ category, topic }, fallback, profile);
    if (!generated) return fallback;
    return {
      headline: trimSentence(generated.headline || fallback.headline, 90),
      fact: trimSentence(generated.fact || fallback.fact, 320),
      caption: String(generated.caption || fallback.caption).trim(),
      hashtags: String(generated.hashtags || fallback.hashtags).trim(),
      artPrompt: String(generated.artPrompt || fallback.artPrompt).trim(),
      provider: 'openrouter',
      notes: 'Curiosidade gerada com IA. Confirme o fato antes de publicar.',
    };
  } catch (error) {
    return {
      ...fallback,
      notes: `A IA não respondeu (${error instanceof Error ? error.message : 'erro desconhecido'}). Usei o modelo local.`,
    };
  }
}

// Comparativos prontos vêm do perfil ativo. Os textos usam {left}/{right}
// para continuarem corretos mesmo quando o usuário inverte a ordem.

function normalizeComparisonName(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function fillComparisonText(value, left, right) {
  return String(value ?? '')
    .replace(/\{left\}/g, left)
    .replace(/\{right\}/g, right);
}

function swapWinner(winner) {
  if (winner === 'left') return 'right';
  if (winner === 'right') return 'left';
  return 'tie';
}

function findComparisonSeed(left, right, seeds = []) {
  const pair = `${normalizeComparisonName(left)}|${normalizeComparisonName(right)}`;
  for (const seed of seeds) {
    if (`${normalizeComparisonName(seed.left)}|${normalizeComparisonName(seed.right)}` === pair) {
      return { seed, swapped: false };
    }
    if (`${normalizeComparisonName(seed.right)}|${normalizeComparisonName(seed.left)}` === pair) {
      return { seed, swapped: true };
    }
  }
  return null;
}

function composeComparison({
  category,
  left,
  right,
  headline,
  summary,
  criteria,
  verdict,
  hashtags,
  caption,
  carousel,
  script,
  artPrompt,
  provider,
  notes,
}, profile) {
  const safeCategory = categoryOf(profile, category);
  const label = labelOf(profile, safeCategory);
  const cleanCriteria = (Array.isArray(criteria) ? criteria : [])
    .slice(0, 6)
    .map((criterion, index) => ({
      label: trimSentence(criterion?.label || `Critério ${index + 1}`, 60),
      left: trimSentence(criterion?.left || 'Sem informação conferida.', 260),
      right: trimSentence(criterion?.right || 'Sem informação conferida.', 260),
      winner: ['left', 'right', 'tie'].includes(criterion?.winner) ? criterion.winner : 'tie',
    }));
  const finalCriteria = cleanCriteria.length ? cleanCriteria : criteriaOf(profile, safeCategory).map((criterionLabel) => ({
    label: criterionLabel,
    left: 'Complete com um fato conferido.',
    right: 'Complete com um fato conferido.',
    winner: 'tie',
  }));
  const finalHashtags = String(hashtags || hashtagsForProfile(profile, { category: safeCategory, format: 'Comparativo' })).trim();
  const finalHeadline = trimSentence(headline || `${left} x ${right}: qual escolher?`, 90);
  const finalSummary = trimSentence(summary || `Comparativo entre ${left} e ${right} em ${label}.`, 320);
  const finalVerdict = trimSentence(verdict || 'A escolha depende do que você valoriza. Compare os critérios e decida pelo seu perfil.', 480);

  const defaultCaption = [
    `⚖️ ${finalHeadline}`,
    '',
    finalSummary,
    '',
    finalVerdict,
    '',
    'Qual lado você escolhe? Comenta aqui e marca alguém para debater. 👇',
    '',
    finalHashtags,
  ].join('\n');

  const defaultCarousel = [
    `${left} x ${right}`,
    finalSummary,
    ...finalCriteria.slice(0, 4).map((criterion) => [
      criterion.label,
      `${left}: ${criterion.left}`,
      `${right}: ${criterion.right}`,
    ].join('\n')),
    `Veredito\n${finalVerdict}`,
  ].slice(0, 7);

  const defaultScript = [
    `ROTEIRO DE REEL · COMPARATIVO · 30 SEGUNDOS`,
    '',
    `CENA 1 · 0–4s · GANCHO`,
    `Texto na tela: "${left} x ${right}: qual escolher?"`,
    `Narração: "Coloquei ${left} e ${right} lado a lado. Vem ver o que muda na prática."`,
    `Visual: tela dividida com os dois nomes e movimento de câmera.`,
    '',
    `CENA 2 · 4–12s · LADO A`,
    `Narração: "${left} se destaca em ${finalCriteria[0]?.label ?? 'pontos principais'}: ${finalCriteria[0]?.left ?? ''}"`,
    `Visual: cards com no máximo três palavras por ponto.`,
    '',
    `CENA 3 · 12–22s · LADO B`,
    `Narração: "Do outro lado, ${right} responde em ${finalCriteria[1]?.label ?? 'outros critérios'}: ${finalCriteria[1]?.right ?? ''}"`,
    `Visual: transição em split screen e destaque para o critério decisivo.`,
    '',
    `CENA 4 · 22–30s · VEREDITO + CTA`,
    `Narração: "${finalVerdict}"`,
    `Visual: os dois nomes juntos, pergunta na tela e chamada para comentar.`,
    '',
    `LEGENDA: ${defaultCaption}`,
    '',
    'CRÉDITOS: use imagens próprias, licenciadas ou oficiais com permissão.',
  ].join('\n');

  const defaultArtPrompt = [
    `Editorial comparison graphic, 1080x1350, split screen composition, ${profile.visualStyle},`,
    'bold modern typography area at the top,',
    `left side theme: ${left}, right side theme: ${right}, category: ${label}, original abstract illustration,`,
    'no copyrighted characters, no recognizable faces, no logos, no text baked into the image, no watermarks, high contrast, clean layout.',
  ].join(' ');

  const finalCarousel = (Array.isArray(carousel) ? carousel : [])
    .map((slide) => trimSentence(slide, 420))
    .filter(Boolean)
    .slice(0, 7);
  const finalScript = String(script || '').trim();

  return {
    category: safeCategory,
    left,
    right,
    headline: finalHeadline,
    summary: finalSummary,
    criteria: finalCriteria,
    verdict: finalVerdict,
    caption: String(caption || defaultCaption).trim(),
    hashtags: finalHashtags,
    carousel: finalCarousel.length >= 3 ? finalCarousel : defaultCarousel,
    script: finalScript.length > 80 ? finalScript : defaultScript,
    artPrompt: String(artPrompt || defaultArtPrompt).trim(),
    provider,
    notes,
  };
}

function buildTemplateComparison({ category, left, right }, profile) {
  const safeCategory = categoryOf(profile, category);
  const found = findComparisonSeed(left, right, profile.comparisonSeeds);
  if (found) {
    const { seed, swapped } = found;
    return composeComparison({
      category: seed.category,
      left,
      right,
      headline: fillComparisonText(seed.headline, left, right),
      summary: fillComparisonText(seed.summary, left, right),
      criteria: seed.criteria.map((criterion) => ({
        label: criterion.label,
        left: swapped ? criterion.right : criterion.left,
        right: swapped ? criterion.left : criterion.right,
        winner: swapped ? swapWinner(criterion.winner) : criterion.winner,
      })),
      verdict: fillComparisonText(seed.verdict, left, right),
      provider: 'template',
      notes: 'Comparativo montado com um modelo local verificado. Confira os detalhes e atualize o que tiver mudado.',
    }, profile);
  }

  const labels = criteriaOf(profile, safeCategory);
  const label = labelOf(profile, safeCategory);
  const criteria = labels.map((criterion) => ({
    label: criterion,
    left: `Ponto forte de ${left} em ${criterion.toLowerCase()}: complete com um fato conferido.`,
    right: `Ponto forte de ${right} em ${criterion.toLowerCase()}: complete com um fato conferido.`,
    winner: 'tie',
  }));

  return composeComparison({
    category,
    left,
    right,
    headline: `${left} x ${right}: qual escolher?`,
    summary: `Comparativo entre ${left} e ${right} em ${label}. Use os critérios abaixo para organizar os argumentos e chegar a um veredito justo.`,
    criteria,
    verdict: `Não existe vencedor universal entre ${left} e ${right}. A melhor escolha depende do que você valoriza: custo, história, desempenho ou comunidade.`,
    provider: 'template',
    notes: 'Modelo local criou a estrutura do comparativo. Preencha os critérios com fatos conferidos antes de publicar.',
  }, profile);
}

async function generateComparisonWithOpenRouter({ category, left, right }, fallback, profile) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return null;
  const label = labelOf(profile, category);
  const prompt = [
    `Você é editor da página brasileira ${profile.brandName} (@${profile.handle}), especializada em ${profile.label}.`,
    `Tom: ${profile.tone}. Público: ${profile.audience}. CTA preferido: ${profile.cta}.`,
    'Monte um comparativo claro, útil e honesto entre exatamente os dois lados informados abaixo. Nunca substitua os nomes por outros exemplos.',
    'Não invente fatos, números, datas ou declarações.',
    'Quando não tiver certeza de um dado específico, use uma avaliação qualitativa e segura em vez de inventar.',
    'Não copie textos de terceiros. Escreva com palavras próprias.',
    '',
    'Responda SOMENTE com JSON válido neste formato:',
    '{"headline":"...","summary":"...","criteria":[{"label":"...","left":"...","right":"...","winner":"left|right|tie"}],"verdict":"...","caption":"...","hashtags":"...","carousel":["..."],"script":"...","artPrompt":"..."}',
    '',
    'Regras:',
    '- headline: até 80 caracteres, com os dois nomes.',
    '- summary: 2 frases, até 320 caracteres.',
    '- criteria: 4 a 6 critérios. "left" e "right" devem comparar o mesmo aspecto usando fatos seguros.',
    '- winner: "left", "right" ou "tie" em cada critério.',
    '- verdict: veredito equilibrado, explicando para qual perfil cada lado faz mais sentido.',
    '- caption: legenda pronta para Instagram, com gancho, contexto, veredito e CTA. Sem hashtags dentro da legenda.',
    `- hashtags: 8 a 10 hashtags separadas por espaço, incluindo ${profile.signatureTags.join(' ') || 'hashtags do nicho'}.`,
    '- carousel: 5 a 7 slides curtos, com um critério por slide quando possível.',
    '- script: roteiro de Reel de 30 segundos em cenas, com narração e visual.',
    '- artPrompt: prompt em inglês para capa 1080x1350 em split screen, sem personagens, rostos, logos protegidos ou texto embutido.',
    '',
    `Categoria: ${label}`,
    `Lado A: ${left}`,
    `Lado B: ${right}`,
    '',
    `Referência de estrutura (não copie literalmente):\n${JSON.stringify(fallback).slice(0, 2200)}`,
  ].join('\n');

  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': process.env.OPENROUTER_SITE_URL ?? 'http://localhost:5173',
      'X-Title': profile.brandName,
    },
    body: JSON.stringify({
      model: process.env.OPENROUTER_EDITORIAL_MODEL ?? 'openai/gpt-4o-mini',
      temperature: 0.65,
      max_tokens: 2200,
      messages: [{ role: 'user', content: prompt }],
    }),
    signal: AbortSignal.timeout(40_000),
  });
  if (!response.ok) throw new Error(`OpenRouter respondeu ${response.status}.`);
  const payload = await response.json();
  return parseJsonResponse(payload?.choices?.[0]?.message?.content);
}

export async function generateComparison(input = {}) {
  const profile = await getEditorialProfile();
  const category = categoryOf(profile, input.category);
  const left = trimSentence(String(input.left ?? '').trim(), 80);
  const right = trimSentence(String(input.right ?? '').trim(), 80);
  if (!left || !right) throw new Error('Informe os dois lados do comparativo.');
  if (normalizeComparisonName(left) === normalizeComparisonName(right)) {
    throw new Error('Escolha dois lados diferentes para comparar.');
  }

  const fallback = buildTemplateComparison({ category, left, right }, profile);
  const effectiveCategory = fallback.category || category;
  if (!process.env.OPENROUTER_API_KEY) return fallback;

  try {
    const generated = await generateComparisonWithOpenRouter({ category: effectiveCategory, left, right }, fallback, profile);
    if (!generated) return fallback;
    return composeComparison({
      category: effectiveCategory,
      left,
      right,
      headline: generated.headline || fallback.headline,
      summary: generated.summary || fallback.summary,
      criteria: Array.isArray(generated.criteria) && generated.criteria.length >= 3
        ? generated.criteria
        : fallback.criteria,
      verdict: generated.verdict || fallback.verdict,
      hashtags: generated.hashtags || fallback.hashtags,
      caption: generated.caption || fallback.caption,
      carousel: generated.carousel || fallback.carousel,
      script: generated.script || fallback.script,
      artPrompt: generated.artPrompt || fallback.artPrompt,
      provider: 'openrouter',
      notes: 'Comparativo gerado com IA. Confira cada critério e o veredito antes de publicar.',
    }, profile);
  } catch (error) {
    return {
      ...fallback,
      notes: `A IA não respondeu (${error instanceof Error ? error.message : 'erro desconhecido'}). Usei o modelo local; preencha os critérios com fatos conferidos.`,
    };
  }
}
