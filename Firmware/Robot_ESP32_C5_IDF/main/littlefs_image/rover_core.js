// Rover Route's core: the levels and the rover's route (no drawing, no cubes
// seen, no robot) -- so the game (game_rover.js) and the level checker
// (tools/rover_check.js) drive the very same route.
//
// The robot is the rover. It drives itself: straight ahead from where it
// stands, at a steady pace, until a cube -- a road sign -- stands in its way.
// The cubes are set down by hand while the rover waits at the start; what
// each one does (tag % 6):
//   0 Left     a quarter turn left -- lined up with the cube's sides: turn
//              the cube and the rover turns that much more or less
//   1 Right    the same, to the right
//   2 Wait     stops 2 s (stacked: 2 s a cube), then drives round the cube
//              (keeping it on its left) and on the way it was going
//   3 U-turn   a quarter turn left, UTURN_W across, a quarter turn left
//              again: back the way it came on a lane 30 cm over (lined up
//              with the cube's sides)
//   4 Orbit    drives once round the cube (stacked: once a cube) and on the
//              way it was going; in a guard level it keeps going round
//   5 Arrow    on along the cube's arrow: a directional cube (CAD
//              Generators' AprilTag Cube with its sides turned) says which
//              way, at any angle; a plain cube straightens the way to its
//              nearest side. A cube still in the way is driven round.
//
// Frame: meters on the floor, X ahead of the robot where the level starts,
// Y to its left; headings counterclockwise from +X. The rover is the robot's
// pose point (the pan axis over the wheels' axle); its body a box from
// BODY.rear behind to BODY.front ahead, BODY.half to each side. A cube is a
// sign once it's ahead within TRIGGER (its centre) and within LANE of the
// way; any cube the body touches is a bump (the route stops before it).
//
// plan(L, cubes, opts) -> the whole route at once, in steps of DT: samples
// [{t, x, y, h, m (0 drive, 1 turn, 2 arc, 3 wait), g (a turn's goal
// heading)}], events [{t, type: "sign" | "crystal" | "end", ...}], how it
// ends ({end: "garage" | "guarded" | "bump" | "pit" | "edge" | "sentry" |
// "battery", t, x, y}), the crystals picked up, the signs used.
// cubes: [{tag, x, y, yaw (rad, its sides' heading -- any quarter turn),
// heading (a directional cube's, or null), n (cubes in the stack)}].

window.Lynx = window.Lynx || {};

(function (Lynx) {
  const DT = 0.02; // s: a step of the route
  const V = 0.12; // m/s: the rover's pace (opts.v)
  const W = 1.4; // rad/s: turning on the spot
  const TRIGGER = 0.19; // m: a sign acts this far ahead (its centre) -- room to turn without touching it
  const LANE = 0.075; // m: ...within this far of the way
  const BODY = { front: 0.06, rear: 0.12, half: 0.1 };
  const CUBE_R = 0.024; // m: a cube, as a disc (a 4 cm cube's half side and a little)
  const WAIT_S = 2;
  const UTURN_W = 0.3; // m: the U-turn's way across
  const PICK_R = 0.06; // m: a crystal is picked up this near the pose point
  const GARAGE_R = 0.07;
  const SENTRY_R = 0.1;
  const MAX_T = 90;
  const TAU = 2 * Math.PI;
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const mod = (a, m) => ((a % m) + m) % m;

  const KINDS = [
    { key: "left", name: "Left", icon: "⬅️", color: [120, 200, 255] },
    { key: "right", name: "Right", icon: "➡️", color: [255, 190, 110] },
    { key: "wait", name: "Wait", icon: "✋", color: [255, 120, 120] },
    { key: "uturn", name: "U-turn", icon: "↩️", color: [200, 150, 255] },
    { key: "orbit", name: "Orbit", icon: "\u{1F504}", color: [120, 255, 170] },
    { key: "arrow", name: "Arrow", icon: "⬆️", color: [255, 240, 120] },
  ];
  const kindOf = (tag) => mod(tag, 6);

  // the cube's side (yaw + a quarter turn k) nearest a heading
  const sideNear = (yaw, want) => yaw + Math.round(wrap(want - yaw) / (Math.PI / 2)) * (Math.PI / 2);

  // -- the levels ------------------------------------------------------------------------------------------------------
  // Meters. field: the floor the rover
  // must stay on; garage: where it parks (a puzzle level); crystals: to pick
  // up; pits: {x0, x1, y0, y1}; sentries: drones flying a -> b and back in
  // `period` s (from `phase` of the way); bugs: waves [{t, n, speed, every}]
  // crawling at the rover from the field's edges (the player zaps them);
  // guard: the rover circles an Orbit cube for `time` s (bugs coming);
  // tags: the signs the level is for; par: signs for the third star;
  // solution: a placement that earns the three stars (the checker's).
  const FIELD = { x0: -0.15, x1: 1.0, y0: -0.42, y1: 0.42 };
  const LEVELS = [
    {
      id: "first", name: "First Turn", tags: [0], par: 1, time: 30,
      blurb: "The rover drives straight on by itself. Set the Left cube (0) down in its way where it should turn to the garage",
      garage: { x: 0.55, y: 0.3 },
      crystals: [[0.55, 0.14]],
      solution: [{ tag: 0, x: 0.74, y: 0, yaw: 0 }],
    },
    {
      id: "zigzag", name: "Zigzag", tags: [0, 1], par: 2, time: 35,
      blurb: "Left (0) and Right (1): round the pit to the garage",
      garage: { x: 0.82, y: 0.28 },
      pits: [{ x0: 0.34, x1: 0.95, y0: -0.3, y1: 0.12 }],
      crystals: [[0.2, 0.2], [0.6, 0.28]],
      solution: [{ tag: 0, x: 0.38, y: 0, yaw: 0 }, { tag: 1, x: 0.19, y: 0.47, yaw: 0 }],
    },
    {
      id: "angles", name: "Off the Grid", tags: [0], par: 1, time: 30,
      blurb: "Turn the cube: the rover turns to the cube's nearest side -- a Left cube set at a slant turns it less than a quarter",
      garage: { x: 0.49, y: 0.36 },
      crystals: [[0.4, 0.2]],
      pits: [{ x0: 0.42, x1: 1.0, y0: -0.42, y1: 0.1 }, { x0: 0.12, x1: 0.32, y0: 0.18, y1: 0.42 }],
      solution: [{ tag: 0, x: 0.47, y: 0, yaw: -Math.PI / 6 }],
    },
    {
      id: "sentry", name: "The Sentry", tags: [2], par: 1, time: 40,
      blurb: "A sentry drone flies to and fro across the way. The Wait cube (2) holds the rover 2 s, then it drives round the cube and on -- set it on another cube to wait longer",
      garage: { x: 0.9, y: 0 },
      sentries: [{ a: [0.75, -0.42], b: [0.75, 0.42], period: 7, phase: 0.85 }],
      crystals: [[0.82, 0.0]],
      solution: [{ tag: 2, x: 0.4, y: 0, yaw: 0, n: 1 }],
    },
    {
      id: "ring", name: "Crystal Ring", tags: [4, 0], par: 2, time: 50,
      blurb: "A ring of crystals: the Orbit cube (4) takes the rover once round it, then on the way it was going",
      garage: { x: 0.92, y: 0.32 },
      ring: { x: 0.55, y: 0, n: 6 },
      pits: [{ x0: 0.0, x1: 0.3, y0: 0.15, y1: 0.42 }],
      solution: [{ tag: 4, x: 0.55, y: 0, yaw: 0 }, { tag: 0, x: 1.11, y: 0, yaw: 0 }],
    },
    {
      id: "hairpin", name: "Hairpin", tags: [3], par: 1, time: 45,
      blurb: "The garage is back where you came from, beyond the wall: the U-turn cube (3) takes the rover a quarter turn left, 30 cm across and back",
      garage: { x: 0.1, y: 0.3 },
      pits: [{ x0: 0.15, x1: 0.66, y0: 0.08, y1: 0.22 }, { x0: 0.3, x1: 1.0, y0: -0.42, y1: -0.14 }],
      crystals: [[0.76, 0.15], [0.45, 0.3]],
      solution: [{ tag: 3, x: 0.95, y: 0, yaw: 0 }],
    },
    {
      id: "arrow", name: "The Arrow", tags: [5], par: 1, time: 35,
      blurb: "The Arrow cube (5): the rover drives round it and off the way it points -- a directional cube at any angle, a plain one to its nearest side. The garage is off at a slant",
      garage: { x: 0.86, y: -0.22 },
      crystals: [[0.73, -0.145]],
      pits: [{ x0: 0.75, x1: 1.0, y0: -0.08, y1: 0.42 }, { x0: 0.0, x1: 0.3, y0: -0.42, y1: -0.16 }],
      solution: [{ tag: 5, x: 0.48, y: 0, yaw: 0, heading: -Math.PI / 6 }],
    },
    {
      id: "patrol", name: "Bug Patrol", tags: [4], guard: true, time: 45, shields: 3,
      blurb: "Guard duty: set the Orbit cube (4) in the rover's way and it circles it on patrol. Bugs come -- aim the camera at them and FIRE",
      bugs: [{ t: 4, n: 3, every: 3, speed: 0.04 }, { t: 16, n: 4, every: 2.5, speed: 0.05 }, { t: 30, n: 5, every: 2, speed: 0.06 }],
      ring: { x: 0.45, y: 0, n: 3 },
      solution: [{ tag: 4, x: 0.45, y: 0, yaw: 0 }],
    },
    {
      id: "alley", name: "Bug Alley", tags: [0, 1, 2], par: 3, time: 50, shields: 3,
      blurb: "Round the pit and past the sentry -- while bugs crawl at the rover. Aim the camera at them and FIRE as it drives",
      garage: { x: 0.95, y: 0.28 },
      pits: [{ x0: 0.3, x1: 0.75, y0: -0.42, y1: 0.05 }],
      sentries: [{ a: [0.84, 0.42], b: [0.84, -0.12], period: 7, phase: 0.15 }],
      crystals: [[0.12, 0.14], [0.36, 0.28]],
      bugs: [{ t: 3, n: 3, every: 3, speed: 0.045 }, { t: 14, n: 4, every: 2.2, speed: 0.055 }],
      solution: [{ tag: 0, x: 0.31, y: 0, yaw: 0 }, { tag: 1, x: 0.12, y: 0.47, yaw: 0 }, { tag: 2, x: 0.54, y: 0.28, yaw: 0, n: 1 }],
    },
    {
      id: "tour", name: "Grand Tour", tags: [0, 1, 3, 4], par: 4, time: 80,
      blurb: "Every crystal on the floor, then to the garage: Right, Left, Orbit and U-turn",
      garage: { x: 0.42, y: 0.1 },
      crystals: [[0.3, -0.2], [0.66, -0.39], [0.66, -0.01], [0.85, -0.05], [0.62, 0.1]],
      pits: [{ x0: 0.12, x1: 0.36, y0: -0.08, y1: 0.05 }],
      solution: [{ tag: 1, x: 0.25, y: 0, yaw: 0 }, { tag: 0, x: 0.06, y: -0.39, yaw: 0 }, { tag: 4, x: 0.66, y: -0.2, yaw: 0 }, { tag: 3, x: 1.04, y: -0.2, yaw: 0 }],
    },
  ];
  // a ring of crystals round a spot, as far out as an Orbit cube there takes the rover
  const ringOf = (q) => Array.from({ length: q.n }, (_, k) => [q.x + TRIGGER * Math.cos(Math.PI + (k * TAU) / q.n), q.y + TRIGGER * Math.sin(Math.PI + (k * TAU) / q.n)]);
  LEVELS.forEach((L) => {
    L.field = L.field || FIELD;
    if (L.ring) L.crystals = [...(L.crystals || []), ...ringOf(L.ring)];
  });

  // a sentry's place at time t
  function sentryAt(q, t) {
    const u = mod(t / q.period + (q.phase || 0), 1);
    const k = u < 0.5 ? u * 2 : 2 - u * 2;
    const e = k * k * (3 - 2 * k); // (eases at the ends)
    return [q.a[0] + (q.b[0] - q.a[0]) * e, q.a[1] + (q.b[1] - q.a[1]) * e];
  }
  const inPit = (L, x, y) => (L.pits || []).some((q) => x > q.x0 && x < q.x1 && y > q.y0 && y < q.y1);
  const inField = (L, x, y) => x >= L.field.x0 && x <= L.field.x1 && y >= L.field.y0 && y <= L.field.y1;

  // a point in the rover's frame (u ahead, v to the left)
  const inRover = (s, x, y) => {
    const dx = x - s.x;
    const dy = y - s.y;
    const c = Math.cos(s.h);
    const n = Math.sin(s.h);
    return { u: dx * c + dy * n, v: -dx * n + dy * c };
  };
  // how far a point is outside the body (<= 0: inside)
  function bodyGap(s, x, y) {
    const p = inRover(s, x, y);
    const du = Math.max(-BODY.rear - p.u, 0, p.u - BODY.front);
    const dv = Math.max(Math.abs(p.v) - BODY.half, 0);
    return Math.hypot(du, dv);
  }

  // stacks: cubes within 3 cm of each other are one, its sign the top one's, n
  // its height (cubes underneath that weren't seen themselves count too)
  function stacks(cubes) {
    const out = [];
    cubes.forEach((c) => {
      const lv = c.level || 0;
      const o = out.find((q) => Math.hypot(q.x - c.x, q.y - c.y) < 0.03);
      if (!o) out.push({ ...c, n: Math.max(c.n || 1, lv + 1), level: lv, count: c.n || 1 });
      else {
        o.count += c.n || 1;
        if (lv >= o.level) Object.assign(o, { tag: c.tag, yaw: c.yaw, heading: c.heading, level: lv });
        o.n = Math.max(o.count, o.level + 1);
      }
    });
    return out;
  }

  // -- the route -------------------------------------------------------------------------------------------------------
  function plan(L, cubesIn, opts = {}) {
    const v = opts.v || V;
    const cubes = stacks(cubesIn || []).map((c, i) => ({ ...c, i, kind: kindOf(c.tag), sign: (L.tags || []).includes(kindOf(c.tag)) }));
    const s = { x: 0, y: 0, h: 0 };
    const samples = [];
    const events = [];
    const picked = new Set();
    const used = new Set();
    let queue = [];
    let t = 0;
    let end = null;
    let last = null; // the sign last acted on (not again till the rover is clear of it)
    const finish = (kind, extra = {}) => {
      end = { end: kind, t, x: s.x, y: s.y, ...extra };
      events.push({ t, type: "end", end: kind });
    };
    // round cube c from where the rover is, keeping it on the left, to the far side on heading h1 (+ laps)
    function goRound(c, h1, laps) {
      const r = Math.max(TRIGGER * 0.9, Math.hypot(s.x - c.x, s.y - c.y));
      const a0 = Math.atan2(s.y - c.y, s.x - c.x);
      let sweep = mod(h1 - a0, TAU);
      if (sweep < 0.15) sweep += TAU;
      sweep += laps === Infinity ? Infinity : TAU * laps;
      queue.push({ type: "turn", to: a0 + Math.PI / 2 });
      queue.push({ type: "arc", c, r, a: a0, left: sweep });
      if (sweep !== Infinity) queue.push({ type: "turn", to: h1 });
    }
    // is cube c in the way of heading h (from where the rover is)?
    const inWay = (c, h) => {
      const p = inRover({ ...s, h }, c.x, c.y);
      return p.u > -0.02 && Math.abs(p.v) < BODY.half + CUBE_R + 0.01;
    };
    function act(c) {
      used.add(c.i);
      last = c;
      events.push({ t, type: "sign", cube: c.i, kind: c.kind });
      const h = s.h;
      let h1 = h;
      if (c.kind === 0) h1 = sideNear(c.yaw || 0, h + Math.PI / 2);
      else if (c.kind === 1) h1 = sideNear(c.yaw || 0, h - Math.PI / 2);
      else if (c.kind === 3) h1 = sideNear(c.yaw || 0, h + Math.PI);
      else if (c.kind === 5) h1 = typeof c.heading === "number" ? c.heading : sideNear(c.yaw || 0, h);
      if (c.kind === 2) {
        queue.push({ type: "wait", left: WAIT_S * (c.n || 1) });
        goRound(c, h, 0);
        return;
      }
      if (c.kind === 4) {
        goRound(c, h, L.guard ? Infinity : c.n || 1);
        return;
      }
      if (c.kind === 3) {
        // a quarter turn left, UTURN_W across, a quarter turn left again
        queue.push({ type: "turn", to: h + Math.PI / 2 });
        queue.push({ type: "line", left: UTURN_W });
        queue.push({ type: "turn", to: h1 });
        return;
      }
      if (inWay(c, h1)) goRound(c, h1, 0);
      else queue.push({ type: "turn", to: h1 });
    }
    // checks after every step
    function check() {
      for (const c of cubes) {
        if (bodyGap(s, c.x, c.y) < CUBE_R) return finish("bump", { cube: c.i });
      }
      if (!inField(L, s.x, s.y)) return finish("edge");
      if (inPit(L, s.x, s.y)) return finish("pit");
      for (const q of L.sentries || []) {
        const p = sentryAt(q, t);
        if (Math.hypot(p[0] - s.x, p[1] - s.y) < SENTRY_R) return finish("sentry");
      }
      (L.crystals || []).forEach((q, k) => {
        if (!picked.has(k) && Math.hypot(q[0] - s.x, q[1] - s.y) < PICK_R) {
          picked.add(k);
          events.push({ t, type: "crystal", k });
        }
      });
      if (L.garage && Math.hypot(L.garage.x - s.x, L.garage.y - s.y) < GARAGE_R) return finish("garage");
      if (L.guard && t >= L.time) return finish("guarded");
      if (!L.guard && t >= (L.time || MAX_T)) return finish("battery");
    }
    const record = (m, g) => samples.push({ t, x: s.x, y: s.y, h: s.h, m, g });
    record(0, 0);
    check();
    while (!end && t < MAX_T) {
      t += DT;
      const q = queue[0];
      let m = 0;
      let g = 0;
      if (!q) {
        // straight on -- and the next sign in the way?
        s.x += Math.cos(s.h) * v * DT;
        s.y += Math.sin(s.h) * v * DT;
        if (last && !inWay(last, s.h)) last = null;
        let best = null;
        for (const c of cubes) {
          if (!c.sign || c === last) continue;
          const p = inRover(s, c.x, c.y);
          if (p.u > 0 && p.u <= TRIGGER && Math.abs(p.v) < LANE && (!best || p.u < best.u)) best = { c, u: p.u };
        }
        if (best) act(best.c);
      } else if (q.type === "turn") {
        m = 1;
        g = q.to;
        const d = wrap(q.to - s.h);
        // (half way round: to the left)
        const step = W * DT;
        if (Math.abs(d) <= step) {
          s.h = wrap(q.to);
          queue.shift();
        } else s.h = wrap(s.h + (Math.abs(Math.abs(d) - Math.PI) < 1e-6 ? step : Math.sign(d) * step));
      } else if (q.type === "arc") {
        m = 2;
        const da = Math.min(q.left, (v * DT) / q.r);
        q.a += da;
        q.left -= da;
        s.x = q.c.x + q.r * Math.cos(q.a);
        s.y = q.c.y + q.r * Math.sin(q.a);
        s.h = wrap(q.a + Math.PI / 2);
        if (q.left <= 1e-9) queue.shift();
      } else if (q.type === "line") {
        const d = Math.min(q.left, v * DT);
        s.x += Math.cos(s.h) * d;
        s.y += Math.sin(s.h) * d;
        q.left -= d;
        if (q.left <= 1e-9) queue.shift();
      } else if (q.type === "wait") {
        m = 3;
        q.left -= DT;
        if (q.left <= 1e-9) queue.shift();
      }
      record(m, g);
      check();
    }
    if (!end) finish("battery");
    return { samples, events, end, picked, used, cubes, dt: DT, v };
  }

  // the sample at time t (between two: the earlier one; positions blended)
  function at(route, t) {
    const S = route.samples;
    const i = Math.max(0, Math.min(S.length - 1, Math.floor(t / route.dt)));
    const a = S[i];
    const b = S[Math.min(S.length - 1, i + 1)];
    const k = Math.max(0, Math.min(1, (t - a.t) / route.dt));
    return { ...a, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, i };
  }

  // the stars: reached (the garage / the patrol through); every crystal; within par (or: no shield lost)
  function stars(L, route, extra = {}) {
    const ok = route.end.end === "garage" || route.end.end === "guarded";
    if (!ok || (L.shields && extra.shields === 0)) return 0;
    const all = route.picked.size === (L.crystals || []).length;
    const third = L.guard ? (extra.lost || 0) === 0 : route.used.size <= (L.par || 9);
    return 1 + (all ? 1 : 0) + (third ? 1 : 0);
  }

  // bugs: where and when they come (the same every time: a seeded shuffle)
  function bugSpawns(L) {
    const out = [];
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const F = L.field;
    (L.bugs || []).forEach((wv) => {
      for (let k = 0; k < wv.n; k++) {
        const side = Math.floor(rnd() * 3); // far edge, left, right
        const u = rnd();
        const p = side === 0 ? [F.x1, F.y0 + (F.y1 - F.y0) * u] : [F.x0 + 0.2 + (F.x1 - F.x0 - 0.2) * u, side === 1 ? F.y1 : F.y0];
        out.push({ t: wv.t + k * (wv.every || 2), x: p[0], y: p[1], speed: wv.speed || 0.05 });
      }
    });
    return out;
  }

  Lynx.roverCore = {
    DT, V, W, TRIGGER, LANE, BODY, CUBE_R, WAIT_S, UTURN_W, PICK_R, GARAGE_R, SENTRY_R, KINDS, LEVELS, FIELD,
    kindOf, sideNear, sentryAt, inPit, inField, inRover, bodyGap, stacks, plan, at, stars, bugSpawns, wrap,
  };
})(window.Lynx);
