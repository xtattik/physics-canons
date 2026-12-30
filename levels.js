/*
  The solo campaign. See the top of rules.js for what each part of a level means.
  `shot` is one working shot as [vx, vy]. The tests check it, and the screen uses it to
  choose a zoom that fits the path. Players never see it.
*/
(function (root) {
  "use strict";
  const CHAPTERS = [
    { id: "practice", name: "Start here", sky: "morning", trail: true, intro: "Four guided shots. Learn the controls and three ways to aim." },
    { id: "flat", name: "Flat ground", sky: "day", trail: true, intro: "The cannon and the bale are at the same height." },
    { id: "heights", name: "Different heights", sky: "day", trail: true, intro: "Towers and cliffs. The path is no longer symmetrical." },
    { id: "walls", name: "Walls and roofs", sky: "afternoon", trail: true, intro: "Go over walls, under roofs and through gaps." },
    { id: "hoop", name: "Flaming hoop", sky: "night", trail: false, intro: "The bale only burns if the ball goes through the hoop first. From here on, the path of your last shot is not kept." },
    { id: "shield", name: "Timed shields", sky: "dusk", trail: false, intro: "Now time matters. High shots take longer, and low, fast shots get there sooner." },
    { id: "window", name: "Timed windows", sky: "night", trail: false, intro: "Windows and hatches that open for half a second. Be in the right place at the right time." }
  ];
  const INF = Infinity;
  const LEVELS = [
    { ch: "practice", name: "Angle and speed", h: 0, target: { x: 40.8, y: 0, w: 4 }, vmax: 30, shot: [14.14, 14.14], aim: "angle", start: { angle: 30, v: 15 },
      coach: "<b>Set how the ball leaves the cannon.</b> Type an angle of <b>45</b> and a speed of <b>20</b>, then press Fire. Watch the clock and the ruler along the ground." },
    { ch: "practice", name: "x and y velocity", h: 0, target: { x: 40, y: 0, w: 4 }, vmax: 30, shot: [10, 19.6], aim: "xy", start: { vx: 14, vy: 14 },
      coach: "<b>Split the same idea into two parts.</b> The x velocity carries the ball along and never changes. The y velocity sets how long it stays up: gravity takes away 9.8 m/s every second. With <b>y = 19.6</b>, it is up for 4 s. To cover 40 m in 4 s, it needs <b>x = 10</b>." },
    { ch: "practice", name: "Equation of the path", h: 5, target: { x: 50, y: 0, w: 4 }, vmax: 30, shot: [15.65, 14.09], aim: "eq", start: { a: -0.03, b: 1, c: 5 },
      coach: "<b>Describe the whole curve.</b> In y = ax² + bx + c, c is the cannon's height, so <b>c = 5</b>. b is how steep the path starts: try <b>b = 0.9</b>. The curve must reach y = 0 at x = 50, so a × 2500 + 0.9 × 50 + 5 = 0. That gives <b>a = −0.02</b>." },
    { ch: "practice", name: "High or low?", h: 0, target: { x: 60, y: 0, w: 4 }, vmax: 30, shot: [15, 19.6], aim: "angle", start: { angle: 25, v: 27.7 }, shield: [[0, 3.5]],
      coach: "<b>Two paths can reach one target.</b> Fire 25° at 27.7 m/s. The aim is right, but the shield is on for the first 3.5 s. Now try <b>65°</b> at the same speed. It lands in the same place, but takes much longer." },

    { ch: "flat", name: "First shot", h: 0, target: { x: 35, y: 0, w: 5 }, vmax: 30, shot: [13.1, 13.1] },
    { ch: "flat", name: "Further out", h: 0, target: { x: 62, y: 0, w: 4 }, vmax: 30, shot: [17.4, 17.4] },
    { ch: "flat", name: "Weak cannon", h: 0, target: { x: 30, y: 0, w: 3 }, vmax: 18, shot: [12.1, 12.1] },
    { ch: "flat", name: "Long range", h: 0, target: { x: 84, y: 0, w: 3 }, vmax: 30, shot: [20.3, 20.3] },

    { ch: "heights", name: "From the tower", h: 12, target: { x: 45, y: 0, w: 4 }, vmax: 30, shot: [16, 9.5] },
    { ch: "heights", name: "Bale on a tower", h: 0, target: { x: 48, y: 14, w: 4 }, vmax: 30, shot: [16, 19.37] },
    { ch: "heights", name: "Fire it flat", h: 25, target: { x: 44, y: 0, w: 3 }, vmax: 24, shot: [19.48, 0] },
    { ch: "heights", name: "Tower to tower", h: 8, target: { x: 60, y: 18, w: 3 }, vmax: 30, shot: [18, 19.33] },

    { ch: "walls", name: "Over the wall", h: 0, target: { x: 45, y: 0, w: 4 }, vmax: 30, shot: [11.25, 19.6], walls: [{ x: 22, top: 16 }] },
    { ch: "walls", name: "Hiding behind it", h: 0, target: { x: 50, y: 0, w: 4 }, vmax: 30, shot: [11, 22.27], walls: [{ x: 43, top: 11 }] },
    { ch: "walls", name: "Under the roof", h: 0, target: { x: 60, y: 0, w: 4 }, vmax: 30, shot: [25, 11.76], roofs: [{ y: 9, x1: 15, x2: 72 }] },
    { ch: "walls", name: "Over, then under", h: 0, target: { x: 58, y: 0, w: 3 }, vmax: 30, shot: [20, 14.21], walls: [{ x: 14, top: 6 }], roofs: [{ y: 13, x1: 20, x2: 68 }] },
    { ch: "walls", name: "Mind the gap", h: 5, target: { x: 58, y: 8, w: 3 }, vmax: 30, shot: [18, 16.72], gates: [{ x: 32, y: 19, r: 2 }] },

    { ch: "hoop", name: "Light it up", h: 0, target: { x: 50, y: 0, w: 4 }, vmax: 30, shot: [15.65, 15.65], hoop: { x: 20, y: 12, r: 2 } },
    { ch: "hoop", name: "On the way down", h: 0, target: { x: 60, y: 0, w: 4 }, vmax: 30, shot: [14.85, 19.8], hoop: { x: 45, y: 15, r: 2 } },
    { ch: "hoop", name: "Tower and hoop", h: 15, target: { x: 50, y: 0, w: 3 }, vmax: 30, shot: [16.45, 9.95], hoop: { x: 15, y: 20, r: 1.5 } },
    { ch: "hoop", name: "Hoop, then wall", h: 0, target: { x: 55, y: 0, w: 3 }, vmax: 30, shot: [15.27, 17.65], hoop: { x: 18, y: 14, r: 1.5 }, walls: [{ x: 42, top: 10 }] },

    { ch: "shield", name: "Wait for it", h: 0, target: { x: 45, y: 0, w: 4 }, vmax: 28, shot: [10, 22.05], shield: [[0, 4]] },
    { ch: "shield", name: "Beat the shield", h: 0, target: { x: 50, y: 0, w: 4 }, vmax: 30, shot: [27, 9.07], shield: [[2, INF]] },
    { ch: "shield", name: "High and slow", h: 12, target: { x: 55, y: 6, w: 3 }, vmax: 28, shot: [12, 21.15], shield: [[0, 4.2]] },
    { ch: "shield", name: "Low and fast", h: 5, target: { x: 50, y: 0, w: 3 }, vmax: 30, shot: [23, 8.35], shield: [[2.4, INF]], walls: [{ x: 28, top: 6 }] },
    { ch: "shield", name: "Half a second", h: 0, target: { x: 48, y: 0, w: 3 }, vmax: 30, shot: [14.77, 15.93], shield: [[0, 3], [3.5, INF]], hoop: { x: 15, y: 11, r: 2 } },

    { ch: "window", name: "Open window", h: 0, target: { x: 50, y: 0, w: 4 }, vmax: 30, shot: [17.14, 14.29], gates: [{ x: 30, y: 10, r: 2, open: [1.5, 2] }] },
    { ch: "window", name: "Down the hatch", h: 0, target: { x: 50, y: 0, w: 4 }, vmax: 30, shot: [12.5, 19.6], walls: [{ x: 28, top: 12 }], roofs: [{ y: 12, x1: 28, x2: 66, hatch: { x: 40.5, r: 2.5, open: [3, 3.5] } }] },
    { ch: "window", name: "Tower to tower", h: 10, target: { x: 60, y: 6, w: 3 }, vmax: 30, shot: [15.56, 17.86], gates: [{ x: 35, y: 25, r: 2, open: [2, 2.5] }] },
    { ch: "window", name: "The lot", h: 8, target: { x: 64, y: 4, w: 3 }, vmax: 30, shot: [16, 18.6], hoop: { x: 12, y: 19, r: 2 }, gates: [{ x: 44, y: 22, r: 2, open: [2.5, 3] }], shield: [[0, 3.8]] }
  ];
  let n = 0;
  LEVELS.forEach((l, i) => {
    l.i = i;
    l.label = l.ch === "practice" ? "P" + (i + 1) : String(++n);
    l.chapter = CHAPTERS.find(c => c.id === l.ch);
  });
  const api = { CHAPTERS, LEVELS };
  if (typeof module !== "undefined") module.exports = api; else root.Campaign = api;
})(typeof window !== "undefined" ? window : globalThis);
