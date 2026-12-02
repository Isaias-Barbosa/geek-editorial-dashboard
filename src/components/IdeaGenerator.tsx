import { useState } from 'react';
import { ComparisonGenerator } from './ComparisonGenerator';
import { CuriosityGenerator } from './CuriosityGenerator';
import type { ComparisonResult, CuriosityResult } from '../types';

type IdeaTab = 'curiosities' | 'comparisons';

type IdeaGeneratorProps = {
  onCreateCuriosity: (curiosity: CuriosityResult) => Promise<void>;
  onCreateComparison: (comparison: ComparisonResult) => Promise<void>;
};

export function IdeaGenerator({ onCreateCuriosity, onCreateComparison }: IdeaGeneratorProps) {
  const [tab, setTab] = useState<IdeaTab>('curiosities');

  return (
    <section className="idea-generator" aria-label="Gerador de pautas">
      <header className="idea-heading">
        <div>
          <p className="eyebrow">GERADOR DE PAUTAS</p>
          <h2>Pautas que não dependem do radar</h2>
          <p>Crie uma curiosidade rápida ou um comparativo completo com critérios, veredito e roteiro. Tudo revisável antes de virar post.</p>
        </div>
        <div className="idea-tabs" role="tablist" aria-label="Tipo de pauta">
          <button className={tab === 'curiosities' ? 'active' : ''} onClick={() => setTab('curiosities')} role="tab" type="button">
            Curiosidades
          </button>
          <button className={tab === 'comparisons' ? 'active' : ''} onClick={() => setTab('comparisons')} role="tab" type="button">
            Comparativos
          </button>
        </div>
      </header>

      {tab === 'curiosities' ? (
        <CuriosityGenerator embedded onCreateContent={onCreateCuriosity} />
      ) : (
        <ComparisonGenerator embedded onCreateContent={onCreateComparison} />
      )}
    </section>
  );
}
