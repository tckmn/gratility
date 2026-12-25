import * as Tool from './tool.js';
import * as Toolbox from '../toolbox.js';
import * as Dispatch from '../dispatch.js';

export default class ToolboxTool extends Tool.Tool {
    public readonly repeat = false;
    public constructor(private toolbox: Toolbox.Toolboxbox, private name: string, private action: number) { super(); }
    public ondown(x: number, y: number, g: any, d: Dispatch.Extra) {
        const box = this.name ? this.toolbox.toolboxes.find(t => t.name === this.name) : d.toolbox;
        if (box === undefined) return;
        box.enabled = this.action === 1 ? true : this.action === -1 ? false : !box.enabled;
        this.toolbox.saveRefresh();
    }
}
