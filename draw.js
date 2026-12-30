/* Physics Cannons: drawing the scene on a canvas. All positions are in metres, turned into pixels by `view`. */
(function (root) {
  "use strict";
  const R = root.Rules, TAU = Math.PI * 2;
  const SKIES = {
    morning: { top: "#8ec9e8", low: "#fff0cf", hill: ["#a9c6b4", "#7fa588"], grass: "#7fa650", soil: "#5b4632", ink: "#14213d", halo: "rgba(255,255,255,.85)" },
    day: { top: "#4aa3df", low: "#d9f0fb", hill: ["#9dc0b0", "#6f9c7c"], grass: "#86a944", soil: "#5b4632", ink: "#14213d", halo: "rgba(255,255,255,.85)" },
    afternoon: { top: "#5b9fd0", low: "#ffe2a8", hill: ["#c0b488", "#8f9660"], grass: "#a59b45", soil: "#5a422d", ink: "#14213d", halo: "rgba(255,255,255,.85)" },
    dusk: { top: "#3b3568", low: "#f39a6b", hill: ["#7a5272", "#4f3b5c"], grass: "#5d6440", soil: "#3a2c2a", ink: "#ffffff", halo: "rgba(20,16,40,.7)" },
    night: { top: "#0b1130", low: "#31406f", hill: ["#222c55", "#182044"], grass: "#33482f", soil: "#231c1f", ink: "#ffffff", halo: "rgba(8,12,34,.75)" }
  };

  function makeView(level, W, H, measure) {
    const T = level.target, rows = measure ? featureList(level).length : 0, ground = 32 + rows * 18;
    if (level.foe) { // two players: player 2 looks from the right, so x runs the other way
      const top = Math.max(level.h, T.y, ...level.walls.map(w => w.top)), high = Math.max(27, top + 11), wide = T.x + 14;
      const k = Math.min(W / wide, (H - ground - 8) / high), dir = level.dir, oy = H - ground, ox = W / 2 - dir * T.x * k / 2;
      return { W, H, k, ox, oy, dir, X: x => ox + dir * x * k, Y: y => oy - y * k, xRight: (dir > 0 ? W - ox : ox) / k, yTop: oy / k };
    }
    const s = { vx: level.shot[0], vy: level.shot[1] };
    let yMax = R.fire(level, s).apex.y, xMax = T.x + T.w / 2 + 9;
    yMax = Math.max(yMax, T.y + 9, level.h + 7);
    for (const w of level.walls || []) yMax = Math.max(yMax, w.top + 3);
    for (const r of level.roofs || []) { yMax = Math.max(yMax, r.y + 4); xMax = Math.max(xMax, r.x2 + 3); }
    for (const g of level.gates || []) yMax = Math.max(yMax, g.y + g.r + 6);
    if (level.hoop) yMax = Math.max(yMax, level.hoop.y + level.hoop.r + 5);
    yMax += 3;
    const xMin = -7, k = Math.min(W / (xMax - xMin), (H - ground - 8) / yMax);
    const ox = (W - k * (xMax - xMin)) / 2 - xMin * k, oy = H - ground;
    return { W, H, k, ox, oy, dir: 1, X: x => ox + x * k, Y: y => oy - y * k, xRight: (W - ox) / k, yTop: oy / k };
  }

  /* Everything that has a distance worth measuring, nearest first. */
  function featureList(level) {
    const f = [];
    for (const w of level.walls || []) f.push({ x: w.x, name: "wall" });
    for (const g of level.gates || []) f.push({ x: g.x, name: g.open ? "window" : "gap" });
    for (const r of level.roofs || []) {
      if (r.hatch) f.push({ x: r.hatch.x, name: "hatch" });
      else f.push({ x: r.x1, name: "start of roof" });
    }
    if (level.hoop) f.push({ x: level.hoop.x, name: "hoop" });
    f.push({ x: level.target.x, name: level.foe ? "other cannon" : "bale" });
    return f.sort((a, b) => a.x - b.x);
  }

  const seeded = n => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

  function background(c, v, sky) {
    const S = SKIES[sky], g = c.createLinearGradient(0, 0, 0, v.oy);
    g.addColorStop(0, S.top); g.addColorStop(1, S.low);
    c.fillStyle = g; c.fillRect(0, 0, v.W, v.oy + 2);
    if (sky === "night") for (let i = 0; i < 90; i++) {
      c.fillStyle = `rgba(255,255,255,${0.25 + 0.6 * seeded(i + 7)})`;
      const r = 0.6 + seeded(i + 40); c.beginPath(); c.arc(seeded(i) * v.W, seeded(i + 200) * v.oy * 0.75, r, 0, TAU); c.fill();
    }
    const sx = v.W * (sky === "dusk" ? 0.6 : 0.86), sy = sky === "dusk" ? v.oy - 60 : v.oy * 0.2;
    c.fillStyle = sky === "night" ? "#f4f1dc" : sky === "dusk" ? "#ffd9a0" : "#fff6c9";
    c.beginPath(); c.arc(sx, sy, sky === "night" ? 20 : 30, 0, TAU); c.fill();
    if (sky === "night") { c.fillStyle = "#101839"; c.beginPath(); c.arc(sx + 9, sy - 5, 17, 0, TAU); c.fill(); }
    if (sky === "day" || sky === "morning" || sky === "afternoon") for (let i = 0; i < 5; i++) {
      const x = seeded(i + 3) * v.W, y = 20 + seeded(i + 60) * v.oy * 0.35, w = 34 + seeded(i + 90) * 40;
      c.fillStyle = "rgba(255,255,255,.55)"; c.beginPath();
      c.ellipse(x, y, w, w * 0.2, 0, 0, TAU); c.ellipse(x - w * 0.25, y - w * 0.13, w * 0.42, w * 0.22, 0, 0, TAU); c.ellipse(x + w * 0.22, y - w * 0.1, w * 0.36, w * 0.18, 0, 0, TAU); c.fill();
    }
    [0, 1].forEach(j => {
      const base = v.oy, amp = j ? 26 : 48, lift = j ? 22 : 46;
      c.fillStyle = S.hill[j]; c.beginPath(); c.moveTo(0, base + 2);
      const y = x => base - lift - amp * (0.5 + 0.5 * Math.sin(x / (j ? 170 : 260) + j * 2)) * (0.7 + 0.3 * Math.sin(x / 90 + j));
      for (let x = 0; x <= v.W + 12; x += 12) c.lineTo(x, y(x));
      c.lineTo(v.W, base + 2); c.fill();
      if (j) for (let i = 0; i < 16; i++) { // gum trees along the nearer ridge
        const x = (i + seeded(i + 500)) * v.W / 16, h = 14 + 14 * seeded(i + 300), y0 = y(x) + 3;
        c.strokeStyle = S.hill[1]; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y0); c.lineTo(x + 2, y0 - h); c.moveTo(x + 1, y0 - h * .5); c.lineTo(x - 5, y0 - h * .85); c.stroke();
        c.beginPath(); c.ellipse(x + 3, y0 - h, 9, 5, 0, 0, TAU); c.ellipse(x - 6, y0 - h * .88, 6, 4, 0, 0, TAU); c.fill();
      }
    });
    c.fillStyle = S.soil; c.fillRect(0, v.oy, v.W, v.H - v.oy);
    c.fillStyle = S.grass; c.fillRect(0, v.oy, v.W, 7);
    // ruler
    c.font = "600 12px system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "top"; c.fillStyle = "#fff"; c.strokeStyle = "#fff";
    const step = v.k * 5 < 26 ? 20 : 10;
    for (let x = 0; x <= v.xRight; x += 5) {
      const big = x % step === 0; c.lineWidth = big ? 2 : 1; c.globalAlpha = big ? 1 : 0.6;
      c.beginPath(); c.moveTo(v.X(x), v.oy); c.lineTo(v.X(x), v.oy + (big ? 11 : 7)); c.stroke();
      if (big && v.X(x) < v.W - 14 && v.X(x) > 14) c.fillText(x === 0 ? "0" : x + " m", v.X(x), v.oy + 13);
    }
    c.globalAlpha = 1;
  }

  function brick(c, x, y, w, h, tone) {
    if (h <= 0) return;
    c.fillStyle = tone || "#8d8478"; c.fillRect(x, y, w, h);
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
    c.strokeStyle = "rgba(0,0,0,.22)"; c.lineWidth = 1; c.beginPath();
    const bh = 10, bw = 20;
    for (let r = 0, yy = y + h; yy > y - bh; r++, yy -= bh) {
      c.moveTo(x, yy + .5); c.lineTo(x + w, yy + .5);
      for (let xx = x + (r % 2 ? bw / 2 : 0); xx < x + w; xx += bw) { c.moveTo(xx + .5, yy); c.lineTo(xx + .5, yy - bh); }
    }
    c.stroke(); c.fillStyle = "rgba(255,255,255,.16)"; c.fillRect(x, y, 3, h); c.fillRect(x, y, w, 3); c.restore();
  }

  function label(c, text, x, y, S, o = {}) {
    c.font = `${o.bold === false ? 600 : 700} ${o.size || 13}px system-ui, sans-serif`; c.textAlign = "left"; c.textBaseline = "middle";
    const w = c.measureText(text).width + 14, h = (o.size || 13) + 9, W = c.canvas.clientWidth || 1e4;
    let lx = o.align === "left" ? x : o.align === "right" ? x - w : x - w / 2; lx = Math.max(4, Math.min(W - w - 4, lx));
    const ly = Math.max(h / 2 + 3, y);
    c.fillStyle = o.fill || S.halo; c.beginPath(); c.roundRect(lx, ly - h / 2, w, h, 6); c.fill();
    c.fillStyle = o.ink || S.ink; c.fillText(text, lx + 7, ly + .5);
  }

  function arrow(c, x1, y1, x2, y2, col, w = 3) {
    const a = Math.atan2(y2 - y1, x2 - x1), len = Math.hypot(x2 - x1, y2 - y1); if (len < 3) return;
    const hd = Math.min(11, len * 0.6);
    c.strokeStyle = col; c.fillStyle = col; c.lineWidth = w; c.lineCap = "butt";
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2 - hd * .7 * Math.cos(a), y2 - hd * .7 * Math.sin(a)); c.stroke();
    c.beginPath(); c.moveTo(x2, y2); c.lineTo(x2 - hd * Math.cos(a - .42), y2 - hd * Math.sin(a - .42)); c.lineTo(x2 - hd * Math.cos(a + .42), y2 - hd * Math.sin(a + .42)); c.fill();
  }

  function flame(c, x, y, s, clock, seed) {
    for (let i = 0; i < 3; i++) {
      const f = 1 - i * .3, wob = Math.sin(clock * 9 + seed * 3 + i) * s * .18, h = s * f * (1.5 + .3 * Math.sin(clock * 13 + seed * 5 + i * 2));
      c.fillStyle = ["#e4572e", "#ffa62b", "#fff0a8"][i]; c.beginPath(); c.moveTo(x - s * f * .55, y);
      c.quadraticCurveTo(x - s * f * .5, y - h * .5, x + wob, y - h); c.quadraticCurveTo(x + s * f * .5, y - h * .5, x + s * f * .55, y);
      c.arc(x, y, s * f * .55, 0, Math.PI); c.fill();
    }
  }

  const span = (a, b) => b === Infinity ? `after ${R.num(a)} s` : a <= 0 ? `until ${R.num(b)} s` : `${R.num(a)} s to ${R.num(b)} s`;
  function shieldText(level) {
    const s = level.shield;
    if (s.length === 1) return s[0][0] <= 0 ? `Shield on for the first ${R.num(s[0][1])} s` : `Shield comes on at ${R.num(s[0][0])} s`;
    return `Shield only off from ${R.num(s[0][1])} s to ${R.num(s[1][0])} s`;
  }

  /* st: { level, view, t (flight clock, 0 before firing), clock (seconds for flicker), shot, aim:{vx,vy}, mode,
           flight:{s,result}, old:{s,result}, marks:[{x,y,n}], measure, trail, vectors, burning, parts, bg } */
  function scene(c, st) {
    const { level: L, view: v } = st, S = SKIES[L.chapter.sky], T = L.target, { X, Y, k } = v;
    const t = st.t || 0;
    c.drawImage(st.bg, 0, 0, v.W, v.H);

    // cannon tower
    if (L.h > 0) brick(c, L.base ? X(0) - L.base * k : X(-6), Y(L.h), (L.base ? 2 * L.base : 6) * k, L.h * k);
    // bale tower
    if (T.y > 0) brick(c, X(T.x) - (T.w / 2 + R.LEDGE) * k, Y(T.y), (T.w + 2 * R.LEDGE) * k, T.y * k);
    // walls, gates and roofs. The line that counts is down the middle of each one.
    const th = Math.max(7, .6 * k);
    for (const w of L.walls || []) brick(c, X(w.x) - th / 2, Y(w.top), th, w.top * k, "#a4705a");
    for (const g of L.gates || []) {
      brick(c, X(g.x) - th / 2, -4, th, Y(g.y + g.r) + 4, "#a4705a");
      brick(c, X(g.x) - th / 2, Y(g.y - g.r), th, (g.y - g.r) * k, "#a4705a");
      const open = R.isOpen(g, t);
      if (g.open) {
        c.fillStyle = open ? "rgba(123,224,154,.35)" : "#5d2130"; c.fillRect(X(g.x) - th / 2, Y(g.y + g.r), th, 2 * g.r * k);
        if (!open) { c.strokeStyle = "#ffb3c0"; c.lineWidth = 2; c.beginPath(); for (let i = 1; i < 5; i++) { const y = Y(g.y + g.r) + i * 2 * g.r * k / 5; c.moveTo(X(g.x) - th / 2, y); c.lineTo(X(g.x) + th / 2, y); } c.stroke(); }
      }
      c.fillStyle = open ? "#7be09a" : "#ff6b81"; for (const y of [g.y + g.r, g.y - g.r]) c.fillRect(X(g.x) - th / 2 - 4, Y(y) - 2, th + 8, 4);
    }
    for (const r of L.roofs || []) {
      const y = Y(r.y) - th / 2, seg = (a, b) => brick(c, X(a), y, (b - a) * k, th, "#6f5648");
      c.fillStyle = "rgba(60,45,40,.55)"; for (const px of [r.x1 + .5, r.x2 - .5]) c.fillRect(X(px) - 3, Y(r.y), 6, r.y * k);
      if (r.hatch) {
        const h = r.hatch, open = R.isOpen(h, t); seg(r.x1, h.x - h.r); seg(h.x + h.r, r.x2);
        c.fillStyle = open ? "rgba(123,224,154,.35)" : "#5d2130"; c.fillRect(X(h.x - h.r), y, 2 * h.r * k, th);
        c.fillStyle = open ? "#7be09a" : "#ff6b81"; for (const x of [h.x - h.r, h.x + h.r]) c.fillRect(X(x) - 2, y - 4, 4, th + 8);
      } else seg(r.x1, r.x2);
    }

    // bale, or the other player's cannon
    const bx = X(T.x) - T.w * k / 2, bw = T.w * k, bh = R.BALE_H * k, by = Y(T.y) - bh;
    if (L.foe) cannon(c, { x: X(T.x), y: Y(T.y), k, dir: -v.dir, aim: st.foeAim, kick: 0, col: st.foeCol }, S); else {
    c.fillStyle = st.burning ? "#6b4a22" : "#e2b84a"; c.beginPath(); c.roundRect(bx, by, bw, bh, 5); c.fill();
    c.strokeStyle = "rgba(110,75,15,.5)"; c.lineWidth = 1; c.beginPath();
    for (let i = 0; i < 16; i++) { const x = bx + 4 + seeded(i) * (bw - 12), y = by + 4 + seeded(i + 30) * (bh - 7); c.moveTo(x, y); c.lineTo(x + 6, y + (seeded(i + 9) - .5) * 5); } c.stroke();
    c.strokeStyle = "#b5382a"; c.lineWidth = 2; c.beginPath(); for (const f of [.28, .72]) { c.moveTo(bx + bw * f, by); c.lineTo(bx + bw * f, by + bh); } c.stroke();
    }
    if (st.burning) for (let i = 0; i < 5; i++) flame(c, bx + bw * (i + .5) / 5, by + bh * (.35 + .3 * seeded(i)), Math.max(8, k * .9), st.clock, i);
    // the exact point to aim for
    c.fillStyle = "#fff"; c.strokeStyle = "#b5382a"; c.lineWidth = 2; c.beginPath(); c.arc(X(T.x), Y(T.y), 4.5, 0, TAU); c.fill(); c.stroke();

    if (L.shield && !st.burning) {
      const on = R.shieldOn(L, t), rr = Math.max(T.w * .75, 3) * k;
      c.save(); c.beginPath(); c.rect(0, 0, v.W, Y(T.y)); c.clip(); c.beginPath(); c.arc(X(T.x), Y(T.y), rr, 0, TAU);
      if (on) { c.fillStyle = "rgba(94,210,255,.32)"; c.fill(); c.strokeStyle = "#7fe3ff"; c.lineWidth = 3 + Math.sin(st.clock * 6); c.stroke(); }
      else { c.setLineDash([4, 6]); c.strokeStyle = S.ink; c.globalAlpha = .55; c.lineWidth = 1.5; c.stroke(); }
      c.restore();
    }

    // path of the last shot, marks and the live path
    const path = (s, r, upto) => { c.beginPath(); for (let i = 0; i <= 70; i++) { const tt = upto * i / 70; c.lineTo(X(s.vx * tt), Y(R.heightAt(L, s, tt))); } };
    if (st.old && st.trail) { path(st.old.s, st.old.result, st.old.result.t); c.setLineDash([2, 7]); c.lineCap = "round"; c.strokeStyle = S.ink; c.globalAlpha = .75; c.lineWidth = 3; c.stroke(); c.setLineDash([]); c.globalAlpha = 1; c.lineCap = "butt"; }
    if (st.answer) { path(st.answer.s, st.answer.result, st.answer.result.t); c.setLineDash([9, 6]); c.strokeStyle = "#0b1130"; c.lineWidth = 6; c.stroke(); c.strokeStyle = "#7be09a"; c.lineWidth = 3.5; c.stroke(); c.setLineDash([]); }
    for (const m of st.marks || []) if (X(m.x) < v.W && Y(m.y) > 0) {
      c.strokeStyle = "#fff"; c.lineWidth = 5; const d = 5, xs = () => { c.beginPath(); c.moveTo(X(m.x) - d, Y(m.y) - d); c.lineTo(X(m.x) + d, Y(m.y) + d); c.moveTo(X(m.x) + d, Y(m.y) - d); c.lineTo(X(m.x) - d, Y(m.y) + d); c.stroke(); }; xs(); c.strokeStyle = "#c1121f"; c.lineWidth = 2.5; xs();
    }

    // hoop, back half
    const H = L.hoop, lit = st.flight && H && st.flight.result.lit && t >= H.x / st.flight.s.vx;
    const ring = (from, to) => { c.strokeStyle = "#3c3f4a"; c.lineWidth = Math.max(4, .28 * k); c.beginPath(); c.ellipse(X(H.x), Y(H.y), H.r * k * .32, H.r * k, 0, from, to); c.stroke(); };
    if (H) {
      c.strokeStyle = "#3c3f4a"; c.lineWidth = 4; c.beginPath(); c.moveTo(X(H.x), Y(H.y - H.r)); c.lineTo(X(H.x), Y(0)); c.stroke();
      ring(Math.PI / 2, Math.PI * 1.5);
    }

    // ball
    if (st.flight && !st.done) {
      const s = st.flight.s, x = X(s.vx * t), y = Y(R.heightAt(L, s, t)), rad = Math.max(5, .38 * k);
      path(s, st.flight.result, t); c.strokeStyle = lit ? "#ffa62b" : S.ink; c.globalAlpha = .55; c.lineWidth = 2.5; c.stroke(); c.globalAlpha = 1;
      if (y > -rad) {
        if (lit) flame(c, x, y, rad * 2.1, st.clock, 1);
        c.fillStyle = "#1b1e27"; c.beginPath(); c.arc(x, y, rad, 0, TAU); c.fill(); c.strokeStyle = "rgba(255,255,255,.75)"; c.lineWidth = 1.2; c.stroke();
        c.fillStyle = "rgba(255,255,255,.5)"; c.beginPath(); c.arc(x - rad * .35, y - rad * .35, rad * .25, 0, TAU); c.fill();
      } else {
        arrow(c, x, 34, x, 10, "#ffb703", 4);
        label(c, R.num(R.heightAt(L, s, t), 1) + " m up", x, 46, S);
      }
      if (st.vectors && y > -rad) {
        const f = 3.2, vy = s.vy - R.G * t; arrow(c, x, y, x + v.dir * s.vx * f, y, "#1c7ed6"); arrow(c, x, y, x, y - vy * f, "#e8590c");
      }
    }
    if (H) { ring(-Math.PI / 2, Math.PI / 2); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; flame(c, X(H.x) + Math.cos(a) * H.r * k * .32, Y(H.y) + Math.sin(a) * H.r * k, Math.max(4, .42 * k), st.clock, i); } }

    cannon(c, { x: X(0), y: Y(L.h), k, dir: v.dir, aim: st.aim, kick: st.kick || 0, mode: st.flight || st.done ? null : st.mode, col: st.myCol }, S);

    // things being measured, and rules that depend on time
    const pill = { fill: "#14213d", ink: "#ffffff" };
    if (L.shield && !st.burning) label(c, shieldText(L), X(T.x), Y(T.y) - Math.max(T.w * .75, 3) * k - (st.measure && T.y > 0 ? 34 : 16), S, pill);
    for (const g of L.gates || []) if (g.open) label(c, `Window open ${span(...g.open)}`, X(g.x) + th, Y(g.y + g.r) - 16, S, { ...pill, align: "left" });
    for (const r of L.roofs || []) if (r.hatch) label(c, `Hatch open ${span(...r.hatch.open)}`, X(r.hatch.x), Y(r.y) - 26, S, pill);
    if (st.measure) measures(c, st, S);

    for (const p of st.parts) {
      c.globalAlpha = Math.max(0, p.life / p.max) * .9; c.fillStyle = p.col; c.beginPath(); c.arc(X(p.x), Y(p.y), p.r, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
  }

  /* o: { x, y in pixels, k, dir, aim, kick, mode (draws the aiming arrows if set), col } */
  function cannon(c, o, S) {
    const len = Math.max(38, 3 * o.k), wid = len * .36, aim = o.aim, a = Math.atan2(aim.vy, aim.vx);
    c.save(); c.translate(o.x, o.y); c.scale(o.dir, 1);
    if (o.mode && aim.ok) {
      const f = Math.max(4.6, .28 * o.k), ex = aim.vx * f, ey = -aim.vy * f;
      if (o.mode === "xy") { arrow(c, 0, 0, ex, 0, "#1c7ed6"); arrow(c, ex, 0, ex, ey, "#e8590c"); }
      if (o.mode === "angle") {
        c.strokeStyle = S.ink; c.lineWidth = 1.5; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(0, 0); c.lineTo(56, 0); c.stroke(); c.setLineDash([]);
        c.beginPath(); c.arc(0, 0, 34, -a, 0, a < 0); c.stroke();
      }
      arrow(c, 0, 0, ex, ey, "#ffb703", 4);
    }
    // The ball starts at the white dot, inside the back of the barrel.
    c.save(); c.rotate(-a); c.translate(-o.kick * len * .25, 0);
    c.fillStyle = "#2b2f3a"; c.strokeStyle = "rgba(255,255,255,.35)"; c.lineWidth = 1; c.beginPath(); c.moveTo(0, -wid * .5); c.lineTo(len, -wid * .36); c.lineTo(len, wid * .36); c.lineTo(0, wid * .5); c.arc(0, 0, wid * .5, Math.PI / 2, Math.PI * 1.5); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = "#c98b2b"; for (const f of [.42, .9]) c.fillRect(len * f, -wid * .46, 6, wid * .92);
    c.restore();
    // half-round mount that the barrel turns in
    const r = len * .46;
    c.fillStyle = o.col || "#7a4a21"; c.strokeStyle = o.col ? "#fff" : "#e0b070"; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, r, Math.PI, 0); c.closePath(); c.fill(); c.stroke();
    c.beginPath(); for (let i = 1; i < 6; i++) { const b = i * Math.PI / 6; c.moveTo(Math.cos(b) * r * .45, -Math.sin(b) * r * .45); c.lineTo(Math.cos(b) * r * .85, -Math.sin(b) * r * .85); } c.stroke();
    c.fillStyle = "#fff"; c.strokeStyle = "#14213d"; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 4, 0, TAU); c.fill(); c.stroke();
    c.restore();
  }

  function measures(c, st, S) {
    const { level: L, view: v } = st, { X, Y } = v, m = n => R.num(n) + " m";
    // distances, one row each under the ruler
    featureList(L).forEach((f, i) => {
      const y = v.oy + 38 + i * 18, x1 = X(0), x2 = X(f.x);
      c.strokeStyle = "#ffd98a"; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x1, y); c.lineTo(x2, y); c.moveTo(x1, y - 4); c.lineTo(x1, y + 4); c.moveTo(x2, y - 5); c.lineTo(x2, y + 5); c.stroke();
      c.font = "700 13px system-ui, sans-serif"; c.textBaseline = "middle"; c.textAlign = "left"; const txt = `${m(f.x)} to ${f.name === "bale" ? "bale's centre" : f.name}`, w = c.measureText(txt).width;
      const fits = v.dir > 0 ? x2 + 8 + w < v.W : x2 - 8 - w > 0, out = v.dir > 0 === fits, tx = out ? x2 + 8 : x2 - w - 8; if (!fits) { c.fillStyle = S.soil; c.fillRect(tx - 4, y - 8, w + 8, 16); }
      c.fillStyle = "#fff"; c.fillText(txt, tx, y);
    });
    const up = (x, y, text, side) => {
      c.strokeStyle = S.ink; c.lineWidth = 1.5; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(X(x), Y(0)); c.lineTo(X(x), Y(y)); c.stroke(); c.setLineDash([]);
      label(c, text, X(x) + (side < 0 ? -6 : 6), Y(y / 2), S, { align: side < 0 ? "right" : "left" });
    };
    if (L.h > 0) label(c, `${m(L.h)} high`, X(L.base ? 0 : -3), Y(L.h / 2), S);
    if (L.target.y > 0) label(c, `${m(L.target.y)} high`, X(L.target.x), Y(L.target.y / 2), S);
    for (const w of L.walls || []) label(c, `${m(w.top)} high`, X(w.x) - 8, Y(w.top * .5), S, { align: "right" });
    for (const g of L.gates || []) label(c, `centre ${m(g.y)} up, ${m(2 * g.r)} tall`, X(g.x) + 10, Y(g.y - g.r) + 16, S, { align: "left" });
    for (const r of L.roofs || []) {
      label(c, `roof ${m(r.y)} up`, X((r.hatch ? r.hatch.x + r.hatch.r + r.x2 : r.x1 + r.x2) / 2), Y(r.y) + 22, S);
      if (r.hatch) label(c, `hatch ${m(2 * r.hatch.r)} wide`, X(r.hatch.x), Y(r.y) + 22, S);
    }
    if (L.hoop) label(c, `centre ${m(L.hoop.y)} up, ${m(2 * L.hoop.r)} tall`, X(L.hoop.x), Y(L.hoop.y - L.hoop.r) + 20, S);
  }

  root.Draw = { SKIES, makeView, background, scene, shieldText, featureList };
})(window);
