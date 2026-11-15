import { resizeCanvas, fbm, noise, makeStars, reduced } from "./skykit.js";
import { lift, stepLift } from "./arcade.js";

const canvas = document.querySelector("#sky");
const mouse = { x: innerWidth / 2, y: innerHeight * 0.3 };
addEventListener(
  "pointermove",
  (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
  },
  { passive: true }
);

let w = innerWidth;
let h = innerHeight;
let ctx;
let stars = [];
let deep = []; // the second, denser field that only shows once the ground is gone
let nebulae = [];
const nebCanvas = document.createElement("canvas"); // nebulae are static: painted once per resize
const land = document.createElement("canvas"); // mountains, forest, ground, cabin: painted once per resize

const BW = 256;
const BH = 144;
const off = document.createElement("canvas");
off.width = BW;
off.height = BH;
const octx = off.getContext("2d", { willReadFrequently: true });
const pixels = octx.createImageData(BW, BH);

function n3(x, y) {
  return noise(x, y) * 0.5 + noise(x * 2.03, y * 2.03) * 0.32 + noise(x * 4.07, y * 4.07) * 0.18;
}

// Render resolution for the sky canvas. It starts a notch under the old 1.75 cap and a
// watchdog in tick() steps it down if frames stop keeping pace with the display. That is
// what cures the "moved the mouse while it loaded, now it's laggy until reload" state:
// input + page-load work made a few frames miss, the browser fell back to a slower frame
// cadence, and at full resolution the page never had enough headroom to climb back out.
const DPR_STEPS = [1.5, 1.25, 1];
let dprStep = 0;

function setup(sameSize = false) {
  ({ ctx, w, h } = resizeCanvas(canvas, DPR_STEPS[dprStep]));
  if (sameSize && stars.length) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    paintLand(); // only the backing resolution changed: keep the same stars, just repaint the land
    return;
  }
  stars = makeStars(Math.floor((w * h) / 2800), w, h);
  deep = makeStars(Math.floor((w * h) / 2600), w, h);
  for (const s of deep) s.r *= 0.7;
  nebulae = [
    { x: 0.22, y: 0.3, r: 0.42, c: "120, 80, 200" },
    { x: 0.74, y: 0.62, r: 0.5, c: "40, 140, 170" },
    { x: 0.55, y: 0.12, r: 0.3, c: "200, 90, 120" },
  ];
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  paintNebulae();
  paintLand();
}

// The aurora is painted into a 256×144 buffer, softened once at small size,
// and then scaled up. The previous version blurred it at full screen size on
// every frame with ctx.filter, which is what was eating the frame budget.
const mid = document.createElement("canvas");
mid.width = 384;
mid.height = 216;
const mctx = mid.getContext("2d");
const small = document.createElement("canvas"); // cheap soften: shrink then stretch back (replaces a per-frame ctx.filter blur)
small.width = 128;
small.height = 72;
const sctx = small.getContext("2d");
sctx.imageSmoothingQuality = "low";
mctx.imageSmoothingQuality = "low";
const aim = { x: 0.5, y: 0.3 }; // smoothed pointer, in 0..1 screen space
let auroraFrame = 0;

function paintAurora(t, fade = 1, dt = 1 / 60) {
  // ease the pointer so the curtain leans rather than snaps. Time-based (same feel as the
  // old 0.22-per-frame at 60 Hz) so an uneven frame doesn't yank the curtain sideways.
  const k = 1 - Math.exp(-dt * 6);
  aim.x += (mouse.x / w - aim.x) * k;
  aim.y += (mouse.y / h - aim.y) * k;

  if (fade <= 0.01) return;
  const time = reduced() ? 5.4 : t * 0.5; // half-speed drift
  const still = reduced();

  // the pixel pass runs every frame now that it is cheap enough to
  // while the camera is moving (lift/landing) every other pixel pass is plenty; the curtain is sliding anyway
  const moving = lift.p > 0 && lift.p < 1;
  if (still || !moving || auroraFrame++ % 2 === 0) {
    const d = pixels.data;
    d.fill(0);
    const pull = (aim.x - 0.5) * 0.28;
    const lift = (aim.y - 0.4) * 0.12; // pointer low on screen = curtain reaches lower
    const ROWS = (BH * 0.96) | 0;

    for (let x = 0; x < BW; x++) {
      const u = x / BW + pull;
      const dx = x / BW - aim.x;
      const near = Math.exp(-(dx * dx) / 0.05); // 1 under the pointer, fades over ~a third of the screen
      // slow drift: the curtain should breathe, not flap
      const shape = n3(u * 2.2 + time * 0.02, time * 0.016);
      const fold = n3(u * 4.8 - time * 0.011, 9.1 + time * 0.009);
      const flicker = still ? 0 : near * (0.5 + 0.5 * Math.sin(time * 2.5 + x * 0.12)) * 0.3;
      const peak = 0.17 + shape * 0.2 + lift;
      const spread = 0.12 + fold * 0.1 + near * 0.06;
      // a second, fainter band lower in the sky so the curtain fills more of it
      const peak2 = 0.5 + fold * 0.18 - shape * 0.1 + lift;
      const spread2 = 0.1 + shape * 0.08 + near * 0.04;
      const strength = (0.16 + shape * 0.2) * (1 + near * 0.5 + flicker * 0.8);
      const mag = Math.max(0, fold * 1.15 - 0.25 + near * 0.2);
      const shimmerT = time * (0.18 + near * 1.2);
      const colPhase = noise(u * 9.5 + near * 1, 2.7) * 6.28; // one noise call per column instead of one per pixel

      for (let y = 0; y < ROWS; y++) {
        const v = y / BH;
        const dy = (v - peak) / spread;
        const dy2 = (v - peak2) / spread2;
        let i = (Math.exp(-dy * dy) + Math.exp(-dy2 * dy2) * 0.5) * strength;
        if (i < 0.01) continue;
        const grain = 0.76 + 0.24 * Math.sin(v * 9 + colPhase + shimmerT);
        i *= grain;
        i *= Math.max(0, 1 - (v - 0.62) / 0.3);

        const r = 50 + mag * 130;
        const g = 155 + (1 - mag) * 35;
        const b = 100 + mag * 70;
        const idx = (y * BW + x) << 2;
        const glow = Math.min(1.15, i * 2.05); // capped so it stays green/magenta instead of blowing out to white
        d[idx] = Math.min(255, r * glow);
        d[idx + 1] = Math.min(255, g * glow);
        d[idx + 2] = Math.min(255, b * glow);
        d[idx + 3] = Math.min(165, i * 360);
      }
    }
    octx.putImageData(pixels, 0, 0);

    // soften once, at buffer size — cheap
    mctx.clearRect(0, 0, mid.width, mid.height);
    sctx.clearRect(0, 0, small.width, small.height);
    sctx.drawImage(off, 0, 0, small.width, small.height);
    mctx.drawImage(small, 0, 0, mid.width, mid.height);
  }

  const sink = (1 - fade) * h * 0.35; // the curtain sags as we climb past it
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  ctx.globalAlpha = 0.62 * fade;
  ctx.drawImage(mid, -w * 0.04, -h * 0.03 + sink, w * 1.08, h * 0.82);
  ctx.globalAlpha = 0.38 * fade;
  ctx.drawImage(mid, 0, sink, w, h * 0.74);
  ctx.restore();
}

function samplePeaks(peaks, t) {
  const x = Math.max(0, Math.min(1, t));
  for (let i = 0; i < peaks.length - 1; i++) {
    const a = peaks[i];
    const b = peaks[i + 1];
    if (x >= a[0] && x <= b[0]) {
      const u = (x - a[0]) / (b[0] - a[0] || 1);
      const s = u * u * (3 - 2 * u);
      return a[1] + (b[1] - a[1]) * s;
    }
  }
  return peaks[peaks.length - 1][1];
}

const FAR_PEAKS = [
  [0, 0.22], [0.07, 0.48], [0.14, 0.18], [0.2, 0.62], [0.26, 0.28],
  [0.34, 0.9], [0.4, 0.34], [0.48, 0.55], [0.56, 0.2], [0.64, 0.78],
  [0.72, 0.32], [0.8, 0.58], [0.88, 0.24], [0.95, 0.44], [1, 0.3],
];
const NEAR_PEAKS = [
  [0, 0.2], [0.1, 0.55], [0.18, 0.12], [0.28, 0.72], [0.36, 0.22],
  [0.46, 0.5], [0.55, 0.08], [0.66, 0.68], [0.74, 0.18], [0.84, 0.46],
  [0.92, 0.16], [1, 0.38],
];

function drawRange(peaks, base, scale, fill) {
  const step = 3;
  const ys = [];
  ctx.beginPath();
  ctx.moveTo(-2, h);
  for (let x = 0; x <= w + step; x += step) {
    const ht = samplePeaks(peaks, x / w);
    const jag = (noise(x * 0.035, 4.2) - 0.5) * scale * 0.05;
    const y = base - ht * scale + jag;
    ys.push(y);
    if (x === 0) ctx.lineTo(0, y);
    else ctx.lineTo(x, y);
  }
  ctx.lineTo(w + 2, h);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  return { ys, step };
}

function drawMountains() {
  const far = drawRange(FAR_PEAKS, h * 0.72, h * 0.3, "#101820");
  const near = drawRange(NEAR_PEAKS, h * 0.82, h * 0.26, "#05080e");
  return { far, near };
}

function drawGround() {
  ctx.beginPath();
  ctx.moveTo(0, h);
  const base = h * 0.84;
  ctx.lineTo(0, base + 8);
  for (let x = 0; x <= w; x += 12) {
    ctx.lineTo(x, base + Math.sin(x * 0.01) * 6 + fbm(x * 0.008, 3) * 10);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fillStyle = "#04060a";
  ctx.fill();
}

function hashTree(i) {
  const s = Math.sin(i * 12.9898) * 43758.5453;
  return s - Math.floor(s);
}

function pine(x, ground, height) {
  ctx.beginPath();
  ctx.moveTo(x, ground - height);
  ctx.lineTo(x + height * 0.32, ground);
  ctx.lineTo(x - height * 0.32, ground);
  ctx.closePath();
  ctx.fill();
}

function forestOn(range, spacing, sizeMin, sizeMax, color) {
  ctx.fillStyle = color;
  let n = 0;
  for (let x = -6; x < w + 6; x += spacing) {
    const idx = Math.min(range.ys.length - 1, Math.max(0, Math.round(x / range.step)));
    const ridge = range.ys[idx];
    for (let y = ridge + 3; y < h * 0.91; y += spacing * 0.82) {
      const jx = x + (hashTree(n) - 0.5) * spacing * 0.9;
      const jy = y + (hashTree(n + 4) - 0.5) * spacing * 0.45;
      n += 1;
      if (jy < ridge + 2) continue;
      const t = (jy - ridge) / Math.max(30, h * 0.91 - ridge);
      const ht = sizeMin + t * (sizeMax - sizeMin) * (0.65 + hashTree(n + 11) * 0.7);
      pine(jx, jy, ht);
    }
  }
}

function drawCabin() {
  const x = w * 0.7; // right of the hero copy, so the stats row never sits on top of it
  const y = h * 0.86;
  const W = 58;
  const H = 30;

  // warm timber walls — distinct from the blue-black hills behind
  ctx.fillStyle = "#4a2e1c";
  ctx.fillRect(x, y - H, W, H);
  // log courses
  ctx.strokeStyle = "rgba(0,0,0,0.28)";
  ctx.lineWidth = 1;
  for (let ly = y - H + 5; ly < y; ly += 5) {
    ctx.beginPath();
    ctx.moveTo(x, ly + 0.5);
    ctx.lineTo(x + W, ly + 0.5);
    ctx.stroke();
  }
  // roof
  ctx.fillStyle = "#2b1810";
  ctx.beginPath();
  ctx.moveTo(x - 7, y - H);
  ctx.lineTo(x + W / 2, y - H - 22);
  ctx.lineTo(x + W + 7, y - H);
  ctx.closePath();
  ctx.fill();
  // snow on the roof
  ctx.strokeStyle = "#dbe7f2";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - 5, y - H - 1);
  ctx.lineTo(x + W / 2, y - H - 21);
  ctx.lineTo(x + W + 5, y - H - 1);
  ctx.stroke();
  // chimney
  ctx.fillStyle = "#3a3f47";
  ctx.fillRect(x + W - 16, y - H - 16, 6, 12);
  // door
  ctx.fillStyle = "#1c100a";
  ctx.fillRect(x + W / 2 - 4, y - 13, 8, 13);
  // windows, lit
  ctx.fillStyle = "rgba(255, 190, 96, 0.92)";
  ctx.shadowBlur = 12;
  ctx.shadowColor = "rgba(255,180,80,0.6)";
  ctx.fillRect(x + 9, y - 21, 9, 8);
  ctx.fillRect(x + W - 18, y - 21, 9, 8);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgba(40,20,10,0.8)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 13.5, y - 21);
  ctx.lineTo(x + 13.5, y - 13);
  ctx.moveTo(x + W - 13.5, y - 21);
  ctx.lineTo(x + W - 13.5, y - 13);
  ctx.stroke();
  // a little light spilling onto the snow
  const spill = ctx.createRadialGradient(x + W / 2, y + 2, 2, x + W / 2, y + 2, 46);
  spill.addColorStop(0, "rgba(255,180,80,0.22)");
  spill.addColorStop(1, "rgba(255,180,80,0)");
  ctx.fillStyle = spill;
  ctx.fillRect(x - 30, y - 6, W + 60, 30);
}

function paintLand() {
  const dpr = Math.min(devicePixelRatio || 1, DPR_STEPS[dprStep]);
  land.width = Math.floor(w * dpr);
  land.height = Math.floor(h * dpr);
  const main = ctx;
  ctx = land.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const ranges = drawMountains();
  forestOn(ranges.far, 9, 3.5, 8, "#0a1018");
  forestOn(ranges.near, 7, 5, 13, "#02040a");
  drawGround();
  forestOn(
    { ys: ranges.near.ys.map((y) => Math.max(y, h * 0.83)), step: ranges.near.step },
    8,
    6,
    12,
    "#010309"
  );
  drawCabin();
  ctx = main;
}

function drawSky(e) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#02040c");
  g.addColorStop(0.35, mix("#071428", "#03050f", e));
  g.addColorStop(0.7, mix("#0a1a22", "#04060f", e));
  g.addColorStop(1, mix("#02060b", "#010208", e));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function mix(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * t)).join(",")})`;
}

function paintNebulae() {
  // half resolution is plenty for something this soft
  nebCanvas.width = Math.max(1, w >> 1);
  nebCanvas.height = Math.max(1, h >> 1);
  const c = nebCanvas.getContext("2d");
  c.clearRect(0, 0, nebCanvas.width, nebCanvas.height);
  for (const n of nebulae) {
    const cx = n.x * nebCanvas.width;
    const cy = n.y * nebCanvas.height;
    const r = n.r * Math.max(nebCanvas.width, nebCanvas.height);
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `rgba(${n.c}, 0.16)`);
    g.addColorStop(0.5, `rgba(${n.c}, 0.05)`);
    g.addColorStop(1, `rgba(${n.c}, 0)`);
    c.fillStyle = g;
    c.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
}

function drawNebulae(e) {
  if (e <= 0.02) return;
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  ctx.globalAlpha = e;
  ctx.drawImage(nebCanvas, 0, (1 - e) * h * 0.5, w, h);
  ctx.restore();
}

// Stars with optional vertical streaks while the camera is moving.
function drawField(list, t, driftX, driftY, alphaMul, streak, cheap = false) {
  if (alphaMul <= 0.01) return;
  ctx.fillStyle = "#eef6ff";
  ctx.strokeStyle = "#eef6ff";
  ctx.lineCap = "round";
  for (const s of list) {
    const tw = 0.55 + 0.45 * Math.sin(t * s.sp + s.tw);
    ctx.globalAlpha = s.a * tw * alphaMul;
    const x = (s.x + driftX + w) % w;
    const y = (s.y + driftY + h) % h;
    if (streak > 1.5) {
      ctx.lineWidth = s.r * 1.6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y - streak * s.r);
      ctx.stroke();
    } else if (cheap || s.r < 0.9) {
      ctx.fillRect(x - s.r, y - s.r, s.r * 2, s.r * 2);
    } else {
      ctx.beginPath();
      ctx.arc(x, y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

const easeInOut = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);

setup(); // after every const above is initialised — paintLand reads the peak tables
addEventListener("resize", () => setup());

// Frame-pace watchdog. `best` learns the display's refresh interval (8.3 ms on a 120 Hz
// panel, 16.7 ms at 60 Hz); if the recent average runs well behind it for a couple of
// seconds, drop one resolution step. Hidden tabs and the first second after load are ignored.
const pace = { best: 1000, avg: 0, n: 0, slow: 0, cool: 0, away: false, born: performance.now() };
function watch(ms, now) {
  if (ms <= 0 || ms > 250 || document.hidden) return; // tab switch / breakpoint, not a real frame
  // Only judge frames on the ground. Up in the arcade the cabinets' backdrop blur sits over a
  // live canvas, and the lift itself runs page-sized transitions. Those slow frames used to knock
  // the sky down a resolution step for good (sometimes mid-descent), which is what made the
  // lights crawl and jitter once you came back down.
  if (lift.p > 0 || lift.target > 0) {
    pace.away = true;
    return;
  }
  if (pace.away) {
    // just landed: forget the trip and let things settle before judging again
    pace.away = false;
    pace.avg = pace.best;
    pace.slow = 0;
    pace.cool = Math.max(pace.cool, 90);
    return;
  }
  if (now - pace.born < 1000) return;
  pace.best = Math.max(6, Math.min(pace.best, ms * 1.02 + 0.2));
  pace.avg = pace.n++ ? pace.avg + (ms - pace.avg) * 0.05 : ms;
  if (pace.cool > 0) return void pace.cool--;
  pace.slow = pace.avg > pace.best * 1.45 ? pace.slow + 1 : 0;
  if (pace.slow > 120 && dprStep < DPR_STEPS.length - 1 && Math.min(devicePixelRatio || 1, DPR_STEPS[dprStep]) > DPR_STEPS[dprStep + 1]) {
    dprStep++;
    setup(true);
    pace.slow = 0;
    pace.avg = pace.best;
    pace.cool = 180; // give the new size a few seconds before judging it
  }
}
document.addEventListener("visibilitychange", () => {
  pace.avg = pace.best; // don't count the gap
  last = performance.now();
});

let last = performance.now();
let lastE = 0;
function tick(now) {
  const t = now / 1000;
  watch(now - last, now);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  stepLift(dt);
  const e = easeInOut(lift.p); // 0 on the ground, 1 in the stars
  const rise = e * h; // how far the camera has climbed, in px
  const still = reduced();
  // streak from the camera's actual (eased) speed, so it grows and fades with the motion
  // instead of snapping on at full length and popping off when you land
  const eVel = dt > 0 ? (e - lastE) / dt : 0;
  lastE = e;
  const streak = still ? 0 : Math.abs(eVel) * h * 0.012;

  drawSky(e);
  drawNebulae(e);
  // near stars drop as we climb; deep field fades in behind them
  drawField(deep, t, still ? 0 : t * 0.7, rise * 0.55, e, streak * 0.6, true);
  drawField(stars, t, still ? 0 : t * 2, rise * 0.9, 1, streak);

  if (e < 0.999) {
    // eased, like the land, so the curtain glides to a stop as you land instead of halting mid-slide
    paintAurora(t, 1 - Math.min(1, e * 1.5), dt);
    ctx.drawImage(land, 0, rise * 1.35, w, h); // the land goes down faster than the sky
  }

  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

const kp = document.querySelector("#kp");
if (kp && !reduced()) {
  setInterval(() => {
    const v = (4.8 + Math.sin(Date.now() / 9000) * 0.7 + Math.random() * 0.15).toFixed(1);
    kp.textContent = v;
  }, 2200);
}
