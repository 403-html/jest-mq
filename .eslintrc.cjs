module.exports = {
  root: true,
  // Comments such as eslint-disable have no effect.
  noInlineConfig: true,
  reportUnusedDisableDirectives: true,
  env: {
    node: true,
    jest: true,
    es2022: true,
  },
  parser: "@typescript-eslint/parser",
  plugins: ["@typescript-eslint"],
  extends: ["eslint:recommended", "plugin:@typescript-eslint/recommended"],
  parserOptions: {
    ecmaVersion: "latest",
    sourceType: "module",
    project: "./tsconfig.test.json",
    tsconfigRootDir: __dirname,
  },
  ignorePatterns: ["dist", "node_modules"],
  rules: {
    "@typescript-eslint/no-namespace": "off",
    "no-unused-vars": "off",
    "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
    "@typescript-eslint/no-floating-promises": "error",
    // A single capital letter is allowed for type parameters, for example T.
    "id-length": [
      "error",
      { min: 2, properties: "never", exceptionPatterns: ["^[A-Z]$"] },
    ],
    complexity: ["error", 8],
    "max-depth": ["error", 3],
    "max-params": ["error", 4],
    "max-nested-callbacks": ["error", 4],
    "max-lines": ["error", { max: 300, skipBlankLines: true, skipComments: true }],
    "max-lines-per-function": [
      "error",
      { max: 50, skipBlankLines: true, skipComments: true },
    ],
  },
  overrides: [
    {
      // A describe block is one long function.
      files: ["src/__tests__/**", "src/__vitest__/**"],
      rules: { "max-lines": "off", "max-lines-per-function": "off" },
    },
  ],
};
