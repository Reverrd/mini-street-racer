// Opens the finished desktop app, quits it halfway through an update, and checks that it shows how far it is and carries on from there.
//   node smoke-resume.mjs <path to the app's program> <built game folder> [picture to save]
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const [, , exe, dist, picture] = process.argv, wait = (ms) => new Promise((r) => setTimeout(r, ms)), DATA = `${process.cwd()}/smoke-data-${Date.now()}`;
const list = JSON.parse(readFileSync(join(dist, 'update.json'))), sha = (b) => createHash('sha256').update(b).digest('hex'), extra = {};
for (let i = 0; i < 40; i++) { const f = `assets/smoke-${i}.bin`; extra[f] = Buffer.alloc(200000, i + 1); list.files[f] = [sha(extra[f]), extra[f].length]; }
Object.assign(list, { version: sha('resume').slice(0, 12), time: Date.now() + 1e6 });
let sent = [], pace = 700, gate = null; // gate: hold every file back until it opens, however slow this computer is
const site = createServer(async (q, s) => { const f = q.url.slice(1).split('?')[0]; if (f === 'update.json') return s.end(JSON.stringify(list)); await wait(pace); await gate; s.on('finish', () => sent.push(f)); try { s.end(extra[f] || readFileSync(join(dist, f))); } catch { s.statusCode = 404; s.end(); } });
await new Promise((r) => site.listen(0, '127.0.0.1', r));
let app; const fail = (m) => { console.error(m); app?.kill(); process.exit(1); }; setTimeout(() => fail('Took too long'), 420000);
async function open(port) {
  app = spawn(exe, [`--remote-debugging-port=${port}`, `--user-data-dir=${DATA}`], { stdio: 'inherit', env: { ...process.env, MSR_UPDATE_URL: `http://127.0.0.1:${site.address().port}/` } });
  let t; for (let i = 0; i < 60 && !t; i++) { await wait(500); t = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((x) => x.type === 'page' && x.url.startsWith('app://'))).catch(() => null); }
  if (!t) fail('The window never opened');
  const ws = new WebSocket(t.webSocketDebuggerUrl), waiting = new Map(); let id = 0; await new Promise((r) => { ws.onopen = r; }); ws.onmessage = ({ data }) => { const m = JSON.parse(data); waiting.get(m.id)?.(m); };
  const send = (method, params) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); }), run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.result?.value;
  return { send, run, until: async (test, what) => { for (let i = 0; i < 600; i++) { const v = await run(test); if (v) return v; await wait(250); } fail(`Waited too long for ${what}`); } };
}
const PERCENT = "+(document.querySelector('.loading b')?.textContent.match(/(\\d+)%/)?.[1] || 0)";
let g = await open(9336); const a = await g.until(`${PERCENT} >= 40 && ${PERCENT}`, 'the progress on the menu');
if (picture) writeFileSync(picture, Buffer.from((await g.send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'));
app.kill(); await new Promise((r) => app.once('exit', r)); await wait(1000); const before = [...sent]; sent = []; let release; gate = new Promise((r) => { release = r; });
g = await open(9337); const b = await g.until(PERCENT, 'the progress after a restart'); pace = 50; release();
await g.until("!!document.querySelector('[data-act=reload]')", 'the update button');
const again = sent.filter((f) => before.includes(f)); console.log(`Quit at ${a}%, carried on from ${b}%. Fetched ${before.length} then ${sent.length} files, ${again.length} of them twice`);
if (b < a - 12 || again.length > 5 || before.length + sent.length > 46) fail('It started again');
if (await g.run("!!document.querySelector('.loading')")) fail('The progress stayed on screen');
app.kill(); process.exit(0);
