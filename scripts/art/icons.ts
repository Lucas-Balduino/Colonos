/**
 * Resource icons (16x16) and the cards built from them, painted the robber's
 * way: each icon is a small volume lit from the upper left, painted four times
 * larger with smooth tones and averaged down by the piece modeler, so there is
 * no outline and nearly every pixel is its own color. Colors come from the
 * island's palette, so a card of wood looks like the forest on the board.
 */
import { P } from "../../src/art/palette.ts";
import { Sculpt, lit, shade, type Ink } from "../../src/art/sculpt.ts";
import { Raster, fbm, hash2, hex, mix, noise, type RGB } from "./raster.ts";

/** Hi-res texels per final pixel (the modeler's supersampling). */
const K = 4;

/** Paints every hi-res texel of the canvas; `x`, `y` are in final pixels. */
export type Shader = (x: number, y: number, px: number, py: number) => Ink | null;

export function layer(s: Sculpt, fn: Shader): void {
  s.blob(s.w / 2, s.h / 2, Math.hypot(s.w, s.h), (_dx, _dy, px, py) => fn((px + 0.5) / K, (py + 0.5) / K, px, py));
}

/** Toward the light, in screen space (y down): upper left and in front. */
const L = (() => {
  const v = [-0.5, -0.62, 0.6];
  const l = Math.hypot(v[0]!, v[1]!, v[2]!);
  return v.map((c) => c / l) as [number, number, number];
})();

export function lambert(nx: number, ny: number, nz: number): number {
  return Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
}

/** Light on a dome, for a point (u, v) of its unit disc. */
export function dome(u: number, v: number): number {
  return lambert(u, v, Math.sqrt(Math.max(0, 1 - u * u - v * v)));
}

/** Inside an ellipse: returns the unit-disc coordinates, or null. */
function inEllipse(x: number, y: number, cx: number, cy: number, rx: number, ry: number): [number, number] | null {
  const u = (x - cx) / rx;
  const v = (y - cy) / ry;
  return u * u + v * v <= 1 ? [u, v] : null;
}

/** Distance from a point to a segment. */
function segDist(x: number, y: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - ax - dx * t, y - ay - dy * t);
}

const SOOT = [hex("#1c1517"), hex("#2c2224"), hex("#433735"), hex("#5e504a")];
const IRON = [hex("#1d191b"), hex("#2d2829"), hex("#463e3a"), hex("#665a50"), hex("#8a7c6c")];
const BARK = [P.trunk[0]!, P.trunk[1]!, P.trunk[2]!, P.trunk[3]!, P.soil[3]!];
const BOARD = [P.soil[1]!, P.soil[2]!, P.soil[3]!, P.soil[4]!, P.soil[5]!, P.sand[3]!];

/* ---------- resources ---------- */

function wood(): Raster {
  const s = new Sculpt(16, 16, 0, 0);
  // three logs seen end on: lit bark, a pale cut face with growth rings
  const log = (cx: number, cy: number, r: number, seed: number) =>
    layer(s, (x, y, px, py) => {
      const e = inEllipse(x, y, cx, cy, r, r);
      if (!e) return null;
      const [u, v] = e;
      const d = Math.hypot(u, v);
      if (d > 0.72) return shade(BARK, dome(u, v) * 1.05 + (noise(px / 2, py / 5, seed) - 0.5) * 0.35, px, py);
      let t = 0.66 - (u + v) * 0.14 + (noise(px / 5, py / 5, seed + 1) - 0.5) * 0.14;
      const ring = (d * 3 + noise(px / 7, py / 7, seed + 2) * 0.35) % 1;
      if (ring < 0.2) t -= 0.28;
      if (d < 0.1) t -= 0.3;
      // a dry crack from the heart to the bark
      if (Math.abs(u * 0.8 - v * 0.6) < 0.05 && u > 0.1) t -= 0.35;
      return shade(P.sand, t, px, py);
    });
  log(8, 5.1, 4.1, 1);
  log(4.2, 11.4, 4.1, 2);
  log(11.8, 11.4, 4.1, 3);
  return s.finish(11);
}

function brick(): Raster {
  const s = new Sculpt(16, 16, 0, 0);
  // three fired bricks, two below and one on top: a lit top, a textured
  // front and a narrow side in shade, the same three faces the pieces show
  const brickAt = (x0: number, y0: number, seed: number) =>
    layer(s, (x, y, px, py) => {
      const grain = (noise(px / 5, py / 5, seed) - 0.5) * 0.28 + (hash2(px, py, seed) < 0.05 ? -0.3 : 0);
      const lean = (y0 + 1.6 - y) * 0.6;
      if (y >= y0 && y < y0 + 1.6 && x >= x0 + lean && x < x0 + 7 + lean) return shade(P.clay, 0.86 + grain * 0.5, px, py);
      if (y >= y0 + 1.6 && y < y0 + 5.6 && x >= x0 && x < x0 + 7) {
        let t = 0.52 + grain - (y - y0 - 1.6) * 0.04;
        if (x < x0 + 0.8) t += 0.12;
        return shade(P.clay, t, px, py);
      }
      const side = x - (x0 + 7);
      if (side >= 0 && side < 0.96 && y >= y0 + 1.6 - side * 1.6 && y < y0 + 5.6 - side * 0.4) return shade(P.clay, 0.2 + grain * 0.5, px, py);
      return null;
    });
  brickAt(4.1, 4.4, 11);
  brickAt(0.1, 10, 3);
  brickAt(8, 10, 7);
  return s.finish(12);
}

function sheep(): Raster {
  const s = new Sculpt(16, 16, 0, 0);
  for (const [lx, front] of [
    [5, false],
    [10.2, false],
    [6.6, true],
    [11.8, true],
  ] as const) {
    layer(s, (x, y, px, py) =>
      x >= lx && x < lx + 1.3 && y >= 10.5 && y < 15.2 ? shade(SOOT, front ? 0.55 : 0.25, px, py) : null,
    );
  }
  layer(s, (x, y, px, py) => {
    const u = (x - 9) / 6.2;
    const v = (y - 8.2) / 4.7;
    const lump = noise(x * 1.3, y * 1.3, 7);
    if (u * u + v * v > 1 - (lump - 0.5) * 0.35) return null;
    const d = Math.min(0.99, Math.hypot(u, v));
    const t = 0.2 + dome(u * d, v * d) * 0.95 + (lump - 0.5) * 0.45;
    return shade(P.wool, t, px, py);
  });
  // head, ear and a pale muzzle
  layer(s, (x, y, px, py) => {
    const ear = inEllipse(x, y, 4.7, 5.9, 1.3, 0.9);
    if (ear) return shade(SOOT, 0.4, px, py);
    const e = inEllipse(x, y, 3.1, 8.2, 2.3, 2.8);
    if (!e) return null;
    return shade(SOOT, 0.1 + dome(e[0], e[1]) * 1.1, px, py);
  });
  return s.finish(13);
}

function wheat(): Raster {
  const s = new Sculpt(16, 16, 0, 0);
  const tie: [number, number] = [8, 10.6];
  const heads = [-2, -1, 0, 1, 2].map((i) => {
    const a = i * 0.5;
    const len = 6.6 - Math.abs(i) * 0.5;
    return { i, x: tie[0] + Math.sin(a) * len, y: tie[1] - Math.cos(a) * len, a };
  });
  layer(s, (x, y, px, py) => {
    for (const h of heads) {
      if (segDist(x, y, tie[0], tie[1], h.x, h.y) < 0.55) return shade(P.wheat, 0.3 - h.i * 0.06, px, py);
      if (h.i % 2 === 0 && segDist(x, y, tie[0], tie[1], tie[0] + h.i * 1.7, 15.7) < 0.55) return shade(P.wheat, 0.36 - h.i * 0.08, px, py);
    }
    return null;
  });
  layer(s, (x, y, px, py) => {
    const e = inEllipse(x, y, tie[0], tie[1] + 0.3, 2.2, 1.1);
    return e ? shade(P.rust, 0.05 + dome(e[0], e[1]) * 0.8, px, py) : null;
  });
  const front = [...heads].sort((p, q) => Math.abs(p.i) - Math.abs(q.i));
  layer(s, (x, y, px, py) => {
    for (const h of front) {
      // head-local axes: along the stalk and across it
      const dx = x - h.x;
      const dy = y - h.y;
      const along = -(dx * Math.sin(h.a) - dy * Math.cos(h.a));
      const across = dx * Math.cos(h.a) + dy * Math.sin(h.a);
      const u = across / 1.1;
      const v = along / 3;
      if (u * u + v * v > 1) continue;
      const kernel = Math.cos(along * 3.4) * 0.12;
      return shade(P.wheat, 0.2 + dome(u, -v) * 1.1 + kernel - Math.abs(h.i) * 0.08, px, py);
    }
    return null;
  });
  return s.finish(14);
}

function ore(): Raster {
  const s = new Sculpt(16, 16, 0, 0);
  // faceted rocks: each facet is flat and takes the light on its own
  const rock = (cx: number, cy: number, rx: number, ry: number, seed: number, vein: number) => {
    const pts = Array.from({ length: 9 }, (_, i) => {
      const a = hash2(i, 1, seed) * Math.PI * 2;
      const r = Math.sqrt(hash2(i, 2, seed)) * 0.85;
      return [Math.cos(a) * r, Math.sin(a) * r] as const;
    });
    layer(s, (x, y, px, py) => {
      const u = (x - cx) / rx;
      const v = (y - cy) / ry;
      const ang = Math.atan2(v, u);
      const cut = 1 - 0.14 * hash2(Math.floor(((ang + Math.PI) / (Math.PI * 2)) * 7), 3, seed);
      if (u * u + v * v > cut * cut) return null;
      let best = 9;
      let next = 9;
      let f = 0;
      pts.forEach(([a, b], i) => {
        const d = Math.hypot(u - a, v - b);
        if (d < best) {
          next = best;
          best = d;
          f = i;
        } else if (d < next) next = d;
      });
      const [a, b] = pts[f]!;
      let t = 0.08 + lambert(a * 0.95, b * 0.95, Math.sqrt(Math.max(0.05, 1 - a * a - b * b))) * 0.95;
      if (next - best < 0.07) t -= 0.18; // the ridge between two facets
      t += (noise(px / 4, py / 4, seed) - 0.5) * 0.12;
      const c = shade(P.stone, t, px, py);
      // a seam of metal catching the light
      if (hash2(f, 5, seed) < vein && noise(px / 3, py / 3, seed + 4) > 0.6) return shade(P.snow, 0.3 + t * 0.6, px, py);
      return c;
    });
  };
  rock(9.4, 5.6, 4.2, 3.8, 21, 0.4);
  rock(6.2, 10.6, 5.6, 4.6, 22, 0.25);
  rock(12.4, 12, 3.4, 3, 23, 0.3);
  return s.finish(15);
}

/* ---------- development cards ---------- */

function helmet(): Raster {
  const s = new Sculpt(16, 16, 0, 0);
  // the plume curls back from the crest
  layer(s, (x, y, px, py) => {
    for (let k = 0; k < 7; k++) {
      const cx = 8 + k * 1.05;
      const cy = 2.6 - Math.sin(k / 2.2) * 1.6 + k * 0.35;
      const e = inEllipse(x, y, cx, cy, 1.5, 1.2);
      if (e) return shade(P.rust, 0.15 + dome(e[0], e[1]) * 1.05 - k * 0.03, px, py);
    }
    return null;
  });
  layer(s, (x, y, px, py) => {
    const e = inEllipse(x, y, 8, 8.8, 5.6, 6);
    if (!e || y > 14) return null;
    let t = 0.1 + dome(e[0], e[1]) * 1.05;
    if (y > 8.3 && y < 9.5 && x > 3.6 && x < 12.4) return shade(SOOT, 0.15, px, py); // eye slit
    if (x > 7.3 && x < 8.7 && y >= 9.5) t += 0.15; // nose guard
    if (y > 12.6) t -= 0.12; // brim
    return shade(P.stone, t, px, py);
  });
  return s.finish(16);
}

function lantern(): Raster {
  const s = new Sculpt(16, 16, 0, 0);
  layer(s, (x, y, px, py) => {
    // ring, cap, glass with frame, base
    if (y < 1.8) {
      const d = Math.hypot(x - 8, y - 1.2);
      return d < 1.3 && d > 0.55 ? shade(IRON, 0.5, px, py) : null;
    }
    if (y < 3.8) {
      const half = 2 + (y - 1.8) * 1.4;
      return Math.abs(x - 8) < half ? shade(IRON, 0.75 - (x - 8) / half * 0.35 - (y - 1.8) * 0.1, px, py) : null;
    }
    if (y < 12.3) {
      if (x < 4.6 || x > 11.4) return null;
      if (x < 5.6 || x > 10.4 || Math.abs(x - 8) < 0.45) return shade(IRON, x < 6 ? 0.55 : 0.25, px, py);
      const d = Math.hypot((x - 8) / 2.4, (y - 8.4) / 3.6);
      const flame = Math.hypot((x - 8) / 0.9, (y - 8.6) / 1.9) < 1;
      return lit(flame ? hex("#fff2c4") : mix(hex("#ffe08a"), hex("#e07a2c"), Math.min(1, d * 0.6)));
    }
    if (y < 14.6) {
      const half = 4.2 - (y - 12.3) * 0.5;
      return Math.abs(x - 8) < half ? shade(IRON, 0.6 - (x - 8) / half * 0.3 - (y - 12.3) * 0.12, px, py) : null;
    }
    return null;
  });
  return s.finish(17);
}

function signpost(): Raster {
  const s = new Sculpt(16, 16, 0, 0);
  layer(s, (x, y, px, py) => (x > 7 && x < 9 && y > 1.5 ? shade(BARK, x < 8 ? 0.75 : 0.35, px, py) : null));
  const sign = (x0: number, x1: number, y0: number, dir: 1 | -1, seed: number) =>
    layer(s, (x, y, px, py) => {
      if (y < y0 || y > y0 + 3) return null;
      const tip = dir === 1 ? x1 - Math.abs(y - y0 - 1.5) : x0 + Math.abs(y - y0 - 1.5);
      if (dir === 1 ? x < x0 || x > tip : x > x1 || x < tip) return null;
      let t = 0.5 + (noise(px / 9, py / 1.5, seed) - 0.5) * 0.4;
      if (y < y0 + 0.8) t += 0.3;
      if (y > y0 + 2.3) t -= 0.25;
      return shade(BOARD, t, px, py);
    });
  sign(4.4, 14.8, 2.6, 1, 31);
  sign(1.2, 11.6, 7.6, -1, 32);
  return s.finish(18);
}

function sack(): Raster {
  const s = new Sculpt(16, 16, 0, 0);
  const burlap = [P.soil[2]!, P.soil[3]!, P.soil[4]!, P.sand[1]!, P.sand[3]!];
  layer(s, (x, y, px, py) => {
    const weave = ((px >> 1) + (py >> 1)) % 2 ? 0.05 : -0.05;
    const body = inEllipse(x, y, 8, 10.6, 6, 5.1);
    if (body) return shade(burlap, 0.1 + dome(body[0], body[1]) * 1.05 + weave, px, py);
    const neck = inEllipse(x, y, 8, 5.6, 2.6, 1.6);
    if (neck) return shade(burlap, 0.15 + dome(neck[0], neck[1]) + weave, px, py);
    return null;
  });
  layer(s, (x, y, px, py) => (Math.abs(x - 8) < 2.9 && y > 5.7 && y < 6.8 ? shade(BARK, x < 8 ? 0.6 : 0.3, px, py) : null));
  layer(s, (x, y, px, py) => {
    const e = inEllipse(x, y, 8, 4, 3.2, 2.2);
    if (!e || y > 4.9) return null;
    return shade(P.wheat, 0.15 + dome(e[0], e[1]) + (noise(px / 2, py / 2, 9) - 0.5) * 0.4, px, py);
  });
  return s.finish(19);
}

function crown(): Raster {
  const s = new Sculpt(16, 16, 0, 0);
  const tips: Array<[number, number]> = [
    [3, 3.4],
    [8, 1.6],
    [13, 3.4],
  ];
  layer(s, (x, y, px, py) => {
    // the band and points share one curved surface, round like a ring
    const nx = (x - 8) / 6.8;
    const band = x > 2 && x < 14 && y >= 8 && y < 13;
    const point = y < 8 && tips.some(([tx, ty]) => Math.abs(x - tx) < ((y - ty) / (8 - ty)) * 2.4 && y > ty);
    if (!band && !point) return null;
    let t = 0.05 + lambert(nx, -0.15, Math.sqrt(Math.max(0, 1 - nx * nx))) * 1.1;
    if (band && y < 8.9) t += 0.2;
    if (band && y > 12.1) t -= 0.25;
    return shade(P.gold, t, px, py);
  });
  layer(s, (x, y, px, py) => {
    for (const [tx, ty] of tips) {
      const e = inEllipse(x, y, tx, ty - 0.2, 1, 1);
      if (e) return shade(P.gold, 0.2 + dome(e[0], e[1]), px, py);
    }
    for (const [gx, ramp] of [
      [5, P.rust],
      [8, P.water],
      [11, P.rust],
    ] as const) {
      const e = inEllipse(x, y, gx, 10.5, 1.15, 1.15);
      if (e) return shade(ramp, 0.1 + dome(e[0], e[1]) * 1.1, px, py);
    }
    return null;
  });
  return s.finish(20);
}

export const ICONS = { wood, brick, sheep, wheat, ore } as const;
export const DEV_ICONS = { knight: helmet, victory: lantern, roads: signpost, plenty: sack, monopoly: crown } as const;
export type IconName = keyof typeof ICONS;
export type DevIconName = keyof typeof DEV_ICONS;

export function icon(name: IconName | DevIconName): Raster {
  const draw = name in ICONS ? ICONS[name as IconName] : DEV_ICONS[name as DevIconName];
  return draw();
}

/* ---------- cards ---------- */

/** Parchment: close tones so the slab reads smooth, not sandy. */
const PARCH = ramp("#a88c5e", "#c4a878", "#d8c293", "#e6d4a8", "#f0e2bc");
const DUSK = ramp("#191526", "#221d34", "#2d2642", "#3a3152", "#4a4064");

function ramp(...c: string[]): RGB[] {
  return c.map(hex);
}

/** The land each resource comes from, as the board paints it. */
const SWATCH: Record<IconName | DevIconName, readonly RGB[]> = {
  knight: DUSK,
  victory: DUSK,
  roads: DUSK,
  plenty: DUSK,
  monopoly: DUSK,
  wood: [...P.forestFloor, P.pine[4]!],
  brick: P.clay.slice(0, 5),
  sheep: P.grass.slice(2),
  wheat: [P.soil[1]!, P.soil[2]!, P.stubble[0]!, P.stubble[1]!, P.stubble[2]!],
  ore: P.stone.slice(0, 5),
};

/**
 * 24x34 card: a parchment slab in a brass frame, lit from the upper left,
 * with a window sunk into it that shows the resource's land, and the icon
 * standing in the window with its own shadow.
 */
export function card(name: IconName | DevIconName): Raster {
  const W = 24;
  const H = 34;
  const s = new Sculpt(W, H, 0, 0);
  const seed = Object.keys(SWATCH).indexOf(name) * 13 + 5;
  const land = SWATCH[name];
  const win = { x0: 3, y0: 3, x1: W - 3, y1: 25 };
  layer(s, (x, y, px, py) => {
    // clipped corners, no outline: the rim is just the slab's darker side
    const cx = Math.min(x, W - x);
    const cy = Math.min(y, H - y);
    if (cx + cy < 1.6) return null;
    const edge = Math.min(cx, cy);
    if (edge < 1) {
      const lightSide = x < W / 2 && y < H / 2 ? 1 : x < 1 || y < 1 ? 0.6 : 0;
      return shade(P.gold, 0.3 + lightSide * 0.5 + (noise(px / 3, py / 3, seed) - 0.5) * 0.15, px, py);
    }
    if (x >= win.x0 && x < win.x1 && y >= win.y0 && y < win.y1) {
      let t = 0.3 + (fbm(x / 3.5, y / 3.5, seed + 1) - 0.5) * 0.9 + (1 - y / win.y1) * 0.15;
      // sunk into the slab: the frame shades its top and left inner edge
      if (x < win.x0 + 1 || y < win.y0 + 1) t -= 0.35;
      return shade(land, t, px, py);
    }
    let t = 0.8 - (y / H) * 0.2 + (noise(px / 8, py / 8, seed + 2) - 0.5) * 0.08;
    // the window's lower and right lip catches the light
    if ((y >= win.y1 && y < win.y1 + 0.75 && x >= win.x0 && x < win.x1) || (x >= win.x1 && x < win.x1 + 0.75 && y >= win.y0 && y < win.y1 + 0.75)) t += 0.22;
    if (y >= win.y0 - 0.75 && y < win.y0 && x >= win.x0 - 0.75 && x < win.x1) t -= 0.3;
    if (x >= win.x0 - 0.75 && x < win.x0 && y >= win.y0 && y < win.y1) t -= 0.3;
    // three pressed marks in the footer, like a seal
    for (const mx of [9.5, 12, 14.5]) if (Math.hypot(x - mx, y - 29.5) < 0.75) t -= 0.45;
    return shade(PARCH, t, px, py);
  });
  const r = s.finish(seed + 3);
  const glyph = icon(name);
  const ox = 4;
  const oy = 6;
  // the icon's shadow falls to the lower right, onto the land
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      if (!glyph.alpha(x, y) || glyph.alpha(x + 1, y + 1)) continue;
      const tx = ox + x + 1;
      const ty = oy + y + 1;
      if (tx < win.x1 && ty < win.y1) r.tint(tx, ty, 0.62);
    }
  }
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      if (!glyph.alpha(x, y)) continue;
      r.set(ox + x, oy + y, glyph.get(x, y)!);
    }
  }
  return r;
}

