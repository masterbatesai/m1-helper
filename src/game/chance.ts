import type { ChanceCard } from '../types';

export type Mood = 'good' | 'bad' | 'neutral';

interface TypeInfo {
    label: string;
    mood: Mood;
}

const TYPES: Record<string, TypeInfo> = {
    cash_in: { label: 'Получить деньги', mood: 'good' },
    birthday: { label: 'День рождения', mood: 'good' },
    cash_out: { label: 'Заплатить', mood: 'bad' },
    insurance: { label: 'Страховка', mood: 'bad' },
    repair: { label: 'Ремонт зданий', mood: 'bad' },
    jail: { label: 'В тюрьму', mood: 'bad' },
    move_skip: { label: 'Пропуск хода', mood: 'bad' },
    reverse: { label: 'Ход назад', mood: 'neutral' },
    teleport: { label: 'Телепорт', mood: 'neutral' },
    fields_disaster: { label: 'Катастрофа', mood: 'bad' },
    go_to_start: { label: 'На старт', mood: 'good' },
    move_one: { label: 'Ход на 1 поле', mood: 'neutral' },
    move_undo: { label: 'Отмена хода', mood: 'neutral' },
};

export function chanceInfo(type: string): TypeInfo {
    return TYPES[type] ?? { label: type, mood: 'neutral' };
}

export function formatRange(card: ChanceCard): string {
    if (card.range) {
        const [a, b] = card.range;
        return a === b ? money(a) : `${money(a)}–${money(b)}`;
    }
    if (typeof card.sum === 'number') return money(card.sum);
    return '';
}

/** Turns a chance card template into readable text. */
export function chanceText(card: ChanceCard, nick: string, sum?: number, female = false): string {
    return card.text
        .replace(/\{gender:([^,}]*),([^}]*)\}/g, (_, m, f) => (female ? f : m))
        .replace(/%username%/g, nick)
        .replace(/%sum%k?/g, sum !== undefined ? money(sum) : '?');
}

export function money(n: number): string {
    return '$' + Math.round(n).toLocaleString('ru-RU');
}
