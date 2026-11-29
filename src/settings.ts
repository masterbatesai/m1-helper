export type Tab = 'players' | 'chance' | 'contracts' | 'fields';

export interface Settings {
    collapsed: boolean;
    hidden: boolean;
    tab: Tab;
    /** Panel position (px from the top-left corner), null = default dock. */
    x: number | null;
    y: number | null;
    /** Show worth / effect badges on the beta's player cards. */
    cardBadges: boolean;
    /** Show collected-rent badges on board fields. */
    fieldBadges: boolean;
    /** Marker toggles on unowned fields. */
    fieldMarks: boolean;
    /** Highlight where the player who just rolled will land. */
    movePreview: boolean;
    /** Reveal the drawn Chance card on the Chance field. */
    chancePreview: boolean;
    /** 'docked' = cards beside the board like the original extension, 'panel' = floating panel only. */
    layout: 'docked' | 'panel';
    /** Floating panel open (in the docked layout it opens on demand). */
    panelOpen: boolean;
    /** Expanded player rows in the Players tab. */
    expanded: number[];
    /** 'tabs' = one section at a time, 'all' = every section stacked / in columns. */
    view: 'tabs' | 'all';
    /** Sections folded in the 'all' view. */
    closedSections: Tab[];
    /** Remembered panel widths for each view (null = default). */
    width: number | null;
    widthAll: number | null;
}

const KEY = 'm1helper.settings';

const DEFAULTS: Settings = {
    collapsed: false,
    hidden: false,
    tab: 'players',
    x: null,
    y: null,
    cardBadges: true,
    fieldBadges: false,
    fieldMarks: true,
    movePreview: true,
    chancePreview: true,
    layout: 'docked',
    panelOpen: false,
    expanded: [],
    view: 'tabs',
    closedSections: [],
    width: null,
    widthAll: null,
};

export function loadSettings(): Settings {
    try {
        // Settings saved before the rename to M1 Helper are picked up once.
        const raw = localStorage.getItem(KEY) ?? localStorage.getItem('m1pro.beta.settings');
        return raw ? { ...DEFAULTS, ...JSON.parse(raw) } : { ...DEFAULTS };
    } catch {
        return { ...DEFAULTS };
    }
}

export function saveSettings(s: Settings): void {
    try {
        localStorage.setItem(KEY, JSON.stringify(s));
    } catch {
        // storage can be unavailable (private mode, quota) — settings just won't persist
    }
}
