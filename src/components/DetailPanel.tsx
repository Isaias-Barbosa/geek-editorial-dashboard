import { useState } from 'react';
import type { ContentItem, ContentStatus } from '../types';

type DetailPanelProps = {
  item: ContentItem | null;
  onClose: () => void;
  onMove: (id: string, status: ContentStatus) => void;
  onSave: (id: string, title: string, description: string) => void;
};

export function DetailPanel({ item, onClose, onMove, onSave }: DetailPanelProps) {
  const [title, setTitle] = useState(item?.title ?? '');
  const [description, setDescription] = useState(item?.description ?? '');
  if (!item) return null;
  const isDraft = item.status === 'Rascunho';
  const canApprove = item.status === 'Em revisão';
  const canSchedule = item.status === 'Aprovado';

  return (
    <aside className="detail-panel" aria-label="Detalhes da pauta">
      <button className="close-button" onClick={onClose} type="button" aria-label="Fechar detalhes">×</button>
      <span className="eyebrow">{item.format} · {item.status}</span>
      <label className="editor-label" htmlFor="content-title">Título</label>
      <input className="editor-input" id="content-title" onChange={(event) => setTitle(event.target.value)} value={title} />
      <label className="editor-label" htmlFor="content-brief">Briefing</label>
      <textarea className="editor-textarea" id="content-brief" onChange={(event) => setDescription(event.target.value)} rows={5} value={description} />
      <button className="text-button save-button" onClick={() => onSave(item.id, title, description)} type="button">Salvar alterações</button>
      <div className="source-count"><span>⌁</span><div><strong>{item.sourceCount} fontes registradas</strong><small>Conferir links antes de aprovar</small></div></div>
      <h3>Checklist de publicação</h3>
      <ul className="checklist">
        {item.checklist.map((task) => <li key={task}><span>✓</span>{task}</li>)}
      </ul>
      {item.format === 'Reel' ? <div className="production-plan"><p className="eyebrow">PLANO DE PRODUÇÃO IA</p><strong>Vídeo sem apresentador</strong><ul><li>4 cenas visuais de 5–8 segundos</li><li>Narração sintetizada, com uso comercial confirmado</li><li>Imagens e clipes com URL e licença registrados</li><li>Trilha original ou licenciada; nunca abertura de anime</li></ul></div> : null}
      <div className="detail-actions">
        {isDraft ? <button className="primary-button" onClick={() => onMove(item.id, 'Em revisão')} type="button">Enviar para revisão</button> : null}
        {canApprove ? <button className="primary-button" onClick={() => onMove(item.id, 'Aprovado')} type="button">Aprovar pauta</button> : null}
        {canSchedule ? <button className="primary-button" onClick={() => onMove(item.id, 'Agendado')} type="button">Enviar para agenda</button> : null}
        {!canApprove && !canSchedule ? <button className="secondary-button" onClick={onClose} type="button">Voltar ao quadro</button> : null}
      </div>
    </aside>
  );
}
