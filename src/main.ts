// Runs in the page (MAIN world) at document_start on new.monopoly-one.com tables.
import { Controller } from './controller';
import { installSocketTap } from './tap';
import { mountUi } from './ui/app';
import { parseUsers, USERS_URL, usersBody, type UserInfo } from './users';

const BRIDGE_IN = 'm1h:bridge->page';
const BRIDGE_OUT = 'm1h:page->bridge';

let reqSeq = 0;
const pending = new Map<number, { resolve: (t: string) => void; reject: (e: Error) => void }>();

window.addEventListener('message', e => {
    if (e.source !== window || e.data?.channel !== BRIDGE_IN) return;
    const req = pending.get(e.data.id);
    if (!req) return;
    pending.delete(e.data.id);
    e.data.ok ? req.resolve(e.data.text) : req.reject(new Error(e.data.error || 'request failed'));
});

const demoUrl = (gs: string, game: string) => `https://demos.monopoly-one.com/dl/${gs}/${game}.mid?_=${Date.now()}`;

/**
 * demos.monopoly-one.com sits behind Cloudflare and answers 403 without the
 * browser's cookies, but allows credentialed CORS from new.monopoly-one.com.
 * So fetch directly from the page; fall back to the extension background.
 */
async function requestDemo(gs: string, game: string): Promise<string> {
    try {
        const r = await fetch(demoUrl(gs, game), { credentials: 'include', cache: 'no-store' });
        if (r.ok) return await r.text();
        console.warn('[M1 Helper] demo request answered', r.status, '— trying the extension background');
    } catch (err) {
        console.warn('[M1 Helper] direct demo request failed — trying the extension background', err);
    }
    return requestDemoViaBridge(gs, game);
}

function viaBridge(type: string, payload: Record<string, unknown>): Promise<string> {
    return new Promise((resolve, reject) => {
        const id = ++reqSeq;
        pending.set(id, { resolve, reject });
        window.postMessage({ channel: BRIDGE_OUT, id, type, ...payload }, location.origin);
        setTimeout(() => {
            if (pending.delete(id)) reject(new Error(`${type} request timed out`));
        }, 30000);
    });
}

function requestDemoViaBridge(gs: string, game: string): Promise<string> {
    return viaBridge('demo', { gs, game });
}

/** Player profiles from the old site's API: straight from the page if CORS allows, else via the background. */
async function requestUsers(ids: number[]): Promise<UserInfo[]> {
    try {
        const r = await fetch(USERS_URL, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: usersBody(ids),
        });
        if (r.ok) return parseUsers(await r.json());
    } catch {
        // cross-origin call not allowed from the page — use the extension background
    }
    return parseUsers(JSON.parse(await viaBridge('users', { ids })));
}

const ctl = new Controller(requestDemo, requestUsers);
installSocketTap(p => ctl.live(p));

mountUi(ctl);

console.info('[M1 Helper] beta support loaded');
