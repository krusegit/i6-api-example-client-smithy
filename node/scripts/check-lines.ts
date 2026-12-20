// Fails if any hand-written file is longer than 300 lines. Only src/,
// scripts/, test/ and the top-level config files are scanned; generated/
// and node_modules/ are not hand-written.
//
//   node scripts/check-lines.ts   (part of `npm run lint`)
import { readdir, readFile } from "node:fs/promises";

const MAX_LINES = 300;
const ROOT = new URL("../", import.meta.url);
const DIRS = ["src", "scripts", "test"];
const TOP_LEVEL = ["package.json", "tsconfig.json", "biome.json", "README.md"];

async function handWrittenFiles(): Promise<string[]> {
  const found = [...TOP_LEVEL];
  for (const dir of DIRS) {
    const entries = await readdir(new URL(`${dir}/`, ROOT), { recursive: true });
    for (const entry of entries) {
      if (/\.(ts|json|md)$/.test(entry)) found.push(`${dir}/${entry.replaceAll("\\", "/")}`);
    }
  }
  return found.sort();
}

let tooLong = 0;
for (const file of await handWrittenFiles()) {
  const text = await readFile(new URL(file, ROOT), "utf8");
  const lines = text.split("\n").length - (text.endsWith("\n") ? 1 : 0);
  if (lines > MAX_LINES) {
    console.error(`${file}: ${lines} lines (max ${MAX_LINES})`);
    tooLong++;
  }
}
if (tooLong > 0) process.exitCode = 1;
