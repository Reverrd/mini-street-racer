// Opens the finished desktop app, starts a real race, holds the gas and takes pictures.
//   node smoke.mjs <path to the app's program> <folder for pictures> [app folder, when running plain Electron]
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const [, , exe, out, dir] = process.argv, wait = (ms) => new Promise((r) => setTimeout(r, ms)), PORT = 9333;
mkdirSync(out, { recursive: true });
const app = spawn(exe, [...(dir ? [dir] : []), `--remote-debugging-port=${PORT}`, `--user-data-dir=${process.cwd()}/smoke-data-${Date.now()}`], { stdio: 'inherit' });
const stop = (code) => { app.kill(); process.exit(code); };
let step = 'opening'; const began = Date.now(), reached = (what) => { step = what; console.log(`${Math.round((Date.now() - began) / 1000)}s ${what}`); };
setTimeout(() => { console.error(`Took too long at: ${step}`); stop(1); }, 540000);
let page;
for (let i = 0; i < 60 && !page; i++) { await wait(1000); page = await fetch(`http://127.0.0.1:${PORT}/json`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page' && t.url.startsWith('app://'))).catch(() => null); }
if (!page) { console.error('The window never opened'); stop(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl), waiting = new Map(), errors = []; let id = 0;
await new Promise((r, no) => { ws.onopen = r; ws.onerror = no; });
ws.onmessage = ({ data }) => { const m = JSON.parse(data);
  if (m.id) { waiting.get(m.id)(m); waiting.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value || a.description).join(' ')); };
const send = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const run = async (expression) => { const m = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (m.result.exceptionDetails) throw new Error(m.result.exceptionDetails.exception?.description); return m.result.result.value; };
const picture = async (name) => writeFileSync(`${out}/${name}.png`, Buffer.from((await send('Page.captureScreenshot')).result.data, 'base64'));
const until = async (test, sec, what) => { for (let i = 0; i < sec * 2; i++) { if (await run(test)) return; await wait(500); } await picture('stuck'); throw new Error(`Waited too long for ${what}`); };
try {
  await send('Runtime.enable'); await send('Page.enable');
  await until("!!document.querySelector('[data-to=quick]')", 60, 'the menu');
  reached('menu shown');
  // A small picture and low graphics: test machines have no graphics card
  await send('Emulation.setDeviceMetricsOverride', { width: 640, height: 400, deviceScaleFactor: 1, mobile: false });
  await run("localStorage.setItem('mini-street-racer.v1', JSON.stringify({ taught: true, money: 123, settings: { quality: 'low', mouse: true } })); location.reload(); 1"); await wait(2000);
  await until("!!document.querySelector('[data-to=quick]')", 60, 'the menu again'); await wait(2000);
  console.log(await run("(() => { const g = document.createElement('canvas').getContext('webgl2'), x = g.getExtension('WEBGL_debug_renderer_info'); return JSON.stringify({ saved: document.querySelector('.wallet').textContent, getApp: !!document.querySelector('[data-to=app]'), browser: navigator.userAgent, graphics: x && g.getParameter(x.UNMASKED_RENDERER_WEBGL) }); })()"));
  if (await run("document.querySelector('.wallet').textContent.trim()") !== '123') throw new Error('Progress was not kept after a reload');
  await picture('menu'); reached('loading a race');
  await run("document.querySelector('[data-to=quick]').click()"); await wait(1500);
  await run("document.querySelector('[data-act=start-quick]').click()");
  await until("document.querySelector('#hud') && !document.querySelector('#hud').hidden", 240, 'the race');
  reached('race started');
  const at = await run('[innerWidth / 2, innerHeight / 2]');
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at[0], y: at[1] });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: at[0], y: at[1], button: 'left', clickCount: 1 }); // gas, with mouse steering on
  await until("+document.querySelector('.h-speed b').textContent > 30", 240, 'the car to move'); reached('car moving');
  await picture('race');
  console.log('Speed', await run("document.querySelector('.h-speed').innerText.replace(/\\s+/g, ' ')"), 'Errors', errors);
  if (errors.length) throw new Error('The game reported errors');
  console.log('Desktop app works'); stop(0);
} catch (e) { console.error(e.message, errors); stop(1); }
