import * as Tool from './tool.js';
import * as Gratility from '../gratility.js';

export default class StampnavTool extends Tool.Tool {
    public readonly repeat = false;
    public constructor(private readonly dir: number) { super(); }
    public ondown(x: number, y: number, g: Gratility.Backend) { g.stamp.nav(this.dir); }
}
