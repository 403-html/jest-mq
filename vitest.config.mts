import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { include: ["src/__vitest__/**/*.spec.mts"] },
});
