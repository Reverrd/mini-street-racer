// Saves the game for offline play and watches for new versions. Published builds only.
import { desktop } from './install.js';
export const offline = { ready: desktop, // the downloaded app has every file inside it
   update: false, progress: null, onchange: () => {}, onprogress: () => {} };

export function startOffline() {
  // The Mac and Windows app fetches new versions itself, and says when one is ready
  if (desktop) {
    const going = (p) => { if (offline.update || !(p?.total > 0)) return; offline.progress = p; offline.onprogress(); };
    const ready = () => { offline.update = true; offline.progress = null; offline.onchange('update'); };
    addEventListener('appprogress', (e) => going(e.detail)); addEventListener('appupdate', ready);
    if (window.appUpdate === 'ready') ready(); else going(window.appUpdate); // said before this page was listening
    return;
  }
  const sw = navigator.serviceWorker;
  if (!import.meta.env.PROD || !sw) return;
  const had = !!sw.controller; // already saved from an earlier visit
  const set = (k) => { if (!offline[k]) { offline[k] = true; offline.onchange(k); } };
  // A new version took over while this one is open: it is used from the next start, or when the player taps update
  sw.addEventListener('controllerchange', () => { if (had) set('update'); });
  sw.ready.then(() => set('ready'));
  sw.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
    const check = () => { if (navigator.onLine) reg.update().catch(() => {}); };
    // Home-screen games can stay open for days, so look again whenever the player comes back
    document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
    addEventListener('online', check);
  }).catch((e) => console.warn('Offline copy not saved:', e.message));
}
