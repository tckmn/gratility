import * as Tool from './tool.js';
import * as Toolbox from '../toolbox.js';
import * as Gratility from '../gratility.js';

export default class FallbackTool extends Tool.Tool {
    public readonly repeat = false;
    public constructor(private readonly tools: Array<Tool.Tool>) { super(); }

    private x: number = 0;
    private y: number = 0;
    private b: Toolbox.Toolbox = 0 as never; // TODO god this should not be here
    public ondown(x: number, y: number, g: Gratility.Backend, b: Toolbox.Toolbox) {
        this.x = x;
        this.y = y;
        this.b = b;
        this.tools[0].ondown(x, y, g, b);
    }
    public onmove(x: number, y: number, g: Gratility.Backend) {
        this.tools[0].onmove(x, y, g);
    }
    public onup(g: Gratility.Backend) {
        for (let i = 0; i < this.tools.length; ++i) {
            if (i !== 0) this.tools[i].ondown(this.x, this.y, g, this.b);
            if (!this.tools[i].onup(g)) return;
        }
        return true;
    }
    public onclick(g: Gratility.Backend): boolean {
        for (const t of this.tools) if (t.onclick(g)) return true;
        return false;
    }
}
