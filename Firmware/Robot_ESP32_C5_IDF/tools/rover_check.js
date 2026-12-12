// Rover Route level checker (rover_core.js). For every level:
//   - with no cubes the rover must not make it (no star);
//   - the level's own solution must earn three stars (a guard level: the
//     patrol through, every crystal) -- and robustly: the share of placements with the cubes nudged (up to
//     NUDGE_M each way, turned up to NUDGE_DEG) that still earn them;
//   - random placements of the level's cubes near the way: how often they
//     make it at all (a puzzle: rare).
// Usage: node tools/rover_check.js [level id | all] [nudges]
global.window = {};
require("../main/littlefs_image/rover_core.js");
const C = window.Lynx.roverCore;
const only = process.argv[2] && process.argv[2] !== "all" ? process.argv[2] : null;
const N = +(process.argv[3] || 200);
const NUDGE_M = 0.015;
const NUDGE_DEG = 4;

let seed = 4242;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const deg = (r) => ((r * 180) / Math.PI).toFixed(0);
const show = (cubes) => cubes.map((c) => `${c.tag}@(${c.x.toFixed(2)},${c.y.toFixed(2)}${c.yaw ? " " + deg(c.yaw) + "deg" : ""}${typeof c.heading === "number" ? " ->" + deg(c.heading) : ""}${c.n > 1 ? " x" + c.n : ""})`).join(" ");
const expand = (cubes) => cubes.flatMap((c) => Array.from({ length: c.n || 1 }, (_, k) => ({ ...c, n: 1, level: k })));

let bad = 0;
C.LEVELS.forEach((L0) => {
  if (only && L0.id !== only) return;
  const out = [];
  const none = C.plan(L0, []);
  if (C.stars(L0, none)) {
    out.push("  !! makes it with no cubes");
    bad++;
  }
  out.push(`  no cubes: ${none.end.end} at t=${none.end.t.toFixed(1)}`);
  if (!L0.solution || !L0.solution.length) {
    out.push("  (no solution given)");
  } else {
    const L = L0;
    const r = C.plan(L, expand(L.solution));
    const st = C.stars(L, r);
    out.push(`  solution: ${show(L.solution)} -> ${r.end.end} t=${r.end.t.toFixed(1)} crystals ${r.picked.size}/${(L.crystals || []).length} signs ${r.used.size} stars ${st}`);
    if (st < 3) bad++;
    let ok = 0;
    let any = 0;
    for (let k = 0; k < N; k++) {
      const nud = L.solution.map((c) => ({
        ...c,
        x: c.x + (rnd() * 2 - 1) * NUDGE_M,
        y: c.y + (rnd() * 2 - 1) * NUDGE_M,
        yaw: (c.yaw || 0) + ((rnd() * 2 - 1) * NUDGE_DEG * Math.PI) / 180,
        heading: typeof c.heading === "number" ? c.heading + ((rnd() * 2 - 1) * NUDGE_DEG * Math.PI) / 180 : null,
      }));
      const s = C.stars(L, C.plan(L, expand(nud)));
      if (s === 3) ok++;
      if (s) any++;
    }
    out.push(`  nudged: 3 stars ${((100 * ok) / N).toFixed(0)}%, made it ${((100 * any) / N).toFixed(0)}%`);
    if (ok < N * 0.8) {
      out.push("  !! not robust");
      bad++;
    }
  }
  // random placements, in the field
  let made = 0;
  const R = 1000;
  for (let k = 0; k < R; k++) {
    const cubes = L0.tags.map((tag) => ({ tag, x: -0.1 + rnd() * 1.2, y: -0.45 + rnd() * 0.9, yaw: rnd() * Math.PI / 2, heading: rnd() * 6.283 - 3.14 }));
    if (C.stars(L0, C.plan(L0, cubes))) made++;
  }
  out.push(`  random placements that make it: ${((100 * made) / R).toFixed(1)}%`);
  console.log(`${L0.id} -- ${L0.name}`);
  console.log(out.join("\n"));
});
console.log(bad ? `${bad} problem(s)` : "all good");
process.exit(bad ? 1 : 0);
