// Rover Route -- the robot drives itself; the tagged cubes are its road signs.
// A course appears on the floor in front of the robot: a garage to park in,
// crystals to pick up, pits, the field's edge, sentry drones -- and in some
// levels bugs. No hero to steer: the robot is the rover, and once it's off
// it drives on its own, straight ahead, until a cube stands in its way.
// Each cube is a sign (tag % 6): 0 Left, 1 Right, 2 Wait, 3 U-turn, 4 Orbit,
// 5 Arrow -- and its orientation counts: a turn lines the rover up with the
// cube's sides (a Left cube set at a slant turns it less than a quarter),
// and a directional cube's arrow points the way at any angle (see
// rover_core.js for the rules and the levels).
//
// While the rover waits at the start the cubes are read (the camera still)
// and the route shows on the floor -- all of it, up to the first sign, or
// none (a setting). FIRE: off it goes. The route is worked out right then
// (rover_core.js plan()) and the robot follows it with "goto" targets a few
// cm ahead of where it should be; the course's clock (the sentries, the
// bugs) only runs while the robot keeps up, so what was shown is what
// happens. Bugs crawl at the rover: aim the camera at them (the right stick
// -- the camera keeps its heading while the rover turns under it) and FIRE.
// When the run is over the robot drives back to the start along its own
// track, for the next try.

window.Lynx = window.Lynx || {};
Lynx.games = Lynx.games || {};

(function (Lynx) {
  const C = Lynx.roverCore;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const wrap = C.wrap;
  const LOOK_M = 0.06; // the goto target, this far along the route ahead of where the rover should be
  const LAG_M = 0.08; // the course's clock stops while the robot is further than this off...
  const LAG_TURN = 0.5; // ...or its heading this far off in a turn (rad)
  const LAG_DRIVE = 0.75; // ...or driving
  const SEND_MS = 100;
  const BUG_BITE = 0.1; // m from the rover
  const ZAP_R = 0.09; // m from where the camera looks
  const SHOT_S = 0.3;
  const END_TEXT = {
    garage: "PARKED!",
    guarded: "PATROL DONE!",
    bump: "Bumped into a cube",
    pit: "Into the pit",
    edge: "Off the field",
    sentry: "Caught by the sentry",
    battery: "Out of battery",
    bitten: "The bugs got the rover",
    stopped: "Stopped",
  };

  Lynx.games.rover = (ar, cfg, app) => {
    const PREVIEW = cfg.preview === "full" || cfg.preview === "off" ? cfg.preview : "next";
    const w = Lynx.world3d(ar, { textures: false });
    const layer = Lynx.cubeLayer(ar, app, {});
    const tr = Lynx.tr || ((t) => t);
    const sfx = (n) => Lynx.sfx.play(n);

    let state = "title"; // title | build | run | return | won
    let stateTime = 0;
    let levelIdx = 0;
    let L = null;
    let cubes = []; // the signs seen: [{tag, x, y, yaw, heading, level, b}] (the course's frame)
    let ignored = 0; // cubes of kinds the level isn't for (still in the way)
    let route = null; // the route planned (build: from the cubes now; run: frozen at the start)
    let routeKey = "";
    let runT = 0; // the course's clock in a run (s)
    let frozenFor = 0; // how long the robot has been behind
    let evIdx = 0;
    let picked = new Set();
    let usedNow = new Set(); // the signs the rover has met so far in this run
    let outcome = null; // how the last run ended: {end, stars, score, ...}
    let tries = 0;
    let bugs = [];
    let spawns = [];
    let spawnIdx = 0;
    let shields = 0;
    let lost = 0;
    let zapped = 0;
    let shotAt = -1e9;
    let shot = null; // the last shot: {x, y, t, hit}
    let pops = []; // little bursts: {x, y, t, color}
    let ret = null; // driving back: {path, i, at, paused}
    let toast = null;
    let rankMsg = "";
    let topScore = null;
    let fakeCubes = null; // (tests: pretend cubes, in the course's frame)
    let lastSend = 0;
    Lynx.bestScore("rover").then((b) => (topScore = b));
    const say = (text, color = "#e8fff0", t = 2.4) => (toast = { text, color, t });

    // -- the robot's own pose (telemetry, not delayed for the video) --------------------------------------------------
    const live = { x: 0, y: 0, th: 0, at: -1e9 };
    ar.onDestroy(
      Lynx.control.onMessage("pose", (m) => {
        if (typeof m.theta === "number") Object.assign(live, { x: m.x, y: m.y, th: m.theta, at: performance.now() });
      }),
    );
    const fresh = () => performance.now() - live.at < 600;
    // The course's frame: X ahead of the robot where the level started, Y to its left (world3d's f and -r)
    let A = { x: 0, y: 0, th: 0 };
    const toW = (X, Y) => w.toWorld(X, -Y);
    const fromW = (x, y) => {
      const l = w.toLocal(x, y);
      return { X: l.f, Y: -l.r };
    };
    const P = (X, Y, h = 0) => w.project(X, -Y, h);
    const rover = () => {
      const p = fresh() ? live : { x: ar.pose.x, y: ar.pose.y, th: ar.pose.theta };
      const l = fromW(p.x, p.y);
      return { x: l.X, y: l.Y, h: wrap(p.th - A.th) };
    };

    // The rover drives itself: the drive input is kept from the robot -- except
    // at the level menu, to put the robot where the course should start.
    if (Lynx.control.setDriveFilter) Lynx.control.setDriveFilter((j1, j2) => (state === "title" ? { j1, j2 } : null));
    function stopRobot() {
      Lynx.control.send({ type: "joystick", j1: 0, j2: 0 }); // (out of goto)
    }
    ar.onDestroy(() => {
      if (Lynx.control.setDriveFilter) Lynx.control.setDriveFilter(null);
      if (state === "run" || state === "return") stopRobot();
    });

    // -- the cubes: the signs ---------------------------------------------------------------------------------------------
    function readCubes() {
      const all = fakeCubes || (layer.blocks() || []).filter((b) => Number.isInteger(b.tag) && !layer.frameCube(b.tag)).map((b) => {
        const l = fromW(b.x, b.y);
        return { tag: b.tag, x: l.X, y: l.Y, yaw: wrap((b.yaw || 0) - A.th), heading: typeof b.heading === "number" ? wrap(b.heading - A.th) : null, level: b.level || 0, b };
      });
      cubes = all;
      ignored = C.stacks(all).filter((c) => !L.tags.includes(C.kindOf(c.tag))).length;
    }
    // the route from the cubes as they are (again only when they've moved)
    function replan(force) {
      const key = cubes.map((c) => `${c.tag}:${c.x.toFixed(3)},${c.y.toFixed(3)},${(c.yaw || 0).toFixed(2)},${c.heading === null ? "" : c.heading.toFixed(2)},${c.level}`).join("|");
      if (!force && key === routeKey && route) return;
      routeKey = key;
      route = C.plan(L, cubes);
    }

    // -- flow ---------------------------------------------------------------------------------------------------------------
    function startLevel(n) {
      levelIdx = n;
      L = C.LEVELS[n];
      const p = fresh() ? live : { x: ar.pose.x, y: ar.pose.y, th: ar.pose.theta };
      A = { x: p.x, y: p.y, th: p.th };
      w.setAnchor(A);
      tries = 0;
      outcome = null;
      rankMsg = "";
      route = null;
      routeKey = "";
      toBuild();
      say(tr(L.blurb), "#e0fff0", 7);
      sfx("go");
      // the camera: down at the course
      const cw = ar.cameraWorld ? ar.cameraWorld() : { h: 0.1 };
      const tilt = ((((ar.calib && ar.calib.tiltRad) || 0) - Math.atan2(cw.h, 0.5)) * 180) / Math.PI;
      if (Lynx.control.absoluteAim() && Lynx.cam && Lynx.cam.aimTo) Lynx.cam.aimTo(tilt);
      else Lynx.control.send({ type: "aim", heading: +A.th.toFixed(4), tilt: +tilt.toFixed(1) });
    }
    function toBuild() {
      state = "build";
      stateTime = 0;
      bugs = [];
      pops = [];
      shot = null;
      ret = null;
      readCubes();
      replan(true);
    }
    function go() {
      if (!fresh()) {
        say(tr("No pose from the robot -- is it connected?"), "#ffb0a0");
        return;
      }
      readCubes();
      replan(true);
      tries++;
      runT = 0;
      frozenFor = 0;
      evIdx = 0;
      picked = new Set();
      usedNow = new Set();
      spawns = C.bugSpawns(L);
      spawnIdx = 0;
      bugs = [];
      shields = L.shields || 0;
      lost = 0;
      zapped = 0;
      outcome = null;
      lastSend = 0;
      state = "run";
      stateTime = 0;
      sfx("go");
    }
    // the run is over: how, the stars, then back to the start
    function endRun(end) {
      stopRobot();
      const ok = end === "garage" || end === "guarded";
      const res = { ...route, end: { ...route.end, end }, picked };
      const stars = ok ? C.stars(L, res, { lost, shields }) : 0;
      const score = ok ? 100 + 40 * picked.size + 15 * zapped + 30 * shields + 25 * levelIdx + (route.used.size <= (L.par || 9) ? 50 : 0) : 0;
      outcome = { end, ok, stars, score, crystals: picked.size, zapped, shields };
      if (ok) {
        sfx("levelup");
        try {
          const done = JSON.parse(localStorage.getItem("roverDone") || "{}");
          done[L.id] = Math.max(done[L.id] || 0, stars);
          localStorage.setItem("roverDone", JSON.stringify(done));
        } catch (e) {
          // (not remembered)
        }
        rankMsg = "";
        Lynx.submitScore("rover", score).then((rank) => {
          rankMsg = rank ? `#${rank} on the robot's scoreboard!` : "";
          if (rank === 1) topScore = score;
        });
        if (levelIdx + 1 < C.LEVELS.length) menu.select(levelIdx + 1);
      } else sfx(end === "pit" || end === "edge" ? "fail" : end === "stopped" ? "click" : "explode");
      startReturn();
    }
    // back along its own track (it got there: the way is clear of the cubes), to the start and facing ahead
    function startReturn() {
      const S = route.samples;
      const upto = Math.min(S.length - 1, Math.floor(runT / route.dt));
      const path = [];
      for (let i = upto; i >= 0; i--) {
        const q = S[i];
        const lastP = path[path.length - 1];
        if (!lastP || Math.hypot(q.x - lastP.x, q.y - lastP.y) >= 0.04) path.push({ x: q.x, y: q.y });
      }
      path.push({ x: 0, y: 0 });
      ret = { path, i: 0, at: performance.now(), paused: false, home: 0 };
      state = "return";
      stateTime = 0;
    }
    function homeAgain() {
      stopRobot();
      ret = null;
      if (outcome && outcome.ok) {
        state = "won";
        stateTime = 0;
      } else {
        toBuild();
        if (outcome) say(`${tr(END_TEXT[outcome.end] || outcome.end)} -- ${tr("move the cubes and try again")}`, "#ffd0b0", 4);
      }
    }

    // where the camera looks, on the floor (the course's frame)
    function aimPoint() {
      const fr = ar.frame;
      if (!fr || !fr.C || !(fr.fwd[2] < -0.05)) return null;
      const t = -fr.C[2] / fr.fwd[2];
      if (t > 3) return null;
      const l = fromW(fr.C[0] + fr.fwd[0] * t, fr.C[1] + fr.fwd[1] * t);
      return { x: l.X, y: l.Y };
    }
    const hasBugs = () => L && (L.bugs || []).length > 0;
    function shoot() {
      const now = stateTime;
      if (now - shotAt < SHOT_S) return;
      shotAt = now;
      const a = aimPoint();
      if (!a) {
        sfx("click");
        return;
      }
      let hit = 0;
      bugs.forEach((b) => {
        if (b.dead || Math.hypot(b.x - a.x, b.y - a.y) > ZAP_R) return;
        b.dead = true;
        hit++;
        zapped++;
        pops.push({ x: b.x, y: b.y, t: stateTime, color: [150, 255, 120] });
      });
      shot = { x: a.x, y: a.y, t: stateTime, hit };
      sfx(hit ? "zap" : "laser");
    }

    const doneStars = () => {
      try {
        return JSON.parse(localStorage.getItem("roverDone") || "{}");
      } catch (e) {
        return {};
      }
    };
    const menu = Lynx.levelMenu(ar, {
      key: "rover",
      levels: C.LEVELS.map((l) => {
        const s = doneStars()[l.id] || 0;
        return {
          name: `${tr(l.name)}${s ? "  " + "★".repeat(s) : ""}`,
          note: l.tags.map((t) => C.KINDS[t].icon).join(" ") + ((l.bugs || []).length ? " \u{1FAB2}" : ""),
          blurb: tr(l.blurb),
        };
      }),
      active: () => state === "title",
      onStart: (i) => startLevel(i),
      color: "#8fffc0",
    });

    Lynx.onAction("fire", () => {
      Lynx.sfx.unlock();
      if (state === "title") return startLevel(menu.sel);
      if (state === "build") return go();
      if (state === "run") return hasBugs() ? shoot() : null;
      if (state === "won" && stateTime > 1) {
        if (outcome && outcome.stars < 3) return toBuild(); // (try for more stars)
        state = "title";
      }
    });
    const touch = Lynx.touchButtons();
    touch.add("⏹ Stop", () => {
      if (state === "run") endRun("stopped");
      else if (state === "return" && ret) {
        ret.paused = !ret.paused;
        if (ret.paused) stopRobot();
      }
    });
    touch.add("\u{1F3E0} Menu", () => {
      if (state === "run" || state === "return") stopRobot();
      state = "title";
    });

    // -- the loop -----------------------------------------------------------------------------------------------------------
    function stepRun(dt, now) {
      const s0 = C.at(route, runT);
      const r = rover();
      const off = Math.hypot(r.x - s0.x, r.y - s0.y);
      const offH = Math.abs(wrap(s0.h - r.h));
      const behind = !fresh() || off > LAG_M || offH > (s0.m === 1 ? LAG_TURN : LAG_DRIVE);
      frozenFor = behind ? frozenFor + dt : 0;
      if (!behind) runT = Math.min(route.end.t, runT + dt);
      const s = C.at(route, runT);
      // what happened on the way
      while (evIdx < route.events.length && route.events[evIdx].t <= runT + 1e-9) {
        const e = route.events[evIdx++];
        if (e.type === "crystal") {
          picked.add(e.k);
          sfx("coin");
          const q = L.crystals[e.k];
          pops.push({ x: q[0], y: q[1], t: stateTime, color: [120, 220, 255] });
        } else if (e.type === "sign") {
          usedNow.add(e.cube);
          sfx("beep");
        }
      }
      // the bugs (on the course's clock)
      if (!behind) {
        while (spawnIdx < spawns.length && spawns[spawnIdx].t <= runT) {
          const q = spawns[spawnIdx++];
          bugs.push({ x: q.x, y: q.y, speed: q.speed, dead: false, ph: Math.random() * 6 });
        }
        bugs.forEach((b) => {
          if (b.dead) return;
          const dx = s.x - b.x;
          const dy = s.y - b.y;
          const d = Math.hypot(dx, dy);
          b.dir = Math.atan2(dy, dx);
          if (d < BUG_BITE) {
            b.dead = true;
            shields = Math.max(0, shields - 1);
            lost++;
            pops.push({ x: b.x, y: b.y, t: stateTime, color: [255, 90, 90] });
            sfx("hurt");
            flashT = 0.35;
            return;
          }
          b.x += (dx / d) * b.speed * dt;
          b.y += (dy / d) * b.speed * dt;
        });
        bugs = bugs.filter((b) => !b.dead);
      }
      if (L.shields && hasBugs() && shields <= 0) return endRun("bitten");
      if (runT >= route.end.t - 1e-9) return endRun(route.end.end);
      // the robot: a target a little ahead along the route -- or, turning or waiting, the spot and the heading
      if (now - lastSend < SEND_MS) return;
      lastSend = now;
      if (s.m === 1 || s.m === 3) {
        const p = toW(s.x, s.y);
        const hd = wrap(A.th + (s.m === 1 ? s.g : s.h));
        Lynx.control.send({ type: "goto", x: +p.x.toFixed(4), y: +p.y.toFixed(4), heading: +hd.toFixed(4), forceHeading: true, maintainSpeed: false });
        return;
      }
      const S = route.samples;
      const j = Math.min(S.length - 1, Math.floor((runT + LOOK_M / route.v) / route.dt));
      let c = C.at(route, Math.min(route.end.t, runT + LOOK_M / route.v));
      for (let i = s.i + 1; i <= j; i++) {
        if (S[i].m === 1 || S[i].m === 3) {
          c = S[i]; // (a turn ahead: up to it, no further)
          break;
        }
      }
      const p = toW(c.x, c.y);
      Lynx.control.send({ type: "goto", x: +p.x.toFixed(4), y: +p.y.toFixed(4), maintainSpeed: false });
    }
    function stepReturn(now) {
      if (!ret || ret.paused) return;
      const r = rover();
      const path = ret.path;
      while (ret.i < path.length - 1 && Math.hypot(path[ret.i].x - r.x, path[ret.i].y - r.y) < 0.06) ret.i++;
      const last = ret.i === path.length - 1;
      const q = path[ret.i];
      const d = Math.hypot(q.x - r.x, q.y - r.y);
      if (last && d < 0.04) {
        ret.home += 1;
        if (Math.abs(wrap(r.h)) < 0.06 || ret.home > 150) return homeAgain();
      }
      if (now - lastSend < SEND_MS) return;
      lastSend = now;
      const p = toW(q.x, q.y);
      const msg = { type: "goto", x: +p.x.toFixed(4), y: +p.y.toFixed(4), maintainSpeed: false };
      if (last) Object.assign(msg, { heading: +A.th.toFixed(4), forceHeading: true });
      Lynx.control.send(msg);
    }
    let flashT = 0;
    function update(dt) {
      const now = performance.now();
      stateTime += dt;
      if (toast && (toast.t -= dt) <= 0) toast = null;
      flashT = Math.max(0, flashT - dt);
      pops = pops.filter((p) => stateTime - p.t < 0.8);
      if (state === "title") return;
      if (state === "build") {
        readCubes();
        replan(false);
      }
      if (state === "run") stepRun(dt, now);
      if (state === "return") stepReturn(now);
    }

    // -- drawing ------------------------------------------------------------------------------------------------------------
    const ctx = ar.ctx;
    const floorRect = (q, h, fill, stroke, width = 1.5) => w.floor({ f0: q.x0, f1: q.x1, r0: -q.y1, r1: -q.y0 }, h, fill, stroke, { width, object: true });
    const circle = (x, y, rad, fill, stroke, h = 0, width = 1.5) => {
      const p = toW(x, y);
      ctx.lineWidth = width;
      ar.floorCircle(p.x, p.y, rad, fill, stroke, h);
    };
    const glow = (x, y, rad, color, alpha, h = 0) => {
      const p = toW(x, y);
      ar.floorGlow(p.x, p.y, rad, color, alpha, 0.35, h);
    };
    const line = (pts, color, width, h = 0.002) => {
      if (pts.length > 1) w.line3(pts.map((q) => [q[0], -q[1], h]), color, width, 0.03);
    };
    const emoji = (x, y, h, ch, sizeM, min = 10, max = 40) => {
      const p = P(x, y, h);
      if (p) ar.text(ch, p.x, p.y, { size: clamp(sizeM * p.ppm, min, max), align: "center" });
      return p;
    };
    const label = (x, y, h, text, color, sizeM = 0.025) => {
      const p = P(x, y, h);
      if (p) ar.text(text, p.x, p.y, { size: clamp(sizeM * p.ppm, 9, 15), align: "center", color });
    };
    // the rover's footprint at a pose (a ghost: where the robot should be)
    function footprint(s, fill, stroke) {
      const B = C.BODY;
      const c = Math.cos(s.h);
      const n = Math.sin(s.h);
      const pt = (u, v) => [s.x + u * c - v * n, -(s.y + u * n + v * c), 0.004];
      w.fillPoly([pt(B.front, B.half), pt(B.front, -B.half), pt(-B.rear, -B.half), pt(-B.rear, B.half)], fill, stroke, 1.5);
      line([[s.x, s.y], [s.x + 0.09 * c, s.y + 0.09 * n]], stroke, 2.5, 0.005);
    }

    function drawCourse() {
      const t = stateTime;
      const F = L.field;
      floorRect(F, 0.0003, "rgba(14,30,24,0.55)", "rgba(140,255,200,0.7)", 2);
      for (let x = Math.ceil(F.x0 * 10) / 10; x < F.x1; x += 0.1) line([[x, F.y0], [x, F.y1]], "rgba(140,255,200,0.08)", 1, 0.0006);
      for (let y = Math.ceil(F.y0 * 10) / 10; y < F.y1; y += 0.1) line([[F.x0, y], [F.x1, y]], "rgba(140,255,200,0.08)", 1, 0.0006);
      // the pits: dark holes with a glowing rim
      (L.pits || []).forEach((q) => {
        floorRect(q, 0.0008, "rgba(0,0,0,0.85)", "rgba(255,140,60,0.85)", 2);
        const m = 0.02;
        floorRect({ x0: q.x0 + m, x1: q.x1 - m, y0: q.y0 + m, y1: q.y1 - m }, 0.001, "rgba(30,8,0,0.7)", "rgba(255,110,40,0.25)", 1);
      });
      // the start pad
      circle(0, 0, 0.06, "rgba(80,120,255,0.25)", "rgba(150,180,255,0.8)", 0.001, 1.5);
      // the garage
      if (L.garage) {
        const g = L.garage;
        glow(g.x, g.y, C.GARAGE_R * 2, [90, 255, 140], 0.35 + 0.1 * Math.sin(t * 3));
        circle(g.x, g.y, C.GARAGE_R, "rgba(60,200,110,0.3)", "rgba(150,255,190,0.95)", 0.0015, 2.5);
        emoji(g.x, g.y, 0.02, "\u{1F3C1}", 0.05);
      }
      // the crystals (gone once picked up in this run)
      (L.crystals || []).forEach((q, k) => {
        if ((state === "run" || state === "return" || state === "won") && picked.has(k)) return;
        glow(q[0], q[1], 0.05, [120, 220, 255], 0.5 + 0.2 * Math.sin(t * 4 + k));
        emoji(q[0], q[1], 0.015 + 0.006 * Math.sin(t * 2.5 + k), "\u{1F48E}", 0.04, 9, 30);
      });
    }
    function drawSentries(time) {
      (L.sentries || []).forEach((q) => {
        line([q.a, q.b], "rgba(255,90,90,0.35)", 2, 0.0015);
        const p = C.sentryAt(q, time);
        glow(p[0], p[1], C.SENTRY_R * 1.6, [255, 60, 60], 0.55);
        circle(p[0], p[1], C.SENTRY_R, null, "rgba(255,120,120,0.8)", 0.002, 1.5);
        emoji(p[0], p[1], 0.06, "\u{1F6F8}", 0.06);
      });
    }
    function signHeight(c) {
      return 0.04 * ((c.level || 0) + 1) + 0.015;
    }
    function drawSigns() {
      const list = C.stacks(state === "build" ? cubes : (route && route.cubes) || []);
      list.forEach((c, i) => {
        const k = C.kindOf(c.tag);
        const on = L.tags.includes(k);
        const K = C.KINDS[k];
        const h = signHeight({ level: (c.n || 1) - 1 });
        if (on) {
          glow(c.x, c.y, 0.05, K.color, 0.35);
          const used = state !== "build" && usedNow.has(i);
          emoji(c.x, c.y, h, K.icon, 0.035, 12, 28);
          if (c.n > 1 && (k === 2 || k === 4)) label(c.x, c.y, h + 0.03, `×${c.n}`, rgb(K.color));
          if (used) circle(c.x, c.y, 0.035, null, rgb(K.color, 0.9), 0.002, 2);
          // a directional cube's arrow / a turn's new way, as a short floor arrow
          if (k === 5 && typeof c.heading === "number") {
            const e = [c.x + Math.cos(c.heading) * 0.07, c.y + Math.sin(c.heading) * 0.07];
            line([[c.x, c.y], e], rgb(K.color, 0.9), 3);
          }
        } else label(c.x, c.y, 0.06, tr("not in this level"), "#b0b8c8");
      });
      if (layer.drawOutline && state === "build") cubes.forEach((c) => c.b && layer.drawOutline(w, c.b));
    }
    function drawRoute() {
      if (!route) return;
      const S = route.samples;
      if (state === "build") {
        if (PREVIEW === "off") return;
        // up to the first sign (or all of it)
        let upto = S.length - 1;
        if (PREVIEW === "next") {
          const first = route.events.find((e) => e.type === "sign");
          const t1 = first ? first.t + 0.6 : route.end.t;
          upto = Math.min(upto, Math.floor(t1 / route.dt));
        }
        for (let i = 4; i <= upto; i += 4) {
          const p = P(S[i].x, S[i].y, 0.003);
          if (!p) continue;
          const pulse = ((i * route.dt - stateTime * 0.6) % 1 + 1) % 1;
          ctx.fillStyle = `rgba(120,255,200,${0.35 + 0.5 * (pulse < 0.15 ? 1 : 0)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, clamp(p.ppm * 0.004, 1.5, 4), 0, 2 * Math.PI);
          ctx.fill();
        }
        if (upto === S.length - 1) {
          const e = route.end;
          if (e.end === "garage" || e.end === "guarded") emoji(e.x, e.y, 0.03, "✔️", 0.035);
          else {
            emoji(e.x, e.y, 0.02, "✖️", 0.035);
            label(e.x, e.y, 0.06, tr(END_TEXT[e.end] || e.end), "#ffb0a0");
          }
        }
        return;
      }
      // in a run and after: the track so far
      const upto = Math.min(S.length - 1, Math.floor(runT / route.dt));
      const pts = [];
      for (let i = 0; i <= upto; i += 3) pts.push([S[i].x, S[i].y]);
      pts.push([S[upto].x, S[upto].y]);
      line(pts, "rgba(120,255,200,0.55)", 3);
      if (PREVIEW === "full" && state === "run") {
        const rest = [];
        for (let i = upto; i < S.length; i += 4) rest.push([S[i].x, S[i].y]);
        line(rest, "rgba(120,255,200,0.18)", 1.5);
      }
    }
    function drawBugs() {
      bugs.forEach((b) => {
        glow(b.x, b.y, 0.05, [200, 80, 255], 0.5);
        const wob = Math.sin(stateTime * 12 + b.ph) * 0.004;
        emoji(b.x, b.y, 0.012 + wob, "\u{1FAB2}", 0.04, 10, 34);
      });
      pops.forEach((p) => {
        const k = (stateTime - p.t) / 0.8;
        glow(p.x, p.y, 0.03 + k * 0.1, p.color, 0.9 * (1 - k));
      });
    }
    function drawAim() {
      if (state !== "run" || !hasBugs()) return;
      const a = aimPoint();
      if (a) {
        circle(a.x, a.y, ZAP_R, null, "rgba(255,255,160,0.8)", 0.003, 1.5);
      }
      if (shot && stateTime - shot.t < 0.25) {
        const s = C.at(route, runT);
        const k = 1 - (stateTime - shot.t) / 0.25;
        w.line3([[s.x, -s.y, 0.11], [shot.x, -shot.y, 0.005]], `rgba(255,255,140,${0.9 * k})`, 3, 0.03);
        glow(shot.x, shot.y, 0.06, [255, 255, 140], 0.8 * k);
      }
      if (ar.crosshair) ar.crosshair("rgba(255,255,170,0.9)");
    }

    // a map of the course from above, in a corner: the camera rides on the rover, so this is where to see it all
    function drawMap(v) {
      const F = L.field;
      const small = Lynx.smallScreen() || v.w < 700;
      const k = (small ? 95 : 150) / (F.y1 - F.y0); // px per m
      const W = (F.y1 - F.y0) * k;
      const H = (F.x1 - F.x0) * k;
      const x0 = v.x + v.w - W - 14;
      const y0 = v.y + (small ? 50 : 60);
      const m = (X, Y) => [x0 + (F.y1 - Y) * k, y0 + (F.x1 - X) * k]; // (ahead: up; left: left)
      ctx.save();
      ctx.fillStyle = "rgba(6,20,14,0.72)";
      ctx.strokeStyle = "rgba(140,255,200,0.8)";
      ctx.lineWidth = 1.5;
      ctx.fillRect(x0, y0, W, H);
      ctx.strokeRect(x0, y0, W, H);
      (L.pits || []).forEach((q) => {
        const a = m(q.x1, q.y1);
        ctx.fillStyle = "rgba(0,0,0,0.9)";
        ctx.fillRect(a[0], a[1], (q.y1 - q.y0) * k, (q.x1 - q.x0) * k);
        ctx.strokeStyle = "rgba(255,140,60,0.8)";
        ctx.strokeRect(a[0], a[1], (q.y1 - q.y0) * k, (q.x1 - q.x0) * k);
      });
      const dot = (X, Y, r, color) => {
        const p = m(X, Y);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(p[0], p[1], r, 0, 2 * Math.PI);
        ctx.fill();
      };
      if (L.garage) {
        const p = m(L.garage.x, L.garage.y);
        ctx.strokeStyle = "rgba(150,255,190,0.95)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p[0], p[1], C.GARAGE_R * k, 0, 2 * Math.PI);
        ctx.stroke();
      }
      (L.crystals || []).forEach((q, i) => {
        if ((state === "run" || state === "return" || state === "won") && picked.has(i)) return;
        dot(q[0], q[1], 2.5, "#8fe0ff");
      });
      const time = state === "build" ? stateTime % 60 : runT;
      (L.sentries || []).forEach((q) => {
        const p = C.sentryAt(q, time);
        dot(p[0], p[1], C.SENTRY_R * k * 0.6, "rgba(255,80,80,0.85)");
      });
      // the route: planned (while placing, as the preview shows it), driven (in a run)
      if (route && (state !== "build" || PREVIEW !== "off")) {
        const S = route.samples;
        let upto = S.length - 1;
        if (state === "build" && PREVIEW === "next") {
          const first = route.events.find((e) => e.type === "sign");
          upto = Math.min(upto, Math.floor((first ? first.t + 0.6 : route.end.t) / route.dt));
        } else if (state !== "build") upto = Math.min(upto, Math.floor(runT / route.dt));
        ctx.strokeStyle = state === "build" ? "rgba(120,255,200,0.6)" : "rgba(120,255,200,0.9)";
        ctx.lineWidth = 1.5;
        ctx.setLineDash(state === "build" ? [3, 3] : []);
        ctx.beginPath();
        for (let i = 0; i <= upto; i += 3) {
          const p = m(S[i].x, S[i].y);
          if (i) ctx.lineTo(p[0], p[1]);
          else ctx.moveTo(p[0], p[1]);
        }
        ctx.stroke();
        ctx.setLineDash([]);
      }
      // the cubes
      C.stacks(state === "build" ? cubes : (route && route.cubes) || []).forEach((c) => {
        const K = C.KINDS[C.kindOf(c.tag)];
        const on = L.tags.includes(C.kindOf(c.tag));
        const p = m(c.x, c.y);
        const h = 0.02 * k + 1;
        ctx.save();
        ctx.translate(p[0], p[1]);
        ctx.rotate(-(c.yaw || 0));
        ctx.fillStyle = on ? rgb(K.color, 0.95) : "rgba(170,170,180,0.8)";
        ctx.fillRect(-h, -h, 2 * h, 2 * h);
        ctx.restore();
      });
      bugs.forEach((b) => dot(b.x, b.y, 2.5, "#d080ff"));
      // the rover: where it is (the robot), facing
      const r = state === "run" && route ? C.at(route, runT) : state === "return" ? rover() : { x: 0, y: 0, h: 0 };
      const p = m(r.x, r.y);
      ctx.translate(p[0], p[1]);
      ctx.rotate(-r.h);
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(5, 5);
      ctx.lineTo(-5, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    function draw() {
      const v = ar.view;
      w.beginFrame();
      if (state === "title") {
        const small = Lynx.smallScreen();
        ar.flash("#03100a", 0.6);
        ar.text(tr("ROVER ROUTE"), v.cx, v.y + (small ? 44 : 70), { size: small ? 30 : 46, align: "center", color: "#8fffc0", font: "Impact, 'Arial Black', sans-serif", weight: "normal" });
        if (!small) ar.text(tr("The robot drives itself -- your cubes are its road signs"), v.cx, v.y + 100, { size: 14, align: "center", color: "#d8ffe8" });
        menu.draw(v.y + (small ? 70 : 122), v.y + v.h - 70);
        ar.text(tr("Put the robot where the course should start, then pick a level (it needs ~1.2 x 0.9 m in front)"), v.cx, v.y + v.h - 46, { size: 12, align: "center", color: "#b8d8c8" });
        if (topScore !== null) ar.text(`Best on this robot: ${topScore}`, v.cx, v.y + v.h - 24, { size: 14, align: "center", color: "#8fffc0" });
        return;
      }
      const time = state === "build" ? stateTime : runT;
      drawCourse();
      drawRoute();
      drawSentries(state === "build" ? (PREVIEW === "off" ? 0 : stateTime % 60) : time);
      drawSigns();
      if (state === "run" || state === "return") {
        const s = route && C.at(route, runT);
        if (s && state === "run") footprint(s, "rgba(120,255,200,0.10)", "rgba(150,255,210,0.7)");
      } else footprint({ x: 0, y: 0, h: 0 }, "rgba(120,160,255,0.10)", "rgba(160,190,255,0.7)");
      drawBugs();
      drawAim();
      drawMap(v);
      if (layer.drawTags && state === "build") layer.drawTags();
      // the HUD
      ar.text(`${levelIdx + 1}. ${tr(L.name)}`, v.x + 14, v.y + 26, { size: 18, color: "#8fffc0" });
      const nC = (L.crystals || []).length;
      const got = state === "build" ? (route ? route.picked.size : 0) : picked.size;
      let row = `\u{1F48E} ${got} / ${nC}`;
      if (!L.guard) row += `   ${tr("signs")} ${route ? route.used.size : 0} · ${tr("par")} ${L.par}`;
      if (L.shields) row += `   ${"❤️".repeat(state === "build" ? L.shields : shields)}`;
      ar.text(row, v.x + 14, v.y + 48, { size: 13, color: "#d8fff0" });
      if (state === "run") {
        const left = Math.max(0, (L.guard ? L.time : route.end.t) - runT);
        ar.text(L.guard ? `${tr("patrol")} ${left.toFixed(0)} s` : `${tr("time")} ${runT.toFixed(1)} s`, v.x + 14, v.y + 68, { size: 13, color: "#b8e8d0" });
        if (frozenFor > 0.4) ar.text(tr("Waiting for the robot to catch up..."), v.cx, v.y + 26, { size: 13, align: "center", color: "#ffe0a0" });
      }
      if (state === "build") {
        ar.text(tr("Set the signs down in the rover's way · FIRE: go"), v.cx, v.y + v.h - 24, { size: 13, align: "center", color: "#c8f0dc" });
        if (ignored) ar.text(`${ignored} ${tr(ignored === 1 ? "cube not in this level (still in the way)" : "cubes not in this level (still in the way)")}`, v.cx, v.y + v.h - 44, { size: 12, align: "center", color: "#b0b8c8" });
      }
      if (state === "run") ar.text(tr(hasBugs() ? "Aim at the bugs · FIRE: zap · Stop: halt the rover" : "The rover drives itself · Stop: halt it"), v.cx, v.y + v.h - 24, { size: 13, align: "center", color: "#a8d8c0" });
      if (state === "return") {
        ar.text(tr(ret && ret.paused ? "Paused -- Stop again to drive on" : "Driving back to the start..."), v.cx, v.y + v.h - 24, { size: 13, align: "center", color: "#a8c8ff" });
        if (outcome && stateTime < 3.5) {
          if (outcome.ok) ar.banner(tr(END_TEXT[outcome.end]), `${"★".repeat(outcome.stars)}${"☆".repeat(3 - outcome.stars)}`, { color: "#9fffc4" });
          else ar.banner(tr(END_TEXT[outcome.end] || outcome.end), tr("Back to the start, then try again"), { color: "#ffb090" });
        }
      }
      if (state === "won") {
        ar.flash("#03100a", 0.4);
        const o = outcome;
        ar.banner(tr(END_TEXT[o.end]), `${tr(L.name)} · ${"★".repeat(o.stars)}${"☆".repeat(3 - o.stars)} · \u{1F48E} ${o.crystals}/${nC}${hasBugs() ? ` · \u{1FAB2} ${o.zapped}` : ""} · ${tr("score")} ${o.score}`, { color: "#9fffc4" });
        if (rankMsg) ar.text(rankMsg, v.cx, v.cy + v.h * 0.16, { size: 15, align: "center", color: "#8fffc0" });
        if (stateTime > 1) ar.text(tr(o.stars < 3 ? "FIRE: try for more stars · Menu: the levels" : "Press FIRE for the level menu"), v.cx, v.cy + v.h * 0.22, { size: 14, align: "center" });
      }
      if (flashT > 0) ar.flash("#ff2020", flashT * 0.8);
      if (toast) ar.text(toast.text, v.cx, toast.text.length > 60 ? v.y + v.h - 66 : v.y + 54, { size: toast.text.length > 60 ? 14 : 17, align: "center", color: toast.color, alpha: clamp(toast.t * 2, 0, 1) });
      if (layer.drawStatus) layer.drawStatus();
    }

    ar.onFrame((now, dt) => {
      update(Math.min(dt, 0.1));
      draw();
    });
    return {
      actionLabel: "▶ Go",
      snapshot: () => ({
        state, level: L && L.id, tries, runT: +runT.toFixed(2), frozenFor: +frozenFor.toFixed(2), shields, zapped, picked: [...picked],
        route: route && { end: route.end.end, t: +route.end.t.toFixed(2), used: route.used.size, picked: route.picked.size },
        outcome, ret: ret && { i: ret.i, n: ret.path.length, paused: ret.paused },
        cubes: cubes.map((c) => `${c.tag}@(${c.x.toFixed(2)},${c.y.toFixed(2)})`),
      }),
      debug: {
        core: C, startLevel: (n) => startLevel(n), go, shoot, aimPoint, ar, toW, bugs: () => bugs,
        // pretend cubes, in the course's frame (m): [{tag, x, y, yaw, heading, level}] (null: the real ones)
        setCubes(list) {
          fakeCubes = list ? list.map((c) => ({ level: 0, yaw: 0, heading: null, ...c })) : null;
        },
        rover,
      },
    };
  };
})(window.Lynx);
