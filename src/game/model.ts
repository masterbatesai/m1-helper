import type { ChanceCard, Contract, GameConfig, GameEvent, GameFlags, GameStatus, Packet } from '../types';
import { Economy, roundRule } from './economy';

/** Running money totals for one player, rebuilt from the full game history. */
export class PlayerStats {
    laps = 0;
    /** Start bonuses, positive chance cards, birthdays, insurance returns. */
    income = 0;
    /** Taxes, fines, negative chance cards, jail fees, wormhole fees, credit interest. */
    expenses = 0;
    rentIn = 0;
    rentOut = 0;
    /** Money spent on buying fields, auctions, branches and unmortgaging. */
    invested = 0;
    /** Money raised from mortgages and selling branches. */
    divested = 0;
    /** Money received minus money given in accepted contracts. */
    tradeNet = 0;
    rentPayments = 0;
    /** Part of `expenses`: income tax withheld from received rent. */
    incomeTax = 0;
    chances = 0;
    doublesTotal = 0;
    jailVisits = 0;

    get profit(): number {
        return this.income + this.rentIn - this.expenses - this.rentOut;
    }
}

export type ContractResult = 'pending' | 'accepted' | 'declined';

export interface ContractEntry {
    packetId?: number;
    round: number;
    time?: number;
    from: number;
    to: number;
    details?: Contract;
    result: ContractResult;
}

export interface LastChance {
    card: ChanceCard;
    chanceId: number;
    userId: number;
    money?: number;
    round: number;
}

export type Effect = 'skip' | 'reverse';

/** A Chance card just drawn live, to reveal on the Chance field (like the original extension). */
export interface ChanceReveal {
    fieldId: number;
    userId: number;
    type: string;
    /** Money won (+) or lost (−) when the card is about money. */
    money?: number;
    at: number;
    /** Set by the UI once the token has reached the Chance field. */
    landed?: boolean;
}

/** Where the player who just rolled will end up (port of the original extension's ShowFieldMove). */
export interface MovePreview {
    userId: number;
    /** move = plain roll, bus = «Автобус» choices, m1 = landing + «М1» jump. */
    kind: 'move' | 'bus' | 'm1';
    /** Candidate fields; for m1: [landing, jump target]; for bus: d1, d2, d1+d2. */
    fields: number[];
    /** Step counts for bus choices, aligned with `fields`. */
    steps?: number[];
    /** Per-field labels shown on the board (e.g. step counts, «M1», «M1?»). */
    labels?: string[];
    /** Local time it was computed, for expiry. */
    at: number;
    /** Set by the UI once the token has come to rest on one of `fields`. */
    landed?: boolean;
    /** What to highlight after landing (e.g. where a Chance card teleports the piece). */
    next?: { fields: number[]; labels: string[] };
    /** Where the piece will finally rest, once known (e.g. after the «М1» jump was made). */
    restOn?: number[];
}

const INCOME_EVENTS = new Set(['startBypass', 'start_bonus', 'insuranceReturn', 'jackpot_win', 'jackpot_superprize_win', 'russianRoulette_alive', 'cash_plus']);
const EXPENSE_EVENTS = new Set(['startBypassFeePaid', 'feePaid', 'jackpot_lose', 'jackpot_superprize_funded', 'jackpot_paid', 'russianRoulette_process', 'unjailedByFee']);
// Note: `payForUnjail` only announces the fee; the money moves with `unjailedByFee`.
const LAP_EVENTS = new Set(['startBypass', 'startBypassFeePaid']);

function amount(e: GameEvent): number {
    return Number(e.money ?? e.sum ?? 0) || 0;
}

export class GameModel {
    config: GameConfig | null = null;
    flags: GameFlags = {};
    status: GameStatus | null = null;
    economy: Economy | null = null;
    startTs = 0;
    nowTs = 0;

    stats = new Map<number, PlayerStats>();
    /** chanceOut[i] = card i has been drawn since the last reshuffle. */
    chanceOut: boolean[] = [];
    chanceCycles = 0;
    lastChance: LastChance | null = null;
    contracts: ContractEntry[] = [];
    /** field id → total rent collected on it. */
    fieldRent = new Map<number, number>();
    /** user id → effect and the round it was applied in. */
    effects = new Map<number, { effect: Effect; round: number }>();
    gameOver = false;
    lastId = -1;
    /** Only live packets produce move previews (not history replay). */
    live = false;
    movePreview: MovePreview | null = null;
    chanceReveal: ChanceReveal | null = null;
    /**
     * Doubles in a row in the current turn, counted from the rolls themselves:
     * the server's `doublesRolledAsCombo` stays stale after a non-double roll.
     */
    private doubleCombo = new Map<number, number>();
    private lastReverse = false;
    packets = 0;

    private openCredit = new Map<number, number>();
    private lastDices = new Map<number, number[]>();

    get party(): boolean {
        return !!this.flags.game_2x2;
    }

    get round(): number {
        return this.status?.round ?? 0;
    }

    player(userId: number): PlayerStats {
        let s = this.stats.get(userId);
        if (!s) {
            s = new PlayerStats();
            this.stats.set(userId, s);
        }
        return s;
    }

    /** Apply a packet carrying `config` (game setup / reconnect / first demo line). */
    setup(p: Packet): void {
        if (p.config) {
            const fresh = !this.config;
            this.config = p.config;
            this.economy = new Economy(p.config);
            if (fresh || this.chanceOut.length !== (p.config.chance_cards?.length ?? 0)) {
                this.chanceOut = (p.config.chance_cards ?? []).map(() => false);
            }
        }
        if (p.flags) this.flags = p.flags;
        if (p.status) this.setStatus(p.status);
        if (p.time) {
            this.startTs = p.time.ts_start ?? this.startTs;
            this.nowTs = p.time.ts_now;
        }
    }

    /** Apply a regular packet. Returns false for packets already seen. */
    process(p: Packet): boolean {
        if (typeof p.id === 'number') {
            if (p.id <= this.lastId) return false;
            this.lastId = p.id;
        }
        if (p.config) this.setup({ config: p.config, flags: p.flags });
        this.packets++;
        const round = p.status?.round ?? this.round;
        let doubleSpent = false;
        for (const e of p.events ?? []) {
            if (e.type === 'double_spended') doubleSpent = true;
            try {
                this.handleEvent(e, p, this.eventRound(p, e.user_id, round), doubleSpent);
            } catch (err) {
                console.warn('[M1 Helper] failed to handle event', e, err);
            }
        }
        if (p.status) this.setStatus(p.status);
        if (p.time) {
            this.nowTs = p.time.ts_now;
            if (p.time.ts_start) this.startTs = p.time.ts_start;
        }
        this.expireEffects();
        return true;
    }

    /**
     * The server bumps `status.round` as soon as the last seated player ends
     * their turn, so events by that player still belong to the previous round.
     * (Same rule as the original extension's GameState.getCurrentRound.)
     */
    private eventRound(p: Packet, userId: number | undefined, round: number): number {
        const st = p.status;
        if (!st || userId === undefined) return round;
        const left = st.players.filter(x => x.status !== -1);
        const last = left.length > 0 && left[left.length - 1].user_id === userId;
        return last && st.action_player !== userId ? round - 1 : round;
    }

    private setStatus(s: GameStatus) {
        this.status = s;
        for (const pl of s.players) this.player(pl.user_id);
    }

    private handleEvent(e: GameEvent, p: Packet, round: number, doubleSpent: boolean) {
        const uid = e.user_id;
        const pl = uid !== undefined ? this.player(uid) : null;
        const eco = this.economy;

        if (pl && INCOME_EVENTS.has(e.type)) pl.income += amount(e);
        if (pl && EXPENSE_EVENTS.has(e.type)) pl.expenses += amount(e);
        if (pl && LAP_EVENTS.has(e.type)) pl.laps++;

        switch (e.type) {
            case 'rollDices':
                this.lastReverse = !!e.move_reverse;
                if (this.live && uid !== undefined) this.movePreview = this.previewMove(e, p);
                if (uid !== undefined) {
                    // Another player rolling means the turn moved on: their streaks are over.
                    for (const other of [...this.doubleCombo.keys()]) if (other !== uid) this.doubleCombo.delete(other);
                    const jailed = this.status?.players.find(x => x.user_id === uid)?.jailed;
                    if (isDouble(e.dices) && !jailed) this.doubleCombo.set(uid, (this.doubleCombo.get(uid) ?? 0) + 1);
                    else this.doubleCombo.delete(uid);
                }
                if (pl && uid !== undefined) {
                    if (e.dices) this.lastDices.set(uid, e.dices);
                    if (isDouble(e.dices)) pl.doublesTotal++;
                    const eff = this.effects.get(uid);
                    if (eff?.effect === 'reverse' && e.move_reverse) this.effects.delete(uid);
                    if (eff?.effect === 'skip' && round > eff.round) this.effects.delete(uid);
                }
                break;
            case 'chooseBusStop': {
                const stops = (e as { stops?: number[] }).stops;
                const spl = this.status?.players.find(x => x.user_id === uid);
                if (this.live && uid !== undefined && spl && Array.isArray(stops) && stops.length) {
                    const dir = this.movePreview?.userId === uid && this.lastReverse ? -1 : 1;
                    this.movePreview = this.busPreview(uid, spl.position, stops, dir);
                }
                break;
            }
            case 'busStopChoosed':
                if (this.movePreview?.kind === 'bus' && this.movePreview.userId === uid) this.movePreview = null;
                break;
            case 'fieldToMoveChoosed':
            case 'wormhole_used': {
                // Triple (any field of the player's choice) or the portal: the destination is
                // only known now, so highlight it until the token gets there.
                const fid = (e as { field_id?: number }).field_id;
                const dest = typeof fid === 'number' ? fid : p.status?.players.find(x => x.user_id === uid)?.position;
                if (this.live && uid !== undefined && typeof dest === 'number') {
                    this.movePreview = { userId: uid, kind: 'move', fields: [dest], labels: [e.type === 'wormhole_used' ? '🌀' : ''], at: Date.now(), restOn: [dest] };
                }
                break;
            }
            case 'mrMonopoly': {
                // The jump is decided, but the token only starts moving after the packet arrives
                // (often the same packet as the roll), so keep the highlight until it rests on
                // the square it was actually sent to.
                const fid = (e as { field_id?: number }).field_id;
                const dest = typeof fid === 'number' ? fid : p.status?.players.find(x => x.user_id === uid)?.position;
                if (!this.live || uid === undefined || typeof dest !== 'number') break;
                const pv = this.movePreview;
                if (pv && pv.userId === uid && !pv.landed && pv.kind === 'm1') {
                    // The server's answer wins over the predicted jump target (the last field).
                    const keep = pv.fields.length > 1 ? pv.fields.length - 1 : pv.fields.length;
                    pv.labels = [...(pv.labels ?? []).slice(0, keep), ...pv.fields.slice(0, keep).map(() => '')].slice(0, keep);
                    pv.fields = pv.fields.slice(0, keep);
                    if (!pv.fields.includes(dest)) {
                        pv.fields.push(dest);
                        pv.labels.push('M1');
                    }
                    pv.restOn = [dest];
                    pv.at = Date.now();
                } else {
                    this.movePreview = { userId: uid, kind: 'm1', fields: [dest], labels: ['M1'], at: Date.now(), restOn: [dest] };
                }
                break;
            }
            case 'goToJailByCombo':
                uid !== undefined && this.doubleCombo.delete(uid);
                break;
            case 'goToJail':
                pl && pl.jailVisits++;
                uid !== undefined && this.doubleCombo.delete(uid);
                break;
            case 'payRentSuccess': {
                const money = amount(e);
                if (pl) {
                    pl.rentOut += money;
                    pl.rentPayments++;
                }
                if (e.to !== undefined) {
                    // Income tax (late game) is withheld from the rent the owner receives.
                    const rate = this.config ? roundRule(this.config, round).incomeTax ?? 0 : 0;
                    const tax = Math.round(money * rate);
                    const owner = this.player(e.to);
                    owner.rentIn += money;
                    owner.expenses += tax;
                    owner.incomeTax += tax;
                }
                if (e.field !== undefined) this.fieldRent.set(e.field, (this.fieldRent.get(e.field) ?? 0) + money);
                break;
            }
            case 'buy':
            case 'auctionWinner':
                pl && (pl.invested += amount(e));
                break;
            case 'levelUp':
                if (pl && eco && e.field !== undefined) pl.invested += eco.levelCost(e.field);
                break;
            case 'levelDown':
                if (pl && eco && e.field !== undefined) pl.divested += eco.levelCost(e.field);
                break;
            case 'mortgage':
                if (pl && eco && e.field !== undefined) pl.divested += eco.mortgageValue(e.field);
                break;
            case 'unmortgage':
                if (pl && eco && e.field !== undefined) pl.invested += eco.unmortgageCost(e.field);
                break;
            case 'credit_taken':
                uid !== undefined && this.openCredit.set(uid, amount(e));
                break;
            case 'credit_payed':
                if (pl && uid !== undefined) {
                    const taken = this.openCredit.get(uid) ?? 0;
                    pl.expenses += Math.max(0, amount(e) - taken);
                    this.openCredit.delete(uid);
                }
                break;
            case 'wormhole_opened': {
                const cost = Number(this.config?.WORMHOLE_EXTRA_DESTINATION_COST ?? 0);
                const extra = Math.max(0, (e.destinations_count ?? 0) - 3);
                pl && (pl.expenses += cost * extra);
                break;
            }
            case 'contract':
                this.contracts.push({
                    packetId: p.id,
                    round,
                    time: p.time?.ts_now,
                    from: uid ?? 0,
                    to: e.to ?? 0,
                    details: validContract(p.status?.current_move?.contract),
                    result: 'pending',
                });
                break;
            case 'contract_accepted':
            case 'contract_declined': {
                const accepted = e.type === 'contract_accepted';
                let entry = [...this.contracts].reverse().find(c => c.result === 'pending');
                if (!entry) {
                    entry = { round, from: e.to ?? 0, to: uid ?? 0, result: 'pending', time: p.time?.ts_now };
                    this.contracts.push(entry);
                }
                entry.result = accepted ? 'accepted' : 'declined';
                const fromEvent = validContract(e.contract);
                if (fromEvent) entry.details = fromEvent;
                if (accepted && entry.details) {
                    const c = entry.details;
                    this.player(c.from).tradeNet += c.in_money - c.out_money;
                    this.player(c.to).tradeNet += c.out_money - c.in_money;
                }
                break;
            }
            case 'chance':
                this.handleChance(e, round, doubleSpent, p);
                break;
            case 'restart':
                this.chanceOut = this.chanceOut.map(() => false);
                break;
            case 'gameOver':
                this.gameOver = true;
                break;
        }
    }

    private handleChance(e: GameEvent, round: number, doubleSpent: boolean, p: Packet) {
        const cards = this.config?.chance_cards ?? [];
        const id = e.chance_id;
        if (id === undefined || !cards[id] || e.user_id === undefined) return;
        const card = cards[id];
        const uid = e.user_id;
        const pl = this.player(uid);
        pl.chances++;

        this.chanceOut[id] = true;
        if (this.chanceOut.every(Boolean)) {
            this.chanceOut = this.chanceOut.map(() => false);
            this.chanceCycles++;
        }
        this.lastChance = { card, chanceId: id, userId: uid, money: e.money ?? e.sum, round };
        if (this.live) {
            const sign = ['cash_out', 'insurance', 'repair'].includes(card.type) ? -1 : 1;
            const m = e.money ?? e.sum;
            this.chanceReveal = {
                fieldId: this.chanceFieldOf(uid, e, p),
                userId: uid,
                type: card.type,
                money: typeof m === 'number' ? sign * m : undefined,
                at: Date.now(),
            };
        }

        switch (card.type) {
            case 'cash_in':
                pl.income += amount(e);
                break;
            case 'birthday': {
                const each = amount(e) || card.sum || 0;
                let total = 0;
                for (const payer of this.birthdayPayers(uid)) {
                    const paid = Math.min(each, Math.max(0, payer.money));
                    this.player(payer.user_id).expenses += paid;
                    pl.income += paid;
                    total += paid;
                }
                if (this.chanceReveal) this.chanceReveal.money = total;
                break;
            }
            case 'move_skip': {
                const lastDouble = isDouble(this.lastDices.get(uid));
                if (!lastDouble || doubleSpent) this.effects.set(uid, { effect: 'skip', round });
                break;
            }
            case 'reverse':
                this.effects.set(uid, { effect: 'reverse', round });
                break;
        }
    }

    private birthdayPayers(uid: number) {
        const players = this.status?.players ?? [];
        const me = players.find(x => x.user_id === uid);
        return players
            .filter(x => x.status !== -1 && x.user_id !== uid)
            .filter(x => !this.party || !me || x.team !== me.team);
    }

    private expireEffects() {
        for (const [uid, eff] of this.effects) {
            const limit = eff.effect === 'skip' ? 1 : 2;
            if (this.round - eff.round > limit) this.effects.delete(uid);
        }
    }

    private previewMove(e: GameEvent, p: Packet): MovePreview | null {
        const st = this.status; // still the status from before this packet
        const uid = e.user_id!;
        const spl = st?.players.find(x => x.user_id === uid);
        const dices = e.dices ?? [];
        const mean = e.mean_position;
        const events = p.events ?? [];
        if (!st || !spl || mean === undefined || dices.length < 2) return null;
        if (events.some(x => x.type === 'goToJailByCombo')) return null;
        if (spl.jailed && spl.unjailAttempts !== 2 && !events.some(x => x.type === 'rollDicesForUnjailSuccess')) return null;

        const base = { userId: uid, at: Date.now() };
        // Three equal dice below 4 = triple: the player picks any field.
        if (dices.length > 2 && dices[0] < 4 && dices[0] === dices[1] && dices[0] === dices[2]) return null;
        const speed = dices.length > 2 ? dices[2] : 0;
        const dir = e.move_reverse ? -1 : 1;
        if (speed === 4 || speed === 6) {
            const steps = [...new Set([dices[0], dices[1], dices[0] + dices[1]])];
            return this.busPreview(uid, spl.position, steps, dir);
        }

        // A Chance card drawn this turn can move the piece (teleport, jail…): the
        // server already says where. Highlight the Chance field first, then that.
        const after = events.slice(events.indexOf(e) + 1);
        const chance = after.find(x => x.type === 'chance' && x.user_id === uid);
        const cardType = chance ? this.config?.chance_cards?.[chance.chance_id ?? -1]?.type : undefined;
        // Demo files carry the destination on the chance event, but live packets
        // don't — there, the player's position in this packet's status is it.
        const statusPos = p.status?.players.find(x => x.user_id === uid)?.position;
        const dest = typeof chance?.mean_position === 'number'
            ? chance.mean_position
            : cardType === 'teleport' || cardType === 'jail' ? statusPos : undefined;
        const moved = chance && typeof dest === 'number' && dest !== mean ? dest : undefined;
        const landing = moved ?? mean;
        const movedLabel = cardType === 'teleport' ? '🌀' : cardType === 'jail' ? '👮' : '';

        let final: { fields: number[]; labels: string[] } = { fields: [landing], labels: [moved !== undefined ? movedLabel : ''] };
        let kind: MovePreview['kind'] = 'move';
        if (speed === 5) {
            const toJail = landing === 30 || landing === 10 && cardType === 'jail' || events.some(x => x.type === 'goToJail' && x.user_id === uid);
            const target = toJail ? null : this.m1Target(landing, dir, uid);
            if (target !== null) {
                // Landing on a free field: if it isn't bought, it's the nearest free field itself and the player stays.
                const landingFree = this.config?.fields[landing]?.type === 'field' && this.status?.fields[String(landing)]?.owner === undefined;
                final = { fields: [landing, target], labels: [moved !== undefined ? movedLabel : landingFree ? 'M1?' : '', 'M1'] };
                kind = 'm1';
            }
        }
        if (moved === undefined) return { ...base, kind, ...final };
        return { ...base, kind, fields: [mean], labels: [''], next: final };
    }

    private busPreview(userId: number, from: number, steps: number[], dir: number): MovePreview {
        const size = this.config?.fields.length || 40;
        const fields = steps.map(n => (((from + dir * n) % size) + size) % size);
        return { userId, at: Date.now(), kind: 'bus', steps, fields, labels: steps.map(String) };
    }

    /**
     * «М1»: after the move the player jumps to the nearest free field; if none,
     * to the nearest unmortgaged field of someone else (teammates count in 2×2).
     */
    private m1Target(from: number, dir: number, uid: number): number | null {
        const size = this.config?.fields.length || 40;
        const order: number[] = [];
        for (let i = 1; i < size; i++) {
            const id = (((from + dir * i) % size) + size) % size;
            if (this.config?.fields[id]?.type === 'field') order.push(id);
        }
        const state = (id: number) => this.status?.fields[String(id)];
        const free = order.find(id => state(id)?.owner === undefined);
        if (free !== undefined) return free;
        const other = order.find(id => state(id)?.owner !== uid && !state(id)?.mortgaged);
        return other ?? null;
    }

    /** The Chance field the player is standing on when the card is drawn. */
    private chanceFieldOf(uid: number, e: GameEvent, p: Packet): number {
        const events = p.events ?? [];
        const before = events.slice(0, events.indexOf(e)).filter(x => x.user_id === uid).reverse();
        for (const x of before) {
            if (x.type === 'rollDices' || x.type === 'busStopChoosed') {
                if (typeof x.mean_position === 'number') return x.mean_position;
            }
            if (['fieldToMoveChoosed', 'mrMonopoly', 'wormhole_used'].includes(x.type) && typeof x.field_id === 'number') return x.field_id;
        }
        return this.status?.players.find(x => x.user_id === uid)?.position ?? -1;
    }

    /** Doubles rolled in a row this turn by `userId` (0 when the streak is broken). */
    doublesInRow(userId: number): number {
        return this.doubleCombo.get(userId) ?? 0;
    }

    /** Attach details found in the demo file to a contract proposed in packet `packetId`. */
    fillContract(packetId: number, contract: Contract): boolean {
        const entry = this.contracts.find(c => c.packetId === packetId && !c.details);
        if (!entry) return false;
        entry.details = contract;
        if (entry.result === 'accepted') {
            this.player(contract.from).tradeNet += contract.in_money - contract.out_money;
            this.player(contract.to).tradeNet += contract.out_money - contract.in_money;
        }
        return true;
    }

    /** The deal currently on the table, if any. */
    pendingContract(): ContractEntry | null {
        const last = this.contracts[this.contracts.length - 1];
        return last && last.result === 'pending' ? last : null;
    }

    /** Cards still in the deck, with their indexes. */
    remainingChances(): Array<{ id: number; card: ChanceCard }> {
        const cards = this.config?.chance_cards ?? [];
        return cards.map((card, id) => ({ id, card })).filter(({ id }) => !this.chanceOut[id]);
    }

    /** Players in seat order, the same order the beta uses for `_index-N` classes. */
    seats(): number[] {
        return (this.status?.players ?? []).map(p => p.user_id);
    }

    seatOf(userId: number): number {
        return this.seats().indexOf(userId);
    }
}

export function isDouble(d?: number[]): boolean {
    if (!d) return false;
    if (d.length === 2) return d[0] === d[1];
    if (d.length === 3) {
        const triple = d[0] === d[1] && d[1] === d[2] && d[0] < 4;
        return d[0] === d[1] && !triple;
    }
    return false;
}

function validContract(c: Contract | undefined): Contract | undefined {
    if (!c || typeof c.from !== 'number' || !Array.isArray(c.out_fields) || !Array.isArray(c.in_fields)) return undefined;
    return c;
}
