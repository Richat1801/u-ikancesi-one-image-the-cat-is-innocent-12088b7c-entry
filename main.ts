// One Image: The Cat Is Innocent
// A prim orange cat sits angelically beside a birthday cake with a
// cat-head-shaped bite missing. The pink frosting moustache across its
// whiskers and the cake's cherry balanced on its head solve the crime.
// Pure Node stdlib: SDF flat-shape renderer + hand-written PNG encoder.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const W = 960;
const H = 960;

type RGB = [number, number, number];
type Sdf = (x: number, y: number) => number;

interface Shape {
  d: Sdf;
  fill: RGB | null;
  stroke: RGB | null;
  sw: number;
  alpha: number;
  bbox: [number, number, number, number];
}

const shapes: Shape[] = [];
const INK: RGB = [58, 36, 48];

function add(
  d: Sdf,
  fill: RGB | null,
  bbox: [number, number, number, number],
  stroke: RGB | null = INK,
  sw = 8,
  alpha = 1,
): void {
  shapes.push({ d, fill, stroke, sw, alpha, bbox });
}

const clamp = (v: number, lo: number, hi: number): number =>
  v < lo ? lo : v > hi ? hi : v;

// --- SDF primitives -------------------------------------------------------

function ellipse(cx: number, cy: number, rx: number, ry: number, rot = 0): Sdf {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return (x, y) => {
    const dx = x - cx;
    const dy = y - cy;
    const px = Math.abs(dx * c + dy * s);
    const py = Math.abs(-dx * s + dy * c);
    // iq's ellipse approximation
    const k0 = Math.hypot(px / rx, py / ry);
    const k1 = Math.hypot(px / (rx * rx), py / (ry * ry));
    return k1 === 0 ? -Math.min(rx, ry) : (k0 * (k0 - 1)) / k1;
  };
}

function circle(cx: number, cy: number, r: number): Sdf {
  return (x, y) => Math.hypot(x - cx, y - cy) - r;
}

function rrect(cx: number, cy: number, hw: number, hh: number, r: number): Sdf {
  return (x, y) => {
    const qx = Math.abs(x - cx) - (hw - r);
    const qy = Math.abs(y - cy) - (hh - r);
    const ax = Math.max(qx, 0);
    const ay = Math.max(qy, 0);
    return Math.hypot(ax, ay) + Math.min(Math.max(qx, qy), 0) - r;
  };
}

function segment(x1: number, y1: number, x2: number, y2: number, r: number): Sdf {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const len2 = vx * vx + vy * vy;
  return (x, y) => {
    const t = clamp(((x - x1) * vx + (y - y1) * vy) / len2, 0, 1);
    return Math.hypot(x - (x1 + vx * t), y - (y1 + vy * t)) - r;
  };
}

function polygon(pts: [number, number][]): Sdf {
  return (x, y) => {
    let d = Infinity;
    let sign = 1;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i];
      const [xj, yj] = pts[j];
      const ex = xj - xi;
      const ey = yj - yi;
      const wx = x - xi;
      const wy = y - yi;
      const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1);
      const bx = wx - ex * t;
      const by = wy - ey * t;
      d = Math.min(d, bx * bx + by * by);
      const c1 = y >= yi;
      const c2 = y < yj;
      const c3 = ex * wy > ey * wx;
      if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) sign = -sign;
    }
    return sign * Math.sqrt(d);
  };
}

// Union / subtraction combinators for compound silhouettes.
const union = (...fs: Sdf[]): Sdf => (x, y) => Math.min(...fs.map((f) => f(x, y)));
const subtract = (a: Sdf, b: Sdf): Sdf => (x, y) => Math.max(a(x, y), -b(x, y));
const intersect = (a: Sdf, b: Sdf): Sdf => (x, y) => Math.max(a(x, y), b(x, y));

// --- Palette --------------------------------------------------------------

const WALL: RGB = [191, 232, 221];
const FLOOR: RGB = [247, 201, 139];
const RUG: RGB = [244, 114, 106];
const RUG_IN: RGB = [255, 171, 145];
const ORANGE: RGB = [247, 150, 62];
const ORANGE_D: RGB = [222, 108, 38];
const CREAM: RGB = [255, 240, 214];
const PINK: RGB = [255, 127, 165];
const PINK_L: RGB = [255, 178, 201];
const PINK_D: RGB = [240, 82, 130];
const TEAL: RGB = [32, 164, 168];
const TEAL_D: RGB = [20, 122, 130];
const GOLD: RGB = [255, 196, 64];
const RED: RGB = [224, 42, 66];
const SPONGE: RGB = [255, 226, 160];
const WHITE: RGB = [255, 255, 255];
const BROWN: RGB = [110, 66, 44];

// --- Scene ----------------------------------------------------------------

// Wall, floor, rug.
add((x, y) => y - 700, WALL, [0, 0, W, 702], null);
add((x, y) => 700 - y, FLOOR, [0, 698, W, H], null);
add(segment(0, 700, W, 700, 4), INK, [0, 692, W, 708], null);
// Wall dots, kept faint so the gag owns the frame.
for (const [dx, dy] of [
  [90, 110], [850, 90], [770, 200], [120, 300], [880, 330], [60, 500],
] as [number, number][]) {
  add(circle(dx, dy, 16), [255, 255, 255], [dx - 18, dy - 18, dx + 18, dy + 18], null, 0, 0.35);
}
// Rug under both suspects.
add(ellipse(490, 862, 440, 88), RUG, [40, 764, 940, 960], INK, 7);
add(ellipse(490, 862, 360, 64), RUG_IN, [120, 788, 860, 936], null);
// Soft shadows.
add(ellipse(360, 884, 215, 34), BROWN, [135, 842, 585, 926], null, 0, 0.22);
add(ellipse(705, 884, 205, 30), BROWN, [490, 846, 920, 922], null, 0, 0.22);

// --- The cake (right): big, pink, incriminating ---------------------------

const cakeX = 705;
// Stand.
add(rrect(cakeX, 838, 26, 34, 10), TEAL_D, [cakeX - 36, 796, cakeX + 36, 880]);
add(ellipse(cakeX, 876, 105, 22), TEAL, [cakeX - 115, 846, cakeX + 115, 906]);
add(ellipse(cakeX, 796, 222, 40), WHITE, [cakeX - 232, 748, cakeX + 232, 844]);
// Cake body with a cat-head bite taken out of its top-left corner.
const biteHead = union(
  circle(592, 612, 74),
  polygon([[538, 582], [548, 500], [596, 554]]),
  polygon([[612, 554], [660, 500], [664, 584]]),
);
const cakeBody = subtract(rrect(cakeX, 662, 168, 132, 26), biteHead);
add(cakeBody, PINK, [cakeX - 180, 520, cakeX + 180, 802]);
// Cream layer band, clipped by the same bite.
const band = subtract(rrect(cakeX, 676, 168, 26, 12), biteHead);
add(band, CREAM, [cakeX - 180, 642, cakeX + 180, 710], null);
// Frosting top with drips, also bitten.
const drips: Sdf[] = [ellipse(cakeX, 538, 170, 50)];
for (const [dx, r] of [[560, 30], [640, 40], [720, 34], [800, 42], [858, 28]] as [number, number][]) {
  drips.push(circle(dx, 566, r));
}
add(subtract(union(...drips), biteHead), PINK_L, [cakeX - 182, 478, cakeX + 182, 616]);
// The bite interior: pale sponge in a perfect cat-head silhouette.
const cakeSilhouette = union(rrect(cakeX, 662, 168, 132, 26), ellipse(cakeX, 538, 170, 50));
add(intersect(biteHead, cakeSilhouette), SPONGE, [508, 490, 676, 696], INK, 8);
// Inner shadow crescent so the bite reads as a hollow, not a sticker.
add(intersect(ellipse(572, 586, 62, 58), biteHead), [232, 182, 104], [500, 518, 644, 654], null, 0, 0.45);
// Sponge crumbs inside the bite.
for (const [dx, dy, r] of [[578, 622, 9], [622, 648, 8], [596, 578, 7], [634, 606, 7], [584, 660, 7]] as [number, number, number][]) {
  add(circle(dx, dy, r), [232, 182, 104], [dx - r - 2, dy - r - 2, dx + r + 2, dy + r + 2], null);
}
for (const [dx, dy, r] of [[560, 786, 10], [596, 800, 8], [632, 788, 7]] as [number, number, number][]) {
  add(circle(dx, dy, r), SPONGE, [dx - r - 3, dy - r - 3, dx + r + 3, dy + r + 3]);
}
// Sprinkles on the surviving frosting.
const sprinkleCols: RGB[] = [TEAL, GOLD, WHITE, RED, [126, 92, 214]];
const sprinkles: [number, number, number][] = [
  [700, 520, 0.5], [760, 545, -0.4], [820, 520, 0.9], [735, 600, 0.2],
  [805, 615, -0.7], [735, 655, 0.7], [845, 660, 0.3], [700, 725, -0.5],
  [790, 740, 0.6], [600, 762, 0.1],
];
sprinkles.forEach(([sx, sy, a], i) => {
  const ex = Math.cos(a) * 15;
  const ey = Math.sin(a) * 15;
  add(segment(sx - ex, sy - ey, sx + ex, sy + ey, 6), sprinkleCols[i % sprinkleCols.length],
    [sx - 24, sy - 24, sx + 24, sy + 24], null);
});
// Two candles, still lit: the party has not even started.
for (const [cx, cy] of [[772, 452], [838, 472]] as [number, number][]) {
  add(rrect(cx, cy + 38, 15, 44, 7), WHITE, [cx - 23, cy - 14, cx + 23, cy + 90]);
  add(segment(cx - 13, cy + 16, cx + 13, cy + 34, 7), TEAL, [cx - 22, cy + 4, cx + 22, cy + 46], null);
  add(segment(cx - 13, cy + 48, cx + 13, cy + 66, 7), TEAL, [cx - 22, cy + 36, cx + 22, cy + 78], null);
  add(ellipse(cx, cy - 26, 15, 27), GOLD, [cx - 23, cy - 60, cx + 23, cy + 8]);
  add(ellipse(cx, cy - 18, 7, 14), [255, 240, 180], [cx - 9, cy - 34, cx + 9, cy], null);
}
// Empty frosting dollop where the cherry used to sit.
add(union(circle(700, 502, 24), circle(700, 486, 15)), WHITE, [668, 464, 732, 534]);

// --- The cat (left): an angel, allegedly ----------------------------------

// Tail curling around the front, tip dipped in pink frosting.
const tailPts: [number, number][] = [
  [520, 760], [575, 815], [560, 870], [480, 892], [405, 888],
];
for (let i = 0; i < tailPts.length - 1; i++) {
  const [x1, y1] = tailPts[i];
  const [x2, y2] = tailPts[i + 1];
  add(segment(x1, y1, x2, y2, 34), ORANGE,
    [Math.min(x1, x2) - 44, Math.min(y1, y2) - 44, Math.max(x1, x2) + 44, Math.max(y1, y2) + 44]);
}
add(segment(520, 800, 552, 848, 35), ORANGE_D, [478, 758, 594, 890], null, 0, 0.55);
add(circle(408, 887, 36), PINK, [364, 843, 452, 931]);
add(circle(382, 868, 16), PINK_L, [362, 848, 402, 888], null);

// Haunches first, so the body overlaps their tops.
add(ellipse(222, 822, 74, 68), ORANGE, [138, 744, 306, 900]);
add(ellipse(488, 822, 74, 68), ORANGE, [404, 744, 572, 900]);
// Body: a prim pear, sitting up straight.
add(ellipse(355, 705, 192, 205), ORANGE, [153, 490, 557, 920]);
add(ellipse(355, 762, 100, 122), CREAM, [245, 630, 465, 894], null);
// Front legs pressed neatly together, paws side by side.
add(segment(322, 716, 316, 852, 30), ORANGE, [280, 676, 362, 892]);
add(segment(388, 716, 394, 852, 30), ORANGE, [348, 676, 434, 892]);
add(ellipse(310, 866, 46, 30), CREAM, [256, 828, 364, 904]);
add(ellipse(402, 866, 46, 30), CREAM, [348, 828, 456, 904]);
add(segment(310, 848, 310, 876, 4), INK, [300, 840, 320, 884], null);
add(segment(402, 848, 402, 876, 4), INK, [392, 840, 412, 884], null);
// Body stripes.
for (const [x1, y1, x2, y2] of [
  [196, 640, 244, 656], [192, 700, 240, 712], [514, 640, 466, 656], [518, 700, 470, 712],
] as [number, number, number, number][]) {
  add(segment(x1, y1, x2, y2, 11), ORANGE_D,
    [Math.min(x1, x2) - 14, Math.min(y1, y2) - 14, Math.max(x1, x2) + 14, Math.max(y1, y2) + 14], null);
}

// Ears.
add(polygon([[228, 300], [252, 128], [372, 232]]), ORANGE, [218, 118, 382, 310]);
add(polygon([[482, 300], [458, 128], [338, 232]]), ORANGE, [328, 118, 492, 310]);
add(polygon([[262, 272], [276, 178], [336, 240]]), PINK_L, [254, 170, 344, 280], null);
add(polygon([[448, 272], [434, 178], [374, 240]]), PINK_L, [366, 170, 456, 280], null);

// Head: huge, round, blameless.
add(ellipse(355, 382, 188, 168), ORANGE, [157, 204, 553, 560]);
// Cream muzzle.
add(ellipse(355, 466, 112, 76), CREAM, [233, 380, 477, 552], null);
// Forehead stripes.
for (const [x1, y1, x2, y2] of [
  [355, 238, 355, 288], [300, 248, 308, 296], [410, 248, 402, 296],
] as [number, number, number, number][]) {
  add(segment(x1, y1, x2, y2, 10), ORANGE_D,
    [Math.min(x1, x2) - 13, Math.min(y1, y2) - 13, Math.max(x1, x2) + 13, Math.max(y1, y2) + 13], null);
}
// Cheek stripes.
for (const [x1, y1, x2, y2] of [
  [196, 408, 246, 420], [514, 408, 464, 420],
] as [number, number, number, number][]) {
  add(segment(x1, y1, x2, y2, 9), ORANGE_D,
    [Math.min(x1, x2) - 12, Math.min(y1, y2) - 12, Math.max(x1, x2) + 12, Math.max(y1, y2) + 12], null);
}

// Wide innocent eyes, gazing up and away from the cake.
for (const ex of [288, 422]) {
  add(ellipse(ex, 382, 44, 56), WHITE, [ex - 54, 316, ex + 54, 448]);
  add(circle(ex - 13, 362, 21), INK, [ex - 42, 333, ex + 16, 391], null);
  add(circle(ex - 20, 352, 8), WHITE, [ex - 30, 342, ex - 10, 362], null);
  add(circle(ex - 4, 372, 4), WHITE, [ex - 10, 366, ex + 2, 378], null);
}
// Raised, saintly eyebrows.
add(segment(248, 298, 292, 286, 6), INK, [240, 278, 300, 306], null);
add(segment(292, 286, 334, 294, 6), INK, [284, 278, 342, 302], null);
add(segment(376, 294, 418, 286, 6), INK, [368, 278, 426, 302], null);
add(segment(418, 286, 462, 298, 6), INK, [410, 278, 470, 306], null);

// Nose and tiny prim mouth.
add(polygon([[334, 438], [376, 438], [355, 462]]), PINK_D, [326, 430, 384, 470]);
add(segment(355, 462, 355, 476, 5), INK, [345, 454, 365, 484], null);
add(segment(355, 476, 332, 490, 5), INK, [324, 468, 363, 498], null);
add(segment(355, 476, 378, 490, 5), INK, [347, 468, 386, 498], null);

// THE clue: a thick pink frosting moustache across the muzzle.
const moustache = union(
  ellipse(284, 486, 82, 32, 0.30),
  ellipse(426, 486, 82, 32, -0.30),
  ellipse(252, 516, 26, 34, 0.25),
  ellipse(458, 516, 26, 34, -0.25),
  ellipse(316, 524, 20, 30, 0.1),
  ellipse(394, 524, 20, 30, -0.1),
  ellipse(355, 492, 52, 30),
);
add(moustache, PINK, [188, 430, 522, 562]);
add(ellipse(292, 474, 30, 11, 0.3), PINK_L, [254, 452, 330, 496], null, 0, 0.8);
add(ellipse(418, 474, 30, 11, -0.3), PINK_L, [380, 452, 456, 496], null, 0, 0.8);
// A frosting drip hanging off one whisker.
add(segment(478, 470, 512, 452, 9), PINK, [462, 436, 528, 486], null);
add(circle(518, 468, 15), PINK, [495, 445, 541, 491]);

// Whiskers, drawn over the frosting.
for (const [x1, y1, x2, y2] of [
  [262, 452, 150, 428], [258, 478, 148, 484], [266, 502, 168, 538],
  [448, 452, 560, 428], [452, 478, 562, 484], [444, 502, 542, 538],
] as [number, number, number, number][]) {
  add(segment(x1, y1, x2, y2, 4), INK,
    [Math.min(x1, x2) - 8, Math.min(y1, y2) - 8, Math.max(x1, x2) + 8, Math.max(y1, y2) + 8], null);
}

// Halo, tilted just a little.
add(ellipse(355, 128, 128, 30, -0.07), null, [205, 78, 505, 178], GOLD, 17);
// Sparkles around the halo.
for (const [sx, sy, r] of [[196, 96, 20], [522, 84, 16], [492, 168, 13]] as [number, number, number][]) {
  const star = union(
    polygon([[sx, sy - r], [sx + r * 0.28, sy - r * 0.28], [sx + r, sy], [sx + r * 0.28, sy + r * 0.28],
      [sx, sy + r], [sx - r * 0.28, sy + r * 0.28], [sx - r, sy], [sx - r * 0.28, sy - r * 0.28]]),
  );
  add(star, GOLD, [sx - r - 4, sy - r - 4, sx + r + 4, sy + r + 4], null);
}

// The cake's cherry, balanced on the cat's head.
add(segment(462, 196, 512, 128, 6), BROWN, [450, 116, 524, 208], null);
add(circle(458, 232, 44), RED, [406, 180, 510, 284]);
add(ellipse(440, 214, 15, 10, -0.6), WHITE, [418, 196, 462, 232], null, 0, 0.85);

// Bowtie: dressed for a party it definitely did not raid.
add(polygon([[355, 572], [272, 532], [272, 612]]), TEAL, [262, 522, 365, 622]);
add(polygon([[355, 572], [438, 532], [438, 612]]), TEAL, [345, 522, 448, 622]);
add(circle(355, 572, 24), TEAL_D, [323, 540, 387, 604]);

// Pink pawprints trailing from the cake stand to the cat.
function pawprint(cx: number, cy: number, rot: number, s: number): void {
  const c = Math.cos(rot);
  const sn = Math.sin(rot);
  const at = (lx: number, ly: number): [number, number] =>
    [cx + (lx * c - ly * sn) * s, cy + (lx * sn + ly * c) * s];
  const [px, py] = at(0, 8);
  add(ellipse(px, py, 20 * s, 16 * s, rot), PINK_D,
    [px - 26 * s, py - 26 * s, px + 26 * s, py + 26 * s], null, 0, 0.9);
  for (const [lx, ly] of [[-22, -12], [-8, -20], [8, -20], [22, -12]] as [number, number][]) {
    const [tx, ty] = at(lx, ly);
    add(ellipse(tx, ty, 8 * s, 11 * s, rot), PINK_D,
      [tx - 13 * s, ty - 13 * s, tx + 13 * s, ty + 13 * s], null, 0, 0.9);
  }
}
pawprint(668, 920, -0.5, 0.95);
pawprint(578, 908, -0.9, 0.9);

// --- Rasterise ------------------------------------------------------------

const pixels = new Float32Array(W * H * 3);
for (const shape of shapes) {
  const [bx0, by0, bx1, by1] = shape.bbox;
  const x0 = Math.max(0, Math.floor(bx0));
  const y0 = Math.max(0, Math.floor(by0));
  const x1 = Math.min(W - 1, Math.ceil(bx1));
  const y1 = Math.min(H - 1, Math.ceil(by1));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = shape.d(x + 0.5, y + 0.5);
      const idx = (y * W + x) * 3;
      if (shape.fill) {
        const cov = clamp(0.5 - d, 0, 1) * shape.alpha;
        if (cov > 0) {
          pixels[idx] += (shape.fill[0] - pixels[idx]) * cov;
          pixels[idx + 1] += (shape.fill[1] - pixels[idx + 1]) * cov;
          pixels[idx + 2] += (shape.fill[2] - pixels[idx + 2]) * cov;
        }
      }
      if (shape.stroke && shape.sw > 0) {
        const cov = clamp(0.5 - (Math.abs(d) - shape.sw / 2), 0, 1) * shape.alpha;
        if (cov > 0) {
          pixels[idx] += (shape.stroke[0] - pixels[idx]) * cov;
          pixels[idx + 1] += (shape.stroke[1] - pixels[idx + 1]) * cov;
          pixels[idx + 2] += (shape.stroke[2] - pixels[idx + 2]) * cov;
        }
      }
    }
  }
}

// --- PNG encoder (zlib + CRC32, filter-none rows) -------------------------

const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

const raw = Buffer.alloc(H * (1 + W * 3));
for (let y = 0; y < H; y++) {
  const rowStart = y * (1 + W * 3);
  raw[rowStart] = 0;
  for (let x = 0; x < W; x++) {
    const src = (y * W + x) * 3;
    const dst = rowStart + 1 + x * 3;
    raw[dst] = Math.round(clamp(pixels[src], 0, 255));
    raw[dst + 1] = Math.round(clamp(pixels[src + 1], 0, 255));
    raw[dst + 2] = Math.round(clamp(pixels[src + 2], 0, 255));
  }
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 2; // colour type RGB
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);

const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "entry.png"), png);
console.log(`wrote ${join(outDir, "entry.png")} (${png.length} bytes, ${W}x${H})`);
