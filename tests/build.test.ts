import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { build } from "../src/builder.js";
import { exists } from "../src/utils/fs.js";

// 1x1 transparent PNG
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

it("links relative Markdown references to published routes, not guessed source URLs", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "build-links-"));
  const target =
    "01-phase-1-enterprise-review/events/2026-11-25_kickoff/sources/2026-11-25_kickoff-transcript.md";
  const source = "reviews/notes/summary.md";
  const warn = vi.spyOn(console, "warn");
  try {
    for (const file of [target, source])
      await mkdir(path.dirname(path.join(dir, file)), { recursive: true });
    await writeFile(path.join(dir, target), "# Transcript\n");
    await writeFile(path.join(dir, "draft.md"), "# Draft\n");
    await writeFile(
      path.join(dir, source),
      `[Transcript](../../${target}?view=all#kickoff)\n\n[Draft](../../draft.md)\n`,
    );
    const configPath = path.join(dir, "static-docs.config.json");
    await writeFile(
      configPath,
      JSON.stringify({
        basePath: "/handbook/",
        routes: [
          { source, path: "/summary" },
          { source: target, path: "/meetings/kickoff" },
        ],
      }),
    );
    const { config, pages } = await build(configPath);
    const html = await readFile(path.join(config.outputDirAbs, "summary/index.html"), "utf8");
    expect(html).toContain('href="/handbook/meetings/kickoff/?view=all#kickoff">Transcript</a>');
    expect(await exists(path.join(config.outputDirAbs, "meetings/kickoff/index.html"))).toBe(true);
    expect(html).toContain('href="../../draft.md">Draft</a>');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(`../../draft.md (from ${source})`));
    expect(pages).toBe(2);
  } finally {
    warn.mockRestore();
    await rm(dir, { recursive: true, force: true });
  }
});

const MANIFEST = {
  generatedAt: "2026-09-16T13:27:10.400Z",
  evidence: [
    {
      id: "empty-list",
      title: "Leere Dokumentliste",
      shows: "Leerzustand",
      proves: "Rendert den Leerzustand",
      status: "passed",
      browsers: {
        chromium: { file: "empty-list-chromium.png", status: "passed" },
        webkit: { file: "empty-list-webkit.png", status: "passed" },
      },
    },
    {
      id: "missing-shot",
      title: "Fehlender Screenshot",
      shows: "Platzhalter",
      proves: "Fehlende Bilder brechen den Build nicht",
      status: "failed",
      browsers: {
        chromium: { file: "does-not-exist.png", status: "failed" },
      },
    },
  ],
};

describe("build with evidenceGalleries", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "build-"));
    await mkdir(path.join(dir, "shots"), { recursive: true });
    await writeFile(path.join(dir, "shots", "manifest.json"), JSON.stringify(MANIFEST));
    await writeFile(path.join(dir, "shots", "empty-list-chromium.png"), PNG);
    await writeFile(path.join(dir, "shots", "empty-list-webkit.png"), PNG);
    await writeFile(path.join(dir, "index.md"), "# Home\n");
    await writeFile(
      path.join(dir, "static-docs.config.json"),
      JSON.stringify({
        outputDir: "./out",
        evidenceGalleries: [{ source: "./shots", path: "/e2e-evidence", title: "E2E Evidence" }],
      }),
    );
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("emits the gallery page, runtime, and images", async () => {
    const { config } = await build(path.join(dir, "static-docs.config.json"));
    const galleryHtml = await readFile(
      path.join(config.outputDirAbs, "e2e-evidence", "index.html"),
      "utf8",
    );
    expect(galleryHtml).toContain('data-ev-id="empty-list"');
    expect(galleryHtml).toContain('data-ev-open="missing-shot"');
    expect(galleryHtml).toContain("Screenshot missing: does-not-exist.png");
    expect(galleryHtml).toContain("evidence-gallery.js");
    expect(galleryHtml).toContain("evidence-gallery.css");
    expect(galleryHtml).toContain("E2E Evidence"); // sidebar title
    expect(
      await exists(path.join(config.outputDirAbs, "e2e-evidence", "evidence-gallery.js")),
    ).toBe(true);
    expect(
      await exists(path.join(config.outputDirAbs, "e2e-evidence", "empty-list-chromium.png")),
    ).toBe(true);
    // missing image: warned but not copied, build succeeded
    expect(await exists(path.join(config.outputDirAbs, "e2e-evidence", "does-not-exist.png"))).toBe(
      false,
    );
  });
});

describe("build with markdown images", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "build-img-"));
    await mkdir(path.join(dir, "docs", "guides"), { recursive: true });
    await mkdir(path.join(dir, "docs", "images"), { recursive: true });
    await writeFile(path.join(dir, "docs", "images", "my shot.png"), PNG);
    await writeFile(path.join(dir, "docs", "guides", "local.png"), PNG);
    await writeFile(
      path.join(dir, "docs", "guides", "setup.md"),
      [
        "# Setup",
        "",
        "![a](../images/my%20shot.png)",
        "![b](./local.png#frag)",
        "![ext](https://example.com/x.png)",
        "![gone](./missing.png)",
        '<img src="./local.png" width="10">',
      ].join("\n"),
    );
    await writeFile(
      path.join(dir, "static-docs.config.json"),
      JSON.stringify({ outputDir: "./out", basePath: "/base/" }),
    );
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("copies referenced images into assets/media and rewrites src", async () => {
    const { config } = await build(path.join(dir, "static-docs.config.json"));
    const out = config.outputDirAbs;
    const html = await readFile(path.join(out, "docs", "guides", "setup", "index.html"), "utf8");
    expect(html).toContain('src="/base/assets/media/docs/images/my%20shot.png"');
    expect(html).toContain('src="/base/assets/media/docs/guides/local.png#frag"');
    expect(html).toContain('<img src="/base/assets/media/docs/guides/local.png" width="10">');
    expect(html).toContain('src="https://example.com/x.png"');
    expect(html).toContain('src="./missing.png"');
    expect(await exists(path.join(out, "assets", "media", "docs", "images", "my shot.png"))).toBe(
      true,
    );
    expect(await exists(path.join(out, "assets", "media", "docs", "guides", "local.png"))).toBe(
      true,
    );
  });
});
