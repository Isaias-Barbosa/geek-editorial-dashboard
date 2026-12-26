// Perfis editoriais: uma única fonte de verdade para identidade, nicho, radar,
// categorias, vocabulário de relevância, prompts de IA, exemplos e paleta visual.
// Trocar o perfil em Configurações adapta o painel inteiro sem apagar dados antigos.
import { sources as geekSources, sourceCategories as geekCategories } from './sources.mjs';

export const DEFAULT_BRAND = 'Nexo Geek';
export const DEFAULT_HANDLE = 'nexogeek2026';

export function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function slugify(value) {
  return normalizeText(value)
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 28) || 'pagina';
}

export function tagOf(value) {
  return normalizeText(value)
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 32) || 'pagina';
}

export function initialsOf(value) {
  const words = String(value ?? '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return 'NG';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function brandWords(value) {
  const words = String(value ?? DEFAULT_BRAND).trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) return [words[0] ?? DEFAULT_BRAND, ''];
  return [words[0], words.slice(1).join(' ')];
}

function gnews(query, locale = 'pt-BR') {
  const isPt = locale.startsWith('pt');
  const params = isPt
    ? { q: query, hl: 'pt-BR', gl: 'BR', ceid: 'BR:pt-419' }
    : { q: query, hl: 'en-US', gl: 'US', ceid: 'US:en' };
  return `https://news.google.com/rss/search?${new URLSearchParams(params).toString()}`;
}

function feed(id, name, category, feedUrl, note, extra = {}) {
  return {
    id,
    name,
    category,
    type: 'rss',
    feedUrl,
    website: extra.website ?? null,
    role: extra.role ?? 'editorial',
    language: extra.language ?? 'pt-BR',
    region: extra.region ?? 'BR',
    status: 'active',
    note,
  };
}

function manualSource(name, category, note) {
  return {
    id: 'official-press',
    name,
    category,
    type: 'manual',
    website: '',
    role: 'primary',
    language: 'varia',
    region: 'global',
    status: 'manual',
    note,
  };
}

const genericOffTopic = [
  'eleicao', 'eleicoes', 'lula', 'bolsonaro', 'congresso', 'senado', 'stf', 'governo federal',
  'prefeitura', 'vereador', 'deputado', 'ministro', 'trump', 'election', 'congress', 'senate',
  'bolsa de valores', 'ibovespa', 'dolar', 'inflacao', 'selic', 'juros', 'imposto de renda',
  'receita federal', 'fgts', 'previdencia', 'salario minimo', 'cartao de credito', 'emprestimo',
  'imovel', 'imoveis', 'apartamento', 'aluguel', 'financiamento imobiliario', 'condominio',
  'futebol', 'campeonato brasileiro', 'flamengo', 'corinthians', 'palmeiras', 'neymar', 'messi',
  'copa do mundo', 'olimpiadas', 'nba', 'nfl', 'volei', 'football', 'super bowl', 'ufc', 'boxe',
  'previsao do tempo', 'temperatura', 'furacao', 'terremoto', 'enchente', 'climate change',
  'aquecimento global', 'mudanca climatica', 'horoscopo', 'signo', 'loteria', 'mega-sena',
  'emprego', 'vaga de emprego', 'concurso publico', 'receita de', 'dieta', 'emagrecer',
  'maquiagem', 'acidente na rodovia', 'pedagio',
];

const formatTags = {
  Reel: ['#reels', '#viral'],
  Carrossel: ['#carrossel', '#conteudo'],
  Notícia: ['#noticias', '#fiqueinformado'],
  Comparativo: ['#comparativo', '#dicas'],
  Arte: ['#arte', '#criatividade'],
};

const geekTerms = [
  'anime', 'animes', 'manga', 'mangas', 'otaku', 'crunchyroll', 'shonen', 'seinen',
  'light novel', 'cosplay', 'akihabara', 'jujutsu', 'naruto', 'one piece', 'dragon ball',
  'demon slayer', 'attack on titan', 'my hero academia', 'studio ghibli', 'ghibli', 'waifu',
  'isekai', 'tokusatsu', 'kaiju', 'pokemon', 'digimon', 'yugioh', 'sailor moon', 'evangelion',
  'game', 'games', 'jogo', 'jogos', 'videogame', 'videogames', 'video game', 'playstation',
  'xbox', 'nintendo', 'switch', 'steam', 'epic games', 'rpg', 'esports', 'e-sports',
  'fortnite', 'minecraft', 'zelda', 'mario', 'sonic', 'capcom', 'square enix', 'fromsoftware',
  'ubisoft', 'riot games', 'gta', 'call of duty', 'valorant', 'league of legends',
  'final fantasy', 'resident evil', 'god of war', 'hollow knight', 'silksong', 'indie game',
  'game pass', 'nintendo direct', 'state of play', 'summer game fest', 'the game awards',
  'filme', 'filmes', 'serie', 'series', 'cinema', 'trailer', 'netflix', 'disney+', 'hbo',
  'prime video', 'streaming', 'oscar', 'bilheteria', 'marvel', 'dc studios', 'star wars',
  'harry potter', 'senhor dos aneis', 'casa do dragao', 'round 6', 'stranger things',
  'the last of us', 'fallout', 'pixar', 'duna', 'dune', 'sci-fi', 'ficcao cientifica',
  'anime movie', 'live-action', 'live action', 'spin-off', 'temporada', 'episodio',
  'quadrinhos', 'quadrinho', 'hq', 'hqs', 'comic', 'comics', 'dc comics', 'marvel comics',
  'panini', 'graphic novel', 'webtoon', 'coringa', 'batman', 'superman', 'homem-aranha',
  'spider-man', 'x-men', 'watchmen', 'manga capa', 'capa variante',
  'inteligencia artificial', 'iphone', 'android', 'samsung', 'google', 'apple', 'microsoft',
  'windows', 'linux', 'nvidia', 'amd', 'intel', 'gpu', 'console', 'consoles', 'realidade virtual',
  'realidade aumentada', 'drone', 'robo', 'robos', 'startup', 'software', 'hardware', 'chip',
  'processador', 'notebook', 'smartphone', 'gadget', 'cyber', 'hacker', 'seguranca digital',
  'criptomoeda', 'bitcoin', 'blockchain', 'metaverso', 'nft', 'open source', 'codigo aberto',
];

const geekOffTopic = [
  'carro', 'carros', 'suv', 'suvs', 'sedan', 'picape', 'caminhonete', 'motocicleta', 'moto',
  'veiculo', 'veiculos', 'automovel', 'automotivo', 'concessionaria', 'combustivel', 'gasolina',
  'etanol', 'hibrido', 'hibridos', 'byd', 'toyota', 'honda', 'volkswagen', 'chevrolet', 'fiat',
  'renault', 'nissan', 'jeep', 'jaecoo', 'chery', 'caoa', 'stellantis', 'peugeot', 'citroen',
  'mitsubishi', 'bmw', 'mercedes', 'audi', 'porsche', 'ferrari', 'lamborghini', 'volvo',
  'ford', 'yaris', 'car', 'cars', 'automotive', 'verstappen', 'nordschleife', 'toto wolff',
  'motorsport', 'racing', 'superbike', 'motogp', 'corolla', 'hb20', 'onix', 'kwid', 't-cross',
  'nivus', 'polo', 'compass', 'gato', 'gatos', 'felino', 'felinos', 'cachorro', 'cachorros',
  ...genericOffTopic,
  'geladeira', 'eletrodomestico', 'fogao', 'micro-ondas', 'aspirador', 'lava-loucas',
  'maquina de lavar', 'air fryer', 'ar-condicionado', 'beleza', 'moda',
];

const geekPreset = {
  id: 'geek',
  label: 'Cultura geek',
  emoji: '🎮',
  description: 'Anime, games, cinema, quadrinhos, tecnologia e cultura pop.',
  brandName: DEFAULT_BRAND,
  handle: DEFAULT_HANDLE,
  tone: 'energetica, clara e próxima da comunidade, sem sensacionalismo',
  audience: 'fãs de anime, games, cinema, quadrinhos e cultura pop no Brasil',
  cta: 'segue o {brand} para não perder o próximo capítulo',
  visualStyle: 'premium geek culture magazine style, dark charcoal background, glowing coral and magenta accents, subtle grain',
  theme: { lime: '#c8ff4d', cyan: '#29e4ff', coral: '#ff5d73', violet: '#a66bff' },
  signatureTags: ['#culturageek', '#geekbrasil'],
  includeTerms: geekTerms,
  excludeTerms: geekOffTopic,
  categories: [
    {
      id: 'anime', label: 'Anime e mangá', emoji: '⛩️', bonus: 10,
      tags: ['#anime', '#manga', '#otaku'],
      criteria: ['História e ritmo', 'Construção de mundo', 'Personagens', 'Animação e trilha', 'Episódios filler', 'Legado'],
      curiositySeeds: [
        { headline: 'O detalhe escondido nos animes que pouca gente percebe', fact: 'Muitos animes usam “eyecatchs” no meio do episódio não só como estilo, mas como ponto técnico para a pausa comercial no Japão. Com o streaming, eles viraram assinatura artística.', topic: 'bastidores de anime' },
        { headline: 'Mangakás também são mestres de prazo impossível', fact: 'Em revistas semanais, é comum capítulos serem produzidos em ciclos curtíssimos, com assistentes cuidando de cenários, retículas e finalização para o autor focar no roteiro e nos personagens.', topic: 'produção de mangá' },
        { headline: 'A voz de um personagem pode mudar tudo', fact: 'No Japão, seiyuus são celebridades e muitas vezes influenciam a popularidade de um personagem. Uma interpretação marcante pode transformar uma cena comum em momento icônico.', topic: 'dublagem japonesa' },
      ],
    },
    {
      id: 'games', label: 'Games', emoji: '🎮', bonus: 10,
      tags: ['#games', '#gamer', '#videogame'],
      criteria: ['Gameplay', 'Exclusivos', 'História e campanha', 'Serviços e assinatura', 'Desempenho', 'Preço e custo'],
      curiositySeeds: [
        { headline: 'O bug que virou feature em games', fact: 'Várias mecânicas famosas nasceram de comportamentos não planejados. Desenvolvedores às vezes percebem que o “erro” é divertido e decidem manter, equilibrar e transformar em parte oficial do jogo.', topic: 'curiosidades de games' },
        { headline: 'NPCs têm mais trabalho do que você imagina', fact: 'Por trás de um NPC simples existe IA de comportamento, animações, rotas, falas e gatilhos. Um personagem “de fundo” pode exigir semanas de ajuste para parecer natural.', topic: 'desenvolvimento de jogos' },
        { headline: 'Trilha sonora também é gameplay', fact: 'Em muitos jogos, a música muda conforme a ação: exploração, combate ou perigo. Esse design de áudio guia a emoção do jogador sem ele perceber conscientemente.', topic: 'áudio em games' },
      ],
    },
    {
      id: 'cinema', label: 'Cinema e séries', emoji: '🎬', bonus: 10,
      tags: ['#cinema', '#series', '#streaming'],
      criteria: ['Roteiro', 'Elenco e atuação', 'Ritmo e direção', 'Efeitos e visual', 'Trilha sonora', 'Impacto cultural'],
      curiositySeeds: [
        { headline: 'O som de cinema nem sempre é o que você pensa', fact: 'Muitos efeitos sonoros são criados em estúdio com objetos comuns. O som de ossos quebrando, por exemplo, já foi feito com vegetais; a magia está na mixagem e no contexto.', topic: 'bastidores de cinema' },
        { headline: 'Pós-créditos viraram linguagem própria', fact: 'As cenas pós-créditos se popularizaram como recompensa para fãs e ferramenta de universo compartilhado. Hoje, muita gente fica até o fim esperando uma pista do futuro.', topic: 'cultura pop no cinema' },
      ],
    },
    {
      id: 'comics', label: 'Quadrinhos', emoji: '💥', bonus: 10,
      tags: ['#quadrinhos', '#hq', '#comics'],
      criteria: ['Roteiro', 'Arte', 'Personagens', 'Universo compartilhado', 'Acessibilidade', 'Adaptações'],
      curiositySeeds: [
        { headline: 'Quadrinhos são storyboard puro', fact: 'A linguagem dos quadrinhos influenciou diretamente o cinema: enquadramento, ritmo de página e direção de olhar funcionam como um storyboard pronto para a tela.', topic: 'linguagem dos quadrinhos' },
        { headline: 'Uma capa pode vender uma era inteira', fact: 'Capas icônicas não só atraem leitores; elas definem o tom de personagens e fases. Muitas viram referência visual por décadas, mesmo depois de reboots.', topic: 'história dos quadrinhos' },
      ],
    },
    {
      id: 'tech', label: 'Tecnologia', emoji: '⚡', bonus: 2,
      tags: ['#tecnologia', '#gadgets', '#inovacao'],
      criteria: ['Desempenho', 'Design e construção', 'Software e recursos', 'Bateria e autonomia', 'Ecossistema', 'Preço'],
      curiositySeeds: [
        { headline: 'A tecnologia por trás do seu fandom', fact: 'De streaming a motores de jogo, a tecnologia mudou como fãs consomem cultura geek. Render em tempo real, compressão de vídeo e nuvem tornaram experiências antes impossíveis parte da rotina.', topic: 'tecnologia e cultura geek' },
      ],
    },
    {
      id: 'geek', label: 'Cultura pop', emoji: '✦', bonus: 6,
      tags: ['#culturageek', '#geek', '#nerd'],
      criteria: ['Originalidade', 'Impacto cultural', 'Personagens', 'Acessibilidade', 'Comunidade', 'Legado'],
      curiositySeeds: [
        { headline: 'Easter egg é carinho de fã para fã', fact: 'Easter eggs começaram como segredos escondidos por criadores, mas viraram parte da cultura geek. Encontrar uma referência cria sensação de comunidade e recompensa a atenção.', topic: 'curiosidades geek' },
        { headline: 'Fandom também preserva história', fact: 'Comunidades de fãs documentam, traduzem, arquivam e discutem obras por anos. Em muitos casos, esse trabalho coletivo ajuda a manter viva a memória de séries, jogos e HQs.', topic: 'comunidades fandom' },
      ],
    },
    {
      id: 'official', label: 'Fontes primárias', emoji: '📌', bonus: 2,
      tags: ['#culturageek', '#nerd'],
      criteria: ['Originalidade', 'Impacto cultural', 'Acessibilidade', 'Comunidade'],
      curiositySeeds: [],
    },
  ],
  comparisonSeeds: [
    {
      category: 'games', left: 'PlayStation 5', right: 'Xbox Series X',
      headline: '{left} x {right}: qual console combina com você?',
      summary: 'Os dois são consoles de nova geração, com jogos em alta qualidade e carregamentos curtos. A escolha passa menos pelo hardware e mais pelo catálogo, serviço e custo.',
      criteria: [
        { label: 'Exclusivos', left: 'Franquias single-player e experiências cinematográficas são o principal diferencial.', right: 'Menos exclusivos de peso, mas com estúdios variados e lançamentos no Game Pass.', winner: 'left' },
        { label: 'Serviços e assinatura', left: 'Tem catálogo próprio, porém sem lançamentos first-party no dia um.', right: 'O Game Pass inclui jogos first-party no lançamento e uma biblioteca enorme.', winner: 'right' },
        { label: 'Retrocompatibilidade', left: 'Roda a biblioteca de PS4 com melhorias.', right: 'Abre jogos de várias gerações Xbox.', winner: 'right' },
        { label: 'Desempenho', left: 'SSD rápido e carregamentos curtos.', right: 'Hardware potente e boa entrega de taxa de quadros.', winner: 'tie' },
        { label: 'Preço e custo', left: 'Console e jogos caros no Brasil, com promoções pontuais.', right: 'A assinatura reduz o custo por jogo, mas o console também é caro.', winner: 'tie' },
      ],
      verdict: 'Se exclusivos narrativos pesam mais, {left} é a escolha natural. Se você quer testar muitos jogos pagando menos por título, {right} e o Game Pass fazem mais sentido. O vencedor depende do seu jeito de jogar.',
    },
    {
      category: 'anime', left: 'Naruto', right: 'One Piece',
      headline: '{left} x {right}: duas eras dos animes de aventura',
      summary: 'Duas obras gigantes do shounen com propostas diferentes: uma história concluída e outra em andamento, ambas com fandoms enormes e influência duradoura.',
      criteria: [
        { label: 'História e conclusão', left: 'Trama fechada, com começo, meio e fim definidos.', right: 'História em andamento, com mistérios e arcos novos.', winner: 'tie' },
        { label: 'Construção de mundo', left: 'Mundo ninja com aldeias, clãs e sistema de poder bem delimitado.', right: 'Mares, ilhas e tripulações em expansão constante.', winner: 'tie' },
        { label: 'Personagens', left: 'Núcleo menor, com arcos de evolução marcantes.', right: 'Elenco enorme, com destaque para diferentes tripulações.', winner: 'tie' },
        { label: 'Episódios filler', left: 'Tem blocos de filler e flashbacks que podem quebrar o ritmo.', right: 'Episódios e arcos longos, com pausas e recapitulações.', winner: 'tie' },
        { label: 'Legado', left: 'Influenciou uma geração de animes, jogos e cosplays.', right: 'É um dos maiores fenômenos de longa duração do mercado.', winner: 'tie' },
      ],
      verdict: 'Naruto é a escolha para quem quer uma jornada completa e um sistema de poder fechado. One Piece é para quem gosta de aventura longa e mundo em expansão. Comparar os dois é comparar dois modelos de shounen, não dois erros e acertos.',
    },
    {
      category: 'comics', left: 'Marvel', right: 'DC',
      headline: '{left} x {right}: qual universo tem a sua cara?',
      summary: 'As duas maiores editoras de super-heróis dos EUA têm abordagens diferentes: uma aposta em universo compartilhado e humor; a outra em ícones e tons variados.',
      criteria: [
        { label: 'Universo compartilhado', left: 'Continuidade interligada e eventos que atravessam várias séries.', right: 'Universo com continuidade, mas menos dependente de eventos para entender cada herói.', winner: 'left' },
        { label: 'Personagens', left: 'Heróis populares e presença forte no cinema.', right: 'Ícones fundadores do gênero, como Superman, Batman e Mulher-Maravilha.', winner: 'tie' },
        { label: 'Arte e gêneros', left: 'Super-heróis, espionagem, cosmic e humor.', right: 'Do noir do Batman ao horror do Monstro do Pântano.', winner: 'right' },
        { label: 'Acessibilidade', left: 'Eventos enormes podem exigir leitura prévia.', right: 'Séries solo e graphic novels facilitam começar.', winner: 'right' },
        { label: 'Adaptações', left: 'Universo cinematográfico consolidado e serializado.', right: 'Filmes e séries com tons e continuidades independentes.', winner: 'tie' },
      ],
      verdict: 'Marvel entrega escala e interligação; DC oferece ícones e histórias solo que funcionam como porta de entrada. Para começar, escolha pelo personagem que te chama mais atenção, não pela editora.',
    },
  ],
  sources: geekSources,
  categoriesMap: geekCategories,
  exampleTitle: 'Os 5 animes mais aguardados de 2027',
  exampleHashtags: '#culturageek #anime #games',
  ideaPrompts: [
    'Comparativo entre dois clássicos da cultura geek',
    'Mito x verdade sobre produção de games e animes',
    'Curiosidade de bastidores que pouca gente conhece',
    'Notícia recente explicada em 5 slides',
  ],
  curiosityTopicPlaceholder: 'Ex.: One Piece, dublagem, RPG de mesa…',
  comparisonSuggestions: ['PlayStation 5', 'Xbox Series X'],
  offTopicHint: 'Carros, imóveis, finanças, política e esportes ficam ocultos por padrão.',
  settingsStep: 'Feeds RSS e fontes oficiais trazem manchetes de anime, games, cinema, quadrinhos e tecnologia. Você escolhe o que vira pauta.',
};

const catsPreset = {
  id: 'cats',
  label: 'Gatos e felinos',
  emoji: '🐱',
  description: 'Raças, cuidados, comportamento, adoção e cultura felina.',
  brandName: 'Clube dos Gatos',
  handle: 'clubedosgatos',
  tone: 'acolhedora, curiosa e responsável, com carinho pelos animais e sem sensacionalismo',
  audience: 'amantes de gatos, tutores, protetores e curiosos sobre felinos no Brasil',
  cta: 'segue o {brand} para mais histórias e cuidados felinos',
  visualStyle: 'warm premium pet editorial magazine style, cream and charcoal tones, glowing amber and coral accents, playful soft grain',
  theme: { lime: '#ffd166', cyan: '#7ce0c3', coral: '#ff7a90', violet: '#d4a5ff' },
  signatureTags: ['#gatos', '#catlovers'],
  includeTerms: [
    'gato', 'gatos', 'gatinho', 'gatinhos', 'felino', 'felinos', 'miau', 'ronronar', 'ronronho',
    'bigode', 'bigodes', 'pata', 'patas', 'cauda', 'pelagem', 'raca', 'racas', 'siamês', 'siames',
    'persa', 'maine coon', 'ragdoll', 'bengala', 'sphynx', 'british shorthair', 'scottish fold',
    'averness', 'selvagem', 'adocao', 'adotar', 'resgate', 'abrigo', 'protetor', 'protetora',
    'tutor', 'tutora', 'veterinario', 'veterinaria', 'clinica veterinaria', 'saude animal',
    'racao', 'ração', 'areia', 'arranhador', 'brinquedo', 'cuidados', 'castracao', 'castração',
    'vacina', 'verminifugo', 'comportamento felino', 'estresse', 'enriquecimento ambiental',
    'cat', 'cats', 'kitten', 'kittens', 'feline', 'pet', 'pets',
  ],
  excludeTerms: [
    'carro', 'carros', 'suv', 'automovel', 'automotivo', 'concessionaria', 'gasolina', 'byd',
    'toyota', 'volkswagen', 'cachorro', 'cachorros', 'caes', 'cães', 'cachorrinho',
    'anime', 'games', 'playstation', 'xbox', 'cinema', 'quadrinhos', 'marvel', 'dc comics',
    ...genericOffTopic,
  ],
  categories: [
    {
      id: 'racas', label: 'Raças e felinos', emoji: '🐱', bonus: 10,
      tags: ['#gatos', '#racasdegatos', '#felinos'],
      criteria: ['Temperamento', 'Nível de cuidado', 'Convivência', 'Expectativa de vida', 'Espaço ideal', 'Custo estimado'],
      curiositySeeds: [
        { headline: 'Por que o gato ronrona mesmo quando está calmo?', fact: 'O ronronar não é sinal só de contentamento: felinos também ronronam em momentos de desconforto ou recuperação. Observe sempre o contexto, o apetite e a postura do animal.', topic: 'ronronar' },
        { headline: 'O bigode é muito mais que estética', fact: 'Os bigodes ajudam o gato a medir espaços, sentir vibrações no ar e proteger os olhos. Por isso, nunca devem ser cortados.', topic: 'bigodes e sentidos' },
        { headline: 'Cada gato tem um “dialeto” com o tutor', fact: 'Estudos sobre comunicação felina indicam que muitos gatos ajustam o tom e a frequência dos miados quando interagem com pessoas, criando um jeito próprio de pedir atenção ou comida.', topic: 'comunicação felina' },
      ],
    },
    {
      id: 'cuidados', label: 'Cuidados e saúde', emoji: '🩺', bonus: 10,
      tags: ['#cuidadoscomgatos', '#saudeanimal', '#tutores'],
      criteria: ['Alimentação', 'Higiene', 'Prevenção', 'Acompanhamento veterinário', 'Enriquecimento', 'Custo mensal'],
      curiositySeeds: [
        { headline: 'Gatos precisam de água em lugares diferentes da ração', fact: 'Na natureza, felinos evitam beber perto de onde caçam. Em casa, espalhar tigelas de água limpa por ambientes tranquilos costuma incentivar a hidratação.', topic: 'hidratação felina' },
        { headline: 'A caixa de areia tem regra de ouro', fact: 'A recomendação comum de especialistas é manter uma caixa por gato, mais uma extra, sempre limpa e em local silencioso. Isso reduz problemas de comportamento.', topic: 'caixa de areia' },
      ],
    },
    {
      id: 'comportamento', label: 'Comportamento', emoji: '🐾', bonus: 9,
      tags: ['#comportamentofelino', '#curiosidadesdegatos', '#gatos'],
      criteria: ['Socialização', 'Energia', 'Vocalização', 'Independência', 'Adaptação à casa', 'Brincadeiras'],
      curiositySeeds: [
        { headline: 'Piscar devagar é um sinal de confiança', fact: 'O piscar lento e prolongado é interpretado por muitos especialistas como uma forma de comunicar calma e segurança. Responder com o mesmo gesto pode fortalecer o vínculo.', topic: 'linguagem corporal' },
        { headline: 'Gatos dormem muito, mas o sono é leve', fact: 'Felinos alternam entre sonos profundos e períodos de alerta, herança de animais que precisavam estar prontos para reagir a qualquer movimento.', topic: 'sono dos gatos' },
      ],
    },
    {
      id: 'adocao', label: 'Adoção e resgate', emoji: '❤️', bonus: 10,
      tags: ['#adocaodegatos', '#resgateanimal', '#protetores'],
      criteria: ['Perfil do animal', 'Acompanhamento', 'Documentação', 'Adaptação', 'Custos iniciais', 'Rede de apoio'],
      curiositySeeds: [
        { headline: 'Adotar ajuda mais do que você imagina', fact: 'Ao adotar, você abre espaço em abrigos e instituições de resgate para que outros animais sejam atendidos, além de dar um lar definitivo ao felino escolhido.', topic: 'adoção responsável' },
      ],
    },
    {
      id: 'cultura', label: 'Cultura felina', emoji: '✨', bonus: 8,
      tags: ['#gatosnainternet', '#catlovers', '#meme'],
      criteria: ['Humor', 'Originalidade', 'Alcance', 'Atualidade', 'Acessibilidade', 'Potencial de compartilhamento'],
      curiositySeeds: [
        { headline: 'Os gatos conquistaram a internet por um motivo simples', fact: 'Expressões faciais, movimentos inesperados e independência combinam com o formato curto de vídeos e memes, criando uma linguagem visual fácil de compartilhar.', topic: 'cultura digital' },
      ],
    },
    {
      id: 'produtos', label: 'Produtos e casa', emoji: '🧶', bonus: 7,
      tags: ['#produtosparagatos', '#petshop', '#casacomgato'],
      criteria: ['Segurança', 'Durabilidade', 'Facilidade de limpeza', 'Aceitação pelo gato', 'Preço', 'Sustentabilidade'],
      curiositySeeds: [],
    },
    {
      id: 'oficial', label: 'Fontes primárias', emoji: '📌', bonus: 3,
      tags: ['#gatos', '#saudeanimal'],
      criteria: ['Segurança', 'Origem da informação', 'Aplicação prática'],
      curiositySeeds: [],
    },
  ],
  comparisonSeeds: [
    {
      category: 'racas', left: 'Maine Coon', right: 'Ragdoll',
      headline: '{left} x {right}: qual felino combina com sua casa?',
      summary: 'Duas raças de grande porte conhecidas pela convivência próxima com pessoas. A escolha depende do espaço disponível, do tempo de cuidado e do perfil da rotina.',
      criteria: [
        { label: 'Temperamento', left: 'Costuma ser sociável, curioso e bastante ativo.', right: 'Conhecido por ser dócil e gostar de acompanhar a família de perto.', winner: 'tie' },
        { label: 'Espaço e rotina', left: 'Prefere ambientes com espaço para explorar e subir.', right: 'Adapta-se bem a casas onde recebe companhia frequente.', winner: 'tie' },
        { label: 'Pelagem e manutenção', left: 'Pelagem longa exige escovação regular.', right: 'Também tem pelagem longa e precisa de cuidados constantes.', winner: 'tie' },
        { label: 'Custo de manutenção', left: 'Porte maior costuma exigir mais alimento e acompanhamento.', right: 'Também envolve custos elevados de alimentação e cuidados.', winner: 'tie' },
      ],
      verdict: 'Se você busca um gato grandão, interativo e com muita energia para explorar, {left} costuma combinar. Se a prioridade é um temperamento calmo e apegado, {right} pode fazer mais sentido. Consulte um criador responsável e um veterinário antes de decidir.',
    },
    {
      category: 'cuidados', left: 'Ração úmida', right: 'Ração seca',
      headline: '{left} x {right}: como montar a alimentação do gato?',
      summary: 'Os dois formatos têm vantagens e podem conviver na rotina. O mais importante é respeitar a fase de vida, o peso e a orientação de um veterinário.',
      criteria: [
        { label: 'Hidratação', left: 'Ajuda a aumentar a ingestão de água nas refeições.', right: 'Tem baixa umidade, então exige atenção separada à água.', winner: 'left' },
        { label: 'Praticidade', left: 'Precisa de refrigeração após aberta e tem validade curta.', right: 'Fácil de armazenar e servir ao longo do dia.', winner: 'right' },
        { label: 'Custo por refeição', left: 'Geralmente mais caro por porção.', right: 'Costuma ter custo menor por quantidade.', winner: 'right' },
        { label: 'Controle de porção', left: 'Porções embaladas ajudam a dosar.', right: 'Permite medir com precisão, mas facilita exageros.', winner: 'tie' },
      ],
      verdict: 'Muitos tutores combinam os dois formatos para equilibrar hidratação, praticidade e orçamento. A melhor escolha depende da saúde individual do gato e deve ser validada com orientação profissional.',
    },
  ],
  sources: [
    feed('gnews-cats-geral', 'Notícias sobre gatos (Google News)', 'racas', gnews('gatos OR felinos'), 'Busca diária de manchetes sobre gatos e felinos no Brasil.'),
    feed('gnews-cats-cuidados', 'Cuidados e saúde felina (Google News)', 'cuidados', gnews('cuidados com gatos OR saúde felina'), 'Notícias e guias sobre alimentação, saúde e bem-estar.'),
    feed('gnews-cats-comportamento', 'Comportamento felino (Google News)', 'comportamento', gnews('comportamento felino OR curiosidades de gatos'), 'Manchetes sobre comportamento e linguagem dos gatos.'),
    feed('gnews-cats-adocao', 'Adoção e resgate (Google News)', 'adocao', gnews('adoção de gatos OR resgate felino'), 'Campanhas, adoção responsável e notícias de abrigos.'),
    feed('gnews-cats-en', 'Cat news (Google News EN)', 'cultura', gnews('cats OR kitten', 'en-US'), 'Manchetes internacionais sobre felinos em inglês.', { language: 'en-US', region: 'US' }),
    feed('gnews-cats-produtos', 'Produtos para gatos (Google News)', 'produtos', gnews('produtos para gatos OR pet shop gatos'), 'Lançamentos, segurança de produtos e acessórios felinos.'),
    manualSource('Comunicados oficiais', 'oficial', 'Registre aqui comunicados de abrigos, clínicas e instituições para confirmar fatos antes de aprovar.'),
  ],
  exampleTitle: 'Os 5 sinais de que seu gato confia em você',
  exampleHashtags: '#gatos #felinos #cuidadoscomgatos',
  ideaPrompts: [
    'Guia prático de cuidados para tutores de gatos',
    'Comparativo entre duas raças felinas',
    'Mito x verdade sobre alimentação de gatos',
    'Curiosidade de comportamento felino explicada em 5 slides',
  ],
  curiosityTopicPlaceholder: 'Ex.: ronronar, bigodes, adoção responsável…',
  comparisonSuggestions: ['Maine Coon', 'Ragdoll'],
  offTopicHint: 'Política, finanças, imóveis, esportes e temas de outros nichos ficam ocultos por padrão.',
  settingsStep: 'Feeds de notícias e fontes oficiais trazem manchetes sobre gatos, raças, cuidados e adoção. Você escolhe o que vira pauta.',
};

const carsPreset = {
  id: 'cars',
  label: 'Carros e automotivo',
  emoji: '🚗',
  description: 'Lançamentos, elétricos, usados, reviews e indústria automotiva.',
  brandName: 'AutoNexo',
  handle: 'autonexo',
  tone: 'técnica mas acessível, direta e honesta, sem exageros de marketing',
  audience: 'entusiastas de carros, compradores, tutores de veículos e curiosos do setor automotivo no Brasil',
  cta: 'segue o {brand} para acompanhar lançamentos e comparativos',
  visualStyle: 'premium automotive editorial magazine style, dark graphite background, glowing amber and electric blue accents, crisp metallic grain',
  theme: { lime: '#ff9f1c', cyan: '#4cc9f0', coral: '#ff595e', violet: '#b8c0ff' },
  signatureTags: ['#carros', '#automotivo'],
  includeTerms: [
    'carro', 'carros', 'automovel', 'automoveis', 'veiculo', 'veiculos', 'suv', 'suvs',
    'sedan', 'hatch', 'hatchback', 'picape', 'caminhonete', 'eletrico', 'eletricos',
    'hibrido', 'hibridos', 'combustao', 'flex', 'gasolina', 'etanol', 'diesel', 'motor',
    'motores', 'torque', 'potencia', 'cambio', 'transmissao', 'tracao', 'freio', 'suspensao',
    'consumo', 'autonomia', 'bateria', 'carregamento', 'test drive', 'review', 'ficha tecnica',
    'lancamento', 'lancamentos', 'concessionaria', 'seminovos', 'usados', 'seguro auto',
    'manutencao', 'revisao', 'pneus', 'airbag', 'seguranca veicular', 'adac', 'crash test',
    'toyota', 'volkswagen', 'honda', 'chevrolet', 'fiat', 'renault', 'nissan', 'jeep', 'ford',
    'hyundai', 'kia', 'byd', 'gwm', 'mg', 'caoa', 'chery', 'jaecoo', 'peugeot', 'citroen',
    'mitsubishi', 'subaru', 'mazda', 'bmw', 'mercedes', 'audi', 'porsche', 'volvo', 'ferrari',
    'lamborghini', 'tesla', 'corolla', 'hb20', 'onix', 'kwid', 'compass', 'nivus', 't-cross',
    'car', 'cars', 'automotive', 'ev', 'electric car', 'suv', 'pickup',
  ],
  excludeTerms: [
    'gato', 'gatos', 'felino', 'felinos', 'cachorro', 'cachorros', 'anime', 'manga', 'otaku',
    'games', 'videogame', 'playstation', 'xbox', 'nintendo', 'quadrinhos', 'hq', 'comics',
    'formula 1', 'f1', 'verstappen', 'motogp', 'superbike', 'futebol',
    ...genericOffTopic,
  ],
  categories: [
    {
      id: 'lancamentos', label: 'Lançamentos', emoji: '🆕', bonus: 10,
      tags: ['#carros', '#lancamentos', '#automotivo'],
      criteria: ['Design', 'Motor e desempenho', 'Interior e tecnologia', 'Segurança', 'Consumo', 'Preço e posicionamento'],
      curiositySeeds: [
        { headline: 'Por que o torque importa tanto no dia a dia?', fact: 'O torque está ligado à força que move o veículo desde baixas rotações. Em uso urbano, um bom torque em giro baixo costuma dar mais agilidade nas saídas e retomadas do que potência máxima em rotação alta.', topic: 'torque e motor' },
        { headline: 'O que o câmbio automático mudou na direção', fact: 'Além de dispensar o pedal de embreagem, os câmbios automáticos modernos administram as trocas para equilibrar consumo, conforto e resposta, variando bastante conforme a calibragem de cada fabricante.', topic: 'câmbio automático' },
      ],
    },
    {
      id: 'eletricos', label: 'Elétricos e híbridos', emoji: '⚡', bonus: 10,
      tags: ['#carroeletrico', '#hibrido', '#mobilidade'],
      criteria: ['Autonomia', 'Tempo de recarga', 'Custo por km', 'Manutenção', 'Infraestrutura', 'Uso urbano vs. estrada'],
      curiositySeeds: [
        { headline: 'Recarga doméstica muda a conta do elétrico', fact: 'Carregar em casa, fora do horário de pico, costuma ser a forma mais conveniente e econômica de abastecer um elétrico. Já a rede pública varia bastante de potência, preço e disponibilidade por região.', topic: 'recarga de elétricos' },
        { headline: 'Frenagem regenerativa explicada sem juridiquês', fact: 'No elétrico e no híbrido, ao desacelerar o motor atua como gerador e devolve parte da energia para a bateria. O efeito varia com o modo de condução e as condições da via.', topic: 'frenagem regenerativa' },
      ],
    },
    {
      id: 'usados', label: 'Usados e seminovos', emoji: '🔎', bonus: 9,
      tags: ['#carrousado', '#seminovos', '#dicas'],
      criteria: ['Histórico e documentação', 'Quilometragem', 'Manutenção', 'Desgaste', 'Custo de propriedade', 'Revenda'],
      curiositySeeds: [
        { headline: 'O checklist que vale mais que a pintura brilhante', fact: 'Antes de fechar um usado, conferir histórico de revisões, documentação, pneus e sinais de reparos estruturais costuma dizer mais sobre o estado real do carro do que o acabamento visual.', topic: 'compra de usado' },
      ],
    },
    {
      id: 'reviews', label: 'Testes e reviews', emoji: '🧭', bonus: 9,
      tags: ['#review', '#testdrive', '#carros'],
      criteria: ['Dirigibilidade', 'Conforto', 'Consumo medido', 'Espaço interno', 'Tecnologia', 'Custo-benefício'],
      curiositySeeds: [
        { headline: 'Consumo de fábrica e consumo real nem sempre batem', fact: 'Os números oficiais são obtidos em ciclos padronizados de laboratório. Na rua, trânsito, ar-condicionado, pneus, carga e estilo de direção fazem diferença significativa.', topic: 'consumo real' },
      ],
    },
    {
      id: 'industria', label: 'Indústria e mercado', emoji: '🏭', bonus: 7,
      tags: ['#industriaautomotiva', '#mercado', '#automotivo'],
      criteria: ['Contexto do lançamento', 'Impacto no mercado', 'Tecnologia', 'Produção local', 'Preço', 'Perspectiva'],
      curiositySeeds: [],
    },
    {
      id: 'oficial', label: 'Fontes primárias', emoji: '📌', bonus: 3,
      tags: ['#automotivo', '#carros'],
      criteria: ['Fonte oficial', 'Dados confirmados', 'Aplicação prática'],
      curiositySeeds: [],
    },
  ],
  comparisonSeeds: [
    {
      category: 'eletricos', left: 'Carro elétrico', right: 'Carro híbrido',
      headline: '{left} x {right}: qual faz mais sentido para você?',
      summary: 'As duas tecnologias reduzem o consumo de combustível de formas diferentes. A escolha depende de onde você dirige, da infraestrutura de recarga e do perfil das viagens.',
      criteria: [
        { label: 'Uso urbano', left: 'Funciona muito bem em trajetos curtos e previsíveis, com recarga em casa.', right: 'Também economiza na cidade sem depender de tomada.', winner: 'tie' },
        { label: 'Viagens longas', left: 'Exige planejamento de paradas e atenção à rede de carregamento.', right: 'Abastece em postos convencionais, com autonomia combinada.', winner: 'right' },
        { label: 'Manutenção', left: 'Tem menos peças móveis no propulsionamento, mas exige cuidado com a bateria.', right: 'Combina motor elétrico e combustão, com manutenção dos dois sistemas.', winner: 'left' },
        { label: 'Custo inicial', left: 'Ainda costuma ter preço de aquisição mais alto no Brasil.', right: 'Em geral tem entrada mais acessível entre os modelos eletrificados.', winner: 'right' },
      ],
      verdict: 'Se você tem lugar para recarregar e quase não faz viagens longas, {left} tende a ser mais simples e econômico no dia a dia. Se a estrada faz parte da rotina e você quer eletrificar sem mudar o hábito de abastecer, {right} é mais tranquilo. Compare modelos concretos e faça as contas com seus quilômetros reais.',
    },
    {
      category: 'lancamentos', left: 'SUV', right: 'Sedan',
      headline: '{left} x {right}: qual carro combina com a sua rotina?',
      summary: 'Os dois formats são populares por motivos diferentes: espaço e posição de dirigir de um lado, conforto e eficiência do outro.',
      criteria: [
        { label: 'Espaço e porta-malas', left: 'Costuma oferecer altura interna e versatilidade de carga.', right: 'Tem porta-malas fechado e maior independência do compartimento de passageiros.', winner: 'tie' },
        { label: 'Uso urbano', left: 'Posição de dirigir alta agrada muita gente, mas o tamanho pode incomodar em vagas apertadas.', right: 'Geralmente mais compacto por fora e fácil de estacionar.', winner: 'right' },
        { label: 'Consumo e aerodinâmica', left: 'Maior altura e peso tendem a penalizar o consumo.', right: 'Formato mais baixo costuma favorecer eficiência em estrada.', winner: 'right' },
        { label: 'Conforto em estrada', left: 'Suspensão e altura transmitem sensação de firmeza em pisos irregulares.', right: 'Estabilidade e silêncio interno costumam ser pontos fortes.', winner: 'tie' },
      ],
      verdict: 'Se você precisa de versatilidade, espaço e uma posição de dirigir elevada, {left} é o caminho natural. Se o dia a dia é cidade e estrada com foco em conforto e consumo, {right} costuma entregar mais pelo mesmo investimento. Avalie o modelo específico antes de decidir.',
    },
  ],
  sources: [
    feed('gnews-cars-geral', 'Notícias de carros (Google News)', 'lancamentos', gnews('carros OR automóveis'), 'Manchetes do setor automotivo brasileiro.'),
    feed('gnews-cars-eletricos', 'Elétricos e híbridos (Google News)', 'eletricos', gnews('veículos elétricos OR híbridos'), 'Lançamentos, baterias e infraestrutura de recarga.'),
    feed('gnews-cars-usados', 'Usados e seminovos (Google News)', 'usados', gnews('carros usados OR seminovos'), 'Mercado de usados, avaliação e dicas de compra.'),
    feed('gnews-cars-lancamentos', 'Lançamentos automotivos (Google News)', 'lancamentos', gnews('lançamento de carros OR novos modelos'), 'Novidades e apresentações de modelos.'),
    feed('car-and-driver', 'Car and Driver', 'reviews', 'https://www.caranddriver.com/rss/all.xml/', 'Testes, reviews e notícias automotivas internacionais.', { language: 'en-US', region: 'US', website: 'https://www.caranddriver.com' }),
    feed('insideevs', 'InsideEVs', 'eletricos', 'https://insideevs.com/feed/', 'Especializado em veículos eletrificados.', { language: 'en-US', region: 'US', website: 'https://insideevs.com' }),
    feed('carscoops', 'Carscoops', 'industria', 'https://www.carscoops.com/feed/', 'Notícias e flagrantes do mundo automotivo.', { language: 'en-US', region: 'US', website: 'https://www.carscoops.com' }),
    manualSource('Comunicados oficiais', 'oficial', 'Registre aqui comunicados de montadoras e órgãos oficiais para confirmar dados antes de aprovar.'),
  ],
  exampleTitle: 'Elétrico ou híbrido: qual faz mais sentido em 2026?',
  exampleHashtags: '#carros #automotivo #carroeletrico',
  ideaPrompts: [
    'Comparativo entre dois modelos da mesma categoria',
    'Review prático de consumo, conforto e custo de manutenção',
    'Mito x verdade sobre carros elétricos no Brasil',
    'Notícia do setor automotivo explicada em 5 slides',
  ],
  curiosityTopicPlaceholder: 'Ex.: torque, frenagem regenerativa, pneus…',
  comparisonSuggestions: ['Carro elétrico', 'Carro híbrido'],
  offTopicHint: 'Política, finanças, imóveis, esportes e temas de outros nichos ficam ocultos por padrão.',
  settingsStep: 'Feeds automotivos e fontes oficiais trazem manchetes de lançamentos, elétricos, usados e reviews. Você escolhe o que vira pauta.',
};

const PRESETS = {
  geek: geekPreset,
  cats: catsPreset,
  cars: carsPreset,
  custom: {
    id: 'custom',
    label: 'Personalizado',
    emoji: '✨',
    description: 'Defina o nome e os assuntos da sua página; o painel monta categorias, feeds e prompts.',
    brandName: 'Minha Página',
    handle: 'minhapagina',
    tone: 'clara, envolvente e confiável, sem inventar fatos',
    audience: 'seguidores interessados nos temas da página no Brasil',
    cta: 'segue o {brand} para acompanhar os próximos conteúdos',
    visualStyle: 'premium editorial magazine style, dark charcoal background, bright modern accents, subtle grain',
    theme: geekPreset.theme,
    signatureTags: [],
    includeTerms: [],
    excludeTerms: genericOffTopic,
    categories: [],
    comparisonSeeds: [],
    sources: [],
    exampleTitle: '5 ideias de conteúdo para começar a página',
    exampleHashtags: '#conteudo #novidades',
    ideaPrompts: [
      'Notícia recente do nicho explicada em 5 slides',
      'Guia prático para quem está começando',
      'Comparativo entre duas opções populares',
      'Curiosidade verificável sobre o tema da página',
    ],
    curiosityTopicPlaceholder: 'Ex.: tema principal da sua página…',
    comparisonSuggestions: ['Opção A', 'Opção B'],
    offTopicHint: 'Política, finanças, imóveis, esportes e temas fora das palavras-chave ficam ocultos por padrão.',
    settingsStep: 'Feeds montados a partir das palavras-chave da sua página alimentam o radar. Você escolhe o que vira pauta.',
  },
};

export const presetList = Object.values(PRESETS).map(({ id, label, emoji, description }) => ({
  id, label, emoji, description,
}));

export function getPreset(id) {
  return PRESETS[id] ?? PRESETS.geek;
}

function toList(value, { lowercase = false, limit = 40 } = {}) {
  const items = Array.isArray(value)
    ? value
    : String(value ?? '').split(/[,;\n]+/);
  const clean = items
    .map((item) => String(item ?? '').trim().slice(0, 60))
    .filter(Boolean);
  const unique = [...new Set(clean)].slice(0, limit);
  return lowercase ? unique.map(normalizeText) : unique;
}

function cleanFeeds(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 12).map((item, index) => {
    const name = String(item?.name ?? '').trim().slice(0, 90);
    const url = String(item?.url ?? '').trim();
    if (!/^https:\/\//i.test(url)) return null;
    const category = String(item?.category ?? 'geral').trim().slice(0, 32) || 'geral';
    return feed(`custom-${slugify(name || url)}-${index}`, name || `Feed personalizado ${index + 1}`, category, url, 'Feed RSS adicionado pelo painel.');
  }).filter(Boolean);
}

function dynamicCategories(topics) {
  const base = topics.length
    ? topics.slice(0, 4).map((topic, index) => ({
      id: `topico-${index + 1}`,
      label: topic.charAt(0).toUpperCase() + topic.slice(1),
      emoji: ['✦', '◈', '✧', '◆'][index],
      bonus: 10,
      tags: [`#${tagOf(topic)}`],
      criteria: ['Contexto', 'Qualidade', 'Custo e acesso', 'Atualidade', 'Opinião da comunidade', 'Impacto'],
      curiositySeeds: [],
    }))
    : [{
      id: 'geral', label: 'Notícias', emoji: '✦', bonus: 8,
      tags: ['#novidades'],
      criteria: ['Contexto', 'Qualidade', 'Custo e acesso', 'Atualidade', 'Opinião da comunidade', 'Impacto'],
      curiositySeeds: [],
    }];
  return [
    ...base,
    {
      id: 'oficial', label: 'Fontes primárias', emoji: '📌', bonus: 3,
      tags: base[0]?.tags ?? ['#novidades'],
      criteria: ['Fonte confirmada', 'Contexto', 'Aplicação prática'],
      curiositySeeds: [],
    },
  ];
}

function dynamicSources(topics) {
  if (!topics.length) return [];
  return topics.slice(0, 4).map((topic, index) => feed(
    `gnews-custom-${index + 1}`,
    `Notícias sobre ${topic} (Google News)`,
    `topico-${index + 1}`,
    gnews(topic),
    `Busca diária de manchetes sobre ${topic}.`,
  ));
}

export function buildProfile(input = {}) {
  const preset = getPreset(input.niche);
  const envBrand = process.env.EDITORIAL_BRAND_NAME;
  const envNiche = process.env.EDITORIAL_NICHE;
  const effectiveNiche = preset.id === 'geek' && envNiche && PRESETS[envNiche] && !input.niche
    ? envNiche
    : preset.id;
  const base = getPreset(effectiveNiche);

  const brandName = String(input.brandName ?? envBrand ?? base.brandName ?? DEFAULT_BRAND).trim().slice(0, 60) || base.brandName || DEFAULT_BRAND;
  const handle = tagOf(input.handle ?? base.handle ?? slugify(brandName)) || slugify(brandName);
  const country = String(input.country ?? 'Brasil').trim().slice(0, 40) || 'Brasil';
  const topics = toList(input.topics, { lowercase: true, limit: 6 });
  const customKeywords = toList(input.customKeywords, { lowercase: true, limit: 60 });
  const customExcludeKeywords = toList(input.customExcludeKeywords, { lowercase: true, limit: 60 });
  const customFeeds = cleanFeeds(input.customFeeds);

  const isCustom = base.id === 'custom';
  const categories = isCustom ? dynamicCategories(topics) : base.categories;
  const catalogSources = isCustom
    ? [...dynamicSources(topics), manualSource('Comunicados oficiais', 'oficial', 'Registre aqui fontes primárias para confirmar fatos antes de aprovar.')]
    : base.sources;
  const allSources = [...catalogSources, ...customFeeds].filter((item, index, list) =>
    list.findIndex((other) => other.id === item.id) === index);

  const includeTerms = [...new Set([...base.includeTerms, ...topics, ...customKeywords].map(normalizeText).filter(Boolean))];
  const excludeTerms = [...new Set([...base.excludeTerms, ...customExcludeKeywords].map(normalizeText).filter(Boolean))];

  const brandTag = `#${tagOf(brandName)}`;
  const handleTag = `#${handle}`;
  const signatureTags = [...new Set([...base.signatureTags, brandTag, handleTag].filter((tag) => tag.length > 2))];

  const primaryTopic = topics[0] ?? base.label.toLowerCase();
  const categoryMap = Object.fromEntries(categories.map((category) => [category.id, category]));

  return {
    niche: base.id,
    label: base.label,
    emoji: base.emoji,
    description: base.description,
    brandName,
    handle,
    country,
    initials: initialsOf(brandName),
    brandWords: brandWords(brandName),
    tone: base.tone,
    audience: base.audience,
    cta: base.cta.replace(/\{brand\}/g, brandName),
    visualStyle: base.visualStyle,
    theme: base.theme,
    categories,
    categoryMap,
    comparisonSeeds: base.comparisonSeeds,
    signatureTags,
    includeTerms,
    excludeTerms,
    sources: allSources,
    topics,
    customKeywords,
    customExcludeKeywords,
    customFeeds,
    exampleTitle: base.exampleTitle,
    exampleHashtags: isCustom && topics.length ? topics.slice(0, 3).map((t) => `#${tagOf(t)}`).join(' ') : base.exampleHashtags,
    ideaPrompts: isCustom && topics.length
      ? base.ideaPrompts.map((prompt) => prompt.replace('do nicho', `sobre ${primaryTopic}`))
      : base.ideaPrompts,
    curiosityTopicPlaceholder: isCustom && topics.length
      ? `Ex.: ${topics.slice(0, 3).join(', ')}…`
      : base.curiosityTopicPlaceholder,
    comparisonSuggestions: isCustom && topics.length
      ? topics.slice(0, 2).map((t) => t.charAt(0).toUpperCase() + t.slice(1))
      : base.comparisonSuggestions,
    offTopicHint: base.offTopicHint,
    settingsStep: base.settingsStep,
    defaultCategory: categories[0]?.id ?? 'geral',
  };
}

export function getCategoryBonus(profile) {
  return Object.fromEntries((profile?.categories ?? []).map((category) => [category.id, category.bonus ?? 5]));
}

export function hashtagsForProfile(profile, { category, format } = {}) {
  const categoryTags = profile?.categoryMap?.[category]?.tags
    ?? profile?.categories?.[0]?.tags
    ?? [];
  const tags = [
    ...categoryTags,
    ...(formatTags[format] ?? []),
    ...(profile?.signatureTags ?? []),
  ];
  return [...new Set(tags.map((tag) => tag.startsWith('#') ? tag : `#${tag}`))].slice(0, 10).join(' ');
}

export function publicProfile(profile) {
  return {
    niche: profile.niche,
    label: profile.label,
    emoji: profile.emoji,
    description: profile.description,
    brandName: profile.brandName,
    handle: profile.handle,
    country: profile.country,
    initials: profile.initials,
    brandWords: profile.brandWords,
    tone: profile.tone,
    audience: profile.audience,
    cta: profile.cta,
    theme: profile.theme,
    categories: profile.categories.map(({ id, label, emoji }) => ({ id, label, emoji })),
    categoryOrder: profile.categories.map(({ id }) => id),
    signatureTags: profile.signatureTags,
    topics: profile.topics,
    customKeywords: profile.customKeywords,
    customExcludeKeywords: profile.customExcludeKeywords,
    customFeeds: profile.customFeeds.map(({ name, feedUrl }) => ({ name, url: feedUrl })),
    sourceCount: profile.sources.filter((item) => item.type === 'rss').length,
    form: {
      brandName: profile.brandName,
      handle: profile.handle,
      country: profile.country,
      topics: profile.topics.join(', '),
      customKeywords: profile.customKeywords.join(', '),
      customExcludeKeywords: profile.customExcludeKeywords.join(', '),
      customFeeds: profile.customFeeds.map(({ name, feedUrl, category }) => ({ name, url: feedUrl, category })),
    },
    examples: {
      title: profile.exampleTitle,
      hashtags: profile.exampleHashtags,
      ideaPrompts: profile.ideaPrompts,
      curiosityTopicPlaceholder: profile.curiosityTopicPlaceholder,
      comparisonSuggestions: profile.comparisonSuggestions,
      categoryLabel: profile.categories[0]?.label ?? 'Geral',
    },
    offTopicHint: profile.offTopicHint,
    settingsStep: profile.settingsStep,
  };
}
