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
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Verbatim copy of MapLibre's minified worker (Lane B request 01:10).
    "public/maplibre/**",
    // Agent worktrees and local agent state (Lane B request R-B-6).
    ".claude/**",
  ]),
]);

export default eslintConfig;
