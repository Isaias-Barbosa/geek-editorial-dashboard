export type ContentFormat = 'Carrossel' | 'Reel' | 'Notícia' | 'Comparativo' | 'Arte';
export type ContentStatus = 'Rascunho' | 'Em revisão' | 'Aprovado' | 'Agendado' | 'Publicado' | 'Falhou';

export type ArtObjectType =
  | 'text'
  | 'rect'
  | 'ellipse'
  | 'image'
  | 'triangle'
  | 'diamond'
  | 'star'
  | 'line'
  | 'arrow'
  | 'ring';

export type ArtGradient = {
  from: string;
  to: string;
  angle: number;
};

export type ArtObject = {
  id: string;
  type: ArtObjectType;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  fill: string;
  /** Nome amigável exibido na lista de camadas. */
  name?: string;
  /** Camada bloqueada: não pode ser arrastada no canvas. */
  locked?: boolean;
  /** Camada oculta: não é desenhada nem exportada. */
  hidden?: boolean;
  stroke?: string;
  strokeWidth?: number;
  text?: string;
  fontSize?: number;
  fontFamily?: string;
  fontStyle?: 'normal' | 'bold' | 'italic' | 'bold italic';
  align?: 'left' | 'center' | 'right';
  lineHeight?: number;
  letterSpacing?: number;
  textCase?: 'none' | 'upper';
  textDecoration?: '' | 'underline' | 'line-through';
  shadowColor?: string;
  shadowBlur?: number;
  shadowOffsetX?: number;
  shadowOffsetY?: number;
  src?: string;
  cornerRadius?: number;
  radiusX?: number;
  radiusY?: number;
  /** Estrela: quantidade de pontas. */
  numPoints?: number;
  /** Estrela ou anel: proporção do raio interno (0–1). */
  innerRadiusRatio?: number;
  /** Imagem: espelhamento horizontal/vertical. */
  flipX?: boolean;
  flipY?: boolean;
  /** Imagem: como preencher a caixa. */
  imageFit?: 'cover' | 'contain' | 'stretch';
};

export type ArtPage = {
  id: string;
  background: string;
  backgroundImage: string | null;
  objects: ArtObject[];
  /** Fundo em gradiente linear (opcional). */
  backgroundGradient?: ArtGradient | null;
  /** Grade de alinhamento visível no editor. */
  showGrid?: boolean;
  /** Guias magnéticas ao arrastar elementos. */
  snapEnabled?: boolean;
};

export type ArtDocument = {
  version: 1;
  width: number;
  height: number;
  pages: ArtPage[];
};

export type ArtResult = {
  imageUrls: string[];
  document: ArtDocument;
};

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
  artDocument?: ArtDocument;
  imageUrl?: string;
  imageUrls?: string[];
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
  userIdSource?: 'database' | 'environment' | 'none';
  tokenSource?: 'database' | 'environment' | 'none';
};

export type InstagramConnection = {
  checkedAt: string;
  configured: boolean;
  ok: boolean;
  graphVersion: string;
  userId: string | null;
  userIdSource: 'database' | 'environment' | 'none';
  tokenSource: 'database' | 'environment' | 'none';
  username: string | null;
  accountType: string | null;
  mediaCount: number | null;
  publishing: { used: number; quota: number } | null;
  error: string | null;
  hints: string[];
};

export type Settings = {
  instagramUserId: string;
  instagramAccessTokenMasked: string;
  instagramGraphVersion: string;
  instagramConfigured: boolean;
  instagramUserIdSource: 'database' | 'environment' | 'none';
  instagramTokenSource: 'database' | 'environment' | 'none';
  publicBaseUrlConfigured: boolean;
  publicOrigin: string | null;
};

export type ProductionFields = {
  title: string;
  brief: string;
  headline?: string;
  caption?: string;
  hashtags?: string;
  script?: string;
  artPrompt?: string;
  artDocument?: ArtDocument;
  imageUrl?: string;
  imageUrls?: string[];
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

export type ComparisonCriterion = {
  label: string;
  left: string;
  right: string;
  winner: 'left' | 'right' | 'tie';
};

export type ComparisonResult = {
  category: string;
  left: string;
  right: string;
  headline: string;
  summary: string;
  criteria: ComparisonCriterion[];
  verdict: string;
  caption: string;
  hashtags: string;
  carousel: string[];
  script: string;
  artPrompt: string;
  provider: string;
  notes: string;
};

export type MediaHealth = {
  maxUploadMb: number;
  imageMaxUploadMb: number;
  videoMaxUploadMb: number;
  publishable: boolean;
  publicBaseUrlConfigured: boolean;
  publicOrigin: string | null;
  storage: 'r2' | 'neon' | string;
  r2: {
    configured: boolean;
    bucket: string | null;
    publicBaseUrlConfigured: boolean;
  };
  supabase: {
    configured: boolean;
    bucket: string | null;
    publicBaseUrlConfigured: boolean;
  };
};

export type MaintenanceConfig = {
  enabled: boolean;
  afterHours: number;
  orphanDays: number;
  intervalHours: number;
  r2Configured: boolean;
  supabaseConfigured: boolean;
};

export type MaintenanceSummary = {
  ranAt: string;
  forced: boolean;
  afterHours: number;
  orphanDays: number;
  videosRemoved: number;
  videosArchived: number;
  orphansRemoved: number;
  failures: number;
};

export type MaintenanceStatus = MaintenanceConfig & {
  lastRunAt: string | null;
  lastSummary: MaintenanceSummary | null;
  media: {
    totalCount: number;
    totalBytes: number;
    r2Count: number;
    r2Bytes: number;
    supabaseCount: number;
    supabaseBytes: number;
    dbCount: number;
    dbBytes: number;
    pendingPublishedVideos: number;
  };
};

export type EditorialCategory = {
  id: string;
  label: string;
  emoji: string;
};

export type EditorialTheme = {
  lime: string;
  cyan: string;
  coral: string;
  violet: string;
};

export type EditorialPreset = {
  id: string;
  label: string;
  emoji: string;
  description: string;
};

export type EditorialProfile = {
  niche: string;
  label: string;
  emoji: string;
  description: string;
  brandName: string;
  handle: string;
  country: string;
  initials: string;
  brandWords: [string, string];
  tone: string;
  audience: string;
  cta: string;
  theme: EditorialTheme;
  categories: EditorialCategory[];
  categoryOrder: string[];
  signatureTags: string[];
  topics: string[];
  customKeywords: string[];
  customExcludeKeywords: string[];
  customFeeds: Array<{ name: string; url: string }>;
  sourceCount: number;
  form: {
    brandName: string;
    handle: string;
    country: string;
    topics: string;
    customKeywords: string;
    customExcludeKeywords: string;
    customFeeds: Array<{ name: string; url: string; category?: string }>;
  };
  examples: {
    title: string;
    hashtags: string;
    ideaPrompts: string[];
    curiosityTopicPlaceholder: string;
    comparisonSuggestions: string[];
    categoryLabel: string;
  };
  offTopicHint: string;
  settingsStep: string;
};

export type HealthStatus = {
  status: string;
  databaseConfigured: boolean;
  instagram: InstagramStatus;
  media: MediaHealth;
  maintenance: MaintenanceConfig;
  autoSyncMinutes: number;
  editorial: EditorialProfile;
};

export type AutomationConfig = {
  enabled: boolean;
  limit: number;
  withAi: boolean;
  lastRunAt: string | null;
  lastSummary: { ranAt: string; day: string; created: number; errors: number } | null;
};
