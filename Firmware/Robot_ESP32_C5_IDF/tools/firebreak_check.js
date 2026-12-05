// Firebreak level checker (firebreak_core.js). For every level:
//   - with no cubes the village must burn (no star);
//   - random placements of the level's cubes: how often they earn 1 / 2 / 3
//     stars (a puzzle: three should be rare);
//   - a search (hill climbing from random starts) for three stars with the
//     cubes standing still (no water drops, the crew never moved): the
//     level's three stars must be within reach without the live tricks --
//     and robustly: the share of the placements one cell off (any one cube
//     nudged to a neighbouring cell) that still earn them is printed.
// Usage: node tools/firebreak_check.js [level id | all] [random trials] [climbs]
// Placements print as tag@(x,y) in cells ("^": stacked on another cube).
global.window = {};
require("../main/littlefs_image/firebreak_core.js");
const C = window.Lynx.firebreakCore;
const only = process.argv[2] && process.argv[2] !== "all" ? process.argv[2] : null;
const N = +(process.argv[3] || 2000);
const CLIMBS = +(process.argv[4] || 60);

let seed = 12345;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const ri = (n) => Math.floor(rnd() * n);

function randomCubes(L) {
  return L.tags.map((tag) => ({ tag, x: ri(C.COLS) + 0.5, y: ri(C.ROWS) + 0.5, level: 0 }));
}
// a cube on another one's cell stands on it (the later one)
function stackUp(cubes) {
  cubes.forEach((c, i) => (c.level = cubes.slice(0, i).some((o) => Math.floor(o.x) === Math.floor(c.x) && Math.floor(o.y) === Math.floor(c.y)) ? 1 : 0));
  return cubes;
}
const score = (L, cubes) => {
  const r = C.simulate(L, stackUp(cubes));
  return { r, v: r.stars * 1000 + r.saved * 100 + r.forestLeft * 50 };
};
const show = (cubes) => cubes.map((c) => `${c.tag}${c.level ? "^" : ""}@(${Math.floor(c.x)},${Math.floor(c.y)})`).join(" ");

function climb(L) {
  let cur = randomCubes(L);
  let best = score(L, cur);
  for (let k = 0; k < 400; k++) {
    const next = cur.map((c) => ({ ...c }));
    const c = next[ri(next.length)];
    if (rnd() < 0.3) {
      c.x = ri(C.COLS) + 0.5;
      c.y = ri(C.ROWS) + 0.5;
    } else {
      c.x = Math.min(C.COLS - 0.5, Math.max(0.5, c.x + ri(5) - 2));
      c.y = Math.min(C.ROWS - 0.5, Math.max(0.5, c.y + ri(5) - 2));
    }
    const s = score(L, next);
    if (s.v >= best.v) {
      cur = next;
      best = s;
    }
  }
  return { cubes: cur, ...best };
}
function robustness(L, cubes) {
  let n = 0;
  let ok = 0;
  cubes.forEach((c, i) => {
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
      const x = c.x + dx;
      const y = c.y + dy;
      if (x < 0 || y < 0 || x > C.COLS || y > C.ROWS) return;
      const next = cubes.map((o, j) => (j === i ? { ...o, x, y } : { ...o }));
      n++;
      if (score(L, next).r.stars === 3) ok++;
    });
  });
  return n ? ok / n : 1;
}

// the map after the fire: x burnt, o cleared, w soaked, H / h a house standing / lost, T forest left
function picture(L, cubes) {
  const r = C.simulate(L, stackUp(cubes.map((c) => ({ ...c })))).S;
  const rows = [];
  for (let y = C.ROWS - 1; y >= 0; y--) {
    let row = "";
    for (let x = 0; x < C.COLS; x++) {
      const i = C.idx(x, y);
      const t = r.type[i];
      const cube = cubes.find((c) => Math.floor(c.x) === x && Math.floor(c.y) === y);
      if (cube) row += String(cube.tag);
      else if (t === C.WATER) row += "~";
      else if (t === C.BARE) row += "#";
      else if (r.st[i] === 3) row += "o";
      else if (t === C.HOUSE) row += r.st[i] ? "h" : "H";
      else if (r.st[i]) row += "x";
      else if (r.wet[i]) row += "w";
      else row += t === C.FOREST ? "T" : ".";
    }
    rows.push("    " + row);
  }
  return rows.join("\n");
}
const TRY = process.env.TRY ? JSON.parse(process.env.TRY) : null; // [{tag, x, y}]: show this placement

let bad = 0;
C.LEVELS.forEach((L) => {
  if (only && L.id !== only) return;
  const none = C.simulate(L, []);
  const counts = [0, 0, 0, 0];
  for (let k = 0; k < N; k++) counts[score(L, randomCubes(L)).r.stars]++;
  let best = null;
  for (let k = 0; k < CLIMBS; k++) {
    const c = climb(L);
    if (!best || c.v > best.v) best = c;
  }
  const rob = best.r.stars === 3 ? robustness(L, best.cubes) : 0;
  const problems = [];
  if (none.stars > 0) problems.push("no cubes earns a star");
  if (best.r.stars < 3) problems.push("no 3-star placement found");
  if (best.r.stars === 3 && rob < 0.25) console.log(`  (${L.id}: 3 stars only on a knife edge: robust ${(100 * rob).toFixed(0)}%)`);
  if (problems.length) bad++;
  const pct = (n) => ((100 * n) / N).toFixed(1) + "%";
  console.log(
    `${L.id.padEnd(7)} no cubes: ${none.saved}/${none.houses} houses, ${(100 * none.forestLeft).toFixed(0)}% forest, ${none.S.tick} ticks | random: 0* ${pct(counts[0])} 1* ${pct(counts[1])} 2* ${pct(counts[2])} 3* ${pct(counts[3])}` +
      ` | best: ${best.r.stars}* ${best.r.saved}/${best.r.houses} ${(100 * best.r.forestLeft).toFixed(0)}% (need ${(100 * L.forest).toFixed(0)}%) ${show(best.cubes)} robust ${(100 * rob).toFixed(0)}%` +
      (problems.length ? `  <-- ${problems.join("; ")}` : ""),
  );
  if (process.env.SHOW) console.log(picture(L, best.cubes));
  if (TRY) {
    const t = TRY.map((c) => ({ level: 0, ...c, x: c.x + 0.5, y: c.y + 0.5 }));
    const r = score(L, t).r;
    console.log(`  try ${show(t)}: ${r.stars}* ${r.saved}/${r.houses} ${(100 * r.forestLeft).toFixed(0)}%`);
    console.log(picture(L, t));
  }
});
process.exit(bad ? 1 : 0);
