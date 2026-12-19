(function () {
    'use strict';

    // ---------- Config ----------
    const WIN_LENGTH = { 3: 3, 5: 4, 7: 5 }; // marks in a row needed to win
    const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];
    const AI_MARK = 'O';
    const HUMAN_MARK = 'X';
    const DRAW_RESTART_DELAY = 2000;
    const ALMOST_MESSAGE_DURATION = 3600; // One full 3.38-second GIF loop plus a playback buffer.
    const GAME_REACTIONS = {
        almost: { gif: 'AlmostAlmost-4x.gif', text: 'AAHH! ALMOST! ALMOST!', duration: ALMOST_MESSAGE_DURATION },
        win: { gif: 'GIGACHAD-4x.gif', text: 'GIGACHAD! YOU WON!' },
        loss: { gif: 'NOOOO-4x.gif', text: 'NOOOO! YOU LOST!' },
    };
    const TURN_TIME_OPTIONS = [15, 30, 60];
    const SOUND_EFFECTS = {
        click: [{ frequency: 660, duration: 0.045, delay: 0, volume: 0.035 }],
        move: [{ frequency: 540, duration: 0.06, delay: 0, volume: 0.04 }],
        win: [
            { frequency: 523, duration: 0.13, delay: 0.05, volume: 0.055 },
            { frequency: 659, duration: 0.13, delay: 0.17, volume: 0.055 },
            { frequency: 784, duration: 0.15, delay: 0.29, volume: 0.055 },
            { frequency: 1047, duration: 0.22, delay: 0.43, volume: 0.06 },
        ],
        loss: [
            { frequency: 440, duration: 0.14, delay: 0.05, volume: 0.045 },
            { frequency: 349, duration: 0.17, delay: 0.18, volume: 0.045 },
            { frequency: 262, duration: 0.24, delay: 0.34, volume: 0.05 },
        ],
        draw: [
            { frequency: 440, duration: 0.11, delay: 0.05, volume: 0.04 },
            { frequency: 440, duration: 0.11, delay: 0.19, volume: 0.04 },
            { frequency: 440, duration: 0.14, delay: 0.33, volume: 0.04 },
        ],
        opponentLeft: [
            { frequency: 392, duration: 0.12, delay: 0.05, volume: 0.045 },
            { frequency: 311, duration: 0.14, delay: 0.17, volume: 0.045 },
            { frequency: 233, duration: 0.2, delay: 0.31, volume: 0.05 },
        ],
    };
    const OPPONENT_LEFT_TAUNTS = [
        'A tactical retreat, apparently.',
        'The rematch must have looked inconvenient.',
        'An interesting way to concede the rematch.',
        'They chose the one move the board could not block.',
        'The scoreboard will call it an early exit.',
        'The rematch has been postponed indefinitely.',
        'A bold strategy: leave before the next round.',
        'The board remains unconvinced.',
        'That is one way to avoid a rematch.',
        'They seem to have left before the comeback.',
        'A convenient time to disappear.',
        'The match is over; the rematch is still waiting.',
        'Their next move is apparently offline.',
        'We will assume that was a strategic decision.',
        'The rematch request is still on the table.',
        'They left the match, not the rematch question.',
        'Their exit was more decisive than their last move.',
        'The board will be here when they are ready.',
        'A graceful exit would have been more convincing.',
        'No rematch today? The board will stay ready.',
    ];

    // ---------- State ----------
    const state = {
        board: [],
        size: 3,
        currentPlayer: 'X',
        gameOver: false,
        winner: null,
        winCombo: null,
        lastMove: null,
        scores: { X: 0, O: 0 },
        mode: 'offline',        // 'offline' | 'online'
        opponent: 'human',      // offline only: 'human' | 'ai'
        difficulty: 'normal',   // 'easy' | 'normal' | 'hard'
        timedMode: false,
        turnTimeLimit: TURN_TIME_OPTIONS[0],
        timeoutLoser: null,
        almostMissedBy: null,
        reactionType: null,
        reactionVisible: false,
        aiThinking: false,
        peer: null,
        conn: null,
        isHost: false,
        myPlayerMark: null,
        connected: false,
    };
    let aiTimer = null;
    let drawRestartTimer = null;
    let reactionTimer = null;
    let reactionImageRequestId = 0;
    let reactionImageLoadHandler = null;
    let reactionImageErrorHandler = null;
    let turnTimerInterval = null;
    let turnTimerKey = null;
    let expiredTurnTimerKey = null;
    let turnTimerDeadline = 0;
    let soundContext = null;
    let soundResumePromise = null;
    let audioUnavailableWarningShown = false;
    let pendingInviteCode = '';
    let welcomePending = true;

    // ---------- DOM ----------
    const $ = (id) => document.getElementById(id);
    const boardEl = $('board');
    const statusEl = $('status');
    const gameHints = $('gameHints');
    const gameWinHint = $('gameWinHint');
    const gameWinRule = $('gameWinRule');
    const ggReaction = $('ggReaction');
    const winProgress = $('winProgress');
    const almostMessage = $('almostMessage');
    const almostMessageGif = $('almostMessageGif');
    const almostMessageText = $('almostMessageText');
    const turnTimerWrap = $('turnTimerWrap');
    const turnTimerValue = $('turnTimerValue');
    const timerDurationRow = $('timerDurationRow');
    const confettiCanvas = $('confettiCanvas');
    const appNotice = $('appNotice');
    const appNoticeTitle = $('appNoticeTitle');
    const appNoticeMessage = $('appNoticeMessage');
    const dismissAppNotice = $('dismissAppNotice');
    const welcomeSheet = $('welcomeSheet');
    const welcomeMessage = $('welcomeMessage');
    const continueWelcomeBtn = $('continueWelcomeBtn');
    const turnHighlight = $('turnHighlight');
    const turnText = $('turnText');
    const scoreXEl = $('scoreX');
    const scoreOEl = $('scoreO');
    const cardX = $('cardX'), cardO = $('cardO');
    const avatarX = $('avatarX'), avatarO = $('avatarO');
    const nameX = $('nameX'), nameO = $('nameO');
    const markX = $('markX'), markO = $('markO');
    const profileBtn = $('profileBtn');
    const chipAvatar = $('chipAvatar'), chipName = $('chipName');
    const profileSheet = $('profileSheet');
    const previewAvatar = $('previewAvatar');
    const nameInput = $('nameInput');
    const emojiGrid = $('emojiGrid'), colorRow = $('colorRow');
    const uploadBtn = $('uploadBtn'), removePhotoBtn = $('removePhotoBtn');
    const photoInput = $('photoInput'), sheetMsg = $('sheetMsg');
    const cancelProfileBtn = $('cancelProfileBtn'), saveProfileBtn = $('saveProfileBtn');
    const resetBtn = $('resetBtn');
    const backBtn = $('backBtn');
    const lobby = $('lobby');
    const gameArea = $('gameArea');
    const hostBtn = $('hostBtn');
    const joinBtn = $('joinBtn');
    const joinInput = $('joinInput');
    const hostIdDisplay = $('hostIdDisplay');
    const roomIdText = $('roomIdText');
    const copyIdBtn = $('copyIdBtn');
    const copyLinkBtn = $('copyLinkBtn');
    const connectionStatus = $('connectionStatus');
    const onlineSection = $('onlineSection');
    const offlineModeBtn = $('offlineModeBtn');
    const onlineModeBtn = $('onlineModeBtn');
    const proceedBtn = $('proceedBtn');
    const onlineBackBtn = $('onlineBackBtn');
    const opponentRow = $('opponentRow');
    const difficultyRow = $('difficultyRow');
    const sizeRow = $('sizeRow');
    const classicModeBtn = $('classicModeBtn');
    const timedModeBtn = $('timedModeBtn');
    const timerDurationBtns = document.querySelectorAll('.timer-duration-btn');
    const winHint = $('winHint');
    const rulesCard = $('rulesCard');
    const rulesDemo = $('rulesDemo');
    const sizeBtns = document.querySelectorAll('.size-btn');
    const oppBtns = document.querySelectorAll('.opp-btn');
    const diffBtns = document.querySelectorAll('.diff-btn');

    // ---------- Helpers ----------
    const emptyBoard = (size) => Array(size * size).fill(null);
    const isAI = () => state.mode === 'offline' && state.opponent === 'ai';
    const winLen = () => WIN_LENGTH[state.size];

    function clearAiTimer() {
        if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
        state.aiThinking = false;
    }

    function clearDrawRestartTimer() {
        if (drawRestartTimer !== null) { clearTimeout(drawRestartTimer); drawRestartTimer = null; }
    }

    function setAlmostMissedBy(mark) {
        if (mark !== 'X' && mark !== 'O') {
            state.almostMissedBy = null;
            return;
        }
        state.almostMissedBy = mark;
        showGameReaction('almost');
    }

    function clearReactionImageListeners() {
        if (reactionImageLoadHandler) almostMessageGif.removeEventListener('load', reactionImageLoadHandler);
        if (reactionImageErrorHandler) almostMessageGif.removeEventListener('error', reactionImageErrorHandler);
        reactionImageLoadHandler = null;
        reactionImageErrorHandler = null;
    }

    function showGameReaction(type) {
        const reaction = GAME_REACTIONS[type];
        if (!reaction) return;
        if (reactionTimer !== null) clearTimeout(reactionTimer);
        clearReactionImageListeners();
        const requestId = ++reactionImageRequestId;
        state.reactionType = type;
        state.reactionVisible = true;
        almostMessage.dataset.reactionType = type;
        almostMessageText.textContent = reaction.text;

        const startReactionTimer = () => {
            if (requestId !== reactionImageRequestId || state.reactionType !== type) return;
            clearReactionImageListeners();
            if (reaction.duration === undefined) return;
            reactionTimer = setTimeout(() => {
                reactionTimer = null;
                state.reactionType = null;
                state.reactionVisible = false;
                state.almostMissedBy = null;
                delete almostMessage.dataset.reactionType;
                updateUI();
            }, reaction.duration);
        };
        const expectedSource = new URL(reaction.gif, window.location.href).href;
        if (almostMessageGif.getAttribute('src') === reaction.gif &&
            almostMessageGif.complete && almostMessageGif.naturalWidth > 0) {
            startReactionTimer();
            return;
        }

        reactionImageLoadHandler = () => {
            if (requestId !== reactionImageRequestId || almostMessageGif.currentSrc !== expectedSource) return;
            startReactionTimer();
        };
        reactionImageErrorHandler = () => {
            if (requestId !== reactionImageRequestId || almostMessageGif.src !== expectedSource) return;
            console.error(`Unable to load reaction GIF: ${reaction.gif}`);
            startReactionTimer();
        };
        almostMessageGif.addEventListener('load', reactionImageLoadHandler);
        almostMessageGif.addEventListener('error', reactionImageErrorHandler);
        almostMessageGif.src = reaction.gif;
        if (almostMessageGif.complete && almostMessageGif.naturalWidth > 0) reactionImageLoadHandler();
    }

    function clearGameReaction() {
        if (reactionTimer !== null) { clearTimeout(reactionTimer); reactionTimer = null; }
        reactionImageRequestId++;
        clearReactionImageListeners();
        state.almostMissedBy = null;
        state.reactionType = null;
        state.reactionVisible = false;
        delete almostMessage.dataset.reactionType;
    }

    function clearTurnTimer() {
        if (turnTimerInterval !== null) { clearInterval(turnTimerInterval); turnTimerInterval = null; }
        turnTimerKey = null;
        expiredTurnTimerKey = null;
        turnTimerDeadline = 0;
    }

    function playSoundEffect(name) {
        const pattern = SOUND_EFFECTS[name];
        if (!pattern) return;

        const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextConstructor) {
            if (!audioUnavailableWarningShown) {
                console.warn('Web Audio is unavailable; sound effects are disabled.');
                audioUnavailableWarningShown = true;
            }
            return;
        }
        if (!soundContext) soundContext = new AudioContextConstructor();

        const context = soundContext;
        const schedulePattern = () => {
            const patternStart = context.currentTime + 0.025;
            pattern.forEach((note) => {
                const noteStart = patternStart + note.delay;
                const oscillator = context.createOscillator();
                const gain = context.createGain();
                oscillator.type = 'sine';
                oscillator.frequency.setValueAtTime(note.frequency, noteStart);
                gain.gain.setValueAtTime(0.0001, noteStart);
                gain.gain.exponentialRampToValueAtTime(note.volume, noteStart + 0.008);
                gain.gain.exponentialRampToValueAtTime(0.0001, noteStart + note.duration);
                oscillator.connect(gain);
                gain.connect(context.destination);
                oscillator.start(noteStart);
                oscillator.stop(noteStart + note.duration + 0.01);
            });
        };

        if (context.state === 'running') {
            schedulePattern();
        } else {
            if (!soundResumePromise) {
                soundResumePromise = context.resume()
                    .catch((error) => console.warn('Unable to start sound effects:', error))
                    .finally(() => { soundResumePromise = null; });
            }
            soundResumePromise.then(() => {
                if (context.state === 'running') schedulePattern();
            });
        }
    }

    function resetRound() {
        clearDrawRestartTimer();
        clearAiTimer();
        clearGameReaction();
        clearTurnTimer();
        state.board = emptyBoard(state.size);
        state.currentPlayer = 'X';
        state.gameOver = false;
        state.winner = null;
        state.timeoutLoser = null;
        state.winCombo = null;
        state.lastMove = null;
    }

    function resetAll() {
        resetRound();
        state.scores = { X: 0, O: 0 };
    }

    // ---------- Win detection (pure) ----------
    function findResult(board, size, len) {
        for (let r = 0; r < size; r++) {
            for (let c = 0; c < size; c++) {
                const first = board[r * size + c];
                if (!first) continue;
                for (const [dr, dc] of DIRS) {
                    const er = r + (len - 1) * dr;
                    const ec = c + (len - 1) * dc;
                    if (er < 0 || er >= size || ec < 0 || ec >= size) continue;
                    const indices = [];
                    let ok = true;
                    for (let i = 0; i < len; i++) {
                        const idx = (r + i * dr) * size + (c + i * dc);
                        if (board[idx] !== first) { ok = false; break; }
                        indices.push(idx);
                    }
                    if (ok) return { winner: first, indices };
                }
            }
        }
        if (board.every((cell) => cell !== null)) return { winner: 'draw', indices: null };
        return null;
    }

    function marksNeededForWin(mark) {
        const size = state.size;
        const len = winLen();
        const opponent = mark === 'X' ? 'O' : 'X';
        let minimum = Infinity;

        for (let r = 0; r < size; r++) {
            for (let c = 0; c < size; c++) {
                for (const [dr, dc] of DIRS) {
                    const er = r + (len - 1) * dr;
                    const ec = c + (len - 1) * dc;
                    if (er < 0 || er >= size || ec < 0 || ec >= size) continue;

                    let owned = 0;
                    let blocked = false;
                    for (let i = 0; i < len; i++) {
                        const cell = state.board[(r + i * dr) * size + (c + i * dc)];
                        if (cell === opponent) {
                            blocked = true;
                            break;
                        }
                        if (cell === mark) owned++;
                    }
                    if (!blocked) minimum = Math.min(minimum, len - owned);
                }
            }
        }

        return Number.isFinite(minimum) ? minimum : null;
    }

    // ---------- AI ----------
    function emptyCells(board) {
        const out = [];
        for (let i = 0; i < board.length; i++) if (!board[i]) out.push(i);
        return out;
    }

    function wouldWin(board, idx, mark) {
        board[idx] = mark;
        const res = findResult(board, state.size, winLen());
        board[idx] = null;
        return !!(res && res.winner === mark);
    }

    // Heuristic: score each empty cell by the line "windows" it belongs to
    function scoreCells(board, mark) {
        const size = state.size;
        const len = winLen();
        const other = mark === 'X' ? 'O' : 'X';
        const scores = new Map();
        const center = (size - 1) / 2;

        for (const i of emptyCells(board)) {
            const r = Math.floor(i / size), c = i % size;
            let s = 0;
            for (const [dr, dc] of DIRS) {
                for (let k = 0; k < len; k++) {
                    const sr = r - k * dr, sc = c - k * dc;
                    const er = sr + (len - 1) * dr, ec = sc + (len - 1) * dc;
                    if (sr < 0 || sr >= size || sc < 0 || sc >= size) continue;
                    if (er < 0 || er >= size || ec < 0 || ec >= size) continue;
                    let mine = 0, theirs = 0;
                    for (let j = 0; j < len; j++) {
                        const v = board[(sr + j * dr) * size + (sc + j * dc)];
                        if (v === mark) mine++;
                        else if (v === other) theirs++;
                    }
                    if (mine && theirs) continue;
                    if (!theirs) s += Math.pow(10, mine);
                    if (!mine) s += Math.pow(10, theirs) * 0.9;
                }
            }
            s += (size - Math.abs(r - center) - Math.abs(c - center)) * 0.1; // prefer center
            scores.set(i, s);
        }
        return scores;
    }

    // Perfect play for 3x3
    function minimax(board, player, alpha, beta, depth) {
        const res = findResult(board, 3, 3);
        if (res) {
            if (res.winner === AI_MARK) return 10 - depth;
            if (res.winner === HUMAN_MARK) return depth - 10;
            return 0;
        }
        const cells = emptyCells(board);
        if (player === AI_MARK) {
            let best = -Infinity;
            for (const i of cells) {
                board[i] = AI_MARK;
                best = Math.max(best, minimax(board, HUMAN_MARK, alpha, beta, depth + 1));
                board[i] = null;
                alpha = Math.max(alpha, best);
                if (beta <= alpha) break;
            }
            return best;
        }
        let best = Infinity;
        for (const i of cells) {
            board[i] = HUMAN_MARK;
            best = Math.min(best, minimax(board, AI_MARK, alpha, beta, depth + 1));
            board[i] = null;
            beta = Math.min(beta, best);
            if (beta <= alpha) break;
        }
        return best;
    }

    function pickRandom(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

    function chooseAiMove() {
        const board = state.board.slice();
        const cells = emptyCells(board);
        if (!cells.length) return null;

        if (state.difficulty === 'easy' && Math.random() < 0.6) return pickRandom(cells);

        for (const i of cells) if (wouldWin(board, i, AI_MARK)) return i;      // win now
        for (const i of cells) if (wouldWin(board, i, HUMAN_MARK)) return i;   // block

        if (state.difficulty === 'hard' && state.size === 3) {
            let bestScore = -Infinity, bestMoves = [];
            for (const i of cells) {
                board[i] = AI_MARK;
                const sc = minimax(board, HUMAN_MARK, -Infinity, Infinity, 1);
                board[i] = null;
                if (sc > bestScore) { bestScore = sc; bestMoves = [i]; }
                else if (sc === bestScore) bestMoves.push(i);
            }
            return pickRandom(bestMoves);
        }

        const scores = scoreCells(board, AI_MARK);
        const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1]);
        if (state.difficulty === 'hard') {
            const top = ranked[0][1];
            return pickRandom(ranked.filter((e) => e[1] === top))[0];
        }
        const pool = ranked.slice(0, Math.min(3, ranked.length));
        return pickRandom(pool)[0];
    }

    function scheduleAiMove() {
        if (!isAI() || state.gameOver || state.currentPlayer !== AI_MARK) return;
        state.aiThinking = true;
        updateUI();
        aiTimer = setTimeout(() => {
            aiTimer = null;
            state.aiThinking = false;
            const move = chooseAiMove();
            if (move !== null && !state.gameOver) applyMove(move);
        }, 450);
    }

    // ---------- Where is this page hosted? ----------
    function detectHost() {
        const { protocol, hostname, pathname } = window.location;
        const h = hostname.toLowerCase();
        if (protocol === 'file:') {
            return { label: 'Local file', color: '#FBBF24', shareable: false, tip: 'Opened from a file on this computer. Host it on a Dev Tunnel or GitHub Pages so your opponent can join.' };
        }
        if (/\.devtunnels\.ms$/.test(h) || /\.tunnels\.api\.visualstudio\.com$/.test(h)) {
            return { label: 'Dev Tunnel', color: '#A78BFA', shareable: true, tip: 'Served through a Microsoft Dev Tunnel: ' + h };
        }
        if (/\.github\.io$/.test(h)) {
            const repo = pathname.split('/')[1] || '';
            return { label: 'GitHub Pages', color: '#34D399', shareable: true, tip: 'Hosted on GitHub Pages: ' + h.split('.')[0] + (repo ? '/' + repo : '') };
        }
        if (/\.app\.github\.dev$/.test(h)) {
            return { label: 'GitHub Codespaces', color: '#34D399', shareable: true, tip: 'Forwarded port from GitHub Codespaces: ' + h };
        }
        if (h === 'localhost' || h === '::1' || h === '[::1]' || /^127\./.test(h)) {
            return { label: 'Local (this PC)', color: '#FBBF24', shareable: false, tip: 'Running on this computer only. Start a Dev Tunnel or use GitHub Pages so your opponent can join.' };
        }
        if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)) {
            return { label: 'Local network', color: '#FBBF24', shareable: false, tip: 'Reachable only on your Wi-Fi/LAN (' + h + '). Use a Dev Tunnel or GitHub Pages for someone elsewhere.' };
        }
        return { label: 'Custom host', color: '#38BDF8', shareable: true, tip: 'Hosted on ' + h };
    }
    const HOST = detectHost();
    function initHostBadge() {
        const badge = $('hostBadge');
        $('hostLabel').textContent = HOST.label;
        badge.style.setProperty('--dot', HOST.color);
        badge.title = HOST.tip;
        badge.setAttribute('aria-label', 'Hosted on ' + HOST.label);
    }

    // ---------- Profile (name + avatar) ----------
    const PROFILE_KEY = 'ttt-profile-v1';
    const NAME_MAX = 16;
    const AVATAR_EMOJIS = ['🦊', '🐼', '🐯', '🦁', '🐸', '🐙', '🦄', '🐧', '🐨', '🐵',
        '🐰', '🐻', '🦉', '🐲', '👾', '🤖', '👻', '🎮', '⚡', '🔥'];
    const AVATAR_COLORS = ['#38BDF8', '#A78BFA', '#34D399', '#F472B6', '#FBBF24', '#FB7185'];
    const IMG_RE = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
    const FRIEND = { name: 'Friend', avatar: { type: 'emoji', emoji: '🙂', color: '#FB7185' } };
    const COMPUTER = { name: 'Computer', avatar: { type: 'emoji', emoji: '🤖', color: '#FB7185' } };

    function sanitizeProfile(p, fallbackName) {
        p = p && typeof p === 'object' ? p : {};
        let name = typeof p.name === 'string' ? p.name.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) : '';
        if (!name) name = fallbackName || 'Player';
        const a = p.avatar && typeof p.avatar === 'object' ? p.avatar : {};
        let avatar;
        if (a.type === 'img' && typeof a.src === 'string' && a.src.length <= 60000 && IMG_RE.test(a.src)) {
            avatar = { type: 'img', src: a.src };
        } else {
            const len = typeof a.emoji === 'string' ? Array.from(a.emoji).length : 0;
            avatar = {
                type: 'emoji',
                emoji: len >= 1 && len <= 4 ? a.emoji : AVATAR_EMOJIS[0],
                color: typeof a.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(a.color) ? a.color : AVATAR_COLORS[0],
            };
        }
        return { name, avatar };
    }

    let hadSavedProfile = false;
    function loadProfile() {
        try {
            const raw = localStorage.getItem(PROFILE_KEY);
            if (raw) { hadSavedProfile = true; return sanitizeProfile(JSON.parse(raw)); }
        } catch (e) { /* storage unavailable */ }
        return sanitizeProfile({});
    }
    function persistProfile() {
        try { localStorage.setItem(PROFILE_KEY, JSON.stringify(profile)); } catch (e) { /* ignore */ }
    }
    let profile = loadProfile();
    let requiresProfileName = !hadSavedProfile || profile.name === 'Player';

    function renderAvatar(el, avatar) {
        el.textContent = '';
        el.style.background = '';
        if (avatar.type === 'img') {
            const img = document.createElement('img');
            img.alt = '';
            img.src = avatar.src;
            el.appendChild(img);
        } else {
            el.textContent = avatar.emoji;
            el.style.background = `linear-gradient(135deg, ${avatar.color}, color-mix(in srgb, ${avatar.color} 50%, #111827))`;
        }
    }

    function renderChip() {
        renderAvatar(chipAvatar, profile.avatar);
        chipName.textContent = profile.name;
    }

    function sendProfile(conn) {
        try { if (conn && conn.open) conn.send({ type: 'profile', profile }); } catch (e) { /* ignore */ }
    }

    // Who is playing X / O right now
    function playerInfo(mark) {
        if (state.mode === 'online') {
            if (mark === state.myPlayerMark) return profile;
            return state.opp || { name: 'Opponent', avatar: FRIEND.avatar };
        }
        if (mark === 'X') return profile;
        return isAI() ? COMPUTER : FRIEND;
    }
    function isMe(mark) {
        if (state.mode === 'online') return state.connected && mark === state.myPlayerMark;
        return mark === 'X';
    }

    function renderTurnTimer() {
        const active = state.timedMode && !state.gameOver && !gameArea.classList.contains('hidden');
        turnTimerWrap.classList.toggle('hidden', !active);
        if (!active) {
            clearTurnTimer();
            turnTimerWrap.classList.remove('urgent');
            return;
        }

        const moveCount = state.board.reduce((count, cell) => count + (cell ? 1 : 0), 0);
        const key = `${state.size}:${moveCount}:${state.currentPlayer}`;
        if (key !== turnTimerKey) {
            turnTimerKey = key;
            expiredTurnTimerKey = null;
            turnTimerDeadline = Date.now() + state.turnTimeLimit * 1000;
        }
        if (turnTimerInterval === null && expiredTurnTimerKey !== key) {
            turnTimerInterval = setInterval(tickTurnTimer, 100);
        }
        tickTurnTimer();
    }

    function tickTurnTimer() {
        if (turnTimerKey === null || !state.timedMode || state.gameOver) return;
        const remaining = Math.max(0, turnTimerDeadline - Date.now());
        const seconds = Math.ceil(remaining / 1000);
        const minutes = Math.floor(seconds / 60);
        const secondsWithinMinute = seconds % 60;
        turnTimerValue.textContent = `${String(minutes).padStart(2, '0')}:${String(secondsWithinMinute).padStart(2, '0')}`;
        turnTimerWrap.classList.toggle('urgent', seconds > 0 && seconds <= 5);
        if (remaining > 0 || expiredTurnTimerKey === turnTimerKey) return;

        expiredTurnTimerKey = turnTimerKey;
        if (turnTimerInterval !== null) { clearInterval(turnTimerInterval); turnTimerInterval = null; }
        if (state.mode !== 'online' || state.isHost) finishByTimeout();
        else renderBoard();
    }

    function isTurnTimerExpired() {
        return state.timedMode && turnTimerKey !== null && Date.now() >= turnTimerDeadline;
    }

    function finishByTimeout() {
        if (!state.timedMode || state.gameOver || gameArea.classList.contains('hidden')) return;
        clearAiTimer();
        state.timeoutLoser = state.currentPlayer;
        state.winner = state.currentPlayer === 'X' ? 'O' : 'X';
        state.gameOver = true;
        setAlmostMissedBy(null);
        showGameReaction(isMe(state.winner) ? 'win' : 'loss');
        state.winCombo = null;
        state.scores[state.winner]++;
        updateUI();
        playSoundEffect(isMe(state.winner) ? 'win' : 'loss');
        launchConfetti();
        if (state.mode === 'online' && state.isHost && state.conn && state.conn.open) {
            state.conn.send({ type: 'timeout', ...snapshot() });
        }
    }

    let confettiFrame = null;
    function launchConfetti() {
        if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const context = confettiCanvas.getContext('2d');
        if (!context) return;
        if (confettiFrame !== null) cancelAnimationFrame(confettiFrame);

        const width = window.innerWidth;
        const height = window.innerHeight;
        const scale = Math.min(window.devicePixelRatio || 1, 2);
        confettiCanvas.width = width * scale;
        confettiCanvas.height = height * scale;
        context.scale(scale, scale);

        const colors = ['#38BDF8', '#A78BFA', '#34D399', '#F472B6', '#FBBF24', '#FB7185'];
        const burstDelays = [0, 450, 900];
        const pieces = [];
        let nextBurst = 0;
        const startedAt = performance.now();

        function addBurst() {
            for (let i = 0; i < 70; i++) {
                pieces.push({
                    x: Math.random() * width,
                    y: -Math.random() * height * 0.4,
                    vx: (Math.random() - 0.5) * 3.5,
                    vy: 2 + Math.random() * 4,
                    size: 5 + Math.random() * 7,
                    angle: Math.random() * Math.PI,
                    spin: (Math.random() - 0.5) * 0.18,
                    color: colors[Math.floor(Math.random() * colors.length)],
                });
            }
        }

        function drawFrame(now) {
            const elapsed = now - startedAt;
            while (nextBurst < burstDelays.length && elapsed >= burstDelays[nextBurst]) {
                addBurst();
                nextBurst++;
            }
            context.clearRect(0, 0, width, height);
            for (const piece of pieces) {
                piece.x += piece.vx;
                piece.y += piece.vy;
                piece.vy += 0.035;
                piece.angle += piece.spin;
                context.save();
                context.translate(piece.x, piece.y);
                context.rotate(piece.angle);
                context.fillStyle = piece.color;
                context.fillRect(-piece.size / 2, -piece.size / 2, piece.size, piece.size * 0.65);
                context.restore();
            }
            if (elapsed < 3200) {
                confettiFrame = requestAnimationFrame(drawFrame);
            } else {
                context.clearRect(0, 0, width, height);
                confettiFrame = null;
            }
        }

        confettiFrame = requestAnimationFrame(drawFrame);
    }

    // ----- profile sheet -----
    let draftName = '', draftEmoji = AVATAR_EMOJIS[0], draftColor = AVATAR_COLORS[0], draftImg = null;

    function draftAvatar() {
        return draftImg ? { type: 'img', src: draftImg } : { type: 'emoji', emoji: draftEmoji, color: draftColor };
    }
    function refreshDraft() {
        renderAvatar(previewAvatar, draftAvatar());
        emojiGrid.querySelectorAll('.emoji-btn').forEach((b) =>
            b.classList.toggle('selected', !draftImg && b.dataset.emoji === draftEmoji));
        colorRow.querySelectorAll('.color-dot').forEach((b) =>
            b.classList.toggle('selected', b.dataset.color === draftColor));
        colorRow.classList.toggle('disabled', !!draftImg);
        removePhotoBtn.classList.toggle('hidden', !draftImg);
        uploadBtn.textContent = draftImg ? 'Change photo' : 'Upload photo';
    }
    function updateProfileSaveState() {
        const name = nameInput.value.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
        const nameChanged = name.toLowerCase() !== profile.name.toLowerCase();
        saveProfileBtn.disabled = !name || (requiresProfileName && !nameChanged);
        cancelProfileBtn.disabled = requiresProfileName;
        if (!name) {
            sheetMsg.textContent = 'Enter a display name to continue.';
        } else if (requiresProfileName && !nameChanged) {
            sheetMsg.textContent = 'Change the default name before saving.';
        } else {
            sheetMsg.textContent = '';
        }
    }
    function buildPickers() {
        emojiGrid.innerHTML = '';
        AVATAR_EMOJIS.forEach((emoji) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'emoji-btn';
            b.dataset.emoji = emoji;
            b.textContent = emoji;
            b.addEventListener('click', () => { draftEmoji = emoji; draftImg = null; refreshDraft(); });
            emojiGrid.appendChild(b);
        });
        colorRow.innerHTML = '';
        AVATAR_COLORS.forEach((color) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'color-dot';
            b.dataset.color = color;
            b.style.background = color;
            b.setAttribute('aria-label', 'Color ' + color);
            b.addEventListener('click', () => { draftColor = color; refreshDraft(); });
            colorRow.appendChild(b);
        });
    }
    function openProfile() {
        draftName = profile.name;
        if (profile.avatar.type === 'img') {
            draftImg = profile.avatar.src;
        } else {
            draftImg = null;
            draftEmoji = profile.avatar.emoji;
            draftColor = profile.avatar.color;
        }
        nameInput.value = draftName;
        refreshDraft();
        updateProfileSaveState();
        profileSheet.classList.remove('hidden');
        nameInput.focus();
    }
    function closeProfile() {
        if (requiresProfileName) return;
        profileSheet.classList.add('hidden');
        if (pendingInviteCode) {
            welcomePending = true;
            welcomeSheet.classList.remove('hidden');
        }
    }
    function saveDraft() {
        const name = nameInput.value.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
        if (!name || (requiresProfileName && name.toLowerCase() === profile.name.toLowerCase())) {
            updateProfileSaveState();
            nameInput.focus();
            return;
        }
        profile = sanitizeProfile({ name, avatar: draftAvatar() }, 'Player');
        requiresProfileName = false;
        hadSavedProfile = true;
        persistProfile();
        renderChip();
        sendProfile(state.conn);
        updateUI();
        profileSheet.classList.add('hidden');
        joinPendingInvite();
    }

    function joinPendingInvite() {
        if (!pendingInviteCode) return;
        const inviteCode = pendingInviteCode;
        pendingInviteCode = '';
        joinInput.value = inviteCode;
        joinGame();
    }

    // Center-crop to a small square JPEG so it stays light to store and send
    function processPhoto(file) {
        return new Promise((resolve, reject) => {
            if (!file || !file.type.startsWith('image/')) return reject(new Error('Please choose an image file.'));
            const reader = new FileReader();
            reader.onerror = () => reject(new Error('Could not read that file.'));
            reader.onload = () => {
                const img = new Image();
                img.onerror = () => reject(new Error('That image format is not supported. Try a JPG or PNG.'));
                img.onload = () => {
                    const S = 128;
                    const c = document.createElement('canvas');
                    c.width = c.height = S;
                    const m = Math.min(img.width, img.height);
                    c.getContext('2d').drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, S, S);
                    resolve(c.toDataURL('image/jpeg', 0.82));
                };
                img.src = reader.result;
            };
            reader.readAsDataURL(file);
        });
    }

    function initProfileUI() {
        buildPickers();
        renderChip();
        profileBtn.addEventListener('click', openProfile);
        cancelProfileBtn.addEventListener('click', closeProfile);
        saveProfileBtn.addEventListener('click', saveDraft);
        profileSheet.addEventListener('click', (e) => { if (e.target === profileSheet) closeProfile(); });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !profileSheet.classList.contains('hidden')) closeProfile();
        });
        nameInput.addEventListener('input', updateProfileSaveState);
        nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') saveDraft(); });
        uploadBtn.addEventListener('click', () => photoInput.click());
        photoInput.addEventListener('change', async () => {
            const file = photoInput.files && photoInput.files[0];
            photoInput.value = '';
            if (!file) return;
            sheetMsg.textContent = '';
            try { draftImg = await processPhoto(file); } catch (err) { sheetMsg.textContent = err.message; }
            refreshDraft();
        });
        removePhotoBtn.addEventListener('click', () => { draftImg = null; refreshDraft(); });
        if (!hadSavedProfile && !welcomePending) openProfile();
    }

    // ---------- Rendering ----------
    function renderBoard() {
        const size = state.size;
        boardEl.style.gridTemplateColumns = `repeat(${size}, 1fr)`;
        boardEl.className = `board size-${size}`;
        boardEl.innerHTML = '';
        const locked = state.gameOver || state.aiThinking || isTurnTimerExpired() ||
            (state.mode === 'online' && state.currentPlayer !== state.myPlayerMark) ||
            (isAI() && state.currentPlayer !== HUMAN_MARK);

        for (let i = 0; i < size * size; i++) {
            const cell = document.createElement('div');
            cell.className = 'cell';
            cell.dataset.index = i;
            const mark = state.board[i];
            if (mark) {
                cell.textContent = mark === 'X' ? 'X' : 'O';
                cell.classList.add('taken', mark === 'X' ? 'x-mark' : 'o-mark');
            } else if (locked) {
                cell.classList.add('locked');
            }
            if (i === state.lastMove) cell.classList.add('last-move');
            if (state.winCombo && state.winCombo.includes(i)) cell.classList.add('win-cell');
            boardEl.appendChild(cell);
        }
    }

    function renderPlayerCard(mark) {
        const info = playerInfo(mark);
        const card = mark === 'X' ? cardX : cardO;
        renderAvatar(mark === 'X' ? avatarX : avatarO, info.avatar);
        (mark === 'X' ? nameX : nameO).textContent = info.name;
        const tag = mark === 'X' ? markX : markO;
        tag.textContent = '';
        const b = document.createElement('b');
        b.textContent = mark;
        tag.appendChild(b);
        if (isMe(mark)) tag.appendChild(document.createTextNode(' · You'));
        card.classList.toggle('active', !state.gameOver && state.currentPlayer === mark);
        card.classList.toggle('winner', state.gameOver && state.winner === mark);
    }

    function updateUI() {
        scoreXEl.textContent = state.scores.X;
        scoreOEl.textContent = state.scores.O;
        renderPlayerCard('X');
        renderPlayerCard('O');

        const cls = (m) => (m === 'X' ? 'x-turn' : 'o-turn');
        const nameOf = (m) => playerInfo(m).name;

        if (state.gameOver) {
            if (state.winner === 'draw') {
                turnHighlight.textContent = '—';
                turnHighlight.className = 'highlight';
                turnText.textContent = " It's a draw!";
                statusEl.textContent = 'Draw! Starting a new round…';
                statusEl.className = 'status draw';
            } else {
                turnHighlight.textContent = state.winner;
                turnHighlight.className = `highlight ${cls(state.winner)}`;
                turnText.textContent = ` · ${nameOf(state.winner)} wins! 🎉`;
                const winnerMessage = isMe(state.winner) ? 'You win!' : `${nameOf(state.winner)} wins the game!`;
                statusEl.textContent = state.timeoutLoser
                    ? `${nameOf(state.timeoutLoser)} ran out of time. ${winnerMessage}`
                    : winnerMessage;
                statusEl.className = 'status win';
            }
        } else {
            turnHighlight.textContent = state.currentPlayer;
            turnHighlight.className = `highlight ${cls(state.currentPlayer)}`;
            turnText.textContent = ` · ${nameOf(state.currentPlayer)}'s turn`;
            statusEl.className = 'status';
            if (state.aiThinking) statusEl.textContent = 'Computer is thinking…';
            else if (state.mode === 'online') {
                statusEl.textContent = state.currentPlayer === state.myPlayerMark
                    ? 'Your move.'
                    : `Waiting for ${nameOf(state.currentPlayer)}…`;
            } else if (isAI()) statusEl.textContent = 'Your move.';
            else statusEl.textContent = `${nameOf(state.currentPlayer)}, make your move.`;
        }
        renderGameHints();
        renderTurnTimer();
        renderBoard();
    }

    function renderGameHints() {
        const gameActive = !gameArea.classList.contains('hidden');
        const showReaction = gameActive && state.reactionVisible;
        const showGGReaction = gameActive && state.gameOver;
        gameHints.classList.toggle('hidden', !gameActive);
        gameWinHint.classList.toggle('hidden', showGGReaction);
        almostMessage.classList.toggle('hidden', !showReaction);
        ggReaction.classList.toggle('hidden', !showGGReaction);
        document.body.classList.toggle('game-active', gameActive);
        document.body.classList.toggle('almost-message-active', showReaction);
        document.body.classList.toggle('gg-reaction-active', showGGReaction);
        setAnimatedHintText(gameWinRule, `Get ${winLen()} in a row.`);
        if (state.gameOver) {
            if (state.winner === 'draw') {
                setAnimatedHintText(winProgress, 'Draw. Starting a new round…');
            } else {
                const winnerName = isMe(state.winner) ? 'You' : playerInfo(state.winner).name;
                setAnimatedHintText(winProgress, `${winnerName} won this round.`);
            }
            return;
        }

        const mark = state.currentPlayer;
        const playerName = isMe(mark) ? 'You' : playerInfo(mark).name;
        const needed = marksNeededForWin(mark);
        if (needed === null) {
            setAnimatedHintText(winProgress, `${playerName} has no open winning line.`);
            return;
        }
        const verb = playerName === 'You' ? 'need' : 'needs';
        const unit = needed === 1 ? 'mark' : 'marks';
        setAnimatedHintText(winProgress, `${playerName} ${verb} ${needed} more ${unit} in a row.`);
    }

    function setAnimatedHintText(element, text) {
        if (element.textContent === text) return;
        element.textContent = text;
        if (element.animate && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
            element.animate(
                [
                    { opacity: 0.55, transform: 'translateY(4px)' },
                    { opacity: 1, transform: 'translateY(0)' },
                ],
                { duration: 240, easing: 'ease-out' }
            );
        }
    }

    // ---------- Game actions ----------
    function applyMove(index) {
        playSoundEffect('move');
        const movingPlayer = state.currentPlayer;
        const wasOneMarkAway = marksNeededForWin(movingPlayer) === 1;
        state.board[index] = state.currentPlayer;
        state.lastMove = index;
        const result = findResult(state.board, state.size, winLen());
        if (result) {
            setAlmostMissedBy(null);
            state.gameOver = true;
            state.winner = result.winner;
            state.winCombo = result.indices;
            if (result.winner !== 'draw') state.scores[result.winner]++;
            if (result.winner === 'draw') clearGameReaction();
            else showGameReaction(isMe(result.winner) ? 'win' : 'loss');
        } else {
            state.currentPlayer = state.currentPlayer === 'X' ? 'O' : 'X';
            setAlmostMissedBy(wasOneMarkAway ? movingPlayer : null);
        }
        updateUI();
        if (result) {
            if (result.winner === 'draw') playSoundEffect('draw');
            else playSoundEffect(isMe(result.winner) ? 'win' : 'loss');
        }
        if (result && result.winner !== 'draw') launchConfetti();

        if (state.mode === 'online' && state.conn && state.conn.open) {
            state.conn.send({ type: 'move', ...snapshot() });
        }
        if (state.gameOver && state.winner === 'draw') scheduleDrawRestart();
        scheduleAiMove();
    }

    function scheduleDrawRestart() {
        clearDrawRestartTimer();
        if (state.mode === 'online' && !state.isHost) return;
        drawRestartTimer = setTimeout(() => {
            drawRestartTimer = null;
            if (state.gameOver && state.winner === 'draw') newGame(state.mode === 'online');
        }, DRAW_RESTART_DELAY);
    }

    function snapshot() {
        return {
            size: state.size,
            board: state.board,
            currentPlayer: state.currentPlayer,
            gameOver: state.gameOver,
            winner: state.winner,
            winCombo: state.winCombo,
            lastMove: state.lastMove,
            scores: state.scores,
            timedMode: state.timedMode,
            turnTimeLimit: state.turnTimeLimit,
            timeoutLoser: state.timeoutLoser,
            almostMissedBy: state.almostMissedBy,
        };
    }

    function applyRemoteState(data) {
        clearAiTimer();
        const gameJustEnded = !state.gameOver && data.gameOver;
        state.size = data.size || 3;
        if (typeof data.timedMode === 'boolean') setTimedMode(data.timedMode);
        if (TURN_TIME_OPTIONS.includes(data.turnTimeLimit)) {
            setTurnTimeLimit(data.turnTimeLimit);
        }
        state.board = data.board.slice();
        state.currentPlayer = data.currentPlayer;
        state.gameOver = data.gameOver;
        state.winner = data.winner;
        state.timeoutLoser = data.timeoutLoser || null;
        if (data.almostMissedBy === 'X' || data.almostMissedBy === 'O') setAlmostMissedBy(data.almostMissedBy);
        else state.almostMissedBy = null;
        state.winCombo = data.winCombo ? data.winCombo.slice() : null;
        state.lastMove = data.lastMove ?? null;
        state.scores = { X: data.scores.X, O: data.scores.O };
        if (state.board.length !== state.size * state.size) state.board = emptyBoard(state.size);
        if (gameJustEnded) {
            if (state.winner === 'draw') clearGameReaction();
            else showGameReaction(isMe(state.winner) ? 'win' : 'loss');
        }
        updateUI();
        if (gameJustEnded) {
            if (state.winner === 'draw') playSoundEffect('draw');
            else {
                playSoundEffect(isMe(state.winner) ? 'win' : 'loss');
                launchConfetti();
            }
        }
        if (state.gameOver && state.winner === 'draw' && state.mode === 'online' && state.isHost) {
            scheduleDrawRestart();
        }
    }

    function handleBoardClick(e) {
        const cell = e.target.closest('.cell');
        if (!cell) return;
        const index = parseInt(cell.dataset.index, 10);
        if (state.gameOver || state.aiThinking || isTurnTimerExpired() || state.board[index] !== null) {
            playSoundEffect('click');
            return;
        }
        if ((state.mode === 'online' && state.currentPlayer !== state.myPlayerMark) ||
            (isAI() && state.currentPlayer !== HUMAN_MARK)) {
            playSoundEffect('click');
            return;
        }
        applyMove(index);
    }

    function newGame(broadcast = true) {
        resetRound();
        updateUI();
        if (broadcast && state.mode === 'online' && state.conn && state.conn.open) {
            state.conn.send({ type: 'reset', size: state.size });
        }
    }

    // ---------- Lobby controls ----------
    function updateHint() {
        const n = WIN_LENGTH[state.size];
        winHint.innerHTML = `Get <b>${n} in a row</b> to win.`;
        // mini diagram: a diagonal line of n marks on a size x size grid
        rulesDemo.style.gridTemplateColumns = `repeat(${state.size}, 1fr)`;
        rulesDemo.innerHTML = '';
        for (let r = 0; r < state.size; r++) {
            for (let c = 0; c < state.size; c++) {
                const cell = document.createElement('i');
                if (r === c && r < n) cell.className = 'on';
                rulesDemo.appendChild(cell);
            }
        }
    }

    function setBoardSize(size) {
        state.size = size;
        sizeBtns.forEach((b) => b.classList.toggle('active', parseInt(b.dataset.size, 10) === size));
        updateHint();
    }

    function setOpponent(opp) {
        state.opponent = opp;
        oppBtns.forEach((b) => b.classList.toggle('active', b.dataset.opp === opp));
        setOptionRowVisible(difficultyRow, state.mode === 'offline' && opp === 'ai');
    }

    function setDifficulty(diff) {
        state.difficulty = diff;
        diffBtns.forEach((b) => b.classList.toggle('active', b.dataset.diff === diff));
    }

    function setOptionRowVisible(row, visible) {
        const wasHidden = row.classList.contains('hidden');
        const wasExiting = row.classList.contains('option-row-exit');
        if (!visible) {
            if (!wasHidden && !wasExiting) {
                row.classList.remove('option-row-enter');
                row.classList.add('option-row-exit');
            }
            return;
        }
        row.classList.remove('hidden', 'option-row-exit');
        if (wasHidden || wasExiting) {
            row.classList.remove('option-row-enter');
            requestAnimationFrame(() => {
                if (!row.classList.contains('hidden') && !row.classList.contains('option-row-exit')) {
                    row.classList.add('option-row-enter');
                }
            });
        }
    }

    document.querySelectorAll('#lobby > .option-row').forEach((row) => {
        row.addEventListener('animationend', (event) => {
            if (event.animationName === 'option-row-enter') {
                row.classList.remove('option-row-enter');
            } else if (event.animationName === 'option-row-exit' && row.classList.contains('option-row-exit')) {
                row.classList.remove('option-row-exit');
                row.classList.add('hidden');
            }
        });
    });

    function setTimedMode(enabled) {
        state.timedMode = enabled;
        classicModeBtn.classList.toggle('active', !enabled);
        timedModeBtn.classList.toggle('active', enabled);
        setOptionRowVisible(timerDurationRow, enabled);
    }

    function setTurnTimeLimit(seconds) {
        if (!TURN_TIME_OPTIONS.includes(seconds)) return;
        state.turnTimeLimit = seconds;
        timerDurationBtns.forEach((button) => {
            const selected = parseInt(button.dataset.seconds, 10) === seconds;
            button.classList.toggle('active', selected);
            button.setAttribute('aria-pressed', String(selected));
        });
        timedModeBtn.textContent = `Timed · ${state.turnTimeLimit}s`;
    }

    function setMode(mode) {
        state.mode = mode;
        offlineModeBtn.classList.toggle('active', mode === 'offline');
        onlineModeBtn.classList.toggle('active', mode === 'online');
        setOptionRowVisible(opponentRow, mode === 'offline');
        setOptionRowVisible(difficultyRow, mode === 'offline' && state.opponent === 'ai');
    }

    function showLobbyMain() {
        onlineSection.classList.add('hidden');
        document.querySelectorAll('#lobby > .option-row').forEach((row) => {
            if (row === opponentRow) setOptionRowVisible(row, state.mode === 'offline');
            else if (row === difficultyRow) setOptionRowVisible(row, state.mode === 'offline' && state.opponent === 'ai');
            else if (row === timerDurationRow) setOptionRowVisible(row, state.timedMode);
            else setOptionRowVisible(row, true);
        });
        rulesCard.classList.remove('hidden');
        proceedBtn.parentElement.classList.remove('hidden');
    }

    function showLobbyOnline() {
        document.querySelectorAll('#lobby > .option-row').forEach((row) => setOptionRowVisible(row, false));
        rulesCard.classList.add('hidden');
        proceedBtn.parentElement.classList.add('hidden');
        onlineSection.classList.remove('hidden');
        hostIdDisplay.classList.add('hidden');
        hostBtn.disabled = false;
        hostBtn.textContent = 'Host Game';
        connectionStatus.textContent = `Board ${state.size}×${state.size} – get ${WIN_LENGTH[state.size]} in a row to win. Choose Host or Join.`;
    }

    function proceed() {
        if (state.mode === 'offline') {
            resetAll();
            lobby.classList.add('hidden');
            gameArea.classList.remove('hidden');
            updateUI();
        } else {
            disconnectOnline(true);
            showLobbyOnline();
        }
    }

    function goBackToLobby(message, title) {
        if (message && state.mode === 'online') playSoundEffect('opponentLeft');
        disconnectOnline(true);
        resetAll();
        gameArea.classList.add('hidden');
        lobby.classList.remove('hidden');
        showLobbyMain();
        updateUI();
        if (message) {
            // show message in online section if we're coming from an online game
            if (state.mode === 'online') {
                showLobbyOnline();
                connectionStatus.textContent = title ? `${title} ${message}` : message;
            }
            appNoticeTitle.textContent = title || 'Connection ended';
            appNoticeMessage.textContent = message;
            appNotice.classList.remove('hidden');
            dismissAppNotice.focus();
        }
    }

    let lastOpponentLeftTaunt = -1;
    function opponentLeftMessage() {
        let index = Math.floor(Math.random() * OPPONENT_LEFT_TAUNTS.length);
        if (index === lastOpponentLeftTaunt) index = (index + 1) % OPPONENT_LEFT_TAUNTS.length;
        lastOpponentLeftTaunt = index;
        return OPPONENT_LEFT_TAUNTS[index];
    }

    // ---------- PeerJS (online) ----------
    const ROOM_PREFIX = 'ttt-';
    const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const DEFAULT_ICE = [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun2.l.google.com:19302' },
    ];
    let hostRetries = 0;

    function makeRoomCode() {
        let c = '';
        for (let i = 0; i < 5; i++) c += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
        return c;
    }
    // Accepts a bare code ("K7M2P") or a full invite link (".../?room=K7M2P")
    function parseRoomInput(v) {
        v = (v || '').trim();
        const m = v.match(/[?&]room=([A-Za-z0-9-]+)/);
        if (m) v = m[1];
        return v.replace(/^ttt-/i, '').toUpperCase();
    }
    function inviteLink(code) {
        const u = new URL(window.location.href);
        u.search = '';
        u.hash = '';
        u.searchParams.set('room', code);
        return u.toString();
    }

    function setupPeer(customId) {
        const iceServers = (window.TTT_CONFIG && window.TTT_CONFIG.iceServers) || DEFAULT_ICE;
        state.peer = new Peer(customId, { debug: 1, config: { iceServers } });
        state.peer.on('connection', (conn) => {
            if (state.conn) { conn.close(); return; }
            state.conn = conn;
            state.isHost = true;
            state.myPlayerMark = 'X';
            setupConnection(conn);
        });
        state.peer.on('error', (err) => {
            console.error(err);
            if (err.type === 'unavailable-id' && state.isHost && !state.connected && hostRetries < 5) {
                hostRetries++;
                hostGame(true);   // room code collision: pick another one
                return;
            }
            if (err.type === 'peer-unavailable') {
                connectionStatus.textContent = 'Room not found. Check the code, or ask your opponent to host again.';
            } else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(err.type)) {
                connectionStatus.textContent = 'Cannot reach the matchmaking server. Check your internet or firewall.';
            } else {
                connectionStatus.textContent = 'Error: ' + (err.message || err.type);
            }
            hostBtn.disabled = false;
            hostBtn.textContent = 'Host Game';
        });
    }

    function setupConnection(conn) {
        conn.on('open', () => {
            if (conn !== state.conn) return;
            state.connected = true;
            sendProfile(conn);
            lobby.classList.add('hidden');
            gameArea.classList.remove('hidden');
            if (state.isHost) {
                state.myPlayerMark = 'X';
                resetRound();
                state.scores = { X: 0, O: 0 };
                conn.send({ type: 'sync', ...snapshot() });
            } else {
                state.myPlayerMark = 'O';
            }
            updateUI();
        });

        conn.on('data', (data) => {
            if (conn !== state.conn || !data) return;
            if (data.type === 'profile') {
                state.opp = sanitizeProfile(data.profile, 'Opponent');
                updateUI();
            } else if (data.type === 'move') {
                if (state.gameOver) return;
                if (state.isHost && state.timedMode && isTurnTimerExpired()) {
                    finishByTimeout();
                    return;
                }
                playSoundEffect('move');
                applyRemoteState(data);
            } else if (data.type === 'sync') {
                applyRemoteState(data);
            } else if (data.type === 'timeout' && !state.isHost) {
                applyRemoteState(data);
            } else if (data.type === 'reset') {
                state.size = data.size || state.size;
                resetRound();
                updateUI();
            } else if (data.type === 'disconnect') {
                goBackToLobby(opponentLeftMessage(), 'Your opponent left the game.');
            }
        });

        conn.on('close', () => {
            if (conn !== state.conn) return;
            goBackToLobby(
                'They may have left or lost connection. Either way, rematch time!',
                'Your opponent disconnected.'
            );
        });
        conn.on('error', (err) => {
            console.error('Connection error:', err);
            connectionStatus.textContent = 'Connection error.';
        });
    }

    function hostGame(isRetry) {
        if (!isRetry) hostRetries = 0;
        disconnectOnline(true);
        const code = makeRoomCode();
        state.roomCode = code;
        setupPeer(ROOM_PREFIX + code);
        state.isHost = true;
        hostBtn.disabled = true;
        hostBtn.textContent = 'Waiting…';
        state.peer.on('open', () => {
            roomIdText.textContent = code;
            hostIdDisplay.classList.remove('hidden');
            connectionStatus.textContent = 'Send the invite link (or the code) to your opponent.';
        });
    }

    function joinGame() {
        const code = parseRoomInput(joinInput.value);
        if (!code) { connectionStatus.textContent = 'Please enter a room code or invite link.'; return; }
        if (!state.peer) setupPeer(undefined);
        connectionStatus.textContent = 'Connecting…';
        const go = () => connectToPeer(ROOM_PREFIX + code);
        if (state.peer.id) go(); else state.peer.once('open', go);
    }

    function connectToPeer(remoteId) {
        const conn = state.peer.connect(remoteId, { reliable: true });
        state.conn = conn;
        state.isHost = false;
        state.myPlayerMark = 'O';
        setupConnection(conn);
        setTimeout(() => {
            if (state.conn === conn && !state.connected) {
                connectionStatus.textContent =
                    'Could not connect. The room may not exist, or the network blocks peer-to-peer (see README → TURN).';
            }
        }, 15000);
    }

    function disconnectOnline(silent) {
        const conn = state.conn;
        const peer = state.peer;
        state.conn = null;   // detach first so close handlers ignore it
        state.peer = null;
        state.connected = false;
        state.isHost = false;
        state.myPlayerMark = null;
        state.opp = null;
        try { if (conn && conn.open) conn.send({ type: 'disconnect' }); } catch (e) { /* ignore */ }
        try { if (conn) conn.close(); } catch (e) { /* ignore */ }
        try { if (peer) peer.destroy(); } catch (e) { /* ignore */ }
        hostIdDisplay.classList.add('hidden');
        hostBtn.disabled = false;
        hostBtn.textContent = 'Host Game';
        if (!silent) connectionStatus.textContent = 'Disconnected.';
    }

    // ---------- Events ----------
    document.addEventListener('click', (event) => {
        if (!(event.target instanceof Element)) return;
        const clickable = event.target.closest('button');
        if (clickable && !clickable.matches(':disabled')) playSoundEffect('click');
    }, true);

    offlineModeBtn.addEventListener('click', () => setMode('offline'));
    onlineModeBtn.addEventListener('click', () => setMode('online'));
    classicModeBtn.addEventListener('click', () => setTimedMode(false));
    timedModeBtn.addEventListener('click', () => setTimedMode(true));
    timerDurationBtns.forEach((button) => {
        button.addEventListener('click', () => setTurnTimeLimit(parseInt(button.dataset.seconds, 10)));
    });
    sizeBtns.forEach((b) => b.addEventListener('click', () => setBoardSize(parseInt(b.dataset.size, 10))));
    oppBtns.forEach((b) => b.addEventListener('click', () => setOpponent(b.dataset.opp)));
    diffBtns.forEach((b) => b.addEventListener('click', () => setDifficulty(b.dataset.diff)));
    proceedBtn.addEventListener('click', proceed);
    onlineBackBtn.addEventListener('click', () => { disconnectOnline(true); showLobbyMain(); });

    boardEl.addEventListener('click', handleBoardClick);
    resetBtn.addEventListener('click', () => newGame(true));
    backBtn.addEventListener('click', () => goBackToLobby());
    dismissAppNotice.addEventListener('click', () => appNotice.classList.add('hidden'));
    continueWelcomeBtn.addEventListener('click', () => {
        welcomePending = false;
        welcomeSheet.classList.add('hidden');
        if (requiresProfileName) openProfile();
        else joinPendingInvite();
    });

    hostBtn.addEventListener('click', () => hostGame(false));
    joinBtn.addEventListener('click', joinGame);
    joinInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') joinGame(); });
    copyLinkBtn.addEventListener('click', () => {
        const link = inviteLink(state.roomCode || roomIdText.textContent);
        const done = () => {
            connectionStatus.textContent = HOST.shareable
                ? 'Invite link copied! Send it to your opponent.'
                : 'Link copied, but it only works on this computer/network. Open the game from your Dev Tunnel or GitHub Pages link to invite someone else.';
        };
        const fallback = () => { joinInput.value = link; joinInput.select(); document.execCommand('copy'); done(); };
        if (navigator.clipboard) navigator.clipboard.writeText(link).then(done).catch(fallback); else fallback();
    });
    copyIdBtn.addEventListener('click', () => {
        const text = roomIdText.textContent;
        const done = () => { connectionStatus.textContent = 'Code copied!'; };
        if (navigator.clipboard) {
            navigator.clipboard.writeText(text).then(done).catch(fallbackCopy);
        } else fallbackCopy();
        function fallbackCopy() {
            const range = document.createRange();
            range.selectNode(roomIdText);
            window.getSelection().removeAllRanges();
            window.getSelection().addRange(range);
            document.execCommand('copy');
            done();
        }
    });

    window.addEventListener('beforeunload', () => disconnectOnline(true));

    // ---------- Init ----------
    setMode('offline');
    setOpponent('human');
    setDifficulty('normal');
    setBoardSize(3);
    resetAll();
    updateUI();

    const roomParam = new URLSearchParams(window.location.search).get('room');
    pendingInviteCode = roomParam ? parseRoomInput(roomParam) : '';

    initHostBadge();
    initProfileUI();

    if (pendingInviteCode) {
        setMode('online');
        showLobbyOnline();
        welcomeMessage.textContent = 'Need a quick break from work? Your friend is waiting—join their Tic Tac Toe match!';
    } else {
        welcomeMessage.textContent = 'Need a quick break from work? Play Tic Tac Toe and challenge a friend!';
    }
    welcomeSheet.classList.remove('hidden');
})();
