import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { IslandJob } from "../src/art/island.worker.ts";
import { paintGround, paintIsland } from "../src/art/world.ts";
import { startPaint, workerCount } from "../src/client/island-paint.ts";
import { createRandomBoard } from "../src/core/board.ts";
import type { Board } from "../src/core/types.ts";

let made = 0;

/** Answers like the real worker, on a later tick. `mode` picks how it misbehaves. */
function fakeWorker(mode: "ok" | "silent" | "dies" | "dies-at-finish") {
  return class {
    onmessage: ((e: { data: unknown }) => void) | null = null;
    onerror: ((e: unknown) => void) | null = null;
    onmessageerror: ((e: unknown) => void) | null = null;
    dead = false;
    constructor() {
      made += 1;
    }
    terminate() {
      this.dead = true;
    }
    postMessage(m: IslandJob) {
      if (mode === "silent") return;
      setTimeout(() => {
        if (this.dead) return;
        if (mode === "dies" || (mode === "dies-at-finish" && m.job === "finish")) return this.onerror?.(new Error("boom"));
        if (m.job === "ground") return this.onmessage?.({ data: paintGround(m.board, m.scale, m.y0, m.y1) });
        const art = paintIsland(m.board, m.scale, m.bands);
        this.onmessage?.({ data: { data: art.raster.data, w: art.raster.w, h: art.raster.h, x: art.x, y: art.y, scale: art.scale } });
      });
    }
  };
}

async function expectSamePicture(board: Board) {
  const seen: number[] = [];
  const job = startPaint(board);
  job.listeners.add((p) => seen.push(p));
  const got = await job.promise;
  const want = paintIsland(board, 2);
  expect([got.w, got.h, got.x, got.y, got.scale]).toEqual([want.raster.w, want.raster.h, want.x, want.y, want.scale]);
  expect(Buffer.compare(Buffer.from(got.data), Buffer.from(want.raster.data))).toBe(0);
  expect(seen.length).toBeGreaterThan(3);
  expect(seen).toEqual([...seen].sort((a, b) => a - b));
  expect(seen.at(-1)).toBe(1);
}

describe("island paint jobs", () => {
  beforeEach(() => {
    made = 0;
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("leaves a core for the page and never asks for more than four workers", () => {
    expect([1, 2, 3, 4, 8, 12].map((n) => workerCount(n))).toEqual([1, 1, 2, 3, 4, 4]);
  });

  it.each([1, 2, 8])("paints the same picture on a device with %i cores, once per map", async (cores) => {
    vi.stubGlobal("navigator", { hardwareConcurrency: cores });
    vi.stubGlobal("Worker", fakeWorker("ok"));
    const board = createRandomBoard(100 + cores).board;
    await expectSamePicture(board);
    expect(made).toBe(workerCount(cores));
    expect(startPaint(board)).toBe(startPaint(structuredClone(board)));
    expect(made).toBe(workerCount(cores));
  });

  it("paints on the page when workers do not exist or cannot start", async () => {
    vi.stubGlobal("Worker", undefined);
    await expectSamePicture(createRandomBoard(201).board);
  });

  it.each(["dies", "dies-at-finish"] as const)("paints on the page when a worker %s", async (mode) => {
    vi.stubGlobal("Worker", fakeWorker(mode));
    await expectSamePicture(createRandomBoard(mode === "dies" ? 202 : 203).board);
  });

  it("paints on the page when the workers go silent", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("Worker", fakeWorker("silent"));
    const job = startPaint(createRandomBoard(204).board);
    await vi.advanceTimersByTimeAsync(14_000);
    expect(job.progress).toBe(0);
    await vi.advanceTimersByTimeAsync(2_000);
    expect((await job.promise).w).toBeGreaterThan(0);
  });
});
