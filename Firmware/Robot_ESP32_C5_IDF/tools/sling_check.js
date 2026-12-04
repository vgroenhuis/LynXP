// Star Sling level checker (sling_core.js). For every level:
//   - with no cubes the probe must not dock;
//   - random placements of the level's cubes: how often they dock (a
//     puzzle: rarely), and with all the dust;
//   - a search (hill climbing from random starts) for a flight that docks
//     with all the dust: the level's three stars must be within reach --
//     and the docking robustly: with every cube nudged by about JIT cells
//     (cubes are set down by hand, and seen a few mm off), most of the
//     flights still dock (all the dust too: that may take more care).
// Usage: node tools/sling_check.js [level id | all] [random trials] [climbs]
// Placements print as tag@(x,y) in cells ("^": stacked on the one before).
global.window = {};
require("../main/littlefs_image/sling_core.js");
const C = window.Lynx.slingCore;
const only = process.argv[2] && process.argv[2] !== "all" ? process.argv[2] : null;
const N = +(process.argv[3] || 3000);
const CLIMBS = +(process.argv[4] || 120);
const JIT = +(process.env.JIT || 0.12); // cells
const ROBUST = +(process.env.ROBUST || 0.6); // of the nudged flights: docked

let seed = 12345;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd());

const okSpot = (L, c, others) =>
  c.x > 0.4 && c.y > 0.4 && c.x < C.COLS - 0.4 && c.y < C.ROWS - 0.4 &&
  Math.hypot(c.x - L.launch.x, c.y - L.launch.y) > 0.9 &&
  Math.hypot(c.x - L.dock.x, c.y - L.dock.y) > L.dock.r + 0.5 &&
  !others.some((o) => o !== c && !c.level && !o.level && Math.hypot(o.x - c.x, o.y - c.y) < 0.85);

function randomCubes(L, all) {
  const out = [];
  L.tags.forEach((tag) => {
    if (!all && rnd() < 0.15) return; // left out
    if (out.length && rnd() < 0.15 && !C.KINDS[tag].hole) {
      const base = out[Math.floor(rnd() * out.length)];
      if (!C.KINDS[base.tag].hole && !base.level) return out.push({ tag, x: base.x, y: base.y, level: 1, on: base });
    }
    for (let k = 0; k < 30; k++) {
      const c = { tag, x: 0.4 + rnd() * (C.COLS - 0.8), y: 0.4 + rnd() * (C.ROWS - 0.8), level: 0 };
      if (okSpot(L, c, out)) return out.push(c);
    }
  });
  return out;
}
const run = (L, cubes) => C.fly(L, C.bodiesFrom(cubes));
const value0 = (L, r) => (r.end === "dock" ? 20 - r.t * 0.1 : -r.near) + r.dust.length * 1.5;
const K = 10; // nudged flights per placement
function nudged(cubes) {
  const out = cubes.map((c) => ({ ...c }));
  out.forEach((c) => c.on && (c.on = out[cubes.indexOf(c.on)]));
  out.forEach((c) => {
    if (c.on) return;
    c.x += gauss() * JIT;
    c.y += gauss() * JIT;
  });
  out.forEach((c) => c.on && ((c.x = c.on.x), (c.y = c.on.y)));
  return out;
}
// how robust: the share of nudged flights that dock (and with all the dust)
function robust(L, cubes, k0 = K) {
  let n = 0;
  let all = 0;
  for (let k = 0; k < k0; k++) {
    const r = run(L, nudged(cubes));
    if (r.end === "dock") n++;
    if (r.end === "dock" && r.dust.length === L.dust.length) all++;
  }
  return { dock: n / k0, all: all / k0 };
}
const value = (L, r, cubes) => {
  const v = value0(L, r);
  if (r.end !== "dock" || r.dust.length !== L.dust.length) return v;
  const q = robust(L, cubes);
  return v + 10 * q.dock + 3 * q.all;
};

function climb(L) {
  let cubes = randomCubes(L, false);
  let r = run(L, cubes);
  let v = value(L, r, cubes);
  for (let i = 0; i < 160; i++) {
    const next = cubes.map((c) => ({ ...c }));
    next.forEach((c) => c.on && (c.on = next[cubes.indexOf(c.on)]));
    const c = next[Math.floor(rnd() * next.length)];
    if (!c) break;
    const s = i < 80 ? 1 : 0.35;
    const base = c.on || c;
    base.x += gauss() * s;
    base.y += gauss() * s;
    next.forEach((o) => o.on === base && ((o.x = base.x), (o.y = base.y)));
    if (!okSpot(L, base, next)) continue;
    const r2 = run(L, next);
    const v2 = value(L, r2, next);
    if (v2 >= v) [cubes, r, v] = [next, r2, v2];
  }
  return { cubes, r, v };
}

const fmt = (c) => `${c.level ? "^" : ""}${c.tag}@(${c.x.toFixed(1)},${c.y.toFixed(1)})`;
let bad = 0;
C.LEVELS.forEach((L) => {
  if (only && L.id !== only) return;
  const none = run(L, []);
  let docked = 0;
  let full = 0;
  for (let i = 0; i < N; i++) {
    const r = run(L, randomCubes(L, false));
    if (r.end === "dock") docked++;
    if (r.end === "dock" && r.dust.length === L.dust.length) full++;
  }
  const found = [];
  let wins = 0;
  for (let i = 0; i < CLIMBS; i++) {
    const b = climb(L);
    if (b.r.end === "dock") wins++;
    found.push(b);
  }
  // the best few, measured again more closely: the most robust of them
  found.sort((a, b) => b.v - a.v);
  let best = found[0];
  let rob = { dock: 0, all: 0 };
  found.slice(0, 8).forEach((b) => {
    if (b.r.end !== "dock" || b.r.dust.length !== L.dust.length) return;
    const q = robust(L, b.cubes, 60);
    if (q.dock + q.all * 0.3 > rob.dock + rob.all * 0.3) [best, rob] = [b, q];
  });
  const three = best.r.end === "dock" && best.r.dust.length === L.dust.length && rob.dock >= ROBUST;
  if (none.end === "dock" || !three) bad++;
  console.log(
    `${L.id.padEnd(8)} none: ${none.end}${none.what !== undefined ? "/" + none.what : ""}  random: docked ${((100 * docked) / N).toFixed(1)}%, all dust ${((100 * full) / N).toFixed(2)}%` +
      `  climbs docked ${wins}/${CLIMBS}  best: ${best.r.end} ${best.r.dust.length}/${L.dust.length} dust ${best.r.t.toFixed(1)} s, nudged: ${(rob.dock * 100).toFixed(0)}% dock, ${(rob.all * 100).toFixed(0)}% all dust  ${best.cubes.map(fmt).join(" ")}${three ? "" : "  <-- NO ROBUST 3-STAR FLIGHT FOUND"}`,
  );
});
process.exit(bad ? 1 : 0);
