import * as Gratility from './gratility.js';
import * as Stamp from './stamp.js';
import * as Data from './data.js';
import * as Draw from './draw.js';
import * as Toolbox from './toolbox.js';
import * as File from './file.js';
import * as Tool from './tools/tool.js';
import * as Tools from './tools/alltools.js';
import * as Courier from './courier.js';


function download(fname: string, data: Uint8Array<ArrayBuffer> | string, contenttype: string) {
    const blob = new Blob([data], { type: contenttype });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.setAttribute('href', url);
    a.setAttribute('download', fname);
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function copy(s: string) {
    navigator.clipboard.writeText(s).then(() => {
        Courier.alert('copied to clipboard!');
    }, e => {
        Courier.alert(`failed to copy to clipboard: ${e}`);
    });
}

// TODO full page import
// TODO refactor some of this
// TODO give feedback when no stamp

const menuactions: Map<string, (manager: MenuManager) => void> = new Map([

    ['dark', () => {
        document.body.classList.toggle('dark');
    }],

    ['ultxt', (manager: MenuManager) => {
        navigator.clipboard.readText().then(s => {
            manager.gb.stamp.add(Data.deserializeStamp(new Uint8Array(atob(s).split('').map(c => c.charCodeAt(0)))));
        }, e => {
            Courier.alert(`failed to read from clipboard: ${e}`);
        });
    }],

    ['ulstamp', (manager: MenuManager) => {
        const fileinput = document.getElementById('fileinput') as HTMLInputElement;
        const cb = () => {
            fileinput.removeEventListener('change', cb);
            fileinput.files![0].bytes().then(x => manager.gb.stamp.add(Data.deserializeStamp(x)));
        };
        fileinput.addEventListener('change', cb);
        fileinput.click();
    }],

    ['dltxt', (manager: MenuManager) => {
        const stamp = manager.state.get('iesel') === 'full' ? Stamp.unsafeWrap(manager.gb.data.listcells()) : manager.gb.stamp.current();
        if (stamp === undefined) return;
        copy(btoa(String.fromCharCode.apply(null, Data.serializeStamp(stamp.cells) as unknown as number[])));
    }],

    ['dlstamp', (manager: MenuManager) => {
        const stamp = manager.state.get('iesel') === 'full' ? Stamp.unsafeWrap(manager.gb.data.listcells()) : manager.gb.stamp.current();
        if (stamp === undefined) return;
        download('gratility.stamp', Data.serializeStamp(stamp.cells), 'application/octet-stream');
    }],

    ['dlsvg', (manager: MenuManager) => {
        const stamp = manager.state.get('iesel') === 'full' ? Stamp.render(manager.gb.data.listcells()) : manager.gb.stamp.current();
        if (stamp === undefined) return;
        const svg = Draw.draw(undefined, 'svg');
        stamp.toSVG(svg);
        download('gratility.svg', svg.outerHTML, 'image/svg+xml;charset=utf-8');
    }]

]);


type MenuEvent = (manager: MenuManager, menu: Menu, e: never, target: never) => void;
const menuevents: Map<string, MenuEvent> = new Map();

// ###### ADD TOOL MENU ###### //

let resolve: Toolbox.Bind | undefined = undefined;
menuevents.set('addtool-nop', (manager: MenuManager, menu: Menu, e: Event) => {
    e.preventDefault();
});

// TODO: something if file does not exist below? it should never not exist

// ###### SERVER MENU ###### //

menuevents.set('server-login', (manager: MenuManager, menu: Menu) => {
    manager.gb.data.file?.sendWS({
        m: 'login',
        username: (menu.inputs.get('username') as HTMLInputElement).value,
        password: (menu.inputs.get('password') as HTMLInputElement).value
    });
    manager.close();
});

menuevents.set('server-register', (manager: MenuManager, menu: Menu) => {
    manager.gb.data.file?.sendWS({
        m: 'register',
        username: (menu.inputs.get('username') as HTMLInputElement).value,
        password: (menu.inputs.get('password') as HTMLInputElement).value
    });
    manager.close();
});

// ###### FILE MENU ###### //

menuevents.set('file-open', (manager: MenuManager, menu: Menu) => {
    const file = manager.gb.data.file;
    if (file === undefined) return;

    const localList: HTMLDivElement = menu.popup.querySelector('#localfilelist')!;
    while (localList.firstChild) localList.removeChild(localList.firstChild);
    for (const [s, t] of file.localFiles) {
        const e = document.createElement('div');
        e.innerText = t;
        e.addEventListener('click', () => {
            file.open(new File.File(File.Schema.LOCAL, s, t));
            manager.close();
        });
        localList.appendChild(e);
    }

    const serverList: HTMLDivElement = menu.popup.querySelector('#serverfilelist')!;
    while (serverList.firstChild) serverList.removeChild(serverList.firstChild);
    for (const [s, t] of file.serverFiles) {
        const e = document.createElement('div');
        e.innerText = t;
        e.addEventListener('click', () => {
            file.open(new File.File(File.Schema.SERVER, s, t));
            manager.close();
        });
        serverList.appendChild(e);
    }
});

menuevents.set('file-newlocal', (manager: MenuManager, menu: Menu) => {
    manager.gb.data.file?.open(new File.File(File.Schema.LOCAL, '', (menu.inputs.get('newlocaltitle') as HTMLInputElement).value), true);
    manager.close();
});

menuevents.set('file-newserver', (manager: MenuManager, menu: Menu) => {
    manager.gb.data.file?.open(new File.File(File.Schema.SERVER, '', (menu.inputs.get('newservertitle') as HTMLInputElement).value), true);
    manager.close();
});

// ###### FILE SETTINGS MENU ###### //

menuevents.set('filesetting-open', (manager: MenuManager, menu: Menu) => {
    const link = document.createElement('a');
    const url = manager.gb.data.file!.getURL();
    link.textContent = 'copy link to this document';
    link.setAttribute('href', url);
    link.addEventListener('click', e => {
        e.preventDefault();
        copy(url);
    });
    const cont = menu.popup.firstElementChild!;
    while (cont.firstChild) cont.firstChild.remove();
    cont.append(link);
});


class Menu {
    constructor(
        public name: string,
        public popup: HTMLElement,
        public inputs: Map<string, HTMLElement>
    ) {}

    public open()  { this.popup.style.display = 'flex'; }
    public close() { this.popup.style.display = 'none'; }
}

class ContextMenu {
    public readonly menu: HTMLElement;
    private readonly overlay: HTMLElement;

    constructor(private e: MouseEvent, private readonly onclose: () => void) {
        this.menu = document.createElement('div');
        this.menu.classList.add('contextmenu');
        this.menu.style.left = e.pageX + 'px';
        this.menu.style.top = e.pageY + 'px';
        document.body.appendChild(this.menu);

        this.overlay = document.createElement('div');
        this.overlay.classList.add('overlay');
        document.body.appendChild(this.overlay);

        this.overlay.addEventListener('click', e => {
            e.stopPropagation();
            this.close();
        });
    }

    public close() {
        this.menu.remove();
        this.overlay.remove();
        this.onclose();
    }

    public lbl(label: string) {
        const lbl = document.createElement('div');
        lbl.classList.add('menulbl');
        lbl.textContent = label;
        this.menu.appendChild(lbl);
    }

    public btn(label: string, click: () => boolean | undefined) {
        const btn = document.createElement('div');
        btn.classList.add('menubtn');
        btn.textContent = label;
        btn.addEventListener('click', () => {
            if (click()) this.close();
        });
        this.menu.appendChild(btn);
    }

    public space() {
        const elt = document.createElement('div');
        elt.classList.add('spacer');
        this.menu.appendChild(elt);
    }

    public reposition() {
        const rect = this.menu.getBoundingClientRect();
        if (rect.y + rect.height > window.innerHeight) {
            this.menu.style.top = (this.e.pageY - rect.height) + 'px';
        }
    }
}

export default class MenuManager {

    private activeMenu: Menu | undefined = undefined;
    private contextMenu: ContextMenu | undefined = undefined;
    private stack: Array<MenuEvent> = [];

    public isOpen(): boolean { return this.activeMenu !== undefined || this.contextMenu !== undefined; }
    public currentPage(): number { return this.activeMenu === undefined ? -1 : this.activeMenu.popup.querySelectorAll('.page').length - 1; }

    public open(mname: string): Menu | undefined {
        if (this.activeMenu !== undefined) return;
        const menu = this.menus.get(mname);
        if (menu === undefined) return;
        menu.open();
        this.activeMenu = menu;
        this.menuevent(menu, 'open');
        return menu;
    }

    public close() {
        if (this.activeMenu !== undefined) {
            const menu = this.activeMenu;
            const pages = menu.popup.querySelectorAll('.page');
            if (pages.length > 1) this.pop(pages[0]);
            else {
                if (menu.popup.classList.contains('nobase')) this.pop(pages[0]);
                menu.close();
                this.activeMenu = undefined;
                this.menuevent(menu, 'close');
            }
        }
    }

    public newContextMenu(e: MouseEvent, onclose: () => void): ContextMenu | undefined {
        if (this.contextMenu !== undefined) return undefined;
        this.contextMenu = new ContextMenu(e, () => {
            this.contextMenu = undefined;
            onclose();
        });
        return this.contextMenu;
    }

    public closeContextMenu() {
        this.contextMenu?.close();
    }

    public confirm(msg: string, btns: Array<[string, () => void]>) {
        const menu = this.open('confirm');
        if (menu === undefined) return;
        menu.popup.querySelector('#confmsg')!.textContent = msg;
        menu.popup.querySelector('#confbtn')!.textContent = '';
        for (const [lbl, cb] of btns) {
            const btn = document.createElement('button');
            btn.textContent = lbl;
            btn.addEventListener('click', () => {
                this.close();
                cb();
            });
            menu.popup.querySelector('#confbtn')!.appendChild(btn);
        }
    }

    public ietool(initVal: string, cb: (s: string) => void) {
        const menu = this.open('ietool');
        if (menu === undefined) return;
        const elt = menu.inputs.get('value') as HTMLTextAreaElement;
        elt.value = initVal;
        elt.focus();
        elt.select();

        menuevents.set('ietool-go', (manager: MenuManager, menu: Menu) => {
            cb(elt.value);
            manager.gf.toolbox.save();
            manager.close();
        });
    }

    public init_addtool<T>(fn: (_: HTMLElement) => T): T {
        const menu = this.menus.get('addtool');
        if (menu === undefined) return fn(document.createElement('div')); // TODO
        return fn(menu.popup.querySelector('#actions')!);
    }

    public addtool(box: Toolbox.Toolbox, entry: Toolbox.ToolboxEntry | undefined) {

        const menu = this.open('addtool');
        if (menu === undefined) return;
        const elt = menu.inputs.get('binding') as HTMLTextAreaElement;
        const btn = menu.inputs.get('go') as HTMLInputElement;
        elt.classList.remove('conflict');
        this.gf.toolbox.toolMenu.clearActive();

        if (entry === undefined) {
            elt.value = '';
            resolve = undefined;
            btn.textContent = 'add';
        } else {
            elt.value = entry.tbind.describe();
            resolve = entry.tbind;
            btn.textContent = 'save edits';
            this.setSelectedTool(this.gf.toolbox.toolMenu, entry.tparam);
        }

        const setres = (b: Toolbox.Bind, target: HTMLInputElement) => {
            target.value = b.describe();
            const conflict = b.tbind !== entry?.tbind?.tbind && box.hasBind(b);
            target.classList.toggle('conflict', conflict);
            resolve = conflict ? undefined : b;
        };

        menuevents.set('addtool-bindmouse', (manager: MenuManager, menu: Menu, e: MouseEvent, target: HTMLInputElement) => {
            if (e.button !== 0) e.preventDefault();
            setres(new Toolbox.Bind(e.button), target);
        });

        menuevents.set('addtool-bindkey', (manager: MenuManager, menu: Menu, e: KeyboardEvent, target: HTMLInputElement) => {
            e.preventDefault();
            setres(new Toolbox.Bind(e.key), target);
        });

        menuevents.set('addtool-bindwheel', (manager: MenuManager, menu: Menu, e: WheelEvent, target: HTMLInputElement) => {
            setres(new Toolbox.Bind(e.deltaY < 0), target);
        });

        menuevents.set('addtool-go', (manager: MenuManager, menu: Menu) => {
            if (resolve === undefined) {
                Courier.alert('please pick an available binding for this tool');
                return;
            }

            const tool = manager.getSelectedTool(this.gf.toolbox.toolMenu, menu.popup);
            if (tool === undefined) return;

            if (entry === undefined) {
                box.addBind(resolve, tool[0], tool[1]);
            } else {
                entry.replace(resolve, tool[0], tool[1]);
            }

            manager.gf.toolbox.saveRefresh();
            manager.close();
        });

    }

    public setSelectedTool(toolMenu: Toolbox.ToolMenu, tparam: string) {
        const menuItem = toolMenu.lookup.get(tparam.split(':')[0]);
        if (menuItem === undefined) {
            console.error('no menu item in setSelectedTool??', toolMenu, tparam);
        } else {
            menuItem.element.classList.add('addtool-active');
            menuItem.element.scrollIntoView();
            menuItem.load(tparam.slice(tparam.indexOf(':')+1));
        }
    }

    public getSelectedTool(toolMenu: Toolbox.ToolMenu, cont: HTMLElement): [string, Tool.Tool] | undefined {
        const el = cont.querySelector('.addtool-active') as HTMLElement | null;
        if (!el) {
            Courier.alert('please pick an action for this tool');
            return;
        }

        const menuItem = toolMenu.lookup.get(el.dataset.tool!);
        if (menuItem === undefined) return;

        const tparam = menuItem.save();
        const tool = menuItem.fromHTML();
        if (tool === undefined) return;

        return [tparam, tool];
    }

    public push<T>(btnText: string, fn: (page: HTMLElement, cont: HTMLElement) => T, cb: (ret: T, cont: HTMLElement) => boolean): T | undefined {
        const menu = this.activeMenu;
        if (menu === undefined) return;

        const page = document.createElement('div');
        page.classList.add('page');
        menu.popup.prepend(page);

        const cont = document.createElement('div');
        page.append(cont);
        const ret = fn(page, cont);

        const btn = document.createElement('button');
        btn.textContent = btnText;
        btn.addEventListener('click', e => {
            if (cb(ret, cont)) {
                // this logic is a little tricky, be warned
                if (menu.popup.classList.contains('nobase') && this.currentPage() === 0) this.close();
                else this.pop(page);
            }
        });
        page.append(btn);

        return ret;
    }

    private pop(page: Element) {
        page.dispatchEvent(new CustomEvent('pageclose'));
        page.remove();
    }

    private readonly menus: Map<string, Menu> = new Map();
    public readonly state: Map<string, string> = new Map();

    constructor(public gf: Gratility.Frontend, public gb: Gratility.Backend, btns: Array<HTMLElement>, popups: Array<HTMLElement>, states: Array<HTMLElement>) {
        for (const btn of btns) {
            btn.addEventListener('click', () => {
                btn.blur();
                if (this.open(btn.dataset.menu as string)) return;
                const fn = menuactions.get(btn.dataset.menu as string);
                if (fn !== undefined) fn(this);
            });
        }

        for (const popup of popups) {
            const menu = new Menu(
                popup.dataset.menu as string,
                popup,
                new Map((Array.from(popup.getElementsByClassName('menuinput')) as Array<HTMLElement>).map(ipt => {

                    const evs = ipt.dataset.event;
                    if (evs !== undefined) {
                        for (const ev of evs.split(';')) {
                            const [k, v] = ev.split('=');
                            ipt.addEventListener(k, e => {
                                this.menuevent(menu, v, e, ipt);
                            });
                        }
                    }

                    const chevs = ipt.dataset.events;
                    if (chevs !== undefined) {
                        for (const chev of chevs.split('&')) {
                            const [sel, subevs] = chev.split('@');
                            for (const ch of Array.from(popup.querySelectorAll(sel))) {
                                for (const subev of subevs.split(';')) {
                                    const [k, v] = subev.split('=');
                                    ch.addEventListener(k, e => {
                                        this.menuevent(menu, v, e, ch);
                                    });
                                }
                            }
                        }
                    }

                    return [ipt.dataset.menu as string, ipt];
                }))
            );
            this.menus.set(popup.dataset.menu as string, menu);

            const close = document.createElement('div');
            close.textContent = '×';
            close.className = 'menuclose';
            close.addEventListener('click', () => {
                this.close();
            });
            popup.appendChild(close);
        }

        for (const state of states) {
            // TODO refactor stuff in input.ts + this
            if (state.classList.contains('multisel')) {
                const k = state.dataset.menu!;
                const any = state.classList.contains('any');
                const children = Array.from(state.children) as Array<HTMLElement>;
                for (const child of children) {
                    child.addEventListener('click', () => {
                        if (!any) for (const ch of children) ch.classList.remove('active');
                        child.classList.toggle('active');
                        this.state.set(k, children
                            .filter(ch => ch.classList.contains('active'))
                            .map(ch => ch.dataset.multisel)
                            .join('|'));
                    });
                }

                if (any) {
                    this.state.set(k, '');
                } else {
                    children[0].classList.add('active');
                    this.state.set(k, children[0].dataset.multisel!);
                }
            }
        }
    }

    public menuevent(menu: Menu, ev: string,
                     e: Event | undefined = undefined,
                     target: Element | undefined = undefined) {
        const fn = menuevents.get(`${menu.name}-${ev}`);
        if (fn !== undefined) fn(this, menu, e as never, target as never);
    }

}
