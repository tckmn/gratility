import * as Tool from './tools/tool.js';
import * as Toolbox from './toolbox.js';
import * as Gratility from './gratility.js';
import * as Measure from './measure.js';

export type Extra = {
    keyeater: { ref: ((e: KeyboardEvent) => void) | undefined },
    toolbox: Toolbox.Toolbox,
    frontend: Gratility.Frontend
};

export class Dispatch {

    private readonly keyeater: { ref: ((e: KeyboardEvent) => void) | undefined } = { ref: undefined };
    public readonly cleanup: () => void;

    private isDisabled(): boolean {
        return this.subgridIdx === undefined ? this.gf.menu.isOpen() : this.subgridIdx !== this.gf.menu.currentPage();
    }

    constructor(private gf: Gratility.Frontend,
                gb: Gratility.Backend,
                svg: SVGElement,
                page: HTMLElement,
                private subgridIdx: number | undefined = undefined) {

        const activeTools = new Set<Tool.Tool>();

        let lastX = 0;
        let lastY = 0;

        svg.addEventListener('contextmenu', e => e.preventDefault());

        svg.addEventListener('pointermove', e => {
            if (this.isDisabled()) return;

            // TODO this moved in here to support gratility as a library usage
            // but maybe there's a better way
            const rect = svg.getBoundingClientRect();
            const newX = (e.clientX - rect.left) / gb.view.zoom() - gb.view.x;
            const newY = (e.clientY - rect.top) / gb.view.zoom() - gb.view.y;

            // vaguely copied from pzpr, move in steps of about a third a halfcell
            // (pzpr does ~half)
            const steps = Math.floor((Math.abs(newX - lastX) + Math.abs(newY - lastY)) * 3/Measure.HALFCELL + 0.9);
            for (let i = 1; i < steps; ++i) {
                for (const t of activeTools) t.onmove(lastX + (newX-lastX)*i/steps, lastY + (newY-lastY)*i/steps, gb, true);
            }
            lastX = newX;
            lastY = newY;

            for (const t of activeTools) t.onmove(lastX, lastY, gb, false);
            gb.stamp.onmove(lastX, lastY);
        });

        svg.addEventListener('pointerdown', e => {
            if (this.isDisabled()) return;
            const rect = svg.getBoundingClientRect();
            lastX = (e.clientX - rect.left) / gb.view.zoom() - gb.view.x;
            lastY = (e.clientY - rect.top) / gb.view.zoom() - gb.view.y;
            const t = gf.toolbox.mouseTools.get(e.button);
            if (t === undefined) return;
            t[1].ondown(lastX, lastY, gb, { keyeater: this.keyeater, toolbox: t[0], frontend: gf });
            activeTools.add(t[1]);
        });

        svg.addEventListener('pointerup', e => {
            if (this.isDisabled()) return;
            const t = gf.toolbox.mouseTools.get(e.button);
            if (t === undefined) return;
            t[1].onup(gb);
            activeTools.delete(t[1]);
        });

        svg.addEventListener('pointerleave', () => {
            for (const t of activeTools) t.onup(gb);
            activeTools.clear();
        });

        const kd = (e: KeyboardEvent) => {
            if (this.isDisabled()) {
                if (this.subgridIdx === undefined && e.key === 'Escape') {
                    gf.menu.close(); gf.menu.closeContextMenu();
                }
                return;
            }
            if (this.keyeater.ref !== undefined) {
                this.keyeater.ref(e);
                return;
            }
            const t = gf.toolbox.keyTools.get(e.key);
            if (t === undefined) return;
            // check activeTools due to ff+x11 bug
            // https://bugzilla.mozilla.org/show_bug.cgi?id=1594003
            // this was not relevant until recently (dec 2026) because ff didn't use xinput2 by default until 162+
            // https://bugzilla.mozilla.org/show_bug.cgi?id=2058060
            if ((e.repeat || activeTools.has(t[1])) && !t[1].repeat) return;
            t[1].ondown(lastX, lastY, gb, { keyeater: this.keyeater, toolbox: t[0], frontend: gf });
            activeTools.add(t[1]);
        };
        page.addEventListener('keydown', kd);

        const ku = (e: KeyboardEvent) => {
            if (this.isDisabled()) return;
            const t = gf.toolbox.keyTools.get(e.key);
            if (t === undefined) return;
            t[1].onup(gb);
            activeTools.delete(t[1]);
        };
        page.addEventListener('keyup', ku);

        const wh = (e: WheelEvent) => {
            if (this.isDisabled()) return;
            e.preventDefault();
            if (e.deltaY === 0) return;
            const t = gf.toolbox.wheelTools.get(e.deltaY < 0);
            if (t === undefined) return;
            t[1].ondown(lastX, lastY, gb, { keyeater: this.keyeater, toolbox: t[0], frontend: gf });
            t[1].onup(gb);
        };
        page.addEventListener('wheel', wh, { passive: false });

        this.cleanup = () => {
            page.removeEventListener('keydown', kd);
            page.removeEventListener('keyup', ku);
            page.removeEventListener('wheel', wh);
        };

    }

}
