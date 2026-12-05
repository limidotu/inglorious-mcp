import js from "@eslint/js"
import { defineConfig, globalIgnores } from "eslint/config"
import simpleImportSortPlugin from "eslint-plugin-simple-import-sort"
import globals from "globals"

export default defineConfig([
  globalIgnores([
    "data",
    "dist",
    "scripts/corpus/fixtures",
    "bench/tasks",
    "bench/results",
  ]),
  {
    files: ["**/*.{js,mjs,cjs}"],
    extends: ["js/recommended"],
    plugins: { js },
    languageOptions: { globals: globals.node },
  },
  {
    rules: {
      "no-console": ["error", { allow: ["warn", "error"] }],
      "no-magic-numbers": "warn",
      "no-unused-vars": "warn",
    },
  },
  {
    plugins: { "simple-import-sort": simpleImportSortPlugin },
    rules: {
      "simple-import-sort/imports": "warn",
      "simple-import-sort/exports": "warn",
    },
  },
  {
    files: ["**/*.{test,spec}.{js,mjs,cjs}", "**/test/**", "bench/**"],
    rules: { "no-magic-numbers": "off" },
  },
  {
    files: ["bench/**"],
    rules: { "no-console": "off" },
  },
])
