import js from "@eslint/js";
import globals from "globals";

// Correctness checks only: the compact existing style is deliberately not enforced.
// Browser files share globals across plain <script> tags and tests run page code
// through Playwright, so cross-file names and unused declarations are not checked.
const relaxed = {
  "no-undef": "off",
  "no-unused-vars": "off",
  "no-empty": "off",
  "no-redeclare": "off",
};

export default [
  { ignores: ["node_modules/**", "docs/**"] },
  js.configs.recommended,
  // Style-level rules of the recommended set that flag deliberate patterns (retry loops, rewrapped errors).
  { rules: { "no-useless-assignment": "off", "preserve-caught-error": "off", "no-constant-condition": "off" } },
  {
    files: ["admin/**/*.js", "site/**/*.js"],
    languageOptions: { sourceType: "script", globals: { ...globals.browser } },
    rules: relaxed,
  },
  {
    files: ["scripts/**/*.mjs"],
    languageOptions: { sourceType: "module", globals: { ...globals.node, ...globals.browser } },
    rules: { "no-undef": "off", "no-unused-vars": "off", "no-empty": "off" },
  },
  {
    files: ["scripts/**/*.cjs"],
    languageOptions: { sourceType: "commonjs", globals: { ...globals.node, ...globals.browser } },
    rules: { "no-undef": "off", "no-unused-vars": "off", "no-empty": "off" },
  },
];
