import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { islandRows, paintGround, paintIsland } from "../src/art/world.ts";
import { createBeginnerBoard, createRandomBoard } from "../src/core/board.ts";

// The island's look is fixed: any speed-up of the painter must leave every
// byte of the picture as it was. These hashes were taken before the speed-up.
function digest(board: Parameters<typeof paintIsland>[0], bands?: number): string {
  let ground;
  if (bands) {
    const rows = islandRows(board, 2);
    ground = Array.from({ length: bands }, (_, i) => paintGround(board, 2, Math.floor((rows * i) / bands), Math.floor((rows * (i + 1)) / bands)));
  }
  const art = paintIsland(board, 2, ground);
  const h = createHash("sha256");
  h.update(`${art.raster.w}x${art.raster.h}@${art.x},${art.y}/${art.scale}|`);
  h.update(art.raster.data);
  return h.digest("hex").slice(0, 24);
}

describe("island painter", () => {
  it("paints the same pixels for fixed maps", () => {
    expect([digest(createBeginnerBoard()), digest(createRandomBoard(7).board), digest(createRandomBoard(12345).board)]).toEqual([
      "cf377e3f8b9d4cd4c6fed376",
      "a595a0fc177fa5b13f52ec0d",
      "65eb481994b8693bcc147b71",
    ]);
  });

  it("paints the same pixels when the ground pass is split into bands", () => {
    const board = createRandomBoard(7).board;
    expect(digest(board, 3)).toBe(digest(board));
    expect(digest(board, 5)).toBe("a595a0fc177fa5b13f52ec0d");
  });
});
