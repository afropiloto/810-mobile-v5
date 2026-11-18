import { defineConfig } from "eslint/config";
import next from "eslint-config-next";

const noFloatMoney = [
  "error",
  { selector: "CallExpression[callee.name='parseFloat']", message: "No floats in the pool engine: use bigint micro-units." },
  { selector: "CallExpression[callee.name='Number']", message: "No Number() in the pool engine: use bigint micro-units." },
  { selector: "CallExpression[callee.property.name='toFixed']", message: "No toFixed in the pool engine: use formatCoins/formatRatio." },
  { selector: "MemberExpression[object.name='Math']", message: "No Math.* in the pool engine: use bigint arithmetic." },
  { selector: "Literal[raw=/^[0-9]*\\.[0-9]/]", message: "No decimal literals in the pool engine." },
];

export default defineConfig([
  { extends: [...next] },
  {
    files: ["lib/engine/**/*.ts"],
    ignores: ["lib/engine/**/*.test.ts"],
    rules: { "no-restricted-syntax": noFloatMoney },
  },
]);
