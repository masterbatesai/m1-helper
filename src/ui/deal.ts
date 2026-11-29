import type { ContractEntry, GameModel } from '../game/model';
import { nickOf } from './contract';
import { esc, money } from './format';
import { playerCard, playerColor } from './page';

const CSS = /* css */ `
:host { all: initial; }
* { box-sizing: border-box; }
.wrap {
  position: fixed; z-index: 60; display: flex; flex-direction: column;
  background: #1f1f1f; border-radius: 14px; box-shadow: 0 14px 40px rgba(0,0,0,.55);
  font: 14px/1.3 InterVariable, Inter, ui-sans-serif, system-ui, sans-serif; color: #e7e7e7;
  font-variant-numeric: tabular-nums; overflow: hidden;
  animation: pop .18s ease-out;
}
@keyframes pop { from { opacity: 0; transform: scale(.97); } }
.head { display: grid; grid-template-columns: 1fr 1fr auto; gap: 12px; padding: 12px 14px 8px; }
.who { display: flex; align-items: center; gap: 10px; min-width: 0; }
.ava { width: 34px; height: 34px; border-radius: 50%; flex: none; background: var(--c) center / cover no-repeat; box-shadow: 0 0 0 2px var(--c); }
.name { font-weight: 700; font-size: 16px; color: var(--c); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.role { font-size: 12.5px; color: #9a9a9a; }
.x { all: unset; cursor: pointer; width: 30px; height: 30px; border-radius: 8px; display: grid; place-items: center; background: #2c2c2c; color: #bbb; font-size: 18px; align-self: start; }
.x:hover { background: #3a3a3a; color: #fff; }
.sides { display: grid; grid-template-columns: 1fr 1px 1fr; flex: 1; min-height: 0; padding: 4px 14px; }
.sep { background: #2f2f2f; margin: 4px 0; }
.side { display: flex; flex-wrap: wrap; align-content: flex-start; gap: 10px 14px; padding: 6px 8px; overflow: auto; }
.item { display: flex; align-items: center; gap: 8px; min-width: 0; }
.cash { width: 40px; height: 26px; border-radius: 6px; background: #4ade80; color: #14532d; display: grid; place-items: center; font-weight: 800; font-size: 14px; flex: none; }
/* Logo straight on the dark window (no white tile). A soft light glow keeps
   black logos (Adidas, Puma, Mercedes…) readable on the dark background. */
.img { width: 46px; height: 30px; flex: none; background: transparent center / contain no-repeat;
  filter: drop-shadow(0 0 1.5px rgba(255,255,255,.9)); }
.t { font-size: 13px; font-weight: 600; line-height: 1.15; }
.s { font-size: 11.5px; color: #9a9a9a; }
.mort { color: #f87171; }
.hidden { color: #9a9a9a; padding: 12px; text-align: center; grid-column: 1 / -1; }
.foot { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; padding: 10px 14px 12px; border-top: 1px solid #2a2a2a; }
.foot b { font-size: 20px; font-weight: 600; text-align: center; }
.foot span { color: #9a9a9a; font-size: 14px; padding: 0 12px; }
.verdict { text-align: center; font-size: 12.5px; color: #a3a3a3; padding: 0 14px 10px; }
.res { position: absolute; inset: 0; display: grid; place-items: center; background: rgba(20,20,20,.55); font-size: 26px; font-weight: 800; letter-spacing: .5px; }
.res.ok { color: #4ade80; } .res.no { color: #f87171; }
`;

/**
 * The deal on the table, shown in the middle of the board like the site's own
 * contract window — the way the original extension let you watch other players' deals.
 */
export class DealOverlay {
    private host: HTMLElement;
    private root: ShadowRoot;
    private shown: ContractEntry | null = null;
    private dismissed = new WeakSet<ContractEntry>();
    private resultTimer = 0;

    constructor(private getModel: () => GameModel) {
        this.host = document.createElement('m1h-deal');
        this.root = this.host.attachShadow({ mode: 'open' });
        this.root.innerHTML = `<style>${CSS}</style><div class="wrap" style="display:none"></div>`;
        document.documentElement.appendChild(this.host);
        this.root.addEventListener('click', e => {
            if ((e.target as HTMLElement).closest('.x') && this.shown) {
                this.dismissed.add(this.shown);
                this.hide();
            }
        });
        window.addEventListener('resize', () => this.place());
    }

    private get wrap(): HTMLElement {
        return this.root.querySelector('.wrap')!;
    }

    /** The board centre (chat area) the window covers; null if the beta changed its markup. */
    private center(): DOMRect | null {
        const el = document.querySelector('m1-table .table-board-center');
        const r = el?.getBoundingClientRect();
        return r && r.width > 200 && r.height > 150 ? r : null;
    }

    private place() {
        const r = this.center();
        if (!r) return;
        Object.assign(this.wrap.style, {
            left: `${r.left}px`,
            top: `${r.top}px`,
            width: `${r.width}px`,
            height: `${Math.min(r.height, Math.max(260, r.height * 0.68))}px`,
        });
    }

    /** Returns false when it can't show (no board centre); the docked card is the fallback then. */
    render(): boolean {
        if (!this.center()) {
            this.hide();
            return false;
        }
        const m = this.getModel();
        const pending = m.pendingContract();
        if (pending && !this.dismissed.has(pending)) {
            clearTimeout(this.resultTimer);
            this.resultTimer = 0;
            this.shown = pending;
            this.draw(m, pending);
            return true;
        }
        // The deal we were showing just got answered: flash the result, then close.
        if (this.shown && this.shown.result !== 'pending' && !this.resultTimer && !this.dismissed.has(this.shown)) {
            this.draw(m, this.shown);
            this.resultTimer = window.setTimeout(() => {
                this.resultTimer = 0;
                this.shown = null;
                this.hide();
            }, 2500);
            return true;
        }
        if (!this.resultTimer) this.hide();
        return true;
    }

    private hide() {
        this.wrap.style.display = 'none';
    }

    private draw(m: GameModel, c: ContractEntry) {
        this.place();
        const d = c.details;
        const eco = m.economy!;
        const person = (uid: number, role: string) => {
            const seat = m.seatOf(uid);
            const ava = avatarOf(seat);
            return `<div class="who" style="--c:${playerColor(seat)}">
                <div class="ava" ${ava ? `style="background-image:${cssUrl(ava)}"` : ''}></div>
                <div style="min-width:0"><div class="name">${esc(nickOf(m, uid))}</div><div class="role">${role}</div></div>
              </div>`;
        };
        const side = (fields: number[], cash: number) => {
            const items = [`<div class="item"><div class="cash">$</div><div><div class="t">${money(cash)}</div><div class="s">Наличные</div></div></div>`];
            for (const f of fields) {
                const cfg = m.config!.fields[f];
                const st = m.status?.fields[String(f)];
                const lvl = st?.level ? ` · ${'★'.repeat(Math.min(st.level, 5))}` : '';
                items.push(`<div class="item">
                    <div class="img" style="background-image:${cssUrl(cfg?.image ?? '')}"></div>
                    <div style="min-width:0"><div class="t">${esc(cfg?.title ?? `Поле ${f}`)}</div>
                    <div class="s">${money(eco.buyPrice(f))}${lvl}${st?.mortgaged ? ' · <span class="mort">в залоге</span>' : ''}</div></div>
                  </div>`);
            }
            return items.join('');
        };
        let body: string;
        let foot = '';
        let verdict = '';
        if (d) {
            const give = eco.fieldsValue(d.out_fields, m.status ?? undefined) + d.out_money;
            const take = eco.fieldsValue(d.in_fields, m.status ?? undefined) + d.in_money;
            body = `<div class="side">${side(d.out_fields, d.out_money)}</div><div class="sep"></div><div class="side">${side(d.in_fields, d.in_money)}</div>`;
            foot = `<div class="foot"><b>${money(give)}</b><span>Общая сумма</span><b>${money(take)}</b></div>`;
            const diff = take - give;
            if (diff !== 0) {
                const winner = diff > 0 ? d.from : d.to;
                verdict = `<div class="verdict">Выгоднее для <b style="color:${playerColor(m.seatOf(winner))}">${esc(nickOf(m, winner))}</b> на ${money(Math.abs(diff))} (по цене полей)</div>`;
            }
        } else {
            body = `<div class="hidden">Детали сделки скрыты — ищу их в истории игры…</div>`;
        }
        const res = c.result === 'accepted' ? '<div class="res ok">Сделка принята</div>'
            : c.result === 'declined' ? '<div class="res no">Сделка отклонена</div>' : '';
        this.wrap.innerHTML = `
          <div class="head">${person(c.from, 'предлагает')}${person(c.to, 'отдаёт')}<button class="x" title="Скрыть">×</button></div>
          <div class="sides">${body}</div>${foot}${verdict}${res}`;
        this.wrap.style.display = 'flex';
    }
}

/** A CSS url() value that is safe inside a style attribute. */
function cssUrl(url: string): string {
    if (!url) return 'none';
    return esc(`url("${url.replace(/["\\\n]/g, c => encodeURIComponent(c))}")`);
}

/** Avatar picture from the beta's player card, if it has one. */
function avatarOf(seat: number): string | null {
    const av = playerCard(seat)?.querySelector<HTMLElement>('.avatar');
    if (!av) return null;
    const img = av.querySelector('img')?.src;
    if (img) return img;
    const bg = getComputedStyle(av).backgroundImage;
    const m = /url\(["']?(.*?)["']?\)/.exec(bg);
    return m ? m[1] : null;
}
