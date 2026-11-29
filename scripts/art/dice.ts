/**
 * Dice faces (18x18, shown at 2x in the HUD): a bone block seen from the
 * front, its pillowed face lit from the upper left, a band of its lower side
 * under it like the panels, and pips sunk into the face.
 */
import { Sculpt, shade } from "../../src/art/sculpt.ts";
import { Raster, hex, noise } from "./raster.ts";
import { lambert, layer } from "./icons.ts";

const BONE = ["#5e4c3a", "#86704f", "#ac9472", "#cdb994", "#e6d7b4", "#f6eed6"].map(hex);
const HOLLOW = ["#1c1416", "#2e2220", "#4a3a30", "#6e5a46"].map(hex);

const PIPS: Record<number, Array<[number, number]>> = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};

export function die(n: number): Raster {
  const S = 18;
  const s = new Sculpt(S, S, 0, 0);
  const face = { x0: 0.5, y0: 0.5, x1: 17.5, y1: 14.8 };
  const bevel = 2.4;
  const pips = PIPS[n]!.map(([i, j]) => [9 + i * 4.3, 7.65 + j * 4] as const);
  const pr = n === 1 ? 1.7 : 1.25;
  layer(s, (x, y, px, py) => {
    // rounded block silhouette, face plus its lower side
    const r = 2.6;
    const bx = Math.max(face.x0 + r - x, 0, x - (face.x1 - r));
    const by = Math.max(face.y0 + r - y, 0, y - (S - 0.5 - r));
    if (Math.hypot(bx, by) > r) return null;
    const grain = (noise(px / 7, py / 3, 5 + n) - 0.5) * 0.08;
    if (y > face.y1) {
      // the side under the face, in its own shade, darker toward the ground
      return shade(BONE, 0.32 - (y - face.y1) * 0.06 + grain, px, py);
    }
    // pillow: the face rolls off over the last `bevel` pixels
    const ix = Math.max(face.x0 + bevel - x, 0, x - (face.x1 - bevel));
    const iy = Math.max(face.y0 + bevel - y, 0, y - (face.y1 - bevel));
    const d = Math.hypot(ix, iy);
    const k = Math.min(0.95, d / bevel);
    const sx = d ? (x < 9 ? -ix : ix) / d : 0;
    const sy = d ? (y < 7.6 ? -iy : iy) / d : 0;
    let t = 0.05 + lambert(sx * k, sy * k, Math.sqrt(1 - k * k)) * 1.12 + grain;
    for (const [cx, cy] of pips) {
      const u = (x - cx) / pr;
      const v = (y - cy) / pr;
      const q = u * u + v * v;
      if (q > 1) continue;
      // a hollow: its far wall (lower right) faces the light
      const m = Math.sqrt(q);
      const lip = lambert(-u * 0.9, -v * 0.9, Math.sqrt(Math.max(0, 1 - q * 0.81)));
      return shade(HOLLOW, 0.1 + (m > 0.55 ? lip * 0.9 : 0.1), px, py);
    }
    // the face just outside a pip is pressed, so its upper left rim darkens
    for (const [cx, cy] of pips) {
      const dx = x - cx;
      const dy = y - cy;
      const m = Math.hypot(dx, dy);
      if (m < pr + 0.55 && dx + dy < 0) t -= 0.12;
    }
    return shade(BONE, t, px, py);
  });
  return s.finish(60 + n, 0.35);
}
