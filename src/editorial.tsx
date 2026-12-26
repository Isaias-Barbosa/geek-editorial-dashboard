import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { loadEditorial, saveEditorial as saveEditorialApi } from './api';
import type { EditorialPreset, EditorialProfile } from './types';

export const defaultEditorial: EditorialProfile = {
  niche: 'geek',
  label: 'Cultura geek',
  emoji: '🎮',
  description: 'Anime, games, cinema, quadrinhos, tecnologia e cultura pop.',
  brandName: 'Nexo Geek',
  handle: 'nexogeek2026',
  country: 'Brasil',
  initials: 'NG',
  brandWords: ['Nexo', 'Geek'],
  tone: 'energetica, clara e próxima da comunidade, sem sensacionalismo',
  audience: 'fãs de anime, games, cinema, quadrinhos e cultura pop no Brasil',
  cta: 'segue o Nexo Geek para não perder o próximo capítulo',
  theme: { lime: '#c8ff4d', cyan: '#29e4ff', coral: '#ff5d73', violet: '#a66bff' },
  categories: [
    { id: 'anime', label: 'Anime e mangá', emoji: '⛩️' },
    { id: 'games', label: 'Games', emoji: '🎮' },
    { id: 'cinema', label: 'Cinema e séries', emoji: '🎬' },
    { id: 'comics', label: 'Quadrinhos', emoji: '💥' },
    { id: 'tech', label: 'Tecnologia', emoji: '⚡' },
    { id: 'geek', label: 'Cultura pop', emoji: '✦' },
    { id: 'official', label: 'Fontes primárias', emoji: '📌' },
  ],
  categoryOrder: ['anime', 'games', 'cinema', 'comics', 'tech', 'geek', 'official'],
  signatureTags: ['#culturageek', '#geekbrasil', '#nexogeek', '#nexogeek2026'],
  topics: [],
  customKeywords: [],
  customExcludeKeywords: [],
  customFeeds: [],
  sourceCount: 57,
  form: {
    brandName: 'Nexo Geek',
    handle: 'nexogeek2026',
    country: 'Brasil',
    topics: '',
    customKeywords: '',
    customExcludeKeywords: '',
    customFeeds: [],
  },
  examples: {
    title: 'Os 5 animes mais aguardados de 2027',
    hashtags: '#culturageek #anime #games',
    ideaPrompts: [
      'Comparativo entre dois clássicos da cultura geek',
      'Mito x verdade sobre produção de games e animes',
      'Curiosidade de bastidores que pouca gente conhece',
      'Notícia recente explicada em 5 slides',
    ],
    curiosityTopicPlaceholder: 'Ex.: One Piece, dublagem, RPG de mesa…',
    comparisonSuggestions: ['PlayStation 5', 'Xbox Series X'],
    categoryLabel: 'Anime e mangá',
  },
  offTopicHint: 'Carros, imóveis, finanças, política e esportes ficam ocultos por padrão.',
  settingsStep: 'Feeds RSS e fontes oficiais trazem manchetes de anime, games, cinema, quadrinhos e tecnologia. Você escolhe o que vira pauta.',
};

export type EditorialSaveInput = Parameters<typeof saveEditorialApi>[0];

type EditorialContextValue = {
  profile: EditorialProfile;
  presets: EditorialPreset[];
  loading: boolean;
  saveProfile: (input: EditorialSaveInput) => Promise<EditorialProfile>;
  refresh: () => Promise<void>;
};

const EditorialContext = createContext<EditorialContextValue>({
  profile: defaultEditorial,
  presets: [],
  loading: false,
  saveProfile: async () => defaultEditorial,
  refresh: async () => {},
});

function rgba(hex: string, alpha: number) {
  const clean = String(hex ?? '').replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(clean)) return `rgba(200, 255, 77, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function applyEditorialTheme(profile: EditorialProfile) {
  const root = document.documentElement;
  const { lime, cyan, coral, violet } = profile.theme;
  root.style.setProperty('--lime', lime);
  root.style.setProperty('--cyan', cyan);
  root.style.setProperty('--coral', coral);
  root.style.setProperty('--violet', violet);
  root.style.setProperty('--glow-lime', rgba(lime, 0.26));
  root.style.setProperty('--glow-cyan', rgba(cyan, 0.12));
  root.style.setProperty('--glow-coral', rgba(coral, 0.10));
  root.style.setProperty('--glow-violet', rgba(violet, 0.24));

  document.title = `${profile.brandName} — Painel editorial`;
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  themeMeta?.setAttribute('content', lime);

  const initials = (profile.initials || 'NG').slice(0, 2);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${lime}"/><stop offset="1" stop-color="${cyan}"/></linearGradient></defs><rect width="64" height="64" rx="18" fill="#111218"/><text x="32" y="43" text-anchor="middle" font-family="Arial,sans-serif" font-size="29" font-weight="800" fill="url(#g)">${initials}</text></svg>`;
  let icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!icon) {
    icon = document.createElement('link');
    icon.rel = 'icon';
    document.head.appendChild(icon);
  }
  icon.href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export function EditorialProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<EditorialProfile>(defaultEditorial);
  const [presets, setPresets] = useState<EditorialPreset[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const loaded = await loadEditorial();
      setProfile(loaded.profile);
      setPresets(loaded.presets);
      applyEditorialTheme(loaded.profile);
    } catch {
      applyEditorialTheme(defaultEditorial);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const saveProfile = useCallback(async (input: EditorialSaveInput) => {
    const saved = await saveEditorialApi(input);
    setProfile(saved);
    applyEditorialTheme(saved);
    return saved;
  }, []);

  const value = useMemo(() => ({ profile, presets, loading, saveProfile, refresh }), [profile, presets, loading, saveProfile, refresh]);
  return <EditorialContext.Provider value={value}>{children}</EditorialContext.Provider>;
}

export function useEditorial() {
  return useContext(EditorialContext);
}
