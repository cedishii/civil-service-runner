import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({
  resolve: {
    alias: {
      "@app/contracts": r("./packages/contracts/src/index.ts"),
      "@app/game": r("./packages/game/src/index.ts"),
      "@app/questions": r("./packages/questions/src/index.ts"),
      "@app/learning": r("./packages/learning/src/index.ts"),
      "@app/reviewer": r("./packages/reviewer/src/index.ts"),
      "@app/content": r("./packages/content/src/index.ts"),
      "@app/content-meta": r("./packages/content/src/meta.ts"),
    },
  },
  test: { include: ["packages/*/tests/**/*.test.ts", "apps/client/tests/**/*.test.ts"], environment: "node" },
});
