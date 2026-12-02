export type ContentFormat = 'Carrossel' | 'Reel' | 'Notícia' | 'Comparativo' | 'Arte';
export type ContentStatus = 'Rascunho' | 'Em revisão' | 'Aprovado' | 'Agendado' | 'Publicado' | 'Falhou';

export type SourceRef = {
  title: string;
  url: string;
  sourceName: string;
};

export type ContentItem = {
  id: string;
  title: string;
  format: ContentFormat;
  status: ContentStatus;
  scheduledAt?: string;
  scheduledAtIso?: string;
  publishedAt?: string;
  publishedAtIso?: string;
  sourceCount: number;
  risk: 'baixo' | 'médio' | 'alto';
  description: string;
  checklist: string[];
  headline?: string;
  caption?: string;
  hashtags?: string;
  script?: string;
  artPrompt?: string;
  imageUrl?: string;
  videoUrl?: string;
  autoPublish: boolean;
  publishError?: string;
  generationProvider?: string;
  sources: SourceRef[];
};

export type NewsSource = {
  id: string;
  name: string;
  category: string;
  type: 'rss' | 'manual' | 'social';
  role: 'primary' | 'editorial' | 'watch';
  language: string;
  region: string;
  website?: string;
  feedUrl?: string;
  status: 'active' | 'manual' | 'needs-setup';
  active: boolean;
  note: string;
  itemCount: number;
  newCount: number;
  lastSyncedAt?: string | null;
  lastSyncError?: string | null;
};

export type RadarItem = {
  id: string;
  title: string;
  summary?: string;
  url: string;
  publishedAt?: string | null;
  discoveredAt: string;
  imageUrl?: string | null;
  categories?: string | null;
  relevanceScore?: number;
  sourceId: string;
  sourceName: string;
  category: string;
  role: string;
  used: boolean;
};

export type StudioResult = {
  headline: string;
  caption: string;
  hashtags: string;
  script: string;
  artPrompt: string;
  provider: string;
  notes: string;
};

export type Stats = {
  totalContent: number;
  inProgress: number;
  approved: number;
  scheduled: number;
  published: number;
  radarTotal: number;
  radarNew: number;
  activeSources: number;
  byFormat: Array<{ format: string; count: number }>;
  byCategory: Array<{ category: string | null; count: number }>;
};

export type InstagramStatus = {
  configured: boolean;
  graphVersion: string;
  hasUser: boolean;
  hasToken: boolean;
  publicBaseUrlConfigured: boolean;
};

export type ProductionFields = {
  title: string;
  brief: string;
  headline?: string;
  caption?: string;
  hashtags?: string;
  script?: string;
  artPrompt?: string;
  imageUrl?: string;
  videoUrl?: string;
  generationProvider?: string;
};

export type CuriosityResult = {
  headline: string;
  fact: string;
  caption: string;
  hashtags: string;
  artPrompt: string;
  provider: string;
  notes: string;
};
