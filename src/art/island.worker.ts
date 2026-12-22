/// <reference lib="webworker" />
import type { Board } from "../core/types.ts";
import { paintGround, paintIsland, type GroundBand } from "./world.ts";

/**
 * Island jobs. "ground" paints a band of rows (several workers share the
 * slowest pass); "finish" adds cliff, props and grade over the bands.
 */
export type IslandJob =
  | { job: "ground"; board: Board; scale: number; y0: number; y1: number }
  | { job: "finish"; board: Board; scale: number; bands: GroundBand[] };

const post = (msg: unknown, transfer: Transferable[]) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(msg, transfer);

self.onmessage = (event: MessageEvent<IslandJob>) => {
  const m = event.data;
  if (m.job === "ground") {
    const band = paintGround(m.board, m.scale, m.y0, m.y1);
    post(band, [band.data.buffer, band.land.buffer]);
    return;
  }
  const art = paintIsland(m.board, m.scale, m.bands);
  const data = art.raster.data;
  post({ data, w: art.raster.w, h: art.raster.h, x: art.x, y: art.y, scale: art.scale }, [data.buffer]);
};
