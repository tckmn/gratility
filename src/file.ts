import * as Data from './data.js';
import * as Courier from './courier.js';
import * as Stamp from './stamp.js';

export enum Schema { LOCAL, SERVER }

export class Filename {
    public constructor(public schema: Schema, public filename: string, public title: string) {}
    public stringify(): string { return JSON.stringify({ s: this.schema, f: this.filename, t: this.title }); }
    static destringify(s: string) { const o = JSON.parse(s); return new Filename(o.s, o.f, o.t); }
}

abstract class CurrentFile {
    abstract readonly schema: Schema;
    abstract recv(change: Data.Change): void;
    abstract unsavedChanges(): boolean;
    shutdown() {}
    message(msg: ArrayBuffer) { for (const ch of Data.deserializeChanges(new Uint8Array(msg))) this.data.perform(ch); }
    // this should only exist on ServerFile but alas we don't have strong enough type theory
    cbWS(val: boolean) {}

    constructor(public readonly f: Filename, protected readonly data: Data.DataManager) {}
}

class LocalFile extends CurrentFile {
    public readonly schema: Schema = Schema.LOCAL;
    private saveTimeout: ReturnType<typeof setTimeout> | undefined = undefined;
    private staged: boolean = false;
    private dirty: boolean = false;
    private readonly channel: BroadcastChannel;
    constructor(
        f: Filename, data: Data.DataManager,
        private readonly db: IDBDatabase
    ) {
        super(f, data);
        this.channel = new BroadcastChannel(f.filename);
        this.channel.onmessage = e => this.message(e.data);
    }
    private save() {
        const tr = this.db.transaction(['docs'], 'readwrite');
        tr.oncomplete = () => {
            this.staged = false;
            if (this.dirty) {
                this.dirty = false;
                this.saveTimeout = setTimeout(() => this.save(), 1000);
            } else this.saveTimeout = undefined;
        };
        tr.objectStore('docs').put(Data.serializeStamp(this.data.listcells()), this.f.filename);
        this.staged = true;
    }
    recv(change: Data.Change) {
        this.channel.postMessage(Data.serializeChanges([change]));
        if (this.saveTimeout === undefined) {
            this.saveTimeout = setTimeout(() => this.save(), 1000);
        } else {
            if (this.staged) this.dirty = true;
        }
    }
    unsavedChanges() { return this.saveTimeout !== undefined; }
    shutdown() {
        this.channel.close();
        if (this.saveTimeout !== undefined) {
            clearTimeout(this.saveTimeout);
            this.save();
        }
    }
}

class ServerFile extends CurrentFile {
    public readonly schema: Schema = Schema.SERVER;
    constructor(
        f: Filename, data: Data.DataManager,
        private readonly ws: WebSocket,
        private readonly cb: (_: boolean) => void
    ) { super(f, data); }
    recv(change: Data.Change) {
        this.ws.send(Data.serializeChanges([change]));
    }
    unsavedChanges() { return false; }
    cbWS(val: boolean) { this.cb(val); }
}

export class FileManager {

    private readonly available: { [key in Schema]: boolean } = { [Schema.LOCAL]: false, [Schema.SERVER]: false };
    private readonly emoji: { [key in Schema]: string } = { [Schema.LOCAL]: '🏠', [Schema.SERVER]: '🌐' };
    private waiting: [Filename, boolean] | undefined = undefined;

    private ws: WebSocket | undefined = undefined;
    private db: IDBDatabase | undefined = undefined;

    private currentFile: CurrentFile | undefined = undefined;
    private pendingFile: CurrentFile | undefined = undefined;

    public localFiles: Array<[string, string]> = [];
    public serverFiles: Array<[string, string]> = [];

    public constructor(private readonly fileCont: HTMLElement,
                       private readonly serverCont: HTMLElement,
                       private readonly data: Data.DataManager) {
        this.connectDB();
        this.connectWS(
            localStorage.serverOverride || (location.protocol === 'file:' ? 'ws://localhost:4784/' : 'wss://gratility.tck.mn/ws/'),
            localStorage.token ? { m: 'token', token: localStorage.token } : undefined
        );
        if (location.search) {
            this.open(Filename.destringify(atob(location.search.slice(1))));
        } else if (localStorage.lastfile) {
            this.open(Filename.destringify(localStorage.lastfile));
        }
    }

    private setText(s: string) { this.fileCont.firstElementChild!.textContent = s; }
    private setSetting(b: boolean) { this.fileCont.classList.toggle('setting', b); }
    public getURL(): string | undefined {
        if (this.currentFile === undefined) return;
        return location.href.split('?')[0] + '?' + btoa(this.currentFile.f.stringify());
    }
    public sendWS(msg: any) {
        if (this.ws === undefined) Courier.alert('not connected to server');
        else this.ws.send(JSON.stringify(msg));
    }

    private connectWS(url: string, initmsg: any) {
        this.ws = new WebSocket(url);
        this.ws.binaryType = 'arraybuffer';
        this.ws.addEventListener('open', () => {
            this.serverCont.classList.remove('nc', 'dc');
            this.serverCont.classList.add('c');
            if (initmsg !== undefined) this.ws?.send(JSON.stringify(initmsg));
            this.onopen(Schema.SERVER);
        });
        this.ws.addEventListener('error', () => {
            this.serverCont.classList.remove('nc', 'c');
            this.serverCont.classList.add('dc');
            Courier.alert('server connection failed');
            this.ws = undefined;
            this.onclose(Schema.SERVER);
        });
        this.ws.addEventListener('close', () => {
            this.serverCont.classList.remove('nc', 'c');
            this.serverCont.classList.add('dc');
            Courier.alert('server connection lost');
            this.ws = undefined;
            this.onclose(Schema.SERVER);
        });
        this.ws.addEventListener('message', this.message.bind(this));
    }

    private connectDB() {
        const req = window.indexedDB.open('gratility', 1);
        req.onsuccess = (ev) => {
            this.db = (ev.target as IDBRequest).result;
            this.readLocalFiles(() => this.onopen(Schema.LOCAL));
        };
        req.onerror = () => {
            Courier.alert('local database connection failed');
            this.db = undefined;
            this.onclose(Schema.LOCAL);
        };
        req.onupgradeneeded = (ev: IDBVersionChangeEvent) => {
            this.db = (ev.target as IDBRequest).result;
            this.db!.createObjectStore('docs');
        };
    }

    private readLocalFiles(cb: () => void) {
        this.db!.transaction(['docs'], 'readonly').objectStore('docs').get('files').onsuccess = (ev: Event) => {
            const res = (ev.target as IDBRequest).result;
            if (res) this.localFiles = res;
            cb();
        };
    }

    private message(msg: MessageEvent<any>) {
        if (!(msg.data instanceof ArrayBuffer)) {
            const json = JSON.parse(msg.data);
            if (json.alert !== undefined) Courier.alert(json.alert);
            if (json.token !== undefined) localStorage.token = json.token;
            if (json.doclist !== undefined) this.serverFiles = json.doclist.map((x: any) => [x.name, x.title]);
            if (json.cbfail !== undefined && this.pendingFile?.schema === Schema.SERVER) {
                this.revert();
                this.pendingFile.cbWS(false);
            }
        } else if (this.pendingFile?.schema === Schema.SERVER) {
            this.finalize();
            Stamp.unsafeWrap(Data.deserializeStamp(new Uint8Array(msg.data))).apply(this.data, 0, 0, true);
            this.pendingFile.cbWS(true);
        } else if (this.currentFile?.schema === Schema.SERVER) {
            this.currentFile.message(msg.data);
        }
    }

    private openLocal(f: Filename, cb: (_: boolean) => void) {
        if (this.db === undefined) { Courier.alert('missing indexeddb connection'); return; }
        if (this.pend(new LocalFile(f, this.data, this.db))) return;
        const req = this.db.transaction(['docs'], 'readonly').objectStore('docs').get(f.filename);
        req.onsuccess = (ev: Event) => {
            const res = (ev.target as IDBRequest).result;
            this.finalize();
            if (res !== undefined) {
                Stamp.unsafeWrap(Data.deserializeStamp(res)).apply(this.data, 0, 0, true);
            } else {
                Courier.alert('warning: file is blank');
            }
            cb(true);
        };
        req.onerror = () => { Courier.alert('failed to open local file (error)'); this.revert(); cb(false); };
    }

    private newLocal(f: Filename, cb: (_: boolean) => void) {
        if (this.db === undefined) { Courier.alert('missing indexeddb connection'); return; }
        const db = this.db;
        if (this.pend(new LocalFile(f, this.data, db))) return;
        this.readLocalFiles(() => {
            this.localFiles.push([f.filename, f.title]);
            const tr = db.transaction(['docs'], 'readwrite');
            tr.oncomplete = () => { this.finalize(); cb(true); };
            tr.onerror = () => { Courier.alert('failed to create local file (error)'); this.revert(); cb(false); };
            tr.onabort = () => { Courier.alert('failed to create local file (abort)'); this.revert(); cb(false); };
            tr.objectStore('docs').put(this.localFiles, 'files');
        });
    }

    private openRemote(f: Filename, cb: (_: boolean) => void) {
        if (this.ws === undefined) { Courier.alert('missing ws server connection'); return; }
        if (this.pend(new ServerFile(f, this.data, this.ws, cb))) return;
        this.ws.send(JSON.stringify({ m: 'open', name: f.filename }));
    }

    private newRemote(f: Filename, cb: (_: boolean) => void) {
        if (this.ws === undefined) { Courier.alert('missing ws server connection'); return; }
        if (this.pend(new ServerFile(f, this.data, this.ws, cb))) return;
        this.ws.send(JSON.stringify({ m: 'new', name: f.filename, title: f.title }));
    }

    public open(f: Filename, createNew: boolean = false) {
        const docname = this.emoji[f.schema] + ' ' + f.title;
        if (this.available[f.schema]) {
            if (createNew) f.filename = crypto.randomUUID();
            this.setText(`${createNew ? 'creating' : 'opening'} ${docname}...`);
            this.setSetting(false);
            (createNew
                ? f.schema === Schema.LOCAL ? this.newLocal : this.newRemote
                : f.schema === Schema.LOCAL ? this.openLocal : this.openRemote).bind(this)(f, success => {
                this.setText(success ? docname : `failed to ${createNew ? 'create' : 'open'} ${docname}`);
                this.setSetting(success);
                if (success) localStorage.lastfile = f.stringify();
            });
        } else {
            this.waiting = [f, createNew];
        }
    }

    private pend(f: CurrentFile): boolean {
        if (this.pendingFile !== undefined) { Courier.alert("there's already a pending file"); return true; }
        if (this.waiting !== undefined) this.waiting = undefined;
        this.pendingFile = f;
        return false;
    }

    private finalize() {
        this.currentFile?.shutdown();
        this.currentFile = this.pendingFile;
        this.pendingFile = undefined;
        this.data.clear();
    }

    private revert() {
        // TODO do something here
        // should it go back to previous document?
        // should it go to a not-saving-changes state?
    }

    public frozen() {
        return this.pendingFile !== undefined;
    }

    public onopen(t: Schema) {
        this.available[t] = true;
        if (this.waiting !== undefined && this.available[this.waiting[0].schema]) {
            this.open(this.waiting[0], this.waiting[1]);
            this.waiting = undefined;
        }
    }

    public onclose(t: Schema) {
        this.available[t] = false;
    }

    public recv(change: Data.Change) {
        this.currentFile?.recv(change);
    }

    public unsavedChanges(): boolean {
        return this.currentFile?.unsavedChanges() ?? false;
    }

}
