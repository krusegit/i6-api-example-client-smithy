// Regenerates the TypeScript clients in node/clients/ from the Smithy model
// snapshot.
//
//   npm run generate      (in tools/node)
//
// 1. Runs the shared Gradle build (`:typescript:smithyBuild`) in ../model with
//    the checked-in wrapper (gradlew.bat on Windows, ./gradlew elsewhere).
// 2. For every projection, empties node/clients/<projection>/ (keeping only the
//    git-ignored node_modules/ that npm workspaces may have placed there) and
//    copies the smithy-typescript plugin output into it, byte for byte.
//
// Nothing under node/clients/ is edited afterwards. Then, in node/: `npm install`
// if the generated package.json dependencies changed, and `npm run build`.
import { spawnSync } from "node:child_process";
import { cp, mkdir, readdir, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const MODEL_DIR = fileURLToPath(new URL("../../model/", import.meta.url));
const PLUGIN_OUTPUT = new URL(
  "../../model/codegen/typescript/build/smithyprojections/typescript/",
  import.meta.url,
);
const GENERATED_DIR = new URL("../../node/clients/", import.meta.url);
const PLUGIN = "typescript-client-codegen";
const PROJECTIONS = ["echo-alpha", "echo-beta"] as const;
// Entries in generated/<projection>/ that are not generator output.
const KEEP = new Set(["node_modules"]);

function runGradle(): void {
  const args = "-q :typescript:smithyBuild";
  const options = { cwd: MODEL_DIR, stdio: "inherit" } as const;
  console.log(`> (in ${MODEL_DIR}) gradlew ${args}`);
  // gradlew.bat has to run through cmd.exe. With cwd set to the model
  // directory the relative name resolves, so no path needs quoting, and the
  // whole command line is one string (Node deprecates args + shell: true).
  const result =
    process.platform === "win32"
      ? spawnSync(`gradlew.bat ${args}`, { ...options, shell: true })
      : spawnSync("./gradlew", args.split(" "), options);
  if (result.error !== undefined) throw result.error;
  if (result.status !== 0) {
    throw new Error(`Gradle failed with exit code ${String(result.status)}`);
  }
}

async function copyProjection(projection: string): Promise<void> {
  const source = new URL(`${projection}/${PLUGIN}/`, PLUGIN_OUTPUT);
  const target = new URL(`${projection}/`, GENERATED_DIR);
  await mkdir(target, { recursive: true });
  for (const entry of await readdir(target)) {
    if (!KEEP.has(entry)) await rm(new URL(entry, target), { recursive: true, force: true });
  }
  await cp(source, target, { recursive: true });
  console.log(`copied ${fileURLToPath(source)} -> ${fileURLToPath(target)}`);
}

try {
  runGradle();
  for (const projection of PROJECTIONS) await copyProjection(projection);
} catch (err) {
  console.error(`error: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
}
