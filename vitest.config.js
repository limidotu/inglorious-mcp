import { defineConfig } from "vitest/config"

// bench/ holds hidden specs for other projects; the benchmark runs them itself.
export default defineConfig({
  test: { exclude: ["**/node_modules/**", "bench/**"] },
})
