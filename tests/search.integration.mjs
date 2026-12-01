import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { build } from "../dist/index.js";

test("search is optional, shared across routes, and versioned by content", async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), "static-docs-search-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const config = {
    basePath: "/manual/",
    routes: [{ path: "/nested/guide", source: "guide.md" }],
    componentRoutes: [{ path: "/tool", title: "Workbench", tag: "doc-tool", script: "tool.js" }],
    toc: { enabled: false },
  };
  const configPath = path.join(root, "config.json");
  const output = path.join(root, "docs-build");
  const generate = async () => {
    await writeFile(configPath, JSON.stringify(config));
    await build(configPath);
    return readFile(path.join(output, "nested/guide/index.html"), "utf8");
  };
  const markdown = "Intro text\n\n## Setup\n\nFirst section\n\n## Setup\n\nSecond **section**.";
  await writeFile(path.join(root, "guide.md"), markdown);
  await writeFile(path.join(root, "tool.js"), "export {};");
  assert.doesNotMatch(await generate(), /data-search-index/);
  assert.ok(!(await readdir(output)).includes("assets"));

  config.search = { enabled: true };
  const indexUrl = (html) => {
    const url = html.match(/data-search-index="([^"]+)"/)?.[1];
    assert.match(url ?? "", /^\/manual\/assets\/search-[a-f0-9]+\.json$/);
    return url;
  };
  const first = indexUrl(await generate());
  assert.equal(indexUrl(await readFile(path.join(output, "tool/index.html"), "utf8")), first);
  const rows = JSON.parse(
    await readFile(path.join(output, first.slice("/manual/".length)), "utf8"),
  );
  assert.ok(
    rows.some(
      (row) => row.url === "/manual/nested/guide/#setup-1" && row.text === "Second section.",
    ),
  );
  assert.ok(rows.some((row) => row.url === "/manual/nested/guide/" && row.text === "Intro text"));
  assert.ok(rows.some((row) => row.url === "/manual/tool/" && row.title === "Workbench"));
  assert.equal(indexUrl(await generate()), first);
  await writeFile(path.join(root, "guide.md"), markdown + " Changed.");
  assert.notEqual(indexUrl(await generate()), first);
});
