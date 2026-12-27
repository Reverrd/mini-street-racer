// How feelings look. Scenes name a mood for each line ('warm>worried' changes with each sentence); this says what the
// face, the body and the eyes do with it. How a mood sounds is in tools/record_acting.mjs.
//
// face: muscles from 0 to 1. Every name is a shape in the character files:
//   browDown browIn browOut  smile frown stretch press sneer  squint wide cheek  pucker upper lower
//   smirk is a smile on one side only. Values may be asymmetric on purpose: real faces are.
// body: lean (+ towards the other person), slump (+ shoulders drop, chest closes), chin (+ up), tilt (head to one side),
//   arms (0 still, 1 busy hands), pace (speed of the body's movement)
// eyes: hold = how long the eyes stay on the other person before glancing off (seconds), dart = how far they glance,
//   blink = how often against normal
const M = (face, body = {}, eyes = {}) => ({ face, body: { lean: 0, slump: 0, chin: 0, tilt: 0, arms: 0.5, pace: 1, ...body }, eyes: { hold: 2.6, dart: 0.35, blink: 1, down: 0, ...eyes } });
export const MOODS = {
  calm: M({ smile: 0.08 }),
  warm: M({ smile: 0.42, cheek: 0.35, browIn: 0.12, squint: 0.15 }, { lean: 0.25, tilt: 0.4, chin: 0.05 }, { hold: 3.4, dart: 0.25 }),
  tender: M({ smile: 0.26, browIn: 0.42, cheek: 0.2, squint: 0.12 }, { lean: 0.35, tilt: 0.7, slump: 0.1, arms: 0.2, pace: 0.7 }, { hold: 4.2, dart: 0.2, blink: 1.2 }),
  amused: M({ smile: 0.62, cheek: 0.6, squint: 0.38, browOut: 0.2 }, { chin: 0.15, tilt: 0.35, arms: 0.6 }, { hold: 3, dart: 0.3 }),
  happy: M({ smile: 0.88, cheek: 0.82, squint: 0.4, browOut: 0.35, upper: 0.18 }, { chin: 0.25, slump: -0.35, arms: 0.95, pace: 1.15 }, { hold: 3.4 }),
  excited: M({ smile: 0.55, wide: 0.35, browOut: 0.6, browIn: 0.35, cheek: 0.35 }, { lean: 0.6, slump: -0.35, chin: 0.15, arms: 1, pace: 1.25 }, { hold: 2.4, blink: 0.8 }),
  proud: M({ smile: 0.36, browOut: 0.15, press: 0.15, squint: 0.2, cheek: 0.2 }, { chin: 0.5, slump: -0.55, arms: 0.4, pace: 0.9 }, { hold: 4, dart: 0.15 }),
  confident: M({ smirk: 0.42, smile: 0.12, squint: 0.24, browOut: 0.1 }, { chin: 0.35, slump: -0.35, lean: 0.15, arms: 0.5 }, { hold: 4.5, dart: 0.12, blink: 0.7 }),
  wry: M({ smirk: 0.62, squint: 0.25, browUp1: 0.5 }, { tilt: -0.5, chin: 0.1, arms: 0.45 }, { hold: 2.8 }),
  contempt: M({ smirk: 0.3, sneer: 0.42, squint: 0.42, browDown: 0.2, upper: 0.12 }, { chin: 0.55, lean: -0.15, tilt: -0.3, arms: 0.35, pace: 0.85 }, { hold: 4.4, dart: 0.15, blink: 0.6 }),
  cold: M({ browDown: 0.28, squint: 0.36, press: 0.38 }, { chin: 0.2, slump: -0.2, arms: 0.1, pace: 0.7 }, { hold: 6, dart: 0.08, blink: 0.45 }),
  angry: M({ browDown: 0.82, squint: 0.42, sneer: 0.45, press: 0.3, frown: 0.3, upper: 0.15 }, { lean: 0.7, chin: -0.2, slump: -0.2, arms: 0.9, pace: 1.15 }, { hold: 5.5, dart: 0.12, blink: 0.5 }),
  furious: M({ browDown: 1, squint: 0.35, wide: 0.15, sneer: 0.8, stretch: 0.35, upper: 0.4, lower: 0.35, frown: 0.35 }, { lean: 1, chin: -0.3, slump: -0.3, arms: 1.1, pace: 1.35 }, { hold: 7, dart: 0.08, blink: 0.35 }),
  determined: M({ browDown: 0.5, squint: 0.3, press: 0.3 }, { lean: 0.35, chin: 0.1, slump: -0.35, arms: 0.7, pace: 1.05 }, { hold: 4.8, dart: 0.14, blink: 0.65 }),
  tense: M({ browDown: 0.36, browIn: 0.25, press: 0.42, squint: 0.15 }, { slump: 0.1, chin: -0.1, arms: 0.35, pace: 1.1 }, { hold: 1.5, dart: 0.6, blink: 1.4 }),
  worried: M({ browIn: 0.78, browDown: 0.2, frown: 0.32, press: 0.12, wide: 0.12 }, { lean: 0.3, slump: 0.25, tilt: 0.25, arms: 0.55 }, { hold: 1.7, dart: 0.55, blink: 1.5 }),
  afraid: M({ browIn: 0.95, browOut: 0.4, wide: 0.75, stretch: 0.5, frown: 0.18, lower: 0.12 }, { lean: -0.5, slump: 0.35, chin: -0.1, arms: 0.45, pace: 1.3 }, { hold: 1, dart: 0.85, blink: 1.8 }),
  sad: M({ browIn: 0.92, frown: 0.6, squint: 0.2, lids: 0.18, press: 0.12 }, { slump: 0.75, chin: -0.45, tilt: 0.45, arms: 0.12, pace: 0.65 }, { hold: 1.9, dart: 0.45, blink: 1.3, down: 0.7 }),
  tired: M({ browIn: 0.35, lids: 0.32, frown: 0.18 }, { slump: 0.6, chin: -0.2, tilt: 0.3, arms: 0.12, pace: 0.6 }, { hold: 2.2, dart: 0.4, blink: 1.7, down: 0.4 }),
  surprised: M({ browIn: 0.72, browOut: 0.9, wide: 0.72, drop: 0.24 }, { lean: -0.35, slump: -0.3, chin: 0.15, arms: 0.7, pace: 1.1 }, { hold: 3.6, dart: 0.15, blink: 0.6 }),
  curious: M({ browUp1: 0.6, browOut: 0.22, squint: 0.1, smile: 0.08 }, { lean: 0.4, tilt: 0.75, arms: 0.4 }, { hold: 3.6, dart: 0.2 }),
  doubt: M({ browDown: 0.3, browUp1: 0.75, squint: 0.35, press: 0.22, frown: 0.18 }, { chin: 0.15, tilt: -0.65, lean: -0.15, arms: 0.35 }, { hold: 3, dart: 0.3 }),
  awkward: M({ press: 0.45, stretch: 0.28, browIn: 0.4, browOut: 0.3, smile: 0.12 }, { slump: 0.3, tilt: 0.5, chin: -0.15, arms: 0.35 }, { hold: 0.9, dart: 0.95, blink: 2, down: 0.3 }),
};
// How somebody listening takes a line, when the scene does not say
export const HEARS = { calm: 'calm', warm: 'warm', tender: 'tender', amused: 'amused', happy: 'warm', excited: 'curious', proud: 'warm', confident: 'curious', wry: 'amused', contempt: 'cold', cold: 'tense', angry: 'tense', furious: 'afraid', determined: 'determined', tense: 'worried', worried: 'worried', afraid: 'worried', sad: 'tender', tired: 'tender', surprised: 'curious', curious: 'calm', doubt: 'doubt', awkward: 'awkward' };

// Sentences of a line, and the mood of each. Fewer moods than sentences: the last one stays.
export const sentences = (text) => text.split(/(?<=[.?!…])\s+/).filter(Boolean);
export const moodsOf = (text, mood = 'calm') => { const m = mood.split('>'); return sentences(text).map((_, i) => m[Math.min(i, m.length - 1)]); };
export const reaction = (r) => { if (!r) return null; const [who, m] = r.split(':'); return { who, mood: m.replace('!', ''), cut: m.endsWith('!') }; };
