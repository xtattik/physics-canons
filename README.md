# Physics Cannons

A projectile motion game for physics and maths. Fire a cannon at a hay bale over walls, under roofs, through flaming hoops and past timed shields.

Three ways to aim: an angle and speed, x and y velocities, or the equation of a parabola (y = ax² + bx + c).

Plain HTML, CSS and JavaScript with no build step. Open `index.html` to play.

## Hosting

Cloudflare Workers static site. The Worker must be named `physics-canons` (it matches `name` in `wrangler.jsonc`). Files in `.assetsignore` are not published.
