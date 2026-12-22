// Runs Dungeon Manager from a GitHub branch (default: main) with this checkout's Bard in it, for trying the extension
// as it is right now, uncommitted changes included. `npm run dev:host`. See DOCS.md#Run locally
//
//   npm run dev:host -- [--branch main] [--repo <git url>] [--dm-dir <path>] [--port 5173] [--open] [--reinstall]
//
// --dm-dir uses a checkout you already have (nothing is fetched or changed in it) instead of the branch.
// The app opens at http://127.0.0.1:<port>/ (127.0.0.1, not localhost: that is the address Spotify's login returns to,
// so register http://127.0.0.1:<port>/ as a redirect URI in the Spotify dashboard). Bard is rebuilt on every change
// and installed into the app on every page load; the page reloads by itself when the build changes.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const win = process.platform === 'win32';

function parseArgs(argv) {
  const o = { open: false, reinstall: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = () => argv[++i] ?? fail(`${a} needs a value`);
    if (a === '--branch') o.branch = value();
    else if (a === '--repo') o.repo = value();
    else if (a === '--dm-dir') o.dmDir = value();
    else if (a === '--port') o.port = value();
    else if (a === '--open') o.open = true;
    else if (a === '--reinstall') o.reinstall = true;
    else fail(`Unknown option ${a}`);
  }
  return {
    branch: o.branch ?? process.env.DM_BRANCH ?? 'main',
    repo: o.repo ?? process.env.DM_REPO ?? 'git@github.com:jvonaesch/DungeonManager.git',
    dmDir: o.dmDir ?? process.env.DM_DIR,
    port: o.port ?? process.env.DM_PORT ?? '5173',
    open: o.open,
    reinstall: o.reinstall,
  };
}

function fail(message) {
  console.error(`run-local: ${message}`);
  process.exit(1);
}

/** Runs a command to its end, in `cwd`, showing its output; stops the script when it fails. */
function run(cmd, args, cwd) {
  const r = spawnSync(cmd, args, { cwd, stdio: 'inherit', shell: win && cmd !== 'git' && cmd !== 'node' });
  if (r.status !== 0) fail(`\`${cmd} ${args.join(' ')}\` failed (in ${cwd})`);
}

const opts = parseArgs(process.argv.slice(2));

// 1. The host: a checkout you name, or a shallow clone of the branch kept in .dm-host (fetched again on every run).
let host;
if (opts.dmDir) {
  host = resolve(opts.dmDir);
  if (!existsSync(join(host, 'package.json'))) fail(`${host} is no Dungeon Manager checkout (no package.json)`);
  console.log(`Using the checkout at ${host} as it is.`);
} else {
  host = join(root, '.dm-host');
  if (!existsSync(join(host, '.git'))) {
    console.log(`Cloning ${opts.repo} (${opts.branch})…`);
    run('git', ['clone', '--depth', '1', '--branch', opts.branch, opts.repo, host], root);
  } else {
    console.log(`Fetching ${opts.branch}…`);
    run('git', ['fetch', '--depth', '1', 'origin', opts.branch], host);
    run('git', ['checkout', '--force', '--detach', 'FETCH_HEAD'], host);
  }
  const head = spawnSync('git', ['log', '-1', '--format=%h %s'], { cwd: host, encoding: 'utf8' }).stdout.trim();
  console.log(`Dungeon Manager ${opts.branch}: ${head}`);
}

// 2. The host's dependencies. In the clone kept here: again only when its lock file changed (`npm ci`). In a checkout
//    of yours nothing is ever reinstalled behind your back (`npm ci` deletes node_modules): only when vite is missing.
const hostVite = join(host, 'node_modules', 'vite');
if (opts.dmDir) {
  if (!existsSync(hostVite)) {
    console.log('Dungeon Manager has no node_modules yet: running `npm install` there…');
    run('npm', ['install', '--no-audit', '--no-fund'], host);
  }
} else {
  const lock = join(host, 'package-lock.json');
  const stamp = join(host, 'node_modules', '.bard-local-lock');
  const lockHash = existsSync(lock) ? createHash('sha1').update(readFileSync(lock)).digest('hex') : 'none';
  const installed = existsSync(stamp) ? readFileSync(stamp, 'utf8') : '';
  if (opts.reinstall || !existsSync(hostVite) || installed !== lockHash) {
    console.log('Installing the dependencies of Dungeon Manager…');
    run('npm', [existsSync(lock) ? 'ci' : 'install', '--no-audit', '--no-fund'], host);
    writeFileSync(stamp, lockHash);
  }
}
if (!existsSync(hostVite)) fail('Dungeon Manager has no vite installed (try --reinstall).');

// 3. Bard, built now and again on every change.
console.log('Building Bard…');
run('npm', ['run', 'build'], root);
const children = [];
const watch = spawn('npx', ['vite', 'build', '--watch', '--logLevel', 'warn'], {
  cwd: root,
  stdio: 'inherit',
  shell: win,
});
children.push(watch);

// 4. The host's dev server with a small plugin on top of its own config: it serves the current Bard package at
//    /__bard.dmext, installs it into the app on every page load and reloads the page when the build changes.
const work = join(root, '.dm-local');
mkdirSync(work, { recursive: true });
const posix = (p) => p.replace(/\\/g, '/');
const config = join(work, 'vite.config.mjs');
writeFileSync(
  config,
  `import { readFileSync } from 'node:fs';
import { defineConfig, mergeConfig } from ${JSON.stringify(posix(join(hostVite, 'dist/node/index.js')))};
import hostConfig from ${JSON.stringify(posix(join(host, 'vite.config.ts')))};
import { readBundle } from ${JSON.stringify(posix(join(root, 'scripts/packageLib.mjs')))};

const ROOT = ${JSON.stringify(posix(root))};
const DIST = ROOT + '/dist/extension.js';

const AUTOLOAD = \`
const [loader, pkg] = await Promise.all([
  import('/src/extensions/external/loader.ts'),
  import('/src/extensions/external/package.ts'),
]);
while (!loader.useExternalExtensions.getState().ready) await new Promise((r) => setTimeout(r, 50));
const parsed = pkg.parsePackage(await (await fetch('/__bard.dmext', { cache: 'no-store' })).text());
if (!parsed.ok) console.error('[bard-local]', parsed.error);
else {
  const error = await loader.installPackage(parsed.package);
  console.info('[bard-local] Bard ' + parsed.package.version + ' installed' + (error ? ': ' + error : ''));
}\`;

const bardLocal = {
  name: 'bard-local',
  configureServer(server) {
    server.middlewares.use('/__bard.dmext', (_req, res) => {
      try {
        const body = JSON.stringify(readBundle(ROOT).bundle);
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(body);
      } catch (e) {
        res.statusCode = 503;
        res.end(String(e));
      }
    });
    let timer;
    server.watcher.add(DIST);
    server.watcher.on('change', (file) => {
      if (file.replace(/\\\\/g, '/') !== DIST) return;
      clearTimeout(timer);
      timer = setTimeout(() => server.ws.send({ type: 'full-reload' }), 300);
    });
  },
  transformIndexHtml: () => [{ tag: 'script', attrs: { type: 'module' }, children: AUTOLOAD, injectTo: 'body' }],
};

export default defineConfig(async (env) =>
  mergeConfig(typeof hostConfig === 'function' ? await hostConfig(env) : hostConfig, {
    plugins: [bardLocal],
    server: { host: '127.0.0.1', port: ${Number(opts.port)}, strictPort: true, open: ${opts.open}, fs: { allow: [${JSON.stringify(posix(root))}] } },
  }),
);
`,
);

console.log(`\nStarting Dungeon Manager at http://127.0.0.1:${opts.port}/ (Ctrl+C stops it)\n`);
const server = spawn(process.execPath, [join(hostVite, 'bin/vite.js'), host, '--config', config], {
  cwd: host,
  stdio: 'inherit',
});
children.push(server);

function stop() {
  for (const c of children) {
    if (c.exitCode !== null) continue;
    if (win && c.pid) spawnSync('taskkill', ['/pid', String(c.pid), '/t', '/f'], { stdio: 'ignore' });
    else c.kill();
  }
}
process.on('SIGINT', () => {
  stop();
  process.exit(0);
});
process.on('SIGTERM', stop);

// Keys in this terminal: r rebuilds Bard now (the page reloads with it), q quits, h lists them.
// Files are also rebuilt on save; the keys are for when you want to force it.
if (process.stdin.isTTY) {
  let building = false;
  const rebuild = () => {
    if (building) return;
    building = true;
    console.log('\n[bard] Rebuilding…');
    const b = spawn('npx', ['vite', 'build', '--bypass-lock', '--logLevel', 'warn'], {
      cwd: root,
      stdio: 'inherit',
      shell: win,
    });
    b.on('exit', (code) => {
      building = false;
      console.log(code === 0 ? '[bard] Rebuilt, reloading the page.' : '[bard] Build failed.');
    });
  };
  process.stdin.setRawMode(true);
  process.stdin.resume();
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (key) => {
    if (key === '\u0003' || key === 'q') {
      stop();
      process.exit(0);
    } else if (key === 'r') rebuild();
    else if (key === 'h') console.log('\n  r  rebuild Bard and reload the page\n  q  quit (or Ctrl+C)\n');
  });
  console.log('Press r to rebuild now, q to quit, h for help.');
}
server.on('exit', (code) => {
  stop();
  process.exit(code ?? 0);
});
