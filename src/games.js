// The arcade's cabinet list. Add a game by dropping its folder into
// public/games/<id>/ (with an index.html) and adding an entry here.
//
//   id       — folder name under public/games/, also used in the URL hash
//   title    — marquee text
//   tag      — one-line genre label
//   blurb    — two sentences, tops
//   accent   — marquee glow colours (two hex values)
//   controls — what the player needs to know before the coin drops
//   itch     — optional itch.io page for this game; adds an "itch.io ↗" link on the cabinet
//   url      — override if the game lives somewhere else (another repo, another host)
//   newTab   — true opens the game in its own browser tab instead of the cabinet screen
//   ownPage  — on phones / the home-screen app, open the game as the page itself (full screen, its own safe areas)

export const games = [
  {
    id: "voidmaw",
    title: "Voidmaw",
    tag: "arcade shooter · 1982 rules",
    blurb:
      "Something is being assembled out in the dark. Mine crystals before the drones do, stack them as homing bombs, and be holding thirteen when the Maw wakes up.",
    accent: ["#ff3b5c", "#5ef2ff"],
    controls: "keyboard · touch",
  },
  {
    id: "tracklayer",
    title: "TRACK",
    tag: "snowmobile courier · beta · coming to Steam",
    blurb:
      "Start as a courier with one snowmobile on an Arctic peninsula, end up running the trucks, the plow contracts and the drivers. Fresh powder drags and burns fuel, your own packed trail runs fast, and the snow keeps filling it back in.",
    accent: ["#ff5a1f", "#7fc8e0"],
    controls: "keyboard · gamepad",
    url: "https://defnotalemon.github.io/tracklayer/",
    ownPage: true,
  },
  {
    id: "polybius",
    title: "Polybius",
    tag: "vector tube shooter · 1981 legend",
    blurb:
      "The cabinet that never existed. Hold the rim of a wireframe tube, shoot what climbs toward you, pass the cognition tests, and try not to notice what it flashes at you.",
    accent: ["#35f0ff", "#ff3ae0"],
    controls: "keyboard · touch",
  },
  {
    id: "switchback",
    title: "Switchback",
    tag: "e-bike courier · mountain physics",
    blurb:
      "Parcels out of a canyon-floor garage to a cabin, a trail camp and the lookout on the ridge. One battery, one motor: boost gets you up the switchbacks and cooks if you lean on it. Dirt grips, gravel slides, mud swallows.",
    accent: ["#c6ff3d", "#ff7a2f"],
    controls: "keyboard · gamepad",
    url: "https://defnotalemon.github.io/switchback/",
  },
  {
    id: "grass-hills",
    title: "Grass Hills",
    tag: "meadow walk · first person",
    blurb:
      "A windy afternoon on rolling hills. Wade through waist-high grass, watch the gusts roll across the far slopes, and wander out to the trees.",
    accent: ["#b6e36a", "#7fb8ff"],
    controls: "keyboard · mouse · gamepad",
    newTab: true,
  },
  {
    id: "rimrunner",
    title: "Rimrunner",
    tag: "space sim · frontier trader",
    blurb:
      "Past the last charted lane, every world is a stranger. Fly out, land anywhere, mine it, build it, sell it, and don't speed. The patrol is watching.",
    accent: ["#ff9a3c", "#5ec8ff"],
    controls: "keyboard · mouse · gamepad · touch",
    url: "https://defnotalemon.github.io/rimrunner/",
    newTab: true,
  },
];

export const gameUrl = (g) => g.url || `./games/${g.id}/index.html`;
