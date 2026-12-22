import { useEffect, useState } from "react";
import { CanvasSource, Texture } from "pixi.js";
import type { Board } from "../core/types.ts";
import { boardKey, startPaint, type Painted, type PaintJob } from "./island-paint.ts";

export interface IslandTexture {
  texture: Texture;
  x: number;
  y: number;
  scale: number;
}

const textures = new WeakMap<PaintJob, IslandTexture>();

function toTexture(job: PaintJob, p: Painted): IslandTexture {
  const known = textures.get(job);
  if (known) return known;
  const canvas = document.createElement("canvas");
  canvas.width = p.w;
  canvas.height = p.h;
  canvas.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(p.data), p.w, p.h), 0, 0);
  const source = new CanvasSource({ resource: canvas, autoGenerateMipmaps: true, scaleMode: "linear" });
  const art = { texture: new Texture({ source }), x: p.x, y: p.y, scale: p.scale };
  textures.set(job, art);
  return art;
}

/** The island picture for this map, painted once per layout off the main thread, and how far the paint is. */
export function useIslandArt(board: Board): { art: IslandTexture | null; progress: number } {
  const key = boardKey(board);
  const [art, setArt] = useState<{ key: string; art: IslandTexture } | null>(null);
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    let live = true;
    const job = startPaint(board);
    setProgress(job.progress);
    job.listeners.add(setProgress);
    job.promise.then(
      (done) => {
        if (live) setArt({ key, art: toTexture(job, done) });
      },
      () => undefined,
    );
    return () => {
      live = false;
      job.listeners.delete(setProgress);
    };
    // the key captures everything the picture depends on
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { art: art?.key === key ? art.art : null, progress };
}
