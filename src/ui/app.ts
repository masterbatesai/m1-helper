import type { Controller } from '../controller';
import { BoardOverlay } from './board';
import { DealOverlay } from './deal';
import { Dock } from './dock';
import { Panel } from './panel';

/** Creates the UI lazily on the first game data and keeps it in sync with the controller. */
export function mountUi(ctl: Controller): void {
    let panel: Panel | null = null;
    let overlay: BoardOverlay | null = null;
    let dock: Dock | null = null;
    let deal: DealOverlay | null = null;

    function layout() {
        if (!panel || !dock) return;
        dock.showDealCard = !deal?.render();
        const docked = panel.settings.layout === 'docked' && dock.render();
        if (panel.settings.layout !== 'docked') dock.hide();
        // With the docked cards the full panel opens on demand; without room for them it stays visible.
        panel.setVisible(!docked || panel.settings.panelOpen);
        panel.setClosable(docked);
    }

    ctl.onChange(() => {
        if (!document.body) return;
        if (!panel) {
            overlay = new BoardOverlay(() => ctl.model, () => panel!.settings, () => ctl.users);
            panel = new Panel(ctl, () => {
                overlay?.schedule();
                layout();
            });
            dock = new Dock(ctl, tab => panel!.open(tab));
            deal = new DealOverlay(() => ctl.model);
            window.addEventListener('resize', layout);
        }
        panel.render();
        layout();
        overlay?.schedule();
    });
}
