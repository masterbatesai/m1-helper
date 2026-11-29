export function esc(s: unknown): string {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export function money(n: number): string {
    const v = Math.round(n);
    return (v < 0 ? '−$' : '$') + Math.abs(v).toLocaleString('ru-RU');
}

export function signed(n: number): string {
    const v = Math.round(n);
    if (v === 0) return '$0';
    return (v > 0 ? '+' : '') + money(v);
}

export function cls(n: number): string {
    return n > 0 ? 'pos' : n < 0 ? 'neg' : '';
}

export function duration(ms: number): string {
    const s = Math.floor(ms / 1000);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    const mm = String(m).padStart(2, '0');
    const ss = String(sec).padStart(2, '0');
    return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Russian plural: plural(5, ['раунд', 'раунда', 'раундов']) */
export function plural(n: number, forms: [string, string, string]): string {
    const a = Math.abs(n) % 100;
    const b = a % 10;
    if (a > 10 && a < 20) return forms[2];
    if (b > 1 && b < 5) return forms[1];
    if (b === 1) return forms[0];
    return forms[2];
}
