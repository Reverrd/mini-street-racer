// The desktop app: one window showing the built game from inside the app. It never opens web pages itself.
const { app, BrowserWindow, Menu, protocol, session, shell } = require('electron');
const path = require('path');

const GAME = path.join(__dirname, 'game'), HOME = 'app://game/index.html';
app.commandLine.appendSwitch('force_high_performance_gpu'); // laptops with two graphics chips
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

let win;
function open() {
  win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 640, minHeight: 400, backgroundColor: '#0c0e12', title: 'Mini Street Racer', autoHideMenuBar: true, show: false,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true, webviewTag: false, devTools: !app.isPackaged },
  });
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.on('closed', () => { win = null; });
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
    protocol.registerFileProtocol('app', (req, done) => {
      const file = path.normalize(path.join(GAME, decodeURIComponent(new URL(req.url).pathname)));
      done(file.startsWith(GAME + path.sep) ? { path: file } : { error: -6 });
    });
    session.defaultSession.setPermissionRequestHandler((_, what, ok) => ok(what === 'fullscreen' || what === 'pointerLock'));
    const mac = process.platform === 'darwin';
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      ...(mac ? [{ role: 'appMenu' }] : [{ label: 'Game', submenu: [{ role: 'quit', label: 'Quit' }] }]),
      { label: 'View', submenu: [{ role: 'togglefullscreen' }] },
      ...(mac ? [{ role: 'windowMenu' }] : []),
    ]));
    open();
    app.on('activate', () => { if (!win) open(); });
  });
  app.on('window-all-closed', () => app.quit());
}
