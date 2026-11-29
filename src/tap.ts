import { isGameServerUrl, parseFrame } from './protocol';
import type { Packet } from './types';

/**
 * Observes the table's websocket to the game server without changing it.
 * Must run before the page's own scripts (MAIN world, document_start).
 */
export function installSocketTap(onPacket: (p: Packet) => void): void {
    const Native = window.WebSocket;
    if ((Native as unknown as { __m1h?: boolean }).__m1h) return;

    const Tapped = new Proxy(Native, {
        construct(target, args: ConstructorParameters<typeof WebSocket>) {
            const ws = Reflect.construct(target, args) as WebSocket;
            try {
                if (isGameServerUrl(String(args[0]))) {
                    ws.addEventListener('message', (e: MessageEvent) => {
                        const packet = parseFrame(e.data);
                        // Let the page handle the frame first; we only read it.
                        if (packet) setTimeout(() => onPacket(packet), 0);
                    });
                }
            } catch (err) {
                console.warn('[M1 Helper] socket tap failed', err);
            }
            return ws;
        },
        get(target, prop, receiver) {
            if (prop === '__m1h') return true;
            return Reflect.get(target, prop, receiver);
        },
    });
    window.WebSocket = Tapped;
}
