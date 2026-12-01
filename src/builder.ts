import { rm } from "node:fs/promises";
import path from "node:path";
import {
  copyAssets,
  copyComponentScripts,
  copyEvidenceAssets,
  copyEvidenceRuntime,
  copyMermaidRuntime,
} from "./assets.js";
import { loadConfig, type ResolvedConfig } from "./config.js";
import { renderEvidencePage } from "./evidence/render.js";
import { buildNavTree } from "./nav.js";
import { parseMarkdown } from "./parser/index.js";
import { renderComponentPage, renderPage } from "./renderer/page.js";
import { resolveRoutes } from "./router.js";
import { writeSearchIndex } from "./search.js";
import { compileTheme } from "./theme.js";
import type { FileNode, ParsedMarkdown } from "./types.js";
import { outputFile } from "./utils/fs.js";
import { outFileFor } from "./utils/path.js";

export interface BuildResult {
  config: ResolvedConfig;
  pages: number;
}

export async function build(configPath = "static-docs.config.json"): Promise<BuildResult> {
  const config = await loadConfig(configPath);
  const files = await resolveRoutes(config);
  if (files.length === 0) {
    console.warn("[static-docs] no markdown files found.");
  }
  const navTree = buildNavTree(files);

  await rm(config.outputDirAbs, { recursive: true, force: true });

  const assetVersion = Date.now().toString(36);
  const parsedPages = new Map<FileNode, ParsedMarkdown>();
  const markdownFiles = files.filter((file) => !file.component && !file.evidence);
  const routesBySource = new Map<string, string>();
  for (const { sourcePath, routePath } of markdownFiles) {
    if (!routesBySource.has(sourcePath)) routesBySource.set(sourcePath, routePath);
  }
  for (const file of markdownFiles) {
    parsedPages.set(file, await parseMarkdown(file, config, routesBySource));
  }
  const searchIndex = config.search.enabled
    ? await writeSearchIndex(config, files, parsedPages)
    : undefined;
  for (const file of files) {
    const outPath = path.join(config.outputDirAbs, outFileFor(file.routePath));
    const ctx = { file, navTree, config, assetVersion, searchIndex };
    const parsed = parsedPages.get(file);
    const html = file.evidence
      ? await renderEvidencePage(ctx)
      : parsed
        ? renderPage({ ...ctx, parsed })
        : renderComponentPage(ctx);
    await outputFile(outPath, html);
  }

  const rendered = Array.from(parsedPages, ([file, parsed]) => ({ file, parsed }));
  await copyAssets(rendered, config);
  await copyComponentScripts(files, config);
  await copyEvidenceAssets(files, config);
  await copyEvidenceRuntime(files, config);
  if (rendered.some((r) => r.parsed.hasMermaid)) {
    await copyMermaidRuntime(config);
  }
  await compileTheme(config);

  console.log(`[static-docs] built ${files.length} page(s) → ${config.outputDir}`);
  return { config, pages: files.length };
}
