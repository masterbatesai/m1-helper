import type { Controller } from '../controller';
import { chanceInfo } from '../game/chance';
import { nextRoundRule, roundRule } from '../game/economy';
import type { GameModel } from '../game/model';
import type { Tab } from '../settings';
import type { ChanceCard } from '../types';
import { duration, esc, money, plural } from './format';
import { contractBody, nickTag } from './contract';
import { tableRoot } from './page';

const DOCK_CSS = /* css */ `
:host { all: initial; }
* { box-sizing: border-box; }
.dock {
  position: absolute; z-index: 50; display: flex; flex-direction: column; gap: 10px; overflow: auto;
  scrollbar-width: none;
  font: 14px/1.35 InterVariable, Inter, ui-sans-serif, system-ui, sans-serif;
  color: #e7e7e7; font-variant-numeric: tabular-nums;
}
.box { background: #1c1c1c; border-radius: 12px; padding: 12px 14px; flex: none; }
/* «Игра» at the top of the board, «Шанс» pinned to the bottom corner. */
.box.chance { margin-top: auto; }
.viewers { text-align: center; font-size: 13px; color: #b5b5b5; margin: -2px 0 4px; }
.row { display: flex; align-items: center; gap: 8px; }
.title { display: flex; align-items: center; gap: 8px; font-weight: 600; font-size: 15px; justify-content: center; margin-bottom: 8px; }
.dot { width: 8px; height: 8px; border-radius: 50%; background: #6b7280; flex: none; }
.dot.complete { background: #22c55e; } .dot.loading { background: #eab308; } .dot.partial { background: #f97316; }
.big { display: flex; justify-content: space-around; font-size: 22px; font-weight: 500; margin: 4px 0 8px; }
.big span { display: inline-flex; align-items: center; gap: 6px; }
.big small { font-size: 13px; color: #9a9a9a; }
.income { text-align: center; color: #4ade80; font-size: 13px; }
.income.tax, .income.minus { color: #f87171; }
.income.zero { color: #facc15; }
.next { text-align: center; color: #9a9a9a; font-size: 12px; margin-top: 2px; }
.btns { display: flex; gap: 6px; margin-top: 10px; }
.btn { all: unset; cursor: pointer; flex: 1; text-align: center; padding: 6px 4px; border-radius: 8px; background: #2a2a2a; color: #d4d4d4; font-size: 12px; font-weight: 500; }
.btn:hover { background: #333; color: #fff; }
.btn .n { color: #8a8a8a; margin-left: 3px; }
.chance-title { display: flex; align-items: center; justify-content: center; gap: 8px; font-weight: 600; margin-bottom: 10px; }
.q { width: 22px; height: 22px; border-radius: 50%; background: #84cc16; color: #fff; display: grid; place-items: center; font-weight: 800; font-size: 14px; }
.grp { display: flex; gap: 10px; align-items: center; margin: 6px 0; }
.grp .sign { font-size: 30px; font-weight: 800; width: 24px; text-align: center; flex: none; }
.grp.good .sign { color: #22c55e; } .grp.bad .sign { color: #ef4444; }
.grp ul { list-style: none; margin: 0; padding: 0; font-size: 13px; }
.grp li.gone { opacity: .35; text-decoration: line-through; }
.grp .r { color: #9a9a9a; }
.icons { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 10px; margin-top: 10px; font-size: 20px; }
.icons span { display: flex; align-items: center; gap: 8px; justify-content: center; }
.icons span.gone { opacity: .3; }
.icons em { font-style: normal; font-size: 22px; }
.summary { margin-top: 10px; text-align: center; font-size: 12px; color: #9a9a9a; }
.summary b { color: #e7e7e7; }
.dock.compact { flex-direction: row; overflow: visible; gap: 8px; }
.dock.compact .box { padding: 8px 12px; margin-top: 0; flex: 1 1 0; min-width: 0; display: flex; align-items: center; }
.mini { display: flex; align-items: center; gap: 10px; font-size: 13px; white-space: nowrap; width: 100%; overflow: hidden; }
.mini b { font-weight: 600; }
.mini .sp { flex: 1; }
.mini .btn { flex: none; padding: 5px 8px; }
.mini .q { width: 18px; height: 18px; font-size: 12px; }
.mini .good { color: #22c55e; font-weight: 800; } .mini .bad { color: #ef4444; font-weight: 800; }
.mini .gone { opacity: .35; }
.deal { box-shadow: inset 0 0 0 1.5px rgba(234,179,8,.7); }
.deal-title { font-weight: 600; text-align: center; margin-bottom: 6px; }
.deal .ct-head { display: flex; gap: 6px; justify-content: center; font-size: 13px; font-weight: 600; }
.deal .ct-sides { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 8px; font-size: 12.5px; }
.deal .h { color: #8a8a8a; font-size: 11.5px; margin-bottom: 2px; }
.deal .f { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.deal .ct-bal { margin-top: 8px; font-size: 12px; color: #a3a3a3; text-align: center; }
.muted { color: #8a8a8a; } .small { font-size: 12px; }
.last { margin-top: 8px; padding-top: 8px; border-top: 1px solid #2a2a2a; font-size: 12px; color: #b5b5b5; }
`;

/** Small cards docked to the right of the board, like the original extension. */
export class Dock {
    private host: HTMLElement;
    private root: ShadowRoot;
    private el: HTMLElement;
    private gameBox: HTMLElement;
    private chanceBox: HTMLElement;
    private dealBox: HTMLElement;
    /** Off while the deal is shown in the middle of the board instead. */
    showDealCard = true;

    constructor(private ctl: Controller, private openPanel: (tab: Tab) => void) {
        this.host = document.createElement('m1h-dock');
        this.root = this.host.attachShadow({ mode: 'open' });
        this.root.innerHTML = `<style>${DOCK_CSS}</style><div class="dock"><div class="box deal"></div><div class="box game"></div><div class="box chance"></div></div>`;
        this.el = this.root.querySelector('.dock')!;
        this.gameBox = this.root.querySelector('.game')!;
        this.chanceBox = this.root.querySelector('.chance')!;
        this.dealBox = this.root.querySelector('.deal')!;
        this.dealBox.style.display = 'none';
        document.documentElement.appendChild(this.host);
        this.el.addEventListener('click', e => {
            const b = (e.target as HTMLElement).closest<HTMLElement>('[data-open]');
            if (b) this.openPanel(b.dataset.open as Tab);
        });
        window.addEventListener('resize', () => this.position());
        setInterval(() => this.tick(), 1000);
    }

    /** Side column next to the board, or a compact bar above/below it when the window is narrow. */
    private compact = false;

    /** Returns false when there is no room at all (caller falls back to the panel). */
    position(): boolean {
        const table = tableRoot();
        if (!table) return false;
        const r = table.getBoundingClientRect();
        // Align with the board itself (the players column starts a bit lower).
        const b = document.querySelector('m1-table .board')?.getBoundingClientRect() ?? r;
        const left = r.right + 16;
        const room = document.documentElement.clientWidth - left - 12;
        const viewH = document.documentElement.clientHeight;
        const BAR = 64;
        if (room >= 230) {
            this.compact = false;
            Object.assign(this.el.style, {
                left: `${left + window.scrollX}px`,
                top: `${b.top + window.scrollY}px`,
                width: `${Math.min(300, room)}px`,
                height: `${b.height}px`,
            });
        } else if (b.top >= BAR + 8 || viewH - b.bottom >= BAR + 8) {
            // Split view / narrow window: one row of compact cards above (or below) the board.
            this.compact = true;
            const above = b.top >= BAR + 8;
            Object.assign(this.el.style, {
                left: `${r.left + window.scrollX}px`,
                top: `${(above ? b.top - BAR - 6 : b.bottom + 6) + window.scrollY}px`,
                width: `${r.width}px`,
                height: `${BAR}px`,
            });
        } else {
            this.host.style.display = 'none';
            return false;
        }
        this.el.classList.toggle('compact', this.compact);
        this.host.style.display = '';
        return true;
    }

    render(): boolean {
        const ok = this.position();
        if (!ok) return false;
        const m = this.ctl.model;
        if (!m.config || !m.status) {
            this.gameBox.innerHTML = `<div class="title"><span class="dot ${this.ctl.history}"></span>M1 Helper</div><div class="next">Ожидание данных игры…</div>`;
            this.chanceBox.style.display = 'none';
            return true;
        }
        if (this.compact) {
            this.dealBox.style.display = 'none';
            this.gameBox.innerHTML = this.renderGameMini(m);
            const mini = this.renderChanceMini(m);
            this.chanceBox.style.display = mini ? '' : 'none';
            this.chanceBox.innerHTML = mini;
            return true;
        }
        const deal = this.showDealCard ? m.pendingContract() : null;
        this.dealBox.style.display = deal ? '' : 'none';
        if (deal) {
            this.dealBox.innerHTML = `
              <div class="deal-title">🤝 Предложение сделки</div>
              <div class="ct-head">${nickTag(m, deal.from)} <span class="muted">→</span> ${nickTag(m, deal.to)}</div>
              ${contractBody(m, deal)}`;
        }
        this.gameBox.innerHTML = this.renderGame(m);
        const chance = this.renderChance(m);
        this.chanceBox.style.display = chance ? '' : 'none';
        this.chanceBox.innerHTML = chance;
        return true;
    }

    private tick() {
        const t = this.gameBox.querySelector('[data-clock]');
        if (t && this.ctl.model.startTs && !this.ctl.model.gameOver) t.textContent = duration(this.ctl.elapsed());
    }

    private renderGame(m: GameModel): string {
        const cfg = m.config!;
        const now = roundRule(cfg, m.round);
        const next = nextRoundRule(cfg, m.round);
        const mode = m.party ? 'Игра 2×2' : 'Игра';
        const status = { waiting: 'ожидание', loading: 'загрузка истории…', complete: 'история загружена', partial: 'без истории — данные с момента открытия' }[this.ctl.history];
        const income = now.incomeTax
            ? `<div class="income tax">Налог с дохода: ${Math.round(now.incomeTax * 100)}%</div>`
            : `<div class="income ${incomeClass(now.roundCash ?? 0)}">Круговой доход: ${money(now.roundCash ?? 0)}</div>`;
        let nextLine = '';
        if (next) {
            const left = next.round - m.round;
            const what = next.incomeTax ? `налог ${Math.round(next.incomeTax * 100)}%` : next.roundCash ? `доход ${money(next.roundCash)}` : 'без дохода';
            nextLine = `<div class="next">с ${next.round} раунда — ${what} (через ${left} ${plural(left, ['раунд', 'раунда', 'раундов'])})</div>`;
        }
        return `
          <div class="title" title="M1 Helper: ${esc(status)}"><span class="dot ${this.ctl.history}"></span>${mode}</div>
          ${m.status?.viewers ? `<div class="viewers">${m.status.viewers} ${plural(m.status.viewers, ['зритель', 'зрителя', 'зрителей'])}</div>` : ''}
          <div class="big">
            <span title="Время игры">⏱ <b data-clock>${m.startTs ? duration(this.ctl.elapsed()) : '—'}</b></span>
            <span title="Раунд">↻ ${m.round}</span>
          </div>
          ${income}${nextLine}
          <div class="btns">
            <button class="btn" data-open="players">Игроки</button>
            <button class="btn" data-open="contracts">Сделки<span class="n">${m.contracts.length}</span></button>
            <button class="btn" data-open="fields">Поля</button>
          </div>`;
    }

    private renderGameMini(m: GameModel): string {
        const cfg = m.config!;
        const now = roundRule(cfg, m.round);
        const income = now.incomeTax
            ? `<span class="income tax">налог ${Math.round(now.incomeTax * 100)}%</span>`
            : `<span class="income ${incomeClass(now.roundCash ?? 0)}">доход ${money(now.roundCash ?? 0)}</span>`;
        return `
          <div class="mini">
            <span class="dot ${this.ctl.history}"></span>
            <b>⏱ <span data-clock>${m.startTs ? duration(this.ctl.elapsed()) : '—'}</span></b>
            <b>↻ ${m.round}</b>
            ${income}
            <span class="sp"></span>
            <button class="btn" data-open="players">Игроки</button>
            <button class="btn" data-open="contracts">Сделки<span class="n">${m.contracts.length}</span></button>
            <button class="btn" data-open="fields">Поля</button>
          </div>`;
    }

    private renderChanceMini(m: GameModel): string {
        const cards = m.config!.chance_cards ?? [];
        if (!cards.length) return '';
        const left = m.remainingChances();
        const count = (types: string[]) => left.filter(({ card }) => types.includes(card.type)).length;
        const icon = (t: string, i: string, label: string) => {
            const n = count([t]);
            return cards.some(c => c.type === t) ? `<span class="${n ? '' : 'gone'}" title="${label}">${i}${n}</span>` : '';
        };
        return `
          <div class="mini" title="Карточки «Шанс», оставшиеся в колоде">
            <span class="q">?</span><b>${left.length}/${cards.length}</b>
            <span class="good" title="Получить деньги">$ ${count(['cash_in', 'birthday', 'go_to_start'])}</span>
            <span class="bad" title="Потерять деньги">$ ${count(['cash_out', 'insurance', 'repair', 'fields_disaster'])}</span>
            ${icon('teleport', '🌀', 'Телепорт')}${icon('jail', '👮', 'В тюрьму')}${icon('move_skip', '⛔', 'Пропуск хода')}${icon('reverse', '🔄', 'Ход назад')}
            <span class="sp"></span>
            <button class="btn" data-open="chance">Подробнее</button>
          </div>`;
    }

    private renderChance(m: GameModel): string {
        const cards = m.config!.chance_cards ?? [];
        if (!cards.length) return '';
        // Group identical cards (same type + amount range), counting what's left in the deck.
        type G = { card: ChanceCard; left: number; all: number };
        const groups = new Map<string, G>();
        cards.forEach((card, id) => {
            const key = `${card.type}|${card.range?.join('-') ?? ''}`;
            const g = groups.get(key) ?? { card, left: 0, all: 0 };
            g.all++;
            if (!m.chanceOut[id]) g.left++;
            groups.set(key, g);
        });
        const list = [...groups.values()];
        const line = (g: G, label: string) => `<li class="${g.left ? '' : 'gone'}">${label}: <b>${g.left}</b>${g.all > 1 ? `<span class="r">/${g.all}</span>` : ''}</li>`;
        const range = (c: ChanceCard) => (c.range ? `${c.range[0]}–${c.range[1]}` : '');

        const good = list.filter(g => ['cash_in', 'birthday', 'go_to_start'].includes(g.card.type))
            .map(g => line(g, g.card.type === 'cash_in' ? `Рандом ${range(g.card)}` : chanceInfo(g.card.type).label));
        const bad = list.filter(g => ['cash_out', 'insurance', 'repair', 'fields_disaster'].includes(g.card.type))
            .map(g => line(g, g.card.type === 'cash_out' ? `Рандом ${range(g.card)}` : chanceInfo(g.card.type).label));
        const ICONS: Record<string, [string, string]> = {
            teleport: ['🌀', 'Телепорт'],
            jail: ['👮', 'В тюрьму'],
            move_skip: ['⛔', 'Пропуск хода'],
            reverse: ['🔄', 'Ход назад'],
            move_one: ['➡️', 'Ход на 1 поле'],
            move_undo: ['↩️', 'Отмена хода'],
        };
        const icons = list.filter(g => ICONS[g.card.type]).map(g => {
            const [icon, label] = ICONS[g.card.type];
            return `<span class="${g.left ? '' : 'gone'}" title="${label}"><em>${icon}</em>${g.left}</span>`;
        });
        const left = m.remainingChances().length;
        const badLeft = m.remainingChances().filter(({ card }) => chanceInfo(card.type).mood === 'bad').length;

        let last = '';
        if (m.lastChance) {
            const info = chanceInfo(m.lastChance.card.type);
            const amount = m.lastChance.money ? ` ${money(m.lastChance.money)}` : '';
            last = `<div class="last">Последний: ${esc(info.label)}${amount} · раунд ${m.lastChance.round}</div>`;
        }
        return `
          <div class="chance-title"><span class="q">?</span>Поле «Шанс»</div>
          ${good.length ? `<div class="grp good"><span class="sign">$</span><ul>${good.join('')}</ul></div>` : ''}
          ${bad.length ? `<div class="grp bad"><span class="sign">$</span><ul>${bad.join('')}</ul></div>` : ''}
          ${icons.length ? `<div class="icons">${icons.join('')}</div>` : ''}
          <div class="summary">В колоде <b>${left}</b> из ${cards.length} · плохих ${left ? Math.round((badLeft / left) * 100) : 0}%</div>
          ${last}
          <div class="btns"><button class="btn" data-open="chance">Подробнее</button></div>`;
    }

    hide(): void {
        this.host.style.display = 'none';
    }
}

/** Green for a bonus, yellow for $0, red when passing Start costs money. */
function incomeClass(n: number): string {
    return n > 0 ? '' : n === 0 ? 'zero' : 'minus';
}
