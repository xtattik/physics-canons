/*
  Physics Cannons: the physics and the level checker. No screen code in here.

  Model: no air resistance, g = 9.8 m/s². The ball is treated as a point that starts at
  the launch point (0, level.h), with heights measured from the ground.
      x = vx t        y = h + vy t - 4.9 t²
  Everything is worked out exactly (no time steps), so hand calculations match the game.

  A level:
    h       height of the launch point (m)
    target  { x, y, w }     centre of the bale's base, height it sits at, bale width
    vmax    fastest launch speed (m/s)
    walls   [{ x, top }]                        standing on the ground
    gates   [{ x, y, r, open:[t1,t2] }]         wall you can't go over, with a gap of y ± r.
                                                No `open` means the gap is always open.
    roofs   [{ y, x1, x2, hatch:{ x, r, open:[t1,t2] } }]   flat roof, hatch is optional
    hoop    { x, y, r }     the ball must go through it to catch fire
    base    two-player only: half the width of the tower the cannon stands on
    foe     two-player only: the target is the other cannon, not a bale
    shield  [[t1,t2], ...]  times (s) when the shield is ON. Infinity is allowed.
*/
(function (root) {
  "use strict";
  const G = 9.8, BALE_H = 2.4, LEDGE = 1.5, EPS = 1e-9;
  const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;

  /* ---- three ways to describe one shot ---- */
  function fromAngle(angle, v) {
    // cos 90° isn't quite zero in floating point
    return { vx: angle === 90 ? 0 : v * Math.cos(rad(angle)), vy: v * Math.sin(rad(angle)) };
  }
  function fromEquation(a, b) {
    const vx = Math.sqrt(G / (-2 * a));
    return { vx, vy: b * vx };
  }
  function describe(vx, vy, h) {
    return {
      vx, vy, v: Math.hypot(vx, vy), angle: deg(Math.atan2(vy, vx)),
      a: vx > EPS ? -G / (2 * vx * vx) : null, b: vx > EPS ? vy / vx : null, c: h
    };
  }

  /* Turn what the player typed into a shot, or explain why it can't be fired. */
  function readAim(mode, n, level) {
    const bad = msg => ({ ok: false, msg });
    const need = { angle: ["angle", "v"], xy: ["vx", "vy"], eq: ["a", "b", "c"] }[mode];
    if (need.some(k => typeof n[k] !== "number" || !isFinite(n[k]))) return bad("Fill in every box with a number first.");
    let s;
    if (mode === "angle") {
      if (n.angle > 90 || n.angle < -80) return bad("Use an angle from −80° to 90°. Zero is flat, 90° is straight up.");
      if (n.v <= 0) return bad("The launch speed must be more than zero.");
      s = fromAngle(n.angle, n.v);
    } else if (mode === "xy") {
      if (n.vx < 0) return bad("A negative x velocity fires backwards. The target is to the right.");
      if (n.vx === 0 && n.vy === 0) return bad("With no velocity, the ball just sits there.");
      s = { vx: n.vx, vy: n.vy };
    } else {
      if (Math.abs(n.c - level.h) > 0.0501) return bad(`At x = 0 your curve is at height ${num(n.c)} m, but the cannon is at ${num(level.h)} m. Make c match the cannon's height.`);
      if (n.a === 0) return bad("With a = 0 the path is a straight line. Gravity always bends it down, so a must be negative.");
      if (n.a > 0) return bad("A positive a makes a smile shape. Gravity bends the path down, so a must be negative.");
      s = fromEquation(n.a, n.b);
    }
    const v = Math.hypot(s.vx, s.vy);
    if (v > level.vmax + 0.0501) {
      return bad(`That needs a launch speed of ${num(v, 1)} m/s. This cannon's limit is ${num(level.vmax)} m/s.` +
        (mode === "eq" ? " A curve that is very flat, or very steep, needs more speed." : ""));
    }
    if (level.base && s.vy < 0) return bad("In a battle, the cannon can't tip below flat.");
    if (level.h === 0 && s.vy <= 0) return bad("The cannon is on the ground, so aim above flat.");
    return { ok: true, vx: s.vx, vy: s.vy, v };
  }

  function num(x, dp) {
    const s = dp === undefined ? String(Math.round(x * 100) / 100) : x.toFixed(dp);
    return s.replace("-", "−");
  }

  const heightAt = (level, s, t) => level.h + s.vy * t - G / 2 * t * t;
  /* Times when the ball is at height y: [going up, coming down]. Only times after launch. */
  function timesAt(level, s, y) {
    const disc = s.vy * s.vy + 2 * G * (level.h - y);
    if (disc < 0) return [];
    const q = Math.sqrt(disc);
    return [{ t: (s.vy - q) / G, up: true }, { t: (s.vy + q) / G, up: false }].filter(o => o.t > 1e-7);
  }
  const shieldOn = (level, t) => (level.shield || []).some(([a, b]) => t >= a - EPS && t < b - EPS);
  const isOpen = (gap, t) => !gap.open || (t >= gap.open[0] - EPS && t <= gap.open[1] + EPS);

  /*
    Follow a shot to the end. Returns
      { type, t, x, y, lit, hoop, passes, apex }
    type: hit | unlit | shield | wall | gate | shutter | roof | hatch | ledge | platform | ground | cannon
  */
  function fire(level, s) {
    const T = level.target, L = T.x - T.w / 2, R = T.x + T.w / 2, ev = [];
    const at = (t, type, extra) => ev.push(Object.assign({ t, x: s.vx * t, y: heightAt(level, s, t), type }, extra));
    const crossX = x => s.vx > EPS ? x / s.vx : null;

    for (const w of level.walls || []) {
      const t = crossX(w.x); if (t === null) continue;
      const y = heightAt(level, s, t);
      if (y >= 0 && y < w.top) at(t, "wall", { item: w });
    }
    for (const g of level.gates || []) {
      const t = crossX(g.x); if (t === null) continue;
      const y = heightAt(level, s, t);
      if (y < 0) continue;
      if (Math.abs(y - g.y) > g.r + EPS) at(t, "gate", { item: g });
      else if (!isOpen(g, t)) at(t, "shutter", { item: g });
      else at(t, "through", { item: g });
    }
    for (const r of level.roofs || []) {
      for (const c of timesAt(level, s, r.y)) {
        const x = s.vx * c.t;
        if (x < r.x1 || x > r.x2) continue;
        if (r.hatch && Math.abs(x - r.hatch.x) <= r.hatch.r + EPS) at(c.t, isOpen(r.hatch, c.t) ? "through" : "hatch", { item: r });
        else at(c.t, "roof", { item: r, up: c.up });
      }
    }
    if (level.hoop) {
      const t = crossX(level.hoop.x);
      if (t !== null) {
        const y = heightAt(level, s, t);
        at(t, "hoop", { ok: Math.abs(y - level.hoop.y) <= level.hoop.r + EPS, gap: y - level.hoop.y });
      }
    }
    // The bale: in through its left side or its top.
    const tl = crossX(L);
    if (tl !== null) {
      const y = heightAt(level, s, tl);
      if (y >= T.y - EPS && y <= T.y + BALE_H) at(tl, "bale");
      else if (T.y > 0) {
        const te = crossX(L - LEDGE), ye = heightAt(level, s, te);
        if (ye < T.y && ye >= 0) at(te, "ledge");
      }
    }
    for (const c of timesAt(level, s, T.y + BALE_H)) {
      const x = s.vx * c.t;
      if (!c.up && x >= L && x <= R) at(c.t, "bale");
    }
    if (T.y > 0) for (const c of timesAt(level, s, T.y)) {
      const x = s.vx * c.t;
      if (!c.up && ((x >= L - LEDGE && x < L) || (x > R && x <= R + LEDGE))) at(c.t, "platform");
    }
    if (s.vx <= EPS) at(Math.max(2 * s.vy / G, 0.01), "cannon");
    else if (level.base) for (const c of timesAt(level, s, level.h)) if (!c.up && s.vx * c.t < level.base) at(c.t, "cannon");
    for (const c of timesAt(level, s, 0)) if (!c.up) at(c.t, "ground");

    ev.sort((a, b) => a.t - b.t);
    let lit = false, hoop = null; const passes = [];
    for (const e of ev) {
      if (e.type === "hoop") { hoop = e; if (e.ok) lit = true; continue; }
      if (e.type === "through") { passes.push(e); continue; }
      if (e.type === "bale") {
        // Time is judged kindly: blocked only if the shield is on when the ball touches the
        // bale AND when it would reach the centre, so a correct sum is never turned away.
        const down = timesAt(level, s, T.y).filter(c => !c.up)[0];
        const tc = Math.max(e.t, Math.min(T.x / s.vx, down ? down.t : Infinity));
        e.type = shieldOn(level, e.t) && shieldOn(level, tc) ? "shield" : level.hoop && !lit ? "unlit" : "hit";
      }
      const tApex = Math.max(0, Math.min(e.t, s.vy / G));
      return Object.assign(e, { lit, hoop, passes, apex: { t: tApex, x: s.vx * tApex, y: heightAt(level, s, tApex) } });
    }
    throw new Error("shot never landed");
  }

  /* Where the shot crosses the target's height on the way down (for "3.2 m short"). */
  function missBy(level, s) {
    const c = timesAt(level, s, level.target.y).filter(o => !o.up)[0];
    return c ? s.vx * c.t - level.target.x : null;
  }

  /* What happened, in words, with something useful for the next shot. */
  function explain(level, s, r) {
    const T = level.target, t = num(r.t, 2), m = x => num(Math.abs(x), 1) + " m";
    const side = d => d < 0 ? "short" : "too far";
    switch (r.type) {
      case "hit": return `Direct hit after ${t} s!`;
      case "unlit": return r.hoop
        ? `You hit the bale, but the ball wasn't alight. It passed ${m(r.hoop.gap)} ${r.hoop.gap > 0 ? "above" : "below"} the centre of the hoop.`
        : "You hit the bale, but the ball wasn't alight. Send it through the flaming hoop first.";
      case "shield": {
        const on = level.shield.find(([a, b]) => r.t >= a - EPS && r.t < b);
        return on[0] <= 0
          ? `Good aim, but too early. The ball arrived at ${t} s and the shield stays on until ${num(on[1])} s. A higher shot takes longer.`
          : `Good aim, but too late. The ball arrived at ${t} s and the shield came on at ${num(on[0])} s. A lower, faster shot takes less time.`;
      }
      case "wall": return `Hit the wall ${m(r.item.top - r.y)} below its top.`;
      case "gate": return `Hit the wall ${m(r.y - r.item.y)} ${r.y > r.item.y ? "above" : "below"} the centre of the ${r.item.open ? "window" : "gap"}, at ${t} s.`;
      case "shutter": return `Right height, but the window was shut. You got there at ${t} s. It opens at ${num(r.item.open[0])} s and shuts at ${num(r.item.open[1])} s.`;
      case "roof": {
        if (r.up) return `Hit the roof from below. The path needs to stay under ${num(r.item.y)} m there.`;
        if (r.item.hatch) { const d = r.x - r.item.hatch.x; return `Landed on the roof ${m(d)} ${d < 0 ? "before" : "past"} the centre of the hatch, at ${t} s.`; }
        return "Landed on top of the roof. Try a lower path that goes underneath.";
      }
      case "hatch": return `Right spot, but the hatch was shut. You got there at ${t} s. It opens at ${num(r.item.hatch.open[0])} s and shuts at ${num(r.item.hatch.open[1])} s.`;
      case "ledge": return `Hit the side of the ${level.foe ? "other" : "target's"} tower, ${m(T.y - r.y)} below the top.`;
      case "platform": return `So close! It landed on the tower, ${m(r.x - T.x)} ${r.x < T.x ? "short of" : "past"} the ${level.foe ? "other cannon" : "bale's centre"}.`;
      case "cannon": return s.vx > EPS ? "It came back down on your own tower. It needs more sideways velocity." : "Straight up, and straight back down on the cannon. It needs some sideways velocity.";
      default: {
        const d = missBy(level, s);
        if (d === null) return `Never got as high as the target. It landed ${num(r.x, 1)} m away after ${t} s.`;
        return T.y > 0 ? `${m(d)} ${side(d)} when it came down to the ${level.foe ? "other cannon" : "target"}'s height.` : `Landed ${m(d)} ${side(d)}, after ${t} s.`;
      }
    }
  }

  const stars = shots => shots <= 1 ? 3 : shots <= 3 ? 2 : 1;

  /* Every working shot on a grid of angles and speeds. Used by the tests. */
  function solutions(level, dA = 1, dV = 0.25) {
    const out = [];
    for (let a = level.base ? 0 : -45; a < 90; a += dA) for (let v = dV; v <= level.vmax + EPS; v += dV) {
      const s = fromAngle(a, v);
      if (level.h === 0 && s.vy <= 0) continue;
      if (fire(level, s).type === "hit") out.push({ angle: a, v });
    }
    return out;
  }

  const api = { G, BALE_H, LEDGE, fromAngle, fromEquation, describe, readAim, heightAt, timesAt, shieldOn, isOpen, fire, missBy, explain, stars, solutions, num };
  if (typeof module !== "undefined") module.exports = api; else root.Rules = api;
})(typeof window !== "undefined" ? window : globalThis);
