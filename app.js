/* Physics Cannons: the game screen. Rules are in rules.js, levels in levels.js, drawing in draw.js. */
(function () {
  "use strict";
  const R = Rules, { LEVELS, CHAPTERS } = Campaign, $ = id => document.getElementById(id);
  const cv = $("cv"), ctx = cv.getContext("2d"), q = new URLSearchParams(location.search);
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const MODES = {
    angle: { name: "Angle and speed", eg: "45° at 20 m/s", blurb: "Set the direction and how fast. The usual place to start." },
    xy: { name: "x and y velocity", eg: "x = 14, y = 14", blurb: "Split the velocity in two. Handy when time matters." },
    eq: { name: "Equation", eg: "y = −0.02x² + x + 5", blurb: "Write the parabola. Best once you've met quadratics in maths." }
  };

  /* ---- saved on this device only ---- */
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem("cannons." + k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem("cannons." + k, JSON.stringify(v)); } catch { /* private window */ } }
  };
  const best = store.get("best", {}); // best[mode][level name key] = fewest shots
  const key = l => l.ch + "/" + l.name;
  const bestOf = (l, m) => (best[m] || {})[key(l)];

  const locked = MODES[q.get("aim")] ? q.get("aim") : null;
  const S = {
    level: null, mode: locked || store.get("mode", "angle"), measure: q.has("measure") ? q.get("measure") !== "off" : store.get("measure", false),
    vectors: false, sound: false, trailRule: q.get("trail"),
    vals: { angle: { angle: 45, v: 15 }, xy: { vx: 10, vy: 10 }, eq: { a: -0.03, b: 1, c: 0 } },
    shots: [], marks: [], old: null, flight: null, t: 0, done: false, burning: false, won: false, parts: [], kick: 0, clock: 0, aim: { vx: 1, vy: 1, ok: false }
  };
  if (!MODES[S.mode]) S.mode = "angle";
  let bg = null, view = null, dirty = true;

  /* ---- aiming panel ---- */
  const FIELDS = {
    angle: [["angle", "Angle (°)", 1], ["v", "Speed (m/s)", 1]],
    xy: [["vx", "x velocity (m/s)", 1], ["vy", "y velocity (m/s)", 1]],
    eq: [["a", "a", 0.001], ["b", "b", 0.1], ["c", "c", 1]]
  };
  const box = ([k, label, step], wide) => S.mode === "eq" ? `<div class="num ${wide ? "wide" : ""}"><input id="f-${k}" data-k="${k}" type="text" aria-label="${label}" value="${S.vals.eq[k] ?? ""}"></div>`
    : `<div class="num"><button type="button" data-step="${-step}" data-k="${k}" aria-label="${label} down" tabindex="-1">−</button><input id="f-${k}" data-k="${k}" type="text" inputmode="text" aria-label="${label}" value="${S.vals[S.mode][k] ?? ""}"><button type="button" data-step="${step}" data-k="${k}" aria-label="${label} up" tabindex="-1">+</button></div>`;
  function drawFields() {
    const f = FIELDS[S.mode], el = $("fields");
    el.className = "fields " + S.mode;
    el.innerHTML = S.mode === "eq"
      ? `<span>y =</span>${box(f[0], true)}<span>x² +</span>${box(f[1])}<span>x +</span>${box(f[2])}`
      : f.map(x => `<label><span>${x[1]}</span>${box(x)}</label>`).join("");
    document.querySelectorAll("#modes button").forEach(b => { b.setAttribute("aria-pressed", b.dataset.mode === S.mode); b.disabled = !!locked && b.dataset.mode !== locked && S.level.ch !== "practice"; });
    readout();
  }
  const parse = s => { const t = String(s).trim().replace(/[−–]/g, "-").replace(",", "."); return t === "" || !/^[-+]?(\d+\.?\d*|\.\d+)$/.test(t) ? NaN : Number(t); };
  function values() { const o = {}; for (const [k] of FIELDS[S.mode]) o[k] = parse(S.vals[S.mode][k]); return o; }
  function readout() {
    const a = R.readAim(S.mode, values(), S.level), el = $("readout"), lim = `This cannon's limit is <b>${R.num(S.level.vmax)} m/s</b>.`;
    if (a.ok) S.aim = a; else S.aim = { ...S.aim, ok: false };
    let v = null;
    const n = values();
    if (S.mode === "xy") v = Math.hypot(n.vx, n.vy);
    if (S.mode === "eq" && n.a < 0) { const s = R.fromEquation(n.a, n.b); v = Math.hypot(s.vx, s.vy); }
    const over = v > S.level.vmax + 0.0501 || (S.mode === "angle" && n.v > S.level.vmax);
    el.className = "readout" + (over ? " over" : "");
    el.innerHTML = (v !== null && isFinite(v) ? `Launch speed needed: <b>${R.num(v, 1)} m/s</b>. ` : "") + lim;
    dirty = true;
  }
  $("fields").addEventListener("input", e => { S.vals[S.mode][e.target.dataset.k] = e.target.value; readout(); });
  $("fields").addEventListener("focusin", e => { if (e.target.select) e.target.select(); });
  function nudge(k, st) {
    const now = parse(S.vals[S.mode][k]), next = Math.round(((isFinite(now) ? now : 0) + st) * 1e6) / 1e6;
    S.vals[S.mode][k] = next; $("f-" + k).value = next; readout();
  }
  $("fields").addEventListener("click", e => { const b = e.target.closest("[data-step]"); if (b) { e.preventDefault(); nudge(b.dataset.k, +b.dataset.step); } });
  $("fields").addEventListener("keydown", e => {
    const up = e.key === "ArrowUp", k = e.target.dataset.k; if (!k || (!up && e.key !== "ArrowDown")) return;
    e.preventDefault(); nudge(k, FIELDS[S.mode].find(f => f[0] === k)[2] * (up ? 1 : -1));
  });
  $("modes").addEventListener("click", e => { const b = e.target.closest("button"); if (!b || S.flight) return; setMode(b.dataset.mode); });
  function setMode(m) { S.mode = m; if (S.level.ch !== "practice" && !locked) store.set("mode", m); drawFields(); }
  function aimText(m, n) {
    return m === "angle" ? `${R.num(n.angle)}° at ${R.num(n.v)} m/s` : m === "xy" ? `x = ${R.num(n.vx)}, y = ${R.num(n.vy)} m/s`
      : `y = ${fine(n.a)}x² ${n.b < 0 ? "−" : "+"} ${fine(Math.abs(n.b))}x + ${fine(n.c)}`;
  }
  const fine = x => String(Math.round(x * 1e6) / 1e6).replace("-", "−");

  /* ---- levels ---- */
  const starText = n => `<span class="stars" role="img" aria-label="${n} of 3 stars">${"★".repeat(n)}<i>${"★".repeat(3 - n)}</i></span>`;
  function goalText(l) {
    const p = [];
    p.push(l.hoop ? "Set the hay bale on fire." : "Hit the hay bale.");
    if (l.hoop) p.push("The ball only catches alight if it goes through the flaming hoop on the way.");
    if (l.walls && !(l.roofs && l.roofs[0].hatch)) p.push("Go over the wall.");
    if (l.roofs) p.push(l.roofs[0].hatch ? `Drop through the hatch in the roof while it is open, from ${R.num(l.roofs[0].hatch.open[0])} s to ${R.num(l.roofs[0].hatch.open[1])} s after you fire.` : "Stay under the roof.");
    if (l.gates) p.push(l.gates[0].open ? `Go through the window while it is open, from ${R.num(l.gates[0].open[0])} s to ${R.num(l.gates[0].open[1])} s after you fire.` : "Go through the gap in the wall.");
    if (l.shield) p.push(Draw.shieldText(l) + ".");
    return p.join(" ");
  }
  function load(i) {
    const l = S.level = LEVELS[i];
    Object.assign(S, { shots: [], marks: [], old: null, flight: null, t: 0, done: false, burning: false, won: false, parts: [], kick: 0 });
    if (l.ch === "practice") { S.mode = l.aim; S.vals[l.aim] = { ...l.start }; }
    else S.mode = locked || (MODES[store.get("mode", "angle")] ? store.get("mode", "angle") : "angle");
    $("title").textContent = l.ch === "practice" ? `Start here ${i + 1} of 4: ${l.name}` : `Level ${l.label}: ${l.name}`;
    $("home").hidden = true;
    say("", l.coach ? `<p>${l.coach}</p>` : `<p class="big">${goalText(l)}</p><p>One shot earns three stars. Two or three shots earn two. ${S.measure ? "" : "Turn on Measurements if you'd like to calculate it."}</p>`);
    store.set("last", i); fireButton(); drawFields(); drawLog(); hud(); resize();
  }
  function say(cls, html) { $("say").className = "say " + cls; $("say").innerHTML = html; $("say").scrollTop = 0; }
  function hud() { $("shots").textContent = S.shots.length; $("clock").textContent = S.t.toFixed(2) + " s"; }
  function drawLog() {
    $("log").innerHTML = S.shots.length ? S.shots.map((s, i) => `<li><b>${i + 1}. ${s.text}</b><span>${s.short}</span></li>`).reverse().join("") : "<li><span>Each shot is listed here so you can adjust the next one.</span></li>";
  }
  function fireButton() { const b = $("fire"); b.textContent = S.flight ? "Skip" : S.won ? (S.level.i + 1 < LEVELS.length ? "Next" : "Levels") : "Fire"; b.classList.toggle("next", S.won && !S.flight); }
  const keepTrail = () => S.trailRule === "on" ? true : S.trailRule === "off" ? false : S.level.chapter.trail;

  /* ---- firing ---- */
  $("aim").addEventListener("submit", e => {
    e.preventDefault();
    if (S.flight) { S.t = S.flight.result.t; return; }
    if (S.won) { S.level.i + 1 < LEVELS.length ? load(S.level.i + 1) : home(); return; }
    const n = values(), a = R.readAim(S.mode, n, S.level);
    if (!a.ok) { say("miss", `<p class="big">${a.msg}</p><p>That didn't use up a shot.</p>`); return; }
    if (document.activeElement && document.activeElement.blur && innerWidth < 1000) document.activeElement.blur(); // put the phone keyboard away
    S.aim = a; S.t = 0; S.done = false; S.flight = { s: a, result: R.fire(S.level, a), text: aimText(S.mode, n) };
    S.kick = 1; puff(0, S.level.h, 16, "#d9dbe2", 4); boom(70, .35); fireButton(); say("", "<p class=\"big\">Watch it go…</p>"); lastFrame = null;
  });

  const SHORT = { hit: "Hit!", unlit: "Hit, but not alight", shield: "Blocked by the shield", wall: "Hit the wall", gate: "Hit the wall", shutter: "Window shut", roof: "Hit the roof", hatch: "Hatch shut", ledge: "Hit the tower", platform: "Landed on the tower", cannon: "Came back down" };
  function land() {
    const { s, result: r, text } = S.flight, L = S.level, d = R.missBy(L, s);
    S.shots.push({ text, short: (SHORT[r.type] || (d === null ? "Didn't reach that height" : `${R.num(Math.abs(d), 1)} m ${d < 0 ? "short" : "too far"}`)) + `, ${R.num(r.t, 2)} s` });
    S.old = S.flight; S.flight = null; S.done = true;
    const why = R.explain(L, s, r);
    if (r.type === "hit") {
      S.won = true; S.burning = !!L.hoop; const n = S.shots.length, st = R.stars(n), m = best[S.mode] = best[S.mode] || {}, was = m[key(L)];
      if (!was || n < was) { m[key(L)] = n; store.set("best", best); }
      const w = R.describe(s.vx, s.vy, L.h), better = was && n < was ? ` Your best before was ${was}.` : "";
      puff(r.x, r.y, 40, L.hoop ? "#ffa62b" : "#e2b84a", 9); boom(L.hoop ? 110 : 160, .5, true);
      say("win", `<p class="big">${why} ${L.ch === "practice" ? "" : starText(st)}</p><p>${L.ch === "practice" ? "" : `You took ${n} shot${n === 1 ? "" : "s"}.${better} `}Highest point ${R.num(r.apex.y, 1)} m. The same shot, three ways:</p>
        <div class="three"><b>${R.num(w.angle, 1)}° at ${R.num(w.v, 1)} m/s</b><b>x = ${R.num(w.vx, 1)}, y = ${R.num(w.vy, 1)} m/s</b><b>y = ${R.num(w.a, 4)}x² ${w.b < 0 ? "−" : "+"} ${R.num(Math.abs(w.b), 3)}x + ${R.num(w.c)}</b></div>
        <p><button type="button" class="link" id="again">Play this level again</button></p>`);
      $("again").onclick = () => load(L.i);
    } else {
      S.marks = [{ x: r.x, y: r.y }];
      puff(r.x, r.y, 18, r.type === "shield" ? "#7fe3ff" : r.type === "ground" ? "#9a7b54" : "#c9bfb2", 5); boom(r.type === "shield" ? 420 : 90, .2);
      say("miss", `<p class="big">${why}</p>${L.coach ? `<p>${L.coach}</p>` : L.hoop || L.walls || L.roofs || L.gates || L.shield ? `<p>${goalText(L)}</p>` : ""}`);
    }
    S.t = r.t; fireButton(); drawLog(); hud();
  }

  function puff(x, y, n, col, sp) {
    if (calm) return;
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = sp * (.3 + Math.random()), life = .4 + Math.random() * .6; S.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.abs(Math.sin(a)) * v, r: 2 + Math.random() * 5, life, max: life, col }); }
  }
  let ac = null;
  function boom(f, len, up) {
    if (!S.sound) return;
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.type = "triangle"; o.frequency.setValueAtTime(f * 2, t); o.frequency.exponentialRampToValueAtTime(up ? f * 4 : f / 2, t + len);
    g.gain.setValueAtTime(.35, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len);
  }

  /* ---- drawing loop: only redraws when something moves ---- */
  function resize() {
    if (!S.level) return;
    const W = cv.clientWidth, H = cv.clientHeight, d = Math.min(2, devicePixelRatio || 1); if (!W || !H) return;
    cv.width = W * d; cv.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0);
    view = Draw.makeView(S.level, W, H, S.measure);
    bg = document.createElement("canvas"); bg.width = W * d; bg.height = H * d; const b = bg.getContext("2d"); b.setTransform(d, 0, 0, d, 0, 0);
    Draw.background(b, view, S.level.chapter.sky); dirty = true;
  }
  new ResizeObserver(resize).observe($("stage"));
  let lastFrame = null;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = lastFrame === null ? 0 : Math.min(.1, (now - lastFrame) / 1000); lastFrame = now;
    if (!S.level || !view || !$("home").hidden) return;
    const busy = S.flight || S.parts.length || S.kick > 0 || (!calm && (S.level.hoop || S.level.shield || S.burning));
    if (!busy && !dirty) return;
    dirty = false; S.clock += dt; S.kick = Math.max(0, S.kick - dt * 4);
    if (S.flight) { S.t = Math.min(S.t + dt, S.flight.result.t); if (S.t >= S.flight.result.t) land(); hud(); }
    S.parts = S.parts.filter(p => (p.life -= dt) > 0); for (const p of S.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= 4 * dt; }
    Draw.scene(ctx, { level: S.level, view, bg, t: S.flight || S.done ? S.t : 0, clock: S.clock, aim: S.aim, mode: S.mode, flight: S.flight, done: false, old: S.old, trail: keepTrail(), marks: S.marks, measure: S.measure, vectors: S.vectors, burning: S.burning, parts: S.parts, kick: S.kick });
  }
  requestAnimationFrame(frame);

  /* ---- home screen ---- */
  function home() {
    const m = S.mode, firstOpen = LEVELS.find(l => l.ch !== "practice" && !bestOf(l, m)), started = Object.keys(best).length > 0, nxt = started ? firstOpen : LEVELS[0];
    $("home").innerHTML = `<div><h1>Physics Cannons</h1><p class="lead">Hit the hay bale in as few shots as you can. Guess and adjust, or work out the perfect shot first.</p>
      <h2>Choose how you'll aim</h2><div class="aims">${Object.entries(MODES).map(([k, o]) => `<button type="button" data-aim="${k}" aria-pressed="${k === m}" ${locked && k !== locked ? "disabled" : ""}><b>${o.name}</b><i>${o.eg}</i><small>${o.blurb}</small></button>`).join("")}</div>
      <h2>Levels</h2>${CHAPTERS.map(c => `<section class="chap"><div><h3>${c.name}</h3><p>${c.intro}</p></div><div class="lv">${LEVELS.filter(l => l.ch === c.id).map(l => {
        const b = bestOf(l, l.ch === "practice" ? l.aim : m), mark = l.ch === "practice" ? (b ? "Done" : "Guided") : starText(b ? R.stars(b) : 0);
        return `<button type="button" data-level="${l.i}" class="${l === nxt ? "nxt" : ""}"><b>${l.ch === "practice" ? "" : l.label + ". "}${l.name}</b>${mark}</button>`; }).join("")}</div></section>`).join("")}
      <div class="foot"><p>Stars are kept separately for each way of aiming, on this device only.</p><details><summary>Teacher links</summary><p>Add these to the web address: <code>?level=1</code> to <code>26</code>, or <code>P1</code> to <code>P4</code> for the guided shots. <code>&amp;aim=angle</code>, <code>xy</code> or <code>eq</code> keeps everyone on one way of aiming. <code>&amp;measure=on</code> starts with measurements showing. <code>&amp;trail=on</code> or <code>off</code> keeps or hides the path of the last shot.</p></details></div></div>`;
    $("home").hidden = false; $("home").scrollTop = 0;
  }
  $("home").addEventListener("click", e => {
    const a = e.target.closest("[data-aim]"), l = e.target.closest("[data-level]");
    if (a) { S.mode = a.dataset.aim; store.set("mode", S.mode); const y = $("home").scrollTop; home(); $("home").scrollTop = y; $("home").querySelector(`[data-aim=${S.mode}]`).focus(); }
    if (l) load(+l.dataset.level);
  });
  $("bLevels").onclick = () => { if (S.flight) return; if (S.level.ch === "practice") S.mode = locked || store.get("mode", "angle"); home(); };
  const toggle = (id, k, after) => { $(id).setAttribute("aria-pressed", S[k]); $(id).onclick = () => { S[k] = !S[k]; $(id).setAttribute("aria-pressed", S[k]); dirty = true; if (after) after(); }; };
  toggle("bMeasure", "measure", () => { store.set("measure", S.measure); resize(); }); toggle("bVectors", "vectors"); toggle("bSound", "sound");

  /* ---- formula sheet ---- */
  function helpPage(p) { document.querySelectorAll("#help [data-page]").forEach(d => { d.hidden = d.dataset.page !== p; }); document.querySelectorAll("#htabs button").forEach(b => b.setAttribute("aria-pressed", b.dataset.h === p)); $("help").scrollTop = 0; }
  $("htabs").onclick = e => { if (e.target.dataset.h) helpPage(e.target.dataset.h); };
  const closeHelp = () => { $("help").hidden = true; $("bHelp").focus(); };
  $("bHelp").onclick = () => { if (!$("help").hidden) return closeHelp(); helpPage(["shield", "window"].includes(S.level.ch) ? "time" : S.mode); $("help").hidden = false; $("hClose").focus(); };
  $("hClose").onclick = closeHelp;
  addEventListener("keydown", e => { if (e.key === "Escape" && !$("help").hidden) closeHelp(); });

  const want = (q.get("level") || "").toUpperCase(), first = LEVELS.find(l => l.label === want);
  load(first ? first.i : 0); if (!first) { S.mode = locked || (MODES[store.get("mode", "angle")] ? store.get("mode", "angle") : "angle"); home(); }
})();
