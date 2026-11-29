import type { Controller } from '../controller';
import { chanceInfo, chanceText, formatRange, type Mood } from '../game/chance';
import { nextRoundRule, roundRule, type RoundRule } from '../game/economy';
import type { GameModel } from '../game/model';
import { loadSettings, saveSettings, type Settings, type Tab } from '../settings';
import type { StatusPlayer } from '../types';
import { PANEL_CSS } from './css';
import { LOGO_SVG } from './logo';
import { contractBody, nickTag, resultChip } from './contract';
import { cls, duration, esc, money, plural, signed } from './format';
import { playerColor, seatNick } from './page';

const TABS: Array<[Tab, string]> = [
    ['players', 'Игроки'],
    ['chance', 'Шанс'],
    ['contracts', 'Сделки'],
    ['fields', 'Поля'],
];

const HISTORY_TITLE = {
    waiting: 'Ожидание игры',
    loading: 'Загрузка истории игры…',
    complete: 'Статистика с начала игры',
    partial: 'История игры недоступна — статистика с момента открытия',
};

export class Panel {
    settings: Settings = loadSettings();
    private host: HTMLElement;
    private root: ShadowRoot;
    private panel!: HTMLElement;
    private body!: HTMLElement;
    private meta!: HTMLElement;
    private onSettings: () => void;

    constructor(private ctl: Controller, onSettings: () => void) {
        this.onSettings = onSettings;
        this.host = document.createElement('m1h-panel');
        this.root = this.host.attachShadow({ mode: 'open' });
        this.root.innerHTML = `<style>${PANEL_CSS}</style><div class="panel"></div>`;
        this.panel = this.root.querySelector('.panel')!;
        document.documentElement.appendChild(this.host);
        this.build();
        this.place();
        setInterval(() => this.renderMeta(), 1000);
    }

    private get model(): GameModel {
        return this.ctl.model;
    }

    private build() {
        this.panel.innerHTML = `
          <div class="head" part="head">
            <span class="dot"></span>
            <span class="logo">${LOGO_SVG}M1 Helper</span>
            <span class="meta"></span>
            <button class="icon-btn" data-act="view"></button>
            <button class="icon-btn" data-act="collapse" title="Свернуть"></button>
            <button class="icon-btn" data-act="close" title="Закрыть (карточки M1 Helper остаются рядом с доской)">×</button>
          </div>
          <div class="tabs"></div>
          <div class="body"></div>
          <div class="foot"></div>`;
        this.body = this.panel.querySelector('.body')!;
        this.meta = this.panel.querySelector('.meta')!;
        this.panel.addEventListener('click', e => this.onClick(e));
        this.panel.addEventListener('change', e => this.onChangeInput(e));
        this.enableDrag(this.panel.querySelector('.head')!);
        this.enableResize();
    }

    /** The panel can be resized from its bottom-right corner; the width is remembered. */
    private enableResize() {
        // Pin the left edge before a resize starts so the corner handle grows the panel rightwards.
        this.panel.addEventListener('pointerdown', () => {
            if (this.panel.style.right) {
                const r = this.panel.getBoundingClientRect();
                Object.assign(this.panel.style, { left: `${r.left}px`, top: `${r.top}px`, right: '' });
            }
        });
        let timer = 0;
        new ResizeObserver(() => {
            if (this.settings.collapsed) return;
            clearTimeout(timer);
            timer = window.setTimeout(() => {
                const w = Math.round(this.panel.getBoundingClientRect().width);
                const key = this.settings.view === 'all' ? 'widthAll' : 'width';
                if (w > 0 && w !== this.settings[key]) {
                    this.settings[key] = w;
                    this.save();
                }
            }, 300);
        }).observe(this.panel);
    }

    private place() {
        const s = this.settings;
        this.panel.classList.toggle('collapsed', s.collapsed);
        this.panel.classList.toggle('all', s.view === 'all');
        const width = s.view === 'all' ? s.widthAll : s.width;
        this.panel.style.width = width ? `${Math.min(width, window.innerWidth - 24)}px` : '';
        if (s.x !== null && s.y !== null) {
            const x = Math.min(Math.max(0, s.x), window.innerWidth - 120);
            const y = Math.min(Math.max(0, s.y), window.innerHeight - 40);
            Object.assign(this.panel.style, { left: `${x}px`, top: `${y}px`, right: '', bottom: '' });
        } else {
            Object.assign(this.panel.style, { right: '12px', top: '12px', left: '', bottom: '' });
        }
    }

    private save() {
        saveSettings(this.settings);
    }

    private enableDrag(handle: HTMLElement) {
        let start: { x: number; y: number; left: number; top: number } | null = null;
        handle.addEventListener('pointerdown', e => {
            if ((e.target as HTMLElement).closest('button')) return;
            const r = this.panel.getBoundingClientRect();
            start = { x: e.clientX, y: e.clientY, left: r.left, top: r.top };
            handle.setPointerCapture(e.pointerId);
        });
        handle.addEventListener('pointermove', e => {
            if (!start) return;
            const left = Math.min(Math.max(0, start.left + e.clientX - start.x), window.innerWidth - 80);
            const top = Math.min(Math.max(0, start.top + e.clientY - start.y), window.innerHeight - 36);
            Object.assign(this.panel.style, { left: `${left}px`, top: `${top}px`, right: '' });
        });
        const end = () => {
            if (!start) return;
            start = null;
            const r = this.panel.getBoundingClientRect();
            this.settings.x = Math.round(r.left);
            this.settings.y = Math.round(r.top);
            this.save();
        };
        handle.addEventListener('pointerup', end);
        handle.addEventListener('pointercancel', end);
        handle.addEventListener('dblclick', e => {
            if ((e.target as HTMLElement).closest('button')) return;
            this.settings.x = this.settings.y = null;
            this.save();
            this.place();
        });
    }

    private onClick(e: Event) {
        const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
        if (!el) return;
        const act = el.dataset.act;
        if (act === 'close') {
            this.settings.panelOpen = false;
            this.save();
            this.onSettings();
            return;
        } else if (act === 'collapse') {
            this.settings.collapsed = !this.settings.collapsed;
            this.place();
        } else if (act === 'view') {
            this.settings.view = this.settings.view === 'all' ? 'tabs' : 'all';
            this.place();
        } else if (act === 'section') {
            const id = el.dataset.sec as Tab;
            const closed = this.settings.closedSections;
            this.settings.closedSections = closed.includes(id) ? closed.filter(x => x !== id) : [...closed, id];
        } else if (act === 'tab') {
            this.settings.tab = el.dataset.tab as Tab;
            this.body.scrollTop = 0;
        } else if (act === 'player') {
            const uid = Number(el.dataset.uid);
            const list = this.settings.expanded;
            this.settings.expanded = list.includes(uid) ? list.filter(x => x !== uid) : [...list, uid];
        } else {
            return;
        }
        this.save();
        this.render();
    }

    private onChangeInput(e: Event) {
        const input = e.target as HTMLInputElement;
        const key = input.dataset.setting as 'cardBadges' | 'fieldBadges' | 'fieldMarks' | 'movePreview' | 'chancePreview' | 'docked' | undefined;
        if (!key) return;
        if (key === 'docked') this.settings.layout = input.checked ? 'docked' : 'panel';
        else this.settings[key] = input.checked;
        this.save();
        this.onSettings();
    }

    // ---------------------------------------------------------------- render

    render(): void {
        const m = this.model;
        const dot = this.panel.querySelector<HTMLElement>('.dot')!;
        dot.className = `dot ${this.ctl.history}`;
        dot.title = HISTORY_TITLE[this.ctl.history];
        this.panel.querySelector<HTMLElement>('[data-act=collapse]')!.textContent = this.settings.collapsed ? '+' : '–';
        const viewBtn = this.panel.querySelector<HTMLElement>('[data-act=view]')!;
        const all = this.settings.view === 'all';
        viewBtn.textContent = all ? '▤' : '▦';
        viewBtn.title = all ? 'Показать вкладками' : 'Показать все разделы сразу';
        this.renderMeta();

        const counts: Partial<Record<Tab, number>> = {
            chance: m.remainingChances().length,
            contracts: m.contracts.length,
        };
        this.panel.querySelector('.tabs')!.innerHTML = TABS.map(([id, label]) =>
            `<button class="tab ${this.settings.tab === id ? 'on' : ''}" data-act="tab" data-tab="${id}">${label}${counts[id] !== undefined ? `<span class="n">${counts[id]}</span>` : ''}</button>`,
        ).join('');

        const scroll = this.body.scrollTop;
        this.body.classList.toggle('all', all);
        if (!m.config || !m.status) {
            this.body.innerHTML = `<div class="empty">Ожидание данных игры…</div>`;
        } else if (all) {
            this.body.innerHTML = TABS.map(([id, label]) => {
                const closed = this.settings.closedSections.includes(id);
                const n = counts[id] !== undefined ? `<span class="n">${counts[id]}</span>` : '';
                return `
                  <section class="sec ${closed ? 'closed' : ''}">
                    <div class="sec-h" data-act="section" data-sec="${id}"><span class="chev">▾</span>${label}${n}</div>
                    ${closed ? '' : `<div class="sec-b">${this.renderSection(id, m)}</div>`}
                  </section>`;
            }).join('');
        } else {
            this.body.innerHTML = this.renderSection(this.settings.tab, m);
        }
        this.body.scrollTop = scroll;
        this.panel.querySelector('.foot')!.innerHTML = this.renderFoot(m);
    }

    /** Open the panel on a section (from the docked cards). */
    open(tab: Tab): void {
        this.settings.panelOpen = true;
        this.settings.collapsed = false;
        this.settings.tab = tab;
        this.save();
        this.place();
        this.setVisible(true);
        this.render();
        if (this.settings.view === 'all') {
            this.body.querySelector(`[data-sec=${tab}]`)?.scrollIntoView({ block: 'start' });
        }
    }

    setVisible(visible: boolean): void {
        this.host.style.display = visible ? '' : 'none';
    }

    /** The close button only makes sense when the docked cards are showing. */
    setClosable(closable: boolean): void {
        this.panel.querySelector<HTMLElement>('[data-act=close]')!.style.display = closable ? '' : 'none';
    }

    private renderSection(id: Tab, m: GameModel): string {
        switch (id) {
            case 'players': return this.renderPlayers(m);
            case 'chance': return this.renderChance(m);
            case 'contracts': return this.renderContracts(m);
            case 'fields': return this.renderFields(m);
        }
    }

    private renderMeta() {
        const m = this.model;
        if (!m.status) {
            this.meta.textContent = '';
            return;
        }
        const parts = [`раунд ${m.round}`];
        if (m.startTs && !m.gameOver) parts.push(duration(this.ctl.elapsed()));
        if (m.status.viewers) parts.push(`👁 ${m.status.viewers}`);
        this.meta.textContent = parts.join(' · ');
    }

    private nick(uid: number): string {
        const seat = this.model.seatOf(uid);
        return (seat >= 0 && seatNick(seat)) || `Игрок ${seat >= 0 ? seat + 1 : uid}`;
    }

    private nickTag(uid: number): string {
        const seat = this.model.seatOf(uid);
        return `<span class="who" style="color:${playerColor(seat)}">${esc(this.nick(uid))}</span>`;
    }

    private renderPlayers(m: GameModel): string {
        const status = m.status!;
        const eco = m.economy!;
        const rows = status.players.map((p, seat) => {
            const s = m.player(p.user_id);
            const liquid = eco.liquidValue(p.user_id, status);
            const property = eco.propertyValue(p.user_id, status);
            const out = p.status === -1;
            const open = this.settings.expanded.includes(p.user_id);
            const chips = this.playerChips(m, p);
            return `
              <div class="pl ${out ? 'out' : ''}" style="--c:${playerColor(seat)}" data-act="player" data-uid="${p.user_id}">
                <div class="pl-top">
                  <span class="pl-nick">${esc(this.nick(p.user_id))}</span>
                  <span class="pl-money">${money(p.money)}</span>
                </div>
                <div class="pl-sub">
                  <span title="Деньги + всё, что можно заложить и продать">всего ${money(p.money + liquid)}</span>
                  <span title="Круги по полю">${s.laps} ${plural(s.laps, ['круг', 'круга', 'кругов'])}</span>
                  <span class="${cls(s.profit)}" title="Доходы и аренда минус расходы и аренда">${signed(s.profit)}</span>
                </div>
                ${chips ? `<div class="pl-sub">${chips}</div>` : ''}
                ${open ? `
                <div class="grid">
                  <span class="k">Можно собрать (залог + филиалы)</span><span class="v">${money(liquid)}</span>
                  <span class="k">Имущество по цене</span><span class="v">${money(property)}</span>
                  <span class="k">Аренда получено</span><span class="v pos">${money(s.rentIn)}</span>
                  <span class="k">Аренда заплачено</span><span class="v neg">${money(s.rentOut)}</span>
                  <span class="k">Бонусы и шансы</span><span class="v pos">${money(s.income)}</span>
                  <span class="k">Налоги, штрафы, шансы</span><span class="v neg">${money(s.expenses)}</span>
                  ${s.incomeTax ? `<span class="k">— из них налог с аренды</span><span class="v muted">${money(s.incomeTax)}</span>` : ''}
                  <span class="k">Вложено (поля, филиалы, выкуп)</span><span class="v">${money(s.invested)}</span>
                  <span class="k">Выручено (залоги, продажа)</span><span class="v">${money(s.divested)}</span>
                  <span class="k">Сделки (деньги)</span><span class="v ${cls(s.tradeNet)}">${signed(s.tradeNet)}</span>
                  <span class="k">Шансов / дублей / тюрьма</span><span class="v">${s.chances} / ${s.doublesTotal} / ${s.jailVisits}</span>
                </div>` : ''}
              </div>`;
        });

        let teams = '';
        if (m.party) {
            const byTeam = new Map<number, StatusPlayer[]>();
            status.players.forEach(p => byTeam.set(p.team, [...(byTeam.get(p.team) ?? []), p]));
            teams = [...byTeam.entries()].map(([, pls]) => {
                const cash = pls.reduce((a, p) => a + p.money, 0);
                const free = pls.filter(p => p.status !== -1).reduce((a, p) => a + p.money + eco.freeFieldsWorth(p.user_id, status), 0);
                const names = pls.map(p => this.nickTag(p.user_id)).join(' + ');
                return `<div class="team" title="Свободные активы: сколько можно иметь на руках, если передать все деньги и поля одному из игроков (без снятия звёзд)"><span>${names}</span><span>${money(cash)} · свободно ${money(free)}</span></div>`;
            }).join('');
        }
        return rows.join('') + teams + `<div class="muted small" style="padding:2px 4px">Нажмите на игрока, чтобы раскрыть подробности.</div>`;
    }

    private playerChips(m: GameModel, p: StatusPlayer): string {
        const chips: string[] = [];
        const eff = m.effects.get(p.user_id);
        if (eff?.effect === 'skip') chips.push('<span class="chip yellow">⏭ пропуск хода</span>');
        if (eff?.effect === 'reverse') chips.push('<span class="chip yellow">↩ ход назад</span>');
        if (p.jailed) chips.push(`<span class="chip red">🔒 тюрьма, попытка ${Math.min(3, (p.unjailAttempts ?? 0) + 1)}/3</span>`);
        const doubles = m.doublesInRow(p.user_id);
        if (doubles > 0) chips.push(`<span class="chip">🎲 дубль ×${doubles}</span>`);
        const credit = creditText(p, m.round);
        if (credit) chips.push(credit);
        return chips.join('');
    }

    private renderChance(m: GameModel): string {
        const cards = m.config!.chance_cards ?? [];
        if (!cards.length) return `<div class="empty">В этом режиме нет карточек «Шанс».</div>`;
        const remaining = m.remainingChances();
        const moods: Record<Mood, number> = { good: 0, bad: 0, neutral: 0 };
        remaining.forEach(({ card }) => moods[chanceInfo(card.type).mood]++);
        const total = remaining.length || 1;
        const pct = (n: number) => Math.round((n / total) * 100);

        let last = '';
        if (m.lastChance) {
            const lc = m.lastChance;
            const info = chanceInfo(lc.card.type);
            last = `
              <div class="last">
                <div class="t">Последний шанс · раунд ${lc.round}</div>
                <div><span class="mood ${info.mood}" style="display:inline-block;margin-right:6px"></span>${esc(chanceText(lc.card, this.nick(lc.userId), lc.money))}</div>
              </div>`;
        }

        // Group identical cards (same type and range) so the list stays short.
        const groups = new Map<string, { label: string; range: string; mood: Mood; left: number; all: number }>();
        cards.forEach((card, id) => {
            const info = chanceInfo(card.type);
            const range = formatRange(card);
            const key = `${card.type}|${range}`;
            const g = groups.get(key) ?? { label: info.label, range, mood: info.mood, left: 0, all: 0 };
            g.all++;
            if (!m.chanceOut[id]) g.left++;
            groups.set(key, g);
        });
        const order: Record<Mood, number> = { good: 0, neutral: 1, bad: 2 };
        const list = [...groups.values()]
            .sort((a, b) => order[a.mood] - order[b.mood] || b.left - a.left)
            .map(g => `
              <div class="card ${g.left === 0 ? 'out' : ''}">
                <span class="mood ${g.mood}"></span>
                <span class="lbl">${esc(g.label)}${g.range ? ` <span class="muted">${esc(g.range)}</span>` : ''}</span>
                <span class="cnt">${g.left}/${g.all}</span>
              </div>`).join('');

        return `${last}
          <div><b>${remaining.length}</b> <span class="muted">из ${cards.length} карточек в колоде${m.chanceCycles ? ` · колода перемешана ${m.chanceCycles} раз` : ''}</span></div>
          <div class="bar">
            <i class="g" style="width:${pct(moods.good)}%"></i><i class="n" style="width:${pct(moods.neutral)}%"></i><i class="b" style="width:${pct(moods.bad)}%"></i>
          </div>
          <div class="legend">
            <span class="pos">хорошие ${pct(moods.good)}%</span>
            <span>нейтральные ${pct(moods.neutral)}%</span>
            <span class="neg">плохие ${pct(moods.bad)}%</span>
          </div>
          ${list}`;
    }

    private renderContracts(m: GameModel): string {
        if (!m.contracts.length) return `<div class="empty">Сделок пока не было.</div>`;
        return [...m.contracts].reverse().map(c => `
              <div class="ct ${c.result === 'pending' ? 'live' : ''}">
                <div class="ct-head"><span class="muted">Р${c.round}</span> ${nickTag(m, c.from)} <span class="muted">→</span> ${nickTag(m, c.to)} ${resultChip(c)}</div>
                ${contractBody(m, c)}
              </div>`).join('');
    }

    private renderFields(m: GameModel): string {
        const status = m.status!;
        const rows = [...m.fieldRent.entries()].sort((a, b) => b[1] - a[1]).map(([fid, sum]) => {
            const owner = status.fields[String(fid)]?.owner;
            const seat = owner !== undefined ? m.seatOf(owner) : -1;
            const title = m.config!.fields[fid]?.title ?? `Поле ${fid}`;
            return `<div class="fr" style="--c:${seat >= 0 ? playerColor(seat) : '#555'}"><span class="sw"></span><span class="nm">${esc(title)}</span><span class="val">${money(sum)}</span></div>`;
        }).join('');
        return `
          <div class="muted small" style="margin:0 4px 6px">Сколько аренды собрало каждое поле за игру (цвет — текущий владелец).</div>
          ${rows || '<div class="empty">Аренду ещё никто не платил.</div>'}
          <label class="toggle-row"><input type="checkbox" data-setting="fieldBadges" ${this.settings.fieldBadges ? 'checked' : ''}> Показывать собранную аренду на поле</label>
          <label class="toggle-row"><input type="checkbox" data-setting="movePreview" ${this.settings.movePreview ? 'checked' : ''}> Подсвечивать, куда встанет игрок после броска (М1, Автобус)</label>
          <label class="toggle-row"><input type="checkbox" data-setting="chancePreview" ${this.settings.chancePreview ? 'checked' : ''}> Показывать выпавший «Шанс» на клетке заранее</label>
          <label class="toggle-row"><input type="checkbox" data-setting="fieldMarks" ${this.settings.fieldMarks ? 'checked' : ''}> Переключатели-отметки на свободных полях</label>
          <label class="toggle-row"><input type="checkbox" data-setting="cardBadges" ${this.settings.cardBadges ? 'checked' : ''}> Статистика на карточках игроков и итоги команд</label>
          <label class="toggle-row"><input type="checkbox" data-setting="docked" ${this.settings.layout === 'docked' ? 'checked' : ''}> Карточки «Игра» и «Шанс» справа от доски</label>`;
    }

    private renderFoot(m: GameModel): string {
        if (!m.config) return HISTORY_TITLE[this.ctl.history];
        const now = roundRule(m.config, m.round);
        const next = nextRoundRule(m.config, m.round);
        let html = `Проход старта: <b>${ruleText(now)}</b>`;
        if (next) {
            const left = next.round - m.round;
            html += ` · с ${next.round} р. <b>${ruleText(next)}</b> <span class="muted">(через ${left} ${plural(left, ['раунд', 'раунда', 'раундов'])})</span>`;
        }
        if (this.ctl.history === 'partial') html += `<div class="warn small" style="margin-top:3px">${HISTORY_TITLE.partial}</div>`;
        return html;
    }
}

function ruleText(r: RoundRule): string {
    if (r.incomeTax) return `<span class="neg">налог с дохода ${Math.round(r.incomeTax * 100)}%</span>`;
    const cash = r.roundCash ?? 0;
    if (cash > 0) return `<span class="pos">+${money(cash)}</span>`;
    if (cash === 0) return '<span class="warn">$0</span>';
    return `<span class="neg">${money(cash)}</span>`;
}

function creditText(p: StatusPlayer, round: number): string {
    if (p.credit_toPay > 0) {
        const payRound = typeof p.credit_payRound === 'number' ? p.credit_payRound : null;
        const when = payRound ? ` в ${payRound} р. (через ${Math.max(0, payRound - round)})` : '';
        return `<span class="chip red">💳 вернуть ${money(p.credit_toPay)}${when}</span>`;
    }
    if (p.credit_nextTakeRound > round) {
        const left = p.credit_nextTakeRound - round;
        return `<span class="chip">💳 кредит через ${left} ${plural(left, ['раунд', 'раунда', 'раундов'])}</span>`;
    }
    if (p.can_use_credit) return '<span class="chip green">💳 кредит доступен</span>';
    return '';
}
