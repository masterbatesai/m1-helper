// Everything that knows about the beta table's DOM lives here, so a markup
// change on the site only needs fixing in one place.

const decoder = document.createElement('textarea');

/** The beta double-escapes some nicks (`&#34;`), so decode before showing them. */
export function decodeEntities(s: string): string {
    decoder.innerHTML = s;
    return decoder.value;
}

export function tableRoot(): Element | null {
    return document.querySelector('m1-table');
}

/** Player card for a seat (status.players index). */
export function playerCard(seat: number): HTMLElement | null {
    return document.querySelector<HTMLElement>(`m1-table .PlayerCard._index-${seat}`);
}

export function seatNick(seat: number): string | null {
    const text = playerCard(seat)?.querySelector('.nick')?.textContent?.trim();
    return text ? decodeEntities(text) : null;
}

/**
 * Board fields are rendered as `.field.side-S.side-index-I` (corners are
 * separate `.corner` elements), so field id = S * 10 + I + 1.
 */
export function fieldElements(): Map<number, HTMLElement> {
    const res = new Map<number, HTMLElement>();
    document.querySelectorAll<HTMLElement>('m1-table .field').forEach(el => {
        let side = -1;
        let idx = -1;
        el.classList.forEach(c => {
            const s = /^side-(\d)$/.exec(c);
            const i = /^side-index-(\d+)$/.exec(c);
            if (s) side = Number(s[1]);
            if (i) idx = Number(i[1]);
        });
        if (side >= 0 && idx >= 0) res.set(side * 10 + idx + 1, el);
    });
    return res;
}

/**
 * All 40 squares. Corners are `.corner.<name>`, but the name depends on the game
 * mode (the bottom-right one is `wormhole` or `jackpot`…), so they are matched by
 * position: top-left 0 (start), top-right 10, bottom-right 20, bottom-left 30.
 */
export function boardElements(): Map<number, HTMLElement> {
    const res = fieldElements();
    const board = document.querySelector('m1-table .board')?.getBoundingClientRect();
    if (!board) return res;
    const midX = board.left + board.width / 2;
    const midY = board.top + board.height / 2;
    // The corners themselves get m1h-* classes (e.g. m1h-land while highlighted), so only
    // skip the extension's own elements placed inside a square, never the squares.
    document.querySelectorAll<HTMLElement>('m1-table .board .corner').forEach(el => {
        if (el.closest('.m1h-land-tag, .m1h-chance-card, .m1h-mark, .m1h-field-rent')) return;
        const r = el.getBoundingClientRect();
        const top = r.top + r.height / 2 < midY;
        const left = r.left + r.width / 2 < midX;
        res.set(top ? (left ? 0 : 10) : left ? 30 : 20, el);
    });
    return res;
}

export function playerColor(seat: number): string {
    return `var(--color-player-${seat}, #888)`;
}

export function injectPageStyle(id: string, css: string): void {
    if (document.getElementById(id)) return;
    const style = document.createElement('style');
    style.id = id;
    style.textContent = css;
    (document.head ?? document.documentElement).appendChild(style);
}
