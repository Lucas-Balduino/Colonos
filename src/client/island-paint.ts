/**
 * Island paint jobs, one per map layout, off the main thread. No Pixi here: the
 * lobby starts the likely map early, before the table's chunk is needed.
 */
import type { IslandJob } from "../art/island.worker.ts";
import { islandRows, paintGround, paintIsland, type GroundBand } from "../art/world.ts";
import type { Board } from "../core/types.ts";

export interface Painted {
  data: Uint8ClampedArray;
  w: number;
  h: number;
  x: number;
  y: number;
  scale: number;
}

export interface PaintJob {
  promise: Promise<Painted>;
  /** 0..1, how much of the paint is done. */
  progress: number;
  listeners: Set<(p: number) => void>;
}

const SCALE = 2;
/** With no word from any worker for this long, the page paints by itself. */
const STALL_MS = 15_000;
const jobs = new Map<string, PaintJob>();

export function boardKey(board: Board): string {
  return Object.values(board.hexes)
    .map((h) => `${h.id}:${h.terrain}`)
    .sort()
    .join("|");
}

/** Workers for the ground pass: leave a core for the page, at most four. */
export function workerCount(cores = navigator.hardwareConcurrency || 2): number {
  return Math.max(1, Math.min(4, cores - 1));
}

/** Row ranges for the ground pass. Middle rows hold more land, so bands outnumber workers. */
function splitRows(board: Board, parts: number): Array<readonly [number, number]> {
  const rows = islandRows(board, SCALE);
  return Array.from({ length: parts }, (_, i) => [Math.floor((rows * i) / parts), Math.floor((rows * (i + 1)) / parts)] as const);
}

/** Last resort: paints on the page itself, a band at a time so the progress bar still moves. */
async function paintHere(board: Board, onProgress: (p: number) => void): Promise<Painted> {
  const todo = splitRows(board, 24);
  const bands: GroundBand[] = [];
  for (const [y0, y1] of todo) {
    bands.push(paintGround(board, SCALE, y0, y1));
    onProgress(bands.length / (todo.length + 1));
    await new Promise((r) => setTimeout(r));
  }
  const art = paintIsland(board, SCALE, bands);
  return { data: art.raster.data, w: art.raster.w, h: art.raster.h, x: art.x, y: art.y, scale: art.scale };
}

/**
 * The slow ground pass is split into bands shared by a few workers (rows are
 * independent, so the pixels match a single paint); the last one to finish
 * then adds cliff, props and grade.
 */
function paintInWorkers(board: Board, onProgress: (p: number) => void): Promise<Painted> {
  return new Promise((resolve, reject) => {
    const workers: Worker[] = [];
    const bands: GroundBand[] = [];
    let settled = false;
    let stall: ReturnType<typeof setTimeout> | undefined;
    const settle = (end: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(stall);
      for (const w of workers) w.terminate();
      end();
    };
    const fail = (why: unknown) => settle(() => reject(why));
    const heard = () => {
      clearTimeout(stall);
      stall = setTimeout(() => fail(new Error("island workers stalled")), STALL_MS);
    };
    const send = (w: Worker, job: IslandJob, transfer: Transferable[] = []) => w.postMessage(job, transfer);

    try {
      const count = workerCount();
      const todo = splitRows(board, Math.max(6, count * 3));
      let next = 0;
      const feed = (w: Worker) => {
        const band = todo[next++];
        if (band) send(w, { job: "ground", board, scale: SCALE, y0: band[0], y1: band[1] });
      };
      for (let i = 0; i < count; i++) {
        const w = new Worker(new URL("../art/island.worker.ts", import.meta.url), { type: "module" });
        workers.push(w);
        w.onerror = fail;
        w.onmessageerror = fail;
        w.onmessage = (event: MessageEvent<GroundBand | Painted>) => {
          if (settled) return;
          heard();
          const msg = event.data;
          if (!("land" in msg)) return settle(() => resolve(msg));
          bands.push(msg);
          onProgress(bands.length / (todo.length + 1));
          if (bands.length < todo.length) return feed(w);
          send(w, { job: "finish", board, scale: SCALE, bands }, bands.flatMap((b) => [b.data.buffer, b.land.buffer]));
        };
      }
      heard();
      for (const w of workers) feed(w);
    } catch (why) {
      fail(why);
    }
  });
}

/** The paint job for this map: the running or finished one, or a new one. */
export function startPaint(board: Board): PaintJob {
  const key = boardKey(board);
  const known = jobs.get(key);
  if (known) return known;
  const start = performance.now();
  const onProgress = (p: number) => {
    // a paint that starts over on the page never moves the bar back
    job.progress = Math.max(job.progress, p);
    for (const l of job.listeners) l(job.progress);
  };
  const job: PaintJob = { progress: 0, listeners: new Set(), promise: undefined as never };
  job.promise = paintInWorkers(board, onProgress)
    .catch((why: unknown) => {
      console.warn("Island workers failed, painting on the page.", why);
      return paintHere(board, onProgress);
    })
    .then((painted) => {
      onProgress(1);
      // shows up in DevTools' performance panel when measuring on a phone
      performance.measure("colonos:island", { start });
      return painted;
    });
  job.promise.catch(() => jobs.delete(key));
  jobs.set(key, job);
  if (jobs.size > 3) jobs.delete(jobs.keys().next().value!);
  return job;
}
