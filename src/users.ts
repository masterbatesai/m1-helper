// Player profiles (gender, MFP bans, games). The beta has no profile API yet,
// so this uses the old site's public `users.get`, like the original extension.

export interface UserInfo {
    user_id: number;
    nick?: string;
    /** 0 = male, 1 = female */
    gender?: number;
    /** Number of MFP (fair play) bans. */
    mfp?: number;
    games?: number;
    wins?: number;
}

export type RawUser = {
    user_id: number;
    nick?: string;
    gender?: number;
    games?: number;
    games_wins?: number;
    mfp_ban_history?: { count?: number } | null;
};

export function parseUsers(res: unknown): UserInfo[] {
    const data = (res as { code?: number; data?: RawUser[] })?.data;
    if (!Array.isArray(data)) throw new Error(`users.get failed: ${JSON.stringify(res).slice(0, 120)}`);
    return data
        .filter(u => typeof u?.user_id === 'number')
        .map(u => ({
            user_id: u.user_id,
            nick: u.nick,
            gender: typeof u.gender === 'number' ? u.gender : undefined,
            mfp: u.mfp_ban_history?.count ?? 0,
            games: u.games,
            wins: u.games_wins,
        }));
}

export const USERS_URL = 'https://monopoly-one.com/api/users.get';

export function usersBody(ids: number[]): string {
    return new URLSearchParams({ user_ids: ids.join(',') }).toString();
}
