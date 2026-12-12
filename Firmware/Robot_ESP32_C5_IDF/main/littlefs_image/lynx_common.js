// Shared by the Games & apps page (games.html) and the first-person view
// (cam.html): the catalog of games/apps with their settings schema, the
// robot-side settings + scoreboard documents (web_server.cpp /appdata/*),
// and a tiny synthesized sound kit (no audio files -- everything is
// generated with WebAudio, so nothing extra has to fit in LittleFS).

window.Lynx = window.Lynx || {};

(function (Lynx) {
  // -- catalog ---------------------------------------------------------------
  // Each entry's `settings` drives both the settings form on games.html and
  // the defaults the game itself falls back to. `boards` are its high-score
  // tables: `better` says which way is a better score, `format` how to show it.
  // `released` (YYYY-MM-DD): when it first appeared, shown and sortable on
  // games.html -- give every new entry one. Every new game also gets a row of
  // facts in gametable.js (the game table page) and a line in
  // tools/games_table_dates.py's FILES (then run it: last update, code size).
  const COCO_HOME_CLASSES = [
    "person", "bottle", "cup", "chair", "couch", "potted plant", "bed", "dining table", "tv",
    "laptop", "mouse", "remote", "keyboard", "cell phone", "book", "clock", "vase", "scissors",
    "teddy bear", "backpack", "umbrella", "handbag", "sports ball", "banana", "apple", "orange",
    "bowl", "toothbrush", "wine glass", "fork", "knife", "spoon",
  ];

  // The groups of the Games & apps page and the first-person view's list:
  // the editor's picks on top, then every game by name, then the apps (what
  // isn't a game: Free drive, the camera's tools, object detection) by name.
  Lynx.EDITOR_PICKS = ["laraonblocks", "runes"];
  Lynx.editorPicks = () => Lynx.EDITOR_PICKS.map((id) => Lynx.CATALOG.find((e) => e.id === id)).filter(Boolean);
  Lynx.catalogByName = (keep = () => true) => {
    const name = (e) => (Lynx.tr ? Lynx.tr(e.name) : e.name);
    return Lynx.CATALOG.filter(keep).sort((a, b) => name(a).localeCompare(name(b), Lynx.lang || undefined, { sensitivity: "base" }));
  };
  Lynx.gamesByName = () => Lynx.catalogByName((e) => e.kind === "game");
  Lynx.appsByName = () => Lynx.catalogByName((e) => e.kind !== "game");
  Lynx.CATALOG = [
    {
      id: "none", // kept as-is: stored settings refer to it
      kind: "none",
      name: "Free drive",
      icon: "\u{1F697}",
      blurb: "Just drive around and look -- no game or app running. The Overlays menu adds the floor grid, world axes, map and waypoints.",
      settings: [],
    },
    {
      id: "demons",
      released: "2026-09-27",
      kind: "game",
      name: "Doom",
      icon: "\u{1F479}",
      blurb:
        "Doom-style shooter in your own room. Imps, pinkies and cacodemons close in from all sides; " +
        "fight them with Doom's arsenal -- fist and chainsaw up close, pistol, shotgun and super shotgun, chaingun, rocket launcher, " +
        "plasma rifle and the BFG 9000 (new weapons lie on the floor in later waves) -- and physically drive over health and ammo to pick them up. " +
        "Dodge fireballs by actually driving out of the way. Everything stays within about a meter of where you start, " +
        "and from wave 3 low stone walls give you cover from fireballs and bullets.",
      settings: [
        { key: "difficulty", label: "Difficulty", type: "select", def: "hmp",
          options: [["itytd", "I'm too young to die"], ["hmp", "Hurt me plenty"], ["uv", "Ultra-Violence"], ["nm", "Nightmare!"]] },
        { key: "spawnRadiusM", label: "Spawn distance", type: "number", unit: "m", def: 2.5, min: 1, max: 6, step: 0.25 },
        { key: "enemySpeed", label: "Enemy speed", type: "number", unit: "×", def: 1, min: 0.25, max: 3, step: 0.25 },
        { key: "aimAssist", label: "Aim assist", type: "checkbox", def: true },
        { key: "jump", label: "Virtual jumping (Space / gamepad A)", type: "checkbox", def: false },
        { key: "radar", label: "Radar", type: "checkbox", def: true },
        { key: "arrows", label: "Off-screen arrows", type: "checkbox", def: true },
        { key: "cubes", label: "Tagged cubes on the floor are cover (monsters walk round them, shots stop at them, the robot stops short of them; needs internet once, the tag detector)", type: "checkbox", def: true },
      ],
      boards: [{ key: "demons", title: "Doom", better: "higher", format: "points" }],
    },
    {
      id: "david",
      released: "2026-09-27",
      kind: "game",
      name: "David",
      icon: "\u{1F4E6}",
      blurb:
        "Shoot open the crates on the floor: the golden one always holds a new weapon -- water pistol, wooden sword (up close), " +
        "bow (arrows fall: aim above), laser pistol, bombs (they roll on until they hit something; fire again to blow them up), double pistol, " +
        "lightning gun, rainbow cannon. Hold X / gamepad B for your shield. Beat the monsters and get through as many levels as you can!",
      settings: [
        // the option keys stay Dutch (stored settings use them); the game started out in Dutch
        { key: "difficulty", label: "Difficulty", type: "select", def: "normaal",
          options: [["makkelijk", "Easy"], ["normaal", "Normal"], ["moeilijk", "Hard"]] },
        { key: "hearts", label: "Hearts", type: "number", def: 5, min: 1, max: 9, step: 1 },
        { key: "areaM", label: "Play area (radius)", type: "number", unit: "m", def: 2, min: 1, max: 5, step: 0.25 },
        { key: "aimAssist", label: "Aim assist", type: "checkbox", def: true },
        { key: "jump", label: "Virtual jumping (Space / gamepad A)", type: "checkbox", def: false },
        { key: "radar", label: "Radar", type: "checkbox", def: true },
        { key: "arrows", label: "Arrows to crates and monsters", type: "checkbox", def: true },
        { key: "cubes", label: "Tagged cubes on the floor are cover (monsters walk round them, shots stop at them, the robot stops short of them; needs internet once, the tag detector)", type: "checkbox", def: true },
      ],
      boards: [{ key: "david", title: "David", better: "higher", format: "points" }],
    },
    {
      id: "poop",
      released: "2026-10-04",
      kind: "game",
      name: "Poop Shooter",
      icon: "\u{1F4A9}",
      blurb:
        "Shoot the poops that crawl toward you. Ten levels, every one with long stone walls: the poops have to walk around them, " +
        "they stop your shots -- and they stop the robot too, so you have to drive around them to find a clear line of fire. " +
        "Weapons: a water gun, a bow (arrows fall with gravity, so aim a bit above the poop), a toilet brush for up close, " +
        "and bombs that roll on until they hit something (fire again to blow them up; walls stop the blast). Hold X / gamepad B for the toilet-lid shield. " +
        "A giant poop waits in levels 5 and 10; golden poops are worth a lot.",
      settings: [
        { key: "startLevel", label: "Start at level", type: "number", def: 1, min: 1, max: 10, step: 1 },
        { key: "difficulty", label: "Difficulty", type: "select", def: "normal",
          options: [["easy", "Easy"], ["normal", "Normal"], ["hard", "Hard"]] },
        { key: "hearts", label: "Hearts", type: "number", def: 5, min: 1, max: 9, step: 1 },
        { key: "areaM", label: "Play area (radius)", type: "number", unit: "m", def: 2, min: 1, max: 5, step: 0.25 },
        { key: "aimAssist", label: "Aim assist", type: "checkbox", def: true },
        { key: "jump", label: "Virtual jumping (Space / gamepad A)", type: "checkbox", def: false },
        { key: "radar", label: "Radar", type: "checkbox", def: true },
        { key: "arrows", label: "Arrows to poops", type: "checkbox", def: true },
        { key: "cubes", label: "Tagged cubes on the floor are cover (monsters walk round them, shots stop at them, the robot stops short of them; needs internet once, the tag detector)", type: "checkbox", def: true },
      ],
      boards: [{ key: "poop", title: "Poop Shooter", better: "higher", format: "points" }],
    },
    {
      id: "coins",
      released: "2026-09-27",
      kind: "game",
      name: "Pacman",
      icon: "\u{1F47B}",
      blurb:
        "Pac-Man on the floor. Drive over every coin while ghosts hunt you down. " +
        "Grab a power coin and the ghosts turn blue -- then you hunt them.",
      settings: [
        { key: "coinCount", label: "Coins per level", type: "number", def: 16, min: 4, max: 60, step: 1 },
        { key: "areaRadiusM", label: "Play area radius", type: "number", unit: "m", def: 1.5, min: 0.5, max: 5, step: 0.25 },
        { key: "ghostCount", label: "Ghosts", type: "number", def: 2, min: 0, max: 6, step: 1 },
        { key: "ghostSpeedMps", label: "Ghost speed", type: "number", unit: "m/s", def: 0.1, min: 0.02, max: 0.5, step: 0.02 },
        { key: "lives", label: "Lives", type: "number", def: 3, min: 1, max: 9, step: 1 },
        { key: "jump", label: "Virtual jumping (Space / gamepad A)", type: "checkbox", def: false },
        { key: "radar", label: "Radar", type: "checkbox", def: true },
      ],
      boards: [{ key: "coins", title: "Pacman", better: "higher", format: "points" }],
    },
    {
      id: "sonar",
      released: "2026-10-10",
      kind: "game",
      name: "Sonar",
      icon: "\u{1F4E1}",
      blurb:
        "A treasure hunt with nothing to see. Gems are buried on your floor and the robot only has sonar: " +
        "pings that come faster and higher the closer you get to the nearest gem. Hunt by ear and the hot/cold meter, " +
        "then dig where you stand -- but digs and time are limited, and every miss costs a dig.",
      settings: [
        { key: "gemCount", label: "Gems per round", type: "number", def: 4, min: 1, max: 5, step: 1 },
        { key: "areaRadiusM", label: "Play area radius", type: "number", unit: "m", def: 1.5, min: 0.5, max: 5, step: 0.25 },
        { key: "digs", label: "Digs per round", type: "number", def: 10, min: 2, max: 30, step: 1 },
        { key: "timeS", label: "Time per round", type: "number", unit: "s", def: 120, min: 30, max: 600, step: 10 },
        { key: "quiet", label: "Pings only (no extra beep when warm)", type: "checkbox", def: false },
      ],
      boards: [{ key: "sonar", title: "Sonar", better: "higher", format: "points" }],
    },
    {
      id: "echo",
      released: "2026-10-10",
      kind: "game",
      name: "Echo",
      icon: "\u{1F3B5}",
      blurb:
        "Simon on your floor. Four coloured pads light up in a sequence, each with its own sound; repeat it by driving " +
        "onto the pads in the same order and pausing on each. Every round adds a step and the playback gets faster. " +
        "No time limit, and FIRE plays the sequence again (the camera can't see every pad at once). Touch the wrong pad and it's over.",
      settings: [
        { key: "padDistM", label: "Distance from start to each pad", type: "number", unit: "m", def: 0.8, min: 0.4, max: 3, step: 0.1 },
        { key: "startLen", label: "Starting sequence length", type: "number", def: 1, min: 1, max: 8, step: 1 },
      ],
      boards: [{ key: "echo", title: "Echo", better: "higher", format: "points" }],
    },
    {
      id: "codebreak",
      released: "2026-11-14",
      kind: "game",
      name: "Code Breaker",
      icon: "\u{1F510}",
      blurb:
        "Mastermind on your floor. A hidden code of coloured pegs is locked in the vault. Drive onto the coloured pads to fill a row, " +
        "then onto CHECK in the middle to test it: black pegs are right colour and right place, white pegs right colour in the wrong place. " +
        "Crack the code in as few guesses as you can. FIRE takes back the last peg. No time limit and nothing to shoot.",
      settings: [
        { key: "colors", label: "Colours", type: "number", def: 6, min: 3, max: 6, step: 1 },
        { key: "slots", label: "Pegs per code", type: "number", def: 4, min: 3, max: 5, step: 1 },
        { key: "guesses", label: "Guesses per code", type: "number", def: 10, min: 4, max: 16, step: 1 },
        { key: "duplicates", label: "Colours may repeat in the code", type: "checkbox", def: true },
        { key: "padDistM", label: "Distance from start to each pad", type: "number", unit: "m", def: 1.0, min: 0.5, max: 2.5, step: 0.1 },
      ],
      boards: [{ key: "codebreak", title: "Code Breaker", better: "higher", format: "points" }],
    },
    {
      id: "crossing",
      released: "2026-11-07",
      kind: "game",
      name: "Crossing",
      icon: "\u{1F6A6}",
      blurb:
        "Frogger on your floor. A street runs across the way ahead: lanes of traffic -- cars, vans, trucks and motorcycles in 3D, each at its own speed, both ways on every road. " +
        "Drive across them without being run over; the raised sidewalks between them are safe. Reach the far side and the course flips: " +
        "cross back, with faster and denser traffic. FIRE honks and freezes the traffic for a moment (slow to recharge). " +
        "Needs a clear floor of roughly 1.5 m wide and 2.5 m long.",
      settings: [
        { key: "lanesCount", label: "Traffic lanes", type: "number", def: 5, min: 2, max: 9, step: 1 },
        { key: "laneM", label: "Lane depth", type: "number", unit: "m", def: 0.4, min: 0.3, max: 0.8, step: 0.05 },
        { key: "widthM", label: "Course width", type: "number", unit: "m", def: 1.6, min: 0.8, max: 4, step: 0.1 },
        { key: "carSpeedMps", label: "Traffic speed", type: "number", unit: "m/s", def: 0.2, min: 0.05, max: 0.6, step: 0.025 },
        { key: "lives", label: "Lives", type: "number", def: 3, min: 1, max: 9, step: 1 },
      ],
      boards: [{ key: "crossing", title: "Crossing", better: "higher", format: "points" }],
    },
    {
      id: "lightwall",
      released: "2026-10-24",
      kind: "game",
      name: "Lightwall",
      icon: "\u{1F6E4}\u{FE0F}",
      blurb:
        "Tron on your floor, in the third person. You ride a light-cycle that never stops -- the stick says which way -- and the robot follows it round with its camera. " +
        "Your cycle lays a wall of light behind it, and so do the rivals. Whatever touches a wall -- or the arena's edge -- is derezzed. Your own wall is harmless to you but deadly to them: " +
        "cut them off and box them in, and keep clear of their trails. FIRE sends a pulse that wipes nearby rival walls when you are trapped. " +
        "Derezzed rivals come back along the edge, and every half minute or so another one joins in.",
      settings: [
        { key: "areaRadiusM", label: "Play area radius", type: "number", unit: "m", def: 1.5, min: 0.8, max: 5, step: 0.25 },
        { key: "lives", label: "Lives", type: "number", def: 3, min: 1, max: 9, step: 1 },
        { key: "trailS", label: "How long walls last", type: "number", unit: "s", def: 10, min: 3, max: 30, step: 1 },
        { key: "enemySpeedMps", label: "Cycle speed", type: "number", unit: "m/s", def: 0.15, min: 0.05, max: 0.4, step: 0.025 },
        { key: "radar", label: "Radar", type: "checkbox", def: true },
      ],
      boards: [{ key: "lightwall", title: "Lightwall", better: "higher", format: "points" }],
    },
    {
      id: "inkblot",
      released: "2026-10-31",
      kind: "game",
      name: "Inkblot",
      icon: "\u{1F58B}\u{FE0F}",
      blurb:
        "A clean-up game. Ink seeps up through the floor from leaky wells and slowly spreads out in blots. " +
        "Drive over ink to scrub it away, and sit on a pink well for a moment to cap it for good. " +
        "If the ink swamps nearly half the arena it's over. FIRE throws a soap bubble that wipes a wide patch (slow to recharge). " +
        "Each level has more wells and faster ink.",
      settings: [
        { key: "difficulty", label: "Difficulty", type: "select", def: "normal",
          options: [["easy", "Easy (slow ink)"], ["normal", "Normal"], ["hard", "Hard (fast ink)"]] },
        { key: "areaRadiusM", label: "Play area radius", type: "number", unit: "m", def: 1.5, min: 0.8, max: 5, step: 0.25 },
        { key: "radar", label: "Radar", type: "checkbox", def: true },
      ],
      boards: [{ key: "inkblot", title: "Inkblot", better: "higher", format: "points" }],
    },
    {
      id: "golf",
      released: "2026-11-21",
      kind: "game",
      name: "Mini Golf",
      icon: "\u26F3",
      blurb:
        "Crazy golf on your floor, and the robot is the putter. Nine holes, each laid out ahead of the robot from where it stands: " +
        "a dogleg, bumpers, a bunker, a windmill's turning sails, a pond, a hill the ball rolls back down, a zigzag for bank shots and a final gauntlet. " +
        "Drive up to your ball, turn to aim (a dashed line shows the way), hold FIRE while the power meter swings and let go to putt. " +
        "The ball bounces off the rails; a ball in the pond costs a stroke, and bumping a resting ball with the robot counts as one too. " +
        "Fewest strokes wins. Each hole needs about 0.9 x 2.6 m of clear floor.",
      settings: [
        { key: "holes", label: "Holes (the scoreboard counts all 9 only)", type: "number", def: 9, min: 1, max: 9, step: 1 },
        { key: "scale", label: "Course size", type: "number", unit: "×", def: 1, min: 0.6, max: 1.5, step: 0.1 },
        { key: "radar", label: "Radar", type: "checkbox", def: true },
      ],
      boards: [{ key: "golf", title: "Mini Golf (strokes, 9 holes)", better: "lower", format: "points" }],
    },
    {
      id: "shepherd",
      released: "2026-10-17",
      kind: "game",
      name: "Shepherd",
      icon: "\u{1F411}",
      blurb:
        "The robot is the sheepdog. A flock grazes on your floor and runs from the robot: circle round behind the sheep " +
        "and steer them through the gap into the pen. Foxes sneak in from the edge to catch strays -- drive at them to " +
        "scare them off. FIRE barks (a short, wide scare). Each level has more sheep and more foxes; the flock must be home before time runs out.",
      settings: [
        { key: "areaRadiusM", label: "Play area radius", type: "number", unit: "m", def: 1.0, min: 0.8, max: 5, step: 0.25 },
        { key: "timeS", label: "Time per level", type: "number", unit: "s", def: 90, min: 30, max: 300, step: 10 },
      ],
      boards: [{ key: "shepherd", title: "Shepherd", better: "higher", format: "points" }],
    },
    {
      id: "prisma",
      released: "2026-09-28",
      kind: "game",
      name: "Prisma",
      icon: "\u{1F52E}",
      blurb:
        "A laser puzzle laid out on your floor, Sokoban style. Drive tile by tile, push mirrors and crates, " +
        "stand on plates to open gates, and steer every beam onto its receiver -- your robot casts a shadow too. " +
        "17 levels, from gentle to fiendish; the fewest moves earns three stars.",
      settings: [
        { key: "startLevel", label: "Start at level (0 = continue)", type: "number", def: 0, min: 0, max: 17, step: 1 },
        { key: "cellM", label: "Tile size", type: "number", unit: "m", def: 0.25, min: 0.15, max: 0.5, step: 0.05 },
        { key: "hints", label: "Level hints", type: "checkbox", def: true },
        { key: "minimap", label: "Minimap", type: "checkbox", def: true },
      ],
      boards: [{ key: "prisma", title: "Prisma (stars)", better: "higher", format: "points" }],
    },
    {
      id: "temple",
      released: "2026-09-28",
      kind: "game",
      name: "Temple of LynXP",
      icon: "\u{1F3DB}\u{FE0F}",
      blurb:
        "A Tomb Raider-style adventure in a 2 x 3 m temple on your floor. Jump spike pits and lava (virtual jumping), " +
        "climb stone blocks for treasure, solve the glyph floor to raise the portcullis, " +
        "then defeat the guardian: shoot its crystals, jump its shockwaves, dodge its fireballs. " +
        "Level 2, the sunken sanctum, is a two-storey maze whose walls really stop the robot: stairs, keys, doors, " +
        "switches you shoot, a lift -- and lava. Level 3 goes deeper: dart traps, a memory floor and the obsidian guardian. " +
        "Level 4, the clockwork labyrinth: three wings over the same floor, joined by portals, and rotating doors " +
        "whose switches are always in another wing. Level 5, the sky citadel: floating platforms in four tiers -- " +
        "crumbling tiles, phase tiles, a bounce pad, a lift. Level 6, the drowned cistern: push stone blocks into " +
        "water for bridges and onto plates, flame vents, and a boulder. Both have a timed gate: press the button, " +
        "then race the ticking clock. Level 7, the hall of mirrors: bend sunbeams with mirrors you shoot, jump the " +
        "beams -- and with the Sun Shield, the robot itself is a mirror. Level 8, the watchers' vault: sneak past " +
        "stone eyes and patrols, creep over gravel, ring gongs to distract them.",
      settings: [
        { key: "difficulty", label: "Difficulty", type: "select", def: "normal",
          options: [["easy", "Easy (narrow pits)"], ["normal", "Normal"], ["hard", "Hard (4x4 glyph floor, 12-glyph memory floor)"]] },
        { key: "startLevel", label: "Start at level", type: "select", def: "1",
          options: [["1", "1 -- the upper temple"], ["2", "2 -- the sunken sanctum"], ["3", "3 -- the lower temple"], ["4", "4 -- the clockwork labyrinth"], ["5", "5 -- the sky citadel"], ["6", "6 -- the drowned cistern"], ["7", "7 -- the hall of mirrors"], ["8", "8 -- the watchers' vault"]] },
        { key: "hearts", label: "Hearts", type: "number", def: 5, min: 1, max: 9, step: 1 },
        { key: "aimAssist", label: "Aim assist", type: "checkbox", def: true },
        { key: "radar", label: "Radar", type: "checkbox", def: true },
        { key: "textures", label: "Textured stone (turn off if slow)", type: "checkbox", def: true },
      ],
      boards: [{ key: "temple", title: "Temple of LynXP", better: "higher", format: "points" }],
    },
    {
      id: "knight",
      released: "2026-10-01",
      kind: "game",
      name: "Pocket Knight",
      icon: "⚔️",
      blurb:
        "A third-person sword-and-parkour adventure at 1:25 scale: you play a 7 cm knight on the floor, and the robot " +
        "follows it with its camera by itself -- about 15 cm away, from wherever it is (camera button: round behind the " +
        "knight; the look controls orbit it). Run, jump, catch ledges and climb, push crates onto plates, ride moving " +
        "platforms over chasms, strike levers -- and fight skeletons with your sword: they wind up before they strike. " +
        "Needs a clear floor of about 1.3 x 2.5 m.",
      settings: [
        { key: "difficulty", label: "Difficulty", type: "select", def: "normal",
          options: [["easy", "Easy (slow enemies)"], ["normal", "Normal"], ["hard", "Hard (more, quicker enemies)"]] },
        { key: "startLevel", label: "Start at level", type: "select", def: "1",
          options: [["1", "1 -- the ruined keep"], ["2", "2 -- the clockwork bridge"]] },
        { key: "hearts", label: "Hearts", type: "number", def: 5, min: 1, max: 9, step: 1 },
        { key: "camDistCm", label: "Camera distance", type: "number", unit: "cm", def: 15, min: 10, max: 30, step: 1 },
        { key: "textures", label: "Textured stone (turn off if slow)", type: "checkbox", def: true },
      ],
      boards: [{ key: "knight", title: "Pocket Knight", better: "higher", format: "points" }],
    },
    {
      id: "knightblocks",
      released: "2026-10-01",
      kind: "game",
      name: "Knight on Blocks",
      icon: "\u{1F9F1}",
      blurb:
        "The Pocket Knight on real blocks (without armour or sword: there are no enemies here, just climbing): cubes of any size with AprilTags (tag16h5) on their faces, each tag ID on cubes of one size (measured to the cm). " +
        "The robot finds them with its camera; the knight walks around them, jumps and climbs onto them, catches the edge " +
        "of a stack -- and the robot follows it without bumping into any block it has seen. It looks around first " +
        "if that's set (turning in place); moved blocks are noticed when the camera is still, and Rescan (in the Menu) starts over. Needs internet once (the tag detector). " +
        "Printable tags: open /tags.html on the robot.",
      settings: [
        { key: "robotRadiusCm", label: "Robot half-width (keep-out)", type: "number", unit: "cm", def: 9.5, min: 4, max: 20, step: 0.5 },
        { key: "robotFrontCm", label: "Robot length in front of the drive wheels' axle", type: "number", unit: "cm", def: 5, min: 2, max: 20, step: 0.5 },
        { key: "robotRearCm", label: "Robot length behind the drive wheels", type: "number", unit: "cm", def: 18, min: 4, max: 40, step: 0.5 },
        { key: "knightCm", label: "Knight's height", type: "number", unit: "cm", def: 3, min: 2, max: 7, step: 0.5 },
        { key: "camDistCm", label: "Camera distance (zoom in the game: + / -)", type: "number", unit: "cm", def: 15, min: 10, max: 40, step: 1 },
        { key: "driveSpeedCmS", label: "Manual drive: top speed (quick, short moves keep the camera still most of the time)", type: "number", unit: "cm/s", def: 16, min: 3, max: 35, step: 1 },
        { key: "turnSpeedDeg", label: "Manual drive: top turning speed", type: "number", unit: "deg/s", def: 60, min: 10, max: 150, step: 5 },
        { key: "camSpeedDeg", label: "Camera turning speed (slower: the cubes stay better in place; faster: catches up sooner)", type: "number", unit: "deg/s", def: 40, min: 2, max: 40, step: 1 },
        { key: "camDeadzoneDeg", label: "Camera dead zone, left / right (the knight moves this far off the middle before the camera follows)", type: "number", unit: "deg", def: 12, min: 0, max: 30, step: 1 },
        { key: "camDeadzoneTiltDeg", label: "Camera dead zone, up / down", type: "number", unit: "deg", def: 8, min: 0, max: 25, step: 1 },
        { key: "scan", label: "Look around at the start (turning on the spot)", type: "checkbox", def: false },
        { key: "showBlocks", label: "Show detected blocks (cyan outlines; also a switch in Overlays)", type: "checkbox", def: true },
        { key: "showTags", label: "Show tag detections (violet outlines; also a switch in Overlays)", type: "checkbox", def: true },
      ],
      boards: [],
    },
    {
      id: "laraonblocks",
      released: "2026-11-21",
      kind: "game",
      name: "Lara on Blocks",
      icon: "\u{1F9D7}",
      blurb:
        "Knight on Blocks with Lara, the explorer with the long braid, and coins: a gold coin turns up near her (at most some 20 cm away). " +
        "The first lies on the floor; every next one hangs at a random height, up to some 3 cm above the highest coin taken so far -- so they climb step by step, " +
        "out of a jump's reach: then stack the tagged cubes (or put them on a box, a book, a chair...) so she can climb up to the coin. Easy coins keep coming in between. " +
        "The score: the coins taken. Needs internet once (the tag detector). Printable tags: open /tags.html on the robot.",
      settings: [
        { key: "knightCm", label: "Lara's height", type: "number", unit: "cm", def: 3, min: 2, max: 7, step: 0.5 },
        { key: "camDistCm", label: "Camera distance (zoom in the game: + / -)", type: "number", unit: "cm", def: 15, min: 10, max: 40, step: 1 },
        { key: "robotRadiusCm", label: "Robot half-width (keep-out)", type: "number", unit: "cm", def: 9.5, min: 4, max: 20, step: 0.5 },
        { key: "robotFrontCm", label: "Robot length in front of the drive wheels' axle", type: "number", unit: "cm", def: 5, min: 2, max: 20, step: 0.5 },
        { key: "robotRearCm", label: "Robot length behind the drive wheels", type: "number", unit: "cm", def: 18, min: 4, max: 40, step: 0.5 },
        { key: "driveSpeedCmS", label: "Manual drive: top speed", type: "number", unit: "cm/s", def: 16, min: 3, max: 35, step: 1 },
        { key: "turnSpeedDeg", label: "Manual drive: top turning speed", type: "number", unit: "deg/s", def: 60, min: 10, max: 150, step: 5 },
        { key: "camSpeedDeg", label: "Camera turning speed", type: "number", unit: "deg/s", def: 40, min: 2, max: 40, step: 1 },
        { key: "camDeadzoneDeg", label: "Camera dead zone, left / right", type: "number", unit: "deg", def: 12, min: 0, max: 30, step: 1 },
        { key: "camDeadzoneTiltDeg", label: "Camera dead zone, up / down", type: "number", unit: "deg", def: 8, min: 0, max: 25, step: 1 },
        { key: "scan", label: "Look around at the start (turning on the spot)", type: "checkbox", def: false },
        { key: "showBlocks", label: "Show detected blocks (cyan outlines; also a switch in Overlays)", type: "checkbox", def: true },
        { key: "showTags", label: "Show tag detections (violet outlines; also a switch in Overlays)", type: "checkbox", def: false },
      ],
      boards: [{ key: "laraonblocks", title: "Lara on Blocks", better: "higher", format: "points" }],
    },
    {
      id: "blockquest",
      released: "2026-10-14",
      kind: "game",
      name: "Block Quest",
      icon: "\u{1F3F0}",
      blurb:
        "Knight on Blocks with real levels, built around the tagged cubes (tags 0-5, 40 mm) and the frame cube. Each level starts with a placement guide: " +
        "a checklist and ghost footprints on the floor tell where every cube goes (the frame cube is the origin), and the level starts when they are there. " +
        "Twelve levels: a first climb; the floor is lava (hop from block to block, move a block to bridge a gap); a courtyard of skeletons, hoplites and archers " +
        "(sword, shield, parry, bash); a cellar where bombs are set by hand and set off from a distance (and a powder keg is a cube you carry); a vault where the cubes " +
        "are mirrors for a sunbeam (turn them 45 degrees); a two-player ferry over a lava river (a second human slides one cube by hand); a bone-and-iron boss; " +
        "pressure plates weighed down with cubes lifted by hand; stepping-stones in lava that heat under the knight; a memory game of lit pillars; a crypt " +
        "against the clock; and a staircase of one, two and three cubes under falling fire. " +
        "Same drive and camera as Knight on Blocks. Needs internet once (the tag detector). Tags to print: /tags.html",
      settings: [
        { key: "difficulty", label: "Difficulty", type: "select", def: "normal",
          options: [["easy", "Easy (slower, slower to strike)"], ["normal", "Normal"], ["hard", "Hard (tougher, quicker)"]] },
        { key: "hearts", label: "Hearts", type: "number", def: 5, min: 1, max: 9, step: 1 },
        { key: "blockCm", label: "Block size when the cubes aren't measured yet (the levels scale with it)", type: "number", unit: "cm", def: 5, min: 2, max: 10, step: 0.5 },
        { key: "solo", label: "Solo ferry (level 6): the ferry sails by itself instead of a second player sliding cube 5", type: "checkbox", def: false },
        { key: "skins", label: "Paint the real blocks (stone, timber, basalt...) instead of showing them as they are", type: "checkbox", def: true },
        { key: "quality", label: "Floor detail (lava / stone)", type: "select", def: "high", options: [["high", "High"], ["low", "Low (faster)"]] },
        { key: "floorOpacity", label: "Floor opacity (see-through: the real floor shows, and marks on it help to find your way; F in the game changes it)", type: "number", unit: "%", def: 50, min: 0, max: 100, step: 5 },
        { key: "photoreal", label: "Knight and monsters: lit 3D models (needs WebGL2)", type: "select", def: "high", options: [["high", "Realistic"], ["fast", "Realistic, lighter on the GPU"], ["off", "Flat sprites"]] },
        { key: "robotRadiusCm", label: "Robot half-width (keep-out)", type: "number", unit: "cm", def: 9.5, min: 4, max: 20, step: 0.5 },
        { key: "robotFrontCm", label: "Robot length in front of the drive wheels' axle", type: "number", unit: "cm", def: 5, min: 2, max: 20, step: 0.5 },
        { key: "robotRearCm", label: "Robot length behind the drive wheels", type: "number", unit: "cm", def: 18, min: 4, max: 40, step: 0.5 },
        { key: "knightCm", label: "Knight's height (3 cm climbs 5 cm blocks)", type: "number", unit: "cm", def: 3, min: 2, max: 7, step: 0.5 },
        { key: "camDistCm", label: "Camera distance (zoom in the game: + / -)", type: "number", unit: "cm", def: 15, min: 10, max: 40, step: 1 },
        { key: "driveSpeedCmS", label: "Manual drive: top speed", type: "number", unit: "cm/s", def: 16, min: 3, max: 35, step: 1 },
        { key: "turnSpeedDeg", label: "Manual drive: top turning speed", type: "number", unit: "deg/s", def: 60, min: 10, max: 150, step: 5 },
        { key: "camSpeedDeg", label: "Camera turning speed", type: "number", unit: "deg/s", def: 40, min: 2, max: 40, step: 1 },
        { key: "camDeadzoneDeg", label: "Camera dead zone, left / right", type: "number", unit: "deg", def: 12, min: 0, max: 30, step: 1 },
        { key: "camDeadzoneTiltDeg", label: "Camera dead zone, up / down", type: "number", unit: "deg", def: 8, min: 0, max: 25, step: 1 },
        { key: "showBlocks", label: "Show detected blocks (cyan outlines)", type: "checkbox", def: false },
        { key: "showTags", label: "Show tag detections (violet outlines)", type: "checkbox", def: false },
      ],
      boards: [],
    },
    {
      id: "runes",
      released: "2026-11-07",
      kind: "game",
      name: "Rune Stones",
      icon: "\u{1F5DD}\u{FE0F}",
      blurb:
        "A puzzle game on Knight on Blocks, with a new heroine: an explorer -- no fighting, no enemies. Each level appears on the floor in front of the robot, from where it stands: " +
        "water, dark ravines, fire, spikes, ghostly bridges and gates between the explorer and a portal. You make the way by setting the rune stones down by hand -- the tagged " +
        "cubes 0-5, each shown as a stone with its rune inside: 0 Bridge lays a plank bridge across the water along the cube's X axis, out to the banks (in water only), 1 Weight holds a plate down (its gate opens), 2 Rain puts out fire, 3 Lantern lights the ghost bridges, " +
        "4 Key, an upright key, slides into the keyhole next to the portal and opens it, 5 Earth sinks spikes. The first level has just the Bridge, the second three stones; later levels use the stones they need, and some need a stone twice: move it on while the explorer waits. " +
        "No setup and no frame cube: just the cubes 0-5 at hand. The stones can't be climbed; raised ground comes in 4 cm steps, one at a time. A directional Bridge cube (CAD Generators' AprilTag Cube, sides turned) turns its bridge with it. Ten levels; in the last, The River, cube 4 is a ship's helm: set it down in the river and the ship sails to it, carrying the explorer from one harbour to the other. Needs internet once (the tag detector). Tags to print: /tags.html",
      settings: [
        { key: "hearts", label: "Hearts", type: "number", def: 3, min: 1, max: 9, step: 1 },
        { key: "cellCm", label: "Level scale: one map cell (the cubes fit in one)", type: "number", unit: "cm", def: 5, min: 3, max: 10, step: 0.5 },
        { key: "knightCm", label: "Explorer's height (3 cm climbs 5 cm blocks)", type: "number", unit: "cm", def: 3, min: 2, max: 7, step: 0.5 },
        { key: "textures", label: "Textures (off: flat colours, lighter for an old phone)", type: "checkbox", def: true },
        { key: "ambience", label: "Surf and stream sounds (also keep the sound output awake: no late first jump sound)", type: "checkbox", def: true },
        { key: "camDistCm", label: "Camera distance (zoom in the game: + / -)", type: "number", unit: "cm", def: 15, min: 10, max: 40, step: 1 },
        { key: "robotRadiusCm", label: "Robot half-width (keep-out)", type: "number", unit: "cm", def: 9.5, min: 4, max: 20, step: 0.5 },
        { key: "robotFrontCm", label: "Robot length in front of the drive wheels' axle", type: "number", unit: "cm", def: 5, min: 2, max: 20, step: 0.5 },
        { key: "robotRearCm", label: "Robot length behind the drive wheels", type: "number", unit: "cm", def: 18, min: 4, max: 40, step: 0.5 },
        { key: "driveSpeedCmS", label: "Manual drive: top speed", type: "number", unit: "cm/s", def: 16, min: 3, max: 35, step: 1 },
        { key: "turnSpeedDeg", label: "Manual drive: top turning speed", type: "number", unit: "deg/s", def: 60, min: 10, max: 150, step: 5 },
        { key: "camSpeedDeg", label: "Camera turning speed", type: "number", unit: "deg/s", def: 40, min: 2, max: 40, step: 1 },
        { key: "camDeadzoneDeg", label: "Camera dead zone, left / right", type: "number", unit: "deg", def: 12, min: 0, max: 30, step: 1 },
        { key: "camDeadzoneTiltDeg", label: "Camera dead zone, up / down", type: "number", unit: "deg", def: 8, min: 0, max: 25, step: 1 },
        { key: "showBlocks", label: "Show detected blocks (cyan outlines)", type: "checkbox", def: false },
        { key: "showTags", label: "Show tag detections (violet outlines)", type: "checkbox", def: false },
      ],
      boards: [],
    },
    {
      id: "gems",
      released: "2026-11-09",
      kind: "game",
      name: "Gem Bastion",
      icon: "\u{1F48E}",
      blurb:
        "Tower defense with your tagged cubes. A 1 x 1 m arena of 5 cm tiles appears on the floor in front of the robot; monsters walk from the gates to your crystal. " +
        "Every cube is a tower with a floating gem -- grade 1, a rounded triangle. Six kinds, each fighting its own way, one more each level: amethyst bolts, the ruby cannon (a slow shell that blasts a crowd), " +
        "the emerald laser (a beam through every monster on its line), the topaz blade (a sword, only for the squares next to it), sapphire frost (slows everything near) and diamond storm (lightning jumping on). " +
        "Stack two cubes to merge their gems into the bottom one: two of the same grade make one grade higher (a new shape, more power and reach). " +
        "The emptied top cube gets a new gem on the golden home field (mana, from slain monsters). Road levels keep the monsters to a road; on the open fields they find their own way, " +
        "and you build walls (click a tile with the mouse, or aim the middle of the camera at it and press FIRE) to make it longer. Space / A calls the next wave early for bonus mana. Needs internet once (the tag detector). Tags to print: /tags.html",
      settings: [
        { key: "difficulty", label: "Difficulty", type: "select", def: "normal",
          options: [["easy", "Easy (weaker monsters)"], ["normal", "Normal"], ["hard", "Hard (tougher monsters)"]] },
        { key: "arenaM", label: "Arena size (20 x 20 tiles)", type: "number", unit: "m", def: 1, min: 0.6, max: 2, step: 0.1 },
      ],
      boards: [{ key: "gems", title: "Gem Bastion", better: "higher", format: "points" }],
    },
    {
      id: "nano",
      released: "2026-11-11",
      kind: "game",
      name: "Inside the Chip",
      icon: "\u{269B}\u{FE0F}",
      blurb:
        "A parkour through a chip at the nanometre scale, on Knight on Blocks: a technician in a cleanroom suit, shrunk to 15 nanometres, runs, jumps and climbs through what's inside a modern chip, laid out on the floor in front of the robot. " +
        "The copper wiring on its layers, with vias between them and the void below; down the stack over signal pulses racing along the wires; a FinFET transistor -- fins, gates too tall to climb, source and drain -- that you switch on at its gate's contact to open its channel; and the newest gate-all-around nanosheets, climbed like a ladder. " +
        "Electrons to collect, and nano facts at the info points: how small it all is, and how it's made (EUV light). Real cubes the camera finds are specks of dust -- boulders at this scale. Four levels. Needs internet once (the tag detector, for the dust).",
      settings: [
        { key: "hearts", label: "Hearts", type: "number", def: 3, min: 1, max: 9, step: 1 },
        { key: "textures", label: "Textures (off: flat colours, lighter for an old phone)", type: "checkbox", def: true },
        { key: "camDistCm", label: "Camera distance (zoom in the game: + / -)", type: "number", unit: "cm", def: 15, min: 10, max: 40, step: 1 },
        { key: "robotRadiusCm", label: "Robot half-width (keep-out)", type: "number", unit: "cm", def: 9.5, min: 4, max: 20, step: 0.5 },
        { key: "robotFrontCm", label: "Robot length in front of the drive wheels' axle", type: "number", unit: "cm", def: 5, min: 2, max: 20, step: 0.5 },
        { key: "robotRearCm", label: "Robot length behind the drive wheels", type: "number", unit: "cm", def: 18, min: 4, max: 40, step: 0.5 },
        { key: "driveSpeedCmS", label: "Manual drive: top speed", type: "number", unit: "cm/s", def: 16, min: 3, max: 35, step: 1 },
        { key: "turnSpeedDeg", label: "Manual drive: top turning speed", type: "number", unit: "deg/s", def: 60, min: 10, max: 150, step: 5 },
        { key: "camSpeedDeg", label: "Camera turning speed", type: "number", unit: "deg/s", def: 40, min: 2, max: 40, step: 1 },
        { key: "camDeadzoneDeg", label: "Camera dead zone, left / right", type: "number", unit: "deg", def: 12, min: 0, max: 30, step: 1 },
        { key: "camDeadzoneTiltDeg", label: "Camera dead zone, up / down", type: "number", unit: "deg", def: 8, min: 0, max: 25, step: 1 },
        { key: "showBlocks", label: "Show detected blocks (cyan outlines)", type: "checkbox", def: false },
        { key: "showTags", label: "Show tag detections (violet outlines)", type: "checkbox", def: false },
      ],
    },
    {
      id: "chips",
      released: "2026-11-11",
      kind: "game",
      name: "Chip Foundry",
      icon: "\u{1F52C}",
      blurb:
        "Logic puzzles on a silicon die, with your tagged cubes. The floor in front of the robot becomes a chip under the microscope: bond pads and gold bond wires, power rails, metal traces on two layers -- and empty cells. " +
        "Each cube is a chip, drawn as a little 7400-series package: 0 NOT, 1 AND, 2 OR, 3 XOR, 4 NAND, 5 NOR. Set one in a cell and it becomes that gate; a cube stacked on top inverts its output. " +
        "Signals run along the traces as glowing electrons, the test vectors step through the inputs, and a logic analyzer shows every output against what it should be. When they all match, the chip is taped out -- " +
        "with stars for using as few transistors as possible. Eight levels: an inverter, AND, XOR, a half adder, NAND with the AND chip sold out, a majority vote, a multiplexer and a latch that remembers a bit. Needs internet once (the tag detector). Tags to print: /tags.html",
      settings: [
        { key: "cellCm", label: "Die scale: one tile (a cube fits in one)", type: "number", unit: "cm", def: 5, min: 4, max: 8, step: 0.5 },
        { key: "stepS", label: "Test vector step", type: "number", unit: "s", def: 1, min: 0.4, max: 3, step: 0.1 },
        { key: "textures", label: "Textures (off: flat colours, lighter for an old phone)", type: "checkbox", def: true },
      ],
      boards: [{ key: "chips", title: "Chip Foundry", better: "higher", format: "points" }],
    },
    {
      id: "beats",
      released: "2026-11-28",
      kind: "game",
      name: "Beat Blocks",
      icon: "\u{1F941}",
      blurb:
        "A step sequencer on your floor, played with the tagged cubes. A grid of eight steps (left to right) and eight notes (away from the robot, up the scale) appears in front of the robot, and a playhead sweeps across it: every cube in its column sounds. " +
        "The tag is the instrument: 0 kick, 1 clap, 2 hi-hat, 3 bass, 4 marimba, 5 bell (drums: any row); a cube stacked on another plays an octave higher. " +
        "The puzzles: listen to a riff and rebuild it with the cubes -- your loop plays all the time, FIRE checks it and tells you for each instrument whether it's right, earlier or later, higher or lower. " +
        "Fewer checks, more stars. Eight riffs, and a free jam. Needs internet once (the tag detector). Tags to print: /tags.html",
      settings: [
        { key: "bpm", label: "Tempo", type: "number", unit: "BPM", def: 100, min: 60, max: 160, step: 5 },
        { key: "cellCm", label: "Grid scale: one cell (a cube fits in one)", type: "number", unit: "cm", def: 5, min: 4, max: 8, step: 0.5 },
        { key: "feedback", label: "After a check", type: "select", def: "arrows", options: [["arrows", "Which way to move each cube"], ["marks", "Only right or not (harder)"]] },
      ],
      boards: [{ key: "beats", title: "Beat Blocks", better: "higher", format: "points" }],
    },
    {
      id: "sling",
      released: "2026-12-04",
      kind: "game",
      name: "Star Sling",
      icon: "\u{1F680}",
      blurb:
        "A gravity puzzle on your floor, played with the tagged cubes. A patch of space appears in front of the robot: a launcher, a dock, stardust -- and in later levels suns and rocks. " +
        "The launcher is bolted down, so the probe flies where gravity takes it, and the gravity is yours: every cube is a body. 0 Moon, 1 Planet, 2 Gas giant (each pulls harder), 3 Repeller (pushes), 4 and 5 a pair of wormholes (in at one, out at the other); cubes stacked add up their mass. " +
        "Set the cubes down, watch the start of the flight in the preview, FIRE launches: the probe docks, crashes or drifts off. Stars for docking, for all the dust on the way and for doing it within par. Ten levels. Needs internet once (the tag detector). Tags to print: /tags.html",
      settings: [
        { key: "preview", label: "Flight preview while you place the cubes", type: "select", def: "short", options: [["short", "The first second"], ["long", "The first three seconds (easier)"], ["full", "All of it (easiest)"], ["off", "None (hardest)"]] },
        { key: "cellCm", label: "Field scale: one cell (a cube fits in one; the field is 10 x 12 cells)", type: "number", unit: "cm", def: 5, min: 4, max: 8, step: 0.5 },
        { key: "speed", label: "Flight speed", type: "number", unit: "x", def: 1, min: 0.5, max: 3, step: 0.25 },
      ],
      boards: [{ key: "sling", title: "Star Sling", better: "higher", format: "points" }],
    },
    {
      id: "firebreak",
      released: "2026-12-05",
      kind: "game",
      name: "Firebreak",
      icon: "\u{1F525}",
      blurb:
        "A wildfire strategy game on your floor, played with the tagged cubes. A patch of country appears in front of the robot: grass, forest, lakes, a village -- and a fire starting. The wind will drive it; the cubes are the firefighters' kit: 0 and 4 Bulldozers (a pair digs a firebreak from one to the other), 1 and 5 Water towers (soaked ground won't burn), 2 the Fire crew (puts out the flames next to it: move it while the fire burns) and 3 a Torch (a backfire that creeps into the wind and burns the fuel away first). Set the cubes down -- their work shows on the map -- and FIRE lets the fire loose; in later levels FIRE drops the robot's water where the camera looks. Stars for saving the village and the forest. Eight levels. Needs internet once (the tag detector). Tags to print: /tags.html",
      settings: [
        { key: "forecast", label: "Forecast: show where the fire will go while you place the cubes", type: "select", def: "off", options: [["off", "Off (find out)"], ["on", "On (easier)"]] },
        { key: "cellCm", label: "Map scale: one cell (a cube fits in one; the map is 10 x 12 cells)", type: "number", unit: "cm", def: 5, min: 4, max: 8, step: 0.5 },
        { key: "speed", label: "Fire speed", type: "number", unit: "x", def: 1, min: 0.5, max: 3, step: 0.25 },
      ],
      boards: [{ key: "firebreak", title: "Firebreak", better: "higher", format: "points" }],
    },
    {
      id: "rover",
      released: "2026-12-12",
      kind: "game",
      name: "Rover Route",
      icon: "\u{1F699}",
      blurb:
        "The robot drives itself -- your tagged cubes are its road signs. A course appears on the floor in front of the robot: a garage, crystals, pits, sentry drones, and in some levels bugs. Press FIRE and the robot is the rover: it drives off on its own, straight ahead, and does what each cube in its way says: 0 Left, 1 Right, 2 Wait (then round it), 3 U-turn, 4 Orbit (once round it), 5 Arrow. Their orientation counts: a turn lines the rover up with the cube's sides, so a cube set at a slant turns it less than a quarter -- and a directional cube's arrow sends it off at any angle. The route shows on the floor while you place the cubes. In the bug levels you aim the camera while the rover drives and FIRE zaps them; on Bug Patrol it circles a cube on guard duty. After each run the robot drives back to the start by itself. Ten levels; needs ~1.2 x 0.9 m of floor. Needs internet once (the tag detector). Tags to print: /tags.html",
      settings: [
        { key: "preview", label: "Route preview while placing the cubes", type: "select", def: "next", options: [["full", "All of it (easier)"], ["next", "Up to the first sign"], ["off", "Off (find out)"]] },
      ],
      boards: [{ key: "rover", title: "Rover Route", better: "higher", format: "points" }],
    },
    {
      id: "wisps",
      released: "2026-11-10",
      kind: "game",
      name: "Wisp Hollow",
      icon: "\u{1F3EE}",
      blurb:
        "A quiet puzzle at night, with your tagged cubes -- no enemies, no way to lose. Wisps drift out of a spring, and you lead them home to their shrine across a meadow laid out on the floor in front of the robot. " +
        "Your cubes are lanterns: a wisp flies to the nearest one it can see and hasn't visited yet, so you lay a trail -- and move a visited lantern further on. Hedges hide a lantern's light; two cubes stacked make a tall lantern, seen over them and twice as far. " +
        "A cube set in a stream is a stepping stone; a cube -- or the robot itself -- on a stone plate holds its gate open; wisps that cross the sleepy moss nod off until the robot's bell (FIRE) wakes them. " +
        "Night-blooms open where a wisp passes: stars for getting every wisp home, opening every bloom, and doing it in good time. Six levels, each bringing a new idea. Needs internet once (the tag detector). Tags to print: /tags.html",
      settings: [
        { key: "wispSpeed", label: "Wisps", type: "select", def: "normal", options: [["slow", "Slow"], ["normal", "Normal"], ["fast", "Fast"]] },
        { key: "arenaM", label: "Meadow size (20 x 20 tiles)", type: "number", unit: "m", def: 1, min: 0.6, max: 2, step: 0.1 },
      ],
      boards: [{ key: "wisps", title: "Wisp Hollow", better: "higher", format: "points" }],
    },
    {
      id: "race",
      released: "2026-09-27",
      kind: "game",
      name: "Time Trial",
      icon: "\u{1F3C1}",
      blurb:
        "Race through a course of gates laid out around you, against the clock -- and against a ghost " +
        "replay of your own best lap.",
      settings: [
        { key: "course", label: "Course", type: "select", def: "oval",
          options: [["oval", "Oval"], ["eight", "Figure eight"], ["slalom", "Slalom"], ["star", "Star"]] },
        { key: "sizeM", label: "Course size", type: "number", unit: "m", def: 1.5, min: 0.5, max: 6, step: 0.25 },
        { key: "laps", label: "Laps", type: "number", def: 3, min: 1, max: 10, step: 1 },
        { key: "gateWidthM", label: "Gate width", type: "number", unit: "m", def: 0.45, min: 0.2, max: 1.5, step: 0.05 },
        { key: "ghost", label: "Ghost of best lap", type: "checkbox", def: true },
        { key: "radar", label: "Radar", type: "checkbox", def: true },
      ],
      boards: [
        { key: "race_oval", title: "Time Trial -- Oval", better: "lower", format: "time" },
        { key: "race_eight", title: "Time Trial -- Figure eight", better: "lower", format: "time" },
        { key: "race_slalom", title: "Time Trial -- Slalom", better: "lower", format: "time" },
        { key: "race_star", title: "Time Trial -- Star", better: "lower", format: "time" },
      ],
    },
    {
      id: "scavenger",
      released: "2026-09-27",
      kind: "game",
      name: "Scavenger Hunt",
      icon: "\u{1F50E}",
      blurb:
        "The robot names a real object -- a cup, a chair, a book... -- and you race to find one and point " +
        "the camera at it. Recognised live with YOLOv8, so it needs the detection model installed (below).",
      needsModel: true,
      settings: [
        { key: "rounds", label: "Objects per game", type: "number", def: 5, min: 1, max: 20, step: 1 },
        { key: "secondsPerItem", label: "Time per object", type: "number", unit: "s", def: 60, min: 10, max: 300, step: 5 },
        { key: "confidence", label: "Required confidence", type: "number", def: 0.5, min: 0.2, max: 0.95, step: 0.05 },
        { key: "objects", label: "Objects to hunt for", type: "classes", def: "bottle,cup,chair,book,potted plant,cell phone,remote,laptop,teddy bear,bowl,keyboard,backpack",
          options: COCO_HOME_CLASSES },
      ],
      boards: [{ key: "scavenger", title: "Scavenger Hunt", better: "higher", format: "points" }],
    },
    {
      id: "monster_hunt",
      released: "2026-09-27",
      kind: "game",
      name: "Monster Hunt",
      icon: "\u{1F7E2}",
      blurb: "The original: green monsters roam around the robot; fling fireballs at them. Relaxed, no score.",
      settings: [
        { key: "fireballSpeedMps", label: "Fireball speed", type: "number", unit: "m/s", def: 0.5, min: 0.05, max: 5, step: 0.05 },
        { key: "monsterSpeedMps", label: "Monster speed", type: "number", unit: "m/s", def: 0.1, min: 0.01, max: 2, step: 0.01 },
        { key: "monsterCount", label: "Monsters", type: "number", def: 2, min: 0, max: 10, step: 1 },
        { key: "monsterLegDistanceM", label: "Monster leg distance", type: "number", unit: "m", def: 1, min: 0.05, max: 10, step: 0.05 },
      ],
      boards: [],
    },
    {
      id: "focus",
      released: "2026-10-07",
      kind: "app",
      name: "Focus check",
      icon: "\u{1F52C}",
      blurb:
        "Shows how sharp the camera's picture is, live, for turning the lens to its best focus: a sharpness number " +
        "with the best so far and a graph, the sharpness of 3 x 3 regions (is it even over the picture?), and a " +
        "magnified center. Keep the camera still with a fixed, detailed target in view (the calibration board is ideal).",
      settings: [],
    },
    {
      id: "camcal",
      released: "2026-10-07",
      kind: "app",
      name: "Camera calibration",
      icon: "\u{1F4D0}",
      blurb:
        "Calibrates the camera's lens (focal length, optical center, distortion) from photos of a calibration target: " +
        "a checkerboard (the more accurate) or an AprilGrid (Kalibr layout). Put the target upright, e.g. on a wall near the floor, with the robot in front of it: " +
        "the robot drives a tour around it and photographs it so it lands all over the picture, then fits the lens. " +
        "Save stores it for the current camera resolution. Needs internet once (the tag detector).",
      settings: [
        { key: "calibrate", label: "Calibrate", type: "select", def: "intrinsics", options: [["intrinsics", "1. The lens (intrinsics)"], ["servos", "2. The pan / tilt servos (checkerboard; the robot drives and turns)"], ["extrinsics", "3. The camera's mount: height, tilt (checkerboard + the frame cube on the floor)"], ["check", "4. Check: the checkerboard drawn over the video"]] },
        { key: "lensOffsetMm", label: "Lens in front of the pan axis (measured; the mount step holds it)", type: "number", unit: "mm", def: 5, min: -20, max: 40, step: 0.5 },
        { key: "lensUpMm", label: "Lens above the tilt axis (measured -- 0: the tilt axis crosses the optical axis; -1: the mount step finds it)", type: "number", unit: "mm", def: 0, min: -1, max: 60, step: 0.5 },
        { key: "target", label: "Calibration target", type: "select", def: "aprilgrid", options: [["aprilgrid", "AprilGrid (Kalibr)"], ["checkerboard", "Checkerboard"]] },
        { key: "checkerCols", label: "Checkerboard: inner corners across (targetCols)", type: "number", def: 13, min: 2, max: 40, step: 1 },
        { key: "checkerRows", label: "Checkerboard: inner corners down (targetRows)", type: "number", def: 14, min: 2, max: 40, step: 1 },
        { key: "checkerSquareMm", label: "Checkerboard: square size", type: "number", unit: "mm", def: 20, min: 2, max: 200, step: 0.1 },
        { key: "tagFamily", label: "AprilGrid: tag family", type: "select", def: "tag36h11", options: [["tag36h11", "tag36h11 (Kalibr's AprilGrid)"], ["tag16h5", "tag16h5"]] },
        { key: "tagCols", label: "AprilGrid: tags across (tagCols)", type: "number", def: 6, min: 2, max: 20, step: 1 },
        { key: "tagRows", label: "AprilGrid: tags down (tagRows)", type: "number", def: 6, min: 2, max: 20, step: 1 },
        { key: "tagSizeMm", label: "AprilGrid: tag size (black square, tagSize)", type: "number", unit: "mm", def: 34, min: 5, max: 300, step: 0.1 },
        { key: "tagSpacing", label: "AprilGrid: gap between tags, as a share of the tag size (tagSpacing)", type: "number", def: 0.3, min: 0, max: 2, step: 0.01 },
      ],
    },
    {
      id: "detect",
      released: "2026-09-27",
      kind: "app",
      name: "Object detection",
      icon: "\u{1F9E0}",
      blurb:
        "Live YOLOv8 object detection on the camera feed (80 everyday object types), running on this " +
        "phone/computer. Optionally turns the camera to follow an object.",
      needsModel: true,
      settings: [
        { key: "confidence", label: "Minimum confidence", type: "number", def: 0.4, min: 0.05, max: 0.95, step: 0.05 },
        { key: "inputSize", label: "Model resolution", type: "select", def: "320",
          options: [["256", "256 px (fastest)"], ["320", "320 px"], ["416", "416 px"], ["512", "512 px (most accurate)"]] },
        { key: "maxFps", label: "Max detections per second", type: "number", def: 8, min: 1, max: 30, step: 1 },
        { key: "classes", label: "Only show", type: "classes", def: "", options: null, hint: "empty = all 80 classes" },
        { key: "follow", label: "Follow with camera", type: "select", def: "",
          options: [["", "Off"], ["person", "person"], ["cat", "cat"], ["dog", "dog"], ["sports ball", "sports ball"],
            ["cup", "cup"], ["bottle", "bottle"], ["teddy bear", "teddy bear"]] },
      ],
      boards: [],
    },
  ];

  Lynx.GENERAL_SETTINGS = [
    { key: "volume", label: "Sound volume", type: "number", def: 0.6, min: 0, max: 1, step: 0.1 },
    // a game's introduction (intro.js, intro_scripts.js) when it starts
    { key: "intros", label: "Play a game's introduction when it starts", type: "checkbox", def: true },
    { key: "introVoice", label: "Introductions: voice-over (the browser's own voice)", type: "checkbox", def: true },
    // on: the camera page's overlays and games turn/tilt with your controls,
    // delayed to match the video (smooth, steady aim); off: they follow the
    // camera servos' measured angles, which arrive only 10x a second
    { key: "smoothAim", label: "Smooth aim (overlays and games turn with your controls)", type: "checkbox", def: true },
    // AprilTag cubes (Free drive's cube detection, Knight on Blocks; see tagblocks.js)
    { key: "tagFamily", label: "AprilTag family on the cubes", type: "select", def: "tag16h5", options: [["tag16h5", "tag16h5 (30 ids, big cells: far)"], ["tag36h11", "tag36h11 (587 ids)"]] },
    { key: "tagPercent", label: "Tag size (black square) as a share of a cube face", type: "number", unit: "%", def: 75, min: 30, max: 95, step: 1 },
    // the floors and walls the games paint over the camera view: less opaque
    // and the real room shows through (characters and game objects stay
    // opaque); also a slider in the camera page's Overlays panel, live
    { key: "sceneOpacity", label: "Floors and walls: opacity (less: the camera view shows through; characters and objects stay solid)", type: "number", unit: "%", def: 100, min: 10, max: 100, step: 5 },
    { key: "frameCubeMm", label: "World-frame cube size (tags 24-29)", type: "number", unit: "mm", def: 40, min: 10, max: 200, step: 1 },
  ];

  // How opaque the games' floors and walls are (0.1..1; the sceneOpacity
  // setting, live from the camera page's slider): their painters multiply
  // their alpha by this. Characters and game objects don't.
  Lynx.sceneOpacity = 1;
  Lynx.sceneAlpha = () => Lynx.sceneOpacity;
  // The shoulder buttons (and Tab) as a see-through control, for a game that has
  // no other use for them while playing: RB / Tab: floors and walls more
  // opaque, LB: less (in steps of 10%: like the slider, to the right is more).
  // active() says when (not on a menu that uses them to choose).
  // (a game that already handles "weapon" itself, e.g. Rune Stones, calls
  // Lynx.stepSceneOpacity("next" | "prev") from its handler instead)
  Lynx.stepSceneOpacity = (w) => {
    if ((w !== "next" && w !== "prev") || !Lynx.setSceneOpacityPct) return false;
    const pct = Math.round(Lynx.sceneOpacity * 10) * 10; // (to the 10% grid)
    Lynx.setSceneOpacityPct(Math.max(10, Math.min(100, pct + (w === "next" ? 10 : -10))));
    return true;
  };
  Lynx.sceneOpacityBumpers = (active = () => true) => {
    Lynx.onAction("weapon", (w) => {
      if (active()) Lynx.stepSceneOpacity(w);
    });
  };
  // run fn with the canvas's alpha times the scene's
  Lynx.asScene = (g, fn) => {
    const old = g.globalAlpha;
    g.globalAlpha = old * Lynx.sceneOpacity;
    try {
      return fn();
    } finally {
      g.globalAlpha = old;
    }
  };

  Lynx.findEntry = (id) => Lynx.CATALOG.find((e) => e.id === id) || Lynx.CATALOG[0];

  function defaultsFor(schema) {
    const out = {};
    schema.forEach((s) => (out[s.key] = s.def));
    return out;
  }

  // Merges whatever the robot has stored over the schema defaults, so a
  // setting added in a later update just shows up with its default.
  function withDefaults(stored) {
    const s = stored && typeof stored === "object" ? stored : {};
    const out = { active: typeof s.active === "string" ? s.active : "none", general: Object.assign(defaultsFor(Lynx.GENERAL_SETTINGS), s.general) };
    if (!Lynx.CATALOG.some((e) => e.id === out.active)) out.active = "none";
    Lynx.CATALOG.forEach((e) => (out[e.id] = Object.assign(defaultsFor(e.settings), s[e.id])));
    return out;
  }

  Lynx.loadAppSettings = () =>
    fetch("/appdata/settings", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : {}))
      .catch(() => ({}))
      .then(withDefaults);

  Lynx.saveAppSettings = (settings) =>
    fetch("/appdata/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(settings) })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
      });

  // -- scores ------------------------------------------------------------------
  // {boardKey: [{n: name, s: score, d: "YYYY-MM-DD"}...]}, best first, top
  // SCORES_PER_BOARD kept. Kept small on purpose: the whole document lives in
  // a 4 KB NVS blob next to the settings.
  const SCORES_PER_BOARD = 5;

  Lynx.loadScores = () =>
    fetch("/appdata/scores", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : {}))
      .catch(() => ({}));

  Lynx.findBoard = (key) => {
    for (const e of Lynx.CATALOG) for (const b of e.boards || []) if (b.key === key) return b;
    return { key, title: key, better: "higher", format: "points" };
  };

  Lynx.formatScore = (board, s) => {
    if (board.format === "time") {
      const ms = Math.max(0, Math.round(s));
      const m = Math.floor(ms / 60000);
      const sec = ((ms % 60000) / 1000).toFixed(2).padStart(5, "0");
      return m > 0 ? `${m}:${sec}` : `${(ms / 1000).toFixed(2)} s`;
    }
    return String(Math.round(s));
  };

  // Resolves to the 1-based rank achieved, or 0 if it didn't make the board.
  Lynx.submitScore = (boardKey, score) =>
    Lynx.intro && Lynx.intro.active
      ? Promise.resolve(0) // (an introduction's demo play doesn't count)
      : Lynx.loadScores().then((all) => {
      const board = Lynx.findBoard(boardKey);
      const list = Array.isArray(all[boardKey]) ? all[boardKey] : [];
      const entry = { n: Lynx.playerName(), s: Math.round(score), d: new Date().toISOString().slice(0, 10) };
      list.push(entry);
      list.sort((a, b) => (board.better === "lower" ? a.s - b.s : b.s - a.s));
      all[boardKey] = list.slice(0, SCORES_PER_BOARD);
      const rank = all[boardKey].indexOf(entry) + 1;
      if (rank === 0) return 0;
      return fetch("/appdata/scores", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(all) })
        .then(() => rank)
        .catch(() => 0);
    });

  Lynx.bestScore = (boardKey) =>
    Lynx.loadScores().then((all) => (Array.isArray(all[boardKey]) && all[boardKey].length ? all[boardKey][0].s : null));

  // Per device, not per robot: whoever's holding this phone.
  Lynx.playerName = () => {
    try {
      return (localStorage.getItem("lynxPlayerName") || "Player").slice(0, 12);
    } catch (e) {
      return "Player";
    }
  };
  Lynx.setPlayerName = (name) => {
    try {
      localStorage.setItem("lynxPlayerName", String(name).trim().slice(0, 12) || "Player");
    } catch (e) {
      // private mode etc. -- just stays "Player"
    }
  };

  // -- sound ------------------------------------------------------------------
  // All effects synthesized on the fly. The AudioContext can only start from
  // a user gesture, so Lynx.sfx.unlock() is called from the first key press,
  // tap or fire.
  const sfx = { volume: 0.6 };
  let audio = null;
  let noiseBuffer = null;

  sfx.unlock = () => {
    try {
      if (!audio) {
        audio = new (window.AudioContext || window.webkitAudioContext)();
        noiseBuffer = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
        const d = noiseBuffer.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (audio.state === "suspended") audio.resume();
      if (ambientWant && !ambientNow) startAmbient();
    } catch (e) {
      audio = null; // no WebAudio -- silently no sound
    }
  };

  function envGain(t0, attack, hold, release, peak) {
    const g = audio.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(peak * sfx.volume, 0.0002), t0 + attack);
    g.gain.setValueAtTime(Math.max(peak * sfx.volume, 0.0002), t0 + attack + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + hold + release);
    g.connect(audio.destination);
    return g;
  }

  function noise(t0, dur, filterType, freq, q, peak, freqEnd) {
    const src = audio.createBufferSource();
    src.buffer = noiseBuffer;
    const f = audio.createBiquadFilter();
    f.type = filterType;
    f.frequency.setValueAtTime(freq, t0);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t0 + dur);
    f.Q.value = q;
    src.connect(f);
    f.connect(envGain(t0, 0.004, dur * 0.2, dur * 0.8, peak));
    src.start(t0, Math.random() * 0.5);
    src.stop(t0 + dur + 0.05);
  }

  function tone(t0, type, freq, freqEnd, dur, peak) {
    const o = audio.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t0 + dur);
    o.connect(envGain(t0, 0.005, dur * 0.3, dur * 0.7, peak));
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  const EFFECTS = {
    pistol: (t) => { noise(t, 0.18, "lowpass", 3000, 0.7, 0.8, 400); tone(t, "square", 180, 60, 0.08, 0.25); },
    shotgun: (t) => { noise(t, 0.45, "lowpass", 2200, 0.5, 1.0, 150); tone(t, "sawtooth", 110, 40, 0.18, 0.4); },
    chaingun: (t) => { noise(t, 0.09, "bandpass", 1800, 1, 0.7); tone(t, "square", 220, 90, 0.05, 0.2); },
    click: (t) => tone(t, "square", 900, 700, 0.03, 0.2),
    fireball: (t) => noise(t, 0.6, "bandpass", 500, 2, 0.5, 1400),
    explode: (t) => { noise(t, 0.7, "lowpass", 1500, 0.8, 0.9, 80); tone(t, "sine", 90, 30, 0.4, 0.5); },
    hurt: (t) => { tone(t, "sawtooth", 160, 70, 0.3, 0.5); noise(t, 0.2, "lowpass", 800, 1, 0.4); },
    pain: (t) => tone(t, "sawtooth", 420, 180, 0.25, 0.35),
    die: (t) => { tone(t, "sawtooth", 300, 40, 0.9, 0.45); noise(t + 0.1, 0.6, "lowpass", 900, 1, 0.35, 100); },
    growl: (t) => { tone(t, "sawtooth", 70, 55, 0.6, 0.3); noise(t, 0.5, "bandpass", 300, 3, 0.25); },
    pickup: (t) => { tone(t, "square", 660, null, 0.07, 0.25); tone(t + 0.07, "square", 990, null, 0.1, 0.25); },
    coin: (t) => { tone(t, "square", 988, null, 0.06, 0.22); tone(t + 0.06, "square", 1319, null, 0.14, 0.22); },
    power: (t) => { for (let i = 0; i < 6; i++) tone(t + i * 0.06, "square", 400 + i * 120, null, 0.06, 0.2); },
    eat: (t) => tone(t, "square", 200, 1600, 0.25, 0.3),
    lose: (t) => { for (let i = 0; i < 5; i++) tone(t + i * 0.12, "triangle", 500 - i * 70, 300 - i * 50, 0.12, 0.35); },
    gate: (t) => { tone(t, "triangle", 880, null, 0.08, 0.3); tone(t + 0.08, "triangle", 1175, null, 0.12, 0.3); },
    beep: (t) => tone(t, "square", 660, null, 0.15, 0.3),
    go: (t) => tone(t, "square", 1320, null, 0.4, 0.35),
    found: (t) => { [523, 659, 784, 1047].forEach((f, i) => tone(t + i * 0.08, "triangle", f, null, 0.12, 0.35)); },
    fail: (t) => tone(t, "sawtooth", 220, 110, 0.4, 0.3),
    // David
    squirt: (t) => { noise(t, 0.14, "bandpass", 2500, 2, 0.5, 900); tone(t, "sine", 700, 350, 0.06, 0.15); },
    laser: (t) => tone(t, "square", 1600, 300, 0.14, 0.25),
    zap: (t) => { tone(t, "sawtooth", 1200, 200, 0.08, 0.2); noise(t, 0.06, "highpass", 3000, 1, 0.3); },
    rainbow: (t) => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(t + i * 0.03, "triangle", f, f * 1.5, 0.12, 0.2)); noise(t, 0.4, "lowpass", 1200, 0.8, 0.5, 100); },
    knock: (t) => { noise(t, 0.08, "lowpass", 700, 1, 0.7); tone(t, "sine", 180, 90, 0.06, 0.3); },
    crate: (t) => { noise(t, 0.35, "lowpass", 900, 0.8, 0.9, 120); tone(t, "square", 140, 60, 0.12, 0.3); },
    boing: (t) => tone(t, "sine", 180, 520, 0.18, 0.35),
    // weapons_kit.js and the shooters' other weapons
    twang: (t) => { tone(t, "triangle", 220, 140, 0.25, 0.35); noise(t, 0.05, "bandpass", 1800, 3, 0.25); },
    throw: (t) => noise(t, 0.2, "bandpass", 900, 1.5, 0.3, 300),
    swing: (t) => noise(t, 0.16, "bandpass", 1200, 1.2, 0.4, 400),
    punch: (t) => { noise(t, 0.1, "lowpass", 600, 1, 0.8); tone(t, "sine", 120, 50, 0.1, 0.45); },
    saw: (t) => { tone(t, "sawtooth", 95, 110, 0.13, 0.3); noise(t, 0.12, "bandpass", 2400, 2, 0.25); },
    ssg: (t) => { noise(t, 0.6, "lowpass", 2600, 0.5, 1.0, 120); tone(t, "sawtooth", 90, 35, 0.25, 0.5); },
    rocket: (t) => { noise(t, 0.5, "bandpass", 700, 1.2, 0.6, 250); tone(t, "sawtooth", 80, 50, 0.3, 0.25); },
    plasma: (t) => { tone(t, "square", 1300, 500, 0.07, 0.18); tone(t, "sine", 2200, 900, 0.05, 0.12); },
    bfg: (t) => { tone(t, "sawtooth", 120, 900, 0.7, 0.3); tone(t, "square", 60, 600, 0.7, 0.15); },
    bfgBoom: (t) => { noise(t, 1.2, "lowpass", 2500, 0.7, 1.0, 60); tone(t, "sine", 70, 25, 0.9, 0.6); [523, 784, 1047].forEach((f, i) => tone(t + i * 0.05, "triangle", f, f / 3, 0.6, 0.15)); },
    clang: (t) => { [880, 1320, 1760].forEach((f, i) => tone(t, "triangle", f, f * 0.97, 0.3 - i * 0.07, 0.25 - i * 0.05)); noise(t, 0.05, "highpass", 3000, 1, 0.3); },
    shieldUp: (t) => tone(t, "triangle", 400, 600, 0.08, 0.15),
    // a clock: tick and tock alternate (the Temple's timed gates)
    tick: (t) => { tone(t, "square", 2400, 1800, 0.025, 0.18); noise(t, 0.02, "highpass", 4000, 1, 0.2); },
    tock: (t) => { tone(t, "square", 1500, 1100, 0.03, 0.18); noise(t, 0.025, "highpass", 2500, 1, 0.2); },
    // the Temple's watchers' vault: a gong, gravel underfoot, an eye that's seen you, the alarm
    gong: (t) => { [196, 293, 415].forEach((f, i) => tone(t, "sine", f, f * 0.98, 1.6 - i * 0.3, 0.3 - i * 0.07)); noise(t, 0.12, "bandpass", 1200, 2, 0.4); },
    crunch: (t) => noise(t, 0.09, "bandpass", 2600, 1.5, 0.35, 900),
    suspect: (t) => tone(t, "triangle", 520, 780, 0.18, 0.25),
    alarm: (t) => { for (let i = 0; i < 4; i++) tone(t + i * 0.16, "square", i % 2 ? 660 : 880, null, 0.14, 0.28); },
    jump: (t) => tone(t, "square", 300, 900, 0.16, 0.2),
    honk: (t) => { tone(t, "square", 380, null, 0.28, 0.25); tone(t, "square", 480, null, 0.28, 0.2); },
    // Echo's four pads: each its own instrument as well as its own pitch, so they're told apart by ear
    echo0: (t) => { tone(t, "square", 196, null, 0.45, 0.22); tone(t, "square", 98, null, 0.45, 0.12); }, // red: a low buzz
    echo1: (t) => { tone(t, "triangle", 330, null, 0.5, 0.4); tone(t + 0.12, "triangle", 440, null, 0.38, 0.3); }, // green: two rising notes
    echo2: (t) => { tone(t, "sine", 523, null, 0.6, 0.45); tone(t, "sine", 1046, null, 0.35, 0.15); }, // blue: a bell
    echo3: (t) => { for (let i = 0; i < 3; i++) tone(t + i * 0.09, "sawtooth", 784 + i * 196, null, 0.12, 0.16); }, // yellow: a quick high trill
    levelup: (t) => { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(t + i * 0.1, "square", f, null, 0.1, 0.22)); },
    // Short, original chugging riff for a new wave.
    wave: (t) => {
      const notes = [82, 82, 165, 82, 82, 147, 82, 82, 131, 82, 123, 110];
      notes.forEach((f, i) => { tone(t + i * 0.11, "sawtooth", f, null, 0.1, 0.3); tone(t + i * 0.11, "square", f * 2, null, 0.08, 0.1); });
    },
  };

  // A quiet, endless background (a game's place: "shore" -- surf and a
  // stream), or null for none. Besides the mood, it keeps the sound output
  // busy: some outputs (Bluetooth, HDMI, power-saving sound cards) go to
  // sleep in silence and wake late, which delayed the first effect after a
  // quiet spell. Follows sfx.volume; starts once sound is unlocked.
  let ambientWant = null;
  let ambientNow = null;
  function startAmbient() {
    if (!audio || ambientWant === (ambientNow && ambientNow.kind)) return;
    if (ambientNow) {
      const old = ambientNow;
      old.master.gain.setTargetAtTime(0, audio.currentTime, 0.4);
      setTimeout(() => old.nodes.forEach((n) => { try { n.stop(); } catch (e) { /* (stopped) */ } }), 2000);
      ambientNow = null;
    }
    if (!ambientWant) return;
    const t = audio.currentTime;
    const master = audio.createGain();
    master.gain.setValueAtTime(0, t);
    master.gain.setTargetAtTime(Math.max(0.0002, sfx.volume * 0.5), t, 1.2);
    master.connect(audio.destination);
    const nodes = [];
    const layer = (type, freq, q, level, lfoHz, lfoDepth) => {
      const src = audio.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;
      const f = audio.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = audio.createGain();
      g.gain.value = level;
      src.connect(f);
      f.connect(g);
      g.connect(master);
      // (the swell: a slow wobble of its loudness)
      const lfo = audio.createOscillator();
      lfo.frequency.value = lfoHz;
      const depth = audio.createGain();
      depth.gain.value = level * lfoDepth;
      lfo.connect(depth);
      depth.connect(g.gain);
      src.start(t, Math.random());
      lfo.start(t);
      nodes.push(src, lfo);
    };
    // the surf: low, rolling in and out; the stream: a soft, higher rush
    layer("lowpass", 420, 0.6, 0.11, 0.11, 0.85);
    layer("lowpass", 900, 0.5, 0.035, 0.07, 0.6);
    layer("bandpass", 2600, 0.9, 0.022, 0.53, 0.35);
    ambientNow = { kind: ambientWant, master, nodes };
  }
  sfx.ambient = (kind) => {
    ambientWant = kind || null;
    try {
      startAmbient();
    } catch (e) {
      ambientNow = null; // (no ambience: not worth breaking a game over)
    }
  };
  // (the volume setting changed: the ambience follows)
  sfx.setVolume = (v) => {
    sfx.volume = v;
    if (audio && ambientNow) ambientNow.master.gain.setTargetAtTime(Math.max(0.0002, v * 0.5), audio.currentTime, 0.2);
  };

  sfx.play = (name) => {
    if (!audio || !EFFECTS[name] || sfx.volume <= 0) return;
    try {
      EFFECTS[name](audio.currentTime + 0.01);
    } catch (e) {
      // ignore -- a missed sound effect isn't worth breaking a game loop over
    }
  };

  // A musical note (Beat Blocks): an instrument at a pitch, `when` s from now
  // (0: right away), vel 0..1 (an accent louder). Instruments: "kick", "clap",
  // "hat" (freq: its tone, a little), "bass", "marimba", "bell".
  sfx.note = (kind, freq, when = 0, vel = 1) => {
    if (!audio || sfx.volume <= 0) return;
    const t = audio.currentTime + 0.01 + Math.max(0, when);
    const v = Math.max(0.05, Math.min(1, vel));
    try {
      switch (kind) {
        case "kick":
          tone(t, "sine", 150 * (freq / 65.41 || 1), 42, 0.28, 0.9 * v);
          noise(t, 0.02, "lowpass", 1800, 0.7, 0.25 * v);
          break;
        case "clap":
          [0, 0.012, 0.026].forEach((d) => noise(t + d, 0.05, "bandpass", 1500, 1.1, 0.4 * v));
          noise(t + 0.03, 0.16, "bandpass", 1300, 0.9, 0.35 * v, 900);
          break;
        case "hat":
          noise(t, v > 0.8 ? 0.16 : 0.055, "highpass", 7000, 0.8, 0.32 * v);
          break;
        case "bass":
          tone(t, "triangle", freq, null, 0.34, 0.55 * v);
          tone(t, "square", freq, null, 0.12, 0.07 * v);
          break;
        case "marimba":
          tone(t, "sine", freq, null, 0.36, 0.42 * v);
          tone(t, "sine", freq * 3.98, null, 0.05, 0.1 * v);
          break;
        case "bell":
          tone(t, "sine", freq, null, 0.9, 0.3 * v);
          tone(t, "sine", freq * 2.76, null, 0.45, 0.09 * v);
          tone(t, "sine", freq * 5.4, null, 0.18, 0.05 * v);
          break;
        default:
          break;
      }
    } catch (e) {
      // (a missed note isn't worth breaking a game loop over)
    }
  };

  Lynx.sfx = sfx;
  Lynx.COCO_HOME_CLASSES = COCO_HOME_CLASSES;

  // YOLOv8's 80 COCO classes, in model output order.
  Lynx.COCO_CLASSES = [
    "person", "bicycle", "car", "motorcycle", "airplane", "bus", "train", "truck", "boat", "traffic light",
    "fire hydrant", "stop sign", "parking meter", "bench", "bird", "cat", "dog", "horse", "sheep", "cow",
    "elephant", "bear", "zebra", "giraffe", "backpack", "umbrella", "handbag", "tie", "suitcase", "frisbee",
    "skis", "snowboard", "sports ball", "kite", "baseball bat", "baseball glove", "skateboard", "surfboard",
    "tennis racket", "bottle", "wine glass", "cup", "fork", "knife", "spoon", "bowl", "banana", "apple",
    "sandwich", "orange", "broccoli", "carrot", "hot dog", "pizza", "donut", "cake", "chair", "couch",
    "potted plant", "bed", "dining table", "toilet", "tv", "laptop", "mouse", "remote", "keyboard",
    "cell phone", "microwave", "oven", "toaster", "sink", "refrigerator", "book", "clock", "vase",
    "scissors", "teddy bear", "hair drier", "toothbrush",
  ];

  const EMOJI = {
    person: "\u{1F9CD}", bottle: "\u{1F37E}", cup: "☕", chair: "\u{1FA91}", couch: "\u{1F6CB}️",
    "potted plant": "\u{1FAB4}", bed: "\u{1F6CF}️", "dining table": "\u{1F37D}️", tv: "\u{1F4FA}",
    laptop: "\u{1F4BB}", mouse: "\u{1F5B1}️", remote: "\u{1F4F1}", keyboard: "⌨️",
    "cell phone": "\u{1F4F1}", book: "\u{1F4D6}", clock: "\u{1F570}️", vase: "\u{1F3FA}", scissors: "✂️",
    "teddy bear": "\u{1F9F8}", backpack: "\u{1F392}", umbrella: "☂️", handbag: "\u{1F45C}",
    "sports ball": "⚽", banana: "\u{1F34C}", apple: "\u{1F34E}", orange: "\u{1F34A}", bowl: "\u{1F963}",
    toothbrush: "\u{1FAA5}", "wine glass": "\u{1F377}", fork: "\u{1F374}", knife: "\u{1F52A}", spoon: "\u{1F944}",
    cat: "\u{1F408}", dog: "\u{1F415}",
  };
  Lynx.emojiFor = (cls) => EMOJI[cls] || "\u{1F4E6}";

  // -- the camera's tilt --------------------------------------------------------------
  // How far the camera looks down (rad) for a pose: the mount tilt
  // (calib.tiltRad, cameraTiltDeg) less the tilt servo's angle, plus the
  // chassis's lean where the camera points -- leaning nose down by leanFwd
  // (left side down by leanLeft) tips the pan axis, so the camera looks lower
  // straight ahead, higher behind, and (panned left) lower by leanLeft. The
  // lean's roll part (panned sideways) isn't drawn. The pan: the camera's
  // angle to the chassis (servoAngleDeg -- or, with the page's smooth aim,
  // its heading less pose.chassisTheta).
  Lynx.cameraDown = (calib, pose) => {
    let down = calib.tiltRad - ((pose.tiltAngleDeg || 0) * Math.PI) / 180;
    if (calib.leanFwdRad || calib.leanLeftRad) {
      let pan = ((pose.servoAngleDeg || 0) * Math.PI) / 180;
      if (typeof pose.chassisTheta === "number") pan += pose.theta - pose.chassisTheta;
      down += (calib.leanFwdRad || 0) * Math.cos(pan) + (calib.leanLeftRad || 0) * Math.sin(pan);
    }
    return down;
  };

  // The camera's place and axes in the world for a pose -- the chain the
  // mount calibration fits (camext_solver.js cameraOf): the chassis's heading
  // and lean, the pan, the tilt axis (rolled by axisRollRad), the tilt (down:
  // calib.tiltRad less the tilt servo's angle), the camera's own roll; the
  // lens offsetM ahead of the pan axis along where it looks, and lensUpM
  // above the tilt axis (heightM is the lens's height looking level). The
  // camera's real tilt and roll as the cubes last showed them
  // (Lynx.camTiltFix). With the page's
  // smooth aim the pose carries the camera's heading and pose.chassisTheta.
  // -> {C: [x, y, h] (h without a game's jump), fwd, right, down} (unit vectors)
  Lynx.cameraFrame = (calib, pose) => {
    const D2R = Math.PI / 180;
    let TH = pose.theta;
    let pan = (pose.servoAngleDeg || 0) * D2R;
    if (typeof pose.chassisTheta === "number") {
      pan += pose.theta - pose.chassisTheta;
      TH = pose.chassisTheta;
    }
    // the camera's real tilt and roll, measured from the cubes (tagblocks.js
    // fitCube, floorFit): the hobby tilt servo is 1-2 degrees off in places.
    // Kept as the camera turns (dropping it there made the floor and the
    // cubes jump up and down); the cubes then pull it to the new angles.
    const panDeg = pan / D2R;
    const tiltDeg = pose.tiltAngleDeg || 0;
    const fx = Lynx.camTiltFix;
    const fixHere = !!fx;
    const fixRad = fixHere ? fx.rad : 0;
    const fixRoll = fixHere ? fx.roll || 0 : 0; // (the floor as the cubes standing on it show it: tagblocks.js)
    const fixPan = fixHere ? fx.pan || 0 : 0; // (the cubes on the map, all seeming turned: tagblocks.js)
    pan += fixPan;
    const D = calib.tiltRad - tiltDeg * D2R - fixRad;
    const mul = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
    const Rz = (a) => [[Math.cos(a), -Math.sin(a), 0], [Math.sin(a), Math.cos(a), 0], [0, 0, 1]];
    const Rx = (a) => [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]];
    const Rdown = (a) => [[Math.cos(a), 0, Math.sin(a)], [0, 1, 0], [-Math.sin(a), 0, Math.cos(a)]]; // nose down by a
    let R = mul(Rz(TH), mul(Rdown(calib.leanFwdRad || 0), Rx(-(calib.leanLeftRad || 0))));
    R = mul(mul(mul(mul(R, Rz(pan)), Rx(calib.axisRollRad || 0)), Rdown(D)), Rx(calib.camRollRad || 0));
    const fwd = [R[0][0], R[1][0], R[2][0]];
    const up = [R[0][2], R[1][2], R[2][2]];
    let right = [-R[0][1], -R[1][1], -R[2][1]];
    let down = [-up[0], -up[1], -up[2]];
    if (fixRoll) {
      // turned about the optical axis (as tagblocks.js's cubeResiduals)
      const cr = Math.cos(fixRoll);
      const sr = Math.sin(fixRoll);
      [right, down] = [right.map((v, k) => v * cr + down[k] * sr), down.map((v, k) => v * cr - right[k] * sr)];
    }
    const off = calib.offsetM || 0;
    const u = calib.lensUpM || 0; // the lens above the tilt axis: tilting swings it on that arm
    return {
      C: [pose.x + off * fwd[0] + u * up[0], pose.y + off * fwd[1] + u * up[1], calib.heightM - u + off * fwd[2] + u * up[2]],
      fwd,
      right,
      down,
      panDeg,
      tiltDeg,
      fixRad,
      fixRoll,
      fixPan,
    };
  };
  // {rad (tilt, up), roll (about the optical axis), pan (left), panDeg, tiltDeg (the servo angles it was measured at)} or null
  Lynx.camTiltFix = null;

  // -- camera lens model ---------------------------------------------------------
  // Shared by every camera-page overlay (floor grid, axes, waypoints,
  // fireballs, AR games). The camera has a wide, strongly barrel-distorted
  // lens, calibrated per resolution (tools/calibrate.py, or the Camera
  // calibration app with an AprilGrid: app_camcal.js) into the robot's
  // /appdata/camcal document: a direction at angle theta off the optical axis
  // lands fPx * (theta + k1 theta^3 + k2 theta^5) pixels from the optical
  // center (cx, cy; the image center unless calibrated) (k1 = 0 is an
  // equidistant fisheye; a pinhole is roughly k1 = 1/3). Resolutions without
  // a calibration fall back to a pinhole with the robot's
  // cameraVerticalFovDeg setting.
  const lensModes = {}; // "640x480" -> {fPx, k1, k2?, cx?, cy?}
  let fallbackVfovRad = (65 * Math.PI) / 180;

  Lynx.lens = {
    setCalibration(camcal, vfovDeg) {
      if (camcal && camcal.version >= 2 && camcal.modes) Object.assign(lensModes, camcal.modes);
      if (Number.isFinite(vfovDeg)) fallbackVfovRad = (vfovDeg * Math.PI) / 180;
    },
    // {f, k1, k2, cx, cy} for this frame size; k1 null = plain pinhole.
    params(imgW, imgH) {
      const m = lensModes[`${imgW}x${imgH}`];
      const c = { cx: imgW / 2, cy: imgH / 2, k2: 0 };
      if (m && m.fPx > 0) return { ...c, f: m.fPx, k1: m.k1, k2: m.k2 || 0, cx: Number.isFinite(m.cx) ? m.cx : c.cx, cy: Number.isFinite(m.cy) ? m.cy : c.cy };
      return { ...c, f: imgH / 2 / Math.tan(fallbackVfovRad / 2), k1: null };
    },
    calibrated(imgW, imgH) {
      return !!lensModes[`${imgW}x${imgH}`];
    },
    // Camera-frame point (x right, y down, z forward, any unit) -> image
    // pixel coordinates, or null when it's not in front of the camera.
    // scale = local pixels per unit of x/z (for sizing things at that depth).
    project(x, y, z, imgW, imgH) {
      if (!(z > 1e-6)) return null;
      const { f, k1, k2, cx, cy } = Lynx.lens.params(imgW, imgH);
      const xn = x / z;
      const yn = y / z;
      let s = 1;
      if (k1 !== null) {
        const r = Math.hypot(xn, yn);
        if (r > 1e-9) {
          const th = Math.atan(r);
          const th2 = th * th;
          s = (th * (1 + k1 * th2 + k2 * th2 * th2)) / r;
        }
      }
      return { u: cx + f * xn * s, v: cy + f * yn * s, scale: f * s };
    },
    // Image pixel -> the direction it sees, as pinhole coordinates at z = 1
    // ([x right, y down]).
    normalize(u, v, imgW, imgH) {
      const { cx, cy } = Lynx.lens.params(imgW, imgH);
      const dx = u - cx;
      const dy = v - cy;
      const rp = Math.hypot(dx, dy);
      if (rp < 1e-9) return [0, 0];
      const rn = Math.tan(Lynx.lens.angleAt(rp, imgW, imgH));
      return [(dx / rp) * rn, (dy / rp) * rn];
    },
    // Angle off the optical axis (rad) of a point `px` pixels from the optical
    // center -- e.g. the half field of view at an image edge.
    angleAt(px, imgW, imgH) {
      const { f, k1, k2 } = Lynx.lens.params(imgW, imgH);
      const rd = Math.abs(px) / f;
      if (k1 === null) return Math.atan(rd);
      let th = rd;
      for (let i = 0; i < 20; i++) {
        const th2 = th * th;
        th -= (th * (1 + k1 * th2 + k2 * th2 * th2) - rd) / (1 + 3 * k1 * th2 + 5 * k2 * th2 * th2);
      }
      return Math.min(th, 1.5);
    },
  };
})(window.Lynx);
