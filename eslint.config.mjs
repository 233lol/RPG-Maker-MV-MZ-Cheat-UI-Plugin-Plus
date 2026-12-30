// ESLint flat config.
//
// TypeScript sources under cheat-engine/src are type-checked by
// `tsc -p tsconfig.json`. typescript-eslint currently refuses to load with
// TypeScript 7, so ESLint covers the JS tooling/tests/preview and the MV/MZ
// main.js bootstrap for now.
//
// RPG Maker injects a large number of globals at runtime ($gamePlayer,
// DataManager, Game_Actor, ...). Enumerating them all would be brittle and
// would fail on every new engine/plugin symbol, so `no-undef` is disabled for
// those classic scripts. Real mistakes (unused variables, duplicate keys,
// unreachable code, ...) are still reported.
import js from "@eslint/js";
import globals from "globals";

const commonRules = {
  // Catch accidental leftovers without blocking intentional placeholders
  // (prefix an unused binding with `_` to silence it).
  "no-unused-vars": [
    "error",
    {
      args: "none",
      caughtErrors: "none",
      varsIgnorePattern: "^_",
      argsIgnorePattern: "^_",
    },
  ],
};

export default [
  {
    ignores: [
      "node_modules/**",
      "mv/**",
      "mz/**",
      ".cache/**",
      "*.zip",
      "cheat-engine/www/cheat/**",
      "cheat-engine/src/libs/**",
      "cheat-engine/src/version.ts",
      "assets/**",
    ],
  },
  js.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
    },
    rules: commonRules,
  },
  {
    files: ["cheat-engine/www/_cheat_initialize/**/*.js"],
    languageOptions: {
      globals: {
        ...globals.browser,
      },
    },
    rules: {
      "no-undef": "off",
    },
  },
  {
    files: ["preview/**/*.js"],
    languageOptions: {
      globals: {
        ...globals.browser,
      },
    },
    rules: {
      "no-undef": "off",
    },
  },
  {
    files: ["tools/**/*.mjs", "*.mjs", "eslint.config.mjs"],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
  },
  {
    // Tests run inside the game page through CDP and intentionally reference
    // browser / RPG Maker globals from serialized functions.
    files: ["tests/**/*.mjs"],
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.browser,
      },
    },
    rules: {
      "no-undef": "off",
    },
  },
];
