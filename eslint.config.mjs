import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    ".netlify/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "coverage/**",
    // Local git worktrees and their build artifacts are not source files.
    ".worktrees/**",
    "**/.next/**",
    // The Python client has its own toolchain (ruff/pytest).
    "cli/**",
  ]),
]);

export default eslintConfig;
