# Physics Cannons

A projectile motion game for physics and maths. Fire a cannon at a hay bale over walls, under roofs, through flaming hoops and past timed shields.

Three ways to aim: an angle and speed, x and y velocities, or the equation of a parabola (y = ax² + bx + c).

Plain HTML, CSS and JavaScript with no build step. Open `index.html` to play.

## Hosting

Cloudflare Workers static site. The Worker must be named `physics-canons` (it matches `name` in `wrangler.jsonc`). Files in `.assetsignore` are not published.

## Games

- **Solo campaign:** 4 guided shots and 26 levels, fewest shots wins.
- **One-shot challenge:** 5 or 8 random levels, one shot each, points equal to the level number. A code repeats the same levels.
- **Two players:** take turns on one screen, first to 3 hits. The aiming method can change every turn.

## Files

- `rules.js`: the physics, what a shot hits, and the feedback messages. No air resistance, g = 9.8, worked out exactly so hand calculations match.
- `levels.js`: the campaign. Each level is one line, with a working shot that the tests check.
- `random.js`: random challenge levels (built from a working shot, then checked), worked solutions, and two-player battlefields.
- `draw.js`: the scene. `app.js`: the screen and controls.
- Tests: `node --test tests/rules.test.js`

## Teacher links

`?level=1` to `26` (or `P1` to `P4` for the guided shots), `&aim=angle`, `xy` or `eq`, `&measure=on`, `&trail=on` or `off`.

`?challenge=1234` gives everyone the same challenge (`&rounds=8` for the longer one). `?game=two` opens two players.
