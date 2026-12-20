import * as Tool from './tool.js';
import * as Gratility from '../gratility.js';
import * as Dispatch from '../dispatch.js';
import * as Draw from '../draw.js';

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
        d.frontend.menu.open('subgrid');
        d.frontend.menu.push('save subgrid', (page, cont) => {
            page.classList.add('big');
            cont.classList.add('big');
            cont.classList.add('subgrid');
            const subgrid = new Subgrid(d.frontend, cont);
            page.addEventListener('pageclose', () => subgrid.dispatch.cleanup());
            return subgrid;
        }, (subgrid, cont) => {
            // cleanup is always handled in pageclose
            // TODO actualy do the input
            return true;
        });
    }
}
