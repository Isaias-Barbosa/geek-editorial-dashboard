import { useEffect, useMemo, useRef, useState } from 'react';

export type CommandAction = {
  id: string;
  label: string;
  hint?: string;
  group: string;
  keywords?: string;
  run: () => void;
};

type Props = {
  open: boolean;
  onClose: () => void;
  actions: CommandAction[];
};

export function CommandPalette({ open, onClose, actions }: Props) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActive(0);
    const t = window.setTimeout(() => inputRef.current?.focus(), 10);
    return () => window.clearTimeout(t);
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter((a) => `${a.label} ${a.hint ?? ''} ${a.keywords ?? ''} ${a.group}`.toLowerCase().includes(q));
  }, [actions, query]);

  useEffect(() => { setActive(0); }, [query]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') { event.preventDefault(); onClose(); }
      if (event.key === 'ArrowDown') { event.preventDefault(); setActive((i) => Math.min(i + 1, Math.max(filtered.length - 1, 0))); }
      if (event.key === 'ArrowUp') { event.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
      if (event.key === 'Enter' && filtered[active]) {
        event.preventDefault();
        filtered[active].run();
        onClose();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, filtered, active, onClose]);

  if (!open) return null;

  const groups = filtered.reduce<Array<{ name: string; items: CommandAction[] }>>((acc, action) => {
    const found = acc.find((g) => g.name === action.group);
    if (found) found.items.push(action); else acc.push({ name: action.group, items: [action] });
    return acc;
  }, []);

  let cursor = -1;

  return (
    <div className="command-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} role="dialog" aria-modal="true" aria-label="Paleta de comandos">
      <div className="command-palette">
        <div className="command-input-wrap">
          <span className="command-icon">⌘</span>
          <input
            ref={inputRef}
            aria-label="Buscar comando"
            className="command-input"
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ir para… criar pauta… sincronizar feeds…"
            value={query}
          />
          <kbd>ESC</kbd>
        </div>
        <div className="command-list" role="listbox">
          {filtered.length === 0 ? <p className="command-empty">Nada encontrado para “{query}”.</p> : null}
          {groups.map((group) => (
            <div className="command-group" key={group.name}>
              <p className="command-group-name">{group.name}</p>
              {group.items.map((action) => {
                cursor += 1;
                const index = cursor;
                return (
                  <button
                    className={index === active ? 'command-item active' : 'command-item'}
                    key={action.id}
                    onMouseEnter={() => setActive(index)}
                    onMouseDown={(e) => { e.preventDefault(); action.run(); onClose(); }}
                    type="button"
                  >
                    <span className="command-label">{action.label}</span>
                    {action.hint ? <span className="command-hint">{action.hint}</span> : null}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <div className="command-footer">
          <span><kbd>↑</kbd><kbd>↓</kbd> navegar</span>
          <span><kbd>Enter</kbd> abrir</span>
          <span><kbd>Ctrl</kbd> <kbd>K</kbd> atalho</span>
        </div>
      </div>
    </div>
  );
}
