import type { ContentItem } from './types';

export type TimeSlot = {
  hour: number;
  label: string;
  count: number;
};

export type PublishingSuggestion = {
  sampleSize: number;
  bestHour: number;
  bestMinute: number;
  bestWeekday: number | null;
  timeLabel: string;
  weekdayLabel: string | null;
  bestLabel: string;
  reason: string;
  slots: TimeSlot[];
  /** Próximo horário livre, em formato aceito por <input type="datetime-local">. */
  defaultSchedule: (occupied?: string[], offset?: number) => string;
};

const weekdayNames = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

export function toLocalInput(date: Date) {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function hourLabel(hour: number, minute: number) {
  return `${String(hour).padStart(2, '0')}h${String(minute).padStart(2, '0')}`;
}

export function getPublishingSuggestion(items: ContentItem[]): PublishingSuggestion {
  const dates = items
    .filter((item) => item.status === 'Publicado' && item.publishedAtIso)
    .map((item) => new Date(item.publishedAtIso!))
    .filter((date) => !Number.isNaN(date.getTime()));

  const hours = new Map<number, number>();
  const minutesByHour = new Map<number, number[]>();
  const weekdays = new Map<number, number>();

  for (const date of dates) {
    const hour = date.getHours();
    hours.set(hour, (hours.get(hour) ?? 0) + 1);
    const list = minutesByHour.get(hour) ?? [];
    // Agrupa minutos em blocos de 15 para evitar ruído de minutos aleatórios.
    list.push(Math.round(date.getMinutes() / 15) * 15 % 60);
    minutesByHour.set(hour, list);
    const weekday = date.getDay();
    weekdays.set(weekday, (weekdays.get(weekday) ?? 0) + 1);
  }

  const slots = [...hours.entries()]
    .map(([hour, count]) => ({ hour, label: `${String(hour).padStart(2, '0')}h`, count }))
    .sort((a, b) => b.count - a.count
      || Math.abs(a.hour - 19) - Math.abs(b.hour - 19)
      || a.hour - b.hour);

  const topWeekday = [...weekdays.entries()]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];

  const bestHour = slots[0]?.hour ?? 19;
  const minuteCounts = new Map<number, number>();
  for (const minute of minutesByHour.get(bestHour) ?? []) {
    minuteCounts.set(minute, (minuteCounts.get(minute) ?? 0) + 1);
  }
  const bestMinute = [...minuteCounts.entries()]
    .sort((a, b) => b[1] - a[1] || Math.abs(a[0] - 0) - Math.abs(b[0] - 0))[0]?.[0] ?? 30;

  // Só recomenda um dia da semana quando há padrão mínimo de 2 ocorrências.
  const bestWeekday = topWeekday && topWeekday[1] >= 2 && dates.length >= 3 ? topWeekday[0] : null;
  const timeLabel = hourLabel(bestHour, bestMinute);
  const weekdayLabel = bestWeekday === null ? null : weekdayNames[bestWeekday];
  const bestLabel = weekdayLabel ? `${timeLabel} · ${weekdayLabel}` : timeLabel;

  function defaultSchedule(occupied: string[] = [], offset = 0) {
    const now = new Date();
    const candidate = new Date(now);
    if (bestWeekday !== null) {
      const delta = (bestWeekday - now.getDay() + 7) % 7;
      candidate.setDate(now.getDate() + delta);
    } else {
      candidate.setDate(now.getDate() + 1);
    }
    candidate.setHours(bestHour, bestMinute, 0, 0);
    if (candidate.getTime() < now.getTime() + 60 * 60_000) {
      candidate.setDate(candidate.getDate() + (bestWeekday !== null ? 7 : 1));
    }

    const taken = occupied
      .map((value) => new Date(value).getTime())
      .filter((value) => Number.isFinite(value));
    let steps = 0;
    while (steps < offset || taken.some((value) => Math.abs(value - candidate.getTime()) < 30 * 60_000)) {
      candidate.setDate(candidate.getDate() + (bestWeekday !== null ? 7 : 1));
      steps += 1;
      if (steps > 26) break;
    }
    return toLocalInput(candidate);
  }

  const reason = dates.length
    ? `Baseado em ${dates.length} ${dates.length === 1 ? 'publicação' : 'publicações'}: ${bestLabel}${dates.length === 1 ? ' (único registro)' : ' é o melhor horário'}.`
    : 'Sem histórico ainda: usando 19h30 como ponto de partida.';

  return {
    sampleSize: dates.length,
    bestHour,
    bestMinute,
    bestWeekday,
    timeLabel,
    weekdayLabel,
    bestLabel,
    reason,
    slots: slots.slice(0, 3),
    defaultSchedule,
  };
}
