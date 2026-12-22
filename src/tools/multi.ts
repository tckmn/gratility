import * as Tool from './tool.js';
import * as Gratility from '../gratility.js';
import * as Dispatch from '../dispatch.js';

export default class MultiTool extends Tool.Tool {
    public readonly repeat = false;
    public constructor(private readonly tools: Array<Tool.Tool>) { super(); }

    public ondown(x: number, y: number, g: Gratility.Backend, d: Dispatch.Extra) {
        for (const t of this.tools) t.ondown(x, y, g, d);
    }
    public onmove(x: number, y: number, g: Gratility.Backend, intermediate: boolean) {
        for (const t of this.tools) t.onmove(x, y, g, intermediate);
    }
    public onup(g: Gratility.Backend) {
        for (const t of this.tools) t.onup(g);
    }
    public onclick(g: Gratility.Backend): boolean {
        let ret = false;
        for (const t of this.tools) ret ||= t.onclick(g);
        return ret;
    }
}
