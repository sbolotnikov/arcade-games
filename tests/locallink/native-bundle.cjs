const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { extname, resolve, sep } = require('node:path');
const { chromium } = require('playwright');

const out = resolve('out');
const contentTypes = {
    '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png',
    '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.txt': 'text/plain',
};
const server = createServer(async (request, response) => {
    try {
        const url = new URL(request.url, 'http://localhost');
        const pathname = decodeURIComponent(url.pathname);
        const path = resolve(out, '.' + pathname + (pathname.endsWith('/') ? 'index.html' : ''));
        if (!path.startsWith(out + sep)) throw new Error('Invalid path');
        const body = await readFile(path);
        response.writeHead(200, { 'Content-Type': contentTypes[extname(path)] ?? 'application/octet-stream' });
        response.end(body);
    } catch {
        response.writeHead(404).end();
    }
});

(async () => {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const origin = 'http://127.0.0.1:' + server.address().port;
    let browser;
    try {
        browser = await chromium.launch({ channel: process.env.LOCALLINK_BROWSER_CHANNEL || 'chrome' });
        const page = await browser.newPage({ viewport: { width: 390, height: 760 } });
        const external = [];
        await page.route('**/*', route => {
            const url = route.request().url();
            if (url.startsWith(origin + '/')) return route.continue();
            external.push(url);
            return route.abort();
        });
        await page.goto(origin);
        await page.getByRole('button', { name: 'Share Arcade' }).click();
        const shared = await page.getByLabel('Share link').inputValue();
        assert.match(shared, /^https:\/\//);
        assert(!shared.startsWith(origin));
        await page.getByRole('button', { name: 'Close share dialog' }).click();
        await page.getByRole('link', { name: 'Nearby Multiplayer' }).click();
        assert.match(page.url(), /\/locallink\/index\.html$/);
        await page.getByText('Using bundled arcade assets', { exact: true }).waitFor();
        assert.equal(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 0);
        await page.getByRole('button', { name: 'Create Local Game' }).click();
        assert.match(await page.getByLabel('Outgoing pairing data').inputValue(), /^LL1\./);
        await page.getByRole('img', { name: /Pairing QR frame/ }).waitFor();
        await page.goto(origin + '/games/chess/index.html');
        await page.getByRole('button', { name: 'Play', exact: true }).click();
        await page.getByLabel('Chess board', { exact: true }).waitFor();
        assert.deepEqual(external, []);
        console.log('Static bundle opens arcade, native LocalLink path and Chess with external requests blocked.');
    } finally {
        await browser?.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => server.close());
