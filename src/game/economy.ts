import type { GameConfig, GameStatus } from '../types';

/** Board field ids that belong to each group, in board order. */
export function groupMembers(config: GameConfig): Map<number, number[]> {
    const res = new Map<number, number[]>();
    config.fields.forEach((f, id) => {
        if (f.type !== 'field' || f.group === undefined) return;
        const list = res.get(f.group) ?? [];
        list.push(id);
        res.set(f.group, list);
    });
    return res;
}

export class Economy {
    private members: Map<number, number[]>;

    constructor(private config: GameConfig) {
        this.members = groupMembers(config);
    }

    private isLastInGroup(fieldId: number): boolean {
        const g = this.config.fields[fieldId]?.group;
        if (g === undefined) return false;
        const list = this.members.get(g) ?? [];
        return list.length > 1 && list[list.length - 1] === fieldId;
    }

    /** Purchase price of a field. */
    buyPrice(fieldId: number): number {
        const g = this.config.fields[fieldId]?.group;
        const group = g === undefined ? undefined : this.config.groups[String(g)];
        if (!group) return 0;
        if (this.isLastInGroup(fieldId) && typeof group.buy_last === 'number') return group.buy_last;
        return group.buy;
    }

    /** Cost of one branch level, or 0 when the group can't be built on. */
    levelCost(fieldId: number): number {
        const g = this.config.fields[fieldId]?.group;
        const group = g === undefined ? undefined : this.config.groups[String(g)];
        return group && typeof group.levelUpCost === 'number' ? group.levelUpCost : 0;
    }

    mortgageValue(fieldId: number): number {
        return Math.round(this.buyPrice(fieldId) * (this.config.coeff_mortgage ?? 0.5));
    }

    unmortgageCost(fieldId: number): number {
        return Math.round(this.mortgageValue(fieldId) * (this.config.coeff_unmortgage ?? 1.2));
    }

    /**
     * Money a player could raise right now without trading: sell every branch
     * (refund = level cost) and mortgage every unmortgaged field.
     */
    liquidValue(userId: number, status: GameStatus): number {
        let res = 0;
        for (const [id, f] of Object.entries(status.fields)) {
            if (f.owner !== userId || f.mortgaged) continue;
            const fid = Number(id);
            res += this.mortgageValue(fid) + (f.level ?? 0) * this.levelCost(fid);
        }
        return res;
    }

    /** Book value of a player's property: purchase prices plus built levels. */
    propertyValue(userId: number, status: GameStatus): number {
        let res = 0;
        for (const [id, f] of Object.entries(status.fields)) {
            if (f.owner !== userId) continue;
            const fid = Number(id);
            res += f.mortgaged ? this.mortgageValue(fid) : this.buyPrice(fid) + (f.level ?? 0) * this.levelCost(fid);
        }
        return res;
    }

    /** Money a field brings when mortgaged (or given up), per the game's config — as in the original extension. */
    mortgageWorth(fieldId: number): number {
        const c = this.config as GameConfig & { coeff_reject_mortgaged?: number; auction_mortgaged?: unknown; coeff_field_drop?: number };
        const buy = this.buyPrice(fieldId);
        if (c.coeff_mortgage) {
            let res = Math.round(buy * c.coeff_mortgage);
            if (c.coeff_reject_mortgaged) res += Math.round(buy * c.coeff_mortgage * c.coeff_reject_mortgaged);
            else if (c.auction_mortgaged) res += Math.round(buy * (1 - c.coeff_mortgage));
            return res;
        }
        if (c.coeff_field_drop) return Math.round(buy * c.coeff_field_drop);
        return 0;
    }

    /**
     * «Свободные активы» of a player: unmortgaged fields at mortgage value,
     * leaving out whole groups where the player has built stars (they can't be
     * mortgaged without selling the stars first).
     */
    freeFieldsWorth(userId: number, status: GameStatus): number {
        const built = new Set<number>();
        for (const [id, f] of Object.entries(status.fields)) {
            if (f.owner === userId && !f.mortgaged && (f.level ?? 0) > 0) {
                const g = this.config.fields[Number(id)]?.group;
                if (g !== undefined) built.add(g);
            }
        }
        let res = 0;
        for (const [id, f] of Object.entries(status.fields)) {
            if (f.owner !== userId || f.mortgaged) continue;
            const g = this.config.fields[Number(id)]?.group;
            if (g !== undefined && built.has(g)) continue;
            res += this.mortgageWorth(Number(id));
        }
        return res;
    }

    /** Value of a set of fields for contract balance purposes. */
    fieldsValue(fields: number[], status?: GameStatus): number {
        return fields.reduce((sum, fid) => {
            const st = status?.fields[String(fid)];
            if (st?.mortgaged) return sum + this.mortgageValue(fid);
            return sum + this.buyPrice(fid) + (st?.level ?? 0) * this.levelCost(fid);
        }, 0);
    }
}

export interface RoundRule {
    round: number;
    /** Start bypass money; 0 means no bonus, negative is never used. */
    roundCash?: number;
    /** Income tax rate charged on passing start, 0..1. */
    incomeTax?: number;
}

/** What passing Start does in a given round, according to the config. */
export function roundRule(config: GameConfig, round: number): RoundRule {
    let rule: RoundRule = { round: 0, roundCash: config.roundCash ?? 0 };
    const steps: RoundRule[] = [
        ...(config.roundTaxes ?? []).map(t => ({ round: t.round, roundCash: t.tax })),
        ...(config.incomeTaxes ?? []).map(t => ({ round: t.round, roundCash: 0, incomeTax: t.tax_rate })),
    ].sort((a, b) => a.round - b.round);
    for (const s of steps) {
        if (s.round <= round) rule = s;
    }
    return rule;
}

export function nextRoundRule(config: GameConfig, round: number): RoundRule | null {
    const steps: RoundRule[] = [
        ...(config.roundTaxes ?? []).map(t => ({ round: t.round, roundCash: t.tax })),
        ...(config.incomeTaxes ?? []).map(t => ({ round: t.round, roundCash: 0, incomeTax: t.tax_rate })),
    ].sort((a, b) => a.round - b.round);
    return steps.find(s => s.round > round) ?? null;
}
