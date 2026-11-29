// Fetches things the beta page can't get itself: game history (demo) files and
// player profiles from the old site's API.
import { USERS_URL, usersBody } from './users';

declare const browser: typeof chrome | undefined;
const api: typeof chrome = typeof browser !== 'undefined' ? browser : chrome;

async function handle(msg: { type?: string; gs?: string; game?: string; ids?: number[] }): Promise<string> {
    if (msg.type === 'demo') {
        const gs = String(msg.gs);
        const game = String(msg.game);
        if (!/^\d{1,4}$/.test(gs) || !/^[A-Za-z0-9_-]{4,64}$/.test(game)) throw new Error('bad game id');
        const r = await fetch(`https://demos.monopoly-one.com/dl/${gs}/${game}.mid?_=${Date.now()}`, { cache: 'no-store', credentials: 'include' });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.text();
    }
    if (msg.type === 'users') {
        const ids = (msg.ids ?? []).filter(x => Number.isInteger(x) && x > 0).slice(0, 20);
        if (!ids.length) throw new Error('no user ids');
        const r = await fetch(USERS_URL, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: usersBody(ids),
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.text();
    }
    throw new Error('unknown request');
}

api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!sender.url?.startsWith('https://new.monopoly-one.com/')) return false;
    if (msg?.type !== 'demo' && msg?.type !== 'users') return false;
    handle(msg)
        .then(text => sendResponse({ ok: true, text }))
        .catch(err => sendResponse({ ok: false, error: String(err) }));
    return true; // async response
});
