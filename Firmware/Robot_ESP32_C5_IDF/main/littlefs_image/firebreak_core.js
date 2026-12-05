// Firebreak's core: the levels and the fire (no drawing, no cubes seen) --
// so the game (game_firebreak.js) and the level checker
// (tools/firebreak_check.js) burn the very same forest.
//
// A map of COLS x ROWS cells lies on the floor in front of the robot: x
// across (0 the left column .. COLS-1 the right), y away from the robot (0
// the near row .. ROWS-1 the far one). A level's map is written as rows of
// text, the far row first (so it reads as the robot sees it):
//   .  grass    (catches at once, burns out fast)
//   T  forest   (slow to catch, burns long; the forest you save counts)
//   H  a house  (catches last of all -- but a house that catches is lost)
//   ~  water    #  rock / road (bare: nothing to burn)
//   *  a spark: grass where the fire starts
//
// The fire spreads in ticks, the same way every time (no dice): every
// burning cell heats its eight neighbours (a corner half as much), more
// downwind, hardly at all upwind; a cell catches once its heat reaches its
// kind's ignition point. In a gale (L.embers) the wind also carries embers
// two cells on -- over a one-cell firebreak.
//
// The cubes (tag % 6) are the firefighters' kit:
//   0 / 4  Bulldozer: a pair digs a firebreak (bare earth) from one to the
//          other, a straight or stepped line of up to MAX_LINE cells; a lone
//          one clears its own cell and the four around it
//   1 / 5  Water tower: soaks its cell and the four around it (stacked on
//          another cube: the whole 3 x 3) -- soaked ground never burns
//   2      Fire crew: puts out a burning cell next to it every tick (stacked:
//          two cells away, two a tick) -- the one cube that works live: move
//          it during the fire
//   3      Torch: a backfire, lit with the sparks (stacked: its four
//          neighbours too) -- it burns the fuel away before the fire comes,
//          if the wind takes it the right way...
// Bulldozers, towers and torches do their work as the fire starts (where
// the cubes stood then); moving them later changes nothing. A spark is a
// fire already going (its 3 x 3 alight), too hot to work near: those three
// do nothing within HOT cells of it.
//
// The robot itself carries water too: L.drops drops a level, each soaking
// (and putting out) the 3 x 3 cells where the camera looks.

window.Lynx = window.Lynx || {};

(function (Lynx) {
  const COLS = 10;
  const ROWS = 12;
  const MAX_LINE = 9; // cells in a bulldozed line
  const MAX_TICKS = 400;
  const HOT = 3; // cells round a spark too hot to work in (bulldozers, towers, torches)
  const DROP_AFTER = 4; // ticks before the robot's water can fall
  const GRASS = 0;
  const FOREST = 1;
  const HOUSE = 2;
  const WATER = 3;
  const BARE = 4;
  const IGNITE = [1, 1.5, 2.2]; // heat to catch (grass, forest, house)
  const BURN = [2, 4, 5]; // ticks it burns
  const DIAG = 0.5; // a corner neighbour's share
  const WIND_K = 1.3;
  const EMBER = 0.6; // heat an ember carries (x the wind's strength)
  // the kinds of cube (tag % 6 -> kind)
  const KIND_OF_TAG = [0, 1, 2, 3, 0, 1];
  const KINDS = [
    { key: "dozer", name: "Bulldozer", color: [255, 200, 70] },
    { key: "tower", name: "Water tower", color: [90, 180, 255] },
    { key: "crew", name: "Fire crew", color: [255, 110, 90] },
    { key: "torch", name: "Torch", color: [255, 150, 40] },
  ];
  const kindOf = (tag) => KIND_OF_TAG[((tag % 6) + 6) % 6];

  // wind: {x, y} a direction (x across to the right, y away from the robot), s 0..1
  // shift: the wind turns at tick `at` to {x, y, s}
  // need: houses that must stand for a star; forest: the share of the forest
  // to save for the third. tags: the cubes the level is for. drops: the robot's water.
  const LEVELS = [
    {
      id: "line", name: "First Line", tags: [0, 4], drops: 0, need: 3, forest: 0.5,
      wind: { x: 0, y: -1, s: 0.6 },
      blurb: "The wind blows the fire your way: two Bulldozers (cubes 0 and 4) dig a firebreak from one to the other",
      map: [
        "....*.....",
        "..........",
        "..........",
        "..........",
        "#........#",
        "##......##",
        "TTTTTTTTTT",
        "TTTTTTTTTT",
        "TTTTTTTTTT",
        "TTTTTTTTTT",
        "TTH.TT.HTT",
        "TTTT.H.TTT",
      ],
    },
    {
      id: "tower", name: "Water Tower", tags: [1], drops: 0, need: 1, forest: 0.4,
      wind: { x: 1, y: 0, s: 0.5 },
      blurb: "One house in the woods: the Water tower (cube 1) soaks the ground around it -- soaked ground won't burn",
      map: [
        "TTTTT~TTTT",
        "TTTTT~TTTT",
        "TTTTT~TTTT",
        "TTTTT~TTTT",
        "*TTTTTTTTT",
        "TTTTTTTHTT",
        "TTTTTTTTTT",
        "TTTTT~TTTT",
        "TTTTT~TTTT",
        "TTTTT~TTTT",
        "TTTTT~TTTT",
        "TTTTT~TTTT",
      ],
    },
    {
      id: "crew", name: "Hold the Gap", tags: [2], drops: 1, need: 2, forest: 0.45,
      wind: { x: 0, y: -1, s: 0.5 },
      blurb: "The Fire crew (cube 2) puts out the flames next to it -- move it as the fire comes. And FIRE drops the robot's water where the camera looks",
      map: [
        "....*.....",
        "..........",
        "..........",
        "~~~~...~~~",
        "TTT~...~TT",
        "TTT~...~TT",
        "TTTTTTTTTT",
        "TTTTTTTTTT",
        "TTTTTTTTTT",
        "TTTHTTHTTT",
        "TTTTTTTTTT",
        "TTTTTTTTTT",
      ],
    },
    {
      id: "back", name: "Backfire", tags: [3], drops: 0, need: 3, forest: 0.25,
      wind: { x: 0, y: -1, s: 0.2 }, shift: { at: 6, x: 0, y: -1, s: 0.85 }, embers: true,
      blurb: "A gale is coming, and in a gale embers fly over the river. Fight fire with fire: the Torch (cube 3) lights a backfire -- it creeps into the wind and burns the fuel away before the wildfire gets there",
      map: [
        "TTTT*TTTTT",
        "TTTTTTTTTT",
        "TTTTTTTTTT",
        "TTTTTTTTTT",
        "TTTTTTTTTT",
        "###TTTT###",
        "###TTTT###",
        "~~~~~~~~~~",
        "TT......TT",
        "TTH..H..HT",
        "TT......TT",
        "TTTTTTTTTT",
      ],
    },
    {
      id: "gale", name: "Gale", tags: [0, 4, 1], drops: 0, need: 3, forest: 0.4,
      wind: { x: 0, y: -1, s: 0.85 }, embers: true,
      blurb: "In a gale embers fly two cells on, right over a one-cell firebreak: soak the ground behind it",
      map: [
        "TT*TTTTTTT",
        "TTTTTTTTTT",
        "TTTTTTTTTT",
        "~~TTTTTTTT",
        "~~TTTTTTTT",
        "~~TTTTTTTT",
        "~TTTTTTTTT",
        "TTTTTTTTTT",
        "TTTTTTTTTT",
        "..........",
        "...H.H.H..",
        "..........",
      ],
    },
    {
      id: "shift", name: "The Wind Turns", tags: [0, 4, 2], drops: 1, need: 3, forest: 0.4,
      wind: { x: 1, y: 0, s: 0.6 }, shift: { at: 8, x: 0, y: -1, s: 0.7 },
      blurb: "The wind blows to the right -- for now. Then it turns towards you",
      map: [
        "TTTTTTTTTT",
        "*TTTTTTTTT",
        "TTTTTTTTTT",
        "TTTTTTTTTT",
        "TTTTTTTTHT",
        "TTTTTTTTTT",
        "TTTTTTTTTT",
        "TTTTTTTTTT",
        "##########",
        "..........",
        ".H..H.....",
        "..........",
      ],
    },
    {
      id: "two", name: "Two Fronts", tags: [0, 4, 1, 5], drops: 1, need: 3, forest: 0.4,
      wind: { x: 0, y: -1, s: 0.6 },
      blurb: "Two fires at once, and two towers -- which one gets the bulldozers?",
      map: [
        "*TTTTTTTT*",
        "TTTTTTTTTT",
        "TTTTTTTTTT",
        "TTTT~~TTTT",
        "TTTT~~TTTT",
        "TTTT~~TTTT",
        "TTTTTTTTTT",
        "TTTTTTTTTT",
        "TTTTTTTTTT",
        "TTTTTTTTTT",
        ".H......H.",
        "....H.....",
      ],
    },
    {
      id: "valley", name: "The Valley", tags: [0, 4, 1, 5, 2, 3], drops: 2, need: 4, forest: 0.35,
      wind: { x: 0, y: -1, s: 0.75 }, embers: true,
      blurb: "Every cube, a gale and a whole village: hold the valley",
      map: [
        "..*.......",
        "..........",
        "..........",
        "#..TTTT..#",
        "##TTTTTT##",
        "##TTTTTT##",
        "##TTTTTT##",
        "#TTTTTTTT#",
        "TTTTTTTTTT",
        "TTTTTTTTTT",
        "TH.H..H.HT",
        "TT......TT",
      ],
    },
  ];

  const idx = (x, y) => y * COLS + x;
  const inside = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
  function parse(L) {
    if (L._grid) return L._grid;
    const type = new Array(COLS * ROWS).fill(GRASS);
    const sparks = [];
    for (let y = 0; y < ROWS; y++) {
      const row = L.map[ROWS - 1 - y];
      for (let x = 0; x < COLS; x++) {
        const ch = row[x];
        type[idx(x, y)] = ch === "T" ? FOREST : ch === "H" ? HOUSE : ch === "~" ? WATER : ch === "#" ? BARE : GRASS;
        if (ch === "*") sparks.push([x, y]);
      }
    }
    L._grid = { type, sparks };
    return L._grid;
  }
  const flammable = (t) => t === GRASS || t === FOREST || t === HOUSE;

  // the cells a cube's cell + the four around it / the 3 x 3
  const plus = (x, y) => [[x, y], [x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].filter(([a, b]) => inside(a, b));
  const square = (x, y, r = 1) => {
    const out = [];
    for (let b = y - r; b <= y + r; b++) for (let a = x - r; a <= x + r; a++) if (inside(a, b)) out.push([a, b]);
    return out;
  };
  // a bulldozed line from cell a to cell b: steps across and away, never a
  // diagonal step (the fire would slip through the corner); null: too long
  function dozerLine(a, b) {
    const pts = [[a[0], a[1]]];
    let x = a[0];
    let y = a[1];
    const dx = Math.abs(b[0] - x);
    const dy = Math.abs(b[1] - y);
    if (dx + dy + 1 > MAX_LINE) return null;
    const sx = Math.sign(b[0] - x);
    const sy = Math.sign(b[1] - y);
    let ex = 0;
    let ey = 0;
    while (x !== b[0] || y !== b[1]) {
      // the step that keeps closest to the straight line
      const tx = dx ? (ex + 1) / dx : Infinity;
      const ty = dy ? (ey + 1) / dy : Infinity;
      if (tx <= ty) {
        x += sx;
        ex++;
      } else {
        y += sy;
        ey++;
      }
      pts.push([x, y]);
    }
    return pts;
  }

  // The cubes on the map -> what they do. cubes: [{tag, x, y, level}] in
  // cells (floats: x 0..COLS, y 0..ROWS; a cube in the cell it stands in).
  // -> {cleared: cells, soaked: cells, torches: cells, crews: [{x, y, reach, rate}],
  //     lines: [[cells]], lone: [cells of a lone bulldozer]}
  function plan(L, cubes) {
    const g = parse(L);
    const cell = (c) => [Math.floor(c.x), Math.floor(c.y)];
    const ok = (c) => c.x >= 0 && c.y >= 0 && c.x < COLS && c.y < ROWS && (!L.tags || L.tags.includes(((c.tag % 6) + 6) % 6));
    const out = { cleared: [], soaked: [], torches: [], crews: [], lines: [], tooFar: false, hot: [] };
    // (too near a spark: the fire is already there -- only the crew goes in)
    const hot = (c) => kindOf(c.tag) !== 2 && g.sparks.some(([x, y]) => Math.abs(Math.floor(c.x) - x) <= HOT && Math.abs(Math.floor(c.y) - y) <= HOT);
    const list = cubes.filter(ok).filter((c) => !(hot(c) && out.hot.push(c)));
    const dozers = list.filter((c) => kindOf(c.tag) === 0);
    if (dozers.length >= 2) {
      // the first two (by tag) dig between them; any more clear their own patch
      dozers.sort((a, b) => a.tag - b.tag);
      const line = dozerLine(cell(dozers[0]), cell(dozers[1]));
      if (line) {
        out.lines.push(line);
        out.cleared.push(...line);
      } else {
        out.tooFar = true;
        dozers.slice(0, 2).forEach((c) => out.cleared.push(...plus(...cell(c))));
      }
      dozers.slice(2).forEach((c) => out.cleared.push(...plus(...cell(c))));
    } else dozers.forEach((c) => out.cleared.push(...plus(...cell(c))));
    list.forEach((c) => {
      const k = kindOf(c.tag);
      const [x, y] = cell(c);
      const up = (c.level || 0) >= 1;
      if (k === 1) out.soaked.push(...(up ? square(x, y) : plus(x, y)));
      else if (k === 2) out.crews.push({ x, y, reach: up ? 2 : 1, rate: up ? 2 : 1 });
      else if (k === 3) out.torches.push(...(up ? plus(x, y) : [[x, y]]));
    });
    // (a house isn't bulldozed or torched)
    const keep = ([x, y]) => g.type[idx(x, y)] !== HOUSE;
    out.cleared = out.cleared.filter(keep);
    out.torches = out.torches.filter(keep);
    return out;
  }

  // A fire: the map with the cubes' work done, the sparks lit.
  // st: 0 fuel, 1 burning, 2 burnt, 3 cleared (bulldozed); back: a burning
  // cell of the backfire (it creeps into the wind and sideways, never with
  // it, and throws no embers)
  function start(L, cubes) {
    const g = parse(L);
    const N = COLS * ROWS;
    const S = {
      L, tick: 0,
      type: g.type.slice(), st: new Array(N).fill(0), wet: new Array(N).fill(false), back: new Array(N).fill(false),
      heat: new Array(N).fill(0), left: new Array(N).fill(0), lostAt: new Array(N).fill(-1),
      plan: plan(L, cubes || []), drops: L.drops || 0, out: 0,
    };
    const light = (x, y, back) => {
      const i = idx(x, y);
      if (!flammable(S.type[i]) || S.st[i] !== 0 || S.wet[i]) return;
      S.st[i] = 1;
      S.back[i] = !!back;
      S.left[i] = BURN[S.type[i]];
      S.lostAt[i] = 0;
    };
    // (a spark is a fire already going: its 3 x 3 burning, before any cube's work)
    g.sparks.forEach(([x, y]) => square(x, y).forEach(([a, b]) => light(a, b)));
    S.plan.cleared.forEach(([x, y]) => flammable(S.type[idx(x, y)]) && S.st[idx(x, y)] === 0 && (S.st[idx(x, y)] = 3));
    S.plan.soaked.forEach(([x, y]) => S.st[idx(x, y)] === 0 && (S.wet[idx(x, y)] = true));
    S.plan.torches.forEach(([x, y]) => light(x, y, true));
    return S;
  }
  function windAt(S) {
    const L = S.L;
    const w = L.shift && S.tick >= L.shift.at ? L.shift : L.wind;
    const n = Math.hypot(w.x, w.y) || 1;
    return { x: w.x / n, y: w.y / n, s: w.s };
  }
  const burning = (S) => S.st.some((v) => v === 1);

  // One tick. crews: [{x, y, reach, rate}] where the crews are now (null:
  // where they were at the start). -> {lit: [i], out: [i], lost: [i] (houses)}
  function step(S, crews) {
    const ev = { lit: [], out: [], lost: [] };
    const wind = windAt(S);
    // the crews put out what's next to them (downwind of the fire first: the front)
    (crews || S.plan.crews).forEach((c) => {
      if (!inside(c.x, c.y)) return;
      const near = square(c.x, c.y, c.reach)
        .map(([x, y]) => idx(x, y))
        .filter((i) => S.st[i] === 1);
      near.sort((a, b) => {
        const ka = (a % COLS) * wind.x + Math.floor(a / COLS) * wind.y;
        const kb = (b % COLS) * wind.x + Math.floor(b / COLS) * wind.y;
        return kb - ka || a - b;
      });
      near.slice(0, c.rate).forEach((i) => {
        S.st[i] = 2;
        S.out++;
        ev.out.push(i);
      });
    });
    // the heat: the wildfire's and the backfire's apart
    const add = new Array(COLS * ROWS).fill(0);
    const addBack = new Array(COLS * ROWS).fill(0);
    const ex = Math.abs(wind.x) > 0.38 ? Math.sign(wind.x) : 0;
    const ey = Math.abs(wind.y) > 0.38 ? Math.sign(wind.y) : 0;
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const i = idx(x, y);
        if (S.st[i] !== 1) continue;
        const back = S.back[i];
        for (let b = -1; b <= 1; b++) {
          for (let a = -1; a <= 1; a++) {
            if ((!a && !b) || !inside(x + a, y + b)) continue;
            const cos = (a * wind.x + b * wind.y) / Math.hypot(a, b);
            const k = a && b ? DIAG : 1;
            if (!back) add[idx(x + a, y + b)] += k * Math.max(0.15, 1 + WIND_K * wind.s * cos);
            else if (cos < 0.1) addBack[idx(x + a, y + b)] += k;
          }
        }
        if (!back && S.L.embers && wind.s >= 0.6 && (ex || ey) && inside(x + 2 * ex, y + 2 * ey)) add[idx(x + 2 * ex, y + 2 * ey)] += EMBER * wind.s;
      }
    }
    // the burning burn down
    for (let i = 0; i < add.length; i++) {
      if (S.st[i] === 1 && --S.left[i] <= 0) S.st[i] = 2;
    }
    // ... and the heated catch (a cell the wildfire heats is the wildfire's)
    const crewCells = new Set((crews || S.plan.crews).filter((c) => inside(c.x, c.y)).map((c) => idx(c.x, c.y)));
    for (let i = 0; i < add.length; i++) {
      if ((!add[i] && !addBack[i]) || S.st[i] !== 0 || S.wet[i] || !flammable(S.type[i]) || crewCells.has(i)) continue;
      S.heat[i] += add[i] + addBack[i];
      if (S.heat[i] >= IGNITE[S.type[i]]) {
        S.st[i] = 1;
        S.back[i] = !add[i];
        S.left[i] = BURN[S.type[i]];
        S.lostAt[i] = S.tick + 1;
        ev.lit.push(i);
        if (S.type[i] === HOUSE) ev.lost.push(i);
      }
    }
    S.tick++;
    return ev;
  }
  // The robot's water: the 3 x 3 cells round (x, y) soaked, their fire out.
  function drop(S, x, y) {
    if (S.drops <= 0 || S.tick < DROP_AFTER || !inside(Math.floor(x), Math.floor(y))) return null;
    S.drops--;
    const cells = square(Math.floor(x), Math.floor(y));
    cells.forEach(([a, b]) => {
      const i = idx(a, b);
      if (S.st[i] === 1) {
        S.st[i] = 2;
        S.out++;
      }
      S.wet[i] = true;
    });
    return cells;
  }

  // How it went: houses standing, forest left, the stars.
  function tally(S) {
    let houses = 0;
    let lost = 0;
    let forest = 0;
    let burnt = 0;
    S.type.forEach((t, i) => {
      if (t === HOUSE) {
        houses++;
        if (S.st[i] === 1 || S.st[i] === 2) lost++;
      } else if (t === FOREST) {
        forest++;
        if (S.st[i] !== 0) burnt++;
      }
    });
    const saved = houses - lost;
    const forestLeft = forest ? (forest - burnt) / forest : 1;
    const L = S.L;
    const stars = saved < L.need ? 0 : saved < houses ? 1 : forestLeft < L.forest ? 2 : 3;
    return { houses, saved, lost, forest, forestLeft, stars };
  }
  // The whole fire at once (the checker, the forecast): the crews stay put, no drops.
  function simulate(L, cubes) {
    const S = start(L, cubes);
    while (burning(S) && S.tick < MAX_TICKS) step(S, null);
    return { S, ...tally(S) };
  }

  Lynx.firebreakCore = {
    COLS, ROWS, MAX_LINE, HOT, DROP_AFTER, KINDS, LEVELS, GRASS, FOREST, HOUSE, WATER, BARE,
    kindOf, parse, plan, dozerLine, start, step, drop, tally, simulate, windAt, burning, idx, inside, square,
  };
})(window.Lynx);
