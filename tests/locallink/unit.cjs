const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const ts = require('typescript');

// Compile the repository's TS modules for Node's test runner without writing artifacts.
require.extensions['.ts'] = (module, filename) => {
    const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
        fileName: filename,
    });
    module._compile(outputText, filename);
};

const { Chess } = require('chess.js');
const { checkersMoves, moveChecker, newCheckers } = require('../../utils/checkers');
const { createInitialBoard: renjuBoard, checkRenjuFoul, checkWinAt } = require('../../utils/renju');
const { games, othelloAdapter } = require('../../features/locallink/adapters');
const { applyTransaction } = require('../../features/locallink/session');
const { envelope, configSchema, VERSION } = require('../../features/locallink/protocol');
const { encodeSignal, decodeSignal, qrFrames, FrameCollector, expiry, sha256, base64 } = require('../../features/locallink/signaling');

const config = game => ({ game: game.id, engine: game.version, rules: game.rulesets[0], hostColor: 'black', time: 'untimed', chat: true, takebacks: false });

test('offline signaling rejects corruption, conflicting frames, and expired offers', async () => {
    const signal = { version: VERSION, session: crypto.randomUUID(), expires: Date.now() + expiry,
        type: 'offer', sdp: 'v=0\r\n' + base64(crypto.getRandomValues(new Uint8Array(4000))) };
    const encoded = await encodeSignal(signal);
    assert.deepEqual(await decodeSignal(encoded), signal);
    await assert.rejects(() => decodeSignal(encoded.slice(0, -1)));
    await assert.rejects(async () => decodeSignal(await encodeSignal({ ...signal, expires: 1 })), /expired/);
    const frames = qrFrames(encoded);
    assert(frames.length > 1);
    const reader = new FrameCollector();
    assert.equal(reader.add('LLF1.fake.1.99.sample'), null);
    assert.equal(reader.add(frames.at(-1)).count, 1);
    assert.equal(reader.add(frames.at(-1)).count, 1);
    const conflicting = frames.at(-1).replace(/[A-Za-z0-9_-]$/, last => last === 'x' ? 'y' : 'x');
    assert.throws(() => reader.add(conflicting), /Conflicting/);
    let result;
    for (const frame of frames.slice(0, -1).reverse()) result = reader.add(frame);
    assert.equal(result.value, encoded);
    const compact = qrFrames(encoded, 'compact');
    assert(compact.length < frames.length);
    const legacy = new FrameCollector();
    for (const frame of compact.slice().reverse()) result = legacy.add(frame);
    assert.equal(result.value, encoded);
    const partial = new FrameCollector();
    assert.equal(partial.add(frames[1]).missing, 1);
    assert.equal(partial.add(compact[0]), null);
});

test('a rendered QR frame decodes with the bundled scanner', async () => {
    const value = 'LL1.' + crypto.randomUUID() + '.test.' + base64(crypto.getRandomValues(new Uint8Array(530)));
    const frame = qrFrames(value)[0];
    const qrcode = require('qrcode');
    const compact = qrFrames(value, 'compact')[0];
    assert(qrcode.create(frame, { errorCorrectionLevel: 'M' }).modules.size <
        qrcode.create(compact, { errorCorrectionLevel: 'M' }).modules.size);
    const png = await qrcode.toBuffer(frame, { scale: 8, margin: 5, errorCorrectionLevel: 'M' });
    const { data, info } = await require('sharp')(png).resize(225, 225, { kernel: 'nearest' }).blur(0.4).toColourspace('srgb').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const decoded = require('jsqr')(new Uint8ClampedArray(data), info.width, info.height, { inversionAttempts: 'dontInvert' });
    assert.equal(decoded?.data, frame);
});

test('wire schemas reject versions, oversize chat and unknown fields', () => {
    const message = { version: VERSION, id: crypto.randomUUID(), connection: crypto.randomUUID(),
        session: crypto.randomUUID(), sender: crypto.randomUUID(), sequence: 1, timestamp: Date.now(),
        payload: { type: 'CHAT_MESSAGE', text: 'Hello' } };
    assert(envelope.safeParse(message).success);
    assert(!envelope.safeParse({ ...message, version: VERSION + 1 }).success);
    assert(!envelope.safeParse({ ...message, sequence: 0 }).success);
    assert(!envelope.safeParse({ ...message, payload: { type: 'CHAT_MESSAGE', text: 'x'.repeat(241) } }).success);
    assert(!envelope.safeParse({ ...message, payload: { type: 'CHAT_MESSAGE', text: 'x', remoteCode: true } }).success);
    assert(games.every(game => configSchema.safeParse(config(game)).success));
});

test('both peers derive identical move hashes and reject replayed, illegal and out-of-turn moves', async () => {
    const game = othelloAdapter;
    const settings = config(game);
    const state = game.create(settings);
    const hash = await sha256('initial test board');
    const header = { id: crypto.randomUUID(), host: { id: crypto.randomUUID() }, guest: { id: crypto.randomUUID() }, config: settings };
    const match = { record: { header, log: [] }, state, hash, positions: [] };
    const valid = { id: crypto.randomUUID(), sequence: 1, previous: hash, move: game.legal(state)[0] };
    const host = await applyTransaction(match, valid, header.host.id);
    const guest = await applyTransaction(match, valid, header.host.id);
    assert.equal(host.hash, guest.hash);
    await assert.rejects(() => applyTransaction(host, valid, header.host.id));
    await assert.rejects(() => applyTransaction(match, valid, header.guest.id));
    await assert.rejects(() => applyTransaction(match, { ...valid, sequence: 2 }, header.host.id));
    await assert.rejects(() => applyTransaction(match, { ...valid, move: { to: 0 } }, header.host.id));
    await assert.rejects(() => applyTransaction(match, { ...valid, previous: '0'.repeat(64) }, header.host.id));
});

test('Othello flips discs, passes blocked players, and returns the final counts', () => {
    const settings = config(othelloAdapter);
    let state = othelloAdapter.create(settings);
    assert.equal(othelloAdapter.legal(state).length, 4);
    let moves = 0;
    let passed = false;
    while (!state.result && moves++ < 61) {
        const old = state.turn;
        state = othelloAdapter.apply(state, othelloAdapter.legal(state)[0], settings);
        if (!state.result && old === state.turn) passed = true;
    }
    assert(passed);
    assert.equal(state.result.reason, 'Black 19 \u2013 White 45');
});

test('chess adapter preserves castling, en passant, repetition and checkmate', () => {
    const game = games.find(item => item.id === 'chess');
    const settings = config(game);
    const index = coordinate => (8 - Number(coordinate[1])) * 8 + coordinate.charCodeAt(0) - 97;
    function play(notation) {
        let state = game.create(settings);
        for (const [from, to] of notation) {
            const move = game.legal(state).find(entry => entry.from === index(from) && entry.to === index(to));
            assert(move, from + to);
            state = game.apply(state, move, settings);
        }
        return state;
    }
    const castle = play([['e2','e4'],['e7','e5'],['g1','f3'],['b8','c6'],['f1','c4'],['g8','f6'],['e1','g1']]);
    assert.equal(castle.board[index('f1')].piece, 'r');
    const capture = play([['e2','e4'],['a7','a6'],['e4','e5'],['d7','d5'],['e5','d6']]);
    assert.equal(capture.board[index('d5')], null);
    const loop = [['g1','f3'],['g8','f6'],['f3','g1'],['f6','g8']];
    assert.equal(play([...loop,...loop]).result.reason, 'Threefold repetition');
    assert.equal(play([['f2','f3'],['e7','e5'],['g2','g4'],['d8','h4']]).result.winner, 'black');
    const promotion = new Chess('7k/P7/8/8/8/8/8/7K w - - 0 1');
    assert.deepEqual(promotion.moves({ square: 'a7', verbose: true }).map(move => move.promotion).sort(), ['b','n','q','r']);
});

test('checkers uses mandatory captures, keeps the forced jump, and preserves Russian promotion differences', () => {
    const setup = (variant, pieces) => {
        const position = { ...newCheckers(variant), turn: 'b', board: Array(64).fill(null) };
        for (const [index, side] of pieces) position.board[index] = { side, king: false };
        return position;
    };
    const american = setup('american', [[17,'b'],[21,'b'],[26,'w'],[44,'w']]);
    const first = checkersMoves(american);
    assert.deepEqual(first, [{ from: 17, to: 35, capture: 26 }]);
    assert.equal(moveChecker(american, first[0]).forcedFrom, 35);
    const crown = [[40,'b'],[49,'w'],[37,'w']];
    const usa = setup('american', crown);
    const rus = setup('russian', crown);
    const capture = { from: 40, to: 58, capture: 49 };
    assert.equal(moveChecker(usa, capture).turn, 'w');
    const promoted = moveChecker(rus, capture);
    assert.equal(promoted.turn, 'b');
    assert.equal(promoted.board[58].king, true);
    assert.deepEqual(promoted.pendingCaptures, [49]);
    assert(checkersMoves(promoted).some(move => move.to === 23));
});

test('Renju retains existing overline, double-three and double-four checks', () => {
    let board = renjuBoard();
    for (const col of [3, 4, 5, 6, 8]) board[7][col] = 'B';
    assert.match(checkRenjuFoul(board, 7, 7).reason, /Overline/);
    board[7][7] = 'B';
    assert.equal(checkWinAt(board, 7, 7, 'B', 'renju').isWin, false);
    assert.equal(checkWinAt(board, 7, 7, 'B', 'freestyle').isWin, true);
    board = renjuBoard();
    board[7][6] = board[7][8] = board[6][7] = board[8][7] = 'B';
    assert.match(checkRenjuFoul(board, 7, 7).reason, /Double-Three/);
    board[7][5] = board[5][7] = 'B';
    assert.match(checkRenjuFoul(board, 7, 7).reason, /Double-Four/);
});

test('Backgammon rolls are committed by the authority and a legal checker move consumes its die', () => {
    const game = games.find(item => item.id === 'backgammon');
    const settings = config(game);
    const initial = game.create(settings);
    assert.throws(() => game.authorize(initial, { to: 0, action: 'roll', roll: [1, 2] }), /Invalid/);
    assert.throws(() => game.resolve(initial, { to: 0, action: 'roll', roll: [2, 2] }), /not legal/);
    const roll = game.authorize(initial, { to: 0, action: 'roll' });
    assert.notEqual(roll.roll[0], roll.roll[1]);
    const state = game.apply(initial, game.resolve(initial, roll), settings);
    const move = game.legal(state, settings)[0];
    assert.throws(() => game.resolve(state, { ...move, die: 7 }), /not legal/);
    const next = game.apply(state, game.resolve(state, move), settings);
    assert.equal(next.backgammon.dice.length, 1);
});

test('Tile Rummy validates distinct tiles, opening points and rack ownership', () => {
    const game = games.find(item => item.id === 'tile-rummy');
    const settings = { ...config(game), deal: Array.from({ length: 104 }, (_, id) => id), minimum: 30 };
    const state = game.create(settings);
    assert.equal(state.rummy.racks[0].length, 14);
    assert.equal(state.rummy.racks[1].length, 14);
    assert.throws(() => game.create({ ...settings, deal: settings.deal.map(() => 0) }), /Invalid/);
    assert.throws(() => game.apply(state, { to: 0, action: 'meld', melds: [[0, 1, 2]] }, settings), /at least 30/);
    assert.throws(() => game.apply(state, { to: 0, action: 'meld', melds: [[1, 1, 1]] }, settings), /once/);
    assert.throws(() => game.apply(state, { to: 0, action: 'meld', melds: [[14, 15, 16]] }, settings), /own rack/);
    const meld = game.resolve(state, { to: 0, action: 'meld', melds: [[9, 10, 11]] });
    const next = game.apply(state, meld, settings);
    assert.equal(next.rummy.racks[0].length, 11);
    assert.deepEqual(next.rummy.table[0].map(tile => tile.id), [9, 10, 11]);
    assert.equal(game.apply(next, { to: 0, action: 'draw' }, settings).rummy.racks[1].length, 15);
});

test('pairing gzip fallback interoperates with native CompressionStream payloads', async () => {
    const signal = { version: VERSION, session: crypto.randomUUID(), expires: Date.now() + expiry,
        type: 'offer', sdp: 'v=0\r\n' + 'local offer '.repeat(90) };
    const regular = await encodeSignal(signal);
    const { CompressionStream: compression, DecompressionStream: decompression } = globalThis;
    try {
        globalThis.CompressionStream = undefined;
        globalThis.DecompressionStream = undefined;
        assert.deepEqual(await decodeSignal(regular), signal);
        const fallback = await encodeSignal(signal);
        globalThis.DecompressionStream = decompression;
        assert.deepEqual(await decodeSignal(fallback), signal);
    } finally {
        globalThis.CompressionStream = compression;
        globalThis.DecompressionStream = decompression;
    }
});

test('mobile capability reporting uses the Capacitor bridge and registered plugins', () => {
    const { Capacitor } = require('@capacitor/core');
    const { mobileCapabilities } = require('../../features/platform/runtime');
    const originals = { getPlatform: Capacitor.getPlatform, isNativePlatform: Capacitor.isNativePlatform,
        isPluginAvailable: Capacitor.isPluginAvailable };
    try {
        Capacitor.getPlatform = () => 'ios';
        Capacitor.isNativePlatform = () => true;
        Capacitor.isPluginAvailable = plugin => plugin === 'CapacitorBarcodeScanner';
        const native = mobileCapabilities();
        assert.equal(native.platform, 'ios');
        assert.equal(native.nativeScanner, true);
        assert.equal(native.keepAwake, false);
        Capacitor.getPlatform = () => 'web';
        Capacitor.isNativePlatform = () => false;
        assert.equal(mobileCapabilities().nativeScanner, false);
    } finally { Object.assign(Capacitor, originals); }
});

test('both Checkers computer players see a forced follow-up capture', () => {
    const { checkersMoves, newCheckers } = require('../../utils/checkers');
    const { chooseCheckersMove, recordCheckersMove } = require('../../utils/checkersAi');
    for (const variant of ['american', 'russian']) {
        const position = { ...newCheckers(variant), turn: 'b', board: Array(64).fill(null) };
        for (const square of [17, 21]) position.board[square] = { side: 'b', king: false };
        for (const square of [26, 30, 44]) position.board[square] = { side: 'w', king: false };
        assert.equal(checkersMoves(position).length, 2);
        assert.deepEqual(chooseCheckersMove(position), { from: 17, to: 35, capture: 26 });
        const habits = recordCheckersMove(position, { from: 17, to: 24, capture: null }, { edge: 0.5, advance: 0.5 });
        assert(habits.edge > 0.5);
    }
});

test('Chess computer finds a mate and leaves the search position intact', () => {
    const { Chess } = require('chess.js');
    const { chooseChessMove } = require('../../utils/chessAi');
    const game = new Chess();
    ['f3', 'e5', 'g4'].forEach(move => game.move(move));
    const original = game.fen();
    assert.equal(chooseChessMove(game), 'Qh4#');
    assert.equal(game.fen(), original);
    assert.deepEqual(game.history(), ['f3', 'e5', 'g4']);
});

test('Chess computer sees the checkmate threat before moving', () => {
    const { Chess } = require('chess.js');
    const { chooseChessMove } = require('../../utils/chessAi');
    const game = new Chess();
    ['f3', 'e5'].forEach(move => game.move(move));
    const before = game.fen();
    game.move('g4');
    assert(game.moves().includes('Qh4#'));
    game.undo();
    const reply = chooseChessMove(game);
    assert.equal(game.fen(), before);
    game.move(reply);
    assert(!game.moves().some(move => move.endsWith('#')));
});
