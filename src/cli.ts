#!/usr/bin/env node
import { writeFile } from "node:fs/promises";
import { cac } from "cac";
import { build } from "./builder.js";
import { toJsonSchema } from "./config.js";
import { toEvidenceManifestJsonSchema } from "./evidence/manifest.js";
import { serve } from "./serve.js";
import { serve as serveDirectory } from "./server.js";

const cli = cac("static-docs");

cli
  .command("build", "Build the static docs site")
  .option("--config <path>", "Path to config file", {
    default: "static-docs.config.json",
  })
  .action(async (options: { config: string }) => {
    try {
      await build(options.config);
    } catch (err) {
      console.error(`[static-docs] ${(err as Error).message}`);
      process.exit(1);
    }
  });

async function startServer(
  options: { config: string; port: string | number; dir?: string },
  watch: boolean,
) {
  try {
    if (options.dir) {
      if (watch) throw new Error("--watch rebuilds project sources and cannot be used with --dir");
      await serveDirectory({ dir: options.dir, port: Number(options.port) });
      return;
    }
    await serve(options.config, Number(options.port), watch);
  } catch (err) {
    console.error(`[static-docs] ${(err as Error).message}`);
    process.exit(1);
  }
}

cli
  .command("serve", "Build and serve the documentation locally")
  .option("--config <path>", "Path to config file", { default: "static-docs.config.json" })
  .option("--port <port>", "Port", { default: 4321 })
  .option("--watch", "Rebuild and live-reload when project files change")
  .option("--dir <path>", "Serve this prebuilt directory without rebuilding")
  .action((options) => startServer(options, Boolean(options.watch)));

cli
  .command("dev", "Start the dev server with live reload")
  .option("--config <path>", "Path to config file", {
    default: "static-docs.config.json",
  })
  .option("--port <port>", "Port", { default: 4321 })
  .action((options) => startServer(options, true));

cli
  .command("schema", "Write JSON Schema for the config to schema.json")
  .option("--out <path>", "Output path")
  .option("--manifest", "Emit the evidence manifest schema instead of the config schema", {
    default: false,
  })
  .action(async (options: { out?: string; manifest?: boolean }) => {
    const schema = options.manifest ? toEvidenceManifestJsonSchema() : toJsonSchema();
    const out = options.out ?? (options.manifest ? "evidence-manifest.schema.json" : "schema.json");
    await writeFile(out, JSON.stringify(schema, null, 2));
    console.log(`[static-docs] wrote ${out}`);
  });

cli.help();
cli.version(__PKG_VERSION__);
cli.parse();
