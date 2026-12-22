import * as Tool from './tool.js';
import * as Gratility from '../gratility.js';
import * as Dispatch from '../dispatch.js';

export default class FallbackTool extends Tool.Tool {
    public readonly repeat = false;
    public constructor(private readonly tools: Array<Tool.Tool>) { super(); }

    private x: number = 0;
    private y: number = 0;
    private d: Dispatch.Extra = 0 as never; // TODO god this should not be here
    public ondown(x: number, y: number, g: Gratility.Backend, d: Dispatch.Extra) {
        this.x = x;
        this.y = y;
        this.d = d;
        this.tools[0].ondown(x, y, g, d);
    }
    public onmove(x: number, y: number, g: Gratility.Backend, intermediate: boolean) {
        this.tools[0].onmove(x, y, g, intermediate);
    }
    public onup(g: Gratility.Backend) {
        for (let i = 0; i < this.tools.length; ++i) {
            if (i !== 0) this.tools[i].ondown(this.x, this.y, g, this.d);
            if (!this.tools[i].onup(g)) return;
        }
        return true;
    }
    public onclick(g: Gratility.Backend): boolean {
        for (const t of this.tools) if (t.onclick(g)) return true;
        return false;
    }
}
