export type ContentFormat = 'Carrossel' | 'Reel' | 'Notícia' | 'Comparativo';
export type ContentStatus = 'Rascunho' | 'Em revisão' | 'Aprovado' | 'Agendado';

export type ContentItem = {
  id: string;
  title: string;
  format: ContentFormat;
  status: ContentStatus;
  scheduledAt?: string;
  sourceCount: number;
  risk: 'baixo' | 'médio' | 'alto';
  description: string;
  checklist: string[];
};
