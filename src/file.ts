import * as Data from './data.js';
import * as Courier from './courier.js';
import * as Stamp from './stamp.js';

export enum Schema { LOCAL, SERVER }

export class File {
    public constructor(public schema: Schema, public filename: string, public title: string) {}
    public stringify(): string { return JSON.stringify({ s: this.schema, f: this.filename, t: this.title }); }
    static destringify(s: string) { const o = JSON.parse(s); return new File(o.s, o.f, o.t); }
}

export class FileManager {

    private readonly available: { [key in Schema]: boolean } = { [Schema.LOCAL]: false, [Schema.SERVER]: false };
    private readonly emoji: { [key in Schema]: string } = { [Schema.LOCAL]: '🏠', [Schema.SERVER]: '🌐' };
    private pending: [File, boolean] | undefined = undefined;

    private ws: WebSocket | undefined = undefined;
    private wscb: (_: boolean) => void = ()=>{};
    private db: IDBDatabase | undefined = undefined;
    private dbto: ReturnType<typeof setTimeout> | undefined = undefined;

    private currentDocument: Schema | undefined = undefined;
    // this is meaningful exactly when currentDocument is LOCAL (and in that case should always be string)
    // maybe there is some type theoretic nonsense to be done here,
    // i really just wnat a dependent type
    private localName: string | undefined = undefined;

    public localFiles: Array<[string, string]> = [];
    public serverFiles: Array<[string, string]> = [];

    public constructor(private readonly fileCont: HTMLElement,
                       private readonly serverCont: HTMLElement,
                       private readonly data: Data.DataManager) {
        this.connectDB();
        this.connectWS(
            localStorage.serverOverride || (location.protocol === 'file:' ? 'ws://localhost:4784/' : 'wss://gratility.tck.mn/ws/'),
            localStorage.token ? { m: 'token', token: localStorage.token } : undefined);
        if (location.search) {
            this.open(File.destringify(atob(location.search.slice(1))));
        } else if (localStorage.lastfile) {
            this.open(File.destringify(localStorage.lastfile));
        }
    }

    private setText(s: string) { this.fileCont.firstElementChild!.textContent = s; }
    private setSetting(b: boolean) { this.fileCont.classList.toggle('setting', b); }
    public getURL() { return location.href.split('?')[0] + '?' + btoa(localStorage.lastfile); } // TODO bad
    public sendWS(msg: any) { if (this.ws === undefined) Courier.alert('not connected to server'); else this.ws?.send(JSON.stringify(msg)); }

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
            if (json.wscb !== undefined) { this.wscb(json.wscb); this.wscb = ()=>{}; } // TODO same fail consideration as local
            if (json.doclist !== undefined) this.serverFiles = json.doclist.map((x: any) => [x.name, x.title]);
        } else if (this.currentDocument === Schema.SERVER) {
            for (const ch of Data.deserializeChanges(new Uint8Array(msg.data))) {
                this.data.perform(ch);
            }
        } else {
            this.data.clear();
            this.data.frozen = false;
            Stamp.unsafeWrap(Data.deserializeStamp(new Uint8Array(msg.data))).apply(this.data, 0, 0, true);
            this.wscb(true);
            this.wscb = ()=>{};
            this.currentDocument = Schema.SERVER;
        }
    }

    // TODO all of the below should make sure current doc is saved first

    private openLocal(f: File, cb: (_: boolean) => void) {
        this.data.frozen = true;
        // TODO check db existence (here and below)
        // TODO unfreeze when these fail
        // should it go back to previous document?
        // should it go to a not-saving-changes state?
        const req = this.db!.transaction(['docs'], 'readonly').objectStore('docs').get(f.filename);
        req.onsuccess = (ev: Event) => {
            const res = (ev.target as IDBRequest).result;
            this.data.clear();
            this.data.frozen = false;
            if (res !== undefined) {
                Stamp.unsafeWrap(Data.deserializeStamp(res)).apply(this.data, 0, 0, true);
            } else {
                Courier.alert('warning: file is blank');
            }
            this.currentDocument = Schema.LOCAL;
            this.localName = f.filename;
            cb(true);
        };
        req.onerror = () => { Courier.alert('failed to open local file (error)'); cb(false); };
    }

    private newLocal(f: File, cb: (_: boolean) => void) {
        this.data.frozen = true;
        this.readLocalFiles(() => {
            this.localFiles.push([f.filename, f.title]);
            const tr = this.db!.transaction(['docs'], 'readwrite');
            tr.oncomplete = () => {
                this.data.clear();
                this.data.frozen = false;
                this.currentDocument = Schema.LOCAL;
                this.localName = f.filename;
                cb(true);
            };
            tr.onerror = () => { Courier.alert('failed to create local file (error)'); cb(false); };
            tr.onabort = () => { Courier.alert('failed to create local file (abort)'); cb(false); };
            tr.objectStore('docs').put(this.localFiles, 'files');
        });
    }

    private openRemote(f: File, cb: (_: boolean) => void) {
        this.data.frozen = true;
        this.currentDocument = undefined;
        // TODO check ws existence here and below
        this.wscb = cb;
        this.ws?.send(JSON.stringify({ m: 'open', name: f.filename }));
    }

    private newRemote(f: File, cb: (_: boolean) => void) {
        this.data.frozen = true;
        this.currentDocument = undefined;
        this.wscb = cb;
        this.ws?.send(JSON.stringify({ m: 'new', name: f.filename, title: f.title }));
    }

    public open(f: File, createNew: boolean = false) {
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
            this.pending = [f, createNew];
        }
    }

    public onopen(t: Schema) {
        this.available[t] = true;
        if (this.pending !== undefined && this.available[this.pending[0].schema]) {
            this.open(this.pending[0], this.pending[1]);
        }
    }

    public onclose(t: Schema) {
        this.available[t] = false;
    }

    public recv(change: Data.Change) {
        if (this.currentDocument === Schema.SERVER) {
            this.ws?.send(Data.serializeChanges([change]));
        } else if (this.currentDocument === Schema.LOCAL) {
            if (this.dbto === undefined) this.dbto = setTimeout(() => {
                // TODO what happens if a change occurs during the transaction
                const tr = this.db!.transaction(['docs'], 'readwrite');
                tr.oncomplete = () => { this.dbto = undefined; };
                tr.objectStore('docs').put(Data.serializeStamp(this.data.listcells()), this.localName);
            }, 1000);
        }
    }

    public unsavedChanges(): boolean {
        return this.currentDocument === Schema.LOCAL && this.dbto !== undefined;
    }

}
