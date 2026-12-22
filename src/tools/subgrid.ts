import * as Tool from './tool.js';
import * as Gratility from '../gratility.js';
import * as Dispatch from '../dispatch.js';
import * as Draw from '../draw.js';
import * as Data from '../data.js';
import * as Measure from '../measure.js';
import * as Stamp from '../stamp.js';

class Subgrid {
    public g: Gratility.Backend;
    public dispatch: Dispatch.Dispatch;

    constructor(frontend: Gratility.Frontend, cont: HTMLElement) {
        const svg = Draw.draw(cont, 'svg');
        this.g = new Gratility.Backend(svg);
        // TODO hardcoding body seems wrong
        this.dispatch = new Dispatch.Dispatch(frontend, this.g, svg, document.body, frontend.menu.currentPage());
        // TODO better
        this.g.image.grid(-500, 500, -500, 500);
    }
}

export default class SubgridTool extends Tool.Tool {
    public readonly repeat = false;
    constructor(private padded: boolean) { super(); }

    public ondown(x: number, y: number, g: Gratility.Backend, d: Dispatch.Extra) {
        const n = Data.encode(Measure.cell(x)*2+1, Measure.cell(y)*2+1);
        const cell = g.data.halfcells.get(n)?.get(Data.Layer.SUBGRID);

        d.frontend.menu.open('subgrid');
        d.frontend.menu.push('save subgrid', (page, cont) => {
            page.classList.add('big');
            cont.classList.add('big');
            cont.classList.add('subgrid');

            const subgrid = new Subgrid(d.frontend, cont);
            subgrid.g.view.x = cont.getBoundingClientRect().width/2;
            subgrid.g.view.y = cont.getBoundingClientRect().height/2;
            subgrid.g.view.update();
            if (cell) Stamp.render(cell.contents).apply(subgrid.g.data, 0, 0, true);
            page.addEventListener('pageclose', () => {
                subgrid.dispatch.cleanup();
                // TODO in principle SubgridTile could contain the prerendered SVG, think about whether it matters
                const cells = subgrid.g.data.listcells();
                const newcell = cells.length ? new Data.SubgridTile(cell ? cell.padded : this.padded, cells) : undefined;
                if (!(cell === newcell || (cell !== undefined && newcell !== undefined && cell.eq(newcell)))) {
                    g.data.add(new Data.Change(n, cell, newcell));
                }
            });

            return subgrid;
        }, (subgrid, cont) => {
            // everything is handled in pageclose so we do nothing here
            return true;
        });
    }
}
