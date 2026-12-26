// Painted signs used by billboards and the start gantry.
import { canvasTexture } from './util.js';

const FONT = '"Anybody Variable", system-ui, sans-serif';
export function signTexture(text, bg, fg, sub) {
  return canvasTexture(512, 192, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = 92;
    do { g.font = `900 ${size}px ${FONT}`; size -= 4; } while (g.measureText(text).width > w - 50 && size > 20);
    g.fillText(text, w / 2, sub ? h * 0.42 : h / 2 + 4);
    if (sub) { g.font = `600 30px ${FONT}`; g.fillText(sub, w / 2, h * 0.78); }
  }, { aniso: 4 });
}
