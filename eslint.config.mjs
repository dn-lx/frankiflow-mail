// Lint rules: the standard Next.js set.
import next from "eslint-config-next/core-web-vitals";
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig([
  ...next,
  {
    // Existing code breaks these newer React rules. Warnings until it is fixed.
    files: ["**/*.{js,jsx,mjs,ts,tsx,mts,cts}"],
    rules: {
      "react-hooks/globals": "warn",
      "react-hooks/immutability": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/set-state-in-effect": "warn",
    },
  },
  globalIgnores([
    ".next/**",
    ".netlify/**",
    "out/**",
    "public/**",
    "legacy/**",
    "test-results/**",
    "next-env.d.ts",
  ]),
]);
