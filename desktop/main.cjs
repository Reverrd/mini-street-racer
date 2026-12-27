// The desktop app: one window showing the game from files on this computer. The only address it contacts is the
// published game, to fetch new versions of those files.
const { app, BrowserWindow, Menu, net, protocol, session, shell } = require('electron');
const path = require('path');
const { Updater } = require('./updater.cjs');

const GAME = path.join(__dirname, 'game'), HOME = 'app://game/index.html';
app.commandLine.appendSwitch('force_high_performance_gpu'); // laptops with two graphics chips
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

// A test may point the app at this same computer instead, and nowhere else
const TEST = process.env.MSR_UPDATE_URL, URL_BASE = /^http:\/\/127\.0\.0\.1:\d+\/$/.test(TEST || '') ? TEST : 'https://reverrd.github.io/mini-street-racer/';
const get = (url, onBytes = () => {}) => new Promise((done, fail) => {
  const r = net.request({ url, redirect: 'error' }), parts = [];
  const stuck = setTimeout(() => { r.abort(); fail(new Error('timed out')); }, 300000);
  r.on('response', (s) => {
    s.on('data', (d) => { parts.push(d); if (s.statusCode === 200) onBytes(d.length); }); s.on('error', fail); s.on('aborted', () => fail(new Error('cut off')));
    s.on('end', () => { clearTimeout(stuck); s.statusCode === 200 ? done(Buffer.concat(parts)) : fail(new Error('answer ' + s.statusCode)); });
  });
  r.on('error', (e) => { clearTimeout(stuck); fail(e); }); r.end();
});
let updater;
// Left on the page as well as announced, for a page that is still starting and not listening yet
const READY = "window.appUpdate = 'ready'; dispatchEvent(new Event('appupdate'))";
let told = 0, seen = null, again;
const tell = (code) => win?.webContents.executeJavaScript(code + '; 1').catch(() => {});
// How far a download has got, for the menu. `stuck`: the connection dropped, and it will carry on by itself
function progress(done, total, stuck = false) {
  seen = { done, total, stuck }; if (!stuck && done < total && Date.now() - told < 400) return;
  told = Date.now(); tell(`window.appUpdate = ${JSON.stringify(seen)}; dispatchEvent(new CustomEvent('appprogress', { detail: window.appUpdate }))`);
}
async function lookForUpdate() {
  clearTimeout(again); const ready = await updater.check();
  if (ready) { seen = null; tell(READY); }
  else if (updater.failed) { if (seen) progress(seen.done, seen.total, true); again = setTimeout(lookForUpdate, 60000); }
}

let win;
function open() {
  win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 640, minHeight: 400, backgroundColor: '#0c0e12', title: 'Mini Street Racer', autoHideMenuBar: true, show: false,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true, webviewTag: false, devTools: !app.isPackaged },
  });
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.on('closed', () => { win = null; });
  // The game counts as working once its menu is on screen
  win.webContents.on('did-finish-load', () => {
    if (updater.ready) tell(READY); else if (seen) progress(seen.done, seen.total, seen.stuck);
    const w = win; let n = 0;
    const look = () => { if (w.isDestroyed() || ++n > 60) return; w.webContents.executeJavaScript("!!document.querySelector('#ui [data-act]') && !document.querySelector('#ui [data-act=reload]:only-of-type')").then((ok) => (ok ? updater.worked() : setTimeout(look, 1000))).catch(() => {}); };
    look();
  });
  win.loadURL(HOME);
}

if (!app.requestSingleInstanceLock()) app.quit(); // two copies would fight over the saved progress
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on('web-contents-created', (_, c) => {
    c.on('will-navigate', (e, url) => { if (!url.startsWith('app://game/')) e.preventDefault(); });
    c.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://github.com/Reverrd/mini-street-racer/')) shell.openExternal(url); return { action: 'deny' }; });
  });
  app.whenReady().then(() => {
    updater = new Updater({ built: GAME, store: path.join(app.getPath('userData'), 'game-updates'), url: URL_BASE, get, log: (m) => console.log('update:', m), progress });
    updater.start();
    protocol.registerFileProtocol('app', (req, done) => {
      const name = decodeURIComponent(new URL(req.url).pathname), root = name === '/index.html' ? updater.use() : updater.now; // a new version starts with a fresh page
      const file = path.normalize(path.join(root, name));
      done(file.startsWith(root + path.sep) ? { path: file } : { error: -6 });
    });
    session.defaultSession.setPermissionRequestHandler((_, what, ok) => ok(what === 'fullscreen' || what === 'pointerLock'));
    const mac = process.platform === 'darwin';
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      ...(mac ? [{ role: 'appMenu' }] : [{ label: 'Game', submenu: [{ role: 'quit', label: 'Quit' }] }]),
      { label: 'View', submenu: [{ role: 'togglefullscreen' }] },
      ...(mac ? [{ role: 'windowMenu' }] : []),
    ]));
    open();
    setTimeout(lookForUpdate, 4000); setInterval(lookForUpdate, 3 * 3600e3);
    app.on('activate', () => { if (!win) open(); });
  });
  app.on('window-all-closed', () => app.quit());
}
