import * as Tool from './tool.js';
import * as Gratility from '../gratility.js';
import * as Data from '../data.js';

export default class CopyTool extends Tool.SelectTool {

    public readonly repeat = false;

    public constructor(private isCut: boolean) { super(); }

    protected onselect(sx: number, sy: number, tx: number, ty: number, g: Gratility.Backend) {
        if (sx === tx && sy === ty) {
            g.stamp.deselect();
            return;
        }

        const xoff = Math.round(sx/2)*2;
        const yoff = Math.round(sy/2)*2;

        const stamp = new Array<Data.Item>();

        for (let x = sx; x <= tx; ++x) {
            for (let y = sy; y <= ty; ++y) {
                const n = Data.encode(x, y);
                const hc = g.data.halfcells.get(n);
                if (hc !== undefined) {
                    stamp.push(...hc.values().map((t) => {
                        if (this.isCut) g.data.add(new Data.Change(n, t, undefined, true));
                        return new Data.Item(n, t);
                    }));
                }
            }
        }

        if (stamp.length) {
            // fine to do this even on a copy, because the last change should never have linked set anyway
            g.data.breakLink();
            g.stamp.add(stamp);
        } else g.stamp.deselect();
    }

}
