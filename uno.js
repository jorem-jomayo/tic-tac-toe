// UNO for 2-10 players: offline against computers, or online (the host's browser deals and checks every move).
(() => {
    'use strict';
    const B = () => window.TTT_BRIDGE;
    const $ = (id) => document.getElementById(id);
    const COLORS = ['r', 'y', 'g', 'b'];
    const COLOR_NAME = { r: 'red', y: 'yellow', g: 'green', b: 'blue' };
    const MIN_PLAYERS = 2, MAX_PLAYERS = 10;
    const BOT_NAMES = ['Ada', 'Bolt', 'Cleo', 'Dash', 'Echo', 'Fox', 'Gus', 'Hex', 'Ivy'];

    // ---------- Rules (shared by the engine and the UI) ----------
    function buildDeck() {
        const deck = [];
        let id = 0;
        for (const c of COLORS) {
            deck.push({ id: id++, c, v: '0' });
            for (let k = 0; k < 2; k++) for (const v of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'S', 'R', 'D']) deck.push({ id: id++, c, v });
        }
        for (let k = 0; k < 4; k++) { deck.push({ id: id++, c: 'w', v: 'W' }); deck.push({ id: id++, c: 'w', v: 'F' }); }
        return deck;
    }
    function shuffle(a) {
        for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
        return a;
    }
    // Wild Draw 4 may only be played when you hold no card of the current colour.
    // Stacking mode: while a penalty is waiting (pend), only the same draw card may answer it (+2 on +2, +4 on +4).
    function canPlay(card, hand, top, color, pend) {
        if (pend) return card.v === pend.v;
        if (card.v === 'F') return !hand.some((h) => h.c === color);
        return card.c === 'w' || card.c === color || card.v === top.v;
    }
    const ORDER = { r: 0, y: 1, g: 2, b: 3, w: 4 };
    const sortHand = (h) => h.sort((a, b) => ORDER[a.c] - ORDER[b.c] || a.v.localeCompare(b.v));
    const symbol = (v) => ({ S: '⊘', R: '⇄', D: '+2', W: '★', F: '+4' })[v] || v;

    // ---------- Engine (runs only on the host) ----------
    class Game {
        constructor() {
            this.players = [];        // { id, name, avatar, bot, hand, called, wins }
            this.phase = 'lobby';
            this.round = 0;
            this.winner = null;
            this.msg = '';
            this.deck = []; this.discard = [];
            this.dir = 1; this.cur = 0; this.color = 'r'; this.drawn = null;
            this.finished = [];   // ids in the order they emptied their hands
            this.mode = 'classic';   // 'classic' | 'stack'
            this.pend = null;        // stacked penalty waiting for the current player: { n, v }
        }
        active() { return this.players.filter((p) => !p.out); }
        callUno(p) { if (!p.called) { p.called = true; p.unos = (p.unos || 0) + 1; } }
        nextIndex(i, dir) {
            const n = this.players.length;
            let j = i;
            for (let k = 0; k < n; k++) { j = (((j + dir) % n) + n) % n; if (!this.players[j].out) return j; }
            return i;
        }
        // Ends the round when one player is left (the last one standing loses); the first to finish is the round winner.
        checkOver() {
            if (this.phase !== 'play' || this.active().length > 1) return;
            const rest = this.active()[0];
            if (rest) { rest.rank = this.finished.length + 1; rest.out = true; this.finished.push(rest.id); }
            const w = this.by(this.finished[0]);
            this.winner = w ? w.id : null;
            if (w) w.wins = (w.wins || 0) + 1;
            this.phase = 'over'; this.drawn = null; this.pend = null;
            this.msg = w ? `${w.name} wins the round!${rest && rest !== w ? ` ${rest.name} is the last player left.` : ''}` : 'Round over.';
        }
        by(id) { return this.players.find((p) => p.id === id); }
        name(p) { return p.name; }
        top() { return this.discard[this.discard.length - 1]; }
        deal() {
            this.deck = shuffle(buildDeck());
            this.discard = [];
            for (const p of this.players) { p.hand = []; p.called = false; p.out = false; p.rank = 0; }
            this.finished = [];
            for (let k = 0; k < 7; k++) for (const p of this.players) p.hand.push(this.deck.pop());
            const i = this.deck.findIndex((c) => /^[0-9]$/.test(c.v));
            this.discard.push(this.deck.splice(i, 1)[0]);
            this.color = this.top().c;
            this.dir = 1; this.drawn = null; this.winner = null; this.pend = null;
            this.cur = this.round % this.players.length;
            this.round++;
            this.phase = 'play';
            this.msg = `${this.players[this.cur].name} starts.`;
        }
        drawOne(p) {
            if (!this.deck.length && this.discard.length > 1) {
                const keep = this.discard.pop();
                this.deck = shuffle(this.discard);
                this.discard = [keep];
            }
            const card = this.deck.pop();
            if (card) { p.hand.push(card); p.called = false; }
            return card || null;
        }
        next(skip = 0) {
            for (let k = 0; k < 1 + skip; k++) this.cur = this.nextIndex(this.cur, this.dir);
            this.drawn = null;
        }
        // Returns an error string, or null when the action was accepted.
        act(pid, a) {
            const p = this.by(pid);
            if (!p || !a || typeof a !== 'object') return 'bad';
            if (a.type === 'uno') {
                if (this.phase === 'play' && !p.out && p.hand.length >= 1 && p.hand.length <= 2) { this.callUno(p); this.msg = `${p.name} shouts UNO!`; return null; }
                return 'bad';
            }
            if (a.type === 'catch') {
                const t = this.by(a.target);
                if (this.phase !== 'play' || p.out || !t || t.out || t === p || t.hand.length !== 1 || t.called) return 'late';
                this.drawOne(t); this.drawOne(t);
                this.msg = `${p.name} caught ${t.name} without UNO! +2 cards.`;
                return null;
            }
            if (this.phase !== 'play' || this.players[this.cur] !== p) return 'turn';
            if (a.type === 'draw') {
                if (this.drawn !== null) return 'bad';
                if (this.pend) {             // cannot (or will not) stack: take the whole penalty and lose the turn
                    let got = 0;
                    for (let i = 0; i < this.pend.n; i++) if (this.drawOne(p)) got++;
                    this.pend = null;
                    this.msg = `${p.name} draws ${got} and loses a turn.`;
                    this.next();
                    return null;
                }
                const card = this.drawOne(p);
                if (!card) { this.msg = `${p.name} cannot draw.`; this.next(); return null; }
                if (canPlay(card, p.hand, this.top(), this.color)) { this.drawn = card.id; this.msg = `${p.name} drew a card.`; }
                else { this.msg = `${p.name} drew and passed.`; this.next(); }
                return null;
            }
            if (a.type === 'pass') {
                if (this.drawn === null) return 'bad';
                this.msg = `${p.name} passed.`; this.next(); return null;
            }
            if (a.type === 'play') {
                const card = p.hand.find((c) => c.id === a.card);
                if (!card) return 'bad';
                if (this.drawn !== null && this.drawn !== card.id) return 'bad';
                if (!canPlay(card, p.hand, this.top(), this.color, this.pend)) return 'bad';
                if (card.c === 'w' && !COLORS.includes(a.color)) return 'color';
                p.hand.splice(p.hand.indexOf(card), 1);
                this.discard.push(card);
                this.color = card.c === 'w' ? a.color : card.c;
                if (p.hand.length !== 1) p.called = false;
                if (!p.hand.length) {          // finished: out of the round, the others play on
                    p.out = true; p.rank = this.finished.length + 1; this.finished.push(p.id);
                    this.drawn = null;
                    if (this.active().length <= 1) { this.checkOver(); return null; }
                }
                const nextP = () => this.players[this.nextIndex(this.cur, this.dir)];
                const done = p.out ? `${p.name} finished #${p.rank}! ` : '';
                if (card.v === 'S') { this.msg = `${done}${p.name} skipped ${nextP().name}.`; this.next(1); }
                else if (card.v === 'R') {
                    this.dir = -this.dir;
                    if (this.active().length === 2 && !p.out) { this.msg = `${done}${p.name} played Reverse (skip).`; this.next(1); }
                    else { this.msg = `${done}${p.name} reversed the direction.`; this.next(); }
                } else if ((card.v === 'D' || card.v === 'F') && this.mode === 'stack') {
                    this.pend = { n: (this.pend ? this.pend.n : 0) + (card.v === 'D' ? 2 : 4), v: card.v };
                    this.msg = `${done}${nextP().name} must stack ${symbol(card.v)} or draw ${this.pend.n}.`;
                    this.next();
                } else if (card.v === 'D' || card.v === 'F') {
                    const victim = nextP(), k = card.v === 'D' ? 2 : 4;
                    for (let i = 0; i < k; i++) this.drawOne(victim);
                    this.msg = `${done}${victim.name} draws ${k} and loses a turn.`;
                    this.next(1);
                } else { this.msg = `${done}${p.name} played ${card.c === 'w' ? 'a wild card' : COLOR_NAME[card.c] + ' ' + symbol(card.v)}.`; this.next(); }
                return null;
            }
            return 'bad';
        }
        remove(pid) {
            const i = this.players.findIndex((p) => p.id === pid);
            if (i < 0) return;
            const p = this.players[i];
            const wasCur = i === this.cur;
            if (wasCur) this.pend = null;   // the penalty was aimed at the player who left
            this.deck = shuffle(this.deck.concat(p.hand));
            this.players.splice(i, 1);
            if (i < this.cur) this.cur--;
            else if (wasCur) { if (this.dir === -1) this.cur--; this.drawn = null; }
            if (this.players.length) this.cur = ((this.cur % this.players.length) + this.players.length) % this.players.length;
            this.finished = this.finished.filter((x) => x !== pid);
            if (this.phase === 'play' && this.players.length && this.players[this.cur].out) this.cur = this.nextIndex(this.cur, this.dir);
            this.msg = `${p.name} left the game.`;
            this.checkOver();
        }
        view(pid) {
            const me = this.by(pid);
            const playing = this.phase !== 'lobby';
            return {
                mode: this.mode, pend: this.pend ? { ...this.pend } : null,
                phase: this.phase, round: this.round, msg: this.msg, winner: this.winner, dir: this.dir, color: this.color,
                top: playing ? this.top() : null, deck: this.deck.length,
                cur: playing && this.players[this.cur] ? this.players[this.cur].id : null,
                drawn: me && this.drawn !== null && this.players[this.cur] === me ? this.drawn : null,
                hand: me && playing ? sortHand(me.hand.slice()) : [],
                seats: this.players.map((p) => ({ id: p.id, n: p.hand ? p.hand.length : 0, called: !!p.called, wins: p.wins || 0, unos: p.unos || 0, out: !!p.out, rank: p.rank || 0 })),
                ranking: this.phase === 'over' ? this.finished.slice() : [],
            };
        }
    }

    function botMove(g, p) {
        const top = g.top();
        const playable = p.hand.filter((c) => canPlay(c, p.hand, top, g.color, g.pend) && (g.drawn === null || c.id === g.drawn));
        if (!playable.length) return g.drawn !== null ? { type: 'pass' } : { type: 'draw' };
        const plain = playable.filter((c) => c.c !== 'w');
        const pick = (plain.length ? plain : playable)[Math.floor(Math.random() * (plain.length || playable.length))];
        const counts = { r: 0, y: 0, g: 0, b: 0 };
        p.hand.forEach((c) => { if (c.c !== 'w') counts[c.c]++; });
        const color = COLORS.slice().sort((a, b) => counts[b] - counts[a])[0];
        return { type: 'play', card: pick.id, color };
    }

    // ---------- Session (host or guest) ----------
    const S = { game: null, role: null, conns: new Map(), peer: null, myId: null, code: '', max: 10, roster: [], hostId: null, view: null, botTimer: null, pendingWild: null };

    function sanitizeRoster(list) {
        if (!Array.isArray(list)) return [];
        return list.slice(0, 10).filter((p) => p && typeof p.id === 'string').map((p) => {
            const q = B().sanitizeProfile(p, 'Player');
            return { id: String(p.id).slice(0, 12), name: q.name, avatar: q.avatar, bot: !!p.bot };
        });
    }
    const me = () => B().getProfile();
    const rosterOf = (g) => g.players.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, bot: p.bot }));

    function hostBroadcast(rosterChanged) {
        const g = S.game;
        S.roster = rosterOf(g);
        for (const [pid, conn] of S.conns) {
            if (!conn.open) continue;
            if (rosterChanged) conn.send({ type: 'roster', players: S.roster, hostId: S.hostId, max: S.max, you: pid });
            conn.send({ type: 'view', view: g.view(pid) });
        }
        S.view = g.view(S.myId);
        render();
        scheduleBot();
    }

    function scheduleBot() {
        clearTimeout(S.botTimer);
        const g = S.game;
        if (S.role !== 'host' || !g || g.phase !== 'play') return;
        const p = g.players[g.cur];
        if (!p || !p.bot) return;
        S.botTimer = setTimeout(() => {
            if (g !== S.game || g.phase !== 'play' || g.players[g.cur] !== p) return;
            if (p.hand.length === 2) g.callUno(p);
            g.act(p.id, botMove(g, p));
            if (p.hand.length === 1) g.callUno(p);
            hostBroadcast(false);
        }, 1000 + Math.random() * 600);
    }

    function hostAct(pid, a) {
        const g = S.game;
        if (!g) return;
        const before = g.phase;
        g.act(pid, a);
        hostBroadcast(false);
        if (g.phase === 'over' && before !== 'over') finishSound();
    }

    function finishSound() {
        const g = S.game;
        if (g.winner === S.myId) { B().sound('win'); B().confetti(); } else B().sound('loss');
    }

    // ---------- Chat (relayed by the host) ----------
    const cleanText = (t, n) => String(t == null ? '' : t).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);

    function addChatLine(m) {
        const log = $('unoChatLog');
        const line = el('div', 'uno-chatline' + (m.id === S.myId ? ' mine' : ''));
        line.append(el('b', '', (m.id === S.myId ? 'You' : m.name) + ': '), document.createTextNode(m.text));
        log.appendChild(line);
        while (log.children.length > 100) log.removeChild(log.firstChild);
        log.scrollTop = log.scrollHeight;
        if (m.id !== S.myId && !$('unoChatBox').open) { S.unread++; const b = $('unoChatBadge'); b.textContent = S.unread; b.classList.remove('hidden'); }
    }

    function hostChat(pid, text) {
        const g = S.game, p = g && g.by(pid);
        text = cleanText(text, 200);
        if (!p || !text) return;
        const now = Date.now();
        if (now - (S.lastChat[pid] || 0) < 400) return;          // slow down spammers
        S.lastChat[pid] = now;
        const m = { id: pid, name: cleanText(p.name, 24), text };
        S.chatLog.push(m);
        if (S.chatLog.length > 60) S.chatLog.shift();
        for (const conn of S.conns.values()) if (conn.open) conn.send({ type: 'chat', m });
        addChatLine(m);
    }

    function sendChat() {
        const input = $('unoChatInput');
        const text = cleanText(input.value, 200);
        if (!text) return;
        input.value = '';
        if (S.role === 'host') hostChat(S.myId, text);
        else if (S.conn && S.conn.open) S.conn.send({ type: 'chat', text });
    }

    // GIF reactions when a round ends (the same GIFs as tic tac toe and chess)
    function setReaction(kind) {
        if (!built) return;
        const t = $('unoReact'), g = $('unoGG');
        if (kind === 'win' || kind === 'loss') {
            $('unoReactGif').src = kind === 'win' ? 'GIGACHAD-4x.gif' : 'NOOOO-4x.gif';
            $('unoReactText').textContent = kind === 'win' ? 'GIGACHAD! YOU WON!' : 'NOOOO! YOU LOST!';
            t.dataset.reactionType = kind;
            t.classList.remove('hidden');
        } else t.classList.add('hidden');
        g.classList.toggle('hidden', !kind);
    }

    function updateChatVisibility() {
        const on = !!S.role && !S.offline && (screen === 'room' || screen === 'table');
        $('unoChatBox').classList.toggle('hidden', !on);
    }

    // Bell button: nudges whoever's turn it is. The host passes it on.
    function ring(from) {
        B().sound('turn'); if (navigator.vibrate) navigator.vibrate(200);
        const st = $('unoStatus'); if (st) st.textContent = `🔔 ${from}: your turn!`;
    }
    function hostBell(pid) {
        const g = S.game, sender = g && g.players.find((p) => p.id === pid);
        if (!sender || g.phase !== 'play') return;
        if (Date.now() - (sender.belled || 0) < 9500) return;
        sender.belled = Date.now();
        const target = g.view(pid).cur;
        if (target === pid) return;
        if (target === S.myId) ring(sender.name);
        else { const c = S.conns.get(target); if (c && c.open) c.send({ type: 'bell', from: sender.name }); }
    }

    function send(a) {
        if (S.role === 'host') hostAct(S.myId, a);
        else if (S.conn && S.conn.open) S.conn.send(a);
    }

    function addPlayer(id, profile, bot) {
        const q = B().sanitizeProfile(profile, bot ? 'Computer' : 'Player');
        S.game.players.push({ id, name: q.name, avatar: q.avatar, bot: !!bot, hand: [], called: false, wins: 0 });
    }
    let nextId = 1;
    const newId = () => 'p' + (nextId++);

    function startHosting(max, bots) {
        reset();
        S.role = 'host'; S.max = max; S.myId = 'host'; S.hostId = 'host';
        S.game = new Game();
        S.game.mode = mode;
        addPlayer('host', me(), false);
        if (bots) {
            const names = shuffle(BOT_NAMES.slice());
            for (let i = 0; i < bots; i++) { addPlayer(newId(), { name: names[i] }, true); S.game.players[S.game.players.length - 1].avatar = { type: 'emoji', emoji: '🤖', color: '#64748B' }; }
            S.offline = true;
            updateChatVisibility();
            S.game.deal();
            hostBroadcast(true);
            return;
        }
        S.offline = false;
        S.code = B().makeCode();
        showScreen('room');
        $('unoRoomInfo').textContent = 'Connecting…';
        const peer = new window.Peer('uno-' + S.code);
        S.peer = peer;
        peer.on('open', () => { if (S.peer === peer) { hostBroadcast(true); } });
        peer.on('error', (e) => { if (S.peer === peer) notice('Could not connect', window.relayErrorText(e), true); });
        peer.on('connection', (conn) => onGuest(conn));
        hostBroadcast(true);
    }

    function onGuest(conn) {
        let pid = null;
        conn.on('open', () => {
            const g = S.game;
            if (!g || g.phase !== 'lobby') { conn.send({ type: 'full', why: 'This game has already started.' }); setTimeout(() => conn.close(), 300); return; }
            if (g.players.length >= S.max) { conn.send({ type: 'full', why: 'This room is full.' }); setTimeout(() => conn.close(), 300); return; }
        });
        conn.on('data', (d) => {
            if (!d || typeof d !== 'object' || !S.game) return;
            if (d.type === 'join' && !pid) {
                const g = S.game;
                if (g.phase !== 'lobby' || g.players.length >= S.max) return;
                pid = newId();
                addPlayer(pid, d.profile, false);
                S.conns.set(pid, conn);
                hostBroadcast(true);
                if (S.chatLog.length) conn.send({ type: 'chatlog', log: S.chatLog.slice(-30) });
            } else if (pid && d.type === 'chat') hostChat(pid, d.text);
            else if (pid && d.type === 'bell') hostBell(pid);
            else if (pid) hostAct(pid, d);
        });
        conn.on('close', () => {
            if (!pid || !S.conns.has(pid)) return;
            S.conns.delete(pid);
            const g = S.game;
            g.remove(pid);
            if (g.phase === 'play' && g.players.length < 2) { g.phase = 'lobby'; g.msg = 'Not enough players. Back to the room.'; }
            hostBroadcast(true);
        });
    }

    function startJoining(code) {
        code = (code || '').trim().toUpperCase().replace(/^.*[?&]uno=/i, '').replace(/^UNO-/i, '');
        if (!code) { $('unoJoinMsg').textContent = 'Enter a room code or invite link.'; return; }
        reset();
        S.role = 'guest'; S.code = code;
        $('unoJoinMsg').textContent = 'Connecting…';
        const peer = new window.Peer();
        S.peer = peer;
        peer.once('open', () => {
            if (S.peer !== peer) return;
            const conn = peer.connect('uno-' + code);
            S.conn = conn;
            conn.on('open', () => conn.send({ type: 'join', profile: me() }));
            conn.on('data', (d) => onHostData(conn, d));
            conn.on('close', () => { if (S.conn === conn && S.role === 'guest') notice('Disconnected', 'The host left or the connection dropped.', true); });
        });
        peer.on('error', (e) => {
            if (S.peer !== peer) return;
            const m = window.relayErrorText(e);
            reset(); $('unoJoinMsg').textContent = m;
        });
        setTimeout(() => { if (S.peer === peer && !S.view && $('unoJoinMsg').textContent === 'Connecting…') { reset(); $('unoJoinMsg').textContent = 'Could not connect. The host may be offline.'; } }, 16000);
    }

    function onHostData(conn, d) {
        if (conn !== S.conn || !d || typeof d !== 'object') return;
        if (d.type === 'bell') ring(cleanText(d.from, 24) || 'Player');
        else if (d.type === 'full') { const m = typeof d.why === 'string' ? d.why.slice(0, 80) : 'Cannot join.'; reset(); showScreen('join'); $('unoJoinMsg').textContent = m; }
        else if (d.type === 'chat' && d.m && typeof d.m === 'object') addChatLine({ id: cleanText(d.m.id, 12), name: cleanText(d.m.name, 24) || 'Player', text: cleanText(d.m.text, 200) });
        else if (d.type === 'chatlog' && Array.isArray(d.log)) d.log.slice(-30).forEach((m) => { if (m && typeof m === 'object') addChatLine({ id: cleanText(m.id, 12), name: cleanText(m.name, 24) || 'Player', text: cleanText(m.text, 200) }); });
        else if (d.type === 'roster') {
            S.roster = sanitizeRoster(d.players);
            S.hostId = typeof d.hostId === 'string' ? d.hostId : null;
            S.myId = typeof d.you === 'string' ? d.you : S.myId;
            if (Number.isInteger(d.max) && d.max >= MIN_PLAYERS && d.max <= MAX_PLAYERS) S.max = d.max;
            if (!$('unoRoom').classList.contains('hidden') || !S.view) showScreen('room');
        } else if (d.type === 'view' && d.view && typeof d.view === 'object') {
            const prev = S.view;
            S.view = d.view;
            render();
            if (d.view.phase === 'over' && (!prev || prev.phase !== 'over')) {
                if (d.view.winner === S.myId) { B().sound('win'); B().confetti(); } else B().sound('loss');
            } else if (prev && prev.msg !== d.view.msg) B().sound('move');
        }
    }

    function reset() {
        clearTimeout(S.botTimer);
        if (built) { setReaction(null); $('unoChatLog').replaceChildren(); $('unoChatBadge').classList.add('hidden'); }
        try { if (S.conn) S.conn.close(); } catch (e) { /* ignore */ }
        for (const c of S.conns.values()) { try { c.close(); } catch (e) { /* ignore */ } }
        try { if (S.peer) S.peer.destroy(); } catch (e) { /* ignore */ }
        Object.assign(S, { reacted: false, chatLog: [], lastChat: {}, unread: 0, tips: stored('uno-tips') !== '0', lastView: null, flyFrom: null, game: null, role: null, conns: new Map(), peer: null, conn: null, myId: null, code: '', roster: [], hostId: null, view: null, pendingWild: null, offline: false });
    }

    // ---------- UI ----------
    let built = false, screen = 'home';
    let mode = 'classic';   // the host's last chosen rules
    const MODES = { classic: 'Classic', stack: 'Stacking' };
    const MODE_NOTE = {
        classic: 'Official rules: +2 and +4 make the next player draw and lose a turn.',
        stack: 'Put +2 on +2, or +4 on +4, to pass the total to the next player.',
    };

    function modePicker(current, onPick) {
        const wrap = el('div', 'uno-block'), seg = el('div', 'segmented'), note = el('div', 'uno-msg', MODE_NOTE[current]);
        seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Game mode');
        Object.keys(MODES).forEach((key) => {
            const b = el('button', 'seg-btn' + (key === current ? ' active' : ''), MODES[key]);
            b.type = 'button'; b.setAttribute('aria-pressed', String(key === current));
            b.addEventListener('click', () => {
                B().sound('click'); mode = key; store('uno-mode', key);
                note.textContent = MODE_NOTE[key];
                seg.querySelectorAll('button').forEach((x) => { x.classList.toggle('active', x === b); x.setAttribute('aria-pressed', String(x === b)); });
                if (onPick) onPick(key);
            });
            seg.appendChild(b);
        });
        wrap.append(el('span', 'option-label', 'Mode'), seg, note);
        return wrap;
    }
    function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }

    function build() {
        if (built) return;
        built = true;
        const root = el('section', 'uno hidden'); root.id = 'unoScreen';
        root.innerHTML = `
        <div class="uno-panel" id="unoHome">
            <h2 class="uno-title">UNO</h2>
            <div id="unoModeHome"></div>
            <div class="uno-block"><span class="option-label">Play vs computer · how many computers (1–9)</span>
                <div class="uno-step" id="unoBotSeg"></div>
                <button class="btn-proceed" id="unoPlayBots" type="button">Start</button></div>
            <div class="uno-block"><span class="option-label">Host online · how many players (2–10, including you)</span>
                <div class="uno-step" id="unoMaxSeg"></div>
                <button class="btn-proceed" id="unoHost" type="button">Host game</button></div>
            <div class="uno-block"><span class="option-label">Join online</span>
                <input id="unoCode" type="text" maxlength="120" placeholder="Room code or invite link" autocomplete="off" />
                <button class="btn-proceed" id="unoJoin" type="button">Join</button>
                <div class="uno-msg" id="unoJoinMsg"></div></div>
            <button class="btn" id="unoHow" type="button">How to play UNO</button>
        </div>
        <div class="uno-panel hidden" id="unoRoom">
            <h2 class="uno-title">UNO room</h2>
            <div class="uno-codebox"><span class="option-label">Room code</span><div class="uno-bigcode" id="unoBigCode"></div>
                <div class="uno-msg">Friends enter this code under <b>Join online</b> on the UNO page, or open your invite link.</div></div>
            <div id="unoModeRoom"></div>
            <div class="uno-msg" id="unoRoomInfo"></div>
            <div class="uno-roster" id="unoRoster"></div>
            <div class="uno-row" id="unoRoomBtns"></div>
        </div>
        <div class="hidden" id="unoTable">
            <div class="uno-top"><span id="unoCodeBadge"></span>
                <span class="uno-topbtns"><button class="btn uno-leave" id="unoHelp" type="button" aria-label="How to play">? Guide</button>
                <button class="btn uno-leave" id="unoTipsBtn" type="button">Tips: on</button>
                <button class="btn uno-leave" id="unoLeave" type="button">Leave</button></span></div>
            <div class="uno-main">
            <div class="uno-ring" id="unoRing">
            <div class="uno-seats" id="unoSeats"></div>
            <div class="uno-center">
                <button class="uno-card uno-back uno-pile" id="unoDraw" type="button" aria-label="Draw a card"><span>UNO</span></button>
                <div id="unoTop"></div>
                <div class="uno-info"><div id="unoColor" class="uno-colorchip"></div><div id="unoDir"></div></div>
            </div>
            </div>
            <details class="uno-rank" id="unoRankBox"><summary>Ranking</summary><ol id="unoRankList"></ol><div class="uno-ranknote">Most UNO calls first, then round wins.</div></details>
            </div>
            <div class="uno-msg uno-status" id="unoStatus" role="status" aria-live="polite"></div>
            <div class="uno-hint hidden" id="unoHint"></div>
            <div class="uno-actions">
                <button class="btn" id="unoPass" type="button">Pass</button>
                <button class="btn hidden" id="unoBell" type="button">🔔 Bell</button>
                <button class="btn uno-callbtn" id="unoCall" type="button">UNO!</button>
            </div>
            <div class="uno-hand" id="unoHand"></div>
        </div>
        <div class="uno-reactions"><div class="almost-message hidden" id="unoReact" role="status">
            <img class="almost-message-gif" id="unoReactGif" alt="" aria-hidden="true" /><span class="almost-message-text" id="unoReactText"></span></div></div>
        <div class="gg-reaction uno-gg hidden" id="unoGG" aria-hidden="true"><img src="gg-4x.gif" alt="" /></div>
        <details class="uno-chat hidden" id="unoChatBox"><summary>Chat <span class="uno-chatbadge hidden" id="unoChatBadge"></span></summary>
            <div class="uno-chatlog" id="unoChatLog" aria-live="polite"></div>
            <div class="uno-chatrow"><input id="unoChatInput" type="text" maxlength="200" placeholder="Message" autocomplete="off" aria-label="Chat message" />
            <button class="btn" id="unoChatSend" type="button">Send</button></div>
        </details>
        <div class="app-notice-backdrop hidden" id="unoColorPick"><div class="app-notice"><h2>Choose a colour</h2>
            <div class="uno-colors" id="unoColors"></div></div></div>
        <div class="app-notice-backdrop hidden" id="unoGuide" role="dialog" aria-modal="true" aria-labelledby="unoGuideTitle"><div class="app-notice uno-guide">
            <h2 id="unoGuideTitle">How to play UNO</h2>
            <div class="uno-guide-body">
              <h3>Goal</h3>
              <p>Get rid of all your cards. The first to finish wins the round, but <b>the game keeps going</b> for the others until only <b>one player is left</b>. That last player is the loser, so do not be the last one standing with cards!</p>
              <h3>On your turn</h3>
              <p>Play a card that matches the <b>top card</b> by <b>colour</b>, <b>number</b> or <b>symbol</b>. Cards you can play have a yellow outline; just tap one.</p>
              <p>No card fits? Tap the <b>draw pile</b> to draw one card. If it fits you may play it, or press <b>Pass</b>.</p>
              <h3>Special cards</h3>
              <div class="uno-g"><span class="uno-mini c-r">⊘</span><span><b>Skip</b>: the next player loses their turn.</span></div>
              <div class="uno-g"><span class="uno-mini c-b">⇄</span><span><b>Reverse</b>: the direction flips. With 2 players it works like Skip.</span></div>
              <div class="uno-g"><span class="uno-mini c-g">+2</span><span><b>Draw 2</b>: the next player draws 2 cards and loses their turn.</span></div>
              <div class="uno-g"><span class="uno-mini c-w">★</span><span><b>Wild</b>: play it any time, then choose the new colour.</span></div>
              <div class="uno-g"><span class="uno-mini c-w">+4</span><span><b>Wild +4</b>: next player draws 4 and loses their turn, and you choose the colour. You can only play it when you have <b>no card of the current colour</b>.</span></div>
              <h3>Stacking mode</h3>
              <p>Only when the host picks <b>Stacking</b>: answer a +2 with a +2, or a +4 with a +4, and the total moves to the next player. No matching card? Tap the draw pile, take the whole total and lose your turn. A +2 and a +4 cannot be mixed.</p>
              <h3>Say UNO!</h3>
              <p>When you are down to <b>2 cards</b>, press <b>UNO!</b>. If you reach 1 card without calling it, anyone can press <b>Catch!</b> and you must draw 2 cards.</p>
              <h3>Tips for beginners</h3>
              <ul>
                <li>Try to keep a mix of colours, so you are rarely stuck.</li>
                <li>Keep Wild cards for when nothing else fits.</li>
                <li>Change the colour to the one you hold the most.</li>
                <li>Watch the card counts. When someone has 1 card, use Skip, +2 or +4 on them.</li>
                <li>Do not forget the UNO! button. It is easy to miss.</li>
                <li>You can press UNO! or Catch! even when it is not your turn.</li>
              </ul>
              <h3>Playing online</h3>
              <p>The host picks how many players (2 to 10, including themselves), shares the invite link or room code, and presses Start. The host can also add computer players to fill empty seats.</p>
            </div>
            <button class="btn btn-primary" id="unoGuideOk" type="button">Got it</button>
        </div></div>
        <div class="app-notice-backdrop hidden" id="unoNotice"><div class="app-notice"><h2 id="unoNoticeTitle"></h2><p id="unoNoticeMsg"></p>
            <button class="btn btn-primary" id="unoNoticeOk" type="button">OK</button></div></div>`;
        const content = document.querySelector('.content');
        content.parentNode.insertBefore(root, content.nextSibling);
        mode = stored('uno-mode') === 'stack' ? 'stack' : 'classic';
        $('unoModeHome').appendChild(modePicker(mode));
        $('unoRankBox').open = window.innerWidth > 860;   // collapsed on phones so it does not push your cards down

        // A number picker: - 4 +
        const stepper = (host, min, maxV, init, fmt, onPick) => {
            let val = init;
            const minus = el('button', 'uno-stepbtn', '−'), plus = el('button', 'uno-stepbtn', '+'), out = el('div', 'uno-stepval');
            minus.type = plus.type = 'button';
            minus.setAttribute('aria-label', 'Fewer'); plus.setAttribute('aria-label', 'More');
            const draw = () => { out.textContent = fmt(val); minus.disabled = val <= min; plus.disabled = val >= maxV; onPick(val); };
            minus.addEventListener('click', () => { if (val > min) { val--; draw(); } });
            plus.addEventListener('click', () => { if (val < maxV) { val++; draw(); } });
            host.append(minus, out, plus);
            draw();
        };
        let bots = 3, max = 4;
        stepper($('unoBotSeg'), 1, MAX_PLAYERS - 1, 3, (v) => v + (v === 1 ? ' computer' : ' computers'), (v) => { bots = v; });
        stepper($('unoMaxSeg'), MIN_PLAYERS, MAX_PLAYERS, 4, (v) => v + ' players', (v) => { max = v; });
        $('unoPlayBots').addEventListener('click', () => { B().sound('click'); startHosting(bots + 1, bots); });
        $('unoHost').addEventListener('click', () => { B().sound('click'); startHosting(max, 0); });
        $('unoJoin').addEventListener('click', () => { B().sound('click'); startJoining($('unoCode').value); });
        $('unoCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') startJoining($('unoCode').value); });
        $('unoHow').addEventListener('click', openGuide);
        $('unoChatSend').addEventListener('click', sendChat);
        $('unoChatInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); sendChat(); } });
        const chatBox = $('unoChatBox');
        chatBox.addEventListener('toggle', () => { if (chatBox.open) { S.unread = 0; $('unoChatBadge').classList.add('hidden'); } });
        const wide = window.matchMedia('(min-width: 1360px)');
        chatBox.open = wide.matches;                       // always open when there is room on the left
        const onWide = () => { if (wide.matches) chatBox.open = true; };
        if (wide.addEventListener) wide.addEventListener('change', onWide);
        $('unoHelp').addEventListener('click', openGuide);
        $('unoGuideOk').addEventListener('click', () => $('unoGuide').classList.add('hidden'));
        $('unoTipsBtn').addEventListener('click', () => { S.tips = !S.tips; store('uno-tips', S.tips ? '1' : '0'); render(); });
        $('unoLeave').addEventListener('click', () => { reset(); showScreen('home'); });
        $('unoDraw').addEventListener('click', () => send({ type: 'draw' }));
        $('unoPass').addEventListener('click', () => send({ type: 'pass' }));
        $('unoCall').addEventListener('click', () => send({ type: 'uno' }));
        $('unoBell').addEventListener('click', () => {
            if (S.role === 'host') hostBell(S.myId); else if (S.conn && S.conn.open) S.conn.send({ type: 'bell' });
            const b = $('unoBell'), until = Date.now() + 10000;
            b.disabled = true;
            const tick = () => {
                const left = Math.ceil((until - Date.now()) / 1000);
                if (left > 0) { b.textContent = `🔔 ${left}s`; setTimeout(tick, 250); }
                else { b.textContent = '🔔 Bell'; b.disabled = false; }
            };
            tick();
        });
        $('unoNoticeOk').addEventListener('click', () => $('unoNotice').classList.add('hidden'));
        COLORS.forEach((c) => {
            const b = el('button', 'uno-colorbtn c-' + c, COLOR_NAME[c]); b.type = 'button';
            b.addEventListener('click', () => { $('unoColorPick').classList.add('hidden'); if (S.pendingWild !== null) send({ type: 'play', card: S.pendingWild, color: c }); S.pendingWild = null; });
            $('unoColors').appendChild(b);
        });
    }

    function store(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } }
    function stored(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
    function openGuide() { store('uno-guide-seen', '1'); $('unoGuide').classList.remove('hidden'); $('unoGuideOk').focus(); }

    function notice(title, msg, leave) {
        $('unoNoticeTitle').textContent = title; $('unoNoticeMsg').textContent = msg;
        $('unoNotice').classList.remove('hidden');
        if (leave) { reset(); showScreen('home'); }
    }

    function showScreen(name) {
        screen = name;
        $('unoHome').classList.toggle('hidden', name !== 'home' && name !== 'join');
        $('unoRoom').classList.toggle('hidden', name !== 'room');
        $('unoTable').classList.toggle('hidden', name !== 'table');
        if (name === 'home') $('unoJoinMsg').textContent = '';
        placeBackBtn(name === 'table');
        updateChatVisibility();
    }

    // At the table the page's back button joins the table's own top row.
    function placeBackBtn(atTable) {
        const btn = document.getElementById('pageBackBtn');
        const home = document.querySelector(atTable ? '.uno-top' : '.page-head');
        if (btn && home && btn.parentNode !== home) home.prepend(btn);
    }

    function open(code) {
        build();
        document.querySelector('.content').classList.add('hidden');
        $('unoScreen').classList.remove('hidden');
        document.querySelector('.title').textContent = 'uno';
        document.title = 'uno';
        reset();
        showScreen('home');
        if (code) { $('unoCode').value = code; $('unoJoinMsg').textContent = 'Press Join to enter the room.'; }
    }
    function close() {
        reset();
        placeBackBtn(false);
        $('unoScreen').classList.add('hidden');
        document.querySelector('.content').classList.remove('hidden');
        B().refresh();
    }

    function nameOf(id) { const p = S.roster.find((x) => x.id === id); return p ? p.name : 'Player'; }

    function cardEl(card, extra) {
        const e = el('button', 'uno-card c-' + card.c + (extra ? ' ' + extra : ''));
        e.type = 'button';
        e.dataset.id = card.id;
        e.append(el('span', 'uno-corner', symbol(card.v)), el('span', 'uno-mid', symbol(card.v)));
        e.setAttribute('aria-label', (card.c === 'w' ? 'wild' : COLOR_NAME[card.c]) + ' ' + symbol(card.v));
        return e;
    }

    // ---------- Animations ----------
    const reducedMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const rectOf = (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
    const centerRect = (e, w, h) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2 - w / 2, y: r.top + r.height / 2 - h / 2, w, h }; };

    function fly(card, from, to, opts) {
        opts = opts || {};
        if (!from || !to || reducedMotion()) { if (opts.done) opts.done(); return; }
        const c = card ? cardEl(card, 'uno-static') : el('div', 'uno-card uno-back', '');
        if (!card) c.appendChild(el('span', '', 'UNO'));
        c.classList.add('uno-fly');
        Object.assign(c.style, { position: 'fixed', left: from.x + 'px', top: from.y + 'px', width: from.w + 'px', height: from.h + 'px', margin: '0', zIndex: '200', pointerEvents: 'none' });
        c.tabIndex = -1;
        document.body.appendChild(c);
        const dx = to.x + to.w / 2 - (from.x + from.w / 2), dy = to.y + to.h / 2 - (from.y + from.h / 2);
        const a = c.animate([
            { transform: 'translate(0, 0) scale(1) rotate(0deg)' },
            { transform: `translate(${dx}px, ${dy}px) scale(${to.w / from.w}) rotate(${opts.rot || 0}deg)` },
        ], { duration: opts.ms || 420, delay: opts.delay || 0, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)', fill: 'both' });
        a.onfinish = () => { c.remove(); if (opts.done) opts.done(); };
        a.oncancel = () => c.remove();
    }

    function animate(prev, v) {
        if (!prev || prev.round !== v.round || prev.phase !== 'play' || v.phase === 'lobby') return;
        const topEl = $('unoTop').firstChild;
        const hand = $('unoHand');
        const seatEl = (id) => document.querySelector(`.uno-seat[data-id="${id}"]`);
        const cw = 56, ch = 84;
        if (v.top && prev.top && v.top.id !== prev.top.id && topEl) {
            const to = rectOf(topEl);
            let from = null;
            if (prev.cur === S.myId) from = S.flyFrom && Date.now() - S.flyFrom.t < 3000 ? S.flyFrom.rect : centerRect(hand, 66, 98);
            else { const se = seatEl(prev.cur); if (se) from = centerRect(se, cw, ch); }
            S.flyFrom = null;
            if (from) {
                const ms = 420;
                topEl.style.visibility = 'hidden';
                S.hideTopUntil = performance.now() + ms + 60;
                fly(v.top, from, to, { ms, rot: (Math.random() * 24) - 12, done: () => { const t = $('unoTop').firstChild; if (t) t.style.visibility = ''; } });
            }
        }
        const pile = $('unoDraw');
        v.seats.forEach((s) => {
            const before = prev.seats.find((x) => x.id === s.id);
            if (!before || s.n <= before.n) return;
            const target = s.id === S.myId ? centerRect(hand, 66, 98) : (seatEl(s.id) ? centerRect(seatEl(s.id), cw, ch) : null);
            for (let k = 0; k < Math.min(4, s.n - before.n); k++) fly(null, rectOf(pile), target, { ms: 380, delay: k * 120 });
        });
    }

    function render() {
        const prevView = S.lastView;
        S.lastView = S.view;
        renderNow();
        const rv = S.view;
        if (rv && screen === 'table' && rv.phase === 'over') {
            if (!S.reacted) {
                S.reacted = true;
                const last = rv.ranking && rv.ranking.length > 1 ? rv.ranking[rv.ranking.length - 1] : null;
                setReaction(rv.winner === S.myId ? 'win' : last === S.myId ? 'loss' : 'gg');
            }
        } else if (S.reacted || (rv && rv.phase !== 'over')) { S.reacted = false; setReaction(null); }
        if (S.view && screen === 'table') animate(prevView, S.view);
    }

    function renderNow() {
        const v = S.view;
        if (!v && S.game && S.game.phase === 'lobby') { renderRoom(); return; }
        if (!v) return;
        if (v.phase === 'lobby') { showScreen('room'); renderRoom(); return; }
        if (screen !== 'table') { showScreen('table'); if (!stored('uno-guide-seen')) openGuide(); }
        $('unoCodeBadge').textContent = (S.offline ? 'vs computer' : `room ${S.code}`) + (v.mode === 'stack' ? ' · stacking' : '');
        const seats = $('unoSeats'); seats.replaceChildren();
        // Seat everyone around a circle: you at the bottom, the others in turn order (clockwise).
        const total = v.seats.length;
        const myIdx = Math.max(0, v.seats.findIndex((x) => x.id === S.myId));
        // From 8 players a circle overlaps, so opponents line the left, top and right edges instead.
        const crowd = total >= 8;
        seats.closest('.uno-ring').classList.toggle('crowd', crowd);
        const others = total - 1, side = Math.round(others / 3), across = others - side * 2;
        const rows = side === 3 ? [83, 50, 17] : [72, 28];   // bottom to top
        const edge = 'calc(var(--seat-w) / 2 + 2px)';
        function crowdSpot(k) {
            if (k === 0) return ['50%', 'calc(100% - 54px)'];
            if (k <= side) return [edge, rows[k - 1] + '%'];
            if (k <= side + across) return [(across === 3 ? [29, 50, 71] : [37, 63])[k - side - 1] + '%', '66px'];
            return ['calc(100% - ' + edge.slice(5), rows[others - k] + '%'];
        }
        v.seats.forEach((s, idx) => {
            const r = S.roster.find((x) => x.id === s.id) || { name: 'Player', avatar: { type: 'emoji', emoji: '🙂', color: '#64748B' } };
            const mineSeat = s.id === S.myId;
            const k = (idx - myIdx + total) % total;
            const theta = (90 + (k * 360) / total) * Math.PI / 180;
            const box = el('div', 'uno-seat' + (v.cur === s.id ? ' turn' : '') + (mineSeat ? ' me' : '') + (s.out ? ' out' : ''));
            box.dataset.id = s.id;
            const [x, y] = crowd ? crowdSpot(k) : [(50 + 42 * Math.cos(theta)) + '%', (50 + 40 * Math.sin(theta)) + '%'];
            box.style.left = x;
            box.style.top = y;
            const av = el('div', 'avatar avatar-sm'); B().renderAvatar(av, r.avatar);
            box.append(av, el('div', 'uno-seatname', mineSeat ? 'You' : r.name));
            if (!mineSeat && s.n > 0) {
                const fan = el('div', 'uno-fan'), k = Math.min(s.n, 8), step = k > 1 ? Math.min(14, 70 / (k - 1)) : 0;
                for (let i = 0; i < k; i++) { const b = el('span', 'uno-fanc'); b.style.transform = `rotate(${(i - (k - 1) / 2) * step}deg)`; fan.appendChild(b); }
                box.appendChild(fan);
            }
            box.appendChild(el('div', 'uno-count', mineSeat ? `${s.n} cards` : `× ${s.n}`));
            if (s.wins) box.append(el('div', 'uno-wins', `🏆 ${s.wins}`));
            if (s.out && v.phase === 'play') box.append(el('div', 'uno-badge uno-done', `#${s.rank} ✓`));
            else if (s.n === 1) {
                if (s.called || mineSeat) box.append(el('div', 'uno-badge', 'UNO!'));
                else { const c = el('button', 'uno-catch', 'Catch!'); c.type = 'button'; c.addEventListener('click', () => send({ type: 'catch', target: s.id })); box.append(c); }
            }
            seats.appendChild(box);
        });
        renderRank(v);
        const topHost = $('unoTop'); topHost.replaceChildren();
        if (v.top) { const t = cardEl(v.top, 'uno-static'); t.disabled = true; if (performance.now() < (S.hideTopUntil || 0)) t.style.visibility = 'hidden'; topHost.appendChild(t); }
        const chip = $('unoColor'); chip.className = 'uno-colorchip c-' + v.color; chip.textContent = COLOR_NAME[v.color];
        $('unoDir').textContent = v.dir === 1 ? '↻' : '↺';
        const mine = v.cur === S.myId && v.phase === 'play';
        // Bell (and a short vibration on phones) when the turn passes to you.
        if (mine && !S.wasMine) { B().sound('turn'); if (navigator.vibrate) navigator.vibrate(200); }
        S.wasMine = mine;
        const meSeat = v.seats.find((s) => s.id === S.myId);
        const meOut = !!(meSeat && meSeat.out) && v.phase === 'play';
        const hand = $('unoHand'); hand.replaceChildren();
        v.hand.forEach((c) => {
            const ok = mine && v.top && canPlay(c, v.hand, v.top, v.color, v.pend) && (v.drawn === null || v.drawn === c.id);
            const e = cardEl(c, ok ? 'playable' : 'dim');
            e.disabled = !ok;
            e.addEventListener('click', () => {
                S.flyFrom = { rect: rectOf(e), t: Date.now() };
                if (c.c === 'w') { S.pendingWild = c.id; $('unoColorPick').classList.remove('hidden'); }
                else send({ type: 'play', card: c.id });
            });
            hand.appendChild(e);
        });
        $('unoDraw').disabled = !(mine && v.drawn === null);
        $('unoPass').classList.toggle('hidden', !(mine && v.drawn !== null));
        $('unoBell').classList.toggle('hidden', mine || v.phase !== 'play' || $('unoChatBox').classList.contains('hidden'));
        $('unoCall').classList.toggle('hidden', !(meSeat && !meSeat.out && meSeat.n <= 2 && !meSeat.called && v.phase === 'play'));
        let status = v.msg || '';
        if (v.phase === 'over') {
            status = `${v.winner === S.myId ? 'You win' : nameOf(v.winner) + ' wins'} this round! 🏆`;
            const board = el('ol', 'uno-ranking');
            (v.ranking || []).forEach((id, i, all) => {
                const last = i === all.length - 1 && all.length > 1;
                board.appendChild(el('li', last ? 'last' : '', `${id === S.myId ? 'You' : nameOf(id)}${i === 0 ? ' 🏆' : ''}${last ? ' · last one left' : ''}`));
            });
            hand.appendChild(board);
            const row = el('div', 'uno-row');
            if (S.role === 'host') { const nb = el('button', 'btn-proceed', 'Next round'); nb.type = 'button'; nb.addEventListener('click', () => { S.game.deal(); hostBroadcast(false); }); row.appendChild(nb); }
            else row.appendChild(el('div', 'uno-msg', 'Waiting for the host to start the next round…'));
            hand.appendChild(row);
        } else if (meOut) status = `You finished #${meSeat.rank}! 🎉 Watch the others play.` + (v.msg ? ' · ' + v.msg : '');
        else if (mine) status = (v.pend ? `Stack a ${symbol(v.pend.v)}, or tap the pile to draw ${v.pend.n}.` : v.drawn !== null ? 'Play the card you drew, or pass.' : 'Your turn.') + (v.msg ? ' · ' + v.msg : '');
        else status = `${nameOf(v.cur)}'s turn.` + (v.msg ? ' · ' + v.msg : '');
        $('unoStatus').textContent = status;
        $('unoTable').classList.toggle('my-turn', mine);
        $('unoTipsBtn').textContent = S.tips ? 'Tips: on' : 'Tips: off';
        const hint = $('unoHint');
        let tip = '';
        if (v.phase === 'play') {
            const playable = mine && v.top ? v.hand.filter((c) => canPlay(c, v.hand, v.top, v.color, v.pend) && (v.drawn === null || v.drawn === c.id)) : [];
            const stuckWild4 = mine && v.hand.some((c) => c.v === 'F') && !playable.some((c) => c.v === 'F') && v.hand.some((c) => c.c === v.color);
            if (mine && v.pend) tip = playable.length ? `Tap your ${symbol(v.pend.v)} to pass the penalty on, or tap the draw pile to take ${v.pend.n} cards.` : `You have no ${symbol(v.pend.v)}. Tap the draw pile to take ${v.pend.n} cards.`;
            else if (meSeat && !meSeat.out && meSeat.n <= 2 && !meSeat.called) tip = 'You are almost out of cards. Press UNO! so nobody can catch you.';
            else if (mine && v.drawn !== null) tip = 'You drew a card that fits. Play it, or press Pass.';
            else if (mine && playable.length) tip = 'Tap a card with a yellow outline to play it. It must match the colour, number or symbol of the top card.';
            else if (mine) tip = 'No card fits. Tap the draw pile to draw a card.' + (stuckWild4 ? ' Wild +4 only works when you have no card of the current colour.' : '');
            else if (meOut) tip = 'You are safe. The game goes on until only one player is left.';
            else if (v.seats.some((x) => x.id !== S.myId && !x.out && x.n === 1 && !x.called)) tip = 'Someone has one card and did not say UNO! Press Catch! on them.';
            else tip = 'Wait for your turn. You can read the guide with the ? Guide button.';
        }
        hint.textContent = tip ? '💡 ' + tip : '';
        hint.classList.toggle('hidden', !S.tips || !tip);
    }

    // Side ranking: most UNO calls first, then round wins.
    function renderRank(v) {
        const list = $('unoRankList'); list.replaceChildren();
        const rows = v.seats.map((s) => ({ s, r: S.roster.find((x) => x.id === s.id) || { name: 'Player', avatar: { type: 'emoji', emoji: '🙂', color: '#64748B' } } }))
            .sort((a, b) => b.s.unos - a.s.unos || b.s.wins - a.s.wins || a.r.name.localeCompare(b.r.name));
        let place = 0, prev = null;
        rows.forEach((row, i) => {
            const key = row.s.unos + '/' + row.s.wins;
            if (key !== prev) { place = i + 1; prev = key; }
            const li = el('li', 'uno-rankrow' + (row.s.id === S.myId ? ' me' : ''));
            const av = el('div', 'avatar avatar-sm'); B().renderAvatar(av, row.r.avatar);
            const who = el('span', 'uno-rankname', (row.s.id === S.myId ? 'You' : row.r.name));
            const num = el('span', 'uno-ranknum', (place === 1 && row.s.unos > 0 ? '👑' : '#' + place));
            const stat = el('span', 'uno-rankstat', `UNO ×${row.s.unos} · 🏆 ${row.s.wins}`);
            li.append(num, av, who, stat);
            list.appendChild(li);
        });
    }

    function renderRoom() {
        showScreen('room');
        const g = S.game, host = S.role === 'host';
        const list = host ? rosterOf(g) : S.roster;
        const max = S.max;
        const link = (() => { const u = new URL(location.href); u.search = ''; u.hash = ''; u.searchParams.set('uno', S.code); return u.toString(); })();
        $('unoBigCode').textContent = S.code;
        $('unoRoomInfo').textContent = `${list.length}/${max} players`;
        const modeBox = $('unoModeRoom'); modeBox.replaceChildren();
        if (host) modeBox.appendChild(modePicker(g.mode, (key) => { g.mode = key; hostBroadcast(false); }));
        else {
            const m = S.view && S.view.mode === 'stack' ? 'stack' : 'classic';
            modeBox.appendChild(el('div', 'uno-msg', `Mode: ${MODES[m]}. ${MODE_NOTE[m]}`));
        }
        const box = $('unoRoster'); box.replaceChildren();
        list.forEach((p) => {
            const row = el('div', 'uno-player');
            const av = el('div', 'avatar avatar-sm'); B().renderAvatar(av, p.avatar);
            row.append(av, el('span', 'uno-pname', p.name + (p.id === S.hostId ? ' (host)' : '') + (p.id === S.myId ? ' · you' : '')));
            if (host && p.bot) { const x = el('button', 'uno-x', '✕'); x.type = 'button'; x.setAttribute('aria-label', 'Remove computer'); x.addEventListener('click', () => { g.remove(p.id); hostBroadcast(true); }); row.appendChild(x); }
            box.appendChild(row);
        });
        const btns = $('unoRoomBtns'); btns.replaceChildren();
        const add = (label, cls, fn, disabled) => { const b = el('button', cls, label); b.type = 'button'; b.disabled = !!disabled; b.addEventListener('click', fn); btns.appendChild(b); };
        const copier = (label, text) => (ev) => {
            const b = ev.currentTarget;
            const done = () => { b.textContent = 'Copied!'; setTimeout(() => { b.textContent = label; }, 1500); };
            if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => window.prompt('Copy this:', text));
            else window.prompt('Copy this:', text);
        };
        add('Copy room code', 'btn', copier('Copy room code', S.code));
        add('Copy invite link', 'btn', copier('Copy invite link', link));
        if (host) {
            add('Add computer', 'btn', () => {
                const used = new Set(g.players.map((p) => p.name));
                const name = BOT_NAMES.find((n) => !used.has(n)) || 'Bot';
                addPlayer(newId(), { name }, true); g.players[g.players.length - 1].avatar = { type: 'emoji', emoji: '🤖', color: '#64748B' };
                hostBroadcast(true);
            }, list.length >= max);
            add('Start game', 'btn-proceed', () => { g.deal(); hostBroadcast(true); }, list.length < 2);
        } else btns.appendChild(el('div', 'uno-msg', 'Waiting for the host to start…'));
        const leave = el('button', 'btn', 'Leave'); leave.type = 'button'; leave.addEventListener('click', () => { reset(); showScreen('home'); }); btns.appendChild(leave);
    }

    // Invite links to a UNO room get their own welcome text.
    // Page back button: leave a room or table first. Returns false when already on the UNO home.
    function back() {
        if (screen === 'home') return false;
        reset();
        showScreen('home');
        return true;
    }
    window.UNO = { open, close, back };
    document.addEventListener('DOMContentLoaded', () => {});
    const btn = $('unoGameBtn');
    if (btn) btn.addEventListener('click', () => { B().sound('click'); location.hash = 'uno'; });
    const code = new URLSearchParams(location.search).get('uno');
    if (code) {
        open(code.toUpperCase());
        const wm = $('welcomeMessage');
        if (wm) wm.textContent = 'Need a quick break from work? Your friend is waiting—join their UNO game!';
    }
})();
