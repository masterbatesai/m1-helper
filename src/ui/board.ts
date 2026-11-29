import type { GameModel, MovePreview } from '../game/model';
import type { StatusPlayer } from '../types';
import { gameFromLocation } from '../protocol';
import type { Settings } from '../settings';
import type { UserInfo } from '../users';
import { PAGE_CSS } from './css';
import { cls, money, signed } from './format';
import { boardElements, fieldElements, injectPageStyle, playerCard, tableRoot } from './page';

function compact(n: number): string {
    if (n >= 10000) return '$' + Math.round(n / 1000) + 'k';
    if (n >= 1000) return '$' + (n / 1000).toFixed(1).replace('.0', '') + 'k';
    return '$' + n;
}

const fmt = (n: number) => Math.round(n).toLocaleString('ru-RU');

/**
 * Additions on the beta's own elements: stats on player cards (+ hover
 * details), team totals around the ⚔ divider, field markers and rent badges.
 * Vue may re-render and drop them, so a MutationObserver puts them back.
 */
export class BoardOverlay {
    private observer: MutationObserver | null = null;
    private pending = false;
    private applying = false;
    private pop: HTMLElement | null = null;
    private popSeat = -1;
    private marks = new Set<number>();
    private marksKey = '';

    constructor(
        private getModel: () => GameModel,
        private getSettings: () => Settings,
        private getUsers: () => Map<number, UserInfo> = () => new Map(),
    ) {
        injectPageStyle('m1h-beta-page', PAGE_CSS);
    }

    private watch() {
        if (this.observer) return;
        const root = tableRoot();
        if (!root) return;
        this.observer = new MutationObserver(() => {
            if (!this.applying) this.schedule();
        });
        this.observer.observe(root, { childList: true, subtree: true });
    }

    schedule(): void {
        if (this.pending) return;
        this.pending = true;
        requestAnimationFrame(() => {
            this.pending = false;
            this.apply();
        });
    }

    apply(): void {
        this.watch();
        this.applying = true;
        try {
            this.loadMarks();
            this.applyCards();
            this.applyTeams();
            this.applyFields();
            this.applyPreview();
            this.applyChanceReveal();
            if (this.popSeat >= 0) this.fillPop(this.popSeat);
        } finally {
            // Mutations from our own changes are delivered async; ignore them.
            queueMicrotask(() => (this.applying = false));
        }
    }

    // ------------------------------------------------------------ player cards

    private applyCards() {
        const m = this.getModel();
        const enabled = this.getSettings().cardBadges;
        const players = m.status?.players ?? [];
        players.forEach((p, seat) => {
            const card = playerCard(seat);
            if (!card) return;
            this.hookHover(card, seat);
            let box = card.querySelector<HTMLElement>(':scope > .m1h-card-badges');
            if (!enabled || !m.economy || !m.status || p.status === -1) {
                box?.remove();
                card.querySelector(':scope > .m1h-card-status')?.remove();
                return;
            }
            const total = p.money + m.economy.liquidValue(p.user_id, m.status);
            const property = m.economy.propertyValue(p.user_id, m.status);
            const user = this.getUsers().get(p.user_id);
            const parts: string[] = [];
            if (user?.gender !== undefined) {
                parts.push(user.gender === 1
                    ? '<span class="m1h-gender f" title="Женский пол">♀</span>'
                    : '<span class="m1h-gender m" title="Мужской пол">♂</span>');
            }
            if (user?.mfp) parts.push(`<span class="m1h-mfp" title="Банов за нечестную игру (MFP): ${user.mfp}">⛓ ${user.mfp}</span>`);
            parts.push(`<span title="Всего: деньги + залог полей и продажа филиалов. Имущество по цене покупки: ${fmt(property)}">🏘 ${fmt(total)}</span>`);
            const html = parts.join('');
            if (!box) {
                box = document.createElement('div');
                box.className = 'm1h-card-badges';
                card.appendChild(box);
            }
            if (box.innerHTML !== html) box.innerHTML = html;
            this.applyStatus(card, m, p);
        });
        this.applyTokens();
    }

    /**
     * Jail / doubles / credit / turn effects, stacked in the card's top-right
     * corner under the beta's own credit badge, so they're visible at a glance.
     */
    private applyStatus(card: HTMLElement, m: GameModel, p: StatusPlayer) {
        // Credit state, drawn exactly like the beta's own loan pill (🪪 N rounds to repay)
        // and in the same spot, so all credit info reads as one system:
        //   beta:  [card icon] 13      loan to repay in 13 rounds (beta's own, left alone)
        //   ours:  [hourglass] 3       a new loan becomes available in 3 rounds
        //   ours:  [card icon] ✓       a loan can be taken now
        let pill = '';
        if (p.status !== -1 && !(p.credit_toPay > 0)) {
            if (p.credit_nextTakeRound > m.round) {
                const left = p.credit_nextTakeRound - m.round;
                pill = `<div class="m1h-credit wait" title="Кредит снова будет доступен через ${left} р.">${ICON_WAIT}${left}</div>`;
            } else if (p.can_use_credit) {
                pill = `<div class="m1h-credit ok" title="Можно взять кредит">${ICON_CARD}✓</div>`;
            }
        }
        const top = card.querySelector<HTMLElement>('.card-top');
        const slot = top && top.children.length === 3 ? (top.children[2] as HTMLElement) : null;
        const betaPill = slot?.querySelector(':scope > :not(.m1h-credit)');
        // Old floating box from earlier versions / the fallback below.
        let box = card.querySelector<HTMLElement>(':scope > .m1h-card-status');
        if (slot) {
            box?.remove();
            let mine = slot.querySelector<HTMLElement>(':scope > .m1h-credit');
            if (!pill || betaPill) {
                mine?.remove();
                return;
            }
            if (!mine) {
                slot.insertAdjacentHTML('beforeend', pill);
                return;
            }
            if (mine.outerHTML !== pill) mine.outerHTML = pill;
            return;
        }
        // Card layout not recognised: float the pill in the card's top-right corner.
        if (!pill) {
            box?.remove();
            return;
        }
        if (!box) {
            this.ensurePositioned(card);
            box = document.createElement('div');
            box.className = 'm1h-card-status';
            card.appendChild(box);
        }
        if (box.innerHTML !== pill) box.innerHTML = pill;
    }

    /**
     * Turn effects right on the player's token (like the original extension):
     * ⛔ skips the next turn, 🔄 next move goes backwards, ×N doubles in a row.
     */
    private applyTokens() {
        const m = this.getModel();
        const enabled = this.getSettings().cardBadges;
        (m.status?.players ?? []).forEach((p, seat) => {
            const token = document.querySelector<HTMLElement>(`m1-table .tokens > .player-index-${seat}`);
            if (!token) return;
            const eff = m.effects.get(p.user_id);
            const doubles = m.doublesInRow(p.user_id);
            const icon = eff?.effect === 'skip' ? ['skip', ICON_SKIP, 'Пропускает следующий ход'] : eff?.effect === 'reverse' ? ['reverse', ICON_BACK, 'Следующий ход — назад'] : null;
            let html = '';
            if (enabled && p.status !== -1) {
                if (icon) html += `<span class="m1h-tok-icon ${icon[0]}" title="${icon[2]}">${icon[1]}</span>`;
                if (doubles > 0) html += `<span class="m1h-tok-dbl" title="Дублей подряд: ${doubles} (третий — в тюрьму)">×${doubles}</span>`;
                if (p.jailed) {
                    const attempt = Math.min(3, (p.unjailAttempts ?? 0) + 1);
                    html += `<span class="m1h-tok-jail" title="В тюрьме, попытка выйти ${attempt} из 3">🔒${attempt}/3</span>`;
                }
            }
            // Exactly one badge element per token, removed instantly (no fade on tokens).
            const boxes = [...token.querySelectorAll<HTMLElement>(':scope > .m1h-tok')];
            boxes.slice(1).forEach(b => b.remove());
            let box: HTMLElement | undefined = boxes[0];
            if (!html) {
                box?.remove();
                return;
            }
            if (!box) {
                box = document.createElement('span');
                box.className = 'm1h-tok';
                token.appendChild(box);
            }
            if (box.innerHTML !== html) box.innerHTML = html;
        });
    }

    private hookHover(card: HTMLElement, seat: number) {
        if (card.dataset.m1hHover) return;
        card.dataset.m1hHover = '1';
        card.addEventListener('mouseenter', () => {
            if (!this.getSettings().cardBadges) return;
            this.popSeat = seat;
            this.fillPop(seat);
        });
        card.addEventListener('mouseleave', () => {
            this.popSeat = -1;
            if (this.pop) this.pop.style.display = 'none';
        });
    }

    private fillPop(seat: number) {
        const m = this.getModel();
        const p = m.status?.players[seat];
        const card = playerCard(seat);
        if (!p || !card || !m.economy || !m.status) return;
        if (!this.pop) {
            this.pop = document.createElement('div');
            this.pop.className = 'm1h-pop';
            document.body.appendChild(this.pop);
        }
        const s = m.player(p.user_id);
        const row = (k: string, v: string, c = '') => `<span>${k}</span><b class="${c}">${v}</b>`;
        this.pop.innerHTML = `
          <div class="m1h-pop-grid">
            ${row('Круги', `${s.laps}`)}
            ${row('Итог (доход − расход)', signed(s.profit), cls(s.profit))}
            ${row('Аренда получено', money(s.rentIn), 'pos')}
            ${row('Аренда заплачено', money(s.rentOut), 'neg')}
            ${row('Бонусы и шансы', money(s.income), 'pos')}
            ${row('Налоги, штрафы, шансы', money(s.expenses), 'neg')}
            ${row('Вложено в поля', money(s.invested))}
            ${row('Залоги и продажи', money(s.divested))}
            ${row('Сделки (деньги)', signed(s.tradeNet), cls(s.tradeNet))}
            ${row('Шансов / дублей / тюрьма', `${s.chances} / ${s.doublesTotal} / ${s.jailVisits}`)}
            ${row('Можно собрать', money(m.economy.liquidValue(p.user_id, m.status)))}
            ${(() => {
                const u = this.getUsers().get(p.user_id);
                if (!u || u.games === undefined) return '';
                const rate = u.games > 0 ? Math.round(((u.wins ?? 0) / u.games) * 100) : 0;
                return row('Игр сыграно / побед', `${fmt(u.games)} / ${rate}%`) + (u.mfp ? row('Баны MFP', String(u.mfp), 'neg') : '');
            })()}
          </div>`;
        const r = card.getBoundingClientRect();
        this.pop.style.display = 'block';
        const w = this.pop.offsetWidth;
        const left = r.left - w - 10 >= 4 ? r.left - w - 10 : r.right + 10;
        const top = Math.min(Math.max(4, r.top), window.innerHeight - this.pop.offsetHeight - 4);
        Object.assign(this.pop.style, { left: `${left}px`, top: `${top}px` });
    }

    // ------------------------------------------------------------ landing preview

    private previewTimer = 0;

    /** Highlights where the player who just rolled will land (like the original extension). */
    private applyPreview() {
        const m = this.getModel();
        const pv = m.movePreview;
        // A Chance move may walk the whole board before the piece rests, so give it longer.
        const ttl = pv ? (pv.next || pv.restOn ? 15000 : { move: 6000, m1: 15000, bus: 40000 }[pv.kind]) : 0;
        const active = !!pv && !pv.landed && this.getSettings().movePreview && Date.now() - pv.at < ttl;
        const els = boardElements();
        if (active && pv) this.watchLanding(pv);
        const want = new Map<number, { label: string; jump: boolean }>();
        if (active && pv) {
            // A Chance card that moves the piece (teleport, jail…): show the «Шанс» square and
            // the destination together, like the original. The beta may walk the token straight
            // to the destination without stopping on «Шанс», so it can't be shown in turns.
            const fields = pv.next ? [...pv.fields, ...pv.next.fields] : pv.fields;
            const labels = pv.next ? [...pv.fields.map((_, i) => pv.labels?.[i] ?? ''), ...pv.next.labels] : pv.labels;
            fields.forEach((fid, i) => {
                const label = labels?.[i] ?? '';
                const prev = want.get(fid);
                want.set(fid, { label: prev?.label ? `${prev.label}·${label}` : label, jump: pv.kind === 'm1' && fields.length > 1 && i === fields.length - 1 });
            });
        }
        const seat = pv ? m.seatOf(pv.userId) : -1;
        for (const [fid, el] of els) {
            const w = want.get(fid);
            el.classList.toggle('m1h-land', !!w);
            el.classList.toggle('m1h-land-jump', !!w?.jump);
            let tag = el.querySelector<HTMLElement>(':scope > .m1h-land-tag');
            if (!w || !w.label) {
                if (tag) fadeRemove(tag);
            } else {
                if (!tag) {
                    this.ensurePositioned(el);
                    tag = document.createElement('span');
                    // Own class names only: a plain `corner`/`side-N` class would make the tag
                    // match the board's square selectors and get nested tags appended into it.
                    const side = [...el.classList].find(c => /^side-\d$/.test(c));
                    tag.className = `m1h-land-tag ${side ? `m1h-at-${side.slice(5)}` : 'm1h-at-corner'}`;
                    el.appendChild(tag);
                }
                if (tag.textContent !== w.label) tag.textContent = w.label;
            }
            if (w) el.style.setProperty('--m1h-land', `var(--color-player-${seat}, #fff)`);
        }
        tableRoot()?.classList.toggle('m1h-choosing', active && want.size > 0);
        clearTimeout(this.previewTimer);
        if (active && pv) this.previewTimer = window.setTimeout(() => this.schedule(), ttl - (Date.now() - pv.at) + 50);
    }

    private watchers = new Map<string, number>();

    /**
     * Polls a player's token and calls `onLanded` once it comes to rest on one of
     * `fields`. One watcher per key; `isCurrent` stops it when no longer relevant.
     */
    private watchToken(key: string, userId: number, fields: () => number[], isCurrent: () => boolean, onLanded: () => void) {
        if (this.watchers.has(key)) return;
        const seat = this.getModel().seatOf(userId);
        let last = '';
        let still = 0;
        const stop = () => {
            clearInterval(this.watchers.get(key));
            this.watchers.delete(key);
        };
        this.watchers.set(key, window.setInterval(() => {
            if (!isCurrent() || seat < 0) return stop();
            const token = document.querySelector<HTMLElement>(`m1-table .tokens > .player-index-${seat}`);
            if (!token) return;
            const t = token.getBoundingClientRect();
            const cx = t.left + t.width / 2;
            const cy = t.top + t.height / 2;
            const here = `${Math.round(cx)}:${Math.round(cy)}`;
            // Several tokens on one square get spread out and can stick past its
            // edge, so use the square nearest to the token, not the one under its centre.
            const at = nearestSquare(cx, cy);
            const onTarget = at !== null && fields().includes(at);
            // Landed = on a target field and no longer moving. Tokens walk square by
            // square with pauses of up to ~600 ms, so with several targets (Автобус)
            // wait longer, or passing through the first option would count as landing.
            still = here === last ? still + 1 : 0;
            const needed = fields().length > 1 ? 6 : 2;
            if (onTarget && still >= needed) {
                stop();
                onLanded();
            }
            last = here;
        }, 150));
    }

    private watchLanding(pv: MovePreview) {
        // With a Chance move (pv.next) the piece is done only once it rests on the destination;
        // a stop on the «Шанс» square itself is just the halfway point.
        this.watchToken('move', pv.userId, () => pv.restOn ?? pv.next?.fields ?? pv.fields, () => this.getModel().movePreview === pv && !pv.landed, () => {
            pv.landed = true;
            this.schedule();
        });
    }

    // ------------------------------------------------------------ chance card reveal

    private revealTimer = 0;

    /** Shows the drawn Chance card on the Chance field before the token gets there. */
    private applyChanceReveal() {
        const m = this.getModel();
        const r = m.chanceReveal;
        const ttl = 10000; // fallback if the token can't be tracked
        const active = !!r && !r.landed && this.getSettings().chancePreview && Date.now() - r.at < ttl;
        if (active && r) {
            // If the card moves the piece, the token may walk past «Шанс» without stopping,
            // so resting on the card's destination also ends the reveal.
            const dest = () => {
                const pv = this.getModel().movePreview;
                return pv && pv.userId === r.userId ? pv.next?.fields ?? [] : [];
            };
            this.watchToken('chance', r.userId, () => [r.fieldId, ...dest()], () => this.getModel().chanceReveal === r && !r.landed, () => {
                r.landed = true;
                this.schedule();
            });
        }
        for (const [fid, el] of fieldElements()) {
            const body = el.querySelector<HTMLElement>(':scope > .body');
            let card = body?.querySelector<HTMLElement>(':scope > .m1h-chance-card');
            const want = active && r && r.fieldId === fid && body;
            if (!want) {
                if (card) fadeRemove(card);
                continue;
            }
            const html = chanceFace(r!);
            if (!card) {
                if (getComputedStyle(body!).position === 'static') body!.style.position = 'relative';
                card = document.createElement('div');
                const side = [...el.classList].find(c => /^side-\d$/.test(c)) ?? 'side-0';
                card.className = `m1h-chance-card m1h-at-${side.slice(5)}`;
                body!.appendChild(card);
            }
            if (card.innerHTML !== html) card.innerHTML = html;
        }
        clearTimeout(this.revealTimer);
        if (active && r) this.revealTimer = window.setTimeout(() => this.schedule(), ttl - (Date.now() - r.at) + 50);
    }

    // ------------------------------------------------------------ 2×2 teams

    private applyTeams() {
        const m = this.getModel();
        const divider = document.querySelector<HTMLElement>('m1-table .table-players > .x');
        if (!divider) return;
        if (!m.party || !m.status || !m.economy || !this.getSettings().cardBadges) {
            divider.querySelectorAll('.m1h-team').forEach(e => e.remove());
            return;
        }
        const status = m.status;
        const eco = m.economy;
        // «Свободные активы команды» (as in the original extension): what one teammate could hold
        // if the other handed over all money and fields — without selling any stars.
        const teamTotal = (team: number) => status.players
            .filter(p => p.team === team && p.status !== -1)
            .reduce((a, p) => a + p.money + eco.freeFieldsWorth(p.user_id, status), 0);
        // Which team sits above the divider: the seats of the cards before it.
        const before: number[] = [];
        for (let el = divider.previousElementSibling; el; el = el.previousElementSibling) {
            const seat = [...el.classList].map(c => /^_index-(\d+)$/.exec(c)?.[1]).find(Boolean);
            if (seat !== undefined) before.push(Number(seat));
        }
        const topTeam = before.length ? status.players[before[0]]?.team ?? 0 : 0;
        const teams = [...new Set(status.players.map(p => p.team))];
        const bottomTeam = teams.find(t => t !== topTeam) ?? 1;
        if (getComputedStyle(divider).position === 'static') divider.style.position = 'relative';
        for (const [pos, team] of [['top', topTeam], ['bottom', bottomTeam]] as const) {
            let el = divider.querySelector<HTMLElement>(`:scope > .m1h-team.${pos}`);
            if (!el) {
                el = document.createElement('div');
                el.className = `m1h-team ${pos}`;
                el.title = 'm1h: свободные активы команды — сколько можно иметь на руках, если передать все деньги и поля одному из игроков (без снятия звёзд)';
                divider.appendChild(el);
            }
            const text = `🏘 ${fmt(teamTotal(team))}`;
            if (el.textContent !== text) el.textContent = text;
        }
    }

    // ------------------------------------------------------------ fields

    private loadMarks() {
        const g = gameFromLocation();
        const key = g ? `m1helper.marks.${g.gs}.${g.game}` : '';
        if (key === this.marksKey) return;
        this.marksKey = key;
        try {
            this.marks = new Set(JSON.parse(sessionStorage.getItem(key) || '[]'));
        } catch {
            this.marks = new Set();
        }
    }

    private saveMarks() {
        try {
            sessionStorage.setItem(this.marksKey, JSON.stringify([...this.marks]));
        } catch {
            // ignore
        }
    }

    private applyFields() {
        const m = this.getModel();
        const { fieldBadges, fieldMarks } = this.getSettings();
        // Fields in the deal on the table, outlined in the colour of the player giving them.
        const deal = m.pendingContract()?.details;
        const dealGiver = new Map<number, number>();
        deal?.out_fields.forEach(f => dealGiver.set(f, deal.from));
        deal?.in_fields.forEach(f => dealGiver.set(f, deal.to));
        for (const [fid, el] of fieldElements()) {
            const giver = dealGiver.get(fid);
            el.classList.toggle('m1h-deal', giver !== undefined);
            if (giver !== undefined) el.style.setProperty('--m1h-deal', `var(--color-player-${m.seatOf(giver)}, #eab308)`);

            const owned = m.status?.fields[String(fid)]?.owner !== undefined;
            const buyable = m.config?.fields[fid]?.type === 'field';
            if (owned && this.marks.delete(fid)) this.saveMarks();

            // Collected-rent badge.
            let badge = el.querySelector<HTMLElement>(':scope > .m1h-field-rent');
            const rent = m.fieldRent.get(fid) ?? 0;
            if (!fieldBadges || rent <= 0) {
                badge?.remove();
            } else {
                if (!badge) {
                    this.ensurePositioned(el);
                    badge = document.createElement('span');
                    badge.className = 'm1h-field-rent';
                    el.appendChild(badge);
                }
                const text = compact(rent);
                if (badge.textContent !== text) {
                    badge.textContent = text;
                    badge.title = `M1 Helper: собрано аренды ${money(rent)}`;
                }
            }

            // Marker toggle on unowned fields (like the original extension).
            let pill = el.querySelector<HTMLElement>(':scope > .m1h-mark');
            const marked = this.marks.has(fid);
            if (!fieldMarks || owned || !buyable || !m.status) {
                pill?.remove();
                el.classList.remove('m1h-marked');
                continue;
            }
            if (!pill) {
                this.ensurePositioned(el);
                pill = document.createElement('span');
                pill.className = `m1h-mark m1h-at-${this.sideOf(el)}`;
                pill.addEventListener('click', e => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (this.marks.has(fid)) this.marks.delete(fid);
                    else this.marks.add(fid);
                    this.saveMarks();
                    this.schedule();
                }, true);
                el.appendChild(pill);
            }
            pill.classList.toggle('on', marked);
            pill.title = marked ? 'm1h: поле отмечено как ненужное — нажмите, чтобы снять' : 'm1h: отметить поле как ненужное';
            el.classList.toggle('m1h-marked', marked);
        }
    }

    private sideOf(el: HTMLElement): number {
        for (const c of el.classList) {
            const s = /^side-(\d)$/.exec(c);
            if (s) return Number(s[1]);
        }
        return 0;
    }

    private ensurePositioned(el: HTMLElement) {
        if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    }

    /** Text for the docked game card: how many fields are marked. */
    markedCount(): number {
        return this.marks.size;
    }
}


function chanceFace(r: { type: string; money?: number }): string {
    const icons: Record<string, [string, string]> = {
        teleport: ['🌀', 'Телепорт'],
        jail: ['👮', 'В тюрьму'],
        move_skip: ['⛔', 'Пропуск хода'],
        reverse: ['🔄', 'Ход назад'],
        fields_disaster: ['💣', 'Катастрофа'],
        go_to_start: ['🚀', 'На старт'],
    };
    if (icons[r.type]) return `<span class="m1h-cc-icon" title="${icons[r.type][1]}">${icons[r.type][0]}</span>`;
    if (typeof r.money === 'number') {
        const cls = r.money < 0 ? 'neg' : 'pos';
        const sign = r.money < 0 ? '−' : r.money > 0 ? '+' : '';
        return `<span class="m1h-cc-money ${cls}">$ ${sign}${Math.abs(Math.round(r.money)).toLocaleString('ru-RU')}</span>`;
    }
    return '<span class="m1h-cc-icon">?</span>';
}

/** Token effect icons (white strokes on a coloured badge). */
const ICON_SKIP = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><circle cx="10" cy="10" r="7"/><path d="M5.2 14.8l9.6-9.6"/></svg>';
const ICON_BACK = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 5L4 9l4 4"/><path d="M4 9h7.5a4.5 4.5 0 010 9H9"/></svg>';

/** Line icons in the style of the beta's own credit pill (20×20 grid, currentColor strokes). */
const ICON_CARD = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="4.5" width="15" height="11" rx="2"/><path d="M2.5 8h15M5.5 12.5h3"/></svg>';
const ICON_WAIT = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 2.75h9M5.5 17.25h9"/><path d="M6.5 2.75v2.5c0 1.9 3.5 3.1 3.5 4.75 0 1.65-3.5 2.85-3.5 4.75v2.5M13.5 2.75v2.5c0 1.9-3.5 3.1-3.5 4.75 0 1.65 3.5 2.85 3.5 4.75v2.5"/></svg>';

/** Fades an element out, then removes it (smoother than popping away). */
function fadeRemove(el: HTMLElement) {
    if (el.dataset.m1hLeaving) return;
    el.dataset.m1hLeaving = '1';
    el.style.transition = 'opacity .35s ease';
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 380);
}

/** Board square (0–39) whose rectangle is closest to a point. */
function nearestSquare(x: number, y: number): number | null {
    let best: number | null = null;
    let bestDist = Infinity;
    for (const [fid, el] of boardElements()) {
        const r = el.getBoundingClientRect();
        const dx = Math.max(r.left - x, 0, x - r.right);
        const dy = Math.max(r.top - y, 0, y - r.bottom);
        const d = dx * dx + dy * dy;
        if (d < bestDist) {
            bestDist = d;
            best = fid;
        }
    }
    return bestDist <= 40 * 40 ? best : null;
}
