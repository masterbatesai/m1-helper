// Isolated-world content script: relays requests from the page script to the
// background worker, for things the page can't fetch itself (CORS).
declare const browser: typeof chrome | undefined;
const api: typeof chrome = typeof browser !== 'undefined' ? browser : chrome;

const BRIDGE_IN = 'm1h:bridge->page';
const BRIDGE_OUT = 'm1h:page->bridge';

function validate(d: Record<string, unknown>): Record<string, unknown> | null {
    if (d.type === 'demo') {
        if (!/^\d{1,4}$/.test(String(d.gs)) || !/^[A-Za-z0-9_-]{4,64}$/.test(String(d.game))) return null;
        return { type: 'demo', gs: String(d.gs), game: String(d.game) };
    }
    if (d.type === 'users') {
        const ids = Array.isArray(d.ids) ? d.ids.filter(x => Number.isInteger(x) && (x as number) > 0).slice(0, 20) : [];
        return ids.length ? { type: 'users', ids } : null;
    }
    return null;
}

window.addEventListener('message', async e => {
    if (e.source !== window || e.data?.channel !== BRIDGE_OUT) return;
    const msg = validate(e.data);
    if (!msg) return;
    let reply: { ok: boolean; text?: string; error?: string };
    try {
        reply = await api.runtime.sendMessage(msg);
    } catch (err) {
        reply = { ok: false, error: String(err) };
    }
    window.postMessage({ channel: BRIDGE_IN, id: e.data.id, ...reply }, location.origin);
});

export {};
