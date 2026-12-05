// Firebreak -- a wildfire strategy game on the floor, played with the tagged
// cubes. A patch of country appears in front of the robot: grass, forest,
// lakes, rocks, a village -- and a fire starting somewhere. The wind will
// drive it; the cubes are the firefighters' kit (tag % 6):
//   0 / 4  Bulldozer (a pair digs a firebreak from one to the other)
//   1 / 5  Water tower (soaks the ground round it; stacked: wider)
//   2      Fire crew (puts out the flames next to it -- move it live!)
//   3      Torch (a backfire: it creeps into the wind, burning the fuel away)
// Set the cubes down -- the work they'll do shows on the map -- and FIRE
// lets the fire loose. It spreads tick by tick, the same way every time;
// the crew works where its cube stands now, and in later levels FIRE drops
// the robot's water where the camera looks. Stars: the village (enough of
// it), all of it, and enough of the forest.
//
// The fire itself and the levels are in firebreak_core.js (shared with the
// level checker, tools/firebreak_check.js). Drawing: the 2D canvas through
// world3d.js; the cubes' outlines from cubes.js.

window.Lynx = window.Lynx || {};
Lynx.games = Lynx.games || {};

(function (Lynx) {
  const C = Lynx.firebreakCore;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const ICON = ["\u{1F69C}", "\u{1F4A7}", "\u{1F692}", "\u{1F56F}️"]; // by kind: tractor, droplet, fire engine, candle
  const tagIcon = (t) => ICON[C.kindOf(t)];
  const GROUND = {
    [C.GRASS]: "rgba(96,150,62,0.80)",
    [C.FOREST]: "rgba(34,86,40,0.85)",
    [C.HOUSE]: "rgba(150,130,96,0.85)",
    [C.WATER]: "rgba(40,110,190,0.85)",
    [C.BARE]: "rgba(120,116,108,0.85)",
  };

  Lynx.games.firebreak = (ar, cfg, app) => {
    const T = clamp((+cfg.cellCm || 5) / 100, 0.035, 0.1); // m: a cell
    const TICK_S = 0.6 / clamp(+cfg.speed || 1, 0.5, 3);
    const FORECAST = cfg.forecast === "on";
    const w = Lynx.world3d(ar, { textures: false });
    const layer = Lynx.cubeLayer(ar, app, {});
    const tr = Lynx.tr || ((t) => t);
    const sfx = (n) => Lynx.sfx.play(n);

    let state = "title"; // title | plan | burn | lost | won
    let stateTime = 0;
    let levelIdx = 0;
    let L = null;
    let tries = 0;
    let cubes = []; // on the map: [{tag, x, y, level, b}] (cells)
    let ignored = []; // cubes of kinds the level isn't for
    let offField = 0;
    let plan = null; // what the cubes will do (firebreak_core plan())
    let planSig = "";
    let forecast = null; // the fire with the cubes as they stand (the setting)
    let S = null; // the fire
    let tickT = 0;
    let flick = []; // cells just lit / put out / soaked: {i, kind, t}
    let toast = null;
    let result = null;
    let rankMsg = "";
    let topScore = null;
    let fakeCubes = null; // (tests: pretend cubes, in cells)
    let aim = null; // where the robot's water would fall: {x, y} (cells)
    Lynx.bestScore("firebreak").then((b) => (topScore = b));
    const say = (text, color = "#fff0d8", t = 2.2) => (toast = { text, color, t });

    // -- the map's frame: cells (x across, y away) <-> local f, r ---------------------------------------------------------
    const F0 = 0.04; // its near edge, ahead of the anchor
    const W = C.COLS * T;
    const fOf = (y) => F0 + y * T;
    const rOf = (x) => -W / 2 + x * T;
    const P = (x, y, h = 0) => w.project(fOf(y), rOf(x), h);
    const toCell = (b) => {
      const l = w.toLocal(b.x, b.y);
      return { x: (l.r + W / 2) / T, y: (l.f - F0) / T };
    };
    const onField = (c) => c.x >= 0 && c.y >= 0 && c.x < C.COLS && c.y < C.ROWS;
    const cellQ = (x, y, inset = 0) => ({ f0: fOf(y + inset), f1: fOf(y + 1 - inset), r0: rOf(x + inset), r1: rOf(x + 1 - inset) });

    // -- the cubes -------------------------------------------------------------------------------------------------------
    function readCubes() {
      const all = fakeCubes || (layer.blocks() || []).filter((b) => !b.inferred && Number.isInteger(b.tag) && !layer.frameCube(b.tag)).map((b) => ({ tag: b.tag, ...toCell(b), level: b.level || 0, b }));
      cubes = [];
      ignored = [];
      offField = 0;
      all.forEach((c) => {
        if (!onField(c)) offField++;
        else if (L && !L.tags.includes(c.tag % 6)) ignored.push(c);
        else cubes.push(c);
      });
      const sig = cubes.map((c) => `${c.tag}:${Math.floor(c.x)}:${Math.floor(c.y)}:${c.level ? 1 : 0}`).sort().join(",");
      if (sig !== planSig && L) {
        planSig = sig;
        plan = C.plan(L, cubes);
        forecast = FORECAST && state === "plan" ? C.simulate(L, cubes) : null;
      }
    }
    // the crews where their cubes stand now (live)
    const liveCrews = () =>
      cubes.filter((c) => C.kindOf(c.tag) === 2).map((c) => ({ x: Math.floor(c.x), y: Math.floor(c.y), reach: c.level ? 2 : 1, rate: c.level ? 2 : 1 }));

    // -- where the camera looks, on the map ---------------------------------------------------------------------------------
    function aimCell() {
      const fr = ar.frame;
      if (!fr || !fr.C || !(fr.fwd[2] < -0.05)) return null;
      const t = -fr.C[2] / fr.fwd[2];
      const c = toCell({ x: fr.C[0] + fr.fwd[0] * t, y: fr.C[1] + fr.fwd[1] * t });
      return onField(c) ? c : null;
    }

    // -- flow --------------------------------------------------------------------------------------------------------------
    function startLevel(n) {
      levelIdx = n;
      L = C.LEVELS[n];
      const th = ar.pose.theta;
      w.setAnchor({ x: ar.pose.x + Math.cos(th) * 0.17, y: ar.pose.y + Math.sin(th) * 0.17, th });
      tries = 0;
      result = null;
      rankMsg = "";
      toPlan();
      say(tr(L.blurb), "#fff0d8", 7);
      sfx("go");
    }
    function toPlan() {
      state = "plan";
      stateTime = 0;
      S = null;
      flick = [];
      planSig = "";
      readCubes();
    }
    function ignite() {
      readCubes();
      tries++;
      S = C.start(L, cubes);
      plan = S.plan;
      forecast = null;
      tickT = 0;
      state = "burn";
      stateTime = 0;
      sfx("fireball");
    }
    function tick() {
      const ev = C.step(S, liveCrews());
      const now = stateTime;
      ev.lit.forEach((i) => flick.push({ i, kind: "lit", t: now }));
      ev.out.forEach((i) => flick.push({ i, kind: "out", t: now }));
      if (ev.lost.length) {
        sfx("explode");
        say(tr(ev.lost.length === 1 ? "A house is burning!" : "Houses are burning!"), "#ff9a7a", 1.8);
      } else if (ev.out.length) sfx("squirt");
      else if (ev.lit.length) sfx("crunch");
      if (L.shift && S.tick === L.shift.at) {
        say(tr("The wind turns!"), "#d8ecff", 2.2);
        sfx("wave");
      }
      if (!C.burning(S) || S.tick >= 400) finish();
    }
    function waterDrop() {
      if (!S || state !== "burn") return;
      if (!L.drops) return;
      if (S.drops <= 0) return say(tr("No water left"), "#c8d8f0", 1.4);
      if (S.tick < C.DROP_AFTER) return say(tr("The water is on its way..."), "#c8d8f0", 1.4);
      const a = aimCell();
      if (!a) return say(tr("Look at the map to drop the water"), "#c8d8f0", 1.6);
      const cells = C.drop(S, a.x, a.y);
      if (!cells) return;
      cells.forEach(([x, y]) => flick.push({ i: C.idx(x, y), kind: "drop", t: stateTime }));
      sfx("squirt");
      sfx("wave");
    }
    function finish() {
      const r = C.tally(S);
      result = { ...r, score: 0 };
      if (r.stars === 0) {
        state = "lost";
        stateTime = 0;
        sfx("lose");
        return;
      }
      result.score = r.stars * 100 + r.saved * 30 + Math.round(r.forestLeft * 100) + 25 * levelIdx + Math.max(0, 4 - tries) * 10;
      state = "won";
      stateTime = 0;
      sfx("levelup");
      try {
        const done = JSON.parse(localStorage.getItem("firebreakDone") || "{}");
        done[L.id] = Math.max(done[L.id] || 0, r.stars);
        localStorage.setItem("firebreakDone", JSON.stringify(done));
      } catch (e) {
        // (not remembered)
      }
      Lynx.submitScore("firebreak", result.score).then((rank) => {
        rankMsg = rank ? `#${rank} on the robot's scoreboard!` : "";
        if (rank === 1) topScore = result.score;
      });
      if (r.stars === 3 && levelIdx + 1 < C.LEVELS.length) menu.select(levelIdx + 1);
    }
    const doneStars = () => {
      try {
        return JSON.parse(localStorage.getItem("firebreakDone") || "{}");
      } catch (e) {
        return {};
      }
    };
    const menu = Lynx.levelMenu(ar, {
      key: "firebreak",
      levels: C.LEVELS.map((l) => {
        const s = doneStars()[l.id] || 0;
        return {
          name: `${tr(l.name)}${s ? "  " + "★".repeat(s) : ""}`,
          note: l.tags.map((t) => tagIcon(t)).join(" ") + (l.drops ? `  ${"\u{1F4A6}".repeat(l.drops)}` : ""),
          blurb: tr(l.blurb),
        };
      }),
      active: () => state === "title",
      onStart: (i) => startLevel(i),
      color: "#ffb070",
    });

    Lynx.onAction("fire", () => {
      Lynx.sfx.unlock();
      if (state === "title") return startLevel(menu.sel);
      if (state === "plan") return ignite();
      if (state === "burn") return waterDrop();
      if (state === "lost" && stateTime > 0.8) return toPlan();
      if (state === "won" && stateTime > 1.2) {
        if (result && result.stars < 3) return toPlan(); // (try for more stars)
        state = "title";
      }
    });
    const touch = Lynx.touchButtons();
    touch.add("\u{1F504} Retry", () => {
      if (state === "burn" || state === "lost" || state === "won") toPlan();
    });
    touch.add("\u{1F3E0} Menu", () => {
      if (state !== "title") state = "title";
    });

    // -- the loop ----------------------------------------------------------------------------------------------------------
    function update(dt) {
      stateTime += dt;
      if (toast && (toast.t -= dt) <= 0) toast = null;
      flick = flick.filter((f) => stateTime - f.t < 1.2);
      if (state === "title") return;
      readCubes();
      aim = state === "burn" && L.drops ? aimCell() : null;
      if (state === "burn") {
        tickT += dt;
        while (state === "burn" && tickT >= TICK_S) {
          tickT -= TICK_S;
          tick();
        }
      }
    }

    // -- drawing -----------------------------------------------------------------------------------------------------------
    const ctx = ar.ctx;
    const textAt = (x, y, h, s, size, color, o = {}) => {
      const p = P(x, y, h);
      if (!p) return null;
      ar.text(s, p.x, p.y + (o.dy || 0), { size: clamp(T * p.ppm * size, o.min || 8, o.max || 28), align: "center", color, outline: o.outline });
      return p;
    };
    const glow = (x, y, rad, color, alpha) => {
      const p = w.toWorld(fOf(y), rOf(x));
      ar.floorGlow(p.x, p.y, rad * T, color, alpha);
    };
    // the state of a cell now: the fire's if it's going, else the plan's
    function cellLook(x, y) {
      const i = C.idx(x, y);
      const g = C.parse(L);
      const t = g.type[i];
      if (S) return { t, st: S.st[i], wet: S.wet[i], back: S.back[i], left: S.left[i] };
      return { t, st: 0, wet: false, back: false };
    }
    function drawMap() {
      const q = { f0: F0, f1: F0 + C.ROWS * T, r0: -W / 2, r1: W / 2 };
      w.floor(q, 0.0003, "rgba(20,28,16,0.75)", "rgba(255,190,120,0.55)", { width: 2, object: true });
      const g = C.parse(L);
      const now = stateTime;
      for (let y = 0; y < C.ROWS; y++) {
        for (let x = 0; x < C.COLS; x++) {
          const c = cellLook(x, y);
          let fill = GROUND[c.t];
          if (c.st === 2) fill = c.t === C.HOUSE ? "rgba(60,40,34,0.9)" : "rgba(34,30,28,0.9)";
          else if (c.st === 3) fill = "rgba(140,98,58,0.9)";
          else if (c.st === 1) {
            const k = 0.5 + 0.5 * Math.sin(now * 9 + x * 1.7 + y * 2.3);
            fill = c.back ? `rgba(230,${120 + 30 * k},50,0.9)` : `rgba(255,${80 + 70 * k},30,0.92)`;
          }
          w.floor(cellQ(x, y, 0.03), 0.0005, fill, null, { object: true });
          if (c.wet && c.st === 0) w.floor(cellQ(x, y, 0.1), 0.0007, "rgba(80,170,255,0.35)", "rgba(140,210,255,0.6)", { object: true, width: 1 });
        }
      }
      // the sparks: the fire that's already going (and too hot to work near)
      if (state === "plan") {
        g.sparks.forEach(([sx, sy]) => {
          const H = C.HOT;
          const x0 = Math.max(0, sx - H);
          const x1 = Math.min(C.COLS, sx + H + 1);
          const y0 = Math.max(0, sy - H);
          const y1 = Math.min(C.ROWS, sy + H + 1);
          w.floor({ f0: fOf(y0), f1: fOf(y1), r0: rOf(x0), r1: rOf(x1) }, 0.0009, "rgba(255,90,40,0.10)", `rgba(255,120,60,${0.45 + 0.25 * Math.sin(now * 3)})`, { object: true, width: 1.5 });
          glow(sx + 0.5, sy + 0.5, 2.2, [255, 120, 40], 0.5 + 0.15 * Math.sin(now * 5));
          textAt(sx + 0.5, sy + 0.5, 0.01, "\u{1F525}", 0.8, "#fff", { dy: 4, outline: false, max: 34 });
        });
      }
    }
    // trees, houses, flames: standing up off the map, far ones first
    function drawThings() {
      const now = stateTime;
      for (let y = C.ROWS - 1; y >= 0; y--) {
        for (let x = 0; x < C.COLS; x++) {
          const c = cellLook(x, y);
          const cx = x + 0.5;
          const cy = y + 0.5;
          if (c.st === 1) {
            glow(cx, cy, 1.3, c.back ? [255, 160, 60] : [255, 100, 30], 0.55);
            const s = 0.62 + 0.12 * Math.sin(now * 11 + x * 3 + y * 5);
            textAt(cx, cy, 0.004, "\u{1F525}", s, "#fff", { dy: 2, outline: false, max: 30 });
          } else if (c.t === C.FOREST && c.st === 0) textAt(cx, cy, 0.004, "\u{1F332}", 0.6, "#fff", { dy: 2, outline: false, max: 26 });
          else if (c.t === C.HOUSE) textAt(cx, cy, 0.004, c.st === 2 ? "\u{1F3DA}️" : "\u{1F3E0}", 0.72, "#fff", { dy: 2, outline: false, max: 32 });
          else if (c.t === C.FOREST && c.st === 2) textAt(cx, cy, 0.002, "·", 0.5, "rgba(120,110,100,0.9)", { dy: 2, outline: false });
        }
      }
      // just put out / soaked: a puff of steam; just lit: a flare
      flick.forEach((f) => {
        const k = (stateTime - f.t) / 1.2;
        const x = (f.i % C.COLS) + 0.5;
        const y = Math.floor(f.i / C.COLS) + 0.5;
        if (f.kind === "lit") glow(x, y, 0.6 + k, [255, 200, 80], 0.6 * (1 - k));
        else glow(x, y, 0.5 + k * 1.2, [170, 220, 255], 0.7 * (1 - k));
      });
    }
    // the cubes' work: as planned (before the fire), or the crews live
    function drawPlan() {
      if (!plan) return;
      if (state === "plan") {
        plan.cleared.forEach(([x, y]) => w.floor(cellQ(x, y, 0.06), 0.0011, "rgba(160,110,60,0.75)", "rgba(255,210,120,0.9)", { object: true, width: 1.5 }));
        plan.soaked.forEach(([x, y]) => w.floor(cellQ(x, y, 0.1), 0.0012, "rgba(80,170,255,0.4)", "rgba(150,215,255,0.95)", { object: true, width: 1.5 }));
        plan.torches.forEach(([x, y]) => {
          w.floor(cellQ(x, y, 0.1), 0.0012, "rgba(255,150,40,0.35)", "rgba(255,190,90,0.95)", { object: true, width: 1.5 });
          textAt(x + 0.5, y + 0.5, 0.004, "\u{1F525}", 0.45, "#fff", { dy: 2, outline: false });
        });
        plan.hot.forEach((c) => textAt(c.x, c.y, 0.06, tr("too hot here"), 0.24, "#ffb090", { min: 9, max: 13 }));
      }
      const crews = state === "burn" ? liveCrews() : plan.crews;
      crews.forEach((c) => {
        const r = c.reach;
        const q = { f0: fOf(Math.max(0, c.y - r)), f1: fOf(Math.min(C.ROWS, c.y + r + 1)), r0: rOf(Math.max(0, c.x - r)), r1: rOf(Math.min(C.COLS, c.x + r + 1)) };
        w.floor(q, 0.0013, "rgba(255,110,90,0.08)", `rgba(255,140,120,${0.6 + 0.3 * Math.sin(stateTime * 4)})`, { object: true, width: 2 });
      });
    }
    function drawCubes() {
      cubes.forEach((c) => {
        if (layer.drawOutline && c.b) layer.drawOutline(w, c.b);
        textAt(c.x, c.y, (c.level ? 0.08 : 0.04) + 0.015, tagIcon(c.tag), 0.5, "#fff", { outline: false, max: 28 });
      });
      ignored.forEach((c) => {
        if (layer.drawOutline && c.b) layer.drawOutline(w, { ...c.b, gone: true });
        textAt(c.x, c.y, 0.05, tr("not in this level"), 0.22, "#c0c0c0", { min: 9, max: 12 });
      });
    }
    function drawForecast() {
      if (!forecast || state !== "plan") return;
      const F = forecast.S;
      for (let i = 0; i < F.st.length; i++) {
        if (F.st[i] !== 1 && F.st[i] !== 2) continue;
        const x = i % C.COLS;
        const y = Math.floor(i / C.COLS);
        w.floor(cellQ(x, y, 0.3), 0.0015, F.type[i] === C.HOUSE ? "rgba(255,60,40,0.7)" : "rgba(255,90,40,0.28)", null, { object: true });
      }
    }
    function drawWind() {
      const wd = S ? C.windAt(S) : (() => {
        const n = Math.hypot(L.wind.x, L.wind.y) || 1;
        return { x: L.wind.x / n, y: L.wind.y / n, s: L.wind.s };
      })();
      // an arrow beside the map (to its right), its length the wind's strength
      const cx = C.COLS + 1.1;
      const cy = C.ROWS - 1.5;
      const len = 0.6 + wd.s * 1.1;
      const a = [cx - wd.x * len * 0.5, cy - wd.y * len * 0.5];
      const b = [cx + wd.x * len * 0.5, cy + wd.y * len * 0.5];
      const side = (s) => [b[0] - (wd.x * Math.cos(s) - wd.y * Math.sin(s)) * 0.4, b[1] - (wd.x * Math.sin(s) + wd.y * Math.cos(s)) * 0.4];
      const pts = (list) => list.map(([x, y]) => [fOf(y), rOf(x), 0.002]);
      w.line3(pts([a, b]), "rgba(220,240,255,0.95)", 3, 0.03);
      w.line3(pts([side(0.5), b, side(-0.5)]), "rgba(220,240,255,0.95)", 3, 0.03);
      // (the wind's streaks drifting across the map)
      for (let k = 0; k < 6; k++) {
        const ph = ((stateTime * (0.4 + wd.s) + k * 0.37) % 1) * 2 - 0.5;
        const sx = ((k * 3.7) % C.COLS) + wd.x * ph * C.COLS * 0.5;
        const sy = ((k * 5.3 + 2) % C.ROWS) + wd.y * ph * C.ROWS * 0.5;
        if (sx < 0 || sy < 0 || sx > C.COLS || sy > C.ROWS) continue;
        w.line3(pts([[sx, sy], [sx + wd.x * 0.8, sy + wd.y * 0.8]]), "rgba(230,245,255,0.3)", 1.5, 0.03);
      }
      textAt(cx, cy - 1.3, 0.002, `${tr("wind")}${L.embers && wd.s >= 0.6 ? " · " + tr("gale") : ""}`, 0.3, "#d8ecff", { min: 9, max: 14 });
      if (L.shift && (!S || S.tick < L.shift.at)) textAt(cx, cy - 1.8, 0.002, S ? `${tr("turns in")} ${L.shift.at - S.tick}` : tr("it will turn"), 0.26, "#ffd890", { min: 9, max: 13 });
    }
    function drawAim() {
      if (!aim || state !== "burn" || !S || S.drops <= 0) return;
      const x = Math.floor(aim.x);
      const y = Math.floor(aim.y);
      const ready = S.tick >= C.DROP_AFTER;
      const q = { f0: fOf(Math.max(0, y - 1)), f1: fOf(Math.min(C.ROWS, y + 2)), r0: rOf(Math.max(0, x - 1)), r1: rOf(Math.min(C.COLS, x + 2)) };
      w.floor(q, 0.002, ready ? "rgba(90,180,255,0.18)" : null, ready ? `rgba(150,215,255,${0.7 + 0.3 * Math.sin(stateTime * 8)})` : "rgba(150,180,210,0.5)", { object: true, width: 2.5 });
    }
    function drawLegend(v) {
      if (Lynx.smallScreen() || v.w < 900) return;
      let y = v.y + 96;
      L.tags.forEach((tag) => {
        const K = C.KINDS[C.kindOf(tag)];
        ar.text(`${tag}  ${tagIcon(tag)}  ${tr(K.name)}`, v.x + v.w - 14, y, { size: 13, align: "right", color: rgb(K.color) });
        y += 18;
      });
      if (L.tags.some((t) => C.kindOf(t) === 1 || C.kindOf(t) === 2)) ar.text(tr("stacked: reaches further"), v.x + v.w - 14, y, { size: 12, align: "right", color: "#d8d0c0" });
    }

    function draw() {
      const v = ar.view;
      w.beginFrame();
      if (state === "title") {
        const small = Lynx.smallScreen();
        ar.flash("#140804", 0.6);
        ar.text(tr("FIREBREAK"), v.cx, v.y + (small ? 44 : 70), { size: small ? 30 : 46, align: "center", color: "#ffb070", font: "Impact, 'Arial Black', sans-serif", weight: "normal" });
        if (!small) ar.text(tr("Your cubes are bulldozers, water towers, a fire crew and a torch: save the village from the wildfire"), v.cx, v.y + 100, { size: 14, align: "center", color: "#ffe8d0" });
        menu.draw(v.y + (small ? 70 : 122), v.y + v.h - 70);
        if (topScore !== null) ar.text(`Best on this robot: ${topScore}`, v.cx, v.y + v.h - 24, { size: 14, align: "center", color: "#ffb070" });
        return;
      }
      drawMap();
      drawForecast();
      drawPlan();
      drawThings();
      drawWind();
      drawAim();
      drawCubes();
      if (layer.drawTags) layer.drawTags();
      // the HUD
      ar.text(tr(L.name), v.x + 14, v.y + 26, { size: 18, color: "#ffb070" });
      const now = S ? C.tally(S) : null;
      const houses = now ? now.houses : C.parse(L).type.filter((t) => t === C.HOUSE).length;
      ar.text(`\u{1F3E0} ${now ? now.saved : houses} / ${houses}  ·  ${tr("need")} ${L.need}`, v.x + 14, v.y + 48, { size: 14, color: now && now.lost ? "#ffb090" : "#fff0d8" });
      ar.text(`\u{1F332} ${Math.round(100 * (now ? now.forestLeft : 1))}%  ·  ${tr("for")} ★★★ ${Math.round(100 * L.forest)}%`, v.x + 14, v.y + 68, { size: 13, color: "#b8e0a8" });
      if (L.drops) ar.text(`\u{1F4A6} ${S ? S.drops : L.drops} ${tr("water drops")}`, v.x + 14, v.y + 88, { size: 13, color: "#a8d0ff" });
      if (state === "plan") ar.text(tr("Set the cubes down · FIRE: let the fire loose"), v.cx, v.y + v.h - 24, { size: 13, align: "center", color: "#e8d8c0" });
      if (state === "burn") {
        const hint = L.drops && S.drops > 0 ? "Move the crew · look at the fire, FIRE: drop water" : L.tags.includes(2) ? "Move the crew to the flames!" : "Watch it burn...";
        ar.text(`${tr(hint)}  ·  ${tr("tick")} ${S.tick}`, v.cx, v.y + v.h - 24, { size: 13, align: "center", color: "#e8d8c0" });
      }
      if (state === "plan" && plan && plan.tooFar) ar.text(`${tr("The bulldozers are too far apart to dig a line")} (max ${C.MAX_LINE})`, v.cx, v.y + v.h - 46, { size: 13, align: "center", color: "#ffd890" });
      if (offField) ar.text(`${offField} ${tr(offField === 1 ? "cube off the map" : "cubes off the map")}`, v.cx, v.y + 26, { size: 13, align: "center", color: "#d8c8b0" });
      drawLegend(v);
      if (toast) ar.text(toast.text, v.cx, toast.text.length > 60 ? v.y + v.h - 66 : v.y + 54, { size: toast.text.length > 60 ? 15 : 17, align: "center", color: toast.color, alpha: clamp(toast.t * 2, 0, 1) });
      if (layer.drawStatus) layer.drawStatus();
      if (state === "lost") {
        ar.flash("#140804", 0.4);
        ar.banner(tr("THE VILLAGE BURNED"), `${result.saved} / ${result.houses} ${tr("houses standing")} · ${tr("need")} ${L.need}`, { color: "#ff9a7a" });
        if (stateTime > 0.8) ar.text(tr("Press FIRE to try again"), v.cx, v.cy + v.h * 0.22, { size: 14, align: "center" });
      }
      if (state === "won") {
        ar.flash("#140804", 0.4);
        ar.banner(tr("FIRE'S OUT!"), `${tr(L.name)} · ${"★".repeat(result.stars)}${"☆".repeat(3 - result.stars)} · \u{1F3E0} ${result.saved}/${result.houses} · \u{1F332} ${Math.round(100 * result.forestLeft)}% · ${tr("score")} ${result.score}`, { color: "#ffd070" });
        if (rankMsg) ar.text(rankMsg, v.cx, v.cy + v.h * 0.16, { size: 15, align: "center", color: "#ffb070" });
        if (stateTime > 1.2) ar.text(tr(result.stars < 3 ? "Press FIRE to try for more stars" : "Press FIRE for the level menu"), v.cx, v.cy + v.h * 0.22, { size: 14, align: "center" });
      }
    }

    ar.onFrame((now, dt) => {
      update(Math.min(dt, 0.1));
      draw();
    });
    return {
      actionLabel: "\u{1F525} Fire",
      snapshot: () => ({
        state, level: L && L.id, tries, offField, result,
        tick: S && S.tick, drops: S && S.drops,
        cubes: cubes.map((c) => `${c.tag}${c.level ? "^" : ""}@(${Math.floor(c.x)},${Math.floor(c.y)})`),
        plan: plan && { cleared: plan.cleared.length, soaked: plan.soaked.length, torches: plan.torches.length, crews: plan.crews.length, hot: plan.hot.length, tooFar: plan.tooFar },
        tally: S && C.tally(S),
      }),
      debug: {
        core: C, startLevel: (n) => startLevel(n), ignite, waterDrop,
        // run the fire to its end at once
        finish() {
          while (state === "burn") tick();
        },
        // pretend cubes, in cells: [{tag, x, y, level}] (null: the real ones)
        setCubes(list) {
          fakeCubes = list ? list.map((c) => ({ level: 0, ...c })) : null;
        },
      },
    };
  };
})(window.Lynx);
