// GT Degree Planner - desktop launcher.
//
// Serves the planner on 127.0.0.1, autosaves plans to saves/plans.json, opens the
// planner in its own app window (Edge or Chrome), and exits when that window closes.
//
//   node launcher/server.mjs [--port N] [--data DIR] [--no-window] [--stay] [--profile DIR]
//
//   --no-window  do not open a window (just serve)
//   --stay       keep running after the last window closes
//   --profile    use a separate browser profile directory for the app window
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const NO_WINDOW = args.includes('--no-window');
const STAY = args.includes('--stay');
const PROFILE = opt('--profile');
const DATA = path.resolve(opt('--data') || path.join(ROOT, 'saves'));
const FIRST_PORT = Number(opt('--port')) || 47815;
const FILE = path.join(DATA, 'plans.json');
const APP_ID = 'gt-degree-planner';
const MAX_BODY = 5 * 1024 * 1024;

fs.mkdirSync(DATA, { recursive: true });
function log(msg) {
  try { fs.appendFileSync(path.join(DATA, 'launcher.log'), `${new Date().toISOString()} ${msg}\n`); } catch { /* logging is best effort */ }
}

// ------------------------------------------------------------------ saved plans
const { makeStore } = createRequire(import.meta.url)('./store.cjs');
const saves = makeStore(DATA, log);
const readStore = () => saves.read();
const writeStore = (s) => saves.write(s);

// ------------------------------------------------------------------ window tracking
const windows = new Map(); // window id -> last heartbeat (ms)
const started = Date.now();
let everConnected = false;
function quit(why) { log('exiting: ' + why); process.exit(0); }
function checkIdle() {
  if (STAY) return;
  const now = Date.now();
  for (const [id, t] of windows) if (now - t > 150_000) windows.delete(id); // hidden windows may only tick once a minute
  if (everConnected && windows.size === 0) quit('all planner windows closed');
  if (!everConnected && now - started > 180_000) quit('no planner window connected');
}

// ------------------------------------------------------------------ http
const STATIC = /^\/(index\.html|app\.js|audit\.js|desktop-tauri\.js|app\.css|data\/(courses|degrees|minors)\.js|launcher\/icon\.(ico|png))$/;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.ico': 'image/x-icon', '.png': 'image/png' };
let PORT = FIRST_PORT;

function send(res, code, body, type = 'application/json') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

const server = http.createServer((req, res) => {
  // local use only: refuse anything that did not address this machine directly
  const host = req.headers.host || '';
  if (host !== `localhost:${PORT}` && host !== `127.0.0.1:${PORT}`) return send(res, 403, { error: 'forbidden' });
  const url = new URL(req.url, `http://${host}`);
  const p = url.pathname;

  if (p === '/api/ping') return send(res, 200, { app: APP_ID });
  if (p === '/api/heartbeat' && req.method === 'POST') {
    const id = url.searchParams.get('id') || 'window';
    if (!windows.has(id)) log('window connected');
    windows.set(id, Date.now()); everConnected = true;
    return send(res, 200, { ok: true });
  }
  if (p === '/api/bye' && req.method === 'POST') {
    windows.delete(url.searchParams.get('id') || 'window');
    setTimeout(checkIdle, 4000); // a reload says bye and reconnects within this grace period
    return send(res, 200, { ok: true });
  }
  if (p === '/api/state' && req.method === 'GET') return send(res, 200, { store: readStore(), file: FILE });
  if (p === '/api/state' && req.method === 'PUT') {
    // the custom header cannot be sent by another website without a CORS preflight, which is never granted
    if (req.headers['x-gt-planner'] !== '1') return send(res, 403, { error: 'forbidden' });
    const chunks = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size > MAX_BODY) req.destroy(); else chunks.push(c); });
    req.on('end', () => {
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (!body || !body.store || typeof body.store.plans !== 'object') throw new Error('not a planner save');
        writeStore(body.store);
        send(res, 200, { ok: true, savedAt: Date.now() });
      } catch (e) {
        log('save failed: ' + e.message);
        send(res, 400, { error: e.message });
      }
    });
    return;
  }
  if (req.method !== 'GET') return send(res, 405, { error: 'method not allowed' });
  const rel = p === '/' ? '/index.html' : p;
  if (!STATIC.test(rel)) return send(res, 404, 'not found', 'text/plain');
  const file = path.join(ROOT, rel);
  if (!fs.existsSync(file)) return send(res, 404, 'not found', 'text/plain');
  send(res, 200, fs.readFileSync(file), TYPES[path.extname(file)]);
});

// ------------------------------------------------------------------ app window
function openWindow(port) {
  const url = `http://localhost:${port}/`;
  if (process.platform === 'win32') {
    const roots = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean);
    for (const exe of ['Microsoft\\Edge\\Application\\msedge.exe', 'Google\\Chrome\\Application\\chrome.exe']) {
      for (const r of roots) {
        const full = path.join(r, exe);
        if (!fs.existsSync(full)) continue;
        const a = [`--app=${url}`, '--window-size=1500,950'];
        if (PROFILE) a.push(`--user-data-dir=${path.resolve(PROFILE)}`, '--no-first-run', '--no-default-browser-check');
        spawn(full, a, { detached: true, stdio: 'ignore' }).unref();
        log('opened app window with ' + path.basename(full));
        return;
      }
    }
    spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
  } else {
    spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
  }
  log('opened in the default browser');
}

function listen(port, triesLeft) {
  PORT = port;
  server.once('error', (e) => {
    if (e.code !== 'EADDRINUSE' || triesLeft <= 0) { log('could not start: ' + e.message); process.exit(1); }
    // already running? then just show another window for the running copy
    http.get({ host: '127.0.0.1', port, path: '/api/ping', headers: { host: `localhost:${port}` }, timeout: 1500 }, (r) => {
      let b = ''; r.on('data', (c) => { b += c; });
      r.on('end', () => {
        let ours = false;
        try { ours = JSON.parse(b).app === APP_ID; } catch { /* some other program */ }
        if (ours) { if (!NO_WINDOW) openWindow(port); log('already running; reused it'); process.exit(0); }
        listen(port + 1, triesLeft - 1);
      });
    }).on('error', () => listen(port + 1, triesLeft - 1)).on('timeout', function () { this.destroy(); });
  });
  server.listen(port, '127.0.0.1', () => {
    log(`serving on http://localhost:${port} (saves in ${DATA})`);
    console.log(`GT Degree Planner: http://localhost:${port}`);
    if (!NO_WINDOW) openWindow(port);
    setInterval(checkIdle, 5000);
  });
}
listen(FIRST_PORT, 20);
