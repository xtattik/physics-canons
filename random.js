/*
  Physics Cannons: random levels for the one-shot challenge, and random battlefields for two players.
  Everything comes from a code number, so the same code always gives the same levels.

  A challenge level starts from a working shot, then obstacles are placed along its path. Numbers
  are rounded to whole metres, so each level is checked again by solving it the way a student would.
*/
(function (root) {
  "use strict";
  const R = typeof module !== "undefined" ? require("./rules.js") : root.Rules, G = R.G, INF = Infinity;
  function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const half = x => Math.round(x * 2) / 2;

  /* The launch velocities that arrive at (x, y) after t seconds. */
  const arrive = (l, t) => ({ vx: l.target.x / t, vy: (l.target.y - l.h + G / 2 * t * t) / t });
  /* The curve through the cannon, the hoop's centre and the target. */
  function through(l, p) {
    const X = l.target.x, Y = l.target.y - l.h, y = p.y - l.h, a = (Y / X - y / p.x) / (X - p.x);
    return { a, b: y / p.x - a * p.x };
  }
  /* Solve a level as a student would: the obstacle that pins the shot down comes first. */
  function byHand(l) {
    const g = l.gates && l.gates[0], roof = l.roofs && l.roofs.find(r => r.hatch), gap = g || roof && roof.hatch;
    if (gap && gap.open) { const mid = (gap.open[0] + gap.open[1]) / 2; return arrive(l, l.target.x / (gap.x / mid)); }
    if (l.hoop) { const q = through(l, l.hoop); return q.a < 0 ? R.fromEquation(q.a, q.b) : null; }
    return arrive(l, l.time);
  }

  const NAMES = ["Find the range", "Up and down", "In the way", "Light it up", "Shield timing", "Half-second window", "Fire and shield", "The lot"];
  const SKY = ["morning", "day", "afternoon", "night", "dusk", "night", "dusk", "night"];

  function attempt(kind, rand) {
    const int = (a, b) => a + Math.floor(rand() * (b - a + 1)), coin = () => rand() < .5;
    const D = int(38, 66), l = { h: 0, target: { x: D, y: 0, w: 4 }, vmax: 30 };
    if (kind === 1) { if (coin()) l.h = int(4, 15); else l.target.y = int(4, 14); }
    if (kind >= 2) { l.h = coin() ? 0 : int(3, 12); l.target.y = coin() ? 0 : int(3, 10); }
    const t = l.time = int(18, 48) / 10, s = arrive(l, t);
    if (Math.hypot(s.vx, s.vy) > 29 || s.vy < 2) return null;
    const y = x => R.heightAt(l, s, x / s.vx), at = f => Math.round(D * f);
    if (kind === 2) {
      if (coin()) { const x = at(.3 + .5 * rand()), top = Math.floor(y(x) - 1.5); if (top < 5) return null; l.walls = [{ x, top }]; }
      else { const apex = R.heightAt(l, s, s.vy / G), ry = Math.ceil(apex + 1.5); if (ry > 16 || ry < l.target.y + 5 || ry < l.h + 3) return null; l.roofs = [{ y: ry, x1: at(.25), x2: D + 10 }]; }
    }
    if (kind === 3 || kind >= 6) { const x = at(kind === 7 ? .18 + .1 * rand() : .25 + .5 * rand()), hy = Math.round(y(x)); if (hy < 5) return null; l.hoop = { x, y: hy, r: 2 }; }
    if (kind === 4 || kind === 6) l.shield = t > 3.2 ? [[0, half(t - .3)]] : t < 2.6 ? [[half(t + .3), INF]] : [[0, half(t) - .5], [half(t) + .5, INF]];
    if (kind === 5 || kind === 7) {
      const x = at(.5 + .22 * rand()), tm = x / s.vx, o = Math.round((tm - .25) * 10) / 10, open = [o, Math.round((o + .5) * 10) / 10];
      const down = tm > s.vy / G + .4, steep = down && Math.abs(s.vy - G * tm) / s.vx > .8;
      if (kind === 5 && steep && coin()) {
        const ry = Math.round(y(x)), x1 = Math.round(x - 11); if (ry < l.target.y + 5 || x1 < 8) return null;
        l.roofs = [{ y: ry, x1, x2: D + 9, hatch: { x, r: 2.5, open } }]; l.walls = [{ x: x1, top: ry }];
      } else { const gy = Math.round(y(x)); if (gy < 5) return null; l.gates = [{ x, y: gy, r: 2, open }]; }
      if (kind === 7) l.shield = [[0, half(t - .3)]];
    }
    // Check it: solve it again from the rounded numbers, and make sure each obstacle matters.
    const hand = byHand(l); if (!hand) return null;
    const v = Math.hypot(hand.vx, hand.vy); if (v > 29.5 || hand.vy < 0) return null;
    const r = R.fire(l, hand); if (r.type !== "hit" || r.apex.y > 34) return null;
    const d = R.describe(hand.vx, hand.vy, l.h), round = R.fromAngle(+d.angle.toFixed(1), +d.v.toFixed(1));
    if (R.fire(l, round).type !== "hit") return null;
    const n = R.solutions(l, 3, 1).length, open = R.solutions({ ...l, walls: null, roofs: null, gates: null, hoop: null, shield: null }, 3, 1).length;
    if (kind >= 2 && n > open * .7) return null;
    l.shot = [hand.vx, hand.vy];
    return l;
  }

  function challenge(code, rounds) {
    const out = [], kinds = rounds === 5 ? [0, 1, 2, 4, 5] : [0, 1, 2, 3, 4, 5, 6, 7];
    kinds.forEach((kind, i) => {
      const rand = rng(code * 131 + kind * 7919); let l = null;
      while (!l) l = attempt(kind, rand); // about 1 try in 10 works
      out.push(Object.assign(l, { i, kind, name: NAMES[kind], label: String(i + 1), ch: "challenge", chapter: { sky: SKY[kind], trail: false } }));
    });
    return out;
  }

  /* One way to work a level out, step by step, with its own numbers. */
  function steps(l) {
    const n = (x, d = 2) => R.num(x, d), D = l.target.x, Y = l.target.y, g = l.gates && l.gates[0], roof = l.roofs && l.roofs.find(r => r.hatch), gap = g && g.open ? g : roof && roof.hatch;
    const s = byHand(l), out = [], drop = `${R.num(Y)} − ${R.num(l.h)}`;
    if (gap) {
      const mid = (gap.open[0] + gap.open[1]) / 2, t = D / s.vx;
      out.push(`Be at the middle of the ${g ? "window" : "hatch"} at ${n(mid)} s: x velocity = ${gap.x} ÷ ${n(mid)} = ${n(s.vx)} m/s.`);
      out.push(`Time to the bale: ${D} ÷ ${n(s.vx)} = ${n(t)} s.`);
      out.push(`y velocity = (${drop} + 4.9 × ${n(t)}²) ÷ ${n(t)} = ${n(s.vy)} m/s.`);
    } else if (l.hoop) {
      const q = through(l, l.hoop), H = l.hoop;
      out.push(`The curve starts at c = ${R.num(l.h)} and goes through the hoop (${H.x}, ${H.y}) and the bale (${D}, ${Y}).`);
      out.push(`Put both points in y = ax² + bx + c and solve them together: a = ${n(q.a, 4)}, b = ${n(q.b, 3)}.`);
      out.push(`x velocity = √(9.8 ÷ (−2a)) = ${n(s.vx)} m/s, and y velocity = b × ${n(s.vx)} = ${n(s.vy)} m/s.`);
    } else {
      out.push(`Choose a time in the air${l.shield ? " when the shield is off" : l.walls || l.roofs ? " that gives the right height of path" : ""}: ${n(l.time, 1)} s works.`);
      out.push(`x velocity = ${D} ÷ ${n(l.time, 1)} = ${n(s.vx)} m/s.`);
      out.push(`y velocity = (${drop} + 4.9 × ${n(l.time, 1)}²) ÷ ${n(l.time, 1)} = ${n(s.vy)} m/s.`);
      if (l.walls) out.push(`Check the wall: at x = ${l.walls[0].x} the ball is ${n(R.heightAt(l, s, l.walls[0].x / s.vx), 1)} m up, above ${l.walls[0].top} m.`);
      if (l.roofs) out.push(`Check the roof: the highest point is ${n(R.heightAt(l, s, Math.max(0, s.vy / G)), 1)} m, below ${l.roofs[0].y} m.`);
    }
    return out;
  }

  /*
    A battlefield for two players. Returns a level for each: distances are measured from that
    player's own cannon towards the other one, and the target is the other cannon.
  */
  function battlefield(code, round) {
    const rand = rng(code * 977 + round * 31), int = (a, b) => a + Math.floor(rand() * (b - a + 1));
    for (;;) {
      const D = int(42, 68), h = [0, 1].map(() => rand() < .3 ? 0 : int(3, 16)), walls = [];
      const count = round === 0 ? 0 : 1 + (rand() < .35 ? 1 : 0);
      for (let i = 0; i < count; i++) walls.push({ x: Math.round(D * (count === 1 ? .3 + .4 * rand() : i ? .58 + .12 * rand() : .3 + .12 * rand())), top: int(6, 20) });
      const side = p => ({ foe: true, base: 3.5, h: h[p], vmax: 32, target: { x: D, y: h[1 - p], w: 4 }, walls: walls.map(w => ({ x: p ? D - w.x : w.x, top: w.top })), chapter: { sky: ["day", "dusk", "afternoon", "night", "morning"][round % 5], trail: false }, name: "Round " + (round + 1) });
      const both = [side(0), side(1)], n = both.map(l => R.solutions(l, 3, 1).length);
      if (Math.min(...n) >= 12 && Math.max(...n) <= 2 * Math.min(...n)) return both; // a fair fight
    }
  }

  const api = { challenge, battlefield, byHand, steps, rng };
  if (typeof module !== "undefined") module.exports = api; else root.Random = api;
})(typeof window !== "undefined" ? window : globalThis);
