import * as Stamp from './stamp.js';
import * as Data from './data.js';
import * as Draw from './draw.js';
import * as Gratility from './gratility.js';
import * as Measure from './measure.js';
import * as Dispatch from './dispatch.js';


Draw.initialize(document);

export function create(stamp: string, kwargs: any): object {
    const svg = Draw.draw(undefined, 'svg');
    const backend = new Gratility.Backend(svg);
    const frontend = new Gratility.Frontend(backend, undefined, kwargs.tools, [], [], []);
    const dispatch = new Dispatch.Dispatch(frontend, backend, svg, document.body);

    const s = Stamp.render(Data.deserializeStamp(new Uint8Array(atob(stamp).split('').map(c => c.charCodeAt(0)))));

    // TODO duplication from stamp.ts
    const pad = 1;
    const xmin = Math.floor(s.xmin/2)*2;
    const ymin = Math.floor(s.ymin/2)*2;
    const xmax = Math.ceil(s.xmax/2)*2;
    const ymax = Math.ceil(s.ymax/2)*2;
    const w = xmax-xmin+pad;
    const h = ymax-ymin+pad;

    s.apply(backend.data, -xmin, -ymin, true);
    backend.image.grid(0, xmax-xmin, 0, ymax-ymin);

    if (kwargs.cellsize) {
        kwargs.maxw = Math.min(kwargs.cellsize*(xmax-xmin), kwargs.maxw ?? Infinity);
        kwargs.maxh = Math.min(kwargs.cellsize*(ymax-ymin), kwargs.maxh ?? Infinity);
    }

    const ratio = (w/h) / (kwargs.maxw/kwargs.maxh);
    backend.view.x = Measure.HALFCELL*pad/2;
    backend.view.y = Measure.HALFCELL*pad/2;
    backend.view.z = ratio < 1 ?
        Math.log(kwargs.maxh/(h*Measure.HALFCELL))/Math.log(Measure.ZOOMTICK) :
        Math.log(kwargs.maxw/(w*Measure.HALFCELL))/Math.log(Measure.ZOOMTICK);
    backend.view.update();

    svg.style.width = ratio < 1 ? (kwargs.maxh/h*w)+'px' : kwargs.maxw+'px';
    svg.style.height = ratio < 1 ? kwargs.maxh+'px' : (kwargs.maxw/w*h)+'px';
    svg.style.userSelect = 'none';
    svg.style.touchAction = 'none';

    return {
        svg, cleanup: () => dispatch.cleanup(),
        set: (newStamp: string, offset: [number, number] | undefined = undefined) => {
            backend.data.clear();
            const s = Stamp.render(Data.deserializeStamp(new Uint8Array(atob(newStamp).split('').map(c => c.charCodeAt(0)))));
            const xmin = Math.floor(s.xmin/2)*2;
            const ymin = Math.floor(s.ymin/2)*2;
            const xmax = Math.ceil(s.xmax/2)*2;
            const ymax = Math.ceil(s.ymax/2)*2;
            s.apply(backend.data, -xmin + (offset ? offset[0]*2 : 0), -ymin + (offset ? offset[1]*2 : 0), true);
        }
    };
};
