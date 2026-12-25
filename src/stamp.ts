import * as Draw from './draw.js';
import * as Data from './data.js';
import * as Measure from './measure.js';
import Image from './image.js';

export class Stamp {
    // ideally this shouldn't be outside world exposed
    // (xoff, yoff) is the center of the stamp in world coordinates
    // (xmin, ymin) is the top left corner of the stamp in local coordinates
    // i.e. (xoff+xmin, yoff+ymin) is the actual coordinate of the top left
    public constructor(
        public cells: Array<Data.Item>,
        public xoff: number,
        public yoff: number,
        public xmin: number,
        public xmax: number,
        public ymin: number,
        public ymax: number
    ) {}

    public apply(data: Data.DataManager, xoff: number, yoff: number, noUndo: boolean = false) {
        for (let i = 0; i < this.cells.length; ++i) {
            const cell = this.cells[i];
            const [x, y] = Data.decode(cell.n);
            const newn = Data.encode(x - this.xoff + xoff, y - this.yoff + yoff);

            const pre = data.halfcells.get(newn)?.get(cell.tile.layer);
            if (pre !== cell.tile) { // TODO don't think ref equality is correct here, but neither is eq()
                const ch = new Data.Change(newn, pre, cell.tile, true);
                if (noUndo) data.perform(ch);
                else data.add(ch);
            }
        }
        data.breakLink();
    }

    private transform(fn: (x: number, y: number) => [number, number]): Stamp {
        const [ax, ay] = fn(this.xmin, this.ymin);
        const [bx, by] = fn(this.xmax, this.ymax);
        return new Stamp(this.cells.map(cell => {
            const [x, y] = Data.decode(cell.n);
            const [nx, ny] = fn(x - this.xoff, y - this.yoff);
            return new Data.Item(Data.encode(nx + this.xoff, ny + this.yoff), cell.tile);
        }), this.xoff, this.yoff, Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by));
    }

    public reflect(isHorizontal: boolean): Stamp {
        return this.transform((x, y) => [isHorizontal ? -x : x, isHorizontal ? y : -y]);
    }

    public reflectDiag(isMain: boolean): Stamp {
        const mult = isMain ? 1 : -1;
        return this.transform((x, y) => [mult*y, mult*x]);
    }

    public rotate(isLeft: boolean): Stamp {
        const xmult = isLeft ? 1 : -1, ymult = isLeft ? -1 : 1;
        return this.transform((x, y) => [xmult*y, ymult*x]);
    }

    public rotate180(): Stamp {
        return this.transform((x, y) => [-x, -y]);
    }

    public toSVG(kwargs: any = {}) {
        const svg = kwargs.svg ?? Draw.draw(undefined, 'svg');
        const bgcolor = kwargs.bgcolor ?? '#fff';
        const imgpad = kwargs.imgpad ?? 1;
        const grid = kwargs.grid ?? true;
        const gridpad = kwargs.gridpad ?? 0;
        const fit = kwargs.fit;
        const fullcells = kwargs.fullcells ?? true;

        const image = new Image(svg);
        const data = new Data.DataManager(image);
        this.apply(data, 0, 0);

        const xmin = fullcells ? Math.floor(this.xmin/2)*2 : this.xmin;
        const ymin = fullcells ? Math.floor(this.ymin/2)*2 : this.ymin;
        const xmax = fullcells ? Math.ceil(this.xmax/2)*2 : this.xmax;
        const ymax = fullcells ? Math.ceil(this.ymax/2)*2 : this.ymax;
        if (grid) image.grid(xmin-gridpad, xmax+gridpad, ymin-gridpad, ymax+gridpad);
        const vx = Measure.HALFCELL*(xmin-imgpad);
        const vy = Measure.HALFCELL*(ymin-imgpad);
        const vw = Measure.HALFCELL*(xmax-xmin+2*imgpad);
        const vh = Measure.HALFCELL*(ymax-ymin+2*imgpad);

        // TODO erm
        image.text_xl.setAttribute('transform', 'translate(0 2.5)');
        image.text_l.setAttribute('transform', 'translate(0 2.5)');
        image.text_m.setAttribute('transform', 'translate(0 2.5)');
        image.text_s.setAttribute('transform', 'translate(0 2.5)');
        image.text_xs.setAttribute('transform', 'translate(0 2.5)');

        if (fit === undefined) {
            svg.setAttribute('viewBox', `${vx} ${vy} ${vw} ${vh}`);
            svg.setAttribute('version', '1.1');
            svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        } else {
            svg.setAttribute('viewBox', `${vx} ${vy} ${vw} ${vh}`);
            svg.setAttribute('x', (fit[0]-1)*Measure.HALFCELL);
            svg.setAttribute('y', (fit[1]-1)*Measure.HALFCELL);
            svg.setAttribute('width', Measure.HALFCELL*2);
            svg.setAttribute('height', Measure.HALFCELL*2);
            // image.root.setAttribute('transform', `scale(${1/Math.max(xmax-xmin, ymax-ymin)}) translate(${-(xmin+xmax)/2} ${-(ymin+ymax)/2})`);
        }

        if (bgcolor !== 'transparent') {
            image.root.prepend(Draw.draw(undefined, 'rect', { fill: bgcolor, x: vx, y: vy, width: vw, height: vh }));
        }

        return svg;
    }
}

// WARNING: this does not compute any of the numeric metadata
// only use when the stamp is just a wrapper for cell list
export function unsafeWrap(cells: Array<Data.Item>): Stamp {
    return new Stamp(cells, 0, 0, 0, 0, 0, 0);
}

export function render(cells: Array<Data.Item>): Stamp {
    const [xtmp, ytmp] = Data.decode(cells[0].n);
    let xmin = xtmp, xmax = xtmp, ymin = ytmp, ymax = ytmp;
    for (const cell of cells) {
        const [x, y] = Data.decode(cell.n);
        if (x < xmin) xmin = x;
        if (x > xmax) xmax = x;
        if (y < ymin) ymin = y;
        if (y > ymax) ymax = y;
    }

    const xoff = Measure.round((xmin + xmax) / 2, 2);
    const yoff = Measure.round((ymin + ymax) / 2, 2);

    return new Stamp(cells, xoff, yoff, xmin-xoff, xmax-xoff, ymin-yoff, ymax-yoff);
}

export class StampManager {

    public readonly stamps = new Array<Stamp>();
    private stamppos: number = 0;

    public constructor(private image: Image) {}

    public add(cells: Array<Data.Item>) {
        if (cells.length === 0) return;
        const stamp = render(cells);
        this.stamps.push(stamp);
        this.stamppos = this.stamps.length-1;
        this.redraw();
    }

    public transform(fn: (s: Stamp) => Stamp) {
        const stamp = this.current();
        if (stamp !== undefined) {
            this.stamps[this.stamppos] = fn(stamp);
            this.redraw();
        }
    }

    private redraw() {
        const stamp = this.current();
        if (stamp === undefined) {
            this.image.stamps.replaceChildren();
        } else {
            this.image.stamps.replaceChildren(...stamp.cells.map(cell => {
                const [x, y] = Data.decode(cell.n);
                return cell.tile.draw(x - stamp.xoff, y - stamp.yoff);
            }));
        }
    }

    public current(): Stamp | undefined {
        return this.stamppos >= 0 && this.stamppos < this.stamps.length ? this.stamps[this.stamppos] : undefined;
    }

    public nav(dir: number) {
        this.stamppos = Math.max(0, Math.min(this.stamps.length, this.stamppos + dir));
        this.redraw();
    }

    public deselect() {
        this.stamppos = this.stamps.length;
        this.redraw();
    }

    public onmove(x: number, y: number) {
        this.image.stamps.setAttribute('transform', `translate(${Measure.round(x, Measure.CELL)} ${Measure.round(y, Measure.CELL)})`);
    }

}
