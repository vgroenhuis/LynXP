// Star Sling's core: the levels and the flight (no drawing, no cubes) -- so
// the game (game_sling.js) and the level checker (tools/sling_check.js) fly
// the very same probe.
//
// A field of COLS x ROWS cells lies on the floor in front of the robot: x
// across (0 the left edge .. COLS the right), y away from the robot (0 the
// near edge .. ROWS the far one). Everything here is in cells and seconds;
// the game scales a cell to the cubes (5 cm).
//
// The probe leaves the launcher at a fixed heading and speed and coasts:
// only gravity steers it. Bodies {kind, x, y, m} pull it (m > 0) or push it
// away (m < 0) with G m / (d^2 + EPS^2); it crashes into a body's surface, a
// sun or a rock, is lost off the field's edge, and docks in the dock. A pair
// of wormholes (kinds 4 and 5, both on the field) moves it from one to the
// other, velocity and all.
//
// The cubes (tag % 6) are the bodies:
//   0 Moon (mass 1)   1 Planet (2.5)   2 Gas giant (5)
//   3 Repeller (-2.5: pushes)   4 / 5 Wormhole A / B (no mass)
// Cubes stacked add up: a body's mass is the sum of the cubes in its stack.

window.Lynx = window.Lynx || {};

(function (Lynx) {
  const COLS = 10;
  const ROWS = 12;
  const G = 2.4; // cells^3 / s^2 per unit of mass
  const EPS = 0.45; // softening: the pull at the very centre stays finite
  const DT = 1 / 240;
  const SAMPLE = 4; // a path point every 4 steps (60 a second)
  const MAX_T = 14; // s: then it's drifted off for good
  const PROBE_R = 0.12;
  const DUST_R = 0.5;
  const HOLE_R = 0.38; // a wormhole's mouth
  const MARGIN = 0.6; // past the field's edge this far: lost

  const KINDS = [
    { key: "moon", name: "Moon", m: 1, color: [205, 210, 225] },
    { key: "planet", name: "Planet", m: 2.5, color: [90, 170, 255] },
    { key: "giant", name: "Gas giant", m: 5, color: [255, 170, 90] },
    { key: "repel", name: "Repeller", m: -2.5, color: [255, 90, 200] },
    { key: "holeA", name: "Wormhole A", m: 0, hole: true, color: [150, 120, 255] },
    { key: "holeB", name: "Wormhole B", m: 0, hole: true, color: [120, 255, 220] },
  ];
  // a body's surface (cells): a cube is 0.8 of a cell across, a heavy body a bit more
  const radiusOf = (m) => 0.4 + 0.05 * Math.min(Math.abs(m), 6);

  // The levels. launch: {x, y, a (heading, degrees: 0 straight away from the
  // robot, 90 to the right), v (cells/s)}; dock {x, y, r}; dust [[x, y]...]
  // (three stars of dust); suns [{x, y, m, r}] (pull, burn); rocks [{x, y, r}]
  // (no pull, just hard); tags: the cubes the level is for (others are left
  // out of the flight and shown dim); par: launches for the third star.
  const LEVELS = [
    {
      id: "bend", name: "First Bend", tags: [0], par: 3,
      blurb: "Put the Moon (cube 0) beside the probe's path: its pull bends the flight into the dock",
      launch: { x: 2, y: 0.8, a: 0, v: 3 },
      dock: { x: 6.5, y: 10.5, r: 0.7 },
      dust: [[2.5, 3.6], [3.7, 6], [4.8, 8.1]],
    },
    {
      id: "rock", name: "The Rock", tags: [0, 1], par: 3,
      blurb: "A rock in the way: bend round it -- the Planet (cube 1) pulls harder",
      launch: { x: 5, y: 0.8, a: 0, v: 3 },
      dock: { x: 6.5, y: 10.8, r: 0.7 },
      rocks: [{ x: 5, y: 5.6, r: 0.9 }],
      dust: [[5.5, 3.4], [6.3, 5.8], [6.8, 8.1]],
    },
    {
      id: "turn", name: "Sharp Turn", tags: [2], par: 3,
      blurb: "The Gas giant (cube 2) pulls hardest of all: turn the probe away from the rocks, up to the dock",
      launch: { x: 1, y: 1.5, a: 90, v: 3 },
      dock: { x: 6, y: 9.5, r: 0.8 },
      rocks: [{ x: 8.5, y: 1.5, r: 0.6 }, { x: 8.5, y: 2.7, r: 0.6 }],
      dust: [[3.7, 1.9], [5.7, 4.5], [6.1, 6.8]],
    },
    {
      id: "sun", name: "Too Close to the Sun", tags: [3], par: 3,
      blurb: "A sun drags the probe in -- the Repeller (cube 3) pushes, where everything else pulls",
      launch: { x: 4, y: 0.8, a: 0, v: 3 },
      dock: { x: 4, y: 11, r: 0.7 },
      suns: [{ x: 5.8, y: 6, m: 3, r: 0.8 }],
      dust: [[4, 3], [3.3, 6.2], [3.8, 9]],
    },
    {
      id: "worm", name: "Wormhole", tags: [4, 5], par: 3,
      blurb: "The dock is walled in by rocks: one wormhole (cube 4 or 5) on the path, the other inside the ring -- in at one, out at the other",
      launch: { x: 2, y: 0.8, a: 0, v: 3 },
      dock: { x: 7.5, y: 9, r: 0.6 },
      rocks: ring(7.5, 9, 1.9, 13, 0.42),
      dust: [[2, 4], [2, 7], [7.5, 8.1]],
    },
    {
      id: "stack", name: "Heavy Moon", tags: [0, 1], par: 3,
      blurb: "Not enough pull? Stack the cubes: a stack's mass is all of its cubes together",
      launch: { x: 9, y: 1.5, a: -90, v: 2.4 },
      dock: { x: 8.5, y: 8, r: 0.9 },
      rocks: [{ x: 9.4, y: 4.6, r: 0.45 }, { x: 8.4, y: 4.6, r: 0.45 }, { x: 7.4, y: 4.6, r: 0.45 }, { x: 6.4, y: 4.6, r: 0.45 }],
      dust: [[7, 2.2], [5.7, 4.5], [6.7, 6.4]],
    },
    {
      id: "twins", name: "Twin Suns", tags: [0, 3], par: 3,
      blurb: "Two suns, one narrow way between them",
      launch: { x: 5, y: 0.8, a: 0, v: 3.2 },
      dock: { x: 8.5, y: 11, r: 0.6 },
      suns: [{ x: 3.4, y: 6, m: 2.5, r: 0.7 }, { x: 6.6, y: 6, m: 2.5, r: 0.7 }],
      dust: [[5, 4], [5, 8], [7.5, 10]],
    },
    {
      id: "belt", name: "Asteroid Belt", tags: [0, 1, 2], par: 3,
      blurb: "A belt of rocks with one gap -- and not where the probe is heading",
      launch: { x: 2, y: 0.8, a: 10, v: 3.2 },
      dock: { x: 7.5, y: 10.8, r: 0.7 },
      rocks: [0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 8.5, 9.5].map((x, i) => ({ x, y: 6 + (i % 2) * 0.3, r: 0.5 })),
      dust: [[3.3, 3.2], [5.4, 4.8], [7.3, 7.1]],
    },
    {
      id: "back", name: "Return to Sender", tags: [1, 2, 3], par: 3,
      blurb: "The dock is back beside the launcher: send the probe out and swing it home",
      launch: { x: 2.5, y: 0.8, a: 0, v: 3.4 },
      dock: { x: 7.5, y: 1.2, r: 0.7 },
      rocks: [{ x: 5, y: 0.6, r: 0.5 }, { x: 5, y: 1.6, r: 0.5 }, { x: 5, y: 2.6, r: 0.5 }, { x: 5, y: 3.6, r: 0.5 }],
      dust: [[3.6, 3.9], [6.5, 4.4], [7.8, 3.6]],
    },
    {
      id: "tour", name: "Grand Tour", tags: [0, 1, 2, 3, 4, 5], par: 4,
      blurb: "Every cube, a sun and a dock behind the rocks: the long way round",
      launch: { x: 5, y: 0.8, a: -20, v: 3.2 },
      dock: { x: 9, y: 11.2, r: 0.55 },
      suns: [{ x: 5, y: 6.5, m: 2.5, r: 0.7 }],
      rocks: [{ x: 8, y: 9.5, r: 0.5 }, { x: 9, y: 9.5, r: 0.5 }, { x: 7.3, y: 10.3, r: 0.45 }],
      dust: [[3.5, 4.7], [3.6, 8.8], [5.8, 10.8]],
    },
  ];
  function ring(cx, cy, R, n, r) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * Math.PI;
      out.push({ x: cx + R * Math.cos(a), y: cy + R * Math.sin(a), r });
    }
    return out;
  }

  // The cubes on the field -> bodies: [{x, y, tag}] (tag % 6 is the kind;
  // level: 0 on the floor, 1+ stacked) -- a stack becomes one body with all
  // its cubes' mass. A cube seen stacked with nothing seen under it counts
  // twice (the one underneath is the same kind: it can't be told apart).
  function bodiesFrom(cubes, allowed) {
    const out = [];
    const holes = {};
    const near = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < 0.55;
    const list = cubes.filter((c) => !allowed || allowed.includes(c.tag % 6));
    list.forEach((c) => {
      const kind = c.tag % 6;
      const K = KINDS[kind];
      if (K.hole) {
        if (!holes[kind]) holes[kind] = { kind, x: c.x, y: c.y, m: 0, hole: true, n: 1 };
        return;
      }
      const under = c.level >= 1 && !list.some((o) => o !== c && near(o, c) && (o.level || 0) < c.level);
      const m = K.m * (under ? 2 : 1);
      const b = out.find((o) => near(o, c));
      if (b) {
        b.x = (b.x * b.n + c.x) / (b.n + 1);
        b.y = (b.y * b.n + c.y) / (b.n + 1);
        b.n++;
        b.m += m;
        b.kinds.push(kind);
      } else out.push({ kind, kinds: [kind], x: c.x, y: c.y, m, n: under ? 2 : 1 });
    });
    out.forEach((b) => (b.r = radiusOf(b.m)));
    if (holes[4] && holes[5]) {
      holes[4].to = holes[5];
      holes[5].to = holes[4];
    }
    [holes[4], holes[5]].forEach((h) => h && out.push(h));
    return out;
  }

  // Flies the probe. -> {path: [[x, y, t]...], end: "dock" | "crash" | "lost"
  // | "time", t, dust: [indices picked up, in order], at: where it ended,
  // what: what it hit, jumps: [path indices where it went through a wormhole]}
  // opts.maxT: stop early (the preview), opts.noDock
  function fly(L, bodies, opts = {}) {
    const maxT = opts.maxT || MAX_T;
    let x = L.launch.x;
    let y = L.launch.y;
    const a = (L.launch.a * Math.PI) / 180;
    let vx = L.launch.v * Math.sin(a);
    let vy = L.launch.v * Math.cos(a);
    const pullers = bodies.filter((b) => b.m).concat((L.suns || []).map((s) => ({ ...s, sun: true })));
    const solid = bodies.filter((b) => !b.hole).concat((L.suns || []).map((s) => ({ ...s, sun: true })), (L.rocks || []).map((r) => ({ ...r, rock: true })));
    const holes = bodies.filter((b) => b.hole && b.to);
    const dust = (L.dust || []).map(() => false);
    const got = [];
    const path = [[x, y, 0]];
    const jumps = [];
    let near = Infinity; // closest to the dock (the checker's guide)
    let cool = null; // the hole just left (no going back in until clear of it)
    function acc(px, py) {
      let ax = 0;
      let ay = 0;
      pullers.forEach((b) => {
        const dx = b.x - px;
        const dy = b.y - py;
        const d2 = dx * dx + dy * dy + EPS * EPS;
        const f = (G * b.m) / (d2 * Math.sqrt(d2));
        ax += f * dx;
        ay += f * dy;
      });
      return [ax, ay];
    }
    let [ax, ay] = acc(x, y);
    let t = 0;
    for (let i = 1; t < maxT; i++) {
      // velocity Verlet
      x += vx * DT + 0.5 * ax * DT * DT;
      y += vy * DT + 0.5 * ay * DT * DT;
      const [nx, ny] = acc(x, y);
      vx += 0.5 * (ax + nx) * DT;
      vy += 0.5 * (ay + ny) * DT;
      ax = nx;
      ay = ny;
      t = i * DT;
      if (i % SAMPLE === 0) path.push([x, y, t]);
      const end = (what, kind) => {
        path.push([x, y, t]);
        return { path, end: what, t, dust: got, at: { x, y }, what: kind, jumps, near };
      };
      for (let k = 0; k < dust.length; k++) {
        if (!dust[k] && Math.hypot(L.dust[k][0] - x, L.dust[k][1] - y) < DUST_R) {
          dust[k] = true;
          got.push(k);
        }
      }
      const dd = Math.hypot(L.dock.x - x, L.dock.y - y);
      if (dd < near) near = dd;
      if (!opts.noDock && dd < L.dock.r) return end("dock");
      for (const s of solid) {
        if (Math.hypot(s.x - x, s.y - y) < s.r + PROBE_R) return end("crash", s.rock ? "rock" : s.sun ? "sun" : s.kind);
      }
      if (cool && Math.hypot(cool.x - x, cool.y - y) > HOLE_R + 0.35) cool = null;
      for (const h of holes) {
        if (h !== cool && Math.hypot(h.x - x, h.y - y) < HOLE_R) {
          // out of the other one, a little way along the flight (clear of its mouth)
          const sp = Math.hypot(vx, vy) || 1;
          x = h.to.x + (vx / sp) * 0.05;
          y = h.to.y + (vy / sp) * 0.05;
          cool = h.to;
          path.push([NaN, NaN, t]); // (a break in the trail)
          path.push([x, y, t]);
          jumps.push(path.length - 1);
          [ax, ay] = acc(x, y);
          break;
        }
      }
      if (x < -MARGIN || y < -MARGIN || x > COLS + MARGIN || y > ROWS + MARGIN) return end("lost");
    }
    path.push([x, y, t]);
    return { path, end: opts.maxT ? "preview" : "time", t, dust: got, at: { x, y }, jumps, near };
  }

  Lynx.slingCore = { COLS, ROWS, KINDS, LEVELS, G, PROBE_R, DUST_R, HOLE_R, radiusOf, bodiesFrom, fly };
})(window.Lynx);
