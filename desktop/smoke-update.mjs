// Opens the finished desktop app, offers it a newer game from this computer, and checks it updates itself, keeps the
// player's progress, and still has the new version after a restart with no internet.
//   node smoke-update.mjs <path to the app's program> <built game folder> [app folder, when running plain Electron]
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const [, , exe, dist, dir] = process.argv, wait = (ms) => new Promise((r) => setTimeout(r, ms)), DATA = `${process.cwd()}/smoke-data-${Date.now()}`;
const list = JSON.parse(readFileSync(join(dist, 'update.json'))), page = Buffer.from(readFileSync(join(dist, 'index.html'), 'utf8').replace('<title>Mini Street Racer</title>', '<title>Updated game</title>'));
const hash = createHash('sha256').update(page).digest('hex');
Object.assign(list, { version: hash.slice(0, 12), time: Date.now() + 1e6 }); list.files['index.html'] = [hash, page.length];
const asked = [], site = createServer((q, s) => { const f = q.url.slice(1).split('?')[0]; asked.push(f); try { s.end(f === 'update.json' ? JSON.stringify(list) : f === 'index.html' ? page : readFileSync(join(dist, f))); } catch { s.statusCode = 404; s.end(); } });
await new Promise((r) => site.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${site.address().port}/`;
let app; const fail = (m) => { console.error(m); app?.kill(); process.exit(1); };
setTimeout(() => fail('Took too long'), 240000);
async function open(port) {
  app = spawn(exe, [...(dir ? [dir] : []), `--remote-debugging-port=${port}`, `--user-data-dir=${DATA}`], { stdio: 'inherit', env: { ...process.env, MSR_UPDATE_URL: url } });
  let t; for (let i = 0; i < 60 && !t; i++) { await wait(1000); t = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((x) => x.type === 'page' && x.url.startsWith('app://'))).catch(() => null); }
  if (!t) fail('The window never opened');
  const ws = new WebSocket(t.webSocketDebuggerUrl), waiting = new Map(); let id = 0;
  await new Promise((r) => { ws.onopen = r; }); ws.onmessage = ({ data }) => { const m = JSON.parse(data); waiting.get(m.id)?.(m); };
  const send = (method, params) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  await send('Emulation.setDeviceMetricsOverride', { width: 640, height: 400, deviceScaleFactor: 1, mobile: false });
  const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.result?.value;
  return { run, until: async (test, what) => { for (let i = 0; i < 160; i++) { if (await run(test)) return; await wait(500); } fail(`Waited too long for ${what}`); } };
}
let g = await open(9334);
await g.until("!!document.querySelector('[data-to=quick]')", 'the menu');
if (await g.run('document.title') !== 'Mini Street Racer') fail('Not the built-in version');
await g.run("localStorage.setItem('mini-street-racer.v1', JSON.stringify({ taught: true, money: 321, settings: { quality: 'low' } })); 1");
await g.until("!!document.querySelector('[data-act=reload]')", 'the update button');
await g.run("document.querySelector('[data-act=reload]').click(); 1");
await g.until("document.title === 'Updated game' && document.querySelector('.wallet')?.textContent.trim() === '321'", 'the new version, with progress kept');
console.log('Updated itself. Fetched:', asked.join(', '));
if (asked.length > 3) fail('Fetched files that had not changed');
await wait(2500); app.kill(); await new Promise((r) => app.once('exit', r)); site.closeAllConnections(); site.close(); await wait(1000);
g = await open(9335);
await g.until("document.title === 'Updated game' && document.querySelector('.wallet')?.textContent.trim() === '321'", 'the new version after a restart');
console.log('Still up to date with no internet'); app.kill(); process.exit(0);
