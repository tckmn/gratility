import * as Tool from './tool.js';
import * as Gratility from '../gratility.js';

export default class TransformTool extends Tool.Tool {
    public readonly repeat = false;
    public constructor(private trnum: number) { super(); }

    public ondown(x: number, y: number, g: Gratility.Backend) {
        switch (this.trnum) {
        case 0:  g.stamp.transform(-1,  0,  0,  1); break;
        case 1:  g.stamp.transform( 1,  0,  0, -1); break;
        case 2:  g.stamp.transform( 0,  1,  1,  0); break;
        case 3:  g.stamp.transform( 0, -1, -1,  0); break;
        case 10: g.stamp.transform( 0,  1, -1,  0); break;
        case 11: g.stamp.transform( 0, -1,  1,  0); break;
        case 12: g.stamp.transform(-1,  0,  0, -1); break;
        }
    }
}
