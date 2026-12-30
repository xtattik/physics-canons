# Physics Cannons

A projectile motion game for physics and maths. Fire a cannon at a hay bale over walls, under roofs, through flaming hoops and past timed shields.

Three ways to aim: an angle and speed, x and y velocities, or the equation of a parabola (y = ax² + bx + c).

Plain HTML, CSS and JavaScript with no build step. Open `index.html` to play.

## Hosting

Cloudflare Workers static site. The Worker must be named `physics-canons` (it matches `name` in `wrangler.jsonc`). Files in `.assetsignore` are not published.

## Files

- `rules.js`: the physics, what a shot hits, and the feedback messages. No air resistance, g = 9.8, worked out exactly so hand calculations match.
- `levels.js`: the campaign. Each level is one line, with a working shot that the tests check.
- `draw.js`: the scene. `app.js`: the screen and controls.
- Tests: `node --test tests/rules.test.js`

## Teacher links

`?level=1` to `26` (or `P1` to `P4` for the guided shots), `&aim=angle`, `xy` or `eq`, `&measure=on`, `&trail=on` or `off`.
