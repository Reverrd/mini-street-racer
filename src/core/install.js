// Installing the game as an app. Chrome, Edge and Android browsers can ask directly; everywhere else we show the steps.
const ua = navigator.userAgent;
const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const desktop = /Electron/.test(ua); // running as the downloaded Mac or Windows app
export const install = {
  // Read once at start: going full screen for a race would also match later
  installed: desktop || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone === true,
  device: ios ? 'iphone' : /Android/.test(ua) ? 'android' : 'computer',
  prompt: null, done: false, onchange: () => {},
};
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); install.prompt = e; install.onchange(); });
addEventListener('appinstalled', () => { install.prompt = null; install.done = true; install.onchange(); });

const FILES = 'https://github.com/Reverrd/mini-street-racer/releases/latest/download/Mini-Street-Racer-';
// Each computer's file, and how to get past the warning shown because the app has no paid developer certificate
export const DOWNLOADS = [
  ['Windows', FILES + 'Windows.exe', 'Windows 7 or newer', ['Open the file you downloaded.', 'If Windows shows a blue warning, click <b>More info</b>, then <b>Run anyway</b>.', 'Follow the steps, then open the game from its desktop icon.']],
  ['Mac', FILES + 'Mac.dmg', 'macOS 10.13 or newer', ['Open the file and drag the game into <b>Applications</b>.', 'The first time, right-click the game, then click <b>Open</b> twice.', 'If your Mac still refuses, open <b>System Settings</b>, then <b>Privacy & Security</b>, and click <b>Open Anyway</b>.']],
];
if (/Mac/.test(navigator.platform)) DOWNLOADS.reverse();

export async function askInstall() {
  const p = install.prompt;
  if (!p) return;
  install.prompt = null; // each prompt can only be used once
  await p.prompt(); await p.userChoice;
  install.onchange();
}

export const DEVICES = { iphone: 'iPhone or iPad', android: 'Android', computer: 'Computer' };
export const HOWTO = {
  iphone: [['Safari', ['Open the game in Safari.', 'Tap the Share button. If you don’t see it, tap the three dots first.', 'Scroll down and tap <b>Add to Home Screen</b>.', 'Leave <b>Open as Web App</b> on if you see it, then tap <b>Add</b>.']]],
  android: [['Chrome', ['Open the game in Chrome.', 'Tap the three dots at the top right.', 'Tap <b>Add to Home screen</b>, then <b>Install</b>.']]],
  computer: [
    ['Chrome', ['Click the three dots at the top right.', 'Open <b>Cast, save and share</b>.', 'Click <b>Install page as app</b>, then <b>Install</b>.']],
    ['Edge', ['Click the three dots at the top right.', 'Open <b>Apps</b> (it may be under <b>More tools</b>).', 'Click <b>Install Mini Street Racer</b> or <b>Install this site as an app</b>.']],
    ['Safari on Mac', ['You need macOS Sonoma or newer.', 'In the top menu, click <b>File</b>, then <b>Add to Dock</b>.', 'Click <b>Add</b>.']],
  ],
};
