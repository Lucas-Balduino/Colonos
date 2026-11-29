import { useEffect, useState } from "react";
import { CanvasSource, Texture } from "pixi.js";
import type { IslandJob } from "../art/island.worker.ts";
import { islandRows, paintIsland, type GroundBand } from "../art/world.ts";
import type { Board } from "../core/types.ts";

export interface IslandTexture {
  texture: Texture;
  x: number;
  y: number;
  scale: number;
}

interface Painted {
  data: Uint8ClampedArray;
  w: number;
  h: number;
  x: number;
  y: number;
  scale: number;
}

interface Job {
  promise: Promise<IslandTexture>;
  /** 0..1, how much of the paint is done. */
  progress: number;
  listeners: Set<(p: number) => void>;
}

const SCALE = 2;
const cache = new Map<string, Job>();

function boardKey(board: Board): string {
  return Object.values(board.hexes)
    .map((h) => `${h.id}:${h.terrain}`)
    .sort()
    .join("|");
}

/** Workers for the ground pass: leave a core for the page, at most four. */
function workerCount(): number {
  const cores = typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 2 : 2;
  return Math.max(1, Math.min(4, cores - 1));
}

const spawn = () => new Worker(new URL("../art/island.worker.ts", import.meta.url), { type: "module" });

/**
 * Paints off the main thread. The slow ground pass is split into bands shared
 * by a few workers (rows are independent, so the pixels are the same as one
 * paint); one of them then adds cliff, props and grade.
 */
function paint(board: Board, onProgress: (p: number) => void): Promise<Painted> {
  if (typeof Worker === "undefined") {
    const art = paintIsland(board, SCALE);
    return Promise.resolve({ data: art.raster.data, w: art.raster.w, h: art.raster.h, x: art.x, y: art.y, scale: art.scale });
  }
  const n = workerCount();
  const rows = islandRows(board, SCALE);
  // more bands than workers: middle rows hold more land and cost more
  const parts = n === 1 ? 0 : n * 3;
  const todo = Array.from({ length: parts }, (_, i) => [Math.floor((rows * i) / parts), Math.floor((rows * (i + 1)) / parts)] as const);
  const workers = Array.from({ length: n }, spawn);
  const bands: GroundBand[] = [];
  const send = (w: Worker, job: IslandJob, transfer: Transferable[] = []) => w.postMessage(job, transfer);

  return new Promise((resolve, reject) => {
    let next = 0;
    let failed = false;
    const fail = (e: unknown) => {
      if (failed) return;
      failed = true;
      for (const w of workers) w.terminate();
      reject(e);
    };
    const feed = (w: Worker) => {
      const band = todo[next++];
      if (band) send(w, { job: "ground", board, scale: SCALE, y0: band[0], y1: band[1] });
    };
    for (const w of workers) {
      w.onerror = fail;
      w.onmessage = (event: MessageEvent<GroundBand | Painted>) => {
        if (failed) return;
        const msg = event.data;
        if ("land" in msg) {
          bands.push(msg);
          onProgress(bands.length / (parts + 1));
          if (bands.length < parts) return feed(w);
          for (const other of workers) if (other !== w) other.terminate();
          send(w, { job: "finish", board, scale: SCALE, bands }, bands.flatMap((b) => [b.data.buffer, b.land.buffer]));
          return;
        }
        w.terminate();
        onProgress(1);
        resolve(msg);
      };
    }
    if (parts === 0) send(workers[0]!, { job: "all", board, scale: SCALE });
    else for (const w of workers) feed(w);
  });
}

function toTexture(p: Painted): IslandTexture {
  const canvas = document.createElement("canvas");
  canvas.width = p.w;
  canvas.height = p.h;
  canvas.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(p.data), p.w, p.h), 0, 0);
  const source = new CanvasSource({ resource: canvas, autoGenerateMipmaps: true, scaleMode: "linear" });
  return { texture: new Texture({ source }), x: p.x, y: p.y, scale: p.scale };
}

function start(board: Board, key: string): Job {
  let job = cache.get(key);
  if (job) return job;
  const listeners = new Set<(p: number) => void>();
  const t0 = performance.now();
  const created: Job = {
    progress: 0,
    listeners,
    promise: paint(board, (p) => {
      created.progress = p;
      for (const l of listeners) l(p);
    }).then((p) => {
      performance.measure("colonos:island-paint", { start: t0 });
      const art = toTexture(p);
      // visible in DevTools' performance panel and to the device test harness
      performance.measure("colonos:island", { start: t0 });
      return art;
    }),
  };
  created.promise.catch(() => cache.delete(key));
  cache.set(key, created);
  if (cache.size > 3) cache.delete(cache.keys().next().value!);
  job = created;
  return job;
}

/** Starts painting a map before its table is shown (a waiting room, say). */
export function prepaintIsland(board: Board): void {
  start(board, boardKey(board));
}

/** The island picture for this map, painted once per layout off the main thread. */
export function useIslandArt(board: Board): { art: IslandTexture | null; progress: number } {
  const key = boardKey(board);
  const [art, setArt] = useState<{ key: string; art: IslandTexture } | null>(null);
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    let live = true;
    const job = start(board, key);
    setProgress(job.progress);
    const listen = (p: number) => {
      if (live) setProgress(p);
    };
    job.listeners.add(listen);
    job.promise.then(
      (done) => {
        if (live) setArt({ key, art: done });
      },
      () => undefined,
    );
    return () => {
      live = false;
      job.listeners.delete(listen);
    };
    // the key captures everything the picture depends on
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { art: art?.key === key ? art.art : null, progress };
}
