import type { ContractEntry, GameModel } from '../game/model';
import { esc, money } from './format';
import { playerColor, seatNick } from './page';

export function nickOf(m: GameModel, uid: number): string {
    const seat = m.seatOf(uid);
    return (seat >= 0 && seatNick(seat)) || `Игрок ${seat >= 0 ? seat + 1 : uid}`;
}

export function nickTag(m: GameModel, uid: number): string {
    return `<span class="who" style="color:${playerColor(m.seatOf(uid))}">${esc(nickOf(m, uid))}</span>`;
}

export function resultChip(c: ContractEntry): string {
    return c.result === 'accepted' ? '<span class="chip green res">принят</span>'
        : c.result === 'declined' ? '<span class="chip red res">отклонён</span>'
        : '<span class="chip yellow res">ожидает ответа</span>';
}

/** Both sides of a deal plus who it favours, using purchase prices and current levels. */
export function contractBody(m: GameModel, c: ContractEntry): string {
    const d = c.details;
    if (!d) return '<div class="muted small ct-hidden">Детали сделки скрыты — ищу в истории игры…</div>';
    const eco = m.economy!;
    const fieldName = (id: number) => m.config!.fields[id]?.title ?? `Поле ${id}`;
    const side = (fields: number[], cash: number) => {
        const items = fields.map(f => `<div class="f">${esc(fieldName(f))} <span class="muted">${money(eco.buyPrice(f))}</span></div>`);
        if (cash) items.push(`<div class="f">${money(cash)}</div>`);
        return items.join('') || '<div class="muted">ничего</div>';
    };
    const give = eco.fieldsValue(d.out_fields) + d.out_money;
    const take = eco.fieldsValue(d.in_fields) + d.in_money;
    const diff = take - give;
    const winner = diff === 0 ? null : diff > 0 ? d.from : d.to;
    return `
      <div class="ct-sides">
        <div class="ct-side"><div class="h">${esc(nickOf(m, d.from))} отдаёт</div>${side(d.out_fields, d.out_money)}</div>
        <div class="ct-side"><div class="h">${esc(nickOf(m, d.to))} отдаёт</div>${side(d.in_fields, d.in_money)}</div>
      </div>
      <div class="ct-bal">${winner === null ? 'Равноценный обмен по цене покупки' : `Выгоднее для ${nickTag(m, winner)} на ${money(Math.abs(diff))} <span class="muted">(по цене покупки)</span>`}</div>`;
}
