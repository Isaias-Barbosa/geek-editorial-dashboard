import { useMemo, useState } from 'react';
import type { ContentItem } from '../types';

type CalendarViewProps = {
  items: ContentItem[];
  onSelect: (item: ContentItem) => void;
};

const weekdayLabels = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function dayKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function itemDate(item: ContentItem) {
  const value = item.scheduledAtIso ?? item.publishedAtIso;
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function monthLabel(date: Date) {
  return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(date);
}

function longDate(date: Date) {
  return new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(date);
}

export function CalendarView({ items, onSelect }: CalendarViewProps) {
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const scheduled = useMemo(
    () => items.filter((item) => itemDate(item) && (item.status === 'Agendado' || item.status === 'Publicado' || item.status === 'Falhou')),
    [items],
  );

  const byDay = useMemo(() => {
    const map = new Map<string, ContentItem[]>();
    for (const item of scheduled) {
      const date = itemDate(item);
      if (!date) continue;
      const key = dayKey(date);
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => (itemDate(a)?.getTime() ?? 0) - (itemDate(b)?.getTime() ?? 0));
    }
    return map;
  }, [scheduled]);

  const cells = useMemo(() => {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const start = new Date(first);
    start.setDate(first.getDate() - first.getDay());
    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      return date;
    });
  }, [cursor]);

  const today = dayKey(new Date());
  const upcoming = [...scheduled]
    .filter((item) => (itemDate(item)?.getTime() ?? 0) >= Date.now() - 60_000)
    .sort((a, b) => (itemDate(a)?.getTime() ?? 0) - (itemDate(b)?.getTime() ?? 0))
    .slice(0, 6);

  function moveMonth(offset: number) {
    setCursor((current) => new Date(current.getFullYear(), current.getMonth() + offset, 1));
  }

  return (
    <section className="calendar-view" aria-label="Calendário editorial">
      <header className="section-heading calendar-heading">
        <div>
          <p className="eyebrow">CALENDÁRIO</p>
          <h2>O mês da sua página</h2>
        </div>
        <div className="calendar-nav">
          <button className="secondary-button" onClick={() => moveMonth(-1)} type="button" aria-label="Mês anterior">←</button>
          <strong>{monthLabel(cursor)}</strong>
          <button className="secondary-button" onClick={() => moveMonth(1)} type="button" aria-label="Próximo mês">→</button>
          <button className="text-button" onClick={() => setCursor(new Date(new Date().getFullYear(), new Date().getMonth(), 1))} type="button">Hoje</button>
        </div>
      </header>

      <div className="calendar-layout">
        <div className="calendar-card">
          <div className="calendar-weekdays">
            {weekdayLabels.map((label) => <span key={label}>{label}</span>)}
          </div>
          <div className="calendar-grid">
            {cells.map((date) => {
              const key = dayKey(date);
              const dayItems = byDay.get(key) ?? [];
              const isOtherMonth = date.getMonth() !== cursor.getMonth();
              return (
                <div className={`calendar-day${isOtherMonth ? ' outside' : ''}${key === today ? ' today' : ''}`} key={key}>
                  <span className="day-number">{date.getDate()}</span>
                  <div className="day-items">
                    {dayItems.slice(0, 3).map((item) => (
                      <button
                        className={`calendar-chip ${item.status === 'Publicado' ? 'published' : item.status === 'Falhou' ? 'failed' : ''}`}
                        key={item.id}
                        onClick={() => onSelect(item)}
                        title={`${item.title} · ${item.scheduledAt ?? item.publishedAt ?? ''}`}
                        type="button"
                      >
                        <span>{item.format}</span>
                        {item.scheduledAtIso ? new Date(item.scheduledAtIso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : null}
                      </button>
                    ))}
                    {dayItems.length > 3 ? <small>+{dayItems.length - 3}</small> : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <aside className="calendar-side">
          <p className="eyebrow">PRÓXIMAS SAÍDAS</p>
          {upcoming.length === 0 ? <p className="empty-state">Nada agendado. Abra uma pauta aprovada e defina data e horário.</p> : (
            <ul className="upcoming-list">
              {upcoming.map((item) => {
                const date = itemDate(item);
                return (
                  <li key={item.id}>
                    <button onClick={() => onSelect(item)} type="button">
                      <span className={`upcoming-dot ${item.status === 'Publicado' ? 'published' : ''}`} aria-hidden="true" />
                      <span className="upcoming-copy">
                        <small>{date ? longDate(date) : 'Sem data'} · {item.format}</small>
                        <strong>{item.title}</strong>
                      </span>
                      <span className="upcoming-status">{item.status}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="calendar-tip">
            <strong>Cadência sugerida</strong>
            <p>1 notícia pela manhã, 1 carrossel no almoço, 1 Reel à noite e 1 arte nos stories. Ajuste conforme a resposta do público.</p>
          </div>
        </aside>
      </div>
    </section>
  );
}
