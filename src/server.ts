import WebSocket, { WebSocketServer } from 'ws';
import fs from 'node:fs';
import crypto from 'node:crypto';
import sqlite from 'node:sqlite';

import * as Data from './data.js';
import * as Stamp from './stamp.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const WRANGLER_INTERVAL = 1000 * 10;
const WRANGLER_TIMEOUT = 1000 * 60 * 30;

class FileState {
    public clients: Set<WebSocket> = new Set();
    public data: Data.DataManager | undefined = new Data.DataManager();

    constructor(private readonly name: string, public updated: number, client: WebSocket) {
        this.loadFromFile();
        this.addClient(client);
    }

    public addClient(client: WebSocket) {
        this.clients.add(client);
        this.sendInitialMessage(client);
    }

    public delClient(client: WebSocket) {
        this.clients.delete(client);
    }

    public sendInitialMessage(client: WebSocket) {
        client.send(Data.serializeStamp(this.getData().listcells()));
    }

    public gc() {
        this.data = undefined;
    }

    // invariant: only called when data is not undefined
    private loadFromFile() {
        Stamp.unsafeWrap(Data.deserializeStamp(new Uint8Array(fs.readFileSync(`serverdata/files/${this.name}`)))).apply(this.data!, 0, 0, true);
    }

    public getData() {
        if (this.data === undefined) {
            this.data = new Data.DataManager();
            this.loadFromFile();
        }
        return this.data;
    }
}

class DataWrangler {
    private states: Map<string, FileState> = new Map();
    private lastUpdate: number = Date.now();
    constructor() { setInterval(() => this.upkeep(), WRANGLER_INTERVAL); }

    public get(client: WebSocket, name: string): FileState | undefined {
        const entry = this.states.get(name);
        if (entry === undefined) {
            if (!UUID_REGEX.test(name)) return undefined;
            try {
                const state = new FileState(name, this.lastUpdate, client);
                this.states.set(name, state);
                return state;
            } catch {
                return undefined;
            }
        } else {
            entry.addClient(client);
            return entry;
        }
    }

    public create(client: WebSocket, name: string): FileState {
        const state = new FileState(name, Date.now(), client);
        this.states.set(name, state);
        return state;
    }

    public upkeep() {
        const now = Date.now();
        for (const [name, state] of this.states) {
            if (state.updated > this.lastUpdate) {
                if (state.data === undefined) {
                    console.error("BAD: gc'd dirty state??");
                } else {
                    fs.writeFileSync(`serverdata/files/${name}`, Data.serializeStamp(state.data.listcells()));
                }
            } else if (state.clients.size === 0) {
                this.states.delete(name);
            } else if (state.updated < now - WRANGLER_TIMEOUT) {
                state.gc();
            }
        }
        this.lastUpdate = now;
    }
}

export function serve() {

    const wrangler = new DataWrangler();
    const wss = new WebSocketServer({ port: +fs.readFileSync('serverdata/port', 'utf-8') });

    const db = new sqlite.DatabaseSync('serverdata/db');
    db.exec(`
        CREATE TABLE IF NOT EXISTS accounts (
            uid INTEGER PRIMARY KEY,
            username TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            salt BLOB NOT NULL
        );
        CREATE TABLE IF NOT EXISTS tokens (
            token TEXT UNIQUE NOT NULL,
            uid INTEGER NOT NULL,
            date TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS documents (
            did INTEGER PRIMARY KEY,
            creator INTEGER NOT NULL,
            name TEXT UNIQUE NOT NULL,
            title TEXT NOT NULL,
            date TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS access (
            uid INTEGER NOT NULL,
            did INTEGER NOT NULL,
            access INTEGER NOT NULL
        );
    `);

    const mktoken = (uid: number) => {
        const token = crypto.randomUUID();
        db.prepare('INSERT INTO tokens (token, uid, date) VALUES (?, ?, ?)').run(token, uid, new Date().toISOString());
        return token;
    };

    wss.on('connection', (ws) => {
        let authenticated: number | undefined = undefined;
        let state: FileState | undefined = undefined;

        ws.on('close', () => state?.delClient(ws));
        ws.on('error', err => { state?.delClient(ws); console.error(err); });

        ws.on('message', (msg, isBinary) => {
            if (isBinary) {
                if (state !== undefined) {
                    for (const ch of Data.deserializeChanges(msg as Buffer<ArrayBuffer>)) {
                        state.getData().perform(ch);
                    }
                    state.clients.forEach(client => {
                        if (client !== ws && client.readyState === WebSocket.OPEN) {
                            client.send(msg, { binary: true });
                        }
                    });
                    state.updated = Date.now();
                } else {
                    ws.send(JSON.stringify({ alert: 'received change with no state??' }));
                }
            } else {
                // TODO types with sql are awful, surely there's a better way?
                const json = JSON.parse(msg as unknown as string);
                if (json.m === 'login') {
                    const res = db.prepare('SELECT uid, password, salt FROM accounts WHERE username = ?').get(json.username);
                    if (res === undefined) {
                        ws.send(JSON.stringify({ alert: 'no user with that username' }));
                    } else if (crypto.scryptSync(json.password, res.salt as any, 64).toString('hex') !== res.password) {
                        ws.send(JSON.stringify({ alert: 'incorrect password' }));
                    } else {
                        authenticated = res.uid as number;
                        const docs = db.prepare('SELECT name, title FROM documents WHERE creator = ?').all(authenticated);
                        ws.send(JSON.stringify({ alert: 'logged in!', token: mktoken(authenticated), doclist: docs }));
                    }
                } else if (json.m === 'register') {
                    if (fs.readFileSync('serverdata/register', 'utf-8')[0] === 'y') {
                        const salt = crypto.randomBytes(16);
                        const pwd = crypto.scryptSync(json.password, salt, 64).toString('hex');
                        try {
                            const res = db.prepare('INSERT INTO accounts (username, password, salt) VALUES (?, ?, ?) RETURNING uid').get(json.username, pwd, salt);
                            authenticated = res?.uid as number;
                            ws.send(JSON.stringify({ alert: 'account created!', token: mktoken(authenticated) }));
                        } catch (e) {
                            if ((e as any).errcode === 2067) {
                                ws.send(JSON.stringify({ alert: 'that username is already in use' }));
                            } else {
                                console.log(e); // TODO better logging
                                ws.send(JSON.stringify({ alert: 'could not create account' }));
                            }
                        }
                    } else {
                        ws.send(JSON.stringify({ alert: 'account creation is currently disabled' }));
                    }
                } else if (json.m === 'token') {
                    const res = db.prepare('SELECT uid FROM tokens WHERE token = ?').get(json.token);
                    if (res === undefined) {
                        ws.send(JSON.stringify({ token: '' }));
                    } else {
                        // TODO update token date?
                        authenticated = res.uid as number;
                        const docs = db.prepare('SELECT name, title FROM documents WHERE creator = ?').all(authenticated);
                        ws.send(JSON.stringify({ alert: 'logged in!', doclist: docs }));
                    }
                } else if (json.m === 'open') {
                    // TODO delClient logic here has to match revert() on frontend
                    state?.delClient(ws);
                    state = wrangler.get(ws, json.name);
                    if (state === undefined) ws.send(JSON.stringify({ alert: 'server file does not exist', cbfail: true }));
                } else if (json.m === 'new') {
                    state?.delClient(ws);
                    if (authenticated === undefined) ws.send(JSON.stringify({ alert: 'you must be logged in to create a server file', cbfail: true }));
                    else if (!json.title) ws.send(JSON.stringify({ alert: 'please provide a title', cbfail: true }));
                    else if (!json.name || !UUID_REGEX.test(json.name)) ws.send(JSON.stringify({ alert: 'misbehaving client?', cbfail: true }));
                    else {
                        let succeeded = false;
                        try {
                            db.prepare('INSERT INTO documents (creator, name, title, date) VALUES (?, ?, ?, ?)').run(authenticated, json.name, json.title, new Date().toISOString());
                            succeeded = true;
                        } catch (e) {
                            // this uuid is untrusted so could collide
                            if ((e as any).errcode === 2067) ws.send(JSON.stringify({ alert: 'server file uuid already exists??', cbfail: true }));
                            else ws.send(JSON.stringify({ alert: 'something very weird happened', cbfail: true }));
                        }

                        // kinda weird control flow cuz don't want errors here to be caught
                        // TODO update doclist
                        if (succeeded) {
                            state = wrangler.create(ws, json.name);
                        }
                    }
                }
            }
        });
    });

}
