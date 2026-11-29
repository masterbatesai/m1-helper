// Shapes of the game server data, as seen on gsN.monopoly-one.com and in
// demos.monopoly-one.com/dl/<gs>/<game>.mid (one JSON packet per line).
// Only the fields the extension uses are typed; everything else passes through.

export interface GameEvent {
    _id?: string;
    type: string;
    user_id?: number;
    to?: number;
    money?: number;
    sum?: number;
    field?: number;
    field_id?: number;
    mean_position?: number;
    dices?: number[];
    move_reverse?: boolean;
    chance_id?: number;
    destinations_count?: number;
    contract?: Contract;
    bet?: number;
    [key: string]: unknown;
}

export interface Contract {
    from: number;
    to: number;
    out_fields: number[];
    out_money: number;
    in_fields: number[];
    in_money: number;
}

export interface StatusPlayer {
    user_id: number;
    status: number; // -1 = left / lost
    team: number;
    vip?: boolean;
    jailed: boolean;
    unjailAttempts: number;
    position: number;
    money: number;
    can_use_credit: boolean;
    credit_payRound: number | boolean;
    credit_toPay: number;
    credit_nextTakeRound: number;
    doublesRolledAsCombo: number;
    score?: number;
    [key: string]: unknown;
}

export interface StatusField {
    owner?: number;
    level?: number;
    mortgaged?: boolean;
    mortgage_lose_round?: number;
    last_rent_round?: number;
}

export interface GameStatus {
    players: StatusPlayer[];
    round: number;
    action_player?: number;
    player_ownerOfMove?: number;
    action_type?: string[];
    current_move?: { contract?: Contract; [key: string]: unknown };
    fields: Record<string, StatusField>;
    viewers?: number;
    timeout_ts?: number;
    pause_data?: { is_active: boolean };
}

export interface ChanceCard {
    type: string;
    text: string;
    range?: [number, number];
    rangeStep?: number;
    sum?: number;
}

export interface ConfigField {
    type: string; // start | field | special | jail ...
    group?: number;
    title?: string;
    image?: string;
}

export interface ConfigGroup {
    buy: number;
    buy_last?: number;
    levels: number[] | false;
    levels_last?: number[];
    levelUpCost: number | false;
    coeffs?: number[];
}

export interface GameConfig {
    startCash?: number;
    roundCash?: number;
    jailFee?: number;
    coeff_mortgage?: number;
    coeff_unmortgage?: number;
    roundTaxes?: Array<{ round: number; tax: number }>;
    incomeTaxes?: Array<{ round: number; tax_rate: number }>;
    fields: ConfigField[];
    groups: Record<string, ConfigGroup>;
    chance_cards?: ChanceCard[];
    WORMHOLE_EXTRA_DESTINATION_COST?: number;
    CREDIT_SUM?: number;
    [key: string]: unknown;
}

export interface GameFlags {
    game_2x2?: number;
    game_mode?: number;
    game_submode?: number;
    [key: string]: unknown;
}

export interface Packet {
    id?: number;
    events?: GameEvent[];
    status?: GameStatus;
    time?: { ts_now: number; ts_start?: number; inactive?: number };
    config?: GameConfig;
    flags?: GameFlags;
    settings?: Record<string, unknown>;
}
