type SidebarProps = {
  currentView: string;
  onChangeView: (view: string) => void;
};

const navigation = [
  ['Visão geral', '◈'],
  ['Pautas', '✦'],
  ['Calendário', '◷'],
  ['Fontes', '⌁'],
  ['Métricas', '↗'],
];

export function Sidebar({ currentView, onChangeView }: SidebarProps) {
  return (
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark">N</span><span>NEXO<br />GEEK</span></div>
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
      <button className="profile" type="button"><span>IG</span><span>Seu perfil<br /><small>Conecte na aba Métricas</small></span></button>
    </aside>
  );
}
