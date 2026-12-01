import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { ResolvedConfig } from "./config.js";
import { pageTitle } from "./renderer/page.js";
import type { FileNode, ParsedMarkdown } from "./types.js";
import { outputFile } from "./utils/fs.js";
import { withBase } from "./utils/path.js";

export async function writeSearchIndex(
  config: ResolvedConfig,
  files: FileNode[],
  parsedPages: Map<FileNode, ParsedMarkdown>,
) {
  const rows = files.flatMap((file) => {
    const parsed = parsedPages.get(file);
    const title = pageTitle(file, config, parsed?.frontmatter.title);
    const url = withBase(file.routePath.replace(/\/$/, "") + "/", config.basePath);
    const sections = parsed?.searchSections;
    if (!sections?.length) return [{ title, url, heading: "", text: "" }];
    return sections.map(({ heading, slug, text }) => ({
      title,
      heading,
      text,
      url: slug ? `${url}#${encodeURIComponent(slug)}` : url,
    }));
  });
  const json = JSON.stringify(rows);
  const hash = createHash("sha256").update(json).digest("hex").slice(0, 16);
  const name = `assets/search-${hash}.json`;
  await outputFile(path.join(config.outputDirAbs, name), json);
  const script = await readFile(new URL("../assets/search.js", import.meta.url), "utf8");
  await outputFile(path.join(config.outputDirAbs, "assets/search.js"), script);
  return withBase(name, config.basePath);
}
