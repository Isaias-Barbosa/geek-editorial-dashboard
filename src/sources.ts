export type NewsSource = {
  id: string;
  name: string;
  type: 'rss' | 'manual' | 'social';
  role: 'primary' | 'editorial' | 'watch';
  language: string;
  status: 'active' | 'manual' | 'needs-setup';
  note: string;
};

export const initialSources: NewsSource[] = [
  { id: 'crunchyroll-news', name: 'Crunchyroll News', type: 'rss', role: 'editorial', language: 'pt-BR', status: 'active', note: 'Somente notícias em português brasileiro; fatos importantes exigem confirmação da fonte original.' },
  { id: 'otakupt', name: 'OtakuPT', type: 'rss', role: 'editorial', language: 'pt-PT', status: 'active', note: 'Serve para descobrir pauta; não reutilize texto ou imagem do artigo.' },
  { id: 'official-press', name: 'Comunicados oficiais', type: 'manual', role: 'primary', language: 'varia', status: 'manual', note: 'Links de estúdios, publishers, editoras e eventos que confirmam a publicação.' },
  { id: 'otaku-brasil-x', name: 'Otaku Brasil no X', type: 'social', role: 'watch', language: 'pt-BR', status: 'needs-setup', note: 'Aguardando perfil confirmado e uma possível autorização para API oficial do X.' },
];
