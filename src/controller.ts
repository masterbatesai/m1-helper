import { GameModel } from './game/model';
import { gameFromLocation, parseDemo } from './protocol';
import type { Packet } from './types';
import type { UserInfo } from './users';

export type HistoryState = 'waiting' | 'loading' | 'complete' | 'partial';

export type DemoLoader = (gs: string, game: string) => Promise<string>;
export type UsersLoader = (ids: number[]) => Promise<UserInfo[]>;

/**
 * Owns the GameModel. Live packets come from the socket tap; on every setup
 * packet the full history is rebuilt from the demo file so stats are exact
 * even when the table was opened mid-game or the socket reconnected.
 */
export class Controller {
    model = new GameModel();
    history: HistoryState = 'waiting';
    /** Local clock minus server clock, to tick the game timer between packets. */
    clockOffset = 0;

    private gameKey = '';
    private buffer: Packet[] = [];
    private listeners = new Set<() => void>();
    private loadSeq = 0;

    /** Profiles by user id (gender, MFP bans, games), loaded once per player. */
    users = new Map<number, UserInfo>();
    private usersRequested = new Set<number>();

    constructor(private loadDemo: DemoLoader, private loadUsers?: UsersLoader) {}

    private requestProfiles() {
        if (!this.loadUsers) return;
        const ids = this.model.seats().filter(id => !this.usersRequested.has(id));
        if (!ids.length) return;
        ids.forEach(id => this.usersRequested.add(id));
        this.loadUsers(ids)
            .then(list => {
                list.forEach(u => this.users.set(u.user_id, u));
                this.emit();
            })
            .catch(err => {
                console.warn('[M1 Helper] could not load player profiles', err);
                // try again in a minute, not on every packet
                setTimeout(() => ids.forEach(id => this.usersRequested.delete(id)), 60000);
            });
    }

    onChange(fn: () => void): () => void {
        this.listeners.add(fn);
        return () => this.listeners.delete(fn);
    }

    private emit() {
        this.requestProfiles();
        for (const fn of this.listeners) {
            try {
                fn();
            } catch (err) {
                console.error('[M1 Helper] render failed', err);
            }
        }
    }

    live(p: Packet): void {
        if (p.time?.ts_now) this.clockOffset = Date.now() - p.time.ts_now;

        if (p.config) {
            const where = gameFromLocation();
            const key = where ? `${where.gs}/${where.game}` : '';
            if (key !== this.gameKey) {
                this.gameKey = key;
                this.model = new GameModel();
                this.buffer = [];
            }
            this.model.setup(p);
            if (where) void this.loadHistory(where.gs, where.game);
            else this.history = 'partial';
            this.emit();
            return;
        }

        if (this.history === 'loading') {
            this.buffer.push(p);
            // Keep the visible status fresh while history loads.
            if (p.status) this.model.setup({ status: p.status, time: p.time });
        } else {
            this.model.live = true;
            this.model.process(p);
            this.fillHiddenContracts();
        }
        this.emit();
    }

    /**
     * The live feed hides what's in a deal from anyone who isn't part of it,
     * but the demo file has it (status.current_move.contract), so look it up
     * there — the same trick the original extension used. The demo may lag a
     * little behind the live game, so retry a few times.
     */
    private contractTimer = 0;
    private fillHiddenContracts(attempt = 0): void {
        const missing = this.model.contracts.filter(c => !c.details && typeof c.packetId === 'number');
        const where = gameFromLocation();
        if (!missing.length || !where || this.contractTimer) return;
        this.contractTimer = window.setTimeout(async () => {
            this.contractTimer = 0;
            let found = false;
            try {
                const text = await this.loadDemo(where.gs, where.game);
                const ids = new Set(missing.map(c => c.packetId));
                for (const line of parseDemo(text)) {
                    if (typeof line.id !== 'number' || !ids.has(line.id)) continue;
                    const contract = line.status?.current_move?.contract;
                    if (contract && this.model.fillContract(line.id, contract)) found = true;
                }
            } catch (err) {
                console.warn('[M1 Helper] could not look up hidden contract details', err);
            }
            if (found) this.emit();
            const still = this.model.contracts.some(c => !c.details && typeof c.packetId === 'number');
            if (still && attempt < 4) this.fillHiddenContracts(attempt + 1);
        }, attempt === 0 ? 300 : 1500);
    }

    private async loadHistory(gs: string, game: string, attempt = 0): Promise<void> {
        const seq = ++this.loadSeq;
        this.history = 'loading';
        try {
            const text = await this.loadDemo(gs, game);
            if (seq !== this.loadSeq) return; // superseded by a newer load
            const lines = parseDemo(text);
            const m = new GameModel();
            for (const line of lines) {
                if (line.config) m.setup(line);
                m.process(line);
            }
            const firstBuffered = this.buffer.find(b => typeof b.id === 'number');
            const gap = firstBuffered && typeof firstBuffered.id === 'number' && firstBuffered.id > m.lastId + 1;
            if (gap && attempt < 3) {
                // The demo file lags slightly behind the live game; try again.
                setTimeout(() => void this.loadHistory(gs, game, attempt + 1), 1500);
                return;
            }
            m.live = true;
            for (const b of this.buffer) m.process(b);
            this.buffer = [];
            this.model = m;
            this.history = gap ? 'partial' : 'complete';
        } catch (err) {
            if (seq !== this.loadSeq) return;
            console.warn('[M1 Helper] could not load game history, stats will start from now', err);
            for (const b of this.buffer) this.model.process(b);
            this.buffer = [];
            this.history = 'partial';
        }
        this.emit();
    }

    /** Milliseconds since the game started, ticking locally between packets. */
    elapsed(): number {
        const start = this.model.startTs;
        if (!start) return 0;
        return Math.max(0, Date.now() - this.clockOffset - start);
    }
}
