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
  /* S.kind is "solo", "challenge" or "battle". S.next is what the Fire button does once a shot has been dealt with. */
  Object.assign(S, { kind: "solo", next: null, answer: null, ch: null, bt: null });
  const PLAYERS = [{ name: "Player 1", col: "#1971c2", soft: "#e3f0fb" }, { name: "Player 2", col: "#c92a2a", soft: "#fdeaea" }];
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
    document.querySelectorAll("#modes button").forEach(b => { b.setAttribute("aria-pressed", b.dataset.mode === S.mode); b.disabled = b.dataset.mode !== S.mode && (S.kind !== "solo" || (!!locked && S.level.ch !== "practice")); });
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
  function setMode(m) { S.mode = m; if (S.kind === "solo" && S.level.ch !== "practice" && !locked) store.set("mode", m); drawFields(); }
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
  const savedMode = () => locked || (MODES[store.get("mode", "angle")] ? store.get("mode", "angle") : "angle");
  /* Put a level on screen, whichever game it belongs to. */
  function begin(l, title, msg) {
    S.level = l;
    Object.assign(S, { shots: [], marks: [], old: null, answer: null, flight: null, t: 0, done: false, burning: false, next: null, parts: [], kick: 0 });
    $("title").textContent = title; $("home").hidden = true;
    say("", msg); document.body.dataset.kind = S.kind; document.body.classList.remove("solving"); $("logTitle").textContent = S.kind === "challenge" ? "Your points" : "Your shots";
    fireButton(); drawFields(); drawLog(); hud(); resize();
  }
  function load(i) {
    const l = LEVELS[i]; S.kind = "solo"; S.ch = S.bt = null; paint(null);
    if (l.ch === "practice") { S.mode = l.aim; S.vals[l.aim] = { ...l.start }; } else S.mode = savedMode();
    begin(l, l.ch === "practice" ? `Start here ${i + 1} of 4: ${l.name}` : `Level ${l.label}: ${l.name}`,
      l.coach ? `<p>${l.coach}</p>` : `<p class="big">${goalText(l)}</p><p>One shot earns three stars. Two or three shots earn two. ${S.measure ? "" : "Turn on Measurements if you'd like to calculate it."}</p>`);
  }

  /* ---- one-shot challenge ---- */
  const sum = a => a.reduce((x, y) => x + y, 0), newCode = () => 1000 + Math.floor(Math.random() * 9000);
  function startChallenge(code, rounds) {
    S.kind = "challenge"; S.bt = null; paint(null); S.mode = savedMode(); S.ch = { code, rounds, levels: Random.challenge(code, rounds), i: 0, score: [] };
    loadRound();
  }
  function loadRound() {
    const c = S.ch, l = c.levels[c.i];
    begin(l, `Challenge ${c.code}, level ${c.i + 1} of ${c.rounds}: ${l.name}`,
      `<p class="big">${goalText(l)}</p><p>You get <b>one shot</b>, worth <b>${c.i + 1} point${c.i ? "s" : ""}</b>. Every measurement is on the screen, so work it out before you fire. Take as long as you like.</p>`);
  }
  function endRound(hit, why) {
    const c = S.ch, l = S.level, last = c.i + 1 === c.rounds; c.score.push(hit ? c.i + 1 : 0);
    if (!hit) { const v = Random.byHand(l); S.answer = { s: v, result: R.fire(l, v) }; document.body.classList.add("solving"); }
    say(hit ? "win" : "miss", `<p class="big">${why} ${hit ? `${c.i + 1} point${c.i ? "s" : ""}.` : "No points this time."}</p>` + (hit ? threeWays(S.old.s, l)
      : `<p><b>One way to work it out</b> (the green path):</p><ol class="steps">${Random.steps(l).map(x => `<li>${x}</li>`).join("")}</ol>` + threeWays(S.answer.s, l, "")));
    S.next = last ? { label: "Results", go: results } : { label: "Next", go: () => { c.i++; loadRound(); } };
    if (last) { const k = `challenge.${S.mode}.${c.rounds}`; c.was = store.get(k, null); if (c.was === null || sum(c.score) > c.was) store.set(k, sum(c.score)); }
  }
  function results() {
    const c = S.ch, got = sum(c.score), max = c.rounds * (c.rounds + 1) / 2;
    $("home").innerHTML = `<div class="results"><h1>${got} out of ${max} points</h1>
      <p class="lead">${got === max ? "A perfect run. Every shot hit." : c.was === null ? "That's your first score to beat." : got > c.was ? `A new best for you. Your best before was ${c.was}.` : `Your best so far is ${c.was}.`} You aimed with ${MODES[S.mode].name === "Equation" ? "an equation" : MODES[S.mode].name.toLowerCase()}.</p>
      <ol class="rounds">${c.levels.map((l, i) => `<li class="${c.score[i] ? "got" : ""}"><b>${i + 1}. ${l.name}</b><span>${c.score[i] ? `Hit, ${i + 1} point${i ? "s" : ""}` : "Missed"}</span></li>`).join("")}</ol>
      <div class="acts"><button type="button" class="go" data-do="new">New challenge</button><button type="button" class="go alt" data-do="same">Try challenge ${c.code} again</button><button type="button" class="go alt" data-do="menu">Menu</button></div></div>`;
    $("home").hidden = false; $("home").scrollTop = 0;
  }

  /* ---- two players ---- */
  const WINS = 3;
  const freshVals = () => ({ angle: { angle: 45, v: 15 }, xy: { vx: 10, vy: 10 }, eq: { a: -0.03, b: 1, c: 0 } });
  function startBattle(aim) {
    S.kind = "battle"; S.ch = null;
    S.bt = { aim, code: newCode(), round: 0, score: [0, 0], p: Math.random() < .5 ? 0 : 1, last: ["", ""], vals: [freshVals(), freshVals()], aims: [null, null], marks: [null, null], logs: [[], []] };
    newField();
  }
  function newField() {
    const b = S.bt; b.sides = Random.battlefield(b.code, b.round); b.sides[0].dir = 1; b.sides[1].dir = -1;
    b.marks = [null, null]; b.logs = [[], []]; b.aims = [{ vx: 10, vy: 10 }, { vx: 10, vy: 10 }]; turn();
  }
  function paint(p) { $("panel").style.background = p === null ? "" : PLAYERS[p].soft; $("panel").style.borderTop = p === null ? "" : `5px solid ${PLAYERS[p].col}`; }
  function turn() {
    const b = S.bt, p = b.p, l = b.sides[p], m = Object.keys(MODES);
    if (b.aim === "random") { const o = m.filter(k => k !== b.last[p]); S.mode = o[Math.floor(Math.random() * o.length)]; } else S.mode = b.aim;
    b.last[p] = S.mode; S.vals = b.vals[p]; paint(p);
    begin(l, `Round ${b.round + 1}: ${PLAYERS[p].name} to fire`,
      `<p class="big">${PLAYERS[p].name}, hit the other cannon.</p><p>${b.aim === "random" ? `This turn you aim with <b>${MODES[S.mode].name.toLowerCase()}</b>. ` : ""}Distances start at your own cannon${p ? ", so x is measured to the left" : ""}. First to ${WINS} hits wins.</p>`);
    S.shots = b.logs[p]; S.marks = b.marks[p] ? [b.marks[p]] : []; drawLog(); dirty = true;
  }
  function endTurn(r, why) {
    const b = S.bt, p = b.p, o = 1 - p; b.aims[p] = { vx: S.aim.vx, vy: S.aim.vy }; b.marks[p] = { x: r.x, y: r.y }; S.marks = [b.marks[p]];
    if (r.type !== "hit") { say("miss", `<p class="big">${why}</p><p>Your shots are listed on the right for your next turn.</p>`); S.next = { label: PLAYERS[o].name, go: () => { b.p = o; turn(); } }; return; }
    b.score[p]++; S.marks = []; const won = b.score[p] === WINS;
    say("win", `<p class="big">${why} ${won ? `${PLAYERS[p].name} wins the battle, ${b.score[p]} to ${b.score[o]}!` : `That's ${b.score[p]} hit${b.score[p] === 1 ? "" : "s"} for ${PLAYERS[p].name}.`}</p>${threeWays(S.old.s, S.level)}<p>${won ? "" : `The field changes now, and ${PLAYERS[o].name} fires first.`}</p>`);
    S.next = won ? { label: "Play again", go: () => startBattle(b.aim) } : { label: "Next round", go: () => { b.round++; b.p = o; newField(); } };
  }
  function threeWays(v, l, lead = "The same shot, three ways:") {
    const w = R.describe(v.vx, v.vy, l.h);
    return `${lead ? `<p>${lead}</p>` : ""}<div class="three"><b>${R.num(w.angle, 1)}° at ${R.num(w.v, 1)} m/s</b><b>x = ${R.num(w.vx, 1)}, y = ${R.num(w.vy, 1)} m/s</b><b>y = ${R.num(w.a, 4)}x² ${w.b < 0 ? "−" : "+"} ${R.num(Math.abs(w.b), 3)}x + ${R.num(w.c)}</b></div>`;
  }
  function say(cls, html) { $("say").className = "say " + cls; $("say").innerHTML = html; $("say").scrollTop = 0; }
  function hud() { const b = S.bt, c = S.ch; $("shotsName").textContent = b ? "Hits" : c ? "Points" : "Shots"; $("shots").textContent = b ? b.score.join(" – ") : c ? sum(c.score) : S.shots.length; $("clock").textContent = S.t.toFixed(2) + " s"; }
  function drawLog() {
    if (S.ch) { const c = S.ch; $("log").innerHTML = c.levels.map((l, i) => `<li><b>${i + 1}. ${l.name}</b><span>${i < c.score.length ? (c.score[i] ? `Hit, ${c.score[i]} point${c.score[i] > 1 ? "s" : ""}` : "Missed") : i === c.i ? "Now" : `Worth ${i + 1}`}</span></li>`).join(""); return; }
    $("log").innerHTML = S.shots.length ? S.shots.map((s, i) => `<li><b>${i + 1}. ${s.text}</b><span>${s.short}</span></li>`).reverse().join("") : "<li><span>Each shot is listed here so you can adjust the next one.</span></li>";
  }
  function fireButton() { const b = $("fire"); b.textContent = S.flight ? "Skip" : S.next ? S.next.label : "Fire"; b.classList.toggle("next", !!S.next && !S.flight); }
  const keepTrail = () => S.trailRule === "on" ? true : S.trailRule === "off" ? false : S.level.chapter.trail;

  /* ---- firing ---- */
  $("aim").addEventListener("submit", e => {
    e.preventDefault();
    if (S.flight) { S.t = S.flight.result.t; return; }
    if (S.next) { S.next.go(); return; }
    const n = values(), a = R.readAim(S.mode, n, S.level);
    if (!a.ok) { say("miss", `<p class="big">${a.msg}</p><p>That didn't use up a shot.</p>`); return; }
    if (document.activeElement && document.activeElement.blur && innerWidth < 1000) document.activeElement.blur(); // put the phone keyboard away
    S.aim = a; S.t = 0; S.done = false; S.flight = { s: a, result: R.fire(S.level, a), text: aimText(S.mode, n) };
    S.kick = 1; puff(0, S.level.h, 16, "#d9dbe2", 4); boom(70, .35); fireButton(); say("", "<p class=\"big\">Watch it go…</p>"); lastFrame = null;
  });

  const SHORT = { hit: "Hit!", unlit: "Hit, but not alight", shield: "Blocked by the shield", wall: "Hit the wall", gate: "Hit the wall", shutter: "Window shut", roof: "Hit the roof", hatch: "Hatch shut", ledge: "Hit the tower", platform: "Landed on the tower", cannon: "Came back down" };
  // S.shots is this level's list, or in a battle this player's list for the round
  function land() {
    const { s, result: r, text } = S.flight, L = S.level, d = R.missBy(L, s);
    S.shots.push({ text, short: (SHORT[r.type] || (d === null ? "Didn't reach that height" : `${R.num(Math.abs(d), 1)} m ${d < 0 ? "short" : "too far"}`)) + `, ${R.num(r.t, 2)} s` });
    S.old = S.flight; S.flight = null; S.done = true;
    const why = R.explain(L, s, r);
    const hit = r.type === "hit"; S.burning = hit && !!(L.hoop || L.foe); S.marks = hit ? [] : [{ x: r.x, y: r.y }];
    if (hit) { puff(r.x, r.y, 40, S.burning ? "#ffa62b" : "#e2b84a", 9); boom(S.burning ? 110 : 160, .5, true); }
    else { puff(r.x, r.y, 18, r.type === "shield" ? "#7fe3ff" : r.type === "ground" ? "#9a7b54" : "#c9bfb2", 5); boom(r.type === "shield" ? 420 : 90, .2); }
    if (S.ch) endRound(hit, why); else if (S.bt) endTurn(r, why); else if (hit) {
      const n = S.shots.length, m = best[S.mode] = best[S.mode] || {}, was = m[key(L)], prac = L.ch === "practice";
      S.next = L.i + 1 < LEVELS.length ? { label: "Next", go: () => load(L.i + 1) } : { label: "Menu", go: home };
      if (!was || n < was) { m[key(L)] = n; store.set("best", best); }
      say("win", `<p class="big">${why} ${prac ? "" : starText(R.stars(n))}</p><p>${prac ? "" : `You took ${n} shot${n === 1 ? "" : "s"}.${was && n < was ? ` Your best before was ${was}.` : ""} `}Highest point ${R.num(r.apex.y, 1)} m.</p>${threeWays(s, L)}
        <p><button type="button" class="link" id="again">Play this level again</button></p>`);
      $("again").onclick = () => load(L.i);
    } else say("miss", `<p class="big">${why}</p>${L.coach ? `<p>${L.coach}</p>` : L.hoop || L.walls || L.roofs || L.gates || L.shield ? `<p>${goalText(L)}</p>` : ""}`);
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
  const measuring = () => S.measure || S.kind === "challenge"; // a one-shot challenge always gives the measurements
  function resize() {
    if (!S.level) return;
    const W = cv.clientWidth, H = cv.clientHeight, d = Math.min(2, devicePixelRatio || 1); if (!W || !H) return;
    cv.width = W * d; cv.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0);
    view = Draw.makeView(S.level, W, H, measuring());
    bg = document.createElement("canvas"); bg.width = W * d; bg.height = H * d; const b = bg.getContext("2d"); b.setTransform(d, 0, 0, d, 0, 0);
    Draw.background(b, view, S.level.chapter.sky); dirty = true;
  }
  new ResizeObserver(resize).observe($("stage"));
  let lastFrame = null;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = lastFrame === null ? 0 : Math.min(.1, (now - lastFrame) / 1000); lastFrame = now;
    if (!S.level || !view || !$("home").hidden) return;
    const busy = S.flight || S.parts.length || S.kick > 0 || (S.burning && !calm) || (!calm && (S.level.hoop || S.level.shield || S.burning));
    if (!busy && !dirty) return;
    dirty = false; S.clock += dt; S.kick = Math.max(0, S.kick - dt * 4);
    if (S.flight) { S.t = Math.min(S.t + dt, S.flight.result.t); if (S.t >= S.flight.result.t) land(); hud(); }
    S.parts = S.parts.filter(p => (p.life -= dt) > 0); for (const p of S.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= 4 * dt; }
    Draw.scene(ctx, { level: S.level, view, bg, t: S.flight || S.done ? S.t : 0, clock: S.clock, aim: S.aim, mode: S.mode, flight: S.flight, done: false, old: S.old, trail: keepTrail(), marks: S.marks, measure: measuring(), answer: S.answer, myCol: S.bt && PLAYERS[S.bt.p].col, foeCol: S.bt && PLAYERS[1 - S.bt.p].col, foeAim: S.bt && S.bt.aims[1 - S.bt.p], vectors: S.vectors, burning: S.burning, parts: S.parts, kick: S.kick });
  }
  requestAnimationFrame(frame);

  /* ---- home screen ---- */
  const GAMES = { solo: ["Solo campaign", "26 levels. Hit the bale in as few shots as you can."], challenge: ["One-shot challenge", "Random levels with every measurement given. One shot each."], battle: ["Two players", "Take turns on one screen. First to 3 hits wins."] };
  const H = { tab: "solo", rounds: 5, code: "", aim2: locked || "angle" };
  function home() {
    if (S.level && S.level.ch === "practice" || S.kind !== "solo") S.mode = savedMode();
    const m = S.mode, two = H.tab === "battle", pick = two ? H.aim2 : m;
    const aims = Object.entries(MODES).concat(two ? [["random", { name: "Random every turn", eg: "Expect the unexpected", blurb: "The way you aim changes each turn, so you can't just nudge your last shot." }]] : []);
    let body = "";
    if (H.tab === "solo") {
      const started = Object.keys(best).length > 0, nxt = started ? LEVELS.find(l => l.ch !== "practice" && !bestOf(l, m)) : LEVELS[0];
      body = `<h2>Levels</h2>${CHAPTERS.map(c => `<section class="chap"><div><h3>${c.name}</h3><p>${c.intro}</p></div><div class="lv">${LEVELS.filter(l => l.ch === c.id).map(l => {
        const b = bestOf(l, l.ch === "practice" ? l.aim : m), mark = l.ch === "practice" ? (b ? "Done" : "Guided") : starText(b ? R.stars(b) : 0);
        return `<button type="button" data-level="${l.i}" class="${l === nxt ? "nxt" : ""}"><b>${l.ch === "practice" ? "" : l.label + ". "}${l.name}</b>${mark}</button>`; }).join("")}</div></section>`).join("")}<p class="foot">Stars are kept separately for each way of aiming, on this device only.</p>`;
    } else if (H.tab === "challenge") {
      const b = store.get(`challenge.${m}.${H.rounds}`, null), max = H.rounds * (H.rounds + 1) / 2;
      body = `<h2>How it works</h2><p class="lead">Levels get harder as you go. A hit scores the level's number, so level 5 is worth 5 points. If you miss, you'll see one way to work it out. Grab a calculator and some paper.</p>
        <div class="acts"><span class="seg" role="group" aria-label="How many levels">${[5, 8].map(n => `<button type="button" data-rounds="${n}" aria-pressed="${n === H.rounds}">${n} levels</button>`).join("")}</span>
        <label>Challenge code <input id="code" inputmode="numeric" maxlength="4" placeholder="random" value="${H.code}"></label><button type="button" class="go" data-do="new">Start</button></div>
        <p class="foot">Leave the code empty for new levels, or type one to play the same levels as someone else. ${b === null ? "" : `Your best for ${H.rounds} levels is ${b} out of ${max} points.`}</p>`;
    } else body = `<h2>How it works</h2><p class="lead">Take turns firing at each other's cannon. After every hit, the distance, tower heights and walls change, and the player who was hit fires first.</p><div class="acts"><button type="button" class="go" data-do="battle">Start the battle</button></div>`;
    $("home").innerHTML = `<div><h1>Physics Cannons</h1>
      <div class="games" role="group" aria-label="Choose a game">${Object.entries(GAMES).map(([k, g]) => `<button type="button" data-game="${k}" aria-pressed="${k === H.tab}"><b>${g[0]}</b><small>${g[1]}</small></button>`).join("")}</div>
      <h2>Choose how ${two ? "you'll both" : "you'll"} aim</h2><div class="aims">${aims.map(([k, o]) => `<button type="button" data-aim="${k}" aria-pressed="${k === pick}" ${locked && k !== locked ? "disabled" : ""}><b>${o.name}</b><i>${o.eg}</i><small>${o.blurb}</small></button>`).join("")}</div>
      ${body}
      <div class="foot"><details><summary>Teacher links</summary><p>Add these to the web address.</p><ul><li><code>?level=1</code> to <code>26</code>, or <code>P1</code> to <code>P4</code> for the guided shots.</li><li><code>?challenge=1234</code> gives everyone the same challenge. Add <code>&amp;rounds=8</code> for the longer one.</li><li><code>?game=two</code> opens two players.</li><li><code>&amp;aim=angle</code>, <code>xy</code> or <code>eq</code> keeps everyone on one way of aiming.</li><li><code>&amp;measure=on</code> starts with measurements showing. <code>&amp;trail=on</code> or <code>off</code> keeps or hides the path of the last shot.</li></ul></details></div></div>`;
    $("home").hidden = false; $("home").scrollTop = 0;
  }
  $("home").addEventListener("input", e => { if (e.target.id === "code") H.code = e.target.value = e.target.value.replace(/\D/g, ""); });
  $("home").addEventListener("keydown", e => { if (e.target.id === "code" && e.key === "Enter") $("home").querySelector("[data-do=new]").click(); });
  $("home").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
    const redraw = sel => { const y = $("home").scrollTop; home(); $("home").scrollTop = y; $("home").querySelector(sel).focus(); };
    if (d.game) { H.tab = d.game; redraw(`[data-game=${d.game}]`); }
    if (d.aim) { if (H.tab === "battle") H.aim2 = d.aim; else { S.kind = "solo"; S.mode = d.aim; store.set("mode", d.aim); } redraw(`[data-aim=${d.aim}]`); }
    if (d.rounds) { H.rounds = +d.rounds; redraw(`[data-rounds="${d.rounds}"]`); }
    if (d.level) load(+d.level);
    if (d.do === "new") { const code = $("code") && $("code").value ? +$("code").value : newCode(); H.code = ""; startChallenge(code, S.ch && !$("code") ? S.ch.rounds : H.rounds); }
    if (d.do === "same") startChallenge(S.ch.code, S.ch.rounds);
    if (d.do === "battle") startBattle(H.aim2);
    if (d.do === "menu") home();
  });
  // Leaving a challenge or battle part way through would lose it, so the first press asks.
  let leaving = null;
  $("bLevels").onclick = () => {
    if (S.flight) return;
    const busy = S.ch ? S.ch.score.length < S.ch.rounds : S.bt ? Math.max(...S.bt.score) < WINS : false;
    if (busy && !leaving) { $("bLevels").textContent = "Leave?"; leaving = setTimeout(() => { leaving = null; $("bLevels").textContent = "Menu"; }, 3000); return; }
    clearTimeout(leaving); leaving = null; $("bLevels").textContent = "Menu"; H.tab = S.kind; home();
  };
  const toggle = (id, k, after) => { $(id).setAttribute("aria-pressed", S[k]); $(id).onclick = () => { S[k] = !S[k]; $(id).setAttribute("aria-pressed", S[k]); dirty = true; if (after) after(); }; };
  toggle("bMeasure", "measure", () => { store.set("measure", S.measure); resize(); }); toggle("bVectors", "vectors"); toggle("bSound", "sound");

  /* ---- formula sheet ---- */
  function helpPage(p) { document.querySelectorAll("#help [data-page]").forEach(d => { d.hidden = d.dataset.page !== p; }); document.querySelectorAll("#htabs button").forEach(b => b.setAttribute("aria-pressed", b.dataset.h === p)); $("help").scrollTop = 0; }
  $("htabs").onclick = e => { if (e.target.dataset.h) helpPage(e.target.dataset.h); };
  const closeHelp = () => { $("help").hidden = true; $("bHelp").focus(); };
  $("bHelp").onclick = () => { if (!$("help").hidden) return closeHelp(); helpPage(S.level.shield || (S.level.gates || []).some(g => g.open) || (S.level.roofs || []).some(r => r.hatch) ? "time" : S.mode); $("help").hidden = false; $("hClose").focus(); };
  $("hClose").onclick = closeHelp;
  addEventListener("keydown", e => { if (e.key === "Escape" && !$("help").hidden) closeHelp(); });

  const want = (q.get("level") || "").toUpperCase(), first = LEVELS.find(l => l.label === want), code = parseInt(q.get("challenge"), 10);
  if (q.get("rounds") === "8") H.rounds = 8;
  load(first ? first.i : 0);
  if (code >= 0) startChallenge(code, H.rounds);
  else if (!first) { if (q.get("game") === "two") H.tab = "battle"; if (q.get("game") === "challenge") H.tab = "challenge"; home(); }
})();
