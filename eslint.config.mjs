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
  ]),
  {
    rules: {
      // API payloads and Mongoose lean documents are loosely typed across this codebase.
      "@typescript-eslint/no-explicit-any": "off",
      // Data fetching and client-only values (clock, timezone date) are set inside effects by design.
      "react-hooks/set-state-in-effect": "warn",
    },
  },
]);

export default eslintConfig;
