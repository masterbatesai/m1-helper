import type { Packet } from './types';

/**
 * Game server websocket frames look like `<kind><name><json>`:
 *   `1{"id":"…","idle_timeout":…}`  – init
 *   `4packet{…}`                    – a game packet
 * Returns the packet for `packet` messages, otherwise null.
 */
export function parseFrame(data: unknown): Packet | null {
    if (typeof data !== 'string') return null;
    const m = /^(\d+)([a-z_.]*)/.exec(data);
    if (!m || m[1] !== '4' || m[2] !== 'packet') return null;
    try {
        return JSON.parse(data.slice(m[0].length)) as Packet;
    } catch {
        return null;
    }
}

/** Demo files are newline-delimited JSON packets. */
export function parseDemo(text: string): Packet[] {
    const out: Packet[] = [];
    for (const line of text.split('\n')) {
        if (!line.trim()) continue;
        try {
            out.push(JSON.parse(line));
        } catch {
            // a partially written last line while the game is live — ignore
        }
    }
    return out;
}

const GS_HOST = /^gs(\d+)\.monopoly-one\.com$/;

export function isGameServerUrl(url: string): boolean {
    try {
        return GS_HOST.test(new URL(url).host);
    } catch {
        return false;
    }
}

/** `/table/#/22/d70vWLvjZlFTODwm` → { gs: "22", game: "d70vWLvjZlFTODwm" } */
export function gameFromLocation(loc: Location = location): { gs: string; game: string } | null {
    const m = /^#\/(\d+)\/([A-Za-z0-9_-]+)/.exec(loc.hash);
    return m ? { gs: m[1], game: m[2] } : null;
}
