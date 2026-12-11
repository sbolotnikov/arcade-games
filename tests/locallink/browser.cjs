const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const port = Number(process.env.LOCALLINK_TEST_PORT || 3139);
const origin = 'http://localhost:' + port;
const next = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'start', '-H', '127.0.0.1', '-p', String(port)], {
    stdio: 'inherit',
});

async function start() {
    for (let attempt = 0; attempt < 80; attempt++) {
        try {
            if ((await fetch(origin)).ok) return;
        } catch {}
        if (next.exitCode !== null) break;
        await new Promise(resolve => setTimeout(resolve, 250));
    }
    throw new Error('Production server unavailable. Run yarn build before the browser test.');
}

async function checkPage(page, name) {
    await page.addInitScript(player => localStorage.setItem('arcade_player', player), name);
    await page.goto(origin);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    await page.context().setOffline(true);
    await page.getByRole('link', { name: 'Nearby Multiplayer' }).click();
    await page.getByText('Offline Ready', { exact: true }).waitFor();
    await page.context().route('**/*', route => route.abort());
    await page.context().setOffline(false);
}

async function transfer(host, guest) {
    await host.getByRole('button', { name: 'Create Local Game' }).click();
    await guest.getByRole('button', { name: 'Join Local Game' }).click();
    const offer = await host.getByLabel('Outgoing pairing data').inputValue();
    assert.match(offer, /^LL1\./);
    await host.getByRole('img', { name: /Pairing QR frame/ }).waitFor();
    assert.equal(await host.getByLabel('QR format').inputValue(), 'easy');
    await host.getByRole('button', { name: 'Enlarge QR code' }).click();
    const enlarged = host.getByRole('dialog', { name: 'Enlarged pairing QR code' });
    await enlarged.getByRole('img', { name: /Pairing QR frame/ }).waitFor();
    if (await enlarged.getByRole('button', { name: 'Next frame' }).count()) {
        await enlarged.getByRole('button', { name: 'Next frame' }).click();
        await enlarged.getByRole('img', { name: /Pairing QR frame 2/ }).waitFor();
    }
    await enlarged.getByRole('button', { name: 'Close enlarged QR' }).click();
    await guest.getByLabel('Paste host offer').fill(offer);
    await guest.getByRole('button', { name: 'Apply pairing data' }).click();
    const answer = await guest.getByLabel('Outgoing pairing data').inputValue();
    await guest.evaluate(() => {
        const peer = window.localLinkTestPeer;
        if (!peer) throw new Error('Guest peer was not created');
        Object.defineProperty(peer, 'connectionState', { configurable: true, value: 'failed' });
        peer.dispatchEvent(new Event('connectionstatechange'));
        delete peer.connectionState;
    });
    assert.equal(await guest.getByLabel('Outgoing pairing data').inputValue(), answer);
    await guest.getByRole('button', { name: 'Host finished scanning' }).click();
    await host.getByLabel('Paste guest answer').fill(answer);
    await host.getByRole('button', { name: 'Apply pairing data' }).click();
}

async function startMatch(host, guest, game, hostColor = 'black', time = 'untimed', takebacks = false) {
    await host.getByRole('combobox').first().selectOption(game);
    await host.getByLabel('Host color').selectOption(hostColor);
    await host.getByLabel('Time control').selectOption(time);
    await host.getByLabel('Enable takebacks').setChecked(takebacks);
    await host.getByRole('button', { name: 'Invite opponent' }).click();
    await guest.getByRole('button', { name: 'Accept and ready' }).click();
    await host.getByRole('button', { name: 'Start match' }).click();
}

async function playOthello(host, guest) {
    await startMatch(host, guest, 'othello');
    let completed = false;
    for (let step = 1; step <= 60; step++) {
        const pages = [host, guest];
        const result = await Promise.race(pages.map(async page => {
            const target = page.getByRole('button', { name: /legal destination/ }).first();
            const finish = page.getByRole('status').filter({ hasText: /Black \d+ . White \d+/ });
            await target.or(finish).first().waitFor();
            return { page, target, finish };
        }));
        if (await result.finish.count()) {
            completed = true;
            break;
        }
        await result.target.click();
        await Promise.all(pages.map(page => page.getByText(step + ' committed actions', { exact: false }).waitFor()));
    }
    const outcome = /Black \d+ . White \d+/;
    const results = await Promise.all([host, guest].map(async page => {
        const status = page.getByRole('status').filter({ hasText: outcome });
        await status.waitFor();
        return status.textContent();
    }));
    assert.equal(results[0], results[1]);
    console.log('Complete synchronized Othello game:', results[0], completed ? '(early finish)' : '');
    await host.getByRole('button', { name: 'Invite rematch' }).click();
    await guest.getByRole('button', { name: 'Accept and ready' }).click();
    await host.getByRole('button', { name: 'Start match' }).click();
    await guest.getByText(/You play Black.*0 committed actions/).waitFor();
}


async function verifyMoves(host, guest, count) {
    await Promise.all([host, guest].map(page =>
        page.getByText(new RegExp('(?:^|[^0-9])' + count + ' committed actions$')).waitFor()));
}

async function verifyPawnColors(page) {
    const white = page.getByRole('button', { name: /^e2, White/ }).locator('svg path:first-child');
    const black = page.getByRole('button', { name: /^e7, Black/ }).locator('svg path:first-child');
    assert.equal(await white.getAttribute('fill'), '#fff8e5');
    assert.equal(await black.getAttribute('fill'), '#101827');
}

async function clickChess(page, from, to) {
    await page.getByRole('button', { name: new RegExp('^' + from + '(?:,|$)') }).click();
    await page.getByRole('button', { name: new RegExp('^' + to + '.*legal destination') }).click();
}

async function resign(page) {
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', { name: 'Resign', exact: true }).click();
}

async function verifyResult(host, guest, expression) {
    const results = await Promise.all([host, guest].map(async page => {
        const status = page.getByRole('status').filter({ hasText: expression });
        await status.waitFor();
        return status.textContent();
    }));
    assert.equal(results[0], results[1]);
}

async function assertSquareTracks(page, name) {
    const board = page.getByRole('group', { name });
    await board.waitFor();
    const layout = await board.evaluate(element => {
        const size = Math.sqrt(element.children.length - Number(Boolean(element.querySelector('svg'))));
        const cells = [...element.querySelectorAll('button')];
        return { rows: cells.filter((_, index) => index % size === 0).map(cell => cell.getBoundingClientRect().height),
            width: cells[0].getBoundingClientRect().width };
    });
    assert(layout.rows.every(height => Math.abs(height - layout.rows[0]) <= 1));
    assert(Math.abs(layout.width - layout.rows[0]) <= 1);
}

async function raceGames(host, guest) {
    await startMatch(host, guest, 'backgammon', 'white');
    await host.getByRole('button', { name: 'Opening roll' }).click();
    await verifyMoves(host, guest, 1);
    const boards = [host, guest].map(page => page.getByRole('group', { name: 'Backgammon board' }));
    const first = await Promise.race(boards.map(async board => {
        const source = board.locator('button:enabled').first();
        await source.waitFor();
        return { board, source };
    }));
    await first.source.click();
    await first.board.getByRole('button', { name: /legal destination/ }).first().click();
    await verifyMoves(host, guest, 2);
    await resign(host);
    await verifyResult(host, guest, /resignation/);
    await host.getByRole('button', { name: 'Return to lobby' }).click();

    await startMatch(host, guest, 'tile-rummy');
    for (const page of [host, guest]) await page.getByRole('heading', { name: 'Your rack', exact: true }).waitFor();
    await host.getByRole('button', { name: 'Draw and end turn' }).click();
    await verifyMoves(host, guest, 1);
    await guest.getByRole('button', { name: 'Draw and end turn' }).click();
    await verifyMoves(host, guest, 2);
    for (const page of [host, guest]) {
        const rack = page.getByRole('heading', { name: 'Your rack', exact: true }).locator('..');
        assert.equal(await rack.getByRole('button', { name: /^(Royal|Ruby|Azure|Jade|Amber) / }).count(), 15);
    }
    await resign(guest);
    await verifyResult(host, guest, /resignation/);
    console.log('Backgammon dice and movement, and Tile Rummy deals, draws and private rack display synchronized.');
}

async function moreGames(host, guest) {
    await resign(guest);
    await verifyResult(host, guest, /resignation/);
    await host.getByRole('button', { name: 'Return to lobby' }).click();

    await startMatch(host, guest, 'chess', 'white', '5+0', true);
    await Promise.all([host, guest].map(page => page.getByText(/Black 5:00.*White [45]:/).waitFor()));
    await assertSquareTracks(host, 'Chess board');
    await Promise.all([verifyPawnColors(host), verifyPawnColors(guest)]);
    await clickChess(host, 'f2', 'f3');
    await clickChess(guest, 'e7', 'e5');
    await verifyMoves(host, guest, 2);
    await host.getByRole('button', { name: 'Request takeback' }).click();
    await guest.getByRole('button', { name: 'Accept takeback' }).click();
    await verifyMoves(host, guest, 3);
    await clickChess(guest, 'e7', 'e5');
    await verifyMoves(host, guest, 4);
    await host.getByRole('button', { name: 'Disconnect', exact: true }).click();
    await guest.getByText('Disconnected', { exact: true }).waitFor();
    await Promise.all([host.reload(), guest.reload()]);
    await transfer(host, guest);
    await host.getByText(/^Chess.*4 actions$/).locator('..').getByRole('button', { name: 'Resume saved match' }).click();
    await guest.getByRole('button', { name: 'Verify and resume' }).click();
    await verifyMoves(host, guest, 4);
    await clickChess(host, 'g2', 'g4');
    await clickChess(guest, 'd8', 'h4');
    await verifyResult(host, guest, /Black wins.*Checkmate/);
    await host.getByRole('button', { name: 'Return to lobby' }).click();

    for (const game of ['checkers', 'russian-checkers']) {
        await startMatch(host, guest, game, game === 'checkers' ? 'black' : 'white');
        const displayName = game === 'checkers' ? 'Checkers' : 'Russian Checkers';
        await assertSquareTracks(host, displayName + ' board');
        for (const page of [host, guest]) {
            const board = page.getByLabel(displayName + ' board', { exact: true });
            await board.locator('button:enabled').first().click();
            await board.getByRole('button', { name: /legal destination/ }).first().click();
        }
        await verifyMoves(host, guest, 2);
        await host.getByRole('button', { name: 'Offer draw' }).click();
        await guest.getByRole('button', { name: 'Accept draw' }).click();
        await verifyResult(host, guest, /Draw.*draw agreement/);
        await host.getByRole('button', { name: 'Return to lobby' }).click();
    }

    await startMatch(host, guest, 'renju');
    await host.setViewportSize({ width: 390, height: 760 });
    await assertSquareTracks(host, 'Renju board');
    for (let step = 0; step < 5; step++) {
        await host.getByRole('button', { name: 'Row 8, column ' + (step + 4) + ', legal destination', exact: true }).click();
        if (step < 4) await guest.getByRole('button', { name: 'Row 9, column ' + (step + 1) + ', legal destination', exact: true }).click();
    }
    await verifyResult(host, guest, /Black wins.*Five in a row/);
    const alignment = await host.getByRole('group', { name: 'Renju board' }).evaluate(board => {
        const intersection = board.querySelector('[aria-label="Row 8, column 4, Black"] span').getBoundingClientRect();
        const lines = board.querySelector('svg').getBoundingClientRect();
        return Math.hypot(intersection.x + intersection.width / 2 - (lines.x + lines.width * 35 / 150),
            intersection.y + intersection.height / 2 - (lines.y + lines.height / 2));
    });
    assert(alignment <= 1, 'Renju stones align with the intersection centers');
    await host.setViewportSize({ width: 1280, height: 720 });
    await host.getByRole('button', { name: 'Return to lobby' }).click();
    await raceGames(host, guest);
    console.log('Chess, both Checkers variants and Renju synchronized. Clock, takeback, re-pair and saved history recovery passed.');

    await host.goto(origin);
    await host.getByRole('button', { name: /Desktop.*Big Screen/ }).click();
    await host.locator('#game-card-chess').getByRole('button', { name: 'Play', exact: true }).click();
    await host.getByLabel('Chess board', { exact: true }).waitFor();
    await verifyPawnColors(host);
    await host.getByRole('combobox').first().selectOption('computer');
    await host.getByLabel('Chess board', { exact: true }).waitFor();
    await host.getByLabel('Play as').selectOption('b');
    await host.getByText('Black to move', { exact: true }).waitFor();
    console.log('The arcade Chess computer played its opening move.');
}

async function verifyOthelloUndo(browser) {
    const page = await browser.newPage();
    try {
        await page.goto(origin + '/games/chess');
        await page.getByRole('button', { name: 'Play', exact: true }).click();
        await page.getByRole('combobox').first().selectOption('computer');
        const worker = page.waitForEvent('worker', { timeout: 5000 });
        await page.getByLabel('Play as').selectOption('b');
        await worker;
        await page.getByText('Black to move', { exact: true }).waitFor();
        console.log('Chess searched and played its opening move with a background worker.');

        await page.goto(origin + '/games/othello');
        await page.getByRole('button', { name: 'Play', exact: true }).click();
        await page.getByRole('button', { name: 'Skip to Game' }).click();
        const undo = page.getByRole('button', { name: 'Undo move' });
        const emptyOpening = page.locator('[id^="othello-cell-"]');
        const discs = emptyOpening.locator('svg');
        const count = number => page.waitForFunction(expected =>
            document.querySelectorAll('[id^="othello-cell-"] svg').length === expected, number);
        assert.equal(await undo.isEnabled(), false);
        await page.getByLabel('Game mode').selectOption('local');
        await emptyOpening.and(page.locator('button:enabled')).first().click();
        await count(5);
        await undo.click();
        await count(4);
        await page.getByLabel('Game mode').selectOption('computer');
        await emptyOpening.and(page.locator('button:enabled')).first().click();
        await count(6);
        await undo.click();
        await count(4);
        assert.equal(await discs.count(), 4);
        assert.equal(await undo.isEnabled(), false);
        console.log('Othello Undo restores the board in local and computer play.');
    } finally {
        await page.close();
    }
}

(async () => {
    let browser;
    try {
        await start();
        browser = await chromium.launch({ channel: process.env.LOCALLINK_BROWSER_CHANNEL || 'chrome' });
        const host = await browser.newPage();
        const guest = await browser.newPage();
        host.setDefaultTimeout(30_000);
        guest.setDefaultTimeout(30_000);
        await guest.addInitScript(() => {
            const Peer = window.RTCPeerConnection;
            window.RTCPeerConnection = class extends Peer {
                constructor(config) {
                    super(config);
                    window.localLinkTestPeer = this;
                }
            };
        });
        await Promise.all([checkPage(host, 'Host test'), checkPage(guest, 'Guest test')]);
        await transfer(host, guest);
        try {
            await host.getByText('Connected to Guest test').waitFor({ timeout: 12000 });
        } catch (error) {
            for (const page of [host, guest]) {
                console.error(await page.locator('main').innerText());
                console.error(await page.locator('pre').textContent());
            }
            throw error;
        }
        await guest.getByText('Connected to Host test').waitFor();
        await host.getByLabel('Chat message').fill('Host to guest');
        await host.getByRole('button', { name: 'Send message' }).click();
        await guest.getByRole('log').getByText('Host to guest', { exact: false }).waitFor();
        await guest.getByLabel('Chat message').fill('Guest to host');
        await guest.getByRole('button', { name: 'Send message' }).click();
        await host.getByRole('log').getByText('Guest to host', { exact: false }).waitFor();
        await host.getByRole('status').filter({ hasText: /Connected.*ms/ }).waitFor();
        console.log('Offline cold navigation, signed WebRTC pairing, QR rendering, bidirectional chat and latency passed.');
        try { await playOthello(host, guest); await moreGames(host, guest); await verifyOthelloUndo(browser); } catch (error) {
            console.error((await host.locator('main').innerText()).slice(0, 1000));
            console.error((await guest.locator('main').innerText()).slice(0, 1000));
            throw error;
        }
    } finally {
        await browser?.close();
        next.kill();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });




