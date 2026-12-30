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
    const VALID_SIZES = [3, 5, 7];
    const MUTE_KEY = 'ttt-muted-v1';
    const THEME_KEY = 'ttt-theme-v1';
    const CHESS_PIECE_RE = /^[wb][KQRBNP]$/;
    const CHESS_DRAW_REASONS = ['stalemate', 'material', 'fifty', 'repetition'];
    const CHESS_DRAW_TEXT = {
        stalemate: 'Draw by stalemate.',
        material: 'Draw: not enough pieces left to checkmate.',
        fifty: 'Draw by the fifty-move rule.',
        repetition: 'Draw by threefold repetition.',
    };
    const SOUND_EFFECTS = {
        turn: [
            { frequency: 1318.5, delay: 0, duration: 0.45, volume: 0.16 },
            { frequency: 1975.5, delay: 0.02, duration: 0.35, volume: 0.06 },
            { frequency: 1046.5, delay: 0.22, duration: 0.6, volume: 0.14 },
        ],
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
        previousBoardSize: 3,
        game: 'ttt',
        currentPlayer: 'X',
        starter: 'X',           // who opens the current tic tac toe round (alternates between rounds)
        muted: false,
        halfmoveClock: 0,       // chess: moves since the last capture or pawn move
        positionCounts: {},     // chess: how often each position occurred (threefold repetition)
        drawReason: null,
        gameOver: false,
        winner: null,
        winCombo: null,
        lastMove: null,
        scores: { X: 0, O: 0, draw: 0 },
        mode: 'offline',        // 'offline' | 'online'
        opponent: 'human',      // offline only: 'human' | 'ai'
        difficulty: 'normal',   // 'easy' | 'normal' | 'hard'
        timedMode: false,
        winLimit: 0,
        turnTimeLimit: TURN_TIME_OPTIONS[0],
        timeoutLoser: null,
        almostMissedBy: null,
        reactionType: null,
        reactionVisible: false,
        aiThinking: false,
        peer: null,
        conn: null,
        voiceCall: null,
        pendingVoiceCall: null,
        localAudioStream: null,
        opponentMicStatus: 'off',
        isHost: false,
        myPlayerMark: null,
        connected: false,
        chessSelected: null,
        chessLastMove: null,
        capturedPieces: { w: [], b: [] },
        enPassant: null,
        castling: { wK: true, wQ: true, bK: true, bQ: true },
        chatMessages: [],
        chatUnread: 0,
        chatOpen: true,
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
    let remoteVoiceConnected = false;
    let pendingInviteCode = '';
    let welcomePending = true;

    // ---------- DOM ----------
    const $ = (id) => document.getElementById(id);
    const chatShell = $('chatShell');
    const chatPanel = $('chatPanel');
    const chatMessages = $('chatMessages');
    const chatForm = $('chatForm');
    const chatInput = $('chatInput');
    const boardEl = $('board');
    const chessCaptures = $('chessCaptures');
    const whiteCaptured = $('whiteCaptured');
    const blackCaptured = $('blackCaptured');
    const statusEl = $('status');
    const gameHints = $('gameHints');
    const gameWinHint = $('gameWinHint');
    const gameWinRule = $('gameWinRule');
    const ggReaction = $('ggReaction');
    const winProgress = $('winProgress');
    const winProgressLabel = $('winProgressLabel');
    const almostMessage = $('almostMessage');
    const almostMessageGif = $('almostMessageGif');
    const almostMessageText = $('almostMessageText');
    const turnTimerWrap = $('turnTimerWrap');
    const turnTimerValue = $('turnTimerValue');
    const timerDurationRow = $('timerDurationRow');
    const confettiCanvas = $('confettiCanvas');
    const appNotice = $('appNotice');
    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    const appNoticeTitle = $('appNoticeTitle');
    const appNoticeMessage = $('appNoticeMessage');
    const dismissAppNotice = $('dismissAppNotice');
    const leaveRoomBtn = $('leaveRoomBtn');
    const updateNotice = $('updateNotice');
    const refreshGameBtn = $('refreshGameBtn');
    const laterUpdateBtn = $('laterUpdateBtn');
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
    const settingsBtn = $('settingsBtn');
    const settingsSheet = $('settingsSheet');
    const closeSettingsBtn = $('closeSettingsBtn');
    const themeSelect = $('themeSelect');
    const muteBtn = $('muteBtn');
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
    const contentEl = document.querySelector('.content');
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
    const timerModeRow = $('timerModeRow');
    const classicModeBtn = $('classicModeBtn');
    const timedModeBtn = $('timedModeBtn');
    const timerDurationBtns = document.querySelectorAll('.timer-duration-btn');
    const gameRow = $('gameRow');
    const gameBtns = document.querySelectorAll('.game-btn');
    const winHint = $('winHint');
    const rulesCard = $('rulesCard');
    const rulesDemo = $('rulesDemo');
    const sizeBtns = document.querySelectorAll('.size-btn');
    const winLimitRow = $('winLimitRow');
    const winLimitBtns = document.querySelectorAll('.win-limit-btn');
    const WIN_LIMIT_OPTIONS = [0, 3, 5, 10];
    const ngNotice = $('ngNotice');
    const ngMessage = $('ngMessage');
    let ngPending = false;   // I asked for a new game and am waiting for the other player
    const oppBtns = document.querySelectorAll('.opp-btn');
    const diffBtns = document.querySelectorAll('.diff-btn');

    // ---------- Helpers ----------
    const emptyBoard = (size) => Array(size * size).fill(null);
    const isAI = () => state.mode === 'offline' && state.opponent === 'ai';
    const winLen = () => WIN_LENGTH[state.size];
    const PIECES = {
        wK: '♔', wQ: '♕', wR: '♖', wB: '♗', wN: '♘', wP: '♙',
        bK: '♚', bQ: '♛', bR: '♜', bB: '♝', bN: '♞', bP: '♟',
    };
    const CHESS_GLYPHS = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' };

    function emptyChessBoard() {
        return [
            'bR', 'bN', 'bB', 'bQ', 'bK', 'bB', 'bN', 'bR',
            'bP', 'bP', 'bP', 'bP', 'bP', 'bP', 'bP', 'bP',
            null, null, null, null, null, null, null, null,
            null, null, null, null, null, null, null, null,
            null, null, null, null, null, null, null, null,
            null, null, null, null, null, null, null, null,
            'wP', 'wP', 'wP', 'wP', 'wP', 'wP', 'wP', 'wP',
            'wR', 'wN', 'wB', 'wQ', 'wK', 'wB', 'wN', 'wR',
        ];
    }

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
        if (!pattern || state.muted) return;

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
        if (state.game === 'chess') {
            state.size = 8;
            state.board = emptyChessBoard();
            state.enPassant = null;
            state.castling = { wK: true, wQ: true, bK: true, bQ: true };
            state.chessSelected = null;
            state.chessLastMove = null;
            state.capturedPieces = { w: [], b: [] };
        } else {
            state.board = emptyBoard(state.size);
        }
        state.currentPlayer = state.game === 'chess' ? 'X' : state.starter;
        state.gameOver = false;
        state.winner = null;
        state.timeoutLoser = null;
        state.winCombo = null;
        state.lastMove = null;
        state.drawReason = null;
        state.halfmoveClock = 0;
        state.positionCounts = {};
        if (state.game === 'chess') recordChessPosition();
    }

    function resetAll() {
        state.starter = 'X';
        resetRound();
        state.scores = { X: 0, O: 0, draw: 0 };
        state.chatMessages = [];
        state.chatUnread = 0;
        state.chatOpen = true;
        if (chatPanel) {
            chatPanel.classList.remove('hidden');
            if (chatMessages) chatMessages.replaceChildren();
        }
    }

    // ---------- Win detection (pure) ----------
    function hasOpenLine(board, size, len) {
        for (let r = 0; r < size; r++) {
            for (let c = 0; c < size; c++) {
                for (const [dr, dc] of DIRS) {
                    const er = r + (len - 1) * dr;
                    const ec = c + (len - 1) * dc;
                    if (er < 0 || er >= size || ec < 0 || ec >= size) continue;
                    let x = false, o = false;
                    for (let i = 0; i < len; i++) {
                        const cell = board[(r + i * dr) * size + (c + i * dc)];
                        if (cell === 'X') x = true;
                        else if (cell === 'O') o = true;
                    }
                    if (!x || !o) return true;
                }
            }
        }
        return false;
    }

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
        // All board sizes: draw early once every possible line already has both X and O.
        if (!hasOpenLine(board, size, len)) return { winner: 'draw', indices: null };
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















    const UPDATE_CHECK_FILES = ['index.html', 'script.js', 'relay.js', 'style.css', 'config.js'];
    let updateSnapshot = null;
    let lastDetectedSnapshot = null;
    let updateCheckInFlight = false;

    async function readUpdateSnapshot() {
        const entries = await Promise.all(UPDATE_CHECK_FILES.map(async (file) => {
            const url = new URL(file, window.location.href);
            url.searchParams.set('__update_check', String(Date.now()));
            const response = await fetch(url, { cache: 'no-store' });
            if (!response.ok) throw new Error(`Could not check ${file}: HTTP ${response.status}`);
            return [file, await response.text()];
        }));
        return Object.fromEntries(entries);
    }

    function snapshotsMatch(left, right) {
        return UPDATE_CHECK_FILES.every((file) => left[file] === right[file]);
    }

    async function checkForGameUpdates() {
        if (window.location.protocol === 'file:' || updateCheckInFlight || document.hidden) return;
        updateCheckInFlight = true;
        try {
            const latest = await readUpdateSnapshot();
            if (!updateSnapshot) {
                updateSnapshot = latest;
            } else if (!snapshotsMatch(updateSnapshot, latest)) {
                const isNewUpdate = !lastDetectedSnapshot || !snapshotsMatch(lastDetectedSnapshot, latest);
                lastDetectedSnapshot = latest;
                if (isNewUpdate) {
                    updateNotice.classList.remove('hidden');
                }
            }
        } catch (error) {
            console.warn('Could not check for game updates:', error);
        } finally {
            updateCheckInFlight = false;
        }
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
        const active = state.timedMode && !state.gameOver && !state.opponentLeft && !gameArea.classList.contains('hidden');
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

    // ---------- Chess ----------
    function pieceColor(piece) {
        return piece ? piece[0] : null;
    }

    function chessSide(mark) {
        return mark === 'X' ? 'w' : 'b';
    }

    function chessMark(side) {
        return side === 'w' ? 'X' : 'O';
    }

    function isOwnChessPiece(piece, side) {
        return piece && pieceColor(piece) === side;
    }

    function isOpponentChessPiece(piece, side) {
        return piece && pieceColor(piece) !== side;
    }

    function pseudoChessMoves(board, from, ctx = state) {
        const piece = board[from];
        if (!piece) return [];
        const side = pieceColor(piece);
        const type = piece[1];
        const r = Math.floor(from / 8);
        const c = from % 8;
        const moves = [];
        const addSliding = (dr, dc) => {
            let rr = r + dr;
            let cc = c + dc;
            while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
                const to = rr * 8 + cc;
                if (!board[to]) moves.push(to);
                else {
                    if (isOpponentChessPiece(board[to], side) && board[to][1] !== 'K') moves.push(to);
                    break;
                }
                rr += dr;
                cc += dc;
            }
        };

        if (type === 'P') {
            const direction = side === 'w' ? -1 : 1;
            const startRow = side === 'w' ? 6 : 1;
            const one = (r + direction) * 8 + c;
            if (r + direction >= 0 && r + direction < 8 && !board[one]) {
                moves.push(one);
                const two = (r + direction * 2) * 8 + c;
                if (r === startRow && !board[two]) moves.push(two);
            }
            for (const dc of [-1, 1]) {
                const rr = r + direction;
                const cc = c + dc;
                if (rr < 0 || rr >= 8 || cc < 0 || cc >= 8) continue;
                const to = rr * 8 + cc;
                if (isOpponentChessPiece(board[to], side) && board[to][1] !== 'K') moves.push(to);
                if (ctx.enPassant === to) {
                    const pawnIndex = to - direction * 8;
                    const pawn = board[pawnIndex];
                    if (pawn && pawn === (side === 'w' ? 'bP' : 'wP')) moves.push(to);
                }
            }
        } else if (type === 'N') {
            for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
                const rr = r + dr, cc = c + dc;
                if (rr < 0 || rr >= 8 || cc < 0 || cc >= 8) continue;
                const to = rr * 8 + cc;
                if (!board[to] || (isOpponentChessPiece(board[to], side) && board[to][1] !== 'K')) moves.push(to);
            }
        } else if (type === 'B') {
            for (const dir of [[-1,-1],[-1,1],[1,-1],[1,1]]) addSliding(dir[0], dir[1]);
        } else if (type === 'R') {
            for (const dir of [[-1,0],[1,0],[0,-1],[0,1]]) addSliding(dir[0], dir[1]);
        } else if (type === 'Q') {
            for (const dir of [[-1,-1],[-1,1],[1,-1],[1,1],[-1,0],[1,0],[0,-1],[0,1]]) addSliding(dir[0], dir[1]);
        } else if (type === 'K') {
            for (let dr = -1; dr <= 1; dr++) {
                for (let dc = -1; dc <= 1; dc++) {
                    if (!dr && !dc) continue;
                    const rr = r + dr, cc = c + dc;
                    if (rr < 0 || rr >= 8 || cc < 0 || cc >= 8) continue;
                    const to = rr * 8 + cc;
                    if (!board[to] || (isOpponentChessPiece(board[to], side) && board[to][1] !== 'K')) moves.push(to);
                }
            }
            if (!isKingInCheck(board, side)) {
                const rank = side === 'w' ? 7 : 0;
                if (ctx.castling[side + 'K'] && board[rank * 8 + 7] === side + 'R' &&
                    !board[rank * 8 + 5] && !board[rank * 8 + 6] &&
                    !isSquareAttacked(board, rank * 8 + 5, side) &&
                    !isSquareAttacked(board, rank * 8 + 6, side)) moves.push(rank * 8 + 6);
                if (ctx.castling[side + 'Q'] && board[rank * 8] === side + 'R' &&
                    !board[rank * 8 + 1] && !board[rank * 8 + 2] && !board[rank * 8 + 3] &&
                    !isSquareAttacked(board, rank * 8 + 3, side) &&
                    !isSquareAttacked(board, rank * 8 + 2, side)) moves.push(rank * 8 + 2);
            }
        }
        return moves;
    }

    function isSquareAttacked(board, square, defendingSide) {
        const attacker = defendingSide === 'w' ? 'b' : 'w';
        for (let from = 0; from < 64; from++) {
            const piece = board[from];
            if (!piece || pieceColor(piece) !== attacker) continue;
            const type = piece[1];
            const r = Math.floor(from / 8), c = from % 8;
            const tr = Math.floor(square / 8), tc = square % 8;
            const dr = tr - r, dc = tc - c;
            if (type === 'P') {
                const direction = attacker === 'w' ? -1 : 1;
                if (dr === direction && Math.abs(dc) === 1) return true;
            } else if (type === 'N') {
                if ((Math.abs(dr) === 2 && Math.abs(dc) === 1) || (Math.abs(dr) === 1 && Math.abs(dc) === 2)) return true;
            } else if (type === 'K') {
                if (Math.abs(dr) <= 1 && Math.abs(dc) <= 1) return true;
            } else {
                let line = false;
                if (type === 'B') line = Math.abs(dr) === Math.abs(dc);
                if (type === 'R') line = dr === 0 || dc === 0;
                if (type === 'Q') line = dr === 0 || dc === 0 || Math.abs(dr) === Math.abs(dc);
                if (!line || (!dr && !dc)) continue;
                const sr = Math.sign(dr), sc = Math.sign(dc);
                let rr = r + sr, cc = c + sc;
                let clear = true;
                while (rr !== tr || cc !== tc) {
                    if (board[rr * 8 + cc]) { clear = false; break; }
                    rr += sr;
                    cc += sc;
                }
                if (clear) return true;
            }
        }
        return false;
    }

    function isKingInCheck(board, side) {
        const kingIndex = board.indexOf(side + 'K');
        return kingIndex >= 0 && isSquareAttacked(board, kingIndex, side);
    }

    function legalChessMoves(board, from, ctx = state) {
        const piece = board[from];
        if (!piece) return [];
        const side = pieceColor(piece);
        return pseudoChessMoves(board, from, ctx).filter((to) => {
            const copy = board.slice();
            copy[to] = copy[from];
            copy[from] = null;
            if (piece === side + 'P' && ctx.enPassant === to) {
                const direction = side === 'w' ? -1 : 1;
                copy[to - direction * 8] = null;
            }
            if (piece === side + 'K' && Math.abs(to - from) === 2) {
                const rank = Math.floor(from / 8);
                if (to > from) {
                    copy[rank * 8 + 5] = copy[rank * 8 + 7];
                    copy[rank * 8 + 7] = null;
                } else {
                    copy[rank * 8 + 3] = copy[rank * 8];
                    copy[rank * 8] = null;
                }
            }
            return !isKingInCheck(copy, side);
        });
    }

    function allLegalChessMoves(board, side, ctx = state) {
        const moves = [];
        for (let from = 0; from < 64; from++) {
            if (pieceColor(board[from]) === side) {
                for (const to of legalChessMoves(board, from, ctx)) moves.push({ from, to });
            }
        }
        return moves;
    }

    // ----- Chess engine helpers (no DOM) -----
    const CHESS_VALUES = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 0 };
    const CHESS_SEARCH_DEPTH = { easy: 1, normal: 2, hard: 4 };
    const CHESS_MATE = 100000;
    const CHESS_NAMES = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn' };

    function copyChessContext(ctx) {
        return { enPassant: ctx.enPassant, castling: { ...ctx.castling } };
    }

    // Plays a move on `board` in place and updates `ctx` (en passant square + castling rights).
    // Used for real moves and for the computer's search. Returns the captured piece, if any.
    function playChessMove(board, ctx, from, to) {
        const piece = board[from];
        const side = pieceColor(piece);
        let captured = board[to];

        if (piece === side + 'P' && ctx.enPassant === to && !captured) {
            // the captured pawn sits next to the mover, one rank behind the target square
            const capturedIndex = to + (side === 'w' ? 8 : -8);
            captured = board[capturedIndex];
            board[capturedIndex] = null;
        }
        board[to] = piece;
        board[from] = null;

        if (piece === side + 'K' && Math.abs(to - from) === 2) {
            const rank = Math.floor(from / 8);
            if (to > from) {
                board[rank * 8 + 5] = board[rank * 8 + 7];
                board[rank * 8 + 7] = null;
            } else {
                board[rank * 8 + 3] = board[rank * 8];
                board[rank * 8] = null;
            }
        }
        if (piece === side + 'P' && (to < 8 || to >= 56)) board[to] = side + 'Q';

        ctx.enPassant = (piece === side + 'P' && Math.abs(to - from) === 16) ? (from + to) / 2 : null;
        if (piece === side + 'K') {
            ctx.castling[side + 'K'] = false;
            ctx.castling[side + 'Q'] = false;
        }
        for (const square of [from, to]) {      // a rook that moved or was captured ends castling on that side
            if (square === 63) ctx.castling.wK = false;
            else if (square === 56) ctx.castling.wQ = false;
            else if (square === 7) ctx.castling.bK = false;
            else if (square === 0) ctx.castling.bQ = false;
        }
        return captured;
    }

    function hasInsufficientMaterial(board) {
        let minors = 0;
        for (const piece of board) {
            if (!piece || piece[1] === 'K') continue;
            if (piece[1] === 'N' || piece[1] === 'B') minors++;
            else return false;
        }
        return minors <= 1;     // K vs K, K+minor vs K
    }

    // Score from the point of view of `side` (positive = good for `side`).
    function chessEvaluate(board, side) {
        let score = 0;
        for (let i = 0; i < 64; i++) {
            const piece = board[i];
            if (!piece) continue;
            const type = piece[1];
            const r = Math.floor(i / 8), c = i % 8;
            const centre = 3.5 - Math.max(Math.abs(r - 3.5), Math.abs(c - 3.5));   // 0 (edge) .. 3 (middle)
            let value = CHESS_VALUES[type];
            if (type === 'N' || type === 'B') value += centre * 8;
            else if (type === 'Q') value += centre * 2;
            else if (type === 'P') value += (piece[0] === 'w' ? 6 - r : r - 1) * 6 + centre * 3;
            score += piece[0] === side ? value : -value;
        }
        return score;
    }

    function orderChessMoves(board, moves) {
        const rank = (m) => {
            const victim = board[m.to];
            return victim ? CHESS_VALUES[victim[1]] * 10 - CHESS_VALUES[board[m.from][1]] : 0;
        };
        return moves.sort((a, b) => rank(b) - rank(a));
    }

    // Negamax with alpha-beta pruning. Returns a score for `side`, the player to move.
    function chessSearch(board, ctx, side, depth, alpha, beta, ply) {
        const other = side === 'w' ? 'b' : 'w';
        if (depth === 0) {
            // only a king in check can be mated, so look for legal moves just then
            if (isKingInCheck(board, side) && !allLegalChessMoves(board, side, ctx).length) return -CHESS_MATE + ply;
            return chessEvaluate(board, side);
        }
        const moves = allLegalChessMoves(board, side, ctx);
        if (!moves.length) return isKingInCheck(board, side) ? -CHESS_MATE + ply : 0;
        let best = -Infinity;
        for (const move of orderChessMoves(board, moves)) {
            const nextBoard = board.slice();
            const nextCtx = copyChessContext(ctx);
            playChessMove(nextBoard, nextCtx, move.from, move.to);
            const score = -chessSearch(nextBoard, nextCtx, other, depth - 1, -beta, -alpha, ply + 1);
            if (score > best) best = score;
            if (best > alpha) alpha = best;
            if (alpha >= beta) break;
        }
        return best;
    }

    function chooseChessAiMove() {
        const ctx = copyChessContext(state);
        const moves = allLegalChessMoves(state.board, 'b', ctx);
        if (!moves.length) return null;
        if (state.difficulty === 'easy' && Math.random() < 0.35) return pickRandom(moves);
        const depth = CHESS_SEARCH_DEPTH[state.difficulty] || 2;
        let best = null;
        let bestScore = -Infinity;
        for (const move of orderChessMoves(state.board, moves)) {
            const nextBoard = state.board.slice();
            const nextCtx = copyChessContext(ctx);
            playChessMove(nextBoard, nextCtx, move.from, move.to);
            const score = -chessSearch(nextBoard, nextCtx, 'w', depth - 1, -Infinity, Infinity, 1) + Math.random() * 4;
            if (score > bestScore) { bestScore = score; best = move; }
        }
        return best;
    }
    // ----- end of chess engine helpers -----

    function chessPositionKey() {
        const c = state.castling;
        return `${state.board.map((p) => p || '-').join('')}|${state.currentPlayer}|` +
            `${c.wK ? 'K' : ''}${c.wQ ? 'Q' : ''}${c.bK ? 'k' : ''}${c.bQ ? 'q' : ''}|${state.enPassant ?? ''}`;
    }

    function recordChessPosition() {
        const key = chessPositionKey();
        state.positionCounts[key] = (state.positionCounts[key] || 0) + 1;
    }

    function chessDrawText() {
        return CHESS_DRAW_TEXT[state.drawReason] || 'Draw.';
    }

    function chessSquareName(index) {
        return 'abcdefgh'[index % 8] + (8 - Math.floor(index / 8));
    }

    function chessPieceName(piece) {
        return `${pieceColor(piece) === 'w' ? 'White' : 'Black'} ${CHESS_NAMES[piece[1]]}`;
    }

    // The 64 squares are created once and then updated in place (keeps keyboard focus).
    function ensureChessCells() {
        if (boardEl.dataset.kind === 'chess' && boardEl.children.length === 64) return;
        boardEl.dataset.kind = 'chess';
        boardEl.style.gridTemplateColumns = 'repeat(8, 1fr)';
        boardEl.className = 'board chess-board';
        boardEl.replaceChildren();
        for (let i = 0; i < 64; i++) {
            const r = Math.floor(i / 8), c = i % 8;
            const cell = document.createElement('button');
            cell.type = 'button';
            cell.className = `cell ${((r + c) % 2 === 0) ? 'light-square' : 'dark-square'}`;
            cell.dataset.index = i;
            cell.dataset.row = r;
            const glyph = document.createElement('span');
            glyph.className = 'chess-piece-glyph';
            const tooltip = document.createElement('span');
            tooltip.className = 'chess-piece-tooltip';
            tooltip.setAttribute('aria-hidden', 'true');
            cell.append(glyph, tooltip);
            boardEl.appendChild(cell);
        }
    }

    function renderChessBoard() {
        ensureChessCells();
        const locked = state.gameOver || state.aiThinking ||
            (state.mode === 'online' && state.currentPlayer !== state.myPlayerMark) ||
            (isAI() && state.currentPlayer !== 'X');
        const legal = new Set(state.chessSelected !== null ? legalChessMoves(state.board, state.chessSelected) : []);
        const last = state.chessLastMove;
        // Player 2 (black) sees the board turned around, with their own pieces at the bottom.
        const flipped = state.mode === 'online' && state.myPlayerMark === 'O';
        boardEl.classList.toggle('flipped', flipped);

        for (let i = 0; i < 64; i++) {
            const cell = boardEl.children[i];
            cell.style.order = flipped ? 63 - i : i;
            const shown = flipped ? 63 - i : i;   // position on screen
            cell.dataset.row = Math.floor(shown / 8);
            cell.dataset.col = shown % 8;
            cell.dataset.file = 'abcdefgh'[i % 8];
            cell.dataset.rank = 8 - Math.floor(i / 8);
            const piece = state.board[i];
            const capturable = Boolean(piece) && legal.has(i);
            cell.classList.toggle('selected-square', i === state.chessSelected);
            cell.classList.toggle('last-move', !!last && (i === last.from || i === last.to));
            cell.classList.toggle('legal-square', legal.has(i) && !piece);
            cell.classList.toggle('legal-capture', capturable);
            cell.classList.toggle('taken', !!piece);
            cell.classList.toggle('chess-piece', !!piece);
            cell.classList.toggle('white-piece', !!piece && piece[0] === 'w');
            cell.classList.toggle('black-piece', !!piece && piece[0] === 'b');
            cell.classList.toggle('locked', locked);
            cell.firstChild.textContent = piece ? CHESS_GLYPHS[piece[1]] : '';
            cell.lastChild.textContent = piece ? `${chessPieceName(piece)}${capturable ? ' · capturable' : ''}`.toLowerCase() : '';
            cell.setAttribute('aria-label',
                `${chessSquareName(i)}, ${piece ? chessPieceName(piece).toLowerCase() : 'empty square'}${capturable ? ', capturable' : ''}`);
            cell.setAttribute('aria-disabled', String(locked));
        }
    }

    function applyChessMove(from, to) {
        const piece = state.board[from];
        const side = pieceColor(piece);
        const captured = playChessMove(state.board, state, from, to);
        if (captured) state.capturedPieces[side].push(captured);
        state.halfmoveClock = (captured || piece[1] === 'P') ? 0 : state.halfmoveClock + 1;
        state.chessLastMove = { from, to };
        state.chessSelected = null;
        state.lastMove = to;
        state.currentPlayer = chessMark(side) === 'X' ? 'O' : 'X';
        recordChessPosition();
        evaluateChessPosition();
        state.aiThinking = false;
        if (state.gameOver) {
            if (state.winner === 'draw') clearGameReaction();
            else showGameReaction(isMe(state.winner) ? 'win' : 'loss');
        }
        updateUI();
        playSoundEffect('move');
        if (state.gameOver) {
            if (state.winner === 'draw') playSoundEffect('draw');
            else {
                playSoundEffect(isMe(state.winner) ? 'win' : 'loss');
                launchConfetti();
            }
        }

        if (state.mode === 'online' && state.isHost && state.conn && state.conn.open) {
            state.conn.send({ type: 'state', ...snapshot() });
        }
        if (isAI() && state.currentPlayer === 'O' && !state.gameOver) scheduleChessAi();
    }

    function evaluateChessPosition() {
        const side = chessSide(state.currentPlayer);
        let draw = null;
        if (!allLegalChessMoves(state.board, side).length) {
            if (isKingInCheck(state.board, side)) {
                state.gameOver = true;
                state.winner = side === 'w' ? 'O' : 'X';
                state.winCombo = null;
                state.scores[state.winner]++;
                return;
            }
            draw = 'stalemate';
        } else if (hasInsufficientMaterial(state.board)) draw = 'material';
        else if (state.halfmoveClock >= 100) draw = 'fifty';
        else if ((state.positionCounts[chessPositionKey()] || 0) >= 3) draw = 'repetition';

        if (draw) {
            state.gameOver = true;
            state.winner = 'draw';
            state.drawReason = draw;
            state.scores.draw++;
            state.winCombo = null;
        }
    }

    function scheduleChessAi() {
        clearAiTimer();
        state.aiThinking = true;
        updateUI();
        aiTimer = setTimeout(() => {
            aiTimer = null;
            state.aiThinking = false;
            if (state.game !== 'chess' || state.gameOver || state.mode !== 'offline') return;
            const move = chooseChessAiMove();
            if (move) applyChessMove(move.from, move.to);
        }, 420);
    }

    // ---------- Rendering ----------
    // The tic tac toe board is built once per size and then updated in place, so only the newly
    // placed mark animates and keyboard focus is not lost on every update.
    function renderBoard() {
        if (state.game === 'chess') {
            renderChessBoard();
            return;
        }
        const size = state.size;
        const total = size * size;
        const kind = `ttt-${size}`;
        if (boardEl.dataset.kind !== kind || boardEl.children.length !== total) {
            boardEl.dataset.kind = kind;
            boardEl.style.gridTemplateColumns = `repeat(${size}, 1fr)`;
            boardEl.className = `board size-${size}`;
            boardEl.replaceChildren();
            for (let i = 0; i < total; i++) {
                const cell = document.createElement('button');
                cell.type = 'button';
                cell.className = 'cell';
                cell.dataset.index = i;
                cell.dataset.mark = '';
                cell.addEventListener('animationend', (event) => {
                    if (event.animationName === 'pop') cell.classList.remove('pop-in');
                });
                boardEl.appendChild(cell);
            }
        }

        const locked = state.gameOver || state.aiThinking || isTurnTimerExpired() ||
            (state.mode === 'online' && state.currentPlayer !== state.myPlayerMark) ||
            (isAI() && state.currentPlayer !== HUMAN_MARK);
        const winning = state.winCombo ? new Set(state.winCombo) : null;

        for (let i = 0; i < total; i++) {
            const cell = boardEl.children[i];
            const mark = state.board[i] || '';
            const previous = cell.dataset.mark;
            if (previous !== mark) {
                cell.dataset.mark = mark;
                cell.textContent = mark;
                cell.classList.remove('pop-in');
                if (mark && !previous) {
                    void cell.offsetWidth;   // restart the animation
                    cell.classList.add('pop-in');
                }
            }
            cell.classList.toggle('taken', !!mark);
            cell.classList.toggle('x-mark', mark === 'X');
            cell.classList.toggle('o-mark', mark === 'O');
            cell.classList.toggle('locked', !mark && locked);
            cell.classList.toggle('last-move', i === state.lastMove);
            cell.classList.toggle('win-cell', !!winning && winning.has(i));
            cell.setAttribute('aria-disabled', String(!!mark || locked));
            cell.setAttribute('aria-label',
                `Row ${Math.floor(i / size) + 1}, column ${(i % size) + 1}, ${mark || 'empty'}`);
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

    // Tic tac toe match: the first player to reach the win limit wins the whole match.
    function matchWinner() {
        const n = state.winLimit;
        if (state.game !== 'ttt' || !n) return null;
        if (state.scores.X >= n) return 'X';
        if (state.scores.O >= n) return 'O';
        return null;
    }

    function updateUI() {
        const isChess = state.game === 'chess';
        const appName = gameArea.classList.contains('hidden')
            ? PAGES[currentPage()] || 'games'
            : isChess ? 'chess' : 'tic tac toe';
        contentEl.classList.toggle(
            'game-layout',
            state.mode === 'online' && !gameArea.classList.contains('hidden'),
        );
        contentEl.classList.toggle('chess-view', isChess && !gameArea.classList.contains('hidden'));
        document.querySelector('.title').textContent = appName;
        document.title = appName;
        scoreXEl.textContent = state.scores.X;
        scoreOEl.textContent = state.scores.O;
        $('scoreDraw').textContent = state.scores.draw;
        chessCaptures.classList.toggle('hidden', state.game !== 'chess');
        renderCapturedPieces(whiteCaptured, state.capturedPieces.w);
        renderCapturedPieces(blackCaptured, state.capturedPieces.b);
        renderPlayerCard('X');
        renderPlayerCard('O');

        const cls = (m) => (m === 'X' ? 'x-turn' : 'o-turn');
        const nameOf = (m) => playerInfo(m).name;

        if (state.gameOver) {
            if (state.winner === 'draw') {
                turnHighlight.hidden = isChess;
                turnHighlight.textContent = isChess ? '' : '—';
                turnHighlight.className = 'highlight';
                turnText.textContent = isChess ? 'draw' : " It's a draw!";
                statusEl.textContent = state.game === 'chess'
                    ? chessDrawText()
                    : 'Draw! Starting a new round…';
                statusEl.className = 'status draw';
            } else {
                turnHighlight.hidden = isChess;
                turnHighlight.textContent = isChess ? '' : state.winner;
                turnHighlight.className = `highlight ${cls(state.winner)}`;
                turnText.textContent = isChess
                    ? `${chessSide(state.winner) === 'w' ? 'white' : 'black'} wins! 🎉`
                    : ` · ${nameOf(state.winner)} wins! 🎉`;
                const isMatchWin = !isChess && matchWinner() === state.winner;
                if (isMatchWin) turnText.textContent = ` · ${nameOf(state.winner)} wins the match! 🏆`;
                const winnerMessage = isMatchWin
                    ? (isMe(state.winner) ? `You won the match! 🏆 (first to ${state.winLimit})` : `${nameOf(state.winner)} wins the match! 🏆`)
                    : (isMe(state.winner) ? 'You win!' : `${nameOf(state.winner)} wins the game!`);
                statusEl.textContent = state.timeoutLoser
                    ? `${nameOf(state.timeoutLoser)} ran out of time. ${winnerMessage}`
                    : winnerMessage;
                statusEl.className = 'status win';
            }

        } else {
            turnHighlight.hidden = isChess;
            turnHighlight.textContent = isChess ? '' : state.currentPlayer;
            turnHighlight.className = `highlight ${cls(state.currentPlayer)}`;
            turnText.textContent = isChess
                ? `${chessSide(state.currentPlayer) === 'w' ? 'white' : 'black'} to move`
                : ` · ${nameOf(state.currentPlayer)}'s turn`;
            statusEl.className = 'status';
            if (state.aiThinking) statusEl.textContent = 'Computer is thinking…';
            else if (state.mode === 'online') {
                statusEl.textContent = state.currentPlayer === state.myPlayerMark
                    ? 'Your move.'
                    : `Waiting for ${nameOf(state.currentPlayer)}…`;
            } else if (isAI()) statusEl.textContent = 'Your move.';
            else statusEl.textContent = `${nameOf(state.currentPlayer)}, make your move.`;
        }
        if (!state.gameOver && !isChess && state.winLimit) statusEl.textContent += ` · first to ${state.winLimit}`;
        resetBtn.textContent = ngPending ? 'Waiting… (cancel)' : (matchWinner() ? 'New match' : 'New Game');
        renderGameHints();
        renderTurnTimer();
        renderBoard();
        syncPage();
        chatShell.classList.toggle(
            'hidden',
            state.mode !== 'online' || gameArea.classList.contains('hidden') || !state.connected,
        );
    }

    function renderCapturedPieces(element, pieces) {
        element.textContent = pieces.length
            ? pieces.map((piece) => PIECES[piece]).join(' ')
            : '—';
        element.setAttribute('aria-label', pieces.length
            ? pieces.map((piece) => `${piece[0] === 'w' ? 'White' : 'Black'} ${({
                K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn',
            })[piece[1]]}`).join(', ')
            : 'No pieces captured yet');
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
        winProgressLabel.textContent = 'win progress';
        if (state.game === 'chess') {
            setAnimatedHintText(gameWinRule, 'Checkmate the opponent’s king.');
            if (state.gameOver) {
                if (state.winner === 'draw') setAnimatedHintText(winProgress, chessDrawText());
                else setAnimatedHintText(winProgress, `${playerInfo(state.winner).name} wins by checkmate.`);
            } else {
                const side = chessSide(state.currentPlayer);
                const check = isKingInCheck(state.board, side);
                if (check) {
                    winProgressLabel.textContent = 'warning';
                    setAnimatedHintText(winProgress, 'your king is in check!');
                } else {
                    const opponentSide = side === 'w' ? 'b' : 'w';
                    const threatenedPieces = [];
                    for (const move of allLegalChessMoves(state.board, opponentSide)) {
                        let targetIndex = move.to;
                        if (!state.board[targetIndex] && state.enPassant === move.to) {
                            targetIndex += opponentSide === 'w' ? 8 : -8;
                        }
                        const target = state.board[targetIndex];
                        if (target && pieceColor(target) === side) threatenedPieces.push(target);
                    }

                    if (threatenedPieces.length) {
                        winProgressLabel.textContent = 'watch out';
                        const warning = threatenedPieces.length === 1
                            ? `your ${{ P: 'pawn', N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king' }[threatenedPieces[0][1]]} can be captured.`
                            : `${threatenedPieces.length} of your pieces can be captured.`;
                        setAnimatedHintText(winProgress, warning);
                    } else {
                        setAnimatedHintText(winProgress, `${side === 'w' ? 'White' : 'Black'} to move.`);
                    }
                }
            }
            return;
        }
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
            state.scores[result.winner]++;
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

        if (state.mode === 'online' && state.isHost && state.conn && state.conn.open) {
            state.conn.send({ type: 'state', ...snapshot() });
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
            game: state.game,
            size: state.size,
            board: state.board,
            currentPlayer: state.currentPlayer,
            gameOver: state.gameOver,
            winner: state.winner,
            winCombo: state.winCombo,
            lastMove: state.lastMove,
            scores: state.scores,
            timedMode: state.timedMode,
            winLimit: state.winLimit,
            turnTimeLimit: state.turnTimeLimit,
            timeoutLoser: state.timeoutLoser,
            almostMissedBy: state.almostMissedBy,
            enPassant: state.enPassant,
            castling: state.castling,
            chessLastMove: state.chessLastMove,
            capturedPieces: state.capturedPieces,
            drawReason: state.drawReason,
        };
    }

    // Never trust data from the network: check its shape before touching any state.
    function isValidSnapshot(d) {
        if (!d || typeof d !== 'object') return false;
        const chess = d.game === 'chess';
        if (d.game !== undefined && d.game !== 'ttt' && !chess) return false;
        if (chess ? d.size !== 8 : !VALID_SIZES.includes(d.size)) return false;
        if (!Array.isArray(d.board) || d.board.length !== d.size * d.size) return false;
        const validCell = chess
            ? (c) => c === null || (typeof c === 'string' && CHESS_PIECE_RE.test(c))
            : (c) => c === null || c === 'X' || c === 'O';
        if (!d.board.every(validCell)) return false;
        if (d.currentPlayer !== 'X' && d.currentPlayer !== 'O') return false;
        if (typeof d.gameOver !== 'boolean') return false;
        if (![null, 'X', 'O', 'draw'].includes(d.winner)) return false;
        if (d.winCombo != null && !(Array.isArray(d.winCombo) &&
            d.winCombo.every((i) => Number.isInteger(i) && i >= 0 && i < d.board.length))) return false;
        if (d.lastMove != null && !(Number.isInteger(d.lastMove) && d.lastMove >= 0 && d.lastMove < d.board.length)) return false;
        if (!d.scores || !Number.isInteger(d.scores.X) || !Number.isInteger(d.scores.O)) return false;
        if (chess) {
            if (d.enPassant != null && !(Number.isInteger(d.enPassant) && d.enPassant >= 0 && d.enPassant < 64)) return false;
            if (d.castling != null && !(typeof d.castling === 'object' &&
                ['wK', 'wQ', 'bK', 'bQ'].every((k) => typeof d.castling[k] === 'boolean'))) return false;
            const lm = d.chessLastMove;
            if (lm != null && !(typeof lm === 'object' && Number.isInteger(lm.from) && Number.isInteger(lm.to) &&
                lm.from >= 0 && lm.from < 64 && lm.to >= 0 && lm.to < 64)) return false;
            const cp = d.capturedPieces;
            if (cp != null && !(typeof cp === 'object' && ['w', 'b'].every((k) => Array.isArray(cp[k]) &&
                cp[k].length <= 32 && cp[k].every((p) => typeof p === 'string' && CHESS_PIECE_RE.test(p))))) return false;
            if (d.drawReason != null && !CHESS_DRAW_REASONS.includes(d.drawReason)) return false;
        }
        return true;
    }

    function applyRemoteState(data) {
        if (!isValidSnapshot(data)) return;
        clearAiTimer();
        const gameJustEnded = !state.gameOver && data.gameOver;
        const boardBefore = state.board.join(',');
        state.game = data.game === 'chess' ? 'chess' : 'ttt';
        state.size = data.size;
        if (typeof data.timedMode === 'boolean') setTimedMode(data.timedMode);
        if (WIN_LIMIT_OPTIONS.includes(data.winLimit)) setWinLimit(data.winLimit);
        if (TURN_TIME_OPTIONS.includes(data.turnTimeLimit)) {
            setTurnTimeLimit(data.turnTimeLimit);
        }
        state.board = data.board.slice();
        if (data.lastMove != null && state.board.join(',') !== boardBefore) playSoundEffect('move');
        state.chessSelected = null;
        state.enPassant = data.enPassant ?? null;
        if (data.castling) state.castling = { wK: data.castling.wK, wQ: data.castling.wQ, bK: data.castling.bK, bQ: data.castling.bQ };
        state.chessLastMove = data.chessLastMove ? { from: data.chessLastMove.from, to: data.chessLastMove.to } : null;
        state.capturedPieces = data.capturedPieces
            ? { w: data.capturedPieces.w.slice(), b: data.capturedPieces.b.slice() }
            : { w: [], b: [] };
        state.drawReason = data.drawReason || null;
        state.currentPlayer = data.currentPlayer;
        state.gameOver = data.gameOver;
        state.winner = data.winner;
        state.timeoutLoser = data.timeoutLoser === 'X' || data.timeoutLoser === 'O' ? data.timeoutLoser : null;
        if (data.almostMissedBy === 'X' || data.almostMissedBy === 'O') setAlmostMissedBy(data.almostMissedBy);
        else state.almostMissedBy = null;
        state.winCombo = data.winCombo ? data.winCombo.slice() : null;
        state.lastMove = data.lastMove ?? null;
        state.scores = { X: data.scores.X, O: data.scores.O, draw: Number.isInteger(data.scores.draw) ? data.scores.draw : 0 };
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
        if (state.gameOver && state.winner === 'draw' && state.game === 'ttt' && state.mode === 'online' && state.isHost) {
            scheduleDrawRestart();
        }
    }

    // Chess: the guest only asks the host to play the move; the host validates it and applies it.
    function submitChessMove(from, to) {
        if (state.mode === 'online' && !state.isHost) {
            state.chessSelected = null;
            if (state.conn && state.conn.open) state.conn.send({ type: 'move', from, to });
            updateUI();
            return;
        }
        applyChessMove(from, to);
    }

    function handleBoardClick(e) {
        if (state.opponentLeft) return;
        const cell = e.target instanceof Element ? e.target.closest('.cell') : null;
        if (!cell) return;
        const index = parseInt(cell.dataset.index, 10);
        const notMyTurn = (state.mode === 'online' && state.currentPlayer !== state.myPlayerMark) ||
            (isAI() && state.currentPlayer !== HUMAN_MARK);
        if (state.game === 'chess') {
            if (state.gameOver || state.aiThinking || notMyTurn) {
                playSoundEffect('click');
                return;
            }
            const piece = state.board[index];
            const side = chessSide(state.currentPlayer);
            if (state.chessSelected === null) {
                if (pieceColor(piece) === side) {
                    state.chessSelected = index;
                    updateUI();
                } else playSoundEffect('click');
                return;
            }
            if (state.chessSelected === index) {          // tap the selected piece again to put it down
                state.chessSelected = null;
                updateUI();
                return;
            }
            if (pieceColor(piece) === side) {
                state.chessSelected = index;
                updateUI();
                return;
            }
            if (legalChessMoves(state.board, state.chessSelected).includes(index)) {
                submitChessMove(state.chessSelected, index);
            } else {
                state.chessSelected = null;
                updateUI();
                playSoundEffect('click');
            }
            return;
        }
        if (state.gameOver || state.aiThinking || isTurnTimerExpired() || state.board[index] !== null || notMyTurn) {
            playSoundEffect('click');
            return;
        }
        if (state.mode === 'online' && !state.isHost) {
            // The host owns the game: ask it to play this cell and wait for the new state.
            if (state.conn && state.conn.open) state.conn.send({ type: 'move', index });
            return;
        }
        applyMove(index);
    }

    // Host side: a move requested by the guest. Everything is checked here, so a modified
    // client cannot play out of turn, on a taken cell, or make an illegal chess move.
    function handleGuestMove(data) {
        if (!state.isHost || state.gameOver || state.currentPlayer !== 'O') return;
        if (state.game === 'chess') {
            const { from, to } = data;
            if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || from > 63 || to < 0 || to > 63) return;
            if (pieceColor(state.board[from]) !== 'b') return;
            if (!legalChessMoves(state.board, from).includes(to)) return;
            applyChessMove(from, to);
            return;
        }
        const index = data.index;
        if (!Number.isInteger(index) || index < 0 || index >= state.board.length || state.board[index] !== null) return;
        if (state.timedMode && isTurnTimerExpired()) {
            finishByTimeout();
            return;
        }
        applyMove(index);
    }

    // ---------- New game needs both players to agree (online) ----------
    function sendNg(type) {
        try { if (state.conn && state.conn.open) state.conn.send({ type }); } catch (e) { /* ignore */ }
    }

    function clearNgState() {
        ngPending = false;
        ngNotice.classList.add('hidden');
    }

    function requestNewGame() {
        if (state.opponentLeft) return;
        if (state.mode !== 'online' || !state.conn || !state.conn.open) { newGame(true); return; }
        if (ngPending) { ngPending = false; sendNg('ng-cancel'); updateUI(); return; }
        ngPending = true;
        sendNg('ng-ask');
        updateUI();
    }

    function answerNewGame(accept) {
        ngNotice.classList.add('hidden');
        if (state.opponentLeft) return;
        if (!accept) { sendNg('ng-no'); return; }
        if (state.isHost) newGame(true); else sendNg('ng-yes');
    }

    function handleNgMessage(type) {
        if (state.opponentLeft) return;
        const name = state.opp ? state.opp.name : 'Opponent';
        if (type === 'ng-ask') {
            if (ngPending) {            // both asked at the same time: that is an agreement
                ngPending = false;
                if (state.isHost) newGame(true); else sendNg('ng-yes');
                return;
            }
            ngMessage.textContent = `${name} wants to start a new game. Do you agree?`;
            ngNotice.classList.remove('hidden');
            $('ngAccept').focus();
        } else if (type === 'ng-yes') {
            if (ngPending && state.isHost) newGame(true);
        } else if (type === 'ng-no') {
            if (!ngPending) return;
            ngPending = false;
            updateUI();
            appNoticeTitle.textContent = 'New game declined';
            appNoticeMessage.textContent = `${name} does not want a new game yet.`;
            dismissAppNotice.textContent = 'OK';
            leaveRoomBtn.classList.add('hidden');
            appNotice.classList.remove('hidden');
        } else if (type === 'ng-cancel') {
            ngNotice.classList.add('hidden');
        }
    }

    function newGame(broadcast = true) {
        if (state.opponentLeft) return;
        clearNgState();
        if (state.mode === 'online' && !state.isHost) {
            if (broadcast && state.conn && state.conn.open) state.conn.send({ type: 'rematch' });
            return;
        }
        // Alternate who opens the next tic tac toe round so X does not always get the first move.
        if (state.game === 'ttt' && state.gameOver) state.starter = state.starter === 'X' ? 'O' : 'X';
        if (matchWinner()) state.scores = { X: 0, O: 0, draw: 0 };   // a finished match starts over from 0
        resetRound();
        updateUI();
        if (broadcast && state.mode === 'online' && state.conn && state.conn.open) {
            state.conn.send({ type: 'reset', size: state.size, starter: state.starter, scores: state.scores });
        }
        if (state.game === 'chess') {
            if (isAI() && state.currentPlayer === 'O') scheduleChessAi();
        } else {
            scheduleAiMove();
        }
    }

    // ---------- Lobby controls ----------
    function updateHint() {
        rulesCard.querySelector('.rules-sub').classList.toggle('hidden', state.game === 'chess');
        if (state.game === 'chess') {
            winHint.innerHTML = '<b>Checkmate</b> the opponent’s king.';
            rulesDemo.style.gridTemplateColumns = 'repeat(8, 1fr)';
            rulesDemo.classList.add('chess-demo');
            rulesDemo.innerHTML = '';
            for (let i = 0; i < 64; i++) {
                const square = document.createElement('i');
                if (i === 60) square.className = 'on';
                rulesDemo.appendChild(square);
            }
            return;
        }
        const n = WIN_LENGTH[state.size];
        rulesDemo.classList.remove('chess-demo');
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

    function setGameType(game) {
        state.game = game;
        gameBtns.forEach((button) => button.classList.toggle('active', button.dataset.game === game));
        if (game === 'chess') {
            setTimedMode(false);
            if (state.size !== 8) state.previousBoardSize = state.size;
            state.size = 8;
            setOptionRowVisible(opponentRow, state.mode === 'offline');
            setOptionRowVisible(difficultyRow, state.mode === 'offline' && state.opponent === 'ai');
            setOptionRowVisible(sizeRow, false);
            setOptionRowVisible(timerDurationRow, false);
            setOptionRowVisible(timerModeRow, false);
            setOptionRowVisible(winLimitRow, false);
        } else {
            if (state.size === 8) state.size = state.previousBoardSize || 3;
            setOptionRowVisible(sizeRow, true);
            setOptionRowVisible(timerDurationRow, state.timedMode);
            setOptionRowVisible(timerModeRow, true);
            setOptionRowVisible(winLimitRow, true);
            setOptionRowVisible(opponentRow, state.mode === 'offline');
            setOptionRowVisible(difficultyRow, state.mode === 'offline' && state.opponent === 'ai');
        }
        updateHint();
    }

    function setBoardSize(size) {
        state.size = size;
        state.previousBoardSize = size;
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
        if (state.game === 'chess') enabled = false;
        state.timedMode = enabled;
        classicModeBtn.classList.toggle('active', !enabled);
        timedModeBtn.classList.toggle('active', enabled);
        setOptionRowVisible(timerDurationRow, enabled && state.game === 'ttt');
    }

    function setWinLimit(n) {
        if (!WIN_LIMIT_OPTIONS.includes(n)) return;
        state.winLimit = n;
        winLimitBtns.forEach((b) => {
            const on = parseInt(b.dataset.wins, 10) === n;
            b.classList.toggle('active', on);
            b.setAttribute('aria-pressed', String(on));
        });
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
        if (state.game === 'chess') {
            setOptionRowVisible(sizeRow, false);
            setOptionRowVisible(timerDurationRow, false);
            setOptionRowVisible(timerModeRow, false);
            setOptionRowVisible(winLimitRow, false);
        }
    }

    // ---------- Pages ----------
    // Home lists the games; each game has its own page (#ttt, #chess, #uno).
    const PAGES = { ttt: 'tic tac toe', chess: 'chess', uno: 'uno' };
    const pageBackBtn = $('pageBackBtn');
    const currentPage = () => {
        const id = window.location.hash.slice(1);
        return Object.prototype.hasOwnProperty.call(PAGES, id) ? id : '';
    };
    const unoIsOpen = () => !!$('unoScreen') && !$('unoScreen').classList.contains('hidden');

    // Each page shows its own tab icon; tic tac toe uses favicon.svg.
    const svgIcon = (body) => 'data:image/svg+xml,' + encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${body}</svg>`);
    const card = (color, x, turn) =>
        `<rect x="${x}" y="12" width="28" height="42" rx="5" fill="${color}" stroke="#fff" stroke-width="3" transform="rotate(${turn} 32 56)"/>`;
    const TAB_ICONS = {
        home: svgIcon('<rect width="64" height="64" rx="12" fill="#1f2937"/>' +
            '<path fill="#fff" d="M20 18h24c10 0 16 14 16 24 0 9-9 10-14 2l-3-5H21l-3 5c-5 8-14 7-14-2 0-10 6-24 16-24z"/>' +
            '<path d="M19 24v12M13 30h12" stroke="#1f2937" stroke-width="4.5" stroke-linecap="round"/>' +
            '<circle cx="45" cy="26" r="3.5" fill="#dc2626"/><circle cx="51" cy="32" r="3.5" fill="#2563eb"/>'),
        ttt: 'favicon.svg',
        chess: svgIcon('<rect width="64" height="64" rx="12" fill="#739552"/>' +
            '<g fill="#fff" stroke="#1d2922" stroke-width="2.5" stroke-linejoin="round">' +
            '<path d="M26 27h12c0 10 3 16 8 21H18c5-5 8-11 8-21z"/><circle cx="32" cy="19" r="10"/>' +
            '<rect x="14" y="47" width="36" height="9" rx="3"/></g>'),
        uno: svgIcon(card('#dc2626', 18, -24) + card('#eab308', 18, -8) + card('#16a34a', 18, 8) + card('#2563eb', 18, 24)),
    };
    const tabIcon = document.querySelector('link[rel="icon"]');

    function syncTabIcon() {
        const game = unoIsOpen() ? 'uno'
            : !gameArea.classList.contains('hidden') ? state.game
            : currentPage() || (onlineSection.classList.contains('hidden') ? 'home' : state.game);
        const href = TAB_ICONS[game] || TAB_ICONS.home;
        if (tabIcon && tabIcon.getAttribute('href') !== href) tabIcon.setAttribute('href', href);
    }

    function syncPage() {
        syncTabIcon();
        const home = !currentPage() && onlineSection.classList.contains('hidden') &&
            gameArea.classList.contains('hidden') && !unoIsOpen();
        lobby.classList.toggle('home', home);
        pageBackBtn.classList.toggle('hidden', home);
    }

    function showPage() {
        const page = currentPage();
        if (unoIsOpen()) window.UNO.close();
        if (!gameArea.classList.contains('hidden')) goBackToLobby();
        disconnectOnline(true);
        if (page === 'ttt' || page === 'chess') setGameType(page);
        showLobbyMain();
        if (page === 'uno') window.UNO.open();
        else updateUI();
        syncPage();
    }

    // Back goes up one step: game -> that game's page -> home.
    function goBack() {
        if (unoIsOpen() && window.UNO.back()) return;
        if (!unoIsOpen() && !gameArea.classList.contains('hidden')) { goBackToLobby(); return; }
        if (!unoIsOpen() && !onlineSection.classList.contains('hidden')) { disconnectOnline(true); showLobbyMain(); return; }
        if (window.location.hash) window.location.hash = '';
        else showPage();
    }

    function showLobbyMain() {
        onlineSection.classList.add('hidden');
        document.querySelectorAll('#lobby > .option-row').forEach((row) => {
            if (row === gameRow) setOptionRowVisible(row, true);
            else if (row === opponentRow) setOptionRowVisible(row, state.mode === 'offline');
            else if (row === difficultyRow) setOptionRowVisible(row, state.mode === 'offline' && state.opponent === 'ai');
            else if (row === sizeRow) setOptionRowVisible(row, state.game === 'ttt');
            else if (row === timerModeRow) setOptionRowVisible(row, state.game === 'ttt');
            else if (row === winLimitRow) setOptionRowVisible(row, state.game === 'ttt');
            else if (row === timerDurationRow) setOptionRowVisible(row, state.game === 'ttt' && state.timedMode);
            else setOptionRowVisible(row, true);
        });
        rulesCard.classList.remove('hidden');
        proceedBtn.parentElement.classList.remove('hidden');
        syncPage();
    }

    function showLobbyOnline() {
        document.querySelectorAll('#lobby > .option-row').forEach((row) => setOptionRowVisible(row, false));
        rulesCard.classList.add('hidden');
        proceedBtn.parentElement.classList.add('hidden');
        onlineSection.classList.remove('hidden');
        hostIdDisplay.classList.add('hidden');
        hostBtn.disabled = false;
        hostBtn.textContent = 'Host Game';
        connectionStatus.textContent = state.game === 'chess'
            ? 'Chess – checkmate the king to win. Choose Host or Join.'
            : `Board ${state.size}×${state.size} – get ${WIN_LENGTH[state.size]} in a row to win. Choose Host or Join.`;
        syncPage();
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
        clearNgState();
        if (message && state.mode === 'online') playSoundEffect('opponentLeft');
        disconnectOnline(true);
        state.opponentLeft = false;
        resetBtn.classList.remove('hidden');
        dismissAppNotice.textContent = 'OK';
        leaveRoomBtn.classList.add('hidden');
        appNotice.classList.add('hidden');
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

    // Keep the board and scores on screen; the player chooses when to leave.
    function handleOpponentLeft(message, title) {
        if (state.opponentLeft) return;
        if (gameArea.classList.contains('hidden')) { goBackToLobby(message, title); return; }
        state.opponentLeft = true;
        state.connected = false;
        clearNgState();
        clearTurnTimer();
        clearDrawRestartTimer();
        playSoundEffect('opponentLeft');
        resetBtn.classList.add('hidden');
        statusEl.textContent = 'Opponent left. Press Quit to leave the room.';
        appNoticeTitle.textContent = title;
        appNoticeMessage.textContent = message + ' Leave the room now, or stay to screenshot the score?';
        dismissAppNotice.textContent = 'Stay';
        leaveRoomBtn.classList.remove('hidden');
        appNotice.classList.remove('hidden');
        dismissAppNotice.focus();
    }

    let lastOpponentLeftTaunt = -1;
    function opponentLeftMessage() {
        let index = Math.floor(Math.random() * OPPONENT_LEFT_TAUNTS.length);
        if (index === lastOpponentLeftTaunt) index = (index + 1) % OPPONENT_LEFT_TAUNTS.length;
        lastOpponentLeftTaunt = index;
        return OPPONENT_LEFT_TAUNTS[index];
    }

    function renderChat() {
        chatMessages.replaceChildren();
        for (const message of state.chatMessages) {
            const row = document.createElement('div');
            row.className = `chat-message${message.mine ? ' mine' : ''}`;

            const name = document.createElement('span');
            name.className = 'chat-name';
            name.textContent = message.name;

            const bubble = document.createElement('div');
            bubble.className = 'chat-bubble';
            bubble.textContent = message.text;

            row.append(name, bubble);
            chatMessages.appendChild(row);
        }
        chatMessages.scrollTop = chatMessages.scrollHeight;

    }

    function addChatMessage(text, mine, name) {
        const cleanText = String(text || '').trim().slice(0, 300);
        if (!cleanText) return;
        state.chatMessages.push({ text: cleanText, mine: Boolean(mine), name: name || (mine ? profile.name : 'Opponent') });
        if (state.chatMessages.length > 50) state.chatMessages.shift();
        renderChat();
    }

    function sendChatMessage() {
        const text = chatInput.value.trim();
        if (!text) return;
        if (state.mode !== 'online' || !state.conn || !state.conn.open) return;
        try {
            state.conn.send({ type: 'chat', text: text.slice(0, 300) });
            addChatMessage(text, true, profile.name);
            chatInput.value = '';
            chatInput.focus();
        } catch (e) {
            console.error('Could not send chat message:', e);
        }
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
        for (let i = 0; i < 8; i++) c += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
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
        state.peer = new Peer(customId, { ...((window.TTT_CONFIG && window.TTT_CONFIG.peer) || {}), debug: 1, config: { iceServers } });
        const peer = state.peer;
        // Lost the matchmaking server (Wi-Fi blip, phone switched apps): reconnect so the room code keeps working.
        peer.on('disconnected', () => {
            setTimeout(() => {
                if (state.peer === peer && !peer.destroyed && peer.disconnected) peer.reconnect();
            }, 2000);
        });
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
            } else {
                connectionStatus.textContent = window.relayErrorText ? window.relayErrorText(err) : 'Error: ' + (err.message || err.type);
            }
            hostBtn.disabled = false;
            hostBtn.textContent = 'Host Game';
        });
    }

    function setupConnection(conn) {
        conn.on('open', () => {
            if (conn !== state.conn) return;
            state.connected = true;
            clearNgState();
            sendProfile(conn);
            lobby.classList.add('hidden');
            gameArea.classList.remove('hidden');
            if (state.isHost) {
                state.myPlayerMark = 'X';
                state.starter = 'X';
                resetRound();
                state.scores = { X: 0, O: 0, draw: 0 };
                conn.send({ type: 'sync', ...snapshot() });
            } else {
                state.myPlayerMark = 'O';
            }
            updateUI();
        });

        conn.on('data', (data) => {
            if (conn !== state.conn || !data || typeof data !== 'object') return;
            if (data.type === 'profile') {
                state.opp = sanitizeProfile(data.profile, 'Opponent');
                updateUI();
            } else if (data.type === 'chat') {
                if (typeof data.text === 'string') addChatMessage(data.text, false, state.opp ? state.opp.name : 'Opponent');
            } else if (data.type === 'move') {
                handleGuestMove(data);
            } else if (typeof data.type === 'string' && data.type.startsWith('ng-')) {
                handleNgMessage(data.type);
            } else if (data.type === 'rematch') {
                if (state.isHost) newGame(true);
            } else if (data.type === 'state' || data.type === 'sync' || data.type === 'timeout') {
                if (!state.isHost) applyRemoteState(data);
            } else if (data.type === 'reset') {
                if (state.isHost) return;
                if (state.game === 'ttt' && VALID_SIZES.includes(data.size)) state.size = data.size;
                state.starter = data.starter === 'O' ? 'O' : 'X';
                const sc = data.scores;
                if (sc && Number.isInteger(sc.X) && Number.isInteger(sc.O) && Number.isInteger(sc.draw)) state.scores = { X: sc.X, O: sc.O, draw: sc.draw };
                clearNgState();
                resetRound();
                updateUI();
            } else if (data.type === 'disconnect') {
                handleOpponentLeft(opponentLeftMessage(), 'Your opponent left the game.');
            }
        });

        conn.on('close', () => {
            if (conn !== state.conn) return;
            handleOpponentLeft(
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
            hostBtn.disabled = true;
            hostBtn.textContent = 'Waiting…';
            roomIdText.textContent = code;
            hostIdDisplay.classList.remove('hidden');
            connectionStatus.textContent = 'Send the invite link (or the code) to your opponent.';
        });
    }

    function joinGame() {
        const code = parseRoomInput(joinInput.value);
        if (!code) { connectionStatus.textContent = 'Please enter a room code or invite link.'; return; }
        disconnectOnline(true);   // always start fresh: a failed earlier attempt can leave a dead peer behind
        setupPeer(undefined);
        const peer = state.peer;
        connectionStatus.textContent = 'Connecting…';
        peer.once('open', () => { if (state.peer === peer) connectToPeer(ROOM_PREFIX + code); });
        setTimeout(() => {
            if (state.peer !== peer || state.connected) return;
            // Keep a more specific error (such as "Room not found") if one is already showing.
            if (connectionStatus.textContent !== 'Connecting…') return;
            connectionStatus.textContent = peer.open
                ? 'Could not connect. The host may be offline, or this network blocks the relay.'
                : window.relayErrorText({ type: 'network' });
        }, 15000);
    }

    function connectToPeer(remoteId) {
        const conn = state.peer.connect(remoteId, { reliable: true });
        state.conn = conn;
        state.isHost = false;
        state.myPlayerMark = 'O';
        setupConnection(conn);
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
        if (clickable && !clickable.matches(':disabled, .cell')) playSoundEffect('click');   // board cells make their own sound
    }, true);

    offlineModeBtn.addEventListener('click', () => setMode('offline'));
    onlineModeBtn.addEventListener('click', () => setMode('online'));
    classicModeBtn.addEventListener('click', () => setTimedMode(false));
    timedModeBtn.addEventListener('click', () => setTimedMode(true));
    timerDurationBtns.forEach((button) => {
        button.addEventListener('click', () => setTurnTimeLimit(parseInt(button.dataset.seconds, 10)));
    });
    sizeBtns.forEach((b) => b.addEventListener('click', () => setBoardSize(parseInt(b.dataset.size, 10))));
    gameBtns.forEach((button) => button.addEventListener('click', () => { window.location.hash = button.dataset.game; }));
    pageBackBtn.addEventListener('click', goBack);
    window.addEventListener('hashchange', showPage);
    oppBtns.forEach((b) => b.addEventListener('click', () => setOpponent(b.dataset.opp)));
    diffBtns.forEach((b) => b.addEventListener('click', () => setDifficulty(b.dataset.diff)));
    proceedBtn.addEventListener('click', proceed);
    onlineBackBtn.addEventListener('click', () => { disconnectOnline(true); showLobbyMain(); });

    chatForm.addEventListener('submit', (event) => {
        event.preventDefault();
        sendChatMessage();
    });
    boardEl.addEventListener('click', handleBoardClick);
    boardEl.addEventListener('keydown', (e) => {
        const cell = e.target instanceof Element ? e.target.closest('.cell') : null;
        if (!cell) return;
        const size = state.game === 'chess' ? 8 : state.size;
        const index = parseInt(cell.dataset.index, 10);
        let row = Math.floor(index / size), col = index % size;
        const step = boardEl.classList.contains('flipped') ? -1 : 1;
        if (e.key === 'ArrowLeft') col -= step;
        else if (e.key === 'ArrowRight') col += step;
        else if (e.key === 'ArrowUp') row -= step;
        else if (e.key === 'ArrowDown') row += step;
        else return;
        e.preventDefault();
        if (row < 0 || row >= size || col < 0 || col >= size) return;
        boardEl.children[row * size + col].focus();
    });
    resetBtn.addEventListener('click', requestNewGame);
    $('ngAccept').addEventListener('click', () => answerNewGame(true));
    $('ngDecline').addEventListener('click', () => answerNewGame(false));
    winLimitBtns.forEach((b) => b.addEventListener('click', () => setWinLimit(parseInt(b.dataset.wins, 10))));
    backBtn.addEventListener('click', () => goBackToLobby());
    dismissAppNotice.addEventListener('click', () => appNotice.classList.add('hidden'));
    leaveRoomBtn.addEventListener('click', () => goBackToLobby());
    refreshGameBtn.addEventListener('click', () => window.location.reload());
    laterUpdateBtn.addEventListener('click', () => updateNotice.classList.add('hidden'));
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
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) checkForGameUpdates();
    });

    // ---------- Appearance ----------
    const systemThemeQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    try {
        const savedTheme = localStorage.getItem(THEME_KEY);
        if (savedTheme === 'light' || savedTheme === 'dark' || savedTheme === 'system') {
            themeSelect.value = savedTheme;
        }
    } catch (e) { /* storage unavailable */ }
    function applyTheme() {
        const prefersDark = systemThemeQuery ? systemThemeQuery.matches : true;
        const useDark = themeSelect.value === 'system' ? prefersDark : themeSelect.value === 'dark';
        document.documentElement.dataset.theme = useDark ? 'dark' : 'light';
        if (themeColorMeta) themeColorMeta.content = useDark ? '#050505' : '#F3F4F6';
    }
    themeSelect.addEventListener('change', () => {
        try { localStorage.setItem(THEME_KEY, themeSelect.value); } catch (e) { /* storage unavailable */ }
        applyTheme();
    });
    if (systemThemeQuery) {
        const handleSystemThemeChange = () => {
            if (themeSelect.value === 'system') applyTheme();
        };
        if (systemThemeQuery.addEventListener) systemThemeQuery.addEventListener('change', handleSystemThemeChange);
        else if (systemThemeQuery.addListener) systemThemeQuery.addListener(handleSystemThemeChange);
    }
    applyTheme();

    // ---------- Sound on/off ----------
    function applyMuteUI() {
        muteBtn.textContent = state.muted ? 'Off' : 'On';
        muteBtn.setAttribute('aria-pressed', String(state.muted));
        const label = state.muted ? 'Unmute sounds' : 'Mute sounds';
        muteBtn.setAttribute('aria-label', label);
        muteBtn.title = label;
    }
    try { state.muted = localStorage.getItem(MUTE_KEY) === '1'; } catch (e) { /* storage unavailable */ }
    muteBtn.addEventListener('click', () => {
        state.muted = !state.muted;
        try { localStorage.setItem(MUTE_KEY, state.muted ? '1' : '0'); } catch (e) { /* ignore */ }
        applyMuteUI();
        if (!state.muted) playSoundEffect('click');
    });
    settingsBtn.addEventListener('click', () => {
        applyMuteUI();
        settingsSheet.classList.remove('hidden');
        closeSettingsBtn.focus();
    });
    function closeSettings() {
        settingsSheet.classList.add('hidden');
    }
    closeSettingsBtn.addEventListener('click', closeSettings);
    settingsSheet.addEventListener('click', (e) => {
        if (e.target === settingsSheet) closeSettings();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !settingsSheet.classList.contains('hidden')) closeSettings();
    });
    applyMuteUI();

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
    checkForGameUpdates();
    window.setInterval(checkForGameUpdates, 60 * 1000);

    if (pendingInviteCode) {
        setMode('online');
        showLobbyOnline();
        welcomeMessage.textContent = 'Need a quick break from work? Your friend is waiting—join their game!';
    } else {
        welcomeMessage.textContent = 'Need a quick break from work? Play tic tac toe, chess, or UNO and challenge a friend!';
    }
    welcomeSheet.classList.remove('hidden');
    // uno.js loads after this file, so open the right page once every script has run.
    document.addEventListener('DOMContentLoaded', () => {
        if (pendingInviteCode || new URLSearchParams(window.location.search).has('uno')) syncPage();
        else showPage();
    });
    // Used by uno.js
    window.TTT_BRIDGE = {
        getProfile: () => profile,
        sanitizeProfile,
        renderAvatar,
        sound: playSoundEffect,
        confetti: launchConfetti,
        makeCode: makeRoomCode,
        refresh: updateUI,
    };
})();

// ---------- Fit to screen: shrink the current page a little instead of making it scroll ----------
(() => {
    const win = document.querySelector('.window');
    const root = document.documentElement;
    const MIN = 0.6;   // never smaller than this; very small screens may still scroll
    let queued = false, later = 0;

    function fit() {
        queued = false;
        const uno = document.getElementById('unoScreen');
        const content = document.querySelector('.content');
        const target = uno && !uno.classList.contains('hidden') ? uno : content;
        content.style.zoom = '';
        if (uno) uno.style.zoom = '';
        let zoom = 1;
        for (let i = 0; i < 5 && zoom > MIN; i++) {
            const over = root.scrollHeight - root.clientHeight;
            const height = target.getBoundingClientRect().height;
            if (over <= 1 || !height) break;
            zoom = Math.max(MIN, zoom * Math.max(0.5, (height - over - 2) / height));
            target.style.zoom = zoom;
        }
        win.style.setProperty('--fit', zoom);
    }
    function schedule() {
        if (!queued) { queued = true; requestAnimationFrame(fit); }
        clearTimeout(later);
        later = setTimeout(fit, 500);   // again after entry animations finish
    }
    new MutationObserver(schedule).observe(win, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', schedule);
    window.addEventListener('load', schedule);
    schedule();
})();
