// Run with: node --test tests/
const test = require("node:test"), assert = require("node:assert");
const R = require("../rules.js"), { LEVELS } = require("../levels.js");
const near = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} is not near ${b}`);
const shot = l => ({ vx: l.shot[0], vy: l.shot[1] });

test("flat range matches v² sin 2θ ÷ g", () => {
  const l = { h: 0, vmax: 30, target: { x: 500, y: 0, w: 2 } }, r = R.fire(l, R.fromAngle(30, 20));
  assert.equal(r.type, "ground"); near(r.x, 400 * Math.sin(Math.PI / 3) / 9.8, 1e-9); near(r.t, 20 / 9.8, 1e-9);
});
test("the three ways of aiming describe the same shot", () => {
  const s = R.fromAngle(50, 22), d = R.describe(s.vx, s.vy, 7), e = R.fromEquation(d.a, d.b);
  near(e.vx, s.vx, 1e-9); near(e.vy, s.vy, 1e-9); near(d.angle, 50, 1e-9);
  const t = 1.3, x = s.vx * t; near(d.a * x * x + d.b * x + d.c, R.heightAt({ h: 7 }, s, t), 1e-9);
});
for (const l of LEVELS) {
  test(`level ${l.label}: a shot rounded to 1 decimal place wins in every way of aiming`, () => {
    const s = shot(l), d = R.describe(s.vx, s.vy, l.h), r1 = x => +x.toFixed(1);
    const tries = { angle: { angle: r1(d.angle), v: r1(d.v) }, xy: { vx: r1(d.vx), vy: r1(d.vy) }, eq: { a: +d.a.toFixed(4), b: +d.b.toFixed(3), c: l.h } };
    for (const m in tries) { const a = R.readAim(m, tries[m], l); assert.ok(a.ok, a.msg); assert.equal(R.fire(l, a).type, "hit", m); }
  });
  test(`level ${l.label}: whole angles and half m/s leave room to guess`, () => assert.ok(R.solutions(l, 1, 0.5).length >= 8, String(R.solutions(l, 1, 0.5).length)));
}
test("timed shield levels can't be won with every angle that reaches", () => {
  for (const l of LEVELS.filter(l => l.shield)) assert.ok(R.solutions(l).length < R.solutions({ ...l, shield: null }).length);
});
test("shields block early and late shots, but not a correct sum", () => {
  const T = { x: 40, y: 0, w: 4 }, early = { h: 0, target: T, shield: [[0, 4]] }, late = { h: 0, target: T, shield: [[2, Infinity]] };
  const at = t => ({ vx: 40 / t, vy: 4.9 * t });
  assert.equal(R.fire(early, at(3)).type, "shield"); assert.equal(R.fire(early, at(4)).type, "hit");
  assert.equal(R.fire(late, at(3)).type, "shield"); assert.equal(R.fire(late, at(2)).type, "hit");
});
test("windows, hatches, hoops, roofs and walls", () => {
  const T = { x: 50, y: 0, w: 4 }, s = { vx: 17.142857, vy: 14.291667 }, g = o => ({ h: 0, target: T, gates: [{ x: 30, y: 10, r: 2, open: o }] });
  assert.equal(R.fire(g([1.5, 2]), s).type, "hit"); assert.equal(R.fire(g([2, 2.5]), s).type, "shutter");
  assert.equal(R.fire(g([1.5, 2]), R.fromAngle(20, 28)).type, "gate");
  assert.equal(R.fire({ h: 0, target: T, hoop: { x: 30, y: 20, r: 2 } }, s).type, "unlit");
  assert.equal(R.fire({ h: 0, target: T, hoop: { x: 30, y: 10, r: 2 } }, s).type, "hit");
  assert.equal(R.fire({ h: 0, target: T, roofs: [{ y: 5, x1: 5, x2: 60 }] }, s).up, true);
  assert.equal(R.fire({ h: 0, target: T, walls: [{ x: 30, top: 10.2 }] }, s).type, "wall");
  assert.equal(R.fire({ h: 0, target: T, walls: [{ x: 30, top: 9.8 }] }, s).type, "hit");
});
test("shots that can't be fired are explained, not fired", () => {
  const l = { h: 5, vmax: 30 }, no = (m, n, re) => { const a = R.readAim(m, n, l); assert.equal(a.ok, false); assert.match(a.msg, re); };
  no("eq", { a: 0.02, b: 1, c: 5 }, /negative/); no("eq", { a: -0.02, b: 1, c: 0 }, /cannon's height/); no("eq", { a: -0.001, b: 1, c: 5 }, /limit/);
  no("angle", { angle: 45, v: 31 }, /limit/); no("angle", { angle: NaN, v: 3 }, /number/); no("xy", { vx: -3, vy: 9 }, /backwards/);
});
test("worked examples on the formula sheet", () => {
  near(Math.sqrt(9.8 * 50 / Math.sin(Math.PI / 3)), 23.8, .05);
  const hits = (h, x, s, pt) => { near(R.timesAt({ h }, s, 0).at(-1).t * s.vx, x, .15); if (pt) near(R.heightAt({ h }, s, pt[0] / s.vx), pt[1], .01); };
  hits(10, 40, R.fromAngle(45, 17.7)); hits(10, 40, { vx: 16, vy: 8.25 }); hits(10, 40, R.fromEquation(-0.03125, 1));
  hits(0, 50, R.fromEquation(-0.02, 1), [10, 8]); hits(0, 40, { vx: 9.52, vy: 20.58 }); near(Math.atan(20.58 / 9.52) * 180 / Math.PI, 65.2, .05);
});
test("every kind of miss gets a sentence with no broken numbers", () => {
  for (const l of LEVELS) for (let a = -60; a <= 90; a += 3) for (let v = 2; v <= l.vmax; v += 2) {
    const s = R.fromAngle(a, v); if (l.h === 0 && s.vy <= 0) continue;
    const msg = R.explain(l, s, R.fire(l, s)); assert.doesNotMatch(msg, /NaN|undefined|Infinity/); assert.ok(msg.length > 10);
  }
});

const Q = require("../random.js");
test("challenge levels: every code is repeatable and can be solved by hand in all three ways", () => {
  for (let code = 1000; code < 1120; code++) for (const n of code % 2 ? [5] : [8]) {
    const ls = Q.challenge(code, n); assert.equal(ls.length, n);
    if (code < 1010) assert.deepEqual(Q.challenge(code, n), ls);
    for (const l of ls) {
      const s = Q.byHand(l), d = R.describe(s.vx, s.vy, l.h);
      const tries = { angle: { angle: +d.angle.toFixed(1), v: +d.v.toFixed(1) }, xy: { vx: +d.vx.toFixed(2), vy: +d.vy.toFixed(2) }, eq: { a: +d.a.toFixed(4), b: +d.b.toFixed(3), c: l.h } };
      for (const m in tries) { const a = R.readAim(m, tries[m], l); assert.ok(a.ok, a.msg); assert.equal(R.fire(l, a).type, "hit", `${code} level ${l.label} ${m}`); }
      for (const line of Q.steps(l)) assert.doesNotMatch(line, /NaN|undefined|Infinity/);
    }
  }
});
test("battlefields mirror each other and are fair", () => {
  for (let code = 1000; code < 1040; code++) for (let r = 0; r < 5; r++) {
    const [a, b] = Q.battlefield(code, r); assert.equal(a.h, b.target.y); assert.equal(b.h, a.target.y);
    a.walls.forEach((w, i) => { assert.equal(w.x + b.walls[i].x, a.target.x); assert.equal(w.top, b.walls[i].top); });
    const n = [a, b].map(l => R.solutions(l, 3, 1).length); assert.ok(Math.min(...n) >= 12 && Math.max(...n) <= 2 * Math.min(...n));
  }
});
