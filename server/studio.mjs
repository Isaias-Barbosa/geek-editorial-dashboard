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

const curiositySeeds = {
  anime: [
    { headline: 'O detalhe escondido nos animes que pouca gente percebe', fact: 'Muitos animes usam “eyecatchs” no meio do episódio não só como estilo, mas como ponto técnico para a pausa comercial no Japão. Com o streaming, eles viraram assinatura artística.', topic: 'bastidores de anime' },
    { headline: 'Mangakás também são mestres de prazo impossível', fact: 'Em revistas semanais, é comum capítulos serem produzidos em ciclos curtíssimos, com assistentes cuidando de cenários, retículas e finalização para o autor focar no roteiro e nos personagens.', topic: 'produção de mangá' },
    { headline: 'A voz de um personagem pode mudar tudo', fact: 'No Japão, seiyuus são celebridades e muitas vezes influenciam a popularidade de um personagem. Uma interpretação marcante pode transformar uma cena comum em momento icônico.', topic: 'dublagem japonesa' },
  ],
  games: [
    { headline: 'O bug que virou feature em games', fact: 'Vários mecânicas famosas nasceram de comportamentos não planejados. Desenvolvedores às vezes percebem que o “erro” é divertido e decidem manter, equilibrar e transformar em parte oficial do jogo.', topic: 'curiosidades de games' },
    { headline: 'NPCs têm mais trabalho do que você imagina', fact: 'Por trás de um NPC simples existe IA de comportamento, animações, rotas, falas e gatilhos. Um personagem “de fundo” pode exigir semanas de ajuste para parecer natural.', topic: 'desenvolvimento de jogos' },
    { headline: 'Trilha sonora também é gameplay', fact: 'Em muitos jogos, a música muda conforme a ação: exploração, combate ou perigo. Esse design de áudio guia a emoção do jogador sem ele perceber conscientemente.', topic: 'áudio em games' },
  ],
  cinema: [
    { headline: 'O som de cinema nem sempre é o que você pensa', fact: 'Muitos efeitos sonoros são criados em estúdio com objetos comuns. O som de ossos quebrando, por exemplo, já foi feito com vegetais; a magia está na mixagem e no contexto.', topic: 'bastidores de cinema' },
    { headline: 'Pós-créditos viraram linguagem própria', fact: 'As cenas pós-créditos se popularizaram como recompensa para fãs e ferramenta de universo compartilhado. Hoje, muita gente fica até o fim esperando uma pista do futuro.', topic: 'cultura pop no cinema' },
  ],
  comics: [
    { headline: 'Quadrinhos são storyboard puro', fact: 'A linguagem dos quadrinhos influenciou diretamente o cinema: enquadramento, ritmo de página e direção de olhar funcionam como um storyboard pronto para a tela.', topic: 'linguagem dos quadrinhos' },
    { headline: 'Uma capa pode vender uma era inteira', fact: 'Capas icônicas não só atraem leitores; elas definem o tom de personagens e fases. Muitas viram referência visual por décadas, mesmo depois de reboots.', topic: 'história dos quadrinhos' },
  ],
  tech: [
    { headline: 'A tecnologia por trás do seu fandom', fact: 'De streaming a motores de jogo, a tecnologia mudou como fãs consomem cultura geek. Render em tempo real, compressão de vídeo e nuvem tornaram experiências antes impossíveis parte da rotina.', topic: 'tecnologia e cultura geek' },
  ],
  geek: [
    { headline: 'Easter egg é carinho de fã para fã', fact: 'Easter eggs começaram como segredos escondidos por criadores, mas viraram parte da cultura geek. Encontrar uma referência cria sensação de comunidade e recompensa a atenção.', topic: 'curiosidades geek' },
    { headline: 'Fandom também preserva história', fact: 'Comunidades de fãs documentam, traduzem, arquivam e discutem obras por anos. Em muitos casos, esse trabalho coletivo ajuda a manter viva a memória de séries, jogos e HQs.', topic: 'comunidades fandom' },
  ],
};

function pickCuriositySeed(category) {
  const seeds = curiositySeeds[category] ?? curiositySeeds.geek;
  return seeds[Math.floor(Math.random() * seeds.length)];
}

function buildTemplateCuriosity({ category = 'geek', topic = '' }) {
  const seed = pickCuriositySeed(category);
  const label = categoryLabels[category] ?? categoryLabels.geek;
  const focus = topic.trim() ? trimSentence(topic, 70) : seed.topic;
  const headline = topic.trim()
    ? `Curiosidade geek: ${trimSentence(topic, 62)}`
    : seed.headline;
  const fact = seed.fact;
  const hashtags = hashtagsFor({ format: 'Notícia' }, [{ category }]);
  const caption = [
    `🧠 ${headline}`,
    '',
    fact,
    '',
    topic.trim() ? `Tema: ${focus}.` : `Área: ${titleCase(label)}.`,
    '',
    'Você já sabia dessa? Comenta aqui e manda pra quem curte cultura geek.',
    '',
    hashtags,
  ].join('\n');

  const artPrompt = [
    'Editorial Instagram cover, 1080x1350, dark premium geek aesthetic, bold headline space, coral and magenta glow, subtle grain, clean composition,',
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

async function generateCuriosityWithOpenRouter({ category = 'geek', topic = '' }, fallback) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return null;
  const label = categoryLabels[category] ?? categoryLabels.geek;
  const prompt = [
    'Você é editor de uma página brasileira de cultura geek no Instagram.',
    'Crie UMA curiosidade interessante e verificável, sem depender de notícia de RSS.',
    'Não invente números específicos, datas exatas, citações ou fatos incertos. Se não tiver certeza, escolha uma curiosidade geral segura.',
    'Responda SOMENTE com JSON válido: {"headline":"...","fact":"...","caption":"...","hashtags":"...","artPrompt":"..."}',
    '',
    `Categoria: ${label}`,
    `Tema opcional: ${topic || 'livre dentro da categoria'}`,
    'caption: texto pronto para Instagram, curto, com gancho e CTA; não inclua hashtags dentro da legenda.',
    'hashtags: 8 a 10 hashtags separadas por espaço.',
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
      'X-Title': 'Nexo Geek',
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
  const category = Object.hasOwn(categoryLabels, input.category) ? input.category : 'geek';
  const topic = String(input.topic ?? '').trim().slice(0, 120);
  const fallback = buildTemplateCuriosity({ category, topic });
  if (!process.env.OPENROUTER_API_KEY) return fallback;
  try {
    const generated = await generateCuriosityWithOpenRouter({ category, topic }, fallback);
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
