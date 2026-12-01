import type { ContentItem } from '../types';

type ContentCardProps = {
  item: ContentItem;
  onSelect: (item: ContentItem) => void;
};

const formatIcon: Record<ContentItem['format'], string> = {
  Carrossel: '▤',
  Reel: '▷',
  Notícia: '⌁',
  Comparativo: '⇄',
};

export function ContentCard({ item, onSelect }: ContentCardProps) {
  return (
    <button className="content-card" onClick={() => onSelect(item)} type="button">
      <span className={`format-icon ${item.format.toLowerCase()}`} aria-hidden="true">{formatIcon[item.format]}</span>
      <span className="card-body">
        <span className="format-label">{item.format}</span>
        <strong>{item.title}</strong>
        <span className="card-meta"><span>{item.sourceCount} fontes</span><span className={`risk ${item.risk}`}>risco {item.risk}</span></span>
      </span>
    </button>
  );
}
