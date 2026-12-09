const { spawnSync } = require('node:child_process');
const { readFileSync, existsSync, statSync, readdirSync, renameSync, rmSync } = require('node:fs');
const { resolve, sep } = require('node:path');

const out = resolve('out');
const previous = resolve('.native-export-previous');
function run(module, args, env = process.env) {
    const result = spawnSync(process.execPath, [require.resolve(module), ...args], { env, stdio: 'inherit' });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(args.join(' ') + ' failed (' + result.status + ').');
}

function verify() {
    const catalog = readFileSync('data/gameCatalog.ts', 'utf8');
    const games = Array.from(catalog.matchAll(/id:\s*'([^']+)'/g), ([, id]) => id);
    if (!games.length) throw new Error('Could not determine the arcade route list.');
    const routes = ['index.html', 'locallink/index.html', 'backgammon/index.html',
        ...games.map(id => 'games/' + id + '/index.html')];
    const assets = new Set(['icon-192x192.png', 'logo.jpg', 'fonts/press_start_2p.woff2',
        ...readdirSync('public').filter(name => name.endsWith('.mp3')),
        ...Array.from(catalog.matchAll(/poster:\s*'\/([^']+)'/g), ([, poster]) => poster)]);
    function requireAsset(file) {
        const target = resolve(out, file);
        if (!target.startsWith(out + sep) || !existsSync(target) || !statSync(target).isFile() || !statSync(target).size) {
            throw new Error('Missing or empty packaged asset: ' + file);
        }
        return target;
    }
    for (const route of routes) {
        const html = readFileSync(requireAsset(route), 'utf8');
        for (const [, url] of html.matchAll(/(?:src|href)="(\/_next\/static\/[^"?#]+)[^"]*"/g)) assets.add(decodeURIComponent(url.slice(1)));
    }
    for (const asset of assets) {
        const file = requireAsset(asset);
        if (asset.endsWith('.css')) {
            const css = readFileSync(file, 'utf8');
            for (const [, url] of css.matchAll(/url\(["']?(\/_next\/static\/[^"')?#]+)/g)) {
                assets.add(decodeURIComponent(url.slice(1)));
            }
        }
    }
    if (![...assets].some(asset => /_next\/static\/media\/.*\.(woff2|ttf)$/.test(asset))) {
        throw new Error('The bundled Next.js font is missing.');
    }
    const chunks = readdirSync(resolve(out, '_next/static/chunks'), { recursive: true }).filter(file => file.endsWith('.js'));
    if (!chunks.some(file => readFileSync(resolve(out, '_next/static/chunks', file), 'utf8').includes('new Worker('))) {
        throw new Error('No packaged game worker entry was found.');
    }
    console.log('Verified', routes.length, 'bundled pages and', assets.size, 'local assets.');
}

try {
    if (existsSync(previous)) throw new Error('A previous native export backup is present at .native-export-previous.');
    if (existsSync(out)) renameSync(out, previous);
    try {
        run('next/dist/bin/next', ['build'], { ...process.env, NEXT_PUBLIC_ARCADE_NATIVE_BUILD: '1' });
        verify();
    } catch (error) {
        // Move an incomplete export out of Capacitor�s webDir.
        if (existsSync(out)) {
            const aborted = resolve('.next/native-export-failed-' + Date.now());
            renameSync(out, aborted);
        }
        if (existsSync(previous)) renameSync(previous, out);
        throw error;
    }
    // The backup path is a fixed, ignored subdirectory inside the project.
    if (existsSync(previous)) rmSync(previous, { recursive: true });
    if (process.argv[2] === '--sync') {
        const platform = process.argv[3];
        if (platform && !['android', 'ios'].includes(platform)) throw new Error('Unknown Capacitor platform.');
        run('@capacitor/cli/bin/capacitor', ['sync', ...(platform ? [platform] : [])]);
    }
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
}
