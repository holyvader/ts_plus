#!/usr/bin/env node
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative } from "node:path";
import { parseArgs } from "node:util";
import { EXTENSION, TsPlusError, transpile } from "./index.js";

const USAGE = `Usage:
  tsplus <file${EXTENSION}>                    print the generated TypeScript
  tsplus build <srcDir> --outDir <dir>     transpile every ${EXTENSION} file to .ts (+ .ts.map)`;

async function main(argv: string[]): Promise<number> {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      outDir: { type: "string", short: "o" },
      help: { type: "boolean", short: "h" },
    },
  });

  if (values.help || positionals.length === 0) {
    console.log(USAGE);
    return values.help ? 0 : 1;
  }

  if (positionals[0] === "build") {
    const srcDir = positionals[1];
    if (!srcDir || !values.outDir) {
      console.error(USAGE);
      return 1;
    }
    return build(srcDir, values.outDir);
  }

  const file = positionals[0];
  process.stdout.write(transpile(await readFile(file, "utf8"), { filename: file }).code);
  return 0;
}

async function build(srcDir: string, outDir: string): Promise<number> {
  const files = (await readdir(srcDir, { recursive: true }))
    .filter((f) => f.endsWith(EXTENSION) && !f.split(/[\\/]/).includes("node_modules"));

  for (const file of files) {
    const inPath = join(srcDir, file);
    const outPath = join(outDir, file.slice(0, -EXTENSION.length) + ".ts");
    const { code, map } = transpile(await readFile(inPath, "utf8"), { filename: inPath });

    map.sources = [relative(dirname(outPath), inPath)];
    map.file = basename(outPath);
    await mkdir(dirname(outPath), { recursive: true });
    await writeFile(outPath, `${code}\n//# sourceMappingURL=${basename(outPath)}.map\n`);
    await writeFile(`${outPath}.map`, map.toString());
  }

  console.log(`tsplus: transpiled ${files.length} file(s) to ${outDir}`);
  return 0;
}

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (err: unknown) => {
    console.error(err instanceof TsPlusError ? err.message : err);
    process.exit(1);
  },
);
