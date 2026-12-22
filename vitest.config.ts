import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(root, "./src"),
    },
  },
  test: {
    // Node cannot load @pixi/react by itself: it imports a path without its extension.
    server: { deps: { inline: ["@pixi/react"] } },
    include: ["tests/**/*.test.ts"],
    environment: "node",
  },
});
