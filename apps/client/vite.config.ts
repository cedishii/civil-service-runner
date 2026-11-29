import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({
  plugins: [react()],
  base: "./",
  resolve: {
    alias: {
      "@app/contracts": r("../../packages/contracts/src/index.ts"),
      "@app/game": r("../../packages/game/src/index.ts"),
      "@app/questions": r("../../packages/questions/src/index.ts"),
      "@app/learning": r("../../packages/learning/src/index.ts"),
      "@app/reviewer": r("../../packages/reviewer/src/index.ts"),
      "@app/content-meta": r("../../packages/content/src/meta.ts"),
      "@app/content": r("../../packages/content/src/index.ts"),
    },
  },
  build: { outDir: "dist", target: "es2022", chunkSizeWarningLimit: 2500 },
  worker: { format: "es" },
});
