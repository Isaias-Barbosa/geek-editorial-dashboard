import { useEditorial } from '../editorial';
import type { InstagramStatus } from '../types';

type SidebarProps = {
  currentView: string;
  onChangeView: (view: string) => void;
  instagram?: InstagramStatus | null;
  onOpenCommands?: () => void;
};

const navigation = [
  ['Visão geral', '◈'],
  ['Publicações manuais', '▤'],
  ['Criação com IA', '✧'],
  ['Pautas', '✦'],
  ['Calendário', '◷'],
  ['Fontes', '⌁'],
  ['Métricas', '↗'],
  ['Configurações', '⚙'],
];

export function Sidebar({ currentView, onChangeView, instagram, onOpenCommands }: SidebarProps) {
  const { profile } = useEditorial();
  const connected = Boolean(instagram?.configured);
  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand-mark">{profile.initials.slice(0, 1)}</span>
        <span>{profile.brandWords[0]}<br />{profile.brandWords[1]}</span>
      </div>
      {onOpenCommands ? (
        <button className="sidebar-command" onClick={onOpenCommands} type="button" title="Paleta de comandos (Ctrl+K)">
          <span>⌕</span> Buscar / comandos <kbd>Ctrl K</kbd>
        </button>
      ) : null}
      <nav aria-label="Navegação principal">
        {navigation.map(([label, icon]) => (
          <button
            className={currentView === label ? 'nav-item active' : 'nav-item'}
            key={label}
            onClick={() => onChangeView(label)}
            type="button"
          >
            <span aria-hidden="true">{icon}</span>{label}
          </button>
        ))}
      </nav>
      <div className="sidebar-tip">
        <span className="tip-icon">✓</span>
        <strong>Fluxo com revisão</strong>
        <p>RSS descobre, você aprova, o painel agenda. Publicação automática é opcional.</p>
      </div>
      <button className="profile" onClick={() => onChangeView('Configurações')} type="button">
        <span className={connected ? 'avatar-on' : ''}>IG</span>
        <span>{connected ? 'Instagram conectado' : 'Seu perfil'}<br /><small>{connected ? `Graph API ${instagram?.graphVersion ?? 'v23.0'}` : 'Conectar em Configurações'}</small></span>
      </button>
    </aside>
  );
}
