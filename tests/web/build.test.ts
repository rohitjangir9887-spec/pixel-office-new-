import { execFileSync } from "node:child_process";
import { expect, it } from "vitest";

it("loads the Vite Rollup parser on Android x64", () => {
  const program = `
    Object.defineProperties(process, {
      platform: { value: "android" },
      arch: { value: "x64" },
    });
    const { parseAst } = require("rollup/parseAst");
    console.log(parseAst("export const result = true;").body[0].type);
  `;
  expect(execFileSync(process.execPath, ["-e", program], { encoding: "utf8" }).trim()).toBe("ExportNamedDeclaration");
});
