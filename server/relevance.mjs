// Filtro de afinidade editorial.
// O radar recebe muitos feeds generalistas (tecnologia, portais de economia).
// Esta pontuação separa cultura geek de assuntos fora do nicho (carros,
// imóveis, finanças, política, esportes) sem descartar a manchete: ela apenas
// deixa de aparecer por padrão e pode ser revelada no painel.

const geekTerms = [
  // anime e mangá
  'anime', 'animes', 'manga', 'mangas', 'otaku', 'otaku', 'crunchyroll', 'shonen', 'seinen',
  'light novel', 'cosplay', 'akihabara', 'jujutsu', 'naruto', 'one piece', 'dragon ball',
  'demon slayer', 'attack on titan', 'my hero academia', 'studio ghibli', 'ghibli', 'waifu',
  'isekai', 'tokusatsu', 'kaiju', 'pokemon', 'digimon', 'yugioh', 'sailor moon', 'evangelion',
  // games
  'game', 'games', 'jogo', 'jogos', 'videogame', 'videogames', 'video game', 'playstation',
  'xbox', 'nintendo', 'switch', 'steam', 'epic games', 'rpg', 'esports', 'e-sports',
  'fortnite', 'minecraft', 'zelda', 'mario', 'sonic', 'capcom', 'square enix', 'fromsoftware',
  'ubisoft', 'riot games', 'gta', 'call of duty', 'valorant', 'league of legends',
  'final fantasy', 'resident evil', 'god of war', 'hollow knight', 'silksong', 'indie game',
  'game pass', 'nintendo direct', 'state of play', 'summer game fest', 'the game awards',
  // cinema e séries
  'filme', 'filmes', 'serie', 'series', 'cinema', 'trailer', 'netflix', 'disney+', 'hbo',
  'prime video', 'streaming', 'oscar', 'bilheteria', 'marvel', 'dc studios', 'star wars',
  'harry potter', 'senhor dos aneis', 'casa do dragao', 'round 6', 'stranger things',
  'the last of us', 'fallout', 'pixar', 'duna', 'dune', 'sci-fi', 'ficcao cientifica',
  'anime movie', 'live-action', 'live action', 'spin-off', 'temporada', 'episodio',
  // quadrinhos
  'quadrinhos', 'quadrinho', 'hq', 'hqs', 'comic', 'comics', 'dc comics', 'marvel comics',
  'panini', 'graphic novel', 'webtoon', 'coringa', 'batman', 'superman', 'homem-aranha',
  'spider-man', 'x-men', 'watchmen', 'manga capa', 'capa variante',
  // tecnologia e cultura digital
  'inteligencia artificial', 'iphone', 'android', 'samsung', 'google', 'apple', 'microsoft',
  'windows', 'linux', 'nvidia', 'amd', 'intel', 'gpu', 'console', 'consoles', 'realidade virtual',
  'realidade aumentada', 'drone', 'robo', 'robos', 'startup', 'software', 'hardware', 'chip',
  'processador', 'notebook', 'smartphone', 'gadget', 'cyber', 'hacker', 'seguranca digital',
  'criptomoeda', 'bitcoin', 'blockchain', 'metaverso', 'nft', 'open source', 'codigo aberto',
];

const offTopicTerms = [
  // automotivo
  'carro', 'carros', 'suv', 'suvs', 'sedan', 'picape', 'caminhonete', 'motocicleta', 'moto',
  'veiculo', 'veiculos', 'automovel', 'automotivo', 'concessionaria', 'combustivel', 'gasolina',
  'etanol', 'hibrido', 'hibridos', 'byd', 'toyota', 'honda', 'volkswagen', 'chevrolet', 'fiat',
  'renault', 'nissan', 'jeep', 'jaecoo', 'chery', 'caoa', 'stellantis', 'peugeot', 'citroen',
  'mitsubishi', 'bmw', 'mercedes', 'audi', 'porsche', 'ferrari', 'lamborghini', 'volvo',
  'ford', 'yaris', 'car', 'cars', 'automotive', 'verstappen', 'nordschleife', 'toto wolff',
  'motorsport', 'racing', 'superbike', 'motogp', 'corolla', 'hb20', 'onix', 'kwid', 't-cross', 'nivus', 'polo', 'compass',
  // imobiliário
  'imovel', 'imoveis', 'apartamento', 'aluguel', 'financiamento imobiliario', 'metro quadrado',
  'condominio', 'incorporadora', 'construtora', 'mcmv', 'minha casa minha vida',
  // finanças e economia doméstica
  'bolsa de valores', 'ibovespa', 'dolar', 'inflacao', 'selic', 'juros', 'imposto de renda',
  'receita federal', 'fgts', 'previdencia', 'aposentadoria', 'salario minimo', 'bolsa familia',
  'auxilio brasil', 'cartao de credito', 'emprestimo', 'consignado', 'cdb', 'tesouro direto',
  // política
  'eleicao', 'eleicoes', 'lula', 'bolsonaro', 'congresso', 'senado', 'camara dos deputados',
  'stf', 'governo federal', 'prefeitura', 'vereador', 'deputado', 'ministro', 'pacote fiscal',
  'trump', 'white house', 'rfk', 'fda', 'supreme court', 'congress', 'senate', 'election',
  // esportes
  'futebol', 'campeonato brasileiro', 'flamengo', 'corinthians', 'palmeiras', 'neymar', 'messi',
  'copa do mundo', 'olimpiadas', 'nba', 'nfl', 'volei', 'formula 1', 'f1', 'automobilismo',
  'football', 'super bowl', 'mlb', 'nhl', 'ufc', 'boxe',
  // clima, trânsito e cotidiano
  'previsao do tempo', 'temperatura', 'seca', 'furacao', 'terremoto', 'enchente',
  'transito', 'acidente na rodovia', 'rodovia', 'pedagio', 'climate change', 'global warming',
  'aquecimento global', 'mudanca climatica',
  // eletrodomésticos e casa
  'geladeira', 'eletrodomestico', 'fogao', 'micro-ondas', 'aspirador', 'lava-loucas',
  'maquina de lavar', 'air fryer', 'ar-condicionado',
  // saúde, beleza e variedades
  'receita de', 'dieta', 'emagrecer', 'beleza', 'maquiagem', 'moda', 'horoscopo', 'signo',
  'loteria', 'mega-sena', 'emprego', 'vaga de emprego', 'concurso publico', 'carreira',
];

function normalize(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function hits(text, terms) {
  let total = 0;
  for (const term of terms) {
    const pattern = new RegExp(`(^|[^a-z0-9])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`);
    if (pattern.test(text)) total += 1;
  }
  return total;
}

function matched(text, terms) {
  return terms.filter((term) => new RegExp(`(^|[^a-z0-9])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(text));
}

const categoryBonus = {
  anime: 10,
  games: 10,
  cinema: 10,
  comics: 10,
  geek: 6,
  tech: 2,
  official: 2,
};

export function scoreRelevance({ title, summary = '', categories = '', category = '' } = {}) {
  const titleText = normalize(title);
  const tagText = normalize(categories);
  const bodyText = normalize(summary);
  const geekTitle = hits(`${titleText} ${tagText}`, geekTerms);
  const offTitle = hits(titleText, offTopicTerms);
  const geekBody = hits(bodyText, geekTerms);
  const offBody = hits(bodyText, offTopicTerms);

  let score = 50 + (categoryBonus[category] ?? 0);
  score += Math.min(geekTitle * 12, 36);
  score += Math.min(geekBody * 3, 12);
  score -= Math.min(offTitle * 40, 80);
  score -= Math.min(offBody * 8, 24);

  return Math.max(0, Math.min(100, Math.round(score)));
}

export function relevanceLabel(score) {
  const value = Number(score ?? 50);
  if (value >= 70) return 'alta';
  if (value >= 40) return 'media';
  return 'baixa';
}

export function explainRelevance({ title, summary = '', categories = '', category = '' } = {}) {
  const titleText = normalize(title);
  const tagText = normalize(categories);
  const bodyText = normalize(summary);
  return {
    score: scoreRelevance({ title, summary, categories, category }),
    geekTitle: matched(`${titleText} ${tagText}`, geekTerms),
    offTitle: matched(titleText, offTopicTerms),
    geekBody: matched(bodyText, geekTerms),
    offBody: matched(bodyText, offTopicTerms),
  };
}

export const RELEVANCE_THRESHOLD = 35;
