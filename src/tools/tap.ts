import * as Tool from './tool.js';
import * as Gratility from '../gratility.js';
import * as Dispatch from '../dispatch.js';

export default class TapTool extends Tool.Tool {
    public readonly repeat = false;
    public constructor(private readonly down: Tool.Tool | undefined, private readonly up: Tool.Tool | undefined) { super(); }

    private x: number = 0;
    private y: number = 0;
    private d: Dispatch.Extra = 0 as any;

    public ondown(x: number, y: number, g: Gratility.Backend, d: Dispatch.Extra) {
        this.x = x; this.y = y; this.d = d;
        this.go(g, this.down);
    }
    public onmove(x: number, y: number) {
        this.x = x; this.y = y;
    }
    public onup(g: Gratility.Backend) {
        this.go(g, this.up);
    }

    private go(g: Gratility.Backend, t: Tool.Tool | undefined) {
        if (t !== undefined) {
            t.ondown(this.x, this.y, g, this.d);
            t.onup(g);
        }
    }
}
