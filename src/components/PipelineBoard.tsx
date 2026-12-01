import { ContentCard } from './ContentCard';
import type { ContentItem, ContentStatus } from '../types';

type PipelineBoardProps = {
  items: ContentItem[];
  onSelect: (item: ContentItem) => void;
};

const baseStages: ContentStatus[] = ['Rascunho', 'Em revisão', 'Aprovado', 'Agendado', 'Publicado'];

export function PipelineBoard({ items, onSelect }: PipelineBoardProps) {
  const stages = items.some((item) => item.status === 'Falhou') ? [...baseStages, 'Falhou' as ContentStatus] : baseStages;
  return (
    <section className="pipeline" aria-label="Fluxo editorial">
      {stages.map((stage) => {
        const stageItems = items.filter((item) => item.status === stage);
        return (
          <div className="pipeline-column" key={stage}>
            <div className="column-heading"><h2>{stage}</h2><span>{stageItems.length}</span></div>
            <div className="column-cards">
              {stageItems.map((item) => <ContentCard item={item} key={item.id} onSelect={onSelect} />)}
              {stageItems.length === 0 ? <p className="empty-state">Sem pautas por aqui.</p> : null}
            </div>
          </div>
        );
      })}
    </section>
  );
}
