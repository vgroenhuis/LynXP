// Star Sling -- a gravity puzzle on the floor, played with the tagged cubes.
// A patch of space appears in front of the robot: a launcher, a dock, stardust,
// and in later levels suns and rocks. The launcher is bolted down -- its
// heading and speed are fixed -- so the probe flies where gravity takes it,
// and the gravity is yours: every cube is a body (tag % 6):
//   0 Moon   1 Planet   2 Gas giant  (pull: more and more)
//   3 Repeller (pushes)   4 / 5 a pair of wormholes (in at one, out at the other)
// Cubes stacked are one body with all their mass.
//
// Set the cubes down, watch the start of the flight (the preview: how much
// of it, a setting), FIRE launches. The probe docks, crashes (into a body,
// a sun or a rock) or drifts off the field. Stars: docked; all the dust on the
// way; within the level's par of launches.
//
// The flight itself and the levels are in sling_core.js (shared with the
// level checker, tools/sling_check.js). Drawing: the 2D canvas through
// world3d.js; the cubes' outlines from cubes.js.

window.Lynx = window.Lynx || {};
Lynx.games = Lynx.games || {};

(function (Lynx) {
  const C = Lynx.slingCore;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const ICON = ["\u{1F311}", "\u{1FA90}", "\u{1F7E0}", "\u{1F9F2}", "\u{1F300}", "\u{1F300}"];
  const PREVIEW_S = { off: 0, short: 1.2, long: 3, full: 14 };

  Lynx.games.sling = (ar, cfg, app) => {
    const T = clamp((+cfg.cellCm || 5) / 100, 0.035, 0.1); // m: a cell
    const PREVIEW = PREVIEW_S[cfg.preview] !== undefined ? PREVIEW_S[cfg.preview] : PREVIEW_S.short;
    const SPEED = clamp(+cfg.speed || 1, 0.5, 3);
    const w = Lynx.world3d(ar, { textures: false });
    const layer = Lynx.cubeLayer(ar, app, {});
    const tr = Lynx.tr || ((t) => t);
    const sfx = (n) => Lynx.sfx.play(n);

    let state = "title"; // title | aim | flying | result | won
    let stateTime = 0;
    let levelIdx = 0;
    let L = null;
    let launches = 0;
    let cubes = []; // on the field: [{tag, x, y, level, b}] (cells)
    let ignored = []; // cubes of kinds the level isn't for
    let offField = 0;
    let bodies = [];
    let preview = null;
    let flight = null; // {res, bodies, t, i (path index reached), dust: Set}
    let lastEnd = null; // how the last flight ended: {end, what, x, y, t}
    let bestDust = 0;
    let toast = null;
    let result = null;
    let rankMsg = "";
    let topScore = null;
    let fakeCubes = null; // (tests: pretend cubes, in cells)
    let starsBg = [];
    Lynx.bestScore("sling").then((b) => (topScore = b));
    const say = (text, color = "#e8f0ff", t = 2.2) => (toast = { text, color, t });

    // -- the field's frame: cells (x across, y away) <-> local f, r ----------------------------------------------------
    const F0 = 0.04; // its near edge, ahead of the anchor
    const W = C.COLS * T;
    const fOf = (y) => F0 + y * T;
    const rOf = (x) => -W / 2 + x * T;
    const P = (x, y, h = 0) => w.project(fOf(y), rOf(x), h);
    const toCell = (b) => {
      const l = w.toLocal(b.x, b.y);
      return { x: (l.r + W / 2) / T, y: (l.f - F0) / T };
    };
    const onField = (c) => c.x >= 0 && c.y >= 0 && c.x <= C.COLS && c.y <= C.ROWS;

    // -- the cubes: the bodies -------------------------------------------------------------------------------------------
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
      bodies = C.bodiesFrom(cubes);
    }

    // -- flow ------------------------------------------------------------------------------------------------------------
    function startLevel(n) {
      levelIdx = n;
      L = C.LEVELS[n];
      const th = ar.pose.theta;
      w.setAnchor({ x: ar.pose.x + Math.cos(th) * 0.17, y: ar.pose.y + Math.sin(th) * 0.17, th });
      launches = 0;
      flight = null;
      lastEnd = null;
      bestDust = 0;
      result = null;
      rankMsg = "";
      let s = 17 + n * 31;
      const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      starsBg = Array.from({ length: 70 }, () => ({ x: rnd() * C.COLS, y: rnd() * C.ROWS, s: 0.5 + rnd() * 1.4, ph: rnd() * 6.28 }));
      state = "aim";
      stateTime = 0;
      readCubes();
      say(tr(L.blurb), "#d8e4ff", 6);
      sfx("go");
    }
    function launch() {
      readCubes();
      const frozen = bodies.map((b) => ({ ...b }));
      // (the pairs again: a copy's partner is the copy of its partner)
      frozen.forEach((b) => b.hole && b.to && (b.to = frozen[bodies.indexOf(b.to)]));
      launches++;
      flight = { res: C.fly(L, frozen), bodies: frozen, t: 0, i: 0, dust: new Set(), jumped: 0 };
      state = "flying";
      stateTime = 0;
      sfx("rocket");
    }
    function land() {
      const r = flight.res;
      lastEnd = { end: r.end, what: r.what, x: r.at.x, y: r.at.y, t: 0 };
      bestDust = Math.max(bestDust, r.dust.length);
      if (r.end === "dock") return win();
      state = "result";
      stateTime = 0;
      if (r.end === "crash") {
        sfx("explode");
        const into = r.what === "rock" ? "a rock" : r.what === "sun" ? "the sun" : C.KINDS[r.what] ? C.KINDS[r.what].name : "";
        say(`${tr("Crashed into")} ${tr(into)}`, "#ffa08a", 2.5);
      } else {
        sfx("fail");
        say(tr("Lost in space"), "#ffd890", 2.5);
      }
    }
    function win() {
      const dust = flight.res.dust.length;
      const all = dust === L.dust.length;
      const par = launches <= (L.par || 3);
      const stars = 1 + (all ? 1 : 0) + (par ? 1 : 0);
      const score = 100 + 40 * dust + 20 * Math.max(0, 5 - launches) + 25 * levelIdx;
      result = { stars, score, dust, all, par };
      state = "won";
      stateTime = 0;
      sfx("levelup");
      try {
        const done = JSON.parse(localStorage.getItem("slingDone") || "{}");
        done[L.id] = Math.max(done[L.id] || 0, stars);
        localStorage.setItem("slingDone", JSON.stringify(done));
      } catch (e) {
        // (not remembered)
      }
      Lynx.submitScore("sling", score).then((rank) => {
        rankMsg = rank ? `#${rank} on the robot's scoreboard!` : "";
        if (rank === 1) topScore = score;
      });
      if (levelIdx + 1 < C.LEVELS.length) menu.select(levelIdx + 1);
    }
    const doneStars = () => {
      try {
        return JSON.parse(localStorage.getItem("slingDone") || "{}");
      } catch (e) {
        return {};
      }
    };
    const menu = Lynx.levelMenu(ar, {
      key: "sling",
      levels: C.LEVELS.map((l) => {
        const s = doneStars()[l.id] || 0;
        return {
          name: `${tr(l.name)}${s ? "  " + "★".repeat(s) : ""}`,
          note: l.tags.map((t) => ICON[t]).join(" "),
          blurb: tr(l.blurb),
        };
      }),
      active: () => state === "title",
      onStart: (i) => startLevel(i),
      color: "#9fd4ff",
    });

    Lynx.onAction("fire", () => {
      Lynx.sfx.unlock();
      if (state === "title") return startLevel(menu.sel);
      if (state === "aim") return launch();
      if (state === "flying") return (flight.t = flight.res.t); // (to the end)
      if (state === "result" && stateTime > 0.4) {
        state = "aim";
        stateTime = 0;
        return;
      }
      if (state === "won" && stateTime > 1.2) state = "title";
    });
    const touch = Lynx.touchButtons();
    touch.add("\u{1F3E0} Menu", () => {
      if (state !== "title") state = "title";
    });

    // -- the loop --------------------------------------------------------------------------------------------------------
    function update(dt) {
      stateTime += dt;
      if (toast && (toast.t -= dt) <= 0) toast = null;
      if (lastEnd) lastEnd.t += dt;
      if (state === "title") return;
      if (state !== "flying") readCubes();
      if (state === "aim") preview = PREVIEW > 0 ? C.fly(L, bodies, { maxT: PREVIEW }) : null;
      if (state === "result" && stateTime > 2.2) {
        state = "aim";
        stateTime = 0;
      }
      if (state === "flying") {
        flight.t += dt * SPEED;
        const p = flight.res.path;
        while (flight.i < p.length - 1 && p[flight.i + 1][2] <= flight.t) {
          flight.i++;
          if (isNaN(p[flight.i][0])) sfx("zap");
        }
        // the dust it has reached by now
        flight.res.dust.forEach((k) => {
          if (flight.dust.has(k)) return;
          const d = L.dust[k];
          const q = p[flight.i];
          if (q && Math.hypot(q[0] - d[0], q[1] - d[1]) < C.DUST_R + 0.05) {
            flight.dust.add(k);
            sfx("coin");
          }
        });
        if (flight.t >= flight.res.t) {
          flight.res.dust.forEach((k) => flight.dust.add(k));
          land();
        }
      }
    }

    // -- drawing ---------------------------------------------------------------------------------------------------------
    const ctx = ar.ctx;
    function dot(p, r, color) {
      if (!p) return;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, 2 * Math.PI);
      ctx.fill();
    }
    const circle = (x, y, rad, fill, stroke, h = 0, width = 1.5) => {
      const p = w.toWorld(fOf(y), rOf(x));
      ctx.lineWidth = width;
      ar.floorCircle(p.x, p.y, rad * T, fill, stroke, h);
    };
    const glow = (x, y, rad, color, alpha, h = 0) => {
      const p = w.toWorld(fOf(y), rOf(x));
      ar.floorGlow(p.x, p.y, rad * T, color, alpha, 0.35, h);
    };
    // a lit ball floating at (x, y), its centre h up (m), its radius rad (cells)
    function ball(x, y, h, rad, color, o = {}) {
      const p = P(x, y, h);
      if (!p) return;
      const R = Math.max(3, rad * T * p.ppm);
      const c = color;
      const lite = [Math.min(255, c[0] + 90), Math.min(255, c[1] + 90), Math.min(255, c[2] + 90)];
      const dark = [c[0] * 0.25, c[1] * 0.25, c[2] * 0.3];
      if (o.halo) ar.glow(p.x, p.y, R * 2.2, [[0, rgb(c, 0.5)], [1, rgb(c, 0)]], 1);
      const g = ctx.createRadialGradient(p.x - R * 0.35, p.y - R * 0.35, R * 0.1, p.x, p.y, R);
      g.addColorStop(0, rgb(lite));
      g.addColorStop(0.55, rgb(c));
      g.addColorStop(1, rgb(dark));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, R, 0, 2 * Math.PI);
      ctx.fill();
      if (o.bands) {
        // a gas giant's bands
        ctx.save();
        ctx.clip();
        ctx.strokeStyle = "rgba(120,60,20,0.35)";
        ctx.lineWidth = Math.max(1, R * 0.16);
        [-0.45, -0.1, 0.3].forEach((k) => {
          ctx.beginPath();
          ctx.moveTo(p.x - R, p.y + k * R);
          ctx.lineTo(p.x + R, p.y + k * R + R * 0.1);
          ctx.stroke();
        });
        ctx.restore();
      }
      if (o.ring) {
        ctx.strokeStyle = rgb(lite, 0.8);
        ctx.lineWidth = Math.max(1, R * 0.12);
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, R * 1.7, R * 0.45, -0.25, 0, 2 * Math.PI);
        ctx.stroke();
      }
    }
    function line(points, color, width) {
      // cells [[x, y]...] at h ~ 0, broken at NaN
      let run = [];
      const flush = () => {
        if (run.length > 1) w.line3(run, color, width, 0.03);
        run = [];
      };
      points.forEach((q) => (isNaN(q[0]) ? flush() : run.push([fOf(q[1]), rOf(q[0]), 0.003])));
      flush();
    }

    function drawField() {
      const q = { f0: F0, f1: F0 + C.ROWS * T, r0: -W / 2, r1: W / 2 };
      w.floor(q, 0.0003, "rgba(4,6,22,0.78)", "rgba(120,170,255,0.55)", { width: 2, object: true });
      for (let x = 2; x < C.COLS; x += 2) line([[x, 0], [x, C.ROWS]], "rgba(110,140,255,0.10)", 1);
      for (let y = 2; y < C.ROWS; y += 2) line([[0, y], [C.COLS, y]], "rgba(110,140,255,0.10)", 1);
      starsBg.forEach((s) => {
        const p = P(s.x, s.y, 0.0005);
        if (p) dot(p, s.s * clamp(p.ppm * T * 0.03, 0.5, 1.5), `rgba(220,230,255,${0.35 + 0.3 * Math.sin(stateTime * 1.5 + s.ph)})`);
      });
    }
    function drawLevel() {
      const t = stateTime;
      // the dock: rings closing in
      const d = L.dock;
      glow(d.x, d.y, d.r * 1.6, [90, 255, 160], 0.35);
      for (let k = 0; k < 3; k++) {
        const f = ((t * 0.6 + k / 3) % 1);
        circle(d.x, d.y, d.r * (1.3 - 0.6 * f), null, `rgba(120,255,170,${0.9 * f})`, 0.001, 2);
      }
      circle(d.x, d.y, d.r, null, "rgba(140,255,190,0.95)", 0.001, 2.5);
      const pd = P(d.x, d.y, 0.002);
      if (pd) ar.text(tr("DOCK"), pd.x, pd.y + 4, { size: clamp(T * pd.ppm * 0.32, 8, 14), align: "center", color: "#b0ffd0" });
      // the rocks: lumps with a lit top
      (L.rocks || []).forEach((r) => {
        circle(r.x, r.y, r.r, "rgba(70,56,46,0.95)", "rgba(30,22,18,0.9)", 0);
        circle(r.x - r.r * 0.12, r.y + r.r * 0.12, r.r * 0.7, "rgba(120,100,82,0.95)", null, 0.012);
        circle(r.x - r.r * 0.2, r.y + r.r * 0.22, r.r * 0.3, "rgba(160,140,118,0.8)", null, 0.016);
      });
      // the suns
      (L.suns || []).forEach((s) => {
        glow(s.x, s.y, s.r * 3.2, [255, 170, 60], 0.45 + 0.08 * Math.sin(t * 3));
        ball(s.x, s.y, s.r * T, s.r, [255, 200, 80], { halo: true });
      });
      // the dust (gone once picked up in this flight)
      L.dust.forEach((q, k) => {
        if (flight && state !== "aim" && flight.dust.has(k)) return;
        glow(q[0], q[1], 0.5, [255, 220, 120], 0.55 + 0.25 * Math.sin(t * 4 + k));
        const p = P(q[0], q[1], 0.006);
        if (p) ar.text("✦", p.x, p.y + 5, { size: clamp(T * p.ppm * 0.5, 9, 22), align: "center", color: "#ffe9a0" });
      });
      // the launcher: a pad, and its fixed heading
      const la = L.launch;
      const a = (la.a * Math.PI) / 180;
      circle(la.x, la.y, 0.45, "rgba(40,60,90,0.9)", "rgba(160,200,255,0.9)", 0.002, 2);
      const tip = [la.x + Math.sin(a) * 1.1, la.y + Math.cos(a) * 1.1];
      line([[la.x, la.y], tip], "rgba(160,220,255,0.95)", 3);
      const side = (s) => [tip[0] - Math.sin(a + s) * 0.35, tip[1] - Math.cos(a + s) * 0.35];
      line([side(0.5), tip, side(-0.5)], "rgba(160,220,255,0.95)", 3);
    }
    function drawBodies(list, live) {
      const t = stateTime;
      list.forEach((b) => {
        const K = C.KINDS[b.kind];
        if (b.hole) {
          const paired = !!b.to;
          const col = K.color;
          glow(b.x, b.y, 0.9, col, paired ? 0.5 : 0.18);
          // a swirl: arms turning into the middle
          for (let arm = 0; arm < 3; arm++) {
            const pts = [];
            for (let k = 0; k <= 10; k++) {
              const rr = 0.55 * (1 - k / 11);
              const ang = arm * 2.094 + k * 0.45 + t * (paired ? 2.5 : 0.6) * (b.kind === 4 ? 1 : -1);
              pts.push([b.x + rr * Math.cos(ang), b.y + rr * Math.sin(ang)]);
            }
            line(pts, rgb(col, paired ? 0.9 : 0.35), 2);
          }
          const p = P(b.x, b.y, 0.01);
          if (p) ar.text(b.kind === 4 ? "A" : "B", p.x, p.y - clamp(T * p.ppm * 0.5, 8, 22), { size: clamp(T * p.ppm * 0.35, 9, 16), align: "center", color: rgb(col) });
          return;
        }
        // its pull (or push): rings on the floor, more for more mass
        const n = Math.min(4, Math.ceil(Math.abs(b.m) / 1.3));
        for (let k = 1; k <= n; k++) {
          const f = b.m > 0 ? 1 - ((t * 0.35 + k / n) % 1) : (t * 0.35 + k / n) % 1; // (in for a pull, out for a push)
          circle(b.x, b.y, b.r + 0.25 + f * (0.5 + Math.abs(b.m) * 0.25), null, rgb(K.color, 0.45 * (1 - f) + 0.05), 0.001, 1.5);
        }
        const h = (b.n > 1 ? 0.08 : 0.04) + 0.006 + b.r * T * 0.6;
        const kinds = b.kinds || [b.kind];
        const main = kinds.reduce((m, k) => (Math.abs(C.KINDS[k].m) > Math.abs(C.KINDS[m].m) ? k : m), kinds[0]);
        const col = b.m < 0 ? C.KINDS[3].color : C.KINDS[main].color;
        // (a thin stalk down to the floor: where it stands, also with no cube to see)
        const foot = P(b.x, b.y, 0.001);
        const top = P(b.x, b.y, h);
        if (foot && top) {
          ctx.strokeStyle = rgb(col, 0.35);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(foot.x, foot.y);
          ctx.lineTo(top.x, top.y);
          ctx.stroke();
        }
        ball(b.x, b.y, h, b.r * 0.6, col, { bands: main === 2 && b.m > 0, ring: main === 1 && b.m > 0, halo: b.m < 0 });
        if (live && b.n > 1) {
          const p = P(b.x, b.y, h + b.r * T * 0.7);
          if (p) ar.text(`×${(Math.abs(b.m) / Math.abs(C.KINDS[main].m) || 1).toFixed(1).replace(".0", "")}`, p.x, p.y - 4, { size: 12, align: "center", color: "#ffffff" });
        }
      });
    }
    function drawCubes() {
      if (!layer.drawOutline) return;
      cubes.forEach((c) => c.b && layer.drawOutline(w, c.b));
      ignored.forEach((c) => {
        if (c.b) layer.drawOutline(w, { ...c.b, gone: true });
        const p = P(c.x, c.y, 0.05);
        if (p) ar.text(tr("not in this level"), p.x, p.y, { size: 11, align: "center", color: "#a8a8c0" });
      });
    }
    function drawPreview() {
      if (!preview || state !== "aim") return;
      const p = preview.path;
      for (let i = 2; i < p.length; i += 3) {
        if (isNaN(p[i][0])) continue;
        const q = P(p[i][0], p[i][1], 0.003);
        const fade = 1 - p[i][2] / Math.max(PREVIEW, 0.1);
        dot(q, clamp(T * (q ? q.ppm : 0) * 0.05, 1.5, 4), `rgba(130,230,255,${0.25 + 0.7 * fade})`);
      }
      if (preview.end === "crash") {
        const q = P(preview.at.x, preview.at.y, 0.004);
        if (q) ar.text("✖", q.x, q.y + 5, { size: 16, align: "center", color: "#ff8a7a" });
      }
    }
    function drawFlight() {
      if (!flight || (state !== "flying" && state !== "result" && state !== "won")) return;
      const p = flight.res.path;
      const i = flight.i;
      // the trail: all of it, faint; the last second bright
      line(p.slice(0, i + 1), "rgba(130,220,255,0.35)", 2);
      const recent = [];
      for (let k = i; k >= 0 && p[k][2] > flight.t - 0.8; k--) recent.unshift(p[k]);
      line(recent, "rgba(200,245,255,0.95)", 3);
      if (state === "flying" && p[i] && !isNaN(p[i][0])) {
        glow(p[i][0], p[i][1], 0.6, [160, 230, 255], 0.8, 0.002);
        ball(p[i][0], p[i][1], 0.012, 0.18, [230, 250, 255]);
      }
      if (lastEnd && lastEnd.end === "crash" && lastEnd.t < 1.2) {
        const k = lastEnd.t / 1.2;
        glow(lastEnd.x, lastEnd.y, 0.5 + k * 2, [255, 150, 60], 0.9 * (1 - k));
      }
    }
    function drawLegend(v) {
      if (Lynx.smallScreen() || v.w < 900) return;
      L.tags.forEach((tag, i) => {
        const K = C.KINDS[tag];
        ar.text(`${tag}  ${ICON[tag]}  ${tr(K.name)}`, v.x + v.w - 14, v.y + 76 + i * 18, { size: 13, align: "right", color: rgb(K.color) });
      });
      if (L.tags.some((t) => C.KINDS[t].m)) ar.text(tr("stacked: their masses add up"), v.x + v.w - 14, v.y + 76 + L.tags.length * 18, { size: 12, align: "right", color: "#b8c4e0" });
    }

    function draw() {
      const v = ar.view;
      w.beginFrame();
      if (state === "title") {
        const small = Lynx.smallScreen();
        ar.flash("#02040f", 0.6);
        ar.text(tr("STAR SLING"), v.cx, v.y + (small ? 44 : 70), { size: small ? 30 : 46, align: "center", color: "#9fd4ff", font: "Impact, 'Arial Black', sans-serif", weight: "normal" });
        if (!small) ar.text(tr("Your cubes are moons, planets and wormholes: bend the probe's flight into the dock"), v.cx, v.y + 100, { size: 14, align: "center", color: "#d8e4ff" });
        menu.draw(v.y + (small ? 70 : 122), v.y + v.h - 70);
        if (topScore !== null) ar.text(`Best on this robot: ${topScore}`, v.cx, v.y + v.h - 24, { size: 14, align: "center", color: "#9fd4ff" });
        return;
      }
      drawField();
      drawLevel();
      drawCubes();
      drawBodies(state === "aim" || state === "title" ? bodies : flight ? flight.bodies : bodies, state === "aim");
      drawPreview();
      drawFlight();
      if (layer.drawTags) layer.drawTags();
      // the HUD
      ar.text(tr(L.name), v.x + 14, v.y + 26, { size: 18, color: "#9fd4ff" });
      ar.text(`${tr("Launches")}: ${launches}  ·  ${tr("par")} ${L.par || 3}`, v.x + 14, v.y + 48, { size: 13, color: "#d0dcf8" });
      const got = flight && state !== "aim" ? flight.dust.size : 0;
      ar.text(`✦ ${got} / ${L.dust.length}${bestDust && state === "aim" ? `  (${tr("best")} ${bestDust})` : ""}`, v.x + 14, v.y + 68, { size: 14, color: "#ffe9a0" });
      if (state === "aim") ar.text(tr("Set the cubes down · FIRE: launch"), v.cx, v.y + v.h - 24, { size: 13, align: "center", color: "#b8c8e8" });
      if (state === "flying") ar.text(tr("FIRE: skip to the end"), v.cx, v.y + v.h - 24, { size: 13, align: "center", color: "#8898b8" });
      if (offField) ar.text(`${offField} ${tr(offField === 1 ? "cube off the field" : "cubes off the field")}`, v.cx, v.y + 26, { size: 13, align: "center", color: "#b0bce0" });
      if (L.tags.includes(4) !== L.tags.includes(5) || (state === "aim" && bodies.some((b) => b.hole && !b.to))) {
        if (state === "aim" && !toast) ar.text(tr("A wormhole needs its pair (cubes 4 and 5)"), v.cx, v.y + v.h - 46, { size: 13, align: "center", color: "#c8b8ff" });
      }
      drawLegend(v);
      // (a level's long tip: down by the hint line, clear of the HUD)
      if (toast) ar.text(toast.text, v.cx, toast.text.length > 60 ? v.y + v.h - 66 : v.y + 54, { size: toast.text.length > 60 ? 15 : 17, align: "center", color: toast.color, alpha: clamp(toast.t * 2, 0, 1) });
      if (layer.drawStatus) layer.drawStatus();
      if (state === "won") {
        ar.flash("#02040f", 0.4);
        ar.banner(tr("DOCKED!"), `${tr(L.name)} · ${"★".repeat(result.stars)}${"☆".repeat(3 - result.stars)} · ✦ ${result.dust}/${L.dust.length} · ${launches} ${tr(launches === 1 ? "launch" : "launches")} · ${tr("score")} ${result.score}`, { color: "#9fffc4" });
        if (rankMsg) ar.text(rankMsg, v.cx, v.cy + v.h * 0.16, { size: 15, align: "center", color: "#9fd4ff" });
        if (stateTime > 1.2) ar.text(tr("Press FIRE for the level menu"), v.cx, v.cy + v.h * 0.22, { size: 14, align: "center" });
      }
    }

    ar.onFrame((now, dt) => {
      update(Math.min(dt, 0.1));
      draw();
    });
    return {
      actionLabel: "\u{1F680} Launch",
      snapshot: () => ({
        state, level: L && L.id, launches, offField, result, bestDust,
        bodies: bodies.map((b) => `${C.KINDS[b.kind].key}${b.n > 1 ? "x" + b.n : ""}@(${b.x.toFixed(1)},${b.y.toFixed(1)}) m${b.m}`),
        lastEnd: lastEnd && { end: lastEnd.end, what: lastEnd.what },
        preview: preview && preview.end,
      }),
      debug: {
        core: C, startLevel: (n) => startLevel(n), launch,
        // pretend cubes, in cells: [{tag, x, y, level}] (null: the real ones)
        setCubes(list) {
          fakeCubes = list ? list.map((c) => ({ level: 0, ...c })) : null;
        },
      },
    };
  };
})(window.Lynx);
