// Turns one finished race into progress that is kept: credits, driver level, badges and prize cars. Changes `save`, draws nothing.
import { BADGES, STAR, rankOf } from '../data/goals.js';
import { PHASE_SIZE, phaseOf, phaseAt } from '../data/phases.js';
import { goalsAt } from '../data/story.js';
import { CARS } from '../data/cars.js';

export const starsOf = (save) => Object.values(save.badges).reduce((a, n) => a + n, 0);

// Adds what was done in a race to the career totals, and hands out any badge stars that earns. Also used when a race is
// left early: what you did still counts, but then no objectives are paid.
export function bank(save, race, won = false, finished = false) {
  const T = race.run.totals(), C = save.career, news = []; let cash = 0, xp = 0; if (!finished) T.goals = 0;
  for (const [k, v] of Object.entries(T)) { const b = BADGES.find((x) => x.id === k); C[k] = b?.best ? Math.max(C[k] || 0, v) : (C[k] || 0) + v; } if (won) C.wins = (C.wins || 0) + 1; if (finished) C.races = (C.races || 0) + 1;
  for (const b of BADGES) { let have = save.badges[b.id] || 0; while (have < 3 && (C[b.id] || 0) >= b.at[have]) { cash += STAR.cash[have]; xp += STAR.xp[have]; have++; save.badges[b.id] = have; news.push({ type: 'badge', id: b.id, name: b.name, star: have, n: b.at[have - 1], cash: STAR.cash[have - 1] }); } }
  const stars = starsOf(save); for (const c of CARS) if (c.stars && stars >= c.stars && !save.cars.includes(c.id)) { save.cars.push(c.id); news.push({ type: 'car', name: c.name, id: c.id }); }
  save.xp += xp; save.money += cash; return { cash, xp, news };
}
// Badge stars reached during the race, before it is over
export function reached(save, race) {
  const T = race.run.totals(), out = []; for (const b of BADGES) { if (!(b.id in T) || b.id === 'goals') continue; const v = b.best ? Math.max(save.career[b.id] || 0, T[b.id]) : (save.career[b.id] || 0) + T[b.id]; for (let k = save.badges[b.id] || 0; k < 3 && v >= b.at[k]; k++) out.push({ key: `${b.id}${k}`, name: b.name, n: b.at[k], text: b.text, cash: STAR.cash[k] }); } return out;
}

// race: a finished Race. setup: { level, challenge }. won: whether it counted. Returns what to tell the player.
export function settle(save, race, setup, won) {
  const busted = race.busted; let cash = 0, xp = busted ? 10 : won ? 100 : 40; const before = rankOf(save.xp).level;
  // Objectives pay in full once in the story, and a third when repeated
  const key = setup.level != null ? `s${setup.level}` : setup.challenge ? `c${setup.challenge.id}` : null, had = (key && save.goals[key]) || 0; let mask = had; const goals = race.run.goals.map((g, i) => { const old = !!(had & (1 << i)); if (g.done) { const k = old ? 1 / 3 : 1; const c = Math.round((g.cash * k) / 10) * 10; cash += c; xp += Math.round(g.xp * k); mask |= 1 << i; return { ...g, paid: c, old }; } return { ...g, paid: 0, old }; }); if (key) save.goals[key] = mask;
  xp += race.run.cleanGates * 4;
  const B = bank(save, race, won, true), news = B.news; save.xp += xp; save.money += cash; cash += B.cash; xp += B.xp; const now = rankOf(save.xp); if (now.level > before) news.push({ type: 'level', name: now.name, level: now.level });
  return { cash, xp, goals, news, rank: now };
}
export const storyStars = (save, i) => goalsAt(i).reduce((a, _, k) => a + ((save.goals[`s${i}`] >> k) & 1), 0);

// The prize for every phase finished and not yet paid. Saves from before there were phases are paid the next time they win.
export function settlePhases(save) {
  const out = []; for (; save.phases < phaseOf(save.level); save.phases++) {
    const n = save.phases, P = phaseAt(n).prize; save.money += P.money; save.xp += P.xp; const car = CARS.find((c) => c.id === P.car); if (car && !save.cars.includes(car.id)) save.cars.push(car.id); out.push(n);
  } return out;
}
// How a phase went: races won and objectives done, out of how many
export function phaseScore(save, n) { let won = 0, stars = 0; for (let i = n * PHASE_SIZE; i < (n + 1) * PHASE_SIZE; i++) { won += i < save.level; stars += storyStars(save, i); } return { won, of: PHASE_SIZE, stars, ofStars: PHASE_SIZE * 3 }; }
