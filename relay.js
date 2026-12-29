// Online play through public MQTT relays (WebSocket). No direct device-to-device link, so no STUN/TURN needed.
// Offers the small part of the PeerJS "Peer" API that script.js uses. Messages are encrypted with the room code.
(() => {
    // Several relays are tried at once. The first one uses port 443, which almost every network allows;
    // the others use ports that some school/office networks block.
    const DEFAULT_BROKERS = [
        'wss://mqtt.eclipseprojects.io:443/mqtt',
        'wss://broker.emqx.io:8084/mqtt',
        'wss://broker.hivemq.com:8884/mqtt',
        'wss://test.mosquitto.org:8081',
    ];

    // One place that turns a connection error into a message people can act on.
    window.relayErrorText = (e) => {
        const t = e && e.type;
        if (t === 'peer-unavailable') return 'Room not found. Check the code, and make sure the host is waiting.';
        if (t === 'lib') return 'The connection library could not load. Refresh the page with Ctrl+Shift+R. If it keeps happening, make sure mqtt.min.js was uploaded with the game.';
        if (t === 'insecure') return 'Online play needs a secure page. Open the game with an https:// link (GitHub Pages or a dev tunnel), or use LAN mode.';
        if (t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed') return 'Cannot reach the relay servers. Your network may be blocking them: try mobile data or a phone hotspot.';
        return 'Error: ' + ((e && (e.message || e.type)) || 'unknown');
    };
    const enc = new TextEncoder(), dec = new TextDecoder();

    class Emitter {
        constructor() { this.h = {}; }
        on(e, f) { (this.h[e] ||= []).push(f); return this; }
        once(e, f) { const g = (x) => { this.h[e] = this.h[e].filter((y) => y !== g); f(x); }; return this.on(e, g); }
        emit(e, x) { (this.h[e] || []).slice().forEach((f) => f(x)); }
    }

    async function makeRoom(name) {
        // LAN mode uses the relay on the host PC; plain http pages have no crypto.subtle, and nothing leaves the network.
        if (window.TTT_CONFIG && window.TTT_CONFIG.plain) return { topic: 'ttt-relay/' + name };
        const hex = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
        const key = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode('key:' + name)), 'AES-GCM', false, ['encrypt', 'decrypt']);
        return { topic: 'ttt-relay/' + (await hex('topic:' + name)).slice(0, 32), key };
    }

    class Conn extends Emitter {
        constructor(peer, room, remote, client) {
            super();
            Object.assign(this, { peer, room, remote, client, open: false, closed: false, out: 0, last: 0, seen: Date.now() });
            this.timer = setInterval(() => {
                if (!this.open) return;
                if (Date.now() - this.seen > 45000) return this.finish();
                this.post({ t: 'ping' });
            }, 5000);
        }
        post(m) { this.peer.publish(this.client, this.room, { ...m, to: this.remote }); }
        send(d) { if (this.open) this.post({ t: 'd', n: ++this.out, d }); }
        start() { if (!this.open && !this.closed) { this.open = true; this.seen = Date.now(); this.emit('open'); } }
        finish() { if (this.closed) return; this.closed = true; this.open = false; clearInterval(this.timer); clearInterval(this.hello); this.emit('close'); }
        close() { if (this.closed) return; this.post({ t: 'bye' }); this.finish(); }
    }

    window.Peer = class extends Emitter {
        constructor(customId) {
            super();
            this.id = undefined;
            this.me = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16)).join('-');
            this.hosting = customId;
            this.open = this.destroyed = this.disconnected = false;
            this.conns = [];
            this.rooms = new Map();
            this.queue = Promise.resolve();
            this.sending = Promise.resolve();
            this.failed = {};
            const bail = (type, message) => setTimeout(() => { if (!this.destroyed) this.emit('error', { type, message }); }, 0);
            if (!window.mqtt) { bail('lib', 'mqtt library missing'); return; }
            if (!(window.TTT_CONFIG && window.TTT_CONFIG.plain) && !(window.crypto && window.crypto.subtle)) { bail('insecure', 'no crypto.subtle (not a secure page)'); return; }
            const urls = (window.TTT_CONFIG && window.TTT_CONFIG.brokers) || DEFAULT_BROKERS;
            const ready = customId ? makeRoom(customId) : Promise.resolve(null);
            ready.then((room) => {
                if (this.destroyed) return;
                if (room) this.rooms.set(room.topic, room);
                this.clients = urls.map((url) => {
                    const c = window.mqtt.connect(url, { reconnectPeriod: 2000, connectTimeout: 8000 });
                    c.on('message', (topic, bytes) => { this.queue = this.queue.then(() => this.receive(c, topic, bytes)).catch(() => {}); });
                    c.on('connect', () => {
                        const done = () => { if (!this.open && !this.destroyed) { this.open = true; this.id = customId || this.me; this.emit('open', this.id); } };
                        if (room) c.subscribe(room.topic, { qos: 1 }, done); else done();
                    });
                    c.on('error', (e) => { this.failed[url] = e.message; console.warn(url, e.message); });
                    c.on('connect', () => { delete this.failed[url]; });
                    return c;
                });
            }).catch((e) => this.emit('error', e));
            this.watchdog = setTimeout(() => { if (!this.open && !this.destroyed) { console.warn('No relay reachable:', this.failed); this.emit('error', { type: 'network', failed: this.failed }); } }, 14000);
            this.onHide = () => this.destroy();
            window.addEventListener('pagehide', this.onHide);
        }

        publish(client, room, msg) {
            this.sending = this.sending.then(async () => {
                if (!room.key) { client.publish(room.topic, JSON.stringify({ ...msg, f: this.me }), { qos: 1 }); return; }
                const iv = crypto.getRandomValues(new Uint8Array(12));
                const body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, room.key, enc.encode(JSON.stringify({ ...msg, f: this.me })));
                const out = new Uint8Array(12 + body.byteLength);
                out.set(iv);
                out.set(new Uint8Array(body), 12);
                client.publish(room.topic, out, { qos: 1 });
            }).catch((e) => console.warn(e));
        }

        async receive(client, topic, bytes) {
            const room = this.rooms.get(topic);
            if (!room || this.destroyed) return;
            const plain = room.key ? await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, room.key, bytes.slice(12)) : bytes;
            const m = JSON.parse(dec.decode(plain));
            if (m.f === this.me || (m.to && m.to !== this.me)) return;
            this.conns = this.conns.filter((c) => !c.closed);
            let conn = this.conns.find((c) => c.room.topic === topic && (c.remote === m.f || !c.remote));
            if (m.t === 'hi') {
                if (!this.hosting) return;
                if (conn) { if (conn.client === client) conn.post({ t: 'ok' }); return; }
                conn = new Conn(this, room, m.f, client);
                this.conns.push(conn);
                conn.post({ t: 'ok' });
                this.emit('connection', conn);
                if (!conn.closed) setTimeout(() => conn.start(), 0);
                return;
            }
            if (!conn) return;
            if (m.t === 'ok') {
                if (conn.remote) return;
                conn.remote = m.f;
                conn.client = client;
                clearInterval(conn.hello);
                conn.start();
                return;
            }
            conn.seen = Date.now();
            if (m.t === 'bye') conn.finish();
            else if (m.t === 'd' && m.n > conn.last) { conn.last = m.n; conn.emit('data', m.d); }
        }

        // Guest side: say hello on every relay until the host answers on one of them.
        connect(remoteId) {
            const conn = new Conn(this, null, null, null);
            conn.send = (d) => { if (conn.open) conn.post({ t: 'd', n: ++conn.out, d }); };
            makeRoom(remoteId).then((room) => {
                if (conn.closed || this.destroyed) return;
                conn.room = room;
                this.rooms.set(room.topic, room);
                this.conns.push(conn);
                const hello = () => this.clients.filter((c) => c.connected).forEach((c) => c.subscribe(room.topic, { qos: 1 }, () => {
                    if (!conn.remote && !conn.closed) this.publish(c, room, { t: 'hi' });
                }));
                conn.hello = setInterval(hello, 1500);
                hello();
                setTimeout(() => {
                    if (conn.remote || conn.closed) return;
                    conn.finish = () => {};
                    clearInterval(conn.hello);
                    this.emit('error', { type: 'peer-unavailable' });
                }, 12000);
            });
            conn.close = () => {
                if (conn.closed) return;
                if (conn.remote) conn.post({ t: 'bye' });
                Conn.prototype.finish.call(conn);
            };
            return conn;
        }

        reconnect() {}
        destroy() {
            if (this.destroyed) return;
            this.conns.forEach((c) => c.close());
            this.destroyed = true;
            this.open = false;
            clearTimeout(this.watchdog);
            window.removeEventListener('pagehide', this.onHide);
            this.sending.then(() => (this.clients || []).forEach((c) => c.end()));
        }
    };
})();
