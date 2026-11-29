import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

const root = path.dirname(fileURLToPath(import.meta.url));
// COLONOS_PORT / WS_PORT move both servers, e.g. to run two checkouts at once.
const PORT = Number(process.env.COLONOS_PORT || 43123);
const WS_PORT = Number(process.env.WS_PORT || 43124);

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(root, "./src"),
    },
  },
  server: {
    host: "0.0.0.0",
    port: PORT,
    strictPort: true,
    proxy: {
      "/ws": {
        target: `ws://127.0.0.1:${WS_PORT}`,
        ws: true,
      },
    },
  },
  preview: {
    host: "0.0.0.0",
    port: PORT,
  },
});
