// Beat Blocks -- a step sequencer on the floor, played with the tagged cubes,
// and ear-training puzzles on it. A grid appears on the floor in front of
// the robot: eight steps from left to right (one bar of eighth notes), eight
// notes from the robot outward (C major pentatonic, low to high). A playhead
// sweeps across and every cube in its column sounds.
//
// The cube's tag is its instrument (tag % 6, so a second set of tags 6-11,
// 12-17... gives more of them):
//   0 Kick   1 Clap   2 Hi-hat   (drums: the row doesn't matter)
//   3 Bass   4 Marimba   5 Bell  (the row is the pitch)
// A cube stacked on another plays in the same step: a melodic one an octave
// higher, a drum accented (an open hat).
//
// The puzzles: a riff is played (LISTEN) and you rebuild it with the cubes.
// Your own loop plays all the time, so you hear every move. FIRE checks:
// the riff, then yours, and for each instrument in the riff the verdict --
// right, earlier / later (move it left / right), higher / lower (further /
// nearer), missing, or not in this riff. Rebuilt in few checks: more stars.
// The last level is a free jam (no riff, no score).
//
// Drawing: the 2D canvas through world3d.js (floor quads, the cubes'
// outlines from cubes.js); sound: Lynx.sfx.note (lynx_common.js).

window.Lynx = window.Lynx || {};
Lynx.games = Lynx.games || {};

(function (Lynx) {
  const STEPS = 8;
  const ROWS = 8;
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16]; // semitones over the root: C D E G A C' D' E'
  const NOTE_NAMES = ["C", "D", "E", "G", "A", "C'", "D'", "E'"];
  const INSTR = [
    { name: "Kick", icon: "\u{1F941}", kind: "kick", drum: true, base: 65.41, color: [255, 110, 90] },
    { name: "Clap", icon: "\u{1F44F}", kind: "clap", drum: true, base: 0, color: [255, 200, 80] },
    { name: "Hi-hat", icon: "\u{1F3A9}", kind: "hat", drum: true, base: 0, color: [200, 230, 255] },
    { name: "Bass", icon: "\u{1F3B8}", kind: "bass", drum: false, base: 65.41, color: [150, 120, 255] }, // C2
    { name: "Marimba", icon: "\u{1F3B9}", kind: "marimba", drum: false, base: 261.63, color: [120, 240, 170] }, // C4
    { name: "Bell", icon: "\u{1F514}", kind: "bell", drum: false, base: 523.25, color: [120, 220, 255] }, // C5
  ];
  const semis = (n) => SCALE[n.row] + (n.up && !INSTR[n.inst].drum ? 12 : 0);
  const freqOf = (n) => INSTR[n.inst].base * Math.pow(2, semis(n) / 12);
  const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // The levels: the riff's notes {inst, step, row, up} (each instrument once,
  // so the cubes 0-5 do; drums: row 0), and a tip. guide: the riff's cells
  // shown on the floor (the first level). notes null: the free jam.
  const LEVELS = [
    {
      id: "heart", name: "Heartbeat", guide: true,
      blurb: "Two drums: put cube 0 and cube 1 where the ghosts are",
      notes: [{ inst: 0, step: 0, row: 0 }, { inst: 1, step: 4, row: 0 }],
    },
    {
      id: "back", name: "Backbeat",
      blurb: "Kick, clap and hi-hat -- listen for when each one comes",
      notes: [{ inst: 0, step: 0, row: 0 }, { inst: 2, step: 2, row: 0 }, { inst: 1, step: 4, row: 0 }],
    },
    {
      id: "tune", name: "First Tune",
      blurb: "Now pitch too: the rows away from the robot go up the scale",
      notes: [{ inst: 0, step: 0, row: 0 }, { inst: 4, step: 2, row: 2 }, { inst: 5, step: 5, row: 4 }],
    },
    {
      id: "bass", name: "Bass Line",
      blurb: "The bass sits low under the drums",
      notes: [{ inst: 0, step: 0, row: 0 }, { inst: 3, step: 2, row: 3 }, { inst: 1, step: 4, row: 0 }, { inst: 2, step: 6, row: 0 }],
    },
    {
      id: "answer", name: "Call and Answer",
      blurb: "The marimba asks, the bell answers",
      notes: [{ inst: 3, step: 0, row: 0 }, { inst: 4, step: 1, row: 4 }, { inst: 0, step: 4, row: 0 }, { inst: 5, step: 5, row: 6 }],
    },
    {
      id: "octave", name: "Octave Up",
      blurb: "Two at once: a cube stacked on another plays an octave higher",
      notes: [{ inst: 0, step: 0, row: 0 }, { inst: 4, step: 2, row: 1 }, { inst: 5, step: 2, row: 1, up: true }, { inst: 1, step: 4, row: 0 }, { inst: 3, step: 5, row: 4 }],
    },
    {
      id: "off", name: "Offbeat",
      blurb: "Nothing on the one: everything a little late",
      notes: [{ inst: 3, step: 0, row: 1 }, { inst: 2, step: 1, row: 0 }, { inst: 0, step: 3, row: 0 }, { inst: 4, step: 5, row: 6 }, { inst: 1, step: 6, row: 0 }, { inst: 5, step: 7, row: 2 }],
    },
    {
      id: "band", name: "Full Band",
      blurb: "All six cubes, all six instruments",
      notes: [{ inst: 0, step: 0, row: 0 }, { inst: 2, step: 2, row: 0 }, { inst: 4, step: 3, row: 5 }, { inst: 1, step: 4, row: 0 }, { inst: 3, step: 6, row: 2 }, { inst: 5, step: 7, row: 7 }],
    },
    { id: "jam", name: "Free Jam", blurb: "No riff, no score: make your own loop", notes: null },
  ];

  Lynx.games.beats = (ar, cfg, app) => {
    const T = clamp((+cfg.cellCm || 5) / 100, 0.035, 0.1); // m: a cell
    const BPM = clamp(+cfg.bpm || 100, 60, 160);
    const STEP_S = 60 / BPM / 2; // eighth notes
    const ARROWS = cfg.feedback !== "marks";
    const w = Lynx.world3d(ar, { textures: false });
    const layer = Lynx.cubeLayer(ar, app, {});
    const tr = Lynx.tr || ((t) => t);
    const sfx = (n) => Lynx.sfx.play(n);

    let state = "title"; // title | playing | won
    let stateTime = 0;
    let levelIdx = 0;
    let L = null;
    // phase: "listen" (the riff, then your loop), "check" (the riff, a pause, yours -- graded), "loop" (yours, over and over)
    let phase = "loop";
    let seg = "yours"; // the part of the phase playing: riff | gap | yours
    let segT = 0;
    let lastStep = -1;
    let checks = 0;
    let pattern = []; // your notes now: [{inst, step, row, up, b}]
    let frozen = null; // your notes as the check started (graded)
    let feedback = null; // [{inst, verdict, text}] after a check
    let extras = [];
    let offGrid = 0;
    let pulses = []; // {step, row, color, t} (notes just played: rings on the floor)
    let toast = null;
    let result = null;
    let rankMsg = "";
    let topScore = null;
    let fakeBlocks = null; // (tests: pretend cubes)
    let sig = "";
    Lynx.bestScore("beats").then((b) => (topScore = b));
    const say = (text, color = "#e8f0ff", t = 2.2) => (toast = { text, color, t });

    // -- the grid's frame: step (left to right) and row (from the robot out) <-> local f, r ------------------------
    const F0 = 0.05; // the near edge, ahead of the anchor
    const W = STEPS * T;
    const fOf = (row) => F0 + (row + 0.5) * T;
    const rOf = (step) => -W / 2 + (step + 0.5) * T;
    function cellAt(b) {
      const l = w.toLocal(b.x, b.y);
      const step = Math.floor((l.r + W / 2) / T);
      const row = Math.floor((l.f - F0) / T);
      return step >= 0 && step < STEPS && row >= 0 && row < ROWS ? { step, row } : null;
    }

    // -- the cubes: your notes ---------------------------------------------------------------------------------------
    function readCubes() {
      const all = (fakeBlocks || layer.blocks() || []).filter((b) => !b.inferred && Number.isInteger(b.tag) && !layer.frameCube(b.tag)); // (inferred: a guess under a stack, with the top one's tag)
      const out = [];
      offGrid = 0;
      all.forEach((b) => {
        const c = cellAt(b);
        if (!c) {
          offGrid++;
          return;
        }
        out.push({ inst: b.tag % INSTR.length, step: c.step, row: c.row, up: b.level >= 1, b });
      });
      pattern = out;
      const s = out.map((n) => `${n.inst}:${n.step}:${n.row}:${n.up ? 1 : 0}`).sort().join(",");
      if (s !== sig) {
        const before = new Set(sig.split(","));
        sig = s;
        // a cube set down (or moved): what it plays
        const moved = out.find((n) => !before.has(`${n.inst}:${n.step}:${n.row}:${n.up ? 1 : 0}`));
        if (moved && state !== "title") {
          const I = INSTR[moved.inst];
          say(`${tr(I.name)} · ${tr("step")} ${moved.step + 1}${I.drum ? "" : ` · ${NOTE_NAMES[moved.row]}${moved.up ? " ↑8va" : ""}`}`, rgb(I.color));
          if (state === "playing" && phase === "loop") playNote(moved, 0.6); // (heard right away)
        }
      }
    }

    // -- sound --------------------------------------------------------------------------------------------------------
    function playNote(n, vel = 1) {
      const I = INSTR[n.inst];
      Lynx.sfx.note(I.kind, I.drum ? I.base || 1 : freqOf(n), 0, I.drum && n.up ? 1 : vel * 0.85);
    }
    function playStep(list, step, show) {
      list.filter((n) => n.step === step).forEach((n) => {
        playNote(n);
        if (show) pulses.push({ step: n.step, row: n.row, color: INSTR[n.inst].color, t: 0 });
      });
    }

    // -- grading ------------------------------------------------------------------------------------------------------
    function grade(mine) {
      const fb = [];
      const used = new Set();
      L.notes.forEach((t) => {
        const cands = mine.filter((n) => n.inst === t.inst && !used.has(n));
        if (!cands.length) return fb.push({ inst: t.inst, ok: false, text: "missing" });
        // the closest of them (a stacked pair: the one in the matching layer first)
        cands.sort((a, b) => (Math.abs(a.step - t.step) + Math.abs(semis(a) - semis(t)) / 2) - (Math.abs(b.step - t.step) + Math.abs(semis(b) - semis(t)) / 2));
        const n = cands[0];
        used.add(n);
        const dt = n.step - t.step;
        const dp = INSTR[t.inst].drum ? 0 : semis(n) - semis(t);
        const ok = dt === 0 && dp === 0;
        let text = "right";
        if (!ok && !ARROWS) text = "not quite";
        else if (!ok) {
          const parts = [];
          if (dt > 0) parts.push(`← ${tr("earlier")}`);
          if (dt < 0) parts.push(`${tr("later")} →`);
          if (dp > 0) parts.push(`↓ ${tr("lower")}`);
          if (dp < 0) parts.push(`↑ ${tr("higher")}`);
          text = parts.join(" · ");
        }
        fb.push({ inst: t.inst, ok, text });
      });
      extras = mine.filter((n) => !used.has(n));
      return fb;
    }

    // -- flow -----------------------------------------------------------------------------------------------------------
    function setPhase(p) {
      phase = p;
      seg = p === "loop" ? "yours" : "riff";
      segT = 0;
      lastStep = -1;
    }
    function startLevel(n) {
      levelIdx = n;
      L = LEVELS[n];
      const th = ar.pose.theta;
      w.setAnchor({ x: ar.pose.x + Math.cos(th) * 0.17, y: ar.pose.y + Math.sin(th) * 0.17, th });
      checks = 0;
      feedback = null;
      extras = [];
      frozen = null;
      result = null;
      rankMsg = "";
      pulses = [];
      sig = "";
      readCubes();
      state = "playing";
      stateTime = 0;
      setPhase(L.notes ? "listen" : "loop");
      sfx("go");
    }
    function check() {
      if (!L.notes || phase === "check") return;
      checks++;
      frozen = pattern.slice();
      feedback = null;
      setPhase("check");
    }
    function finishCheck() {
      feedback = grade(frozen);
      const solved = feedback.every((f) => f.ok) && !extras.length;
      if (solved) return win();
      const right = feedback.filter((f) => f.ok).length;
      say(`${right} / ${feedback.length} ${tr("right")}${extras.length ? ` · ${extras.length} ${tr("not in this riff")}` : ""}`, "#ffd890", 3);
      sfx(right ? "beep" : "fail");
      setPhase("loop");
    }
    function win() {
      const par = ARROWS ? 3 : 6;
      const stars = checks <= par ? 3 : checks <= par * 2 ? 2 : 1;
      const score = stars * 100 + Math.max(0, 12 - checks) * 10 + 25 * levelIdx;
      result = { stars, score };
      state = "won";
      stateTime = 0;
      setPhase("loop");
      sfx("levelup");
      try {
        const done = JSON.parse(localStorage.getItem("beatsDone") || "{}");
        done[L.id] = Math.max(done[L.id] || 0, stars);
        localStorage.setItem("beatsDone", JSON.stringify(done));
      } catch (e) {
        // (not remembered)
      }
      Lynx.submitScore("beats", score).then((rank) => {
        rankMsg = rank ? `#${rank} on the robot's scoreboard!` : "";
        if (rank === 1) topScore = score;
      });
      if (levelIdx + 1 < LEVELS.length) menu.select(levelIdx + 1);
    }
    const doneStars = () => {
      try {
        return JSON.parse(localStorage.getItem("beatsDone") || "{}");
      } catch (e) {
        return {};
      }
    };
    const menu = Lynx.levelMenu(ar, {
      key: "beats",
      levels: LEVELS.map((l) => {
        const s = doneStars()[l.id] || 0;
        return {
          name: `${tr(l.name)}${s ? "  " + "★".repeat(s) : ""}`,
          note: l.notes ? l.notes.map((q) => INSTR[q.inst].icon).join(" ") : "∞",
          blurb: tr(l.blurb),
        };
      }),
      active: () => state === "title",
      onStart: (i) => startLevel(i),
      color: "#ffb4f0",
    });

    Lynx.onAction("fire", () => {
      Lynx.sfx.unlock();
      if (state === "title") return startLevel(menu.sel);
      if (state === "won") {
        if (stateTime > 1.2) state = "title";
        return;
      }
      if (state === "playing" && phase === "loop") check();
    });
    const touch = Lynx.touchButtons();
    touch.add("\u{1F442} Listen", () => {
      Lynx.sfx.unlock();
      if (state === "playing" && L.notes && phase === "loop") setPhase("listen");
    });
    touch.add("\u{1F3E0} Menu", () => {
      if (state !== "title") state = "title";
    });

    // -- the loop -----------------------------------------------------------------------------------------------------
    function update(dt) {
      stateTime += dt;
      if (toast && (toast.t -= dt) <= 0) toast = null;
      pulses.forEach((p) => (p.t += dt));
      pulses = pulses.filter((p) => p.t < 0.5);
      if (state === "title") return;
      readCubes();
      segT += dt;
      const segSteps = seg === "gap" ? 2 : STEPS;
      let step = Math.floor(segT / STEP_S);
      if (step >= segSteps) {
        // the part is over: what's next
        segT -= segSteps * STEP_S;
        lastStep = -1;
        step = Math.floor(segT / STEP_S);
        if (phase === "listen" && seg === "riff") seg = "gap";
        else if (phase === "listen" && seg === "gap") return setPhase("loop");
        else if (phase === "check" && seg === "riff") seg = "gap";
        else if (phase === "check" && seg === "gap") seg = "yours";
        else if (phase === "check" && seg === "yours") return finishCheck();
      }
      if (step !== lastStep) {
        lastStep = step;
        if (seg === "riff") playStep(L.notes, step, !!L.guide);
        else if (seg === "yours") playStep(phase === "check" ? frozen : pattern, step, true);
        else if (seg === "gap") Lynx.sfx.note("hat", 1, 0, 0.25); // (a tick between them)
      }
    }

    // -- drawing --------------------------------------------------------------------------------------------------------
    const LOOK = {
      board: "rgba(16,10,34,0.72)",
      rowA: "rgba(255,255,255,0.035)",
      line: "rgba(200,170,255,0.25)",
      bar: "rgba(255,180,240,0.6)",
      riff: [255, 210, 90],
      yours: [110, 230, 255],
    };
    function drawGrid() {
      const q = { f0: F0, f1: F0 + ROWS * T, r0: -W / 2, r1: W / 2 };
      w.floor(q, 0.0003, LOOK.board, LOOK.bar, { width: 2, object: true });
      for (let r = 0; r < ROWS; r += 2) w.floor({ f0: F0 + r * T, f1: F0 + (r + 1) * T, r0: -W / 2, r1: W / 2 }, 0.0004, LOOK.rowA, null, { object: true });
      // the playhead's column
      if (state !== "title" && seg !== "gap") {
        const step = clamp(lastStep, 0, STEPS - 1);
        const col = seg === "riff" ? LOOK.riff : LOOK.yours;
        const beat = 1 - ((segT % STEP_S) / STEP_S) * 0.6;
        w.floor({ f0: F0, f1: F0 + ROWS * T, r0: -W / 2 + step * T, r1: -W / 2 + (step + 1) * T }, 0.0005, rgb(col, 0.22 * beat), rgb(col, 0.7), { object: true, width: 2 });
      }
      for (let s = 1; s < STEPS; s++) {
        const r = -W / 2 + s * T;
        w.line3([[F0, r, 0.0006], [F0 + ROWS * T, r, 0.0006]], s % 4 === 0 ? LOOK.bar : LOOK.line, s % 4 === 0 ? 2 : 1, 0.03);
      }
      for (let r = 1; r < ROWS; r++) {
        const f = F0 + r * T;
        w.line3([[f, -W / 2, 0.0006], [f, W / 2, 0.0006]], LOOK.line, 1, 0.03);
      }
      // the labels: steps along the near edge, notes down the left side
      for (let s = 0; s < STEPS; s++) {
        const p = w.project(F0 - 0.4 * T, rOf(s), 0);
        if (p) ar.text(String(s + 1), p.x, p.y + 5, { size: clamp(T * p.ppm * 0.45, 9, 16), align: "center", color: s % 4 === 0 ? "#ffb4f0" : "#b8a8d8" });
      }
      for (let r = 0; r < ROWS; r++) {
        const p = w.project(fOf(r), -W / 2 - 0.45 * T, 0);
        if (p) ar.text(NOTE_NAMES[r], p.x, p.y + 4, { size: clamp(T * p.ppm * 0.4, 8, 15), align: "center", color: "#d0c8f0" });
      }
    }
    function cellQuad(step, row, inset = 0.08) {
      return { f0: F0 + (row + inset) * T, f1: F0 + (row + 1 - inset) * T, r0: -W / 2 + (step + inset) * T, r1: -W / 2 + (step + 1 - inset) * T };
    }
    function drawGuide() {
      if (!L || !L.guide || state !== "playing") return;
      const blink = 0.35 + 0.25 * Math.sin(stateTime * 4);
      L.notes.forEach((n) => {
        const I = INSTR[n.inst];
        w.floor(cellQuad(n.step, n.row, 0.12), 0.0007, null, rgb(I.color, blink + 0.3), { object: true, width: 2 });
        const p = w.project(fOf(n.row), rOf(n.step), 0);
        if (p) ar.text(String(n.inst), p.x, p.y + 5, { size: clamp(T * p.ppm * 0.5, 10, 20), align: "center", color: rgb(I.color, blink + 0.4) });
      });
    }
    function drawNotes() {
      const list = phase === "check" && frozen ? frozen : pattern;
      list.forEach((n) => {
        const I = INSTR[n.inst];
        if (!n.up) w.floor(cellQuad(n.step, n.row), 0.0008, rgb(I.color, 0.32), rgb(I.color, 0.9), { object: true, width: 2 });
        if (n.b && layer.drawOutline) layer.drawOutline(w, n.b);
        const p = w.project(fOf(n.row), rOf(n.step), (n.b ? n.b.h1 : 0.04) + 0.012);
        if (p) {
          const size = clamp(T * p.ppm * 0.42, 10, 26);
          ar.text(I.icon, p.x, p.y, { size, align: "center", outline: false });
        }
      });
      pulses.forEach((q) => {
        const pos = w.toWorld(fOf(q.row), rOf(q.step));
        ar.floorGlow(pos.x, pos.y, T * (0.5 + q.t * 1.6), q.color, 0.6 * (1 - q.t / 0.5));
      });
      // cubes off the grid: their outlines, dim
      if (offGrid && !fakeBlocks) {
        (layer.blocks() || []).forEach((b) => {
          if (!b.inferred && !layer.frameCube(b.tag) && !cellAt(b) && layer.drawOutline) layer.drawOutline(w, { ...b, gone: true });
        });
      }
    }
    function drawLegend(v) {
      if (Lynx.smallScreen() || v.w < 900) return;
      INSTR.forEach((I, i) => {
        ar.text(`${i}  ${I.icon}  ${tr(I.name)}`, v.x + v.w - 14, v.y + 24 + i * 18, { size: 13, align: "right", color: rgb(I.color) });
      });
      ar.text(tr("drums: any row · stacked: octave up"), v.x + v.w - 14, v.y + 24 + 6 * 18, { size: 12, align: "right", color: "#c8c0e0" });
    }
    function drawFeedback(v) {
      if (!feedback || state !== "playing") return;
      const x = v.x + 14;
      let y = v.y + 100;
      ar.text(tr("Last check"), x, y, { size: 14, color: "#ffd890" });
      feedback.forEach((f) => {
        y += 19;
        const I = INSTR[f.inst];
        ar.text(`${I.icon} ${tr(I.name)}: ${tr(f.text)}`, x, y, { size: 14, color: f.ok ? "#90ffa8" : f.text === "missing" ? "#ff9a8a" : "#ffe0a0" });
      });
      extras.forEach((n) => {
        y += 19;
        const I = INSTR[n.inst];
        ar.text(`${I.icon} ${tr(I.name)}: ${tr("not in this riff")}`, x, y, { size: 14, color: "#ff9a8a" });
      });
    }

    function draw() {
      const v = ar.view;
      w.beginFrame();
      if (state === "title") {
        const small = Lynx.smallScreen();
        ar.flash("#0a0618", 0.55);
        ar.text(tr("BEAT BLOCKS"), v.cx, v.y + (small ? 44 : 70), { size: small ? 30 : 46, align: "center", color: "#ffb4f0", font: "Impact, 'Arial Black', sans-serif", weight: "normal" });
        if (!small) ar.text(tr("Your cubes are the band: the tag picks the instrument, the column the beat, the row the note"), v.cx, v.y + 100, { size: 14, align: "center", color: "#e0d8f8" });
        menu.draw(v.y + (small ? 70 : 122), v.y + v.h - 70);
        if (topScore !== null) ar.text(`Best on this robot: ${topScore}`, v.cx, v.y + v.h - 24, { size: 14, align: "center", color: "#ffb4f0" });
        return;
      }
      drawGrid();
      drawGuide();
      drawNotes();
      if (layer.drawTags) layer.drawTags();
      // the HUD
      ar.text(tr(L.name), v.x + 14, v.y + 26, { size: 18, color: "#ffb4f0" });
      const what = phase === "listen" ? (seg === "riff" ? "LISTEN: the riff" : "") : phase === "check" ? (seg === "riff" ? "CHECK: the riff..." : seg === "yours" ? "CHECK: ...and yours" : "CHECK") : L.notes ? "YOUR LOOP" : "JAM";
      if (what) ar.text(tr(what), v.x + 14, v.y + 50, { size: 15, color: rgb(seg === "riff" ? LOOK.riff : LOOK.yours) });
      if (L.notes) {
        ar.text(`${tr("Checks")}: ${checks}`, v.x + 14, v.y + 70, { size: 13, color: "#d8d0f0" });
        const need = L.notes.map((q) => `${q.inst} ${INSTR[q.inst].icon}`).join("   ");
        ar.text(`${tr("The riff")}: ${need}`, v.cx, v.y + v.h - 46, { size: 14, align: "center", color: "#e8e0ff" });
        if (phase === "loop" && state === "playing") ar.text(tr("FIRE: check · Listen: hear the riff again"), v.cx, v.y + v.h - 24, { size: 13, align: "center", color: "#b8a8d8" });
      } else ar.text(tr("Set cubes on the grid: the tag picks the instrument"), v.cx, v.y + v.h - 24, { size: 13, align: "center", color: "#b8a8d8" });
      if (offGrid) ar.text(`${offGrid} ${tr(offGrid === 1 ? "cube off the grid" : "cubes off the grid")}`, v.cx, v.y + 26, { size: 13, align: "center", color: "#c0b0e0" });
      drawLegend(v);
      drawFeedback(v);
      if (toast) ar.text(toast.text, v.cx, v.y + 54, { size: 17, align: "center", color: toast.color, alpha: clamp(toast.t * 2, 0, 1) });
      if (layer.drawStatus) layer.drawStatus();
      if (state === "won") {
        ar.flash("#0a0618", 0.4);
        ar.banner(tr("NAILED IT!"), `${tr(L.name)} · ${"★".repeat(result.stars)}${"☆".repeat(3 - result.stars)} · ${checks} ${tr(checks === 1 ? "check" : "checks")} · ${tr("score")} ${result.score}`, { color: "#ffb4f0" });
        if (rankMsg) ar.text(rankMsg, v.cx, v.cy + v.h * 0.16, { size: 15, align: "center", color: "#ffb4f0" });
        if (stateTime > 1.2) ar.text(tr("Press FIRE for the level menu"), v.cx, v.cy + v.h * 0.22, { size: 14, align: "center" });
      }
    }

    ar.onFrame((now, dt) => {
      update(Math.min(dt, 0.1));
      draw();
    });
    return {
      actionLabel: "✅ Check",
      snapshot: () => ({
        state, level: L && L.id, phase, seg, checks, feedback, extras: extras.length, offGrid, result,
        pattern: pattern.map((n) => `${INSTR[n.inst].name}@${n.step + 1}${INSTR[n.inst].drum ? "" : NOTE_NAMES[n.row]}${n.up ? "^" : ""}`),
      }),
      debug: {
        LEVELS, INSTR, grade, startLevel: (n) => startLevel(n), check,
        // pretend cubes: [{tag, step, row, on (stacked: 1)}] (null: the real ones)
        setCubes(list) {
          fakeBlocks = list
            ? list.map((c, n) => {
                const p = w.toWorld(fOf(c.row), rOf(c.step));
                const lv = c.on || 0;
                return { id: `fake${n}`, tag: c.tag, x: p.x, y: p.y, yaw: w.anchor().th, level: lv, h0: lv * 0.04, h1: lv * 0.04 + 0.04, half: 0.02, inferred: false, n: 9 };
              })
            : null;
        },
      },
    };
  };
})(window.Lynx);
