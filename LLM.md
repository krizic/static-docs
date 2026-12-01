# Repository Context: @krizic/static-docs

_Generated: 2026-12-01T16:14:07.329Z_

## Overview

- **@krizic/static-docs** (package.json) — v0.2.3
  - Turn Markdown into a static documentation site.
  - scripts: build, dev, typecheck, test, check, check:fix, schema, docs, llm, prepare, prepublishOnly

## Directory Structure

```
├── .github/
│   └── workflows/
│       ├── ci.yml
│       └── publish.yml
├── assets/
│   └── search.js
├── docs/
│   ├── getting-started/
│   │   └── install.md
│   └── guides/
│       ├── config.md
│       └── diagrams.md
├── scripts/
│   └── next-version.mjs
├── src/
│   ├── evidence/
│   │   ├── client-script.ts
│   │   ├── manifest.ts
│   │   ├── render.ts
│   │   └── styles.ts
│   ├── parser/
│   │   ├── index.ts
│   │   ├── links.ts
│   │   ├── mermaid.ts
│   │   ├── meta.ts
│   │   ├── search.ts
│   │   └── toc.ts
│   ├── playwright/
│   │   ├── index.ts
│   │   ├── manifest-builder.ts
│   │   └── reporter.ts
│   ├── renderer/
│   │   ├── appearance.ts
│   │   ├── layout.ts
│   │   ├── page.ts
│   │   ├── sidebar.ts
│   │   └── toc-panel.ts
│   ├── themes/
│   │   ├── default/
│   │   │   ├── index.ts
│   │   │   └── theme.css
│   │   ├── minimal/
│   │   │   └── theme.css
│   │   └── appearance.css
│   ├── utils/
│   │   ├── fs.ts
│   │   └── path.ts
│   ├── assets.ts
│   ├── builder.ts
│   ├── cli.ts
│   ├── config.ts
│   ├── globals.d.ts
│   ├── index.ts
│   ├── nav.ts
│   ├── router.ts
│   ├── scanner.ts
│   ├── search.ts
│   ├── serve.ts
│   ├── server.ts
│   ├── theme.ts
│   └── types.ts
├── tests/
│   ├── evidence/
│   │   └── manifest.test.ts
│   ├── playwright/
│   │   ├── manifest-builder.test.ts
│   │   └── reporter.test.ts
│   ├── build.test.ts
│   ├── config.test.ts
│   ├── router.test.ts
│   ├── search.integration.mjs
│   ├── serve.integration.mjs
│   ├── server-stream-error.test.ts
│   └── server.test.ts
├── .gitignore
├── biome.json
├── evidence-manifest.schema.json
├── lefthook.yml
├── LLM.md
├── package.json
├── pnpm-workspace.yaml
├── README.md
├── schema.json
├── static-docs.config.json
├── tsconfig.json
└── tsup.config.ts
```

## File Contents

### .github/workflows/ci.yml

```yaml
name: CI

on:
  push:
  pull_request:

jobs:
  build:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        node-version: [22.x, 24.x]
    steps:
      - name: Checkout
        uses: actions/checkout@v4

      - name: Setup pnpm
        uses: pnpm/action-setup@v4

      - name: Setup Node.js ${{ matrix.node-version }}
        uses: actions/setup-node@v4
        with:
          node-version: ${{ matrix.node-version }}
          cache: pnpm

      - name: Install dependencies
        run: pnpm install --frozen-lockfile

      - name: Lint and format check
        run: pnpm run check

      - name: Typecheck
        run: pnpm run typecheck

      - name: Test
        run: pnpm test

      - name: Build
        run: pnpm run build
```

### .github/workflows/publish.yml

```yaml
name: Publish to npm

on:
  push:
    branches:
      - master

permissions:
  contents: write # required to push the release commit and tag
  id-token: write # required for npm provenance
  packages: write # required to publish to GitHub Packages

# Serialise releases: two concurrent runs would resolve the same next version
# and the second publish would fail on an already-taken version.
concurrency:
  group: publish-master
  cancel-in-progress: false

jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout
        uses: actions/checkout@v4
        with:
          fetch-depth: 0 # full history so the release commit can be pushed

      - name: Setup pnpm
        uses: pnpm/action-setup@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 22.x
          cache: pnpm
          registry-url: https://registry.npmjs.org

      - name: Install dependencies
        run: pnpm install --frozen-lockfile

      - name: Typecheck
        run: pnpm run typecheck

      # The npm registry is the source of truth for what has shipped, so the
      # next version is derived from it rather than from package.json. A
      # manually raised local version (a minor or major release) still wins.
      - name: Resolve next version
        id: version
        run: |
          LOCAL_VERSION=$(node -p "require('./package.json').version")
          PACKAGE_NAME=$(node -p "require('./package.json').name")
          PUBLISHED_VERSION=$(npm view "$PACKAGE_NAME" version 2>/dev/null || echo "none")
          NEXT_VERSION=$(node scripts/next-version.mjs "$PUBLISHED_VERSION" "$LOCAL_VERSION")

          echo "Local version:     $LOCAL_VERSION"
          echo "Published version: $PUBLISHED_VERSION"
          echo "Next version:      $NEXT_VERSION"

          echo "next=$NEXT_VERSION" >> "$GITHUB_OUTPUT"

      # Written before the build so tsup inlines the released version into the
      # bundle via __PKG_VERSION__.
      - name: Apply next version
        run: npm version "${{ steps.version.outputs.next }}" --no-git-tag-version --allow-same-version

      - name: Build
        run: pnpm run build

      - name: Generate LLM.md
        run: pnpm run llm

      - name: Publish to npm
        run: pnpm publish --provenance --access public --no-git-checks
        env:
          NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}

      # Also publishes to GitHub Packages so released versions show up under
      # the repo's "Packages" sidebar on GitHub, linked via the `repository`
      # field in package.json. Uses the built-in GITHUB_TOKEN, no extra secret needed.
      - name: Setup Node.js for GitHub Packages
        uses: actions/setup-node@v4
        with:
          node-version: 22.x
          registry-url: https://npm.pkg.github.com
          scope: '@krizic'

      - name: Publish to GitHub Packages
        run: pnpm publish --access public --no-git-checks
        env:
          NODE_AUTH_TOKEN: ${{ secrets.GITHUB_TOKEN }}

      # Last, so a failed publish never leaves master advertising a version
      # that was never released. If this step fails, the next run simply
      # resolves the same next version again from the registry.
      - name: Commit and tag release
        run: |
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git add package.json LLM.md
          git commit -m "chore(release): v${{ steps.version.outputs.next }} [skip ci]"
          git tag "v${{ steps.version.outputs.next }}"
          git push origin HEAD:master --follow-tags
```

### .gitignore

```
node_modules/
dist/
docs-build/
*.log
.DS_Store
bin/
.vscode/
docs/superpowers/
```

### assets/search.js

```javascript
(() => {
  const search = document.querySelector("[data-search-index]");
  const input = search.querySelector("input");
  const panel = search.querySelector("div");
  const status = panel.querySelector("[role=status]");
  const list = panel.querySelector("ul");
  let index;
  let revision = 0;

  function highlightArticle(phrase) {
    const article = document.querySelector("main article");
    if (!phrase || !article) return;
    const pattern = phrase
      .split(/\s+/)
      .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("\\s+");
    const matcher = new RegExp(pattern, "giu");
    const walker = document.createTreeWalker(article, NodeFilter.SHOW_TEXT);
    const groups = [];
    let previousBlock;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (parent.closest("script, style, [hidden]")) continue;
      const block = parent.closest("p, h1, h2, h3, h4, h5, h6, li, pre, th, td, div, article");
      if (block !== previousBlock) groups.push([]);
      groups[groups.length - 1].push(node);
      previousBlock = block;
    }

    // Match across inline elements, then wrap only text so links and formatting stay intact.
    for (const nodes of groups) {
      const text = nodes.map((node) => node.data).join("");
      const matches = text.matchAll(matcher);
      let match = matches.next().value;
      let offset = 0;
      for (const node of nodes) {
        if (!match) break;
        const end = offset + node.length;
        let tail = node;
        let cursor = offset;
        while (match && match.index < end) {
          const start = Math.max(cursor, match.index);
          const stop = Math.min(end, match.index + match[0].length);
          if (start > cursor) tail = tail.splitText(start - cursor);
          const part = tail;
          tail = part.splitText(stop - start);
          const mark = document.createElement("mark");
          part.replaceWith(mark);
          mark.append(part);
          cursor = stop;
          if (stop < match.index + match[0].length) break;
          match = matches.next().value;
        }
        offset = end;
      }
    }
  }
  highlightArticle(new URL(location.href).searchParams.get("highlight")?.trim());

  function close() {
    revision++;
    panel.hidden = true;
  }

  async function update() {
    const query = input.value.trim().toLowerCase();
    if (!query) return close();
    const current = ++revision;
    panel.hidden = false;
    list.replaceChildren();
    status.textContent = "Searching…";
    index ??= fetch(search.dataset.searchIndex, { cache: "force-cache" })
      .then((response) => {
        if (!response.ok) throw new Error(`Search index: HTTP ${response.status}`);
        return response.json();
      })
      .catch((error) => {
        index = undefined;
        throw error;
      });

    try {
      const rows = await index;
      if (current !== revision) return;
      let total = 0;
      for (const { title, heading, text, url } of rows) {
        const offset = text.toLowerCase().indexOf(query);
        if (offset < 0 && !`${title} ${heading}`.toLowerCase().includes(query)) continue;
        if (++total > 20) continue;
        const link = document.createElement("a");
        const destination = new URL(url, location.href);
        destination.searchParams.set("highlight", input.value.trim());
        link.href = destination.href;
        link.textContent = heading && heading !== title ? `${title} › ${heading}` : title;
        if (text) {
          const snippet = document.createElement("small");
          const start = Math.max(0, offset - 40);
          snippet.textContent =
            (start ? "…" : "") +
            text.slice(start, start + 140) +
            (text.length > start + 140 ? "…" : "");
          link.append(snippet);
        }
        const item = document.createElement("li");
        item.append(link);
        list.append(item);
      }
      status.textContent =
        total > 20
          ? `Showing 20 of ${total} results`
          : total
            ? `${total} result${total === 1 ? "" : "s"}`
            : "No results";
    } catch (error) {
      if (current !== revision) return;
      console.error("Documentation search failed", error);
      status.textContent = "Could not load search. Press Enter to retry.";
    }
  }

  input.addEventListener("input", update);
  input.addEventListener("focus", update);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      const first = list.querySelector("a");
      if (first && !panel.hidden) first.click();
      else update();
    }
    if (event.key === "ArrowDown" && !panel.hidden && list.firstElementChild) {
      event.preventDefault();
      list.querySelector("a").focus();
    }
  });
  search.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      input.focus();
      close();
    }
  });
  search.addEventListener("focusout", (event) => {
    if (!search.contains(event.relatedTarget)) close();
  });
  list.addEventListener("click", close);
})();
```

### biome.json

```json
{
  "$schema": "https://biomejs.dev/schemas/2.5.13/schema.json",
  "vcs": {
    "enabled": true,
    "clientKind": "git",
    "useIgnoreFile": true
  },
  "files": {
    "includes": [
      "**/*.ts",
      "**/*.js",
      "**/*.mjs",
      "**/*.json",
      "!dist",
      "!docs-build",
      "!schema.json",
      "!evidence-manifest.schema.json",
      "!LLM.md",
      "!pnpm-lock.yaml"
    ]
  },
  "formatter": {
    "enabled": true,
    "indentStyle": "space",
    "indentWidth": 2,
    "lineWidth": 100,
    "formatWithErrors": false
  },
  "linter": {
    "enabled": true,
    "rules": {
      "preset": "recommended",
      "correctness": {
        "noUnusedVariables": "error",
        "noUnusedImports": "error",
        "useExhaustiveDependencies": "warn"
      },
      "style": {
        "useImportType": "error",
        "useNodejsImportProtocol": "error",
        "noNonNullAssertion": "warn",
        "useConst": "error"
      },
      "suspicious": {
        "noExplicitAny": "warn",
        "noDoubleEquals": "error"
      },
      "complexity": {
        "noForEach": "off",
        "useOptionalChain": "error"
      }
    }
  },
  "javascript": {
    "formatter": {
      "quoteStyle": "double",
      "semicolons": "always",
      "trailingCommas": "all",
      "arrowParentheses": "always"
    }
  },
  "json": {
    "formatter": {
      "enabled": true,
      "indentWidth": 2
    }
  }
}
```

### docs/getting-started/install.md

```markdown
---
title: Installation
description: Install and set up StaticDocs
navCategory: Getting Started
navOrder: 1
---

# Installation

StaticDocs is distributed on NPM and runs on Node.js 18 or newer.

## Requirements

- Node.js 18+ (ESM).
- A repository containing one or more Markdown files.

## Install via NPM

Add the package as a dev dependency:

```bash
npm install --save-dev @org/static-docs
```

This also installs the `static-docs` binary, available through `npx`.

## Create a config

Add a `static-docs.config.json` to your repo root:

```json
{
  "$schema": "./node_modules/@org/static-docs/schema.json",
  "siteName": "My Project Docs",
  "outputDir": "./docs-build"
}
```

## Next Steps

Run your first build with `npx static-docs build`, then read the
[configuration guide](../guides/config.md) to customize routing, themes, and
the table of contents.
```

### docs/guides/config.md

```markdown
---
title: Configuration
description: Reference for the static-docs.config.json file
navCategory: Guides
navOrder: 1
---

# Configuration

StaticDocs is driven by a single `static-docs.config.json` file placed in your
repository root. Every key is optional and has a sensible default.

## Site basics

### siteName

The name shown in the header and appended to each page `<title>`.

### outputDir

Where the built site is written. Defaults to `./docs-build`.

### basePath

The URL prefix the site is served under. Use `/` for a root deployment or
`/docs/` when hosting under a subpath.

The local HTTP server respects this prefix too. Run `npx static-docs serve`
in the directory containing your config to build once and preview the result.
Add `--watch` to rebuild on project file changes and reload open pages; the
generated output, dependencies, and Git metadata are ignored. Both modes bind
to the loopback interface and accept `--config <path>` and `--port <port>`.

## Routing

### Automatic scanning

By default, StaticDocs scans for `**/*.md` and maps each file to a pretty URL.
For example, `docs/getting-started/install.md` becomes `/docs/getting-started/install/`.

### Explicit routes

Relative Markdown links such as `[Transcript](../../events/kickoff/transcript.md)`
resolve from the directory of the linking Markdown file. The generator links
to the target's published route under `basePath`, preserving query strings and
heading fragments. If the target is missing or excluded from the build, the
original link is left unchanged and the build warns; it does not publish an
extra page.

Provide a `routes` array to take full control:

```json
{
  "routes": [
    { "path": "/", "source": "./README.md", "meta": { "title": "Home" } },
    { "path": "/api/core", "source": "./packages/core/README.md" }
  ]
}
```

### Web-component routes

Use `componentRoutes` to attach a pre-built web component to a route. The route
appears in the sidebar like any other page, and the component fills the page
content area:

```json
{
  "componentRoutes": [
    {
      "path": "/workbench",
      "tag": "my-workbench",
      "script": "./dist/workbench.js",
      "title": "Workbench",
      "navCategory": "Tools",
      "navOrder": 5
    }
  ]
}
```

| Field | Required | Description |
|-------|----------|-------------|
| `path` | yes | The route the component is served at. |
| `tag` | yes | Custom element tag to render. Must be lowercase and contain a hyphen. |
| `script` | yes | Path to a pre-built, self-contained ES module, relative to the config file. |
| `title` | no | Sidebar label. Defaults to the humanized last path segment. |
| `navCategory` | no | Groups the route under a flat sidebar category. |
| `navOrder` | no | Controls sidebar ordering. |
| `hidden` | no | Builds the page but omits it from the sidebar. |

The bundle is copied next to the route's `index.html` and loaded with
`<script type="module">`. It must register the custom element itself, for
example:

```js
class MyWorkbench extends HTMLElement {
  connectedCallback() {
    this.innerHTML = "<h1>Hello</h1>";
  }
}
customElements.define("my-workbench", MyWorkbench);
```

The build fails if `script` does not exist or `tag` is not a valid custom
element name. Component routes have no table of contents, and the component
receives no attributes from the config.

## Appearance

Both built-in themes (`default` and `minimal`) follow the reader's system
light/dark preference. The **Appearance** selector in the left sidebar footer
(inside the navigation menu on mobile)
can override it. Light and Dark are saved in the browser for this site's base
path; System clears the override and follows future OS changes. Fenced code
uses the configured `markdown.shikiTheme` in both modes. Custom web components
inherit the page's `color-scheme` but control their own internal colors.

## Sidebar

The `sidebar` object controls navigation. Use `exclude` to skip files with glob
patterns, and `auto` to toggle directory-based grouping.

## Table of contents

The `toc` object controls the right-hand "On this page" panel via `enabled`,
`minDepth`, and `maxDepth`.

## Search

Add `"search": { "enabled": true }` to show a search field in the header on
every page. By default no search field, script, or index is generated.

The browser downloads one shared JSON index when a reader first types a query.
Results match page titles, headings, and Markdown text and link directly to the
matching section, even when the table of contents is disabled. Following a
result highlights every occurrence of the phrase in the article, ignoring
case. The `highlight` query parameter preserves those highlights when you
share the link or open it in a new tab; ordinary links stay unmarked. Component routes
are searchable by title, not by content rendered at runtime. Pages hidden from
the sidebar are still published and searchable.

The index URL changes when its contents change. To maximize cache reuse across
pages and visits, configure your static host to serve `assets/search-*.json`
with `Cache-Control: public, max-age=31536000, immutable` for public docs.
Keep HTML revalidatable so readers discover new index URLs.

## Markdown

The `markdown` object toggles `gfm` and `smartypants`, and sets the Shiki
`shikiTheme` used for syntax highlighting.

## See also

Return to the [installation](../getting-started/install.md) guide.

## Evidence galleries

Render a gallery of e2e test screenshots ("evidence") from a directory that
contains a `manifest.json` plus the referenced images:

```json
{
  "evidenceGalleries": [
    {
      "source": "./e2e-screenshots",
      "path": "/e2e-evidence",
      "title": "E2E Test Evidence",
      "description": "Screenshots proving documented behavior",
      "navCategory": "Quality",
      "navOrder": 10
    }
  ]
}
```

- `source` — directory with `manifest.json` and the images (relative to the
  config file).
- `path` — route of the gallery page.
- `title`, `description`, `navCategory`, `navOrder`, `hidden` — same meaning
  as for component routes.

### Manifest contract

```json
{
  "generatedAt": "2026-09-16T13:27:10.400Z",
  "evidence": [
    {
      "id": "authenticated-list",
      "title": "Authentifizierte Dokumentliste",
      "shows": "What the screenshot shows",
      "proves": "What the test proves",
      "spec": "specs/authenticated-list.spec.ts",
      "test": "renders authenticated list",
      "status": "passed",
      "browsers": {
        "chromium": { "file": "authenticated-list-chromium.png", "status": "passed" }
      }
    }
  ]
}
```

- `id` must be unique; it becomes the deep link:
  `/e2e-evidence/#authenticated-list` opens that evidence's detail modal.
- `status` is `"passed"` or `"failed"`, overall and per browser. Browser names
  are free-form.
- `spec` and `test` are optional. Unknown extra fields are allowed.
- A missing image file produces a build warning and a placeholder, not an
  error. An invalid or missing manifest fails the build with details.

In dev mode the `source` directory is watched, so re-running your e2e suite
reloads the gallery automatically.
```

### docs/guides/diagrams.md

```markdown
---
title: Diagrams
description: Render Mermaid diagrams in your documentation
navCategory: Guides
navOrder: 2
---

# Diagrams

StaticDocs renders [Mermaid](https://mermaid.js.org/) diagrams from fenced code
blocks. Any code block tagged `mermaid` is turned into a diagram in the browser.

## Usage

Write a fenced code block with the `mermaid` language tag:

````markdown
```mermaid
flowchart LR
  A[Markdown] --> B[StaticDocs]
  B --> C{Diagram?}
  C -->|yes| D[Render SVG]
  C -->|no| E[Zero-JS page]
```
````

It renders as:

```mermaid
flowchart LR
  A[Markdown] --> B[StaticDocs]
  B --> C{Diagram?}
  C -->|yes| D[Render SVG]
  C -->|no| E[Zero-JS page]
```

## Sequence diagrams

```mermaid
sequenceDiagram
  participant U as User
  participant B as Browser
  participant M as mermaid.js
  U->>B: Open page with a diagram
  B->>M: Load runtime (only on diagram pages)
  M-->>B: Render SVG
```

## Notes

- The mermaid runtime is bundled into your output at `/assets/mermaid.min.js`
  and loaded locally — no CDN or network access required.
- The Mermaid script is injected **only** on pages that contain a diagram.
  Diagrams update when the page switches between light and dark.
```

### evidence-manifest.schema.json

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "$schema": {
      "type": "string"
    },
    "generatedAt": {
      "type": "string",
      "minLength": 1
    },
    "evidence": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "minLength": 1
          },
          "title": {
            "type": "string",
            "minLength": 1
          },
          "shows": {
            "type": "string",
            "minLength": 1
          },
          "proves": {
            "type": "string",
            "minLength": 1
          },
          "spec": {
            "type": "string"
          },
          "test": {
            "type": "string"
          },
          "status": {
            "type": "string",
            "enum": [
              "passed",
              "failed",
              "flaky",
              "skipped"
            ]
          },
          "browsers": {
            "type": "object",
            "propertyNames": {
              "type": "string"
            },
            "additionalProperties": {
              "type": "object",
              "properties": {
                "file": {
                  "type": "string",
                  "minLength": 1
                },
                "status": {
                  "type": "string",
                  "enum": [
                    "passed",
                    "failed",
                    "flaky",
                    "skipped"
                  ]
                }
              },
              "required": [
                "file",
                "status"
              ],
              "additionalProperties": false
            }
          }
        },
        "required": [
          "id",
          "status",
          "browsers"
        ],
        "additionalProperties": {}
      }
    }
  },
  "required": [
    "generatedAt",
    "evidence"
  ],
  "additionalProperties": {}
}
```

### lefthook.yml

```yaml
# Lint and format staged files with Biome before every commit.
# Config reference: https://lefthook.dev/configuration/
pre-commit:
  parallel: true
  jobs:
    - name: biome
      glob: "*.{ts,js,mjs,json}"
      run: ./node_modules/.bin/biome check --write --no-errors-on-unmatched --files-ignore-unknown=true {staged_files} && git update-index --again

#       run: bundle exec rubocop --force-exclusion -- {all_files}
#
#     - name: govet
#       files: git ls-files -m
#       glob: "*.go"
#       run: go vet -- {files}
#
#     - script: "hello.js"
#       runner: node
#
#     - script: "hello.go"
#       runner: go run
```

### package.json

```json
{
  "name": "@krizic/static-docs",
  "version": "0.2.3",
  "description": "Turn Markdown into a static documentation site.",
  "type": "module",
  "license": "MIT",
  "author": "Vedran Krizic",
  "homepage": "https://github.com/krizic/static-docs#readme",
  "repository": {
    "type": "git",
    "url": "git+https://github.com/krizic/static-docs.git"
  },
  "bugs": {
    "url": "https://github.com/krizic/static-docs/issues"
  },
  "keywords": [
    "markdown",
    "documentation",
    "static-site",
    "docs",
    "ssg",
    "mermaid",
    "cli"
  ],
  "engines": {
    "node": ">=18"
  },
  "packageManager": "pnpm@11.15.1",
  "bin": {
    "static-docs": "./dist/cli.js"
  },
  "main": "dist/index.js",
  "module": "dist/index.js",
  "types": "dist/index.d.ts",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js"
    },
    "./playwright": {
      "types": "./dist/playwright/index.d.ts",
      "import": "./dist/playwright/index.js",
      "default": "./dist/playwright/index.js"
    },
    "./playwright/reporter": {
      "types": "./dist/playwright/reporter.d.ts",
      "import": "./dist/playwright/reporter.js",
      "default": "./dist/playwright/reporter.js"
    }
  },
  "files": [
    "dist",
    "src/themes",
    "schema.json",
    "evidence-manifest.schema.json",
    "assets",
    "LLM.md"
  ],
  "publishConfig": {
    "access": "public"
  },
  "scripts": {
    "build": "tsup && tsc --emitDeclarationOnly --declaration",
    "dev": "tsup --watch",
    "typecheck": "tsc --noEmit",
    "test": "vitest run && pnpm run build && node --test tests/*.integration.mjs",
    "check": "biome check .",
    "check:fix": "biome check --write .",
    "schema": "node dist/cli.js schema",
    "docs": "node dist/cli.js build",
    "llm": "repo-context --out LLM.md",
    "prepare": "lefthook install",
    "prepublishOnly": "pnpm run build && pnpm run llm"
  },
  "peerDependencies": {
    "@playwright/test": ">=1.40"
  },
  "peerDependenciesMeta": {
    "@playwright/test": {
      "optional": true
    }
  },
  "dependencies": {
    "@tailwindcss/cli": "^4.3.3",
    "@tailwindcss/typography": "^0.5.20",
    "cac": "^7.0.0",
    "chokidar": "^4.0.3",
    "fast-glob": "^3.3.3",
    "gray-matter": "^4.0.3",
    "hast-util-to-string": "^3.0.1",
    "mermaid": "^11.16.0",
    "rehype-autolink-headings": "^7.1.0",
    "rehype-pretty-code": "^0.14.5",
    "rehype-slug": "^6.0.0",
    "rehype-stringify": "^10.0.1",
    "remark-frontmatter": "^5.0.0",
    "remark-gfm": "^4.0.1",
    "remark-parse": "^11.0.0",
    "remark-rehype": "^11.1.2",
    "remark-smartypants": "^3.0.3",
    "shiki": "^4.3.1",
    "tailwindcss": "^4.3.3",
    "unified": "^11.0.5",
    "unist-util-visit": "^5.1.0",
    "zod": "^4.4.3"
  },
  "devDependencies": {
    "@biomejs/biome": "^2.5.13",
    "@krizic/repo-context": "^0.1.1",
    "@playwright/test": "^1.63.0",
    "@types/hast": "^3.0.4",
    "@types/node": "^22.0.0",
    "lefthook": "^2.1.14",
    "tsup": "^8.5.1",
    "typescript": "^7.0.0",
    "vitest": "^5.0.1"
  }
}
```

### pnpm-workspace.yaml

```yaml
allowBuilds:
  '@parcel/watcher': true
  esbuild: true
  lefthook: true
onlyBuiltDependencies:
  - esbuild
  - "@parcel/watcher"
```

### README.md

```markdown
---
title: Home
description: Turn Markdown into a static documentation site.
navOrder: 0
---

# StaticDocs

**StaticDocs** (`@krizic/static-docs`) turns a repository's Markdown files into a
multi-page, deeply-linked, static documentation site with no runtime
JavaScript required for navigation. Drop a JSON config in your repo root, run one command, and get a
folder of HTML, CSS, and assets ready to deploy anywhere.

## Features

- **CSS-only navigation** — long desktop sidebars scroll independently of the article.
- **Light and dark appearance** — follow the system or save a preference from the sidebar footer.
- **Deep linking** — every heading gets a slugged, linkable `id`.
- **Optional full-text search** — set `"search": { "enabled": true }` to search across pages from the header.
- **Right-hand TOC** — an "On this page" panel generated per document.
- **Pretty URLs** — `docs/start.md` becomes `/docs/start/`.
- **Link rewriting** — `[Guide](./other.md)` is rewritten to `/other/`.
- **GitHub-flavored Markdown** — tables, task lists, strikethrough, autolinks.
- **Build-time syntax highlighting** — via Shiki, no client runtime.
- **Tailwind v4 themes** — compiled against your generated HTML.
- **Web-component routes** — mount a pre-built custom element on its own page.

## Install

```bash
npm install --save-dev @krizic/static-docs
```

## Usage

Create a `static-docs.config.json`, then build:

```bash
npx static-docs build
```

To build and serve your project locally (no separate HTTP server needed):

```bash
npx static-docs serve
npx static-docs serve --watch   # rebuild on edits and reload connected browsers
npx static-docs serve --dir ./dist-docs   # preview existing output without rebuilding
```

Build and watch modes use the config in the current directory; `--dir` needs no config. Use `--config <path>`
for another project or `--port <port>` to override port 4321. Open the local
URL printed by the CLI and press Ctrl+C to stop. To preview this library's own
documentation from a checkout, run `pnpm run build` then `node dist/cli.js serve --watch`.

## Commands

| Command | Description |
|---------|-------------|
| `static-docs build` | Build the site into `outputDir`. |
| `static-docs serve` | Build and host locally; add `--watch` for live reload. |
| `static-docs dev`   | Alias for `serve --watch`. |
| `static-docs schema`| Emit a JSON Schema for the config file. |
| `static-docs schema --manifest` | Emit a JSON Schema for the evidence manifest. |

## Playwright evidence integration

The optional `@krizic/static-docs/playwright` subpath turns verification
screenshots into an evidence manifest for the gallery pages.
`@playwright/test` is an optional peer dependency (`>=1.40`) — install it only
in projects that use this integration.

Register the reporter and annotate tests:

```ts
// playwright.config.ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  reporter: [
    ['list'],
    ['@krizic/static-docs/playwright/reporter', { outputDir: 'e2e-screenshots' }],
  ],
});
```

```ts
// specs/newsletter.spec.ts
import { test } from '@playwright/test';
import { addEvidence, saveEvidenceScreenshot } from '@krizic/static-docs/playwright';

test('toggles a newsletter', async ({ page }, info) => {
  addEvidence(info, {
    title: 'Newsletter abonnieren',
    shows: 'Der Newsletter-Tab',
    proves: 'Toggle speichert den Status',
  });
  // ... interact with the page ...
  await saveEvidenceScreenshot(page, info, 'newsletter', { dir: 'e2e-screenshots' });
});
```

At the end of the run the reporter writes `e2e-screenshots/manifest.json`.
The reporter's `outputDir` is resolved relative to Playwright's `rootDir` —
the configured `testDir` when one is set, otherwise the directory containing
the Playwright config file. In contrast, `saveEvidenceScreenshot`'s `dir`
option is resolved against `process.cwd()`, so prefer passing an absolute
path (e.g. via `path.resolve`) to stay independent of the directory the test
runner was started from. Screenshot names must be unique across tests — the same name from several browser projects is
aggregated into one entry, but the same name from two different tests fails
the run with an error naming both tests. Tests without evidence screenshots
are skipped.

Statuses map from the Playwright outcome: expected → `passed`, flaky →
`flaky`, skipped → `skipped`, unexpected → `failed`; an entry fails when any
browser project of the test failed, even one that crashed before taking a
screenshot.

## Evidence manifest schema

`manifest.json` contains `{ generatedAt, evidence: [...] }`. Each evidence
entry has an `id`, a `status` (`passed`, `failed`, `flaky`, or `skipped`),
and per-browser shots under `browsers`. The metadata fields `title`, `shows`,
and `proves` are optional — entries without them render a "Metadata missing"
badge in the gallery, and the card title falls back to the entry id.

`static-docs schema --manifest` writes the JSON Schema for the format; the
package also ships it as `evidence-manifest.schema.json`, so manifests can
reference it via the optional `$schema` field.

## Changelog

### 0.2.0 (additive)

- New `static-docs serve` command and programmatic `serve()` /
  `createStaticHandler()` API for previewing the built site.
- New `@krizic/static-docs/playwright` subpath (`addEvidence`,
  `saveEvidenceScreenshot`, `buildEvidenceManifest`, `extractEvidenceMeta`)
  and `@krizic/static-docs/playwright/reporter` default-exported reporter;
  `@playwright/test` is an optional peer dependency.
- Evidence manifest: `flaky` and `skipped` statuses, optional
  `title`/`shows`/`proves`, optional `$schema`; the gallery renders distinct
  badges and a "Metadata missing" badge. Old manifests remain valid.
- New `EVIDENCE_MANIFEST_FILENAME` constant; `static-docs schema --manifest`;
  the package ships `evidence-manifest.schema.json`.
- Dev server hardening: encoded path traversal now answers 403, malformed
  URLs 400 (instead of crashing), and directory URLs redirect to their
  canonical trailing-slash form.

## Releasing

Releases are automatic. Every push to `master` publishes a new patch version —
there is no need to edit the version in `package.json` by hand.

The published version on npm is the source of truth. On each run the workflow
reads the latest published version, increments its patch number, writes that
into `package.json`, builds, publishes to npm and GitHub Packages, and finally
pushes back a `chore(release): vX.Y.Z [skip ci]` commit and a matching `vX.Y.Z`
tag.

To cut a **minor or major** release, raise the version in `package.json`
yourself and push. A local version higher than the next patch wins, so
`0.1.4 → 0.2.0` ships as `0.2.0`; subsequent pushes then continue from
`0.2.1`.

Because the release commit is pushed with the built-in `GITHUB_TOKEN` and
carries `[skip ci]`, it does not trigger another run. The commit is made *after*
publishing, so a failed publish never leaves `master` advertising a version that
was never released — the next push simply resolves the same version again.

The CLI and the exported `version` constant report the released version: it is
inlined at build time from `package.json` as `__PKG_VERSION__`.

## Learn more

- [Installation guide](./docs/getting-started/install.md)
- [Configuration reference](./docs/guides/config.md)
```

### schema.json

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "$schema": {
      "type": "string"
    },
    "siteName": {
      "default": "Documentation",
      "type": "string"
    },
    "outputDir": {
      "default": "./docs-build",
      "type": "string"
    },
    "basePath": {
      "default": "/",
      "type": "string"
    },
    "version": {
      "anyOf": [
        {
          "type": "string"
        },
        {
          "type": "object",
          "properties": {
            "file": {
              "type": "string"
            },
            "field": {
              "default": "version",
              "type": "string"
            }
          },
          "required": [
            "file",
            "field"
          ],
          "additionalProperties": false
        }
      ]
    },
    "exclude": {
      "default": [],
      "type": "array",
      "items": {
        "type": "string"
      }
    },
    "theme": {
      "default": "default",
      "type": "string",
      "enum": [
        "default",
        "minimal"
      ]
    },
    "search": {
      "default": {
        "enabled": false
      },
      "type": "object",
      "properties": {
        "enabled": {
          "default": false,
          "type": "boolean"
        }
      },
      "required": [
        "enabled"
      ],
      "additionalProperties": false
    },
    "customCss": {
      "type": "string"
    },
    "routes": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string"
          },
          "source": {
            "type": "string"
          },
          "meta": {
            "type": "object",
            "propertyNames": {
              "type": "string"
            },
            "additionalProperties": {}
          }
        },
        "required": [
          "path",
          "source"
        ],
        "additionalProperties": false
      }
    },
    "componentRoutes": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string"
          },
          "tag": {
            "type": "string"
          },
          "script": {
            "type": "string"
          },
          "title": {
            "type": "string"
          },
          "navCategory": {
            "type": "string"
          },
          "navOrder": {
            "type": "number"
          },
          "hidden": {
            "default": false,
            "type": "boolean"
          }
        },
        "required": [
          "path",
          "tag",
          "script",
          "hidden"
        ],
        "additionalProperties": false
      }
    },
    "evidenceGalleries": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "source": {
            "type": "string"
          },
          "path": {
            "type": "string"
          },
          "title": {
            "type": "string"
          },
          "description": {
            "type": "string"
          },
          "navCategory": {
            "type": "string"
          },
          "navOrder": {
            "type": "number"
          },
          "hidden": {
            "default": false,
            "type": "boolean"
          }
        },
        "required": [
          "source",
          "path",
          "hidden"
        ],
        "additionalProperties": false
      }
    },
    "sidebar": {
      "default": {
        "auto": true,
        "collapsedDepth": 1,
        "exclude": []
      },
      "type": "object",
      "properties": {
        "auto": {
          "default": true,
          "type": "boolean"
        },
        "collapsedDepth": {
          "default": 1,
          "type": "integer",
          "minimum": -9007199254740991,
          "maximum": 9007199254740991
        },
        "exclude": {
          "default": [],
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      },
      "required": [
        "auto",
        "collapsedDepth",
        "exclude"
      ],
      "additionalProperties": false
    },
    "toc": {
      "default": {
        "enabled": true,
        "minDepth": 2,
        "maxDepth": 4
      },
      "type": "object",
      "properties": {
        "enabled": {
          "default": true,
          "type": "boolean"
        },
        "minDepth": {
          "default": 2,
          "type": "integer",
          "minimum": -9007199254740991,
          "maximum": 9007199254740991
        },
        "maxDepth": {
          "default": 4,
          "type": "integer",
          "minimum": -9007199254740991,
          "maximum": 9007199254740991
        }
      },
      "required": [
        "enabled",
        "minDepth",
        "maxDepth"
      ],
      "additionalProperties": false
    },
    "markdown": {
      "default": {
        "gfm": true,
        "smartypants": true,
        "shikiTheme": "github-dark"
      },
      "type": "object",
      "properties": {
        "gfm": {
          "default": true,
          "type": "boolean"
        },
        "smartypants": {
          "default": true,
          "type": "boolean"
        },
        "shikiTheme": {
          "default": "github-dark",
          "type": "string"
        }
      },
      "required": [
        "gfm",
        "smartypants",
        "shikiTheme"
      ],
      "additionalProperties": false
    }
  },
  "required": [
    "siteName",
    "outputDir",
    "basePath",
    "exclude",
    "theme",
    "search",
    "sidebar",
    "toc",
    "markdown"
  ],
  "additionalProperties": false
}
```

### scripts/next-version.mjs

```javascript
#!/usr/bin/env node
/**
 * Resolve the next version to publish.
 *
 *   node scripts/next-version.mjs <publishedVersion|none> <localVersion>
 *
 * The npm registry is the source of truth: the next version is normally the
 * published version with its patch incremented. If the local package.json has
 * been manually raised higher than that (a deliberate minor or major release),
 * the local version wins instead.
 */

/** Parse "1.2.3" into [1, 2, 3]. Returns null when malformed. */
function parse(version) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(version.trim());
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/** Numeric semver ordering: negative when a < b, positive when a > b. */
function compare(a, b) {
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

function main(argv) {
  const [publishedRaw, localRaw] = argv;
  if (!publishedRaw || !localRaw) {
    throw new Error("usage: next-version.mjs <published|none> <local>");
  }

  const local = parse(localRaw);
  if (!local) throw new Error(`invalid local version: ${localRaw}`);

  // Never published yet: ship the local version untouched.
  if (publishedRaw.trim() === "none") return localRaw.trim();

  const published = parse(publishedRaw);
  if (!published) throw new Error(`invalid published version: ${publishedRaw}`);

  const candidate = [published[0], published[1], published[2] + 1];
  return compare(local, candidate) > 0 ? localRaw.trim() : candidate.join(".");
}

try {
  process.stdout.write(main(process.argv.slice(2)));
} catch (err) {
  process.stderr.write(`[next-version] ${err.message}\n`);
  process.exit(1);
}
```

### src/assets.ts

```typescript
import { createRequire } from "node:module";
import path from "node:path";
import type { ResolvedConfig } from "./config.js";
import { GALLERY_JS, GALLERY_JS_FILENAME } from "./evidence/client-script.js";
import { GALLERY_CSS, GALLERY_CSS_FILENAME } from "./evidence/styles.js";
import type { FileNode, ParsedMarkdown } from "./types.js";
import { copyFileEnsured, exists, outputFile } from "./utils/fs.js";
import { outFileFor } from "./utils/path.js";

const require = createRequire(import.meta.url);

/**
 * Copy media referenced from markdown (images, video, PDFs, …) into
 * `<output>/assets/media/`, mirroring their location relative to the project
 * root. The parser has already rewritten the HTML to point at these paths.
 */
export async function copyAssets(
  items: { file: FileNode; parsed: ParsedMarkdown }[],
  config: ResolvedConfig,
): Promise<void> {
  const copied = new Set<string>();
  for (const { parsed } of items) {
    for (const { source, dest } of parsed.assets) {
      if (copied.has(dest)) continue;
      copied.add(dest);
      if (!(await exists(source))) continue;
      await copyFileEnsured(source, path.join(config.outputDirAbs, dest));
    }
  }
}

/**
 * Copy the self-contained mermaid runtime bundle into `<output>/assets/`.
 * Called once per build when at least one page contains a mermaid diagram.
 */
export async function copyMermaidRuntime(config: ResolvedConfig): Promise<void> {
  const src = require.resolve("mermaid/dist/mermaid.min.js");
  const dest = path.join(config.outputDirAbs, "assets", "mermaid.min.js");
  await copyFileEnsured(src, dest);
}

/** Copy each component route's bundle next to that route's index.html. */
export async function copyComponentScripts(
  files: FileNode[],
  config: ResolvedConfig,
): Promise<void> {
  for (const file of files) {
    if (!file.component) continue;
    const outDir = path.dirname(path.join(config.outputDirAbs, outFileFor(file.routePath)));
    await copyFileEnsured(
      file.component.scriptSourceAbs,
      path.join(outDir, file.component.scriptFileName),
    );
  }
}

/** Copy every image referenced by each gallery's manifest next to its index.html. */
export async function copyEvidenceAssets(files: FileNode[], config: ResolvedConfig): Promise<void> {
  for (const file of files) {
    if (!file.evidence) continue;
    const outDir = path.dirname(path.join(config.outputDirAbs, outFileFor(file.routePath)));
    const seen = new Set<string>();
    for (const entry of file.evidence.manifest.evidence) {
      for (const shot of Object.values(entry.browsers)) {
        if (seen.has(shot.file)) continue;
        seen.add(shot.file);
        const srcAbs = path.resolve(file.evidence.sourceDirAbs, shot.file);
        if (!(await exists(srcAbs))) {
          console.warn(
            `[static-docs] missing evidence image: ${shot.file} (gallery ${file.routePath})`,
          );
          continue;
        }
        await copyFileEnsured(srcAbs, path.join(outDir, shot.file));
      }
    }
  }
}

/** Emit the gallery client JS and CSS next to each gallery route's index.html. */
export async function copyEvidenceRuntime(
  files: FileNode[],
  config: ResolvedConfig,
): Promise<void> {
  for (const file of files) {
    if (!file.evidence) continue;
    const outDir = path.dirname(path.join(config.outputDirAbs, outFileFor(file.routePath)));
    await outputFile(path.join(outDir, GALLERY_JS_FILENAME), GALLERY_JS);
    await outputFile(path.join(outDir, GALLERY_CSS_FILENAME), GALLERY_CSS);
  }
}
```

### src/builder.ts

```typescript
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
```

### src/cli.ts

```typescript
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
```

### src/config.ts

```typescript
import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

export const RouteSchema = z.object({
  path: z.string(),
  source: z.string(),
  meta: z.record(z.string(), z.unknown()).optional(),
});

/**
 * A custom element tag must contain a hyphen, start with an ASCII letter, and
 * contain no whitespace or HTML-significant characters. The hyphen rule is the
 * HTML spec requirement; the character restrictions also stop a config value
 * from breaking out of the tag it is interpolated into.
 */
export function isValidCustomElementTag(tag: string): boolean {
  return /^[a-z][a-z0-9]*(-[a-z0-9]+)+$/.test(tag);
}

export const ComponentRouteSchema = z.object({
  path: z.string(),
  tag: z.string().refine(isValidCustomElementTag, {
    message:
      'must be a valid custom element name: lowercase, containing a hyphen (e.g. "my-workbench")',
  }),
  script: z.string(),
  title: z.string().optional(),
  navCategory: z.string().optional(),
  navOrder: z.number().optional(),
  hidden: z.boolean().default(false),
});

export type ComponentRoute = z.infer<typeof ComponentRouteSchema>;

export const EvidenceGallerySchema = z.object({
  source: z.string(),
  path: z.string(),
  title: z.string().optional(),
  description: z.string().optional(),
  navCategory: z.string().optional(),
  navOrder: z.number().optional(),
  hidden: z.boolean().default(false),
});

export type EvidenceGallery = z.infer<typeof EvidenceGallerySchema>;

export const VersionSchema = z.union([
  z.string(),
  z.object({
    file: z.string(),
    field: z.string().default("version"),
  }),
]);

export const ConfigSchema = z.object({
  $schema: z.string().optional(),
  siteName: z.string().default("Documentation"),
  outputDir: z.string().default("./docs-build"),
  basePath: z.string().default("/"),
  version: VersionSchema.optional(),
  exclude: z.array(z.string()).default([]),
  theme: z.enum(["default", "minimal"]).default("default"),
  search: z.object({ enabled: z.boolean().default(false) }).default({ enabled: false }),
  customCss: z.string().optional(),
  routes: z.array(RouteSchema).optional(),
  componentRoutes: z.array(ComponentRouteSchema).optional(),
  evidenceGalleries: z.array(EvidenceGallerySchema).optional(),
  sidebar: z
    .object({
      auto: z.boolean().default(true),
      collapsedDepth: z.number().int().default(1),
      exclude: z.array(z.string()).default([]),
    })
    .default({ auto: true, collapsedDepth: 1, exclude: [] }),
  toc: z
    .object({
      enabled: z.boolean().default(true),
      minDepth: z.number().int().default(2),
      maxDepth: z.number().int().default(4),
    })
    .default({ enabled: true, minDepth: 2, maxDepth: 4 }),
  markdown: z
    .object({
      gfm: z.boolean().default(true),
      smartypants: z.boolean().default(true),
      shikiTheme: z.string().default("github-dark"),
    })
    .default({ gfm: true, smartypants: true, shikiTheme: "github-dark" }),
});

export type Config = z.infer<typeof ConfigSchema>;

export interface ResolvedConfig extends Config {
  rootDir: string; // dir containing the config file
  outputDirAbs: string; // absolute output dir
  versionString?: string; // resolved documentation version, if any
}

export async function loadConfig(configPath: string): Promise<ResolvedConfig> {
  const abs = path.resolve(configPath);
  const rootDir = path.dirname(abs);
  let raw: unknown = {};
  try {
    raw = JSON.parse(await readFile(abs, "utf8"));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      throw new Error(`Config not found: ${abs}`);
    }
    throw new Error(`Failed to parse config ${abs}: ${(err as Error).message}`);
  }
  const parsed = ConfigSchema.safeParse(raw);
  if (!parsed.success) {
    const msg = parsed.error.issues
      .map((i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`)
      .join("\n");
    throw new Error(`Invalid config:\n${msg}`);
  }
  const cfg = parsed.data;
  return {
    ...cfg,
    rootDir,
    outputDirAbs: path.resolve(rootDir, cfg.outputDir),
    versionString: await resolveVersion(cfg.version, rootDir),
  };
}

async function resolveVersion(
  version: Config["version"],
  rootDir: string,
): Promise<string | undefined> {
  if (version === undefined) return undefined;
  if (typeof version === "string") {
    const v = version.trim();
    return v || undefined;
  }
  const fileAbs = path.resolve(rootDir, version.file);
  try {
    const data = JSON.parse(await readFile(fileAbs, "utf8"));
    const value = data?.[version.field];
    if (typeof value === "string" && value.trim()) return value.trim();
    console.warn(
      `[static-docs] version: field "${version.field}" not found or not a string in ${version.file}`,
    );
    return undefined;
  } catch {
    console.warn(`[static-docs] version: could not read ${version.file}`);
    return undefined;
  }
}

export function toJsonSchema(): unknown {
  return z.toJSONSchema(ConfigSchema);
}
```

### src/evidence/client-script.ts

```typescript
export const GALLERY_JS_FILENAME = "evidence-gallery.js";

/**
 * Client runtime for evidence gallery pages. Plain script (no modules) so it
 * works when opened from file:// as well. Contract: see render.ts for the
 * data-ev-* attributes this script drives.
 */
export const GALLERY_JS = `(function () {
  "use strict";

  function currentId() {
    return decodeURIComponent(location.hash.replace(/^#/, ""));
  }

  function modalFor(id) {
    if (!id) return null;
    return document.querySelector('.ev-modal[data-ev-id="' + CSS.escape(id) + '"]');
  }

  function syncFromHash() {
    var id = currentId();
    var anyOpen = false;
    document.querySelectorAll(".ev-modal").forEach(function (m) {
      var open = m.getAttribute("data-ev-id") === id;
      m.toggleAttribute("hidden", !open);
      if (open) anyOpen = true;
    });
    document.body.classList.toggle("ev-locked", anyOpen);
  }

  function closeModals() {
    document.querySelectorAll(".ev-modal").forEach(function (m) {
      m.setAttribute("hidden", "");
    });
    document.body.classList.remove("ev-locked");
    if (location.hash) {
      history.replaceState(null, "", location.pathname + location.search);
    }
  }

  function switchBrowser(tab) {
    var modal = tab.closest(".ev-modal");
    if (!modal) return;
    modal.querySelectorAll(".ev-tab").forEach(function (t) {
      t.classList.toggle("is-active", t === tab);
    });
    var shot = modal.querySelector(".ev-modal-shot");
    if (!shot) return;
    var img = shot.querySelector("img");
    var file = tab.getAttribute("data-ev-browser");
    var missing = tab.getAttribute("data-ev-missing") === "1";
    if (img) {
      if (missing) {
        shot.innerHTML = '<div class="ev-missing">Screenshot missing: ' + file + "</div>";
      } else {
        img.setAttribute("src", file);
      }
    } else if (!missing) {
      shot.innerHTML = "<img src=\\"" + file + "\\" alt=\\"\\">";
    }
  }

  function applyFilter(btn) {
    var value = btn.getAttribute("data-ev-filter");
    document.querySelectorAll(".ev-filter").forEach(function (b) {
      b.classList.toggle("is-active", b === btn);
    });
    document.querySelectorAll(".ev-card").forEach(function (card) {
      var status = card.getAttribute("data-status");
      card.toggleAttribute("hidden", value !== "all" && status !== value);
    });
  }

  function copyPermalink(btn) {
    var id = btn.getAttribute("data-ev-copy");
    var url = location.origin + location.pathname + "#" + encodeURIComponent(id);
    var done = function () {
      var prev = btn.textContent;
      btn.textContent = "Copied!";
      setTimeout(function () { btn.textContent = prev; }, 1500);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done, done);
    } else {
      done();
    }
  }

  document.addEventListener("click", function (ev) {
    var t = ev.target;
    if (!(t instanceof Element)) return;
    var opener = t.closest("[data-ev-open]");
    if (opener) {
      location.hash = encodeURIComponent(opener.getAttribute("data-ev-open"));
      return;
    }
    if (t.closest("[data-ev-close]")) { closeModals(); return; }
    var tab = t.closest(".ev-tab");
    if (tab) { switchBrowser(tab); return; }
    var filter = t.closest(".ev-filter");
    if (filter) { applyFilter(filter); return; }
    var copy = t.closest("[data-ev-copy]");
    if (copy) { copyPermalink(copy); }
  });

  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape") closeModals();
  });

  window.addEventListener("hashchange", syncFromHash);
  syncFromHash();
})();
`;
```

### src/evidence/manifest.ts

```typescript
import { readFile } from "node:fs/promises";
import { z } from "zod";

/** Canonical file name of the evidence manifest inside a gallery source directory. */
export const EVIDENCE_MANIFEST_FILENAME = "manifest.json";

export const EvidenceStatusSchema = z.enum(["passed", "failed", "flaky", "skipped"]);

export type EvidenceStatus = z.infer<typeof EvidenceStatusSchema>;

export const BrowserShotSchema = z.object({
  file: z.string().min(1),
  status: EvidenceStatusSchema,
});

export const EvidenceEntrySchema = z.looseObject({
  id: z.string().min(1),
  // Optional since 0.2.0: entries without annotations render a "Metadata missing" badge.
  title: z.string().min(1).optional(),
  shows: z.string().min(1).optional(),
  proves: z.string().min(1).optional(),
  spec: z.string().optional(),
  test: z.string().optional(),
  status: EvidenceStatusSchema,
  browsers: z.record(z.string(), BrowserShotSchema),
});

export const EvidenceManifestSchema = z.looseObject({
  $schema: z.string().optional(),
  generatedAt: z.string().min(1),
  evidence: z.array(EvidenceEntrySchema),
});

export type BrowserShot = z.infer<typeof BrowserShotSchema>;
export type EvidenceEntry = z.infer<typeof EvidenceEntrySchema>;
export type EvidenceManifest = z.infer<typeof EvidenceManifestSchema>;

/** JSON Schema (draft 2020-12) describing the evidence manifest format. */
export function toEvidenceManifestJsonSchema(): unknown {
  return z.toJSONSchema(EvidenceManifestSchema);
}

/** Load and validate an evidence manifest; throws with actionable messages. */
export async function loadEvidenceManifest(manifestPath: string): Promise<EvidenceManifest> {
  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(manifestPath, "utf8"));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      throw new Error(`Evidence manifest not found: ${manifestPath}`);
    }
    throw new Error(`Failed to parse evidence manifest ${manifestPath}: ${(err as Error).message}`);
  }
  const parsed = EvidenceManifestSchema.safeParse(raw);
  if (!parsed.success) {
    const msg = parsed.error.issues
      .map((i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`)
      .join("\n");
    throw new Error(`Invalid evidence manifest ${manifestPath}:\n${msg}`);
  }
  const seen = new Set<string>();
  for (const entry of parsed.data.evidence) {
    if (seen.has(entry.id)) {
      throw new Error(
        `Invalid evidence manifest ${manifestPath}: duplicate evidence id "${entry.id}"`,
      );
    }
    seen.add(entry.id);
  }
  return parsed.data;
}
```

### src/evidence/render.ts

```typescript
import path from "node:path";
import type { ResolvedConfig } from "../config.js";
import { htmlShell } from "../renderer/layout.js";
import { renderSidebar } from "../renderer/sidebar.js";
import type { FileNode, NavNode } from "../types.js";
import { exists } from "../utils/fs.js";
import { withBase } from "../utils/path.js";
import { GALLERY_JS_FILENAME } from "./client-script.js";
import type { EvidenceEntry, EvidenceManifest } from "./manifest.js";
import { GALLERY_CSS_FILENAME } from "./styles.js";

export interface EvidencePageContext {
  file: FileNode;
  navTree: NavNode[];
  config: ResolvedConfig;
  assetVersion?: string;
  searchIndex?: string;
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function firstShotFile(entry: EvidenceEntry): string | undefined {
  return Object.values(entry.browsers)[0]?.file;
}

async function missingImages(
  sourceDirAbs: string,
  manifest: EvidenceManifest,
): Promise<Set<string>> {
  const files = new Set<string>();
  for (const entry of manifest.evidence) {
    for (const shot of Object.values(entry.browsers)) files.add(shot.file);
  }
  const missing = new Set<string>();
  for (const f of files) {
    if (!(await exists(path.join(sourceDirAbs, f)))) missing.add(f);
  }
  return missing;
}

type EvidenceStatus = EvidenceEntry["status"];

const STATUS_ORDER: EvidenceStatus[] = ["passed", "failed", "flaky", "skipped"];

function badge(status: EvidenceStatus): string {
  return `<span class="ev-badge ev-badge-${status}">${status}</span>`;
}

/** Entries without annotations fall back to their id as the display title. */
function entryTitle(entry: EvidenceEntry): string {
  const title = entry.title ?? "";
  return title.trim() ? title : entry.id;
}

function hasMetadata(entry: EvidenceEntry): boolean {
  return Boolean(entry.title?.trim() || entry.shows?.trim() || entry.proves?.trim());
}

function metadataBadge(entry: EvidenceEntry): string {
  return hasMetadata(entry)
    ? ""
    : `<span class="ev-badge ev-badge-meta-missing">Metadata missing</span>`;
}

function thumbHtml(file: string | undefined, missing: Set<string>, title: string): string {
  if (file && !missing.has(file)) {
    return `<img src="${esc(file)}" alt="${esc(title)}" loading="lazy">`;
  }
  const label = file ? `Screenshot missing: ${esc(file)}` : "No screenshot";
  return `<div class="ev-missing">${label}</div>`;
}

function cardHtml(entry: EvidenceEntry, missing: Set<string>): string {
  const title = entryTitle(entry);
  const shows = entry.shows?.trim() ? entry.shows : undefined;
  return `<button type="button" class="ev-card" data-ev-open="${esc(entry.id)}" data-status="${entry.status}">
  <div class="ev-thumb">${thumbHtml(firstShotFile(entry), missing, title)}</div>
  <div class="ev-card-body">
    <p class="ev-card-title">${esc(title)}</p>
    ${badge(entry.status)}
    ${metadataBadge(entry)}
    ${shows ? `<p class="ev-card-shows">${esc(shows)}</p>` : ""}
  </div>
</button>`;
}

function modalHtml(entry: EvidenceEntry, missing: Set<string>): string {
  const title = entryTitle(entry);
  const shows = entry.shows?.trim() ? entry.shows : undefined;
  const proves = entry.proves?.trim() ? entry.proves : undefined;
  const tabs = Object.entries(entry.browsers)
    .map(([name, shot], i) => {
      const miss = missing.has(shot.file) ? ' data-ev-missing="1"' : "";
      return `<button type="button" class="ev-tab${i === 0 ? " is-active" : ""}" data-ev-browser="${esc(shot.file)}"${miss}>${esc(name)} ${badge(shot.status)}</button>`;
    })
    .join("\n    ");
  const refs = [
    shows ? `<dt>Shows</dt><dd>${esc(shows)}</dd>` : "",
    proves ? `<dt>Proves</dt><dd>${esc(proves)}</dd>` : "",
    entry.spec ? `<dt>Spec</dt><dd><code>${esc(entry.spec)}</code></dd>` : "",
    entry.test ? `<dt>Test</dt><dd>${esc(entry.test)}</dd>` : "",
  ].join("\n    ");
  return `<div class="ev-modal" data-ev-id="${esc(entry.id)}" hidden>
  <button type="button" class="ev-modal-backdrop" data-ev-close aria-label="Close"></button>
  <div class="ev-modal-panel" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="ev-modal-head">
      <h2 class="ev-modal-title">${esc(title)}</h2>
      <button type="button" class="ev-modal-close" data-ev-close aria-label="Close">&times;</button>
    </div>
    ${badge(entry.status)}
    ${metadataBadge(entry)}
    <div class="ev-tabs">
    ${tabs}
    </div>
    <div class="ev-modal-shot">${thumbHtml(firstShotFile(entry), missing, title)}</div>
    <dl class="ev-prose">
    ${refs}
    </dl>
    <div class="ev-modal-actions">
      <button type="button" class="ev-copy" data-ev-copy="${esc(entry.id)}">Copy permalink</button>
    </div>
  </div>
</div>`;
}

/** Render an evidence-gallery route as a full HTML page. */
export async function renderEvidencePage(ctx: EvidencePageContext): Promise<string> {
  const { file, navTree, config, assetVersion } = ctx;
  const spec = file.evidence;
  if (!spec) {
    throw new Error(`renderEvidencePage: ${file.routePath} has no evidence spec`);
  }

  const missing = await missingImages(spec.sourceDirAbs, spec.manifest);
  const entries = spec.manifest.evidence;
  const counts = new Map<EvidenceStatus, number>();
  for (const e of entries) counts.set(e.status, (counts.get(e.status) ?? 0) + 1);
  const count = (s: EvidenceStatus): number => counts.get(s) ?? 0;
  // passed/failed stay visible for continuity; flaky/skipped appear when present.
  const visible = STATUS_ORDER.filter((s) => count(s) > 0 || s === "passed" || s === "failed");
  const summary = visible.map((s) => `<strong>${count(s)}</strong> ${s}`).join(" &middot; ");
  const filters = ["all", ...visible]
    .map(
      (f) =>
        `<button type="button" class="ev-filter${f === "all" ? " is-active" : ""}" data-ev-filter="${f}">${f === "all" ? "All" : f.charAt(0).toUpperCase() + f.slice(1)}</button>`,
    )
    .join("\n  ");

  const contentHtml = `<div class="ev-gallery">
<p class="ev-summary"><strong>${entries.length}</strong> evidence &middot; ${summary} &middot; generated <time datetime="${esc(spec.manifest.generatedAt)}">${esc(spec.manifest.generatedAt)}</time></p>
<div class="ev-filters">
  ${filters}
</div>
<div class="ev-grid">
${entries.map((e) => cardHtml(e, missing)).join("\n")}
</div>
${entries.map((e) => modalHtml(e, missing)).join("\n")}
</div>`;

  const v = assetVersion ? `?v=${assetVersion}` : "";
  const routeBase = withBase(file.routePath, config.basePath);

  return htmlShell({
    title: String(file.frontmatter.title ?? config.siteName),
    siteName: config.siteName,
    description: file.frontmatter.description ? String(file.frontmatter.description) : undefined,
    basePath: config.basePath,
    contentHtml,
    sidebarHtml: renderSidebar(navTree, file.routePath, config.basePath),
    tocHtml: "",
    showToc: false,
    assetVersion,
    searchIndex: ctx.searchIndex,
    version: config.versionString,
    fullBleed: true,
    headExtra: `<link rel="stylesheet" href="${esc(`${routeBase}/${GALLERY_CSS_FILENAME}`)}${v}">`,
    bodyScript: `<script src="${esc(`${routeBase}/${GALLERY_JS_FILENAME}`)}${v}" defer></script>`,
  });
}
```

### src/evidence/styles.ts

```typescript
export const GALLERY_CSS_FILENAME = "evidence-gallery.css";

/** Standalone gallery styles (ev-* classes), independent of the Tailwind theme. */
export const GALLERY_CSS = `.ev-gallery { font-family: inherit; }
.ev-summary { display: flex; flex-wrap: wrap; gap: 1rem; align-items: baseline; margin-bottom: 1rem; color: #475569; }
.ev-summary strong { color: #0f172a; }
.ev-filters { display: flex; gap: 0.5rem; margin-bottom: 1.25rem; }
.ev-filter { border: 1px solid #cbd5e1; background: #fff; color: #334155; border-radius: 9999px; padding: 0.25rem 0.9rem; font-size: 0.85rem; cursor: pointer; }
.ev-filter.is-active { background: #0f172a; color: #fff; border-color: #0f172a; }
.ev-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 1rem; }
.ev-card { text-align: left; border: 1px solid #e2e8f0; border-radius: 0.5rem; background: #fff; padding: 0; cursor: pointer; overflow: hidden; transition: box-shadow 0.15s; }
.ev-card:hover { box-shadow: 0 4px 12px rgba(15, 23, 42, 0.12); }
.ev-thumb { aspect-ratio: 16 / 10; background: #f1f5f9; display: flex; align-items: center; justify-content: center; overflow: hidden; }
.ev-thumb img { width: 100%; height: 100%; object-fit: cover; }
.ev-card-body { padding: 0.75rem 0.9rem; }
.ev-card-title { font-weight: 600; color: #0f172a; margin: 0 0 0.25rem; font-size: 0.95rem; }
.ev-card-shows { color: #64748b; font-size: 0.8rem; margin: 0.35rem 0 0; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.ev-badge { display: inline-block; font-size: 0.7rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; border-radius: 9999px; padding: 0.1rem 0.55rem; }
.ev-badge-passed { background: #dcfce7; color: #166534; }
.ev-badge-failed { background: #fee2e2; color: #991b1b; }
.ev-badge-flaky { background: #fef3c7; color: #92400e; }
.ev-badge-skipped { background: #e2e8f0; color: #475569; }
.ev-badge-meta-missing { background: #f8fafc; color: #64748b; border: 1px dashed #cbd5e1; }
.ev-missing { color: #b91c1c; background: #fef2f2; border: 1px dashed #fca5a5; border-radius: 0.375rem; padding: 2rem 1rem; text-align: center; font-size: 0.85rem; width: 100%; }
.ev-modal { position: fixed; inset: 0; z-index: 100; display: flex; align-items: center; justify-content: center; padding: 1.5rem; }
.ev-modal[hidden] { display: none; }
.ev-modal-backdrop { position: absolute; inset: 0; background: rgba(15, 23, 42, 0.6); border: 0; padding: 0; cursor: pointer; }
.ev-modal-panel { position: relative; background: #fff; border-radius: 0.75rem; max-width: 960px; width: 100%; max-height: 90vh; overflow-y: auto; padding: 1.5rem 1.75rem; box-shadow: 0 20px 50px rgba(15, 23, 42, 0.3); }
.ev-modal-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; margin-bottom: 0.75rem; }
.ev-modal-title { margin: 0; font-size: 1.25rem; color: #0f172a; }
.ev-modal-close { border: 0; background: transparent; font-size: 1.4rem; line-height: 1; cursor: pointer; color: #64748b; }
.ev-modal-close:hover { color: #0f172a; }
.ev-tabs { display: flex; flex-wrap: wrap; gap: 0.5rem; margin: 0.75rem 0; }
.ev-tab { border: 1px solid #cbd5e1; background: #fff; border-radius: 0.375rem; padding: 0.3rem 0.7rem; font-size: 0.8rem; cursor: pointer; display: inline-flex; gap: 0.4rem; align-items: center; }
.ev-tab.is-active { border-color: #0f172a; box-shadow: inset 0 0 0 1px #0f172a; }
.ev-modal-shot img { width: 100%; border: 1px solid #e2e8f0; border-radius: 0.375rem; }
.ev-prose dt { font-weight: 600; color: #0f172a; margin-top: 0.9rem; font-size: 0.85rem; }
.ev-prose dd { margin: 0.2rem 0 0; color: #334155; font-size: 0.9rem; }
.ev-prose code { background: #f1f5f9; border-radius: 0.25rem; padding: 0.1rem 0.35rem; font-size: 0.8rem; }
.ev-modal-actions { margin-top: 1.25rem; display: flex; justify-content: flex-end; }
.ev-copy { border: 1px solid #cbd5e1; background: #fff; border-radius: 0.375rem; padding: 0.4rem 0.9rem; font-size: 0.85rem; cursor: pointer; }
.ev-copy:hover { background: #f8fafc; }
body.ev-locked { overflow: hidden; }
`;
```

### src/globals.d.ts

```typescript
/** Replaced at build time by tsup with the version from package.json. */
declare const __PKG_VERSION__: string;
```

### src/index.ts

```typescript
export type { BuildResult } from "./builder.js";
export { build } from "./builder.js";
export type { Config, ResolvedConfig } from "./config.js";
export { ConfigSchema, loadConfig, toJsonSchema } from "./config.js";
export type {
  BrowserShot,
  EvidenceEntry,
  EvidenceManifest,
  EvidenceStatus,
} from "./evidence/manifest.js";
export {
  BrowserShotSchema,
  EVIDENCE_MANIFEST_FILENAME,
  EvidenceEntrySchema,
  EvidenceManifestSchema,
  EvidenceStatusSchema,
  loadEvidenceManifest,
  toEvidenceManifestJsonSchema,
} from "./evidence/manifest.js";
export { resolveRoutes } from "./router.js";
export type { ServeOptions, StaticHandlerOptions } from "./server.js";
export { createStaticHandler, serve } from "./server.js";
export type {
  ComponentSpec,
  FileNode,
  Frontmatter,
  NavNode,
  ParsedMarkdown,
  TocEntry,
} from "./types.js";
export const version = __PKG_VERSION__;
```

### src/nav.ts

```typescript
import type { FileNode, NavNode } from "./types.js";

function titleFor(node: FileNode): string {
  if (node.frontmatter.title) return String(node.frontmatter.title);
  const segs = node.routePath.split("/").filter(Boolean);
  const last = segs[segs.length - 1] ?? "Home";
  return humanize(last);
}

function humanize(s: string): string {
  return s.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function orderFor(file: FileNode): number {
  if (typeof file.frontmatter.navOrder === "number") {
    return file.frontmatter.navOrder;
  }
  return file.routePath === "/" ? -1 : 0;
}

/**
 * Build a directory-grouped nav tree.
 *
 * - `navCategory` frontmatter overrides directory grouping (flat category).
 * - A folder's index page (README/index, whose route equals the folder path)
 *   is merged into the folder node itself, so the folder header becomes the
 *   clickable link instead of appearing as a confusing duplicate sibling.
 */
export function buildNavTree(files: FileNode[]): NavNode[] {
  const root: NavNode = { title: "", order: 0, children: [] };
  const dirNodes = new Map<string, NavNode>(); // key: "packages/download-list"

  /** Ensure a chain of directory nodes exists; returns the deepest one. */
  function ensureDir(segs: string[]): NavNode {
    let cursor = root;
    let key = "";
    for (const seg of segs) {
      key = key ? `${key}/${seg}` : seg;
      let child = dirNodes.get(key);
      if (!child) {
        child = { title: humanize(seg), order: 0, children: [] };
        dirNodes.set(key, child);
        cursor.children.push(child);
      }
      cursor = child;
    }
    return cursor;
  }

  function ensureCategory(name: string): NavNode {
    let child = root.children.find(
      (c) => !c.routePath && c.title.toLowerCase() === name.toLowerCase(),
    );
    if (!child) {
      child = { title: name, order: 0, children: [] };
      root.children.push(child);
    }
    return child;
  }

  const visible = files.filter((f) => !f.frontmatter.hidden);

  // Pass 1: create every directory node so index detection works regardless
  // of the order files are processed in.
  for (const file of visible) {
    if (file.frontmatter.navCategory) continue;
    const segs = file.routePath.split("/").filter(Boolean);
    ensureDir(segs.slice(0, -1));
  }

  // Pass 2: place each file, merging folder-index pages into their folder node.
  for (const file of visible) {
    const segs = file.routePath.split("/").filter(Boolean);

    if (file.frontmatter.navCategory) {
      const cat = ensureCategory(String(file.frontmatter.navCategory));
      cat.children.push({
        title: titleFor(file),
        routePath: file.routePath,
        order: orderFor(file),
        children: [],
      });
      continue;
    }

    const key = segs.join("/");
    const dir = dirNodes.get(key);
    if (dir) {
      // This file is the index of an existing folder: make the folder clickable.
      dir.routePath = file.routePath;
      dir.order = orderFor(file);
      if (file.frontmatter.title) dir.title = String(file.frontmatter.title);
      continue;
    }

    ensureDir(segs.slice(0, -1)).children.push({
      title: titleFor(file),
      routePath: file.routePath,
      order: orderFor(file),
      children: [],
    });
  }

  sortTree(root);
  return root.children;
}

function sortTree(node: NavNode): void {
  node.children.sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order;
    return a.title.localeCompare(b.title);
  });
  node.children.forEach(sortTree);
}
```

### src/parser/index.ts

```typescript
import { readFile } from "node:fs/promises";
import path from "node:path";
import rehypeAutolinkHeadings from "rehype-autolink-headings";
import rehypePrettyCode, { type Options as PrettyCodeOptions } from "rehype-pretty-code";
import rehypeSlug from "rehype-slug";
import rehypeStringify from "rehype-stringify";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import remarkSmartypants from "remark-smartypants";
import { unified } from "unified";
import type { ResolvedConfig } from "../config.js";
import type { AssetRef, FileNode, ParsedMarkdown, SearchSection, TocEntry } from "../types.js";
import { rehypeRewriteLinks } from "./links.js";
import { type MermaidState, rehypeMermaid } from "./mermaid.js";
import { extractMeta } from "./meta.js";
import { rehypeCollectSearch } from "./search.js";
import { nestToc, rehypeCollectToc } from "./toc.js";

/** No-op unified plugin used to conditionally skip remark plugins. */
function noop() {
  return () => {};
}

export async function parseMarkdown(
  file: FileNode,
  config: ResolvedConfig,
  routesBySource: ReadonlyMap<string, string>,
): Promise<ParsedMarkdown> {
  const raw = await readFile(file.sourcePath, "utf8");
  const { data: frontmatter } = extractMeta(raw);

  const tocFlat: TocEntry[] = [];
  const searchSections: SearchSection[] | undefined = config.search.enabled ? [] : undefined;
  const assets: AssetRef[] = [];
  const mermaidState: MermaidState = { found: false };

  const gfm = config.markdown.gfm ? remarkGfm : noop;
  const smart = config.markdown.smartypants ? remarkSmartypants : noop;

  const processor = unified()
    .use(remarkParse)
    .use(remarkFrontmatter, ["yaml"])
    .use(gfm)
    .use(smart)
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeSlug)
    .use(rehypeCollectSearch, searchSections)
    .use(rehypeAutolinkHeadings, { behavior: "wrap" })
    .use(rehypeMermaid, mermaidState)
    .use(rehypePrettyCode, {
      theme: config.markdown.shikiTheme as PrettyCodeOptions["theme"],
      keepBackground: true,
    })
    .use(rehypeCollectToc, {
      minDepth: config.toc.minDepth,
      maxDepth: config.toc.maxDepth,
      collect: tocFlat,
    })
    .use(rehypeRewriteLinks, {
      routesBySource,
      basePath: config.basePath,
      sourceDirAbs: path.dirname(file.sourcePath),
      rootDirAbs: config.rootDir,
      sourceLabel: file.relativePath,
      assets,
    })
    .use(rehypeStringify, { allowDangerousHtml: true });

  const fileVal = await processor.process(raw);
  return {
    html: String(fileVal),
    searchSections,
    toc: nestToc(tocFlat),
    frontmatter,
    assets,
    hasMermaid: mermaidState.found,
  };
}
```

### src/parser/links.ts

```typescript
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import type { Element, Root } from "hast";
import { visit } from "unist-util-visit";
import type { AssetRef } from "../types.js";
import { withBase } from "../utils/path.js";

export interface LinkOptions {
  routesBySource: ReadonlyMap<string, string>;
  basePath: string;
  sourceDirAbs: string;
  /** Absolute project root; assets inside it keep their relative layout. */
  rootDirAbs?: string;
  /** Source label used in warnings. */
  sourceLabel?: string;
  assets: AssetRef[]; // collect referenced local assets
}

const EXTERNAL = /^([a-z][a-z0-9+.-]*:)?\/\//i;
const SCHEME = /^[a-z][a-z0-9+.-]*:/i;
const ASSET_EXT = /\.(png|jpe?g|gif|svg|webp|avif|ico|bmp|pdf|mp4|webm|ogg|mp3|wav)$/i;

/** Output dir (relative to the build root) where referenced media is emitted. */
export const MEDIA_DIR = "assets/media";

function isLocal(url: string): boolean {
  return !EXTERNAL.test(url) && !SCHEME.test(url) && !url.startsWith("#") && !url.startsWith("/");
}

/**
 * Resolve a local asset reference to its absolute source path and the
 * output-relative destination it will be copied to. Returns undefined for
 * non-local URLs or when the source file does not exist.
 */
function planAsset(url: string, options: LinkOptions): { ref: AssetRef; url: string } | undefined {
  if (!isLocal(url)) return undefined;
  const match = /^([^?#]*)([?#].*)?$/.exec(url);
  const pathPart = match?.[1] ?? url;
  const suffix = match?.[2] ?? "";
  if (!ASSET_EXT.test(pathPart)) return undefined;
  let decoded = pathPart;
  try {
    decoded = decodeURI(pathPart);
  } catch {
    // keep raw
  }
  const source = path.resolve(options.sourceDirAbs, decoded);
  if (!existsSync(source)) {
    console.warn(
      `[static-docs] missing asset: ${pathPart}${options.sourceLabel ? ` (from ${options.sourceLabel})` : ""}`,
    );
    return undefined;
  }
  const root = options.rootDirAbs ?? options.sourceDirAbs;
  const rel = path.relative(root, source);
  let dest: string;
  if (rel && !rel.startsWith("..") && !path.isAbsolute(rel)) {
    dest = `${MEDIA_DIR}/${rel.split(path.sep).join("/")}`;
  } else {
    const hash = createHash("sha1").update(source).digest("hex").slice(0, 8);
    dest = `${MEDIA_DIR}/_external/${hash}/${path.basename(source)}`;
  }
  options.assets.push({ source, dest });
  return { ref: { source, dest }, url: encodeURI(withBase(dest, options.basePath)) + suffix };
}

function rewriteProp(node: Element, prop: string, options: LinkOptions): void {
  const value = node.properties?.[prop];
  if (typeof value !== "string") return;
  const planned = planAsset(value, options);
  if (planned && node.properties) node.properties[prop] = planned.url;
}

const RAW_ATTR =
  /(<(?:img|source|video|audio|a)\b[^>]*?\s(?:src|href|poster)\s*=\s*)(["'])(.*?)\2/gi;

export function rehypeRewriteLinks(options: LinkOptions) {
  return (tree: Root) => {
    visit(tree, (node) => {
      if (node.type === "raw") {
        // Inline HTML in markdown, e.g. <img src="./diagram.png" width="300">
        node.value = node.value.replace(
          RAW_ATTR,
          (all: string, pre: string, q: string, url: string) => {
            const planned = planAsset(url, options);
            return planned ? `${pre}${q}${planned.url}${q}` : all;
          },
        );
        return;
      }
      if (node.type !== "element") return;
      const el = node as Element;
      if (el.tagName === "a") {
        const href = el.properties?.href;
        if (typeof href !== "string") return;
        if (!isLocal(href)) return;
        const markdown = /^([^?#]+\.md)([?#].*)?$/i.exec(href);
        if (markdown) {
          let source: string;
          try {
            source = path.resolve(
              options.sourceDirAbs,
              decodeURIComponent(markdown[1]).replace(/\\/g, "/"),
            );
          } catch (error) {
            if (!(error instanceof URIError)) throw error;
            console.warn(
              `[static-docs] invalid Markdown link: ${href} (from ${options.sourceLabel})`,
            );
            return;
          }
          const route = options.routesBySource.get(source);
          if (route === undefined) {
            console.warn(
              `[static-docs] unpublished Markdown link: ${href} (from ${options.sourceLabel})`,
            );
            return;
          }
          const prettyPath = `${route.replace(/\/$/, "").split("/").map(encodeURIComponent).join("/")}/`;
          el.properties.href = withBase(prettyPath, options.basePath) + (markdown[2] ?? "");
          return;
        }
        rewriteProp(el, "href", options);
      } else if (el.tagName === "img" || el.tagName === "source") {
        rewriteProp(el, "src", options);
      } else if (el.tagName === "video" || el.tagName === "audio") {
        rewriteProp(el, "src", options);
        rewriteProp(el, "poster", options);
      }
    });
  };
}
```

### src/parser/mermaid.ts

```typescript
import type { Element, Root } from "hast";
import { toString as hastToString } from "hast-util-to-string";
import { visit } from "unist-util-visit";

export interface MermaidState {
  found: boolean;
}

/**
 * Rewrites fenced ```mermaid code blocks into `<pre class="mermaid">…</pre>`
 * nodes that the client-side mermaid runtime renders into SVG.
 *
 * Must run BEFORE rehype-pretty-code so the diagram source is left as plain
 * text instead of being syntax-highlighted. Sets `state.found` when at least
 * one diagram is present, so the caller knows to inject the mermaid script.
 */
export function rehypeMermaid(state: MermaidState) {
  return (tree: Root) => {
    visit(tree, "element", (node: Element) => {
      if (node.tagName !== "pre") return;
      const code = node.children.find(
        (c): c is Element => c.type === "element" && c.tagName === "code",
      );
      if (!code) return;
      const classes = code.properties?.className;
      const isMermaid = Array.isArray(classes) && classes.includes("language-mermaid");
      if (!isMermaid) return;

      const source = hastToString(code);
      state.found = true;
      node.properties = { className: ["mermaid"] };
      node.children = [{ type: "text", value: source }];
    });
  };
}
```

### src/parser/meta.ts

```typescript
import matter from "gray-matter";
import type { Frontmatter } from "../types.js";

export function extractMeta(raw: string): {
  content: string;
  data: Frontmatter;
} {
  const parsed = matter(raw);
  return { content: parsed.content, data: parsed.data as Frontmatter };
}
```

### src/parser/search.ts

```typescript
import type { Root, RootContent } from "hast";
import { toString as nodeText } from "hast-util-to-string";
import type { SearchSection } from "../types.js";

export function rehypeCollectSearch(sections?: SearchSection[]) {
  return (tree: Root) => {
    if (!sections) return;
    const collected = sections;
    let heading = "";
    let slug = "";
    let parts: string[] = [];
    function finish() {
      const text = parts.join("").replace(/\s+/g, " ").trim();
      if (text || heading) collected.push({ heading, slug, text });
      parts = [];
    }
    function collect(node: RootContent) {
      if (node.type === "text") parts.push(node.value);
      if (node.type !== "element") return;
      if (/^h[1-6]$/.test(node.tagName)) {
        finish();
        heading = nodeText(node);
        slug = String(node.properties.id ?? "");
        return;
      }
      if (node.tagName === "img") parts.push(String(node.properties.alt ?? ""));
      for (const child of node.children) collect(child);
      if (/^(p|li|td|th|br|div|pre|blockquote)$/.test(node.tagName)) parts.push(" ");
    }
    for (const child of tree.children) collect(child);
    finish();
  };
}
```

### src/parser/toc.ts

```typescript
import type { Element, Root } from "hast";
import { toString as hastToString } from "hast-util-to-string";
import { visit } from "unist-util-visit";
import type { TocEntry } from "../types.js";

export interface TocOptions {
  minDepth: number;
  maxDepth: number;
  collect: TocEntry[]; // flat list, nested later
}

export function rehypeCollectToc(options: TocOptions) {
  return (tree: Root) => {
    visit(tree, "element", (node: Element) => {
      const m = /^h([1-6])$/.exec(node.tagName);
      if (!m) return;
      const depth = Number(m[1]);
      if (depth < options.minDepth || depth > options.maxDepth) return;
      const id = node.properties?.id;
      if (typeof id !== "string") return;
      options.collect.push({
        depth,
        text: hastToString(node),
        slug: id,
        children: [],
      });
    });
  };
}

/** Turn a flat, ordered heading list into a nested tree by depth. */
export function nestToc(flat: TocEntry[]): TocEntry[] {
  const roots: TocEntry[] = [];
  const stack: TocEntry[] = [];
  for (const entry of flat) {
    while (stack.length && stack[stack.length - 1].depth >= entry.depth) {
      stack.pop();
    }
    if (stack.length === 0) roots.push(entry);
    else stack[stack.length - 1].children.push(entry);
    stack.push(entry);
  }
  return roots;
}
```

### src/playwright/index.ts

```typescript
import { mkdir } from "node:fs/promises";
import path from "node:path";
import type { Locator, Page, TestInfo } from "@playwright/test";
import {
  EVIDENCE_ANNOTATIONS,
  EVIDENCE_ATTACHMENT_NAME,
  type EvidenceMeta,
} from "./manifest-builder.js";

export * from "./manifest-builder.js";

/**
 * Declares evidence metadata for a test that produces verification
 * screenshots. The annotations are picked up by the evidence reporter and
 * merged into the evidence manifest.
 */
export function addEvidence(info: Pick<TestInfo, "annotations">, meta: EvidenceMeta): void {
  const entries: [string, string | undefined][] = [
    [EVIDENCE_ANNOTATIONS.title, meta.title],
    [EVIDENCE_ANNOTATIONS.shows, meta.shows],
    [EVIDENCE_ANNOTATIONS.proves, meta.proves],
  ];
  for (const [type, description] of entries) {
    if (description) info.annotations.push({ type, description });
  }
}

export interface EvidenceScreenshotOptions {
  /** Directory the PNG is written into (created recursively). */
  dir: string;
  /** Capture the full scrollable page instead of just the viewport. Defaults to true. */
  fullPage?: boolean;
  /** Clip the screenshot to this element instead of the page. */
  locator?: Locator;
  /** Extra CSS injected before capturing, e.g. to hide flaky UI. */
  style?: string;
}

const slug = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/**
 * Saves `<slug(name)>-<slug(project)>.png` into `options.dir` and records it
 * as a `static-docs-evidence` attachment so the evidence reporter can add it
 * to the manifest.
 *
 * @returns The absolute path of the written file.
 */
export async function saveEvidenceScreenshot(
  page: Page,
  info: Pick<TestInfo, "annotations" | "attach" | "project" | "outputDir">,
  name: string,
  options: EvidenceScreenshotOptions,
): Promise<string> {
  await mkdir(options.dir, { recursive: true });

  const safeName = slug(name);
  // The unnamed default project gets a stable suffix, matching the reporter.
  const projectSlug = slug(info.project.name) || "default";
  const file = `${safeName}-${projectSlug}.png`;
  const filePath = path.resolve(options.dir, file);

  const shot = {
    path: filePath,
    animations: "disabled" as const,
    ...(options.style ? { style: options.style } : {}),
  };
  if (options.locator) {
    await options.locator.screenshot(shot);
  } else {
    await page.screenshot({ ...shot, fullPage: options.fullPage ?? true });
  }

  await info.attach(EVIDENCE_ATTACHMENT_NAME, {
    body: JSON.stringify({ name: safeName, file }),
    contentType: "application/json",
  });

  return filePath;
}
```

### src/playwright/manifest-builder.ts

```typescript
import type { BrowserShot, EvidenceEntry, EvidenceManifest } from "../evidence/manifest.js";

/** Annotation types used to declare evidence metadata on a Playwright test. */
export const EVIDENCE_ANNOTATIONS = {
  title: "evidence-title",
  shows: "evidence-shows",
  proves: "evidence-proves",
} as const;

/**
 * Attachment name used to hand a written evidence screenshot from the test
 * process to the reporter.
 */
export const EVIDENCE_ATTACHMENT_NAME = "static-docs-evidence";

export type EvidenceMeta = Pick<EvidenceEntry, "title" | "shows" | "proves">;

export type RunOutcome =
  | "passed"
  | "failed"
  | "flaky"
  | "skipped"
  | "timedOut"
  | "interrupted"
  | "unknown";

export interface EvidenceAnnotation {
  type: string;
  description?: string;
}

export interface EvidenceShot {
  /** Sanitized screenshot name; becomes the evidence id in the manifest. */
  name: string;
  /** PNG file name relative to the output directory. */
  file: string;
}

/**
 * One Playwright test run (a single project/browser) with its evidence
 * annotations and the screenshots it produced. Plain data, free of Playwright
 * imports, so the builder stays unit-testable in Node.
 */
export interface EvidenceRun {
  /** Identifies the logical test across browser projects, e.g. "spec.ts::title". */
  logicalKey: string;
  specFile: string;
  testTitle: string;
  /** Playwright project name, e.g. "chromium". */
  browser: string;
  outcome: RunOutcome;
  annotations: EvidenceAnnotation[];
  shots: EvidenceShot[];
}

const STATUS_RANK: Record<RunOutcome, number> = {
  failed: 6,
  timedOut: 5,
  interrupted: 4,
  flaky: 3,
  unknown: 2,
  passed: 1,
  skipped: 0,
};

const worstOutcome = (outcomes: RunOutcome[]): RunOutcome =>
  outcomes.reduce((worst, o) => (STATUS_RANK[o] > STATUS_RANK[worst] ? o : worst));

type ManifestStatus = EvidenceEntry["status"];

/** Conservative mapping: anything that is not known-good fails the entry. */
const toManifestStatus = (outcome: RunOutcome): ManifestStatus => {
  switch (outcome) {
    case "passed":
      return "passed";
    case "flaky":
      return "flaky";
    case "skipped":
      return "skipped";
    default:
      return "failed";
  }
};

/** Reads the evidence annotations off a run; missing annotations yield empty strings. */
export function extractEvidenceMeta(annotations: EvidenceAnnotation[]): EvidenceMeta {
  const find = (type: string): string =>
    annotations.find((a) => a.type === type)?.description?.trim() ?? "";
  return {
    title: find(EVIDENCE_ANNOTATIONS.title),
    shows: find(EVIDENCE_ANNOTATIONS.shows),
    proves: find(EVIDENCE_ANNOTATIONS.proves),
  };
}

/**
 * Builds an evidence manifest from collected runs. Screenshots are grouped by
 * name across browser projects into one entry per name; the entry fails when
 * any run of the logical test failed — including browser runs that crashed
 * before taking a screenshot.
 *
 * @throws when the same screenshot name is produced by different tests.
 */
export function buildEvidenceManifest(runs: EvidenceRun[], generatedAt: string): EvidenceManifest {
  const runsByLogicalKey = new Map<string, EvidenceRun[]>();
  const producersByName = new Map<string, { run: EvidenceRun; file: string }[]>();
  for (const run of runs) {
    const list = runsByLogicalKey.get(run.logicalKey) ?? [];
    list.push(run);
    runsByLogicalKey.set(run.logicalKey, list);
    for (const shot of run.shots) {
      const producers = producersByName.get(shot.name) ?? [];
      producers.push({ run, file: shot.file });
      producersByName.set(shot.name, producers);
    }
  }

  const evidence: EvidenceEntry[] = [];
  for (const [name, producers] of producersByName) {
    const producingTests = [...new Map(producers.map((p) => [p.run.logicalKey, p.run])).values()];
    if (producingTests.length > 1) {
      const names = producingTests.map((r) => `"${r.testTitle}" (${r.specFile})`).join(", ");
      throw new Error(
        `Screenshot name "${name}" is produced by ${producingTests.length} different tests: ${names}; names must be unique`,
      );
    }
    const firstProducer = producers[0];
    if (!firstProducer) continue;
    const logicalKey = firstProducer.run.logicalKey;
    const projectRuns = runsByLogicalKey.get(logicalKey) ?? [];
    const first = projectRuns.find((r) => r.annotations.length > 0) ?? firstProducer.run;
    const meta = extractEvidenceMeta(first.annotations);

    const outcomeByBrowser = new Map<string, RunOutcome>();
    for (const run of projectRuns) outcomeByBrowser.set(run.browser, run.outcome);
    const browsers: Record<string, BrowserShot> = {};
    for (const { run, file } of producers) {
      outcomeByBrowser.set(run.browser, run.outcome);
      browsers[run.browser] = { file, status: toManifestStatus(run.outcome) };
    }

    const outcomes = [...outcomeByBrowser.values()];
    evidence.push({
      id: name,
      ...(meta.title ? { title: meta.title } : {}),
      ...(meta.shows ? { shows: meta.shows } : {}),
      ...(meta.proves ? { proves: meta.proves } : {}),
      spec: first.specFile,
      test: first.testTitle,
      status: toManifestStatus(outcomes.length > 0 ? worstOutcome(outcomes) : "unknown"),
      browsers: Object.fromEntries(Object.entries(browsers).sort(([a], [b]) => a.localeCompare(b))),
    });
  }

  evidence.sort((a, b) => a.id.localeCompare(b.id));
  return { generatedAt, evidence };
}
```

### src/playwright/reporter.ts

```typescript
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { FullConfig, Reporter, TestCase } from "@playwright/test/reporter";
import { EVIDENCE_MANIFEST_FILENAME } from "../evidence/manifest.js";
import {
  buildEvidenceManifest,
  EVIDENCE_ATTACHMENT_NAME,
  type EvidenceAnnotation,
  type EvidenceRun,
  type EvidenceShot,
  type RunOutcome,
} from "./manifest-builder.js";

export interface EvidenceReporterOptions {
  /**
   * Directory the evidence manifest is written to. Relative paths resolve
   * against the Playwright `rootDir` (the directory containing the Playwright
   * config file).
   */
  outputDir: string;
}

const mapOutcome = (outcome: ReturnType<TestCase["outcome"]>): RunOutcome => {
  switch (outcome) {
    case "expected":
      return "passed";
    case "flaky":
      return "flaky";
    case "skipped":
      return "skipped";
    default:
      return "failed";
  }
};

const dedupeAnnotations = (annotations: EvidenceAnnotation[]): EvidenceAnnotation[] => {
  const seen = new Set<string>();
  return annotations.filter((a) => {
    const key = `${a.type}:${a.description ?? ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const parseShot = (body: Buffer | string): EvidenceShot | undefined => {
  try {
    const parsed: unknown = JSON.parse(body.toString());
    const shot = parsed as Partial<EvidenceShot> | null;
    if (typeof shot?.name === "string" && typeof shot?.file === "string") {
      return { name: shot.name, file: shot.file };
    }
  } catch {
    // Malformed evidence attachments are ignored, not fatal.
  }
  return undefined;
};

/**
 * Playwright reporter that collects `static-docs-evidence` attachments and
 * evidence annotations, then writes `<outputDir>/manifest.json` at the end of
 * the run. Tests without evidence screenshots are skipped. Register it as
 * `['@krizic/static-docs/playwright/reporter', { outputDir: 'e2e-screenshots' }]`.
 */
export default class EvidenceReporter implements Reporter {
  private readonly options: EvidenceReporterOptions;
  private rootDir: string | undefined;
  private runs = new Map<string, EvidenceRun>();

  constructor(options: EvidenceReporterOptions) {
    if (!options?.outputDir) {
      throw new Error("[static-docs] evidence reporter requires an 'outputDir' option");
    }
    this.options = options;
  }

  onBegin(config: FullConfig): void {
    this.rootDir = config.rootDir;
    this.runs.clear();
  }

  // Fires after every attempt; the run record is rebuilt from all results so
  // retries accumulate attachments and annotations instead of duplicating.
  onTestEnd(test: TestCase): void {
    // The default project has no name; give it a stable browser key.
    const projectName = test.parent.project()?.name || "default";
    const key = `${test.id}::${projectName}`;
    // Spec paths are stored relative to the rootDir, like the JSON report.
    const specFile = path.relative(this.rootDir ?? process.cwd(), test.location.file);

    const shots = new Map<string, EvidenceShot>();
    const annotations: EvidenceAnnotation[] = [...test.annotations];
    for (const result of test.results) {
      annotations.push(...result.annotations);
      for (const attachment of result.attachments) {
        if (attachment.name !== EVIDENCE_ATTACHMENT_NAME || !attachment.body) continue;
        const shot = parseShot(attachment.body);
        if (shot) shots.set(shot.name, shot);
      }
    }

    this.runs.set(key, {
      logicalKey: `${specFile}::${test.title}`,
      specFile,
      testTitle: test.title,
      browser: projectName,
      outcome: mapOutcome(test.outcome()),
      annotations: dedupeAnnotations(annotations),
      shots: [...shots.values()],
    });
  }

  async onEnd(): Promise<void> {
    const manifest = buildEvidenceManifest([...this.runs.values()], new Date().toISOString());
    const outDir = path.resolve(this.rootDir ?? process.cwd(), this.options.outputDir);
    await mkdir(outDir, { recursive: true });
    const manifestPath = path.join(outDir, EVIDENCE_MANIFEST_FILENAME);
    await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
    console.log(`[static-docs] wrote ${manifestPath} (${manifest.evidence.length} evidence)`);
  }
}
```

### src/renderer/appearance.ts

```typescript
// Runs before the stylesheet so a saved choice is applied on the first paint.
export const appearanceScript = `<script>
(() => {
  const root = document.documentElement;
  const key = "static-docs:appearance:" + root.dataset.siteBase;
  const media = matchMedia("(prefers-color-scheme: dark)");
  let choice = "system";
  function apply(value) {
    choice = value === "dark" || value === "light" ? value : "system";
    root.dataset.appearance = choice;
    const effective = choice === "system" ? (media.matches ? "dark" : "light") : choice;
    if (root.dataset.colorMode !== effective) {
      root.dataset.colorMode = effective;
      document.dispatchEvent(new Event("docs-color-mode"));
    }
    for (const select of document.querySelectorAll("[data-docs-appearance]")) select.value = choice;
  }
  try { apply(localStorage.getItem(key)); }
  catch (error) { console.warn("Appearance preference unavailable:", error); apply("system"); }
  media.addEventListener("change", () => apply(choice));
  window.addEventListener("storage", event => {
    if (event.key === key || event.key === null) apply(event.newValue);
  });
  document.addEventListener("DOMContentLoaded", () => {
    for (const select of document.querySelectorAll("[data-docs-appearance]")) {
      select.value = choice;
      select.closest("footer").hidden = false;
      select.addEventListener("change", () => {
        apply(select.value);
        try {
          if (choice === "system") localStorage.removeItem(key);
          else localStorage.setItem(key, choice);
        } catch (error) { console.warn("Appearance preference could not be saved:", error); }
      });
    }
  });
})();
</script>`;

export const diagramScript = `<script>
(() => {
  const nodes = [...document.querySelectorAll("pre.mermaid")];
  const sources = nodes.map(node => node.textContent);
  let rendering = false;
  async function render() {
    if (rendering) return;
    rendering = true;
    try {
      let mode;
      do {
        mode = document.documentElement.dataset.colorMode;
        mermaid.initialize({ startOnLoad: false, theme: mode === "dark" ? "dark" : "default" });
        nodes.forEach((node, i) => {
          node.removeAttribute("data-processed");
          node.textContent = sources[i];
        });
        await mermaid.run({ nodes });
      } while (mode !== document.documentElement.dataset.colorMode);
    } finally { rendering = false; }
  }
  document.addEventListener("docs-color-mode", render);
  render();
})();
</script>`;
```

### src/renderer/layout.ts

```typescript
import { withBase } from "../utils/path.js";
import { appearanceScript, diagramScript } from "./appearance.js";

export interface LayoutData {
  title: string;
  siteName: string;
  description?: string;
  basePath: string;
  contentHtml: string;
  sidebarHtml: string;
  tocHtml: string;
  showToc: boolean;
  assetVersion?: string;
  searchIndex?: string;
  mermaid?: boolean;
  version?: string;
  fullBleed?: boolean; // content fills the main column instead of a prose article
  bodyScript?: string; // pre-rendered <script> tag appended before </body>
  headExtra?: string; // pre-rendered tags appended at the end of <head>
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Prefix a "v" only when the value starts with a bare digit (e.g. 1.2.3). */
function formatVersion(v: string): string {
  return /^\d/.test(v) ? `v${v}` : v;
}

export function htmlShell(d: LayoutData): string {
  const base = d.basePath.endsWith("/") ? d.basePath : `${d.basePath}/`;
  const themeHref =
    withBase("theme.css", d.basePath) + (d.assetVersion ? `?v=${d.assetVersion}` : "");
  const meta = d.description ? `<meta name="description" content="${esc(d.description)}">` : "";
  const tocAside =
    d.showToc && d.tocHtml
      ? `<aside class="hidden lg:block w-64 shrink-0 pl-8 py-12"><div class="sticky top-20"><p class="toc-heading">On this page</p><nav class="toc">${d.tocHtml}</nav></div></aside>`
      : "";

  const mermaidSrc = withBase("assets/mermaid.min.js", d.basePath);
  const mermaidScript = d.mermaid
    ? `<script src="${mermaidSrc}${d.assetVersion ? `?v=${d.assetVersion}` : ""}"></script>
${diagramScript}`
    : "";

  const versionBadge = d.version
    ? `<span class="site-version">${esc(formatVersion(d.version))}</span>`
    : "";
  const search = d.searchIndex
    ? `
  <div role="search" data-search-index="${esc(d.searchIndex)}" class="relative ml-auto min-w-0 w-52">
    <input type="search" aria-label="Search documentation" placeholder="Search docs…" class="w-full rounded border border-slate-300 bg-white px-3 py-1 text-sm">
    <div hidden class="absolute right-0 top-full mt-2 max-h-[60vh] w-96 max-w-[90vw] overflow-auto rounded border border-slate-200 bg-white p-3 text-sm text-slate-900 shadow-lg">
      <p role="status" class="text-slate-600"></p>
      <ul class="[&_a]:block [&_a]:rounded [&_a]:p-2 [&_a:hover]:bg-slate-100 [&_small]:block [&_small]:text-slate-600"></ul>
    </div>
  </div>
  <script defer src="${esc(withBase("assets/search.js", d.basePath))}"></script>`
    : "";

  const mainClass = d.fullBleed
    ? "min-w-0 flex-1 flex flex-col px-6 py-6 md:px-8"
    : "min-w-0 flex-1 px-6 py-12 md:px-12";
  const mainInner = d.fullBleed
    ? d.contentHtml
    : `<article class="prose prose-slate night:prose-invert max-w-none">${d.contentHtml}</article>`;
  const sidebarFooter = `<footer hidden class="shrink-0 border-t border-slate-200 py-3 text-sm text-slate-600">
    <label class="flex items-center justify-between gap-2">Appearance
      <select data-docs-appearance class="rounded border border-slate-300 bg-white px-2 py-1 text-slate-900">
        <option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option>
      </select>
    </label>
  </footer>`;

  return `<!DOCTYPE html>
<html lang="en" data-site-base="${esc(base)}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(d.title)} | ${esc(d.siteName)}</title>
${meta}
${appearanceScript}
<link rel="stylesheet" href="${themeHref}">
${d.headExtra ?? ""}
</head>
<body class="flex min-h-screen flex-col bg-white text-slate-900 antialiased">
<header class="sticky top-0 z-50 flex items-center gap-3 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur md:px-8">
  <details class="md:hidden">
    <summary class="cursor-pointer list-none select-none rounded p-2 hover:bg-slate-100 [&::-webkit-details-marker]:hidden">&#9776;</summary>
    <div class="absolute left-0 top-full flex max-h-[80dvh] w-72 flex-col border-b border-r border-slate-200 bg-white px-4 pt-4 shadow-lg">
      <nav class="site-nav min-h-0 overflow-y-auto overscroll-y-contain">${d.sidebarHtml}</nav>
      ${sidebarFooter}
    </div>
  </details>
  <a href="${base}" class="text-lg font-semibold tracking-tight">${esc(d.siteName)}</a>${versionBadge}${search}
</header>
<div class="flex w-full flex-1">
  <aside class="sticky top-16 hidden h-[calc(100dvh-4rem)] w-72 shrink-0 self-start flex-col border-r border-slate-200 px-4 pt-12 md:flex">
    <nav class="site-nav min-h-0 flex-1 overflow-y-auto overscroll-y-contain">${d.sidebarHtml}</nav>
    ${sidebarFooter}
  </aside>
  <main class="${mainClass}">${mainInner}</main>
  ${tocAside}
</div>
${mermaidScript}
${d.bodyScript ?? ""}
</body>
</html>`;
}
```

### src/renderer/page.ts

```typescript
import type { ResolvedConfig } from "../config.js";
import type { FileNode, NavNode, ParsedMarkdown } from "../types.js";
import { withBase } from "../utils/path.js";
import { htmlShell } from "./layout.js";
import { renderSidebar } from "./sidebar.js";
import { renderToc } from "./toc-panel.js";

export interface PageContext {
  file: FileNode;
  parsed: ParsedMarkdown;
  navTree: NavNode[];
  config: ResolvedConfig;
  assetVersion?: string;
  searchIndex?: string;
}

export function pageTitle(
  file: FileNode,
  config: ResolvedConfig,
  title = file.frontmatter.title,
): string {
  return String(title || file.routePath.split("/").filter(Boolean).pop() || config.siteName);
}

export function renderPage(ctx: PageContext): string {
  const { file, parsed, navTree, config } = ctx;
  const fm = parsed.frontmatter;
  const title = pageTitle(file, config, fm.title);
  const showToc = config.toc.enabled && fm.toc !== false && parsed.toc.length > 0;

  return htmlShell({
    title: String(title),
    siteName: config.siteName,
    description: fm.description ? String(fm.description) : undefined,
    basePath: config.basePath,
    contentHtml: parsed.html,
    sidebarHtml: renderSidebar(navTree, file.routePath, config.basePath),
    tocHtml: renderToc(parsed.toc),
    showToc,
    assetVersion: ctx.assetVersion,
    searchIndex: ctx.searchIndex,
    mermaid: parsed.hasMermaid,
    version: config.versionString,
  });
}

export interface ComponentPageContext {
  file: FileNode;
  navTree: NavNode[];
  config: ResolvedConfig;
  assetVersion?: string;
  searchIndex?: string;
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Render a route that mounts a pre-built web component instead of Markdown. */
export function renderComponentPage(ctx: ComponentPageContext): string {
  const { file, navTree, config } = ctx;
  const spec = file.component;
  if (!spec) {
    throw new Error(`renderComponentPage: ${file.routePath} has no component`);
  }

  const title = String(file.frontmatter.title ?? config.siteName);
  // Base-path-absolute so it resolves correctly regardless of trailing slash on the route URL.
  const src =
    withBase(`${file.routePath}/${spec.scriptFileName}`, config.basePath) +
    (ctx.assetVersion ? `?v=${ctx.assetVersion}` : "");

  return htmlShell({
    title,
    siteName: config.siteName,
    description: file.frontmatter.description ? String(file.frontmatter.description) : undefined,
    basePath: config.basePath,
    contentHtml: `<div class="wb-host"><${spec.tag}></${spec.tag}></div>`,
    sidebarHtml: renderSidebar(navTree, file.routePath, config.basePath),
    tocHtml: "",
    showToc: false,
    assetVersion: ctx.assetVersion,
    version: config.versionString,
    fullBleed: true,
    searchIndex: ctx.searchIndex,
    bodyScript: `<script type="module" src="${esc(src)}"></script>`,
  });
}
```

### src/renderer/sidebar.ts

```typescript
import type { NavNode } from "../types.js";
import { withBase } from "../utils/path.js";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function href(routePath: string, basePath: string): string {
  const url = withBase(routePath, basePath);
  // Trailing slash so relative asset URLs on the target page resolve under the route directory.
  return url.endsWith("/") ? url : `${url}/`;
}

export function renderSidebar(nav: NavNode[], currentRoute: string, basePath: string): string {
  return `<ul class="nav-list">${nav
    .map((n) => renderNode(n, currentRoute, basePath, 0))
    .join("")}</ul>`;
}

function leaf(node: NavNode, current: string, basePath: string): string {
  const active = node.routePath === current ? " nav-item-active" : "";
  // Leaf nodes always carry a routePath; group headers are the only nodes without one.
  const target = node.routePath ?? "/";
  return `<li><a class="nav-item${active}" href="${href(
    target,
    basePath,
  )}">${esc(node.title)}</a></li>`;
}

function renderNode(node: NavNode, current: string, basePath: string, depth: number): string {
  const isGroup = node.children.length > 0;
  if (!isGroup) return leaf(node, current, basePath);

  const childHtml = node.children.map((c) => renderNode(c, current, basePath, depth + 1)).join("");
  const active = node.routePath === current ? " nav-item-active" : "";

  // Top-level sections keep the small-caps header.
  if (depth === 0) {
    const header = node.routePath
      ? `<a class="nav-section-title nav-section-link${active}" href="${href(
          node.routePath,
          basePath,
        )}">${esc(node.title)}</a>`
      : `<span class="nav-section-title">${esc(node.title)}</span>`;
    return `<li class="nav-section">${header}<ul class="nav-sublist">${childHtml}</ul></li>`;
  }

  // Nested folders render as an emphasized parent with a guided branch.
  const header = node.routePath
    ? `<a class="nav-item nav-parent${active}" href="${href(
        node.routePath,
        basePath,
      )}">${esc(node.title)}</a>`
    : `<span class="nav-parent-label">${esc(node.title)}</span>`;
  return `<li class="nav-tree">${header}<ul class="nav-branch">${childHtml}</ul></li>`;
}
```

### src/renderer/toc-panel.ts

```typescript
import type { TocEntry } from "../types.js";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function renderToc(toc: TocEntry[]): string {
  if (toc.length === 0) return "";
  return `<ul class="toc-list">${toc.map(renderEntry).join("")}</ul>`;
}

function renderEntry(entry: TocEntry): string {
  const deep = entry.depth >= 4 ? " toc-link-deep" : "";
  const children = entry.children.length
    ? `<ul class="toc-sublist">${entry.children.map(renderEntry).join("")}</ul>`
    : "";
  return `<li><a class="toc-link${deep}" href="#${entry.slug}">${esc(
    entry.text,
  )}</a>${children}</li>`;
}
```

### src/router.ts

```typescript
import { readFile } from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import type { ResolvedConfig } from "./config.js";
import { EVIDENCE_MANIFEST_FILENAME, loadEvidenceManifest } from "./evidence/manifest.js";
import { scanRepo } from "./scanner.js";
import type { FileNode, Frontmatter } from "./types.js";
import { exists } from "./utils/fs.js";
import { toRoutePath } from "./utils/path.js";

/** Build FileNodes from config routes and componentRoutes, else scan the repo. */
export async function resolveRoutes(config: ResolvedConfig): Promise<FileNode[]> {
  const nodes: FileNode[] = [];
  const seen = new Set<string>();

  const markdownNodes =
    config.routes && config.routes.length > 0
      ? await markdownRouteNodes(config)
      : await scanRepo(config);

  for (const node of markdownNodes) {
    if (claim(seen, node.routePath)) nodes.push(node);
  }
  for (const node of await componentRouteNodes(config)) {
    if (claim(seen, node.routePath)) nodes.push(node);
  }
  for (const node of await evidenceGalleryNodes(config)) {
    if (claim(seen, node.routePath)) nodes.push(node);
  }
  return nodes;
}

function claim(seen: Set<string>, routePath: string): boolean {
  if (seen.has(routePath)) {
    console.warn(`[static-docs] duplicate route "${routePath}" ignored`);
    return false;
  }
  seen.add(routePath);
  return true;
}

async function markdownRouteNodes(config: ResolvedConfig): Promise<FileNode[]> {
  const nodes: FileNode[] = [];
  for (const r of config.routes ?? []) {
    const sourcePath = path.resolve(config.rootDir, r.source);
    const relativePath = path.relative(config.rootDir, sourcePath).replace(/\\/g, "/");
    const fileFm = await readFrontmatter(sourcePath);
    const frontmatter: Frontmatter = { ...fileFm, ...(r.meta as Frontmatter) };
    nodes.push({
      sourcePath,
      relativePath,
      routePath: normalizeRoute(r.path),
      frontmatter,
    });
  }
  return nodes;
}

async function componentRouteNodes(config: ResolvedConfig): Promise<FileNode[]> {
  const nodes: FileNode[] = [];
  for (const r of config.componentRoutes ?? []) {
    const routePath = normalizeRoute(r.path);
    const scriptSourceAbs = path.resolve(config.rootDir, r.script);
    if (!(await exists(scriptSourceAbs))) {
      throw new Error(`Component route "${routePath}": script not found: ${scriptSourceAbs}`);
    }
    nodes.push({
      sourcePath: "",
      relativePath: path.relative(config.rootDir, scriptSourceAbs).replace(/\\/g, "/"),
      routePath,
      frontmatter: {
        title: r.title ?? defaultTitle(routePath),
        navOrder: r.navOrder,
        navCategory: r.navCategory,
        hidden: r.hidden,
        toc: false,
      },
      component: {
        tag: r.tag,
        scriptSourceAbs,
        scriptFileName: path.basename(scriptSourceAbs),
      },
    });
  }
  return nodes;
}

async function evidenceGalleryNodes(config: ResolvedConfig): Promise<FileNode[]> {
  const nodes: FileNode[] = [];
  for (const g of config.evidenceGalleries ?? []) {
    const routePath = normalizeRoute(g.path);
    const sourceDirAbs = path.resolve(config.rootDir, g.source);
    const manifest = await loadEvidenceManifest(
      path.join(sourceDirAbs, EVIDENCE_MANIFEST_FILENAME),
    );
    nodes.push({
      sourcePath: "",
      relativePath: `${path.relative(config.rootDir, sourceDirAbs).replace(/\\/g, "/")}/${EVIDENCE_MANIFEST_FILENAME}`,
      routePath,
      frontmatter: {
        title: g.title ?? defaultTitle(routePath),
        description: g.description,
        navOrder: g.navOrder,
        navCategory: g.navCategory,
        hidden: g.hidden,
        toc: false,
      },
      evidence: { sourceDirAbs, manifest },
    });
  }
  return nodes;
}

function defaultTitle(routePath: string): string {
  const last = routePath.split("/").filter(Boolean).pop() ?? "Home";
  return last.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function normalizeRoute(p: string): string {
  const clean = p.replace(/\\/g, "/").replace(/\/+$/g, "");
  if (clean === "" || clean === "/") return "/";
  return clean.startsWith("/") ? clean : `/${clean}`;
}

async function readFrontmatter(file: string): Promise<Frontmatter> {
  try {
    const raw = await readFile(file, "utf8");
    return matter(raw).data as Frontmatter;
  } catch {
    return {};
  }
}

export { toRoutePath };
```

### src/scanner.ts

```typescript
import { readFile } from "node:fs/promises";
import path from "node:path";
import fg from "fast-glob";
import matter from "gray-matter";
import type { ResolvedConfig } from "./config.js";
import type { FileNode, Frontmatter } from "./types.js";
import { toRoutePath } from "./utils/path.js";

const DEFAULT_IGNORE = ["**/node_modules/**", "**/.git/**", "**/docs-build/**"];

export async function scanRepo(config: ResolvedConfig): Promise<FileNode[]> {
  const ignore = [...DEFAULT_IGNORE, ...config.exclude, ...config.sidebar.exclude];
  const entries = await fg("**/*.md", {
    cwd: config.rootDir,
    ignore,
    dot: false,
    onlyFiles: true,
  });
  const nodes: FileNode[] = [];
  const seen = new Map<string, string>();
  for (const rel of entries.sort()) {
    const sourcePath = path.join(config.rootDir, rel);
    const relativePath = rel.replace(/\\/g, "/");
    const fm = await readFrontmatter(sourcePath);
    const routePath = toRoutePath(relativePath);
    if (seen.has(routePath)) {
      console.warn(
        `[static-docs] route collision: "${routePath}" from ${seen.get(routePath)} and ${relativePath} (keeping first)`,
      );
      continue;
    }
    seen.set(routePath, relativePath);
    nodes.push({ sourcePath, relativePath, routePath, frontmatter: fm });
  }
  return nodes;
}

async function readFrontmatter(file: string): Promise<Frontmatter> {
  const raw = await readFile(file, "utf8");
  const { data } = matter(raw);
  return data as Frontmatter;
}
```

### src/search.ts

```typescript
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
```

### src/serve.ts

```typescript
import { once } from "node:events";
import http from "node:http";
import path from "node:path";
import chokidar from "chokidar";
import { build } from "./builder.js";
import type { ResolvedConfig } from "./config.js";
import { createStaticHandler } from "./server.js";

const reloadScript = `<script>new EventSource("/__reload").onmessage=()=>location.reload();</script>`;

function base(config: ResolvedConfig) {
  const prefix = config.basePath.split("/").filter(Boolean).join("/");
  return prefix ? `/${prefix}/` : "/";
}

function inside(root: string, file: string) {
  const rel = path.relative(root, file);
  return rel !== ".." && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

export async function serve(configPath: string, port: number, watch: boolean) {
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error("Invalid port");
  let { config } = await build(configPath);
  const handlerForConfig = () =>
    createStaticHandler({
      root: config.outputDirAbs,
      basePath: config.basePath,
      transformHtml: watch
        ? (html) => html.replace("</body>", reloadScript + "</body>")
        : undefined,
    });
  let handler = handlerForConfig();
  const clients = new Set<http.ServerResponse>();
  const server = http.createServer((req, res) => {
    if (watch && req.url === "/__reload") {
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" });
      res.write("\n");
      clients.add(res);
      res.on("close", () => clients.delete(res));
      return;
    }
    handler(req, res);
  });

  if (watch) {
    function externalInputs(cfg: ResolvedConfig) {
      return [
        ...(cfg.routes ?? []).map((r) => r.source),
        ...(cfg.componentRoutes ?? []).map((r) => r.script),
        ...(cfg.evidenceGalleries ?? []).map((g) => g.source),
        ...(cfg.customCss ? [cfg.customCss] : []),
        ...(typeof cfg.version === "object" ? [cfg.version.file] : []),
      ]
        .map((file) => path.resolve(cfg.rootDir, file))
        .filter((file) => !inside(cfg.rootDir, file));
    }
    let external = externalInputs(config);
    const watcher = chokidar.watch([config.rootDir, ...external], {
      ignoreInitial: true,
      followSymlinks: false,
      ignored: (file) =>
        inside(config.outputDirAbs, file) || [".git", "node_modules"].includes(path.basename(file)),
    });
    let running = false;
    let dirty = false;
    let timer: NodeJS.Timeout;
    async function rebuild() {
      if (running) return;
      running = true;
      try {
        while (dirty) {
          dirty = false;
          try {
            ({ config } = await build(configPath));
            handler = handlerForConfig();
            const next = externalInputs(config);
            await watcher.unwatch(external.filter((file) => !next.includes(file)));
            watcher.add(next.filter((file) => !external.includes(file)));
            external = next;
            for (const client of clients) client.write("data: reload\n\n");
          } catch (error) {
            console.error("[static-docs] rebuild failed:", error);
          }
        }
      } finally {
        running = false;
      }
    }
    watcher.on("all", () => {
      dirty = true;
      clearTimeout(timer);
      timer = setTimeout(rebuild, 100);
    });
    watcher.on("error", (err) => console.error("[static-docs] watcher error:", err));
    await once(watcher, "ready");
  }
  server.listen(port, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Expected a TCP server address");
  console.log(
    `[static-docs] ${watch ? "watching" : "serving"} → http://127.0.0.1:${address.port}${base(config)}`,
  );
}
```

### src/server.ts

```typescript
import { createReadStream } from "node:fs";
import { readFile, realpath, stat } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { loadConfig } from "./config.js";
import { exists } from "./utils/fs.js";

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".pdf": "application/pdf",
};

export interface StaticHandlerOptions {
  /** Directory to serve; resolved to an absolute path. */
  root: string;
  /**
   * URL prefix to strip before resolving, e.g. "/docs" for a site built with
   * `basePath: "/docs"`. Requests without the prefix are served as-is.
   */
  basePath?: string;
  /** Transform applied to every served HTML document (e.g. live-reload injection). */
  transformHtml?: (html: string) => string;
}

function normalizeBasePath(basePath: string | undefined): string | undefined {
  if (!basePath) return undefined;
  const clean = basePath.replace(/\/+$/g, "");
  return clean === "" || clean === "/" ? undefined : clean;
}

/**
 * Builds the canonical directory URL for a resolved directory. The location is
 * derived from the resolved filesystem path rather than echoed back from the
 * request, so it always stays a single-slash, same-origin path.
 */
function directoryLocation(
  root: string,
  basePath: string | undefined,
  candidate: string,
  query: string | undefined,
): string {
  const rel = path.relative(root, candidate);
  const p = rel === "" ? "/" : `/${rel.split(path.sep).map(encodeURIComponent).join("/")}/`;
  const withBase = basePath ? `${basePath}${p}` : p;
  return query ? `${withBase}?${query}` : withBase;
}

type ResolvedRequest = { file: string } | { redirect: string } | { status: 400 | 403 | 404 };

async function containedFile(root: string, candidate: string): Promise<ResolvedRequest> {
  const [base, file] = await Promise.all([realpath(root), realpath(candidate)]);
  const relative = path.relative(base, file);
  return relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)
    ? { status: 403 }
    : { file };
}

/**
 * Resolves a request path to a file to serve, a redirect to perform, or an
 * error status. Escapes above `root` (path traversal) yield 403, malformed
 * percent-encoding yields 400, and missing files yield 404.
 */
async function resolveRequest(
  root: string,
  basePath: string | undefined,
  url: string,
): Promise<ResolvedRequest> {
  const [rawPath = "/", query] = url.split("?");

  let urlPath = rawPath;
  if (basePath) {
    if (urlPath === basePath) urlPath = "/";
    else if (urlPath.startsWith(`${basePath}/`)) urlPath = urlPath.slice(basePath.length);
  }

  let decoded: string;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return { status: 400 };
  }

  const candidate = path.resolve(root, `.${decoded}`);
  if (candidate !== root && !candidate.startsWith(root + path.sep)) {
    return { status: 403 };
  }

  const stats = await stat(candidate).catch(() => null);
  if (!stats) return { status: 404 };

  if (stats.isDirectory()) {
    const indexFile = path.join(candidate, "index.html");
    if (!(await exists(indexFile))) return { status: 404 };

    // Directories must be requested with a trailing slash. Pages load assets
    // relatively, which the browser resolves against the parent directory when
    // the slash is missing, producing 404s. Every conventional static host
    // redirects here, so mirror that behaviour.
    if (!rawPath.endsWith("/")) {
      return { redirect: directoryLocation(root, basePath, candidate, query) };
    }
    return containedFile(root, indexFile);
  }

  return containedFile(root, candidate);
}

/**
 * Serves a directory of static files over HTTP with path-traversal
 * containment, canonical directory redirects, and optional HTML transforms.
 * All errors are answered with a response; the handler never throws.
 */
export function createStaticHandler(options: StaticHandlerOptions): http.RequestListener {
  const root = path.resolve(options.root);
  const basePath = normalizeBasePath(options.basePath);

  const handle = async (req: http.IncomingMessage, res: http.ServerResponse): Promise<void> => {
    const method = req.method ?? "GET";
    if (method !== "GET" && method !== "HEAD") {
      res.writeHead(405, {
        "Content-Type": "text/plain; charset=utf-8",
        Allow: "GET, HEAD",
      });
      res.end("405 Method Not Allowed");
      return;
    }
    const isHead = method === "HEAD";

    const resolved = await resolveRequest(root, basePath, req.url ?? "/");

    if ("status" in resolved) {
      const message = http.STATUS_CODES[resolved.status] ?? "Error";
      res.writeHead(resolved.status, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(isHead ? undefined : `${resolved.status} ${message}`);
      return;
    }

    // 302 rather than 301: a permanent redirect would be cached by the browser
    // and outlive any change to the generated site.
    if ("redirect" in resolved) {
      res.writeHead(302, { Location: resolved.redirect });
      res.end();
      return;
    }

    const ext = path.extname(resolved.file).toLowerCase();
    const type = MIME[ext] ?? "application/octet-stream";
    res.writeHead(200, { "Content-Type": type });
    if (isHead) {
      res.end();
      return;
    }
    if (ext === ".html" && options.transformHtml) {
      const html = await readFile(resolved.file, "utf8");
      res.end(options.transformHtml(html));
      return;
    }
    const stream = createReadStream(resolved.file);
    // The file can vanish between stat and open (e.g. a dev rebuild rm -rf's
    // the output dir). Headers are already sent at that point, so the only
    // sane answer is to abort the response instead of crashing the process.
    stream.on("error", () => res.destroy());
    stream.pipe(res);
  };

  return (req, res) => {
    handle(req, res).catch((err) => {
      if (!res.headersSent) {
        res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      }
      res.end(`500 Internal Server Error: ${(err as Error).message}`);
    });
  };
}

export interface ServeOptions {
  /** Path to the config file; used to resolve outputDir and basePath. */
  config?: string;
  /** Port to listen on. Defaults to 8080. */
  port?: number;
  /** Directory to serve; overrides the config's outputDir when set. */
  dir?: string;
}

/**
 * Serves the built site (or an explicit directory) over HTTP. Throws a clear
 * error when there is nothing to serve.
 */
export async function serve(options: ServeOptions = {}): Promise<http.Server> {
  let root: string;
  let basePath: string | undefined;
  if (options.dir) {
    root = path.resolve(options.dir);
  } else {
    const config = await loadConfig(options.config ?? "static-docs.config.json");
    root = config.outputDirAbs;
    basePath = config.basePath;
  }
  if (!(await exists(root))) {
    throw new Error(`Nothing to serve: ${root} does not exist. Run "static-docs build" first.`);
  }

  const port = options.port ?? 8080;
  const server = http.createServer(createStaticHandler({ root, basePath }));
  await new Promise<void>((resolvePromise, reject) => {
    server.once("error", reject);
    server.listen(port, () => {
      server.off("error", reject);
      resolvePromise();
    });
  });
  console.log(`[static-docs] serving ${root}`);
  console.log(`[static-docs] → http://localhost:${port}`);
  return server;
}
```

### src/theme.ts

```typescript
import { spawn } from "node:child_process";
import { rm } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ResolvedConfig } from "./config.js";
import { exists, outputFile } from "./utils/fs.js";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url)); // dist/ at runtime

async function themeCssPath(theme: string): Promise<string> {
  // Search dist-relative and src-relative locations.
  const candidates = [
    path.resolve(here, "themes", theme, "theme.css"),
    path.resolve(here, "..", "src", "themes", theme, "theme.css"),
  ];
  for (const c of candidates) if (await exists(c)) return c;
  throw new Error(`Theme "${theme}" CSS not found. Looked in:\n${candidates.join("\n")}`);
}

function tailwindBin(): string {
  // @tailwindcss/cli exposes a bin; resolve its package then the bin path.
  const pkgJson = require.resolve("@tailwindcss/cli/package.json");
  const dir = path.dirname(pkgJson);
  const pkg = require("@tailwindcss/cli/package.json") as {
    bin?: Record<string, string> | string;
  };
  const rel = typeof pkg.bin === "string" ? pkg.bin : pkg.bin?.tailwindcss;
  if (!rel) throw new Error("Cannot locate @tailwindcss/cli binary");
  return path.resolve(dir, rel);
}

export async function compileTheme(config: ResolvedConfig): Promise<void> {
  const themeCss = await themeCssPath(config.theme);
  const outDir = config.outputDirAbs;
  const entryPath = path.join(outDir, "_entry.css");
  const themeImport = JSON.stringify(themeCss.replace(/\\/g, "/"));
  const sourceGlob = JSON.stringify(path.join(outDir, "**/*.html").replace(/\\/g, "/"));

  let entry = `@import ${themeImport};\n@source ${sourceGlob};\n`;
  if (config.customCss) {
    const customAbs = path.resolve(config.rootDir, config.customCss);
    entry += `@import ${JSON.stringify(customAbs.replace(/\\/g, "/"))};\n`;
  }
  await outputFile(entryPath, entry);

  const outCss = path.join(outDir, "theme.css");
  await runTailwind(entryPath, outCss);
  await rm(entryPath, { force: true });
}

function runTailwind(input: string, output: string): Promise<void> {
  const bin = tailwindBin();
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [bin, "-i", input, "-o", output, "--minify"], {
      stdio: "inherit",
    });
    child.on("error", reject);
    child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`Tailwind CLI exited with code ${code}`)),
    );
  });
}
```

### src/themes/appearance.css

```css
@custom-variant night {
  &:where([data-appearance="dark"], [data-appearance="dark"] *) { @slot; }
  @media (prefers-color-scheme: dark) {
    &:where(html:not([data-appearance="light"]), html:not([data-appearance="light"]) *) { @slot; }
  }
}

:root {
  color-scheme: light;
  @variant night {
    color-scheme: dark;
    --color-white: #111827;
    --color-slate-100: #253247;
    --color-slate-200: #36445a;
    --color-slate-300: #64748b;
    --color-slate-400: #a4b2c5;
    --color-slate-500: #b2bfd0;
    --color-slate-600: #cbd5e1;
    --color-slate-700: #dce5ef;
    --color-slate-900: #f1f5f9;
    --color-brand-500: #075985;
    --color-brand-600: #7dd3fc;

    & .prose :not(pre) > code, & .prose thead {
      background: #233044;
      color: #e2e8f0;
    }
    & .prose tbody tr:nth-child(even) { background: #192334; }
    & .prose thead th { color: #e2e8f0; }
    & .prose :is(table, thead th, tbody td) { border-color: #475569; }
    & .prose mark { background: #fde68a; color: #1c1917; }
  }
}
```

### src/themes/default/index.ts

```typescript
export const meta = { name: "default", description: "Clean Tailwind docs theme" };
```

### src/themes/default/theme.css

```css
@import "tailwindcss";
@import "../appearance.css";
@plugin "@tailwindcss/typography";

@theme {
  --color-brand-500: #0ea5e9;
  --color-brand-600: #0284c7;
  --font-sans: "Inter", system-ui, sans-serif;
}

/* Site navigation */
.site-nav .nav-list,
.site-nav .nav-sublist,
.site-nav .nav-branch {
  list-style: none;
  margin: 0;
  padding: 0;
}
/* Top-level section headers (small-caps) */
.site-nav .nav-section-title {
  display: block;
  margin: 1.25rem 0 0.25rem;
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--color-slate-500);
}
.site-nav .nav-section:first-child .nav-section-title {
  margin-top: 0;
}
.site-nav a.nav-section-link:hover {
  color: var(--color-slate-900);
}
/* Leaf and parent items */
.site-nav .nav-item {
  display: block;
  padding: 0.25rem 0.5rem;
  border-radius: 0.375rem;
  font-size: 0.875rem;
  color: var(--color-slate-600);
  text-decoration: none;
}
.site-nav .nav-item:hover {
  background: var(--color-slate-100);
  color: var(--color-slate-900);
}
.site-nav .nav-item-active {
  background: var(--color-brand-500);
  color: #fff;
  font-weight: 600;
}
/* Nested folder: emphasized parent + guided branch */
.site-nav .nav-parent {
  font-weight: 600;
  color: var(--color-slate-700);
}
.site-nav .nav-parent-label {
  display: block;
  padding: 0.25rem 0.5rem;
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--color-slate-500);
}
.site-nav .nav-branch {
  margin-left: 0.5rem;
  padding-left: 0.5rem;
  border-left: 1px solid var(--color-slate-200);
}

/* Right TOC panel */
.toc-heading {
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--color-slate-500);
  margin-bottom: 0.5rem;
}
.toc .toc-list,
.toc .toc-sublist {
  list-style: none;
  margin: 0;
  padding: 0;
}
.toc .toc-sublist {
  margin-left: 0.75rem;
}
.toc .toc-link {
  display: block;
  padding: 0.15rem 0 0.15rem 0.5rem;
  font-size: 0.85rem;
  color: var(--color-slate-500);
  text-decoration: none;
  border-left: 2px solid transparent;
}
.toc .toc-link:hover {
  color: var(--color-brand-600);
  border-left-color: var(--color-brand-500);
}
.toc .toc-link-deep {
  font-size: 0.8rem;
  color: var(--color-slate-400);
}

/* Documentation version badge in the header */
.site-version {
  display: inline-block;
  padding: 0.1rem 0.5rem;
  border-radius: 9999px;
  background: var(--color-slate-100);
  color: var(--color-slate-600);
  font-size: 0.75rem;
  font-weight: 600;
  line-height: 1.4;
}

/* Headings link to themselves via rehype-autolink-headings (behavior: wrap) */
.prose :where(h1, h2, h3, h4, h5, h6) a {
  color: inherit;
  text-decoration: none;
}

/* Inline code: drop the typographic backticks, render as a subtle chip */
.prose :not(pre) > code::before,
.prose :not(pre) > code::after {
  content: "";
}
.prose :not(pre) > code {
  background: #f1f5f9;
  color: #0f172a;
  padding: 0.12em 0.35em;
  border-radius: 0.25rem;
  font-weight: 500;
  font-size: 0.85em;
}

/* Tables: bordered, filled header, zebra rows */
.prose table {
  width: 100%;
  border-collapse: collapse;
  border: 1px solid #e2e8f0;
  font-size: 0.875em;
  margin: 1.5rem 0;
}
.prose thead {
  background: #f1f5f9;
}
.prose thead th {
  padding: 0.5rem 0.75rem;
  text-align: left;
  font-weight: 600;
  color: #0f172a;
  border-bottom: 1px solid #cbd5e1;
}
.prose tbody td {
  padding: 0.5rem 0.75rem;
  vertical-align: top;
  border-top: 1px solid #e2e8f0;
  border-left: 1px solid #e2e8f0;
}
.prose tbody td:first-child {
  border-left: none;
}
.prose thead th + th {
  border-left: 1px solid #cbd5e1;
}
.prose tbody tr:nth-child(even) {
  background: #f8fafc;
}

/* Mermaid diagrams (client-rendered SVG) */
.prose pre.mermaid {
  background: none;
  color: inherit;
  padding: 0;
  margin: 1.5rem 0;
  text-align: center;
  overflow-x: auto;
}
.prose pre.mermaid:not([data-processed]) {
  visibility: hidden;
}
.prose pre.mermaid svg {
  display: inline-block;
  max-width: 100%;
  height: auto;
}

/* Host for web-component routes: fills the main content column */
.wb-host {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: calc(100vh - 3.5rem); /* viewport minus the sticky header */
  min-width: 0;
}
.wb-host > * {
  flex: 1 1 auto;
  min-height: 0;
  min-width: 0;
}
```

### src/themes/minimal/theme.css

```css
@import "tailwindcss";
@import "../appearance.css";
@plugin "@tailwindcss/typography";

@theme {
  --font-sans: system-ui, sans-serif;
}

.site-nav .nav-list,
.site-nav .nav-sublist,
.site-nav .nav-branch {
  list-style: none;
  margin: 0;
  padding: 0;
}
.site-nav .nav-item {
  display: block;
  padding: 0.2rem 0;
  color: var(--color-slate-700);
  text-decoration: none;
  font-size: 0.9rem;
}
.site-nav .nav-item:hover {
  text-decoration: underline;
}
.site-nav .nav-item-active {
  font-weight: 700;
}
.site-nav .nav-section-title {
  display: block;
  margin-top: 0.75rem;
  font-weight: 600;
  font-size: 0.8rem;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: var(--color-slate-500);
}
.site-nav .nav-section:first-child .nav-section-title {
  margin-top: 0;
}
.site-nav .nav-parent {
  font-weight: 600;
}
.site-nav .nav-parent-label {
  display: block;
  padding: 0.2rem 0;
  font-weight: 600;
  font-size: 0.85rem;
  color: var(--color-slate-500);
}
.site-nav .nav-branch {
  margin-left: 0.5rem;
  padding-left: 0.6rem;
  border-left: 1px solid var(--color-slate-200);
}
.toc-heading {
  font-weight: 600;
  font-size: 0.8rem;
  margin-bottom: 0.5rem;
}
.toc .toc-list,
.toc .toc-sublist {
  list-style: none;
  margin: 0;
  padding: 0;
}
.toc .toc-sublist {
  margin-left: 0.75rem;
}
.toc .toc-link {
  display: block;
  padding: 0.1rem 0;
  font-size: 0.85rem;
  color: var(--color-slate-600);
  text-decoration: none;
}
.toc .toc-link:hover {
  text-decoration: underline;
}

/* Documentation version badge in the header */
.site-version {
  font-size: 0.8rem;
  font-weight: 500;
  color: var(--color-slate-500);
}

/* Inline code: drop the typographic backticks */
.prose :not(pre) > code::before,
.prose :not(pre) > code::after {
  content: "";
}
.prose :not(pre) > code {
  background: #f3f4f6;
  padding: 0.1em 0.3em;
  border-radius: 0.2rem;
  font-weight: 500;
  font-size: 0.85em;
}

/* Tables: bordered with a filled header */
.prose table {
  width: 100%;
  border-collapse: collapse;
  border: 1px solid #d1d5db;
  font-size: 0.9em;
  margin: 1.25rem 0;
}
.prose thead {
  background: #f3f4f6;
}
.prose thead th {
  padding: 0.45rem 0.7rem;
  text-align: left;
  font-weight: 600;
  border-bottom: 1px solid #9ca3af;
}
.prose tbody td {
  padding: 0.45rem 0.7rem;
  vertical-align: top;
  border-top: 1px solid #e5e7eb;
}
.prose tbody tr:nth-child(even) {
  background: #f9fafb;
}

/* Mermaid diagrams (client-rendered SVG) */
.prose pre.mermaid {
  background: none;
  color: inherit;
  padding: 0;
  margin: 1.5rem 0;
  text-align: center;
  overflow-x: auto;
}
.prose pre.mermaid:not([data-processed]) {
  visibility: hidden;
}
.prose pre.mermaid svg {
  display: inline-block;
  max-width: 100%;
  height: auto;
}

/* Host for web-component routes: fills the main content column */
.wb-host {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: calc(100vh - 3.5rem); /* viewport minus the sticky header */
  min-width: 0;
}
.wb-host > * {
  flex: 1 1 auto;
  min-height: 0;
  min-width: 0;
}
```

### src/types.ts

```typescript
import type { EvidenceManifest } from "./evidence/manifest.js";

export interface Frontmatter {
  title?: string;
  description?: string;
  navOrder?: number;
  navCategory?: string;
  hidden?: boolean;
  toc?: boolean;
  layout?: string;
  [key: string]: unknown;
}

export interface ComponentSpec {
  tag: string; // custom element tag to render
  scriptSourceAbs: string; // absolute path to the pre-built bundle
  scriptFileName: string; // file name emitted next to the route's index.html
}

export interface EvidenceSpec {
  sourceDirAbs: string; // absolute path to the gallery source dir
  manifest: EvidenceManifest; // validated manifest
}

export interface FileNode {
  sourcePath: string; // absolute path to .md; "" for component routes
  relativePath: string; // relative to repo root, posix
  routePath: string; // e.g. "/guides/start" or "/" for home
  frontmatter: Frontmatter;
  component?: ComponentSpec; // set for web-component routes
  evidence?: EvidenceSpec; // set for evidence-gallery routes
}

export interface TocEntry {
  depth: number;
  text: string;
  slug: string;
  children: TocEntry[];
}

export interface NavNode {
  title: string;
  routePath?: string; // undefined for pure category folders
  order: number;
  hidden?: boolean;
  children: NavNode[];
}

export interface AssetRef {
  source: string; // absolute source path
  dest: string; // posix path relative to the output dir, e.g. "assets/media/img/a.png"
}

export interface ParsedMarkdown {
  searchSections?: SearchSection[];
  html: string;
  toc: TocEntry[];
  frontmatter: Frontmatter;
  assets: AssetRef[]; // local assets referenced in the md
  hasMermaid: boolean; // true if the page contains a mermaid diagram
}

export interface SearchSection {
  heading: string;
  slug: string;
  text: string;
}
```

### src/utils/fs.ts

```typescript
import { access, cp, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

export async function ensureDir(dir: string): Promise<void> {
  await mkdir(dir, { recursive: true });
}

export async function outputFile(file: string, data: string): Promise<void> {
  await ensureDir(path.dirname(file));
  await writeFile(file, data, "utf8");
}

export async function exists(p: string): Promise<boolean> {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

export async function copyFileEnsured(src: string, dest: string): Promise<void> {
  await ensureDir(path.dirname(dest));
  await cp(src, dest);
}
```

### src/utils/path.ts

```typescript
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
}

/** Convert a repo-relative posix md path to a pretty route path. */
export function toRoutePath(relPath: string): string {
  let p = relPath.replace(/\\/g, "/").replace(/\.md$/i, "");
  // README or index files map to their directory root
  p = p.replace(/\/(readme|index)$/i, "");
  p = p.replace(/^(readme|index)$/i, "");
  p = p.replace(/^\/+|\/+$/g, "");
  return `/${p}`; // "/" for root, "/guides/start" otherwise
}

export function outFileFor(routePath: string): string {
  const clean = routePath.replace(/^\/+|\/+$/g, "");
  return clean ? `${clean}/index.html` : "index.html";
}

/** Join basePath + routePath into a base-path-absolute URL, e.g. "/base/", "/guides/start" -> "/base/guides/start". */
export function withBase(routePath: string, basePath: string): string {
  const base = basePath.endsWith("/") ? basePath : `${basePath}/`;
  return (base + routePath.replace(/^\/+/, "")).replace(/\/+/g, "/");
}
```

### static-docs.config.json

```json
{
  "$schema": "./schema.json",
  "siteName": "StaticDocs",
  "search": { "enabled": true },
  "exclude": ["LLM.md", "docs/superpowers/**"]
}
```

### tests/build.test.ts

```typescript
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
```

### tests/config.test.ts

```typescript
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";

describe("evidenceGalleries config", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "cfg-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("parses a full evidence gallery entry", async () => {
    const p = path.join(dir, "static-docs.config.json");
    await writeFile(
      p,
      JSON.stringify({
        evidenceGalleries: [
          {
            source: "./e2e-screenshots",
            path: "/e2e-evidence",
            title: "E2E Test Evidence",
            description: "Proof",
            navCategory: "Quality",
            navOrder: 10,
            hidden: false,
          },
        ],
      }),
    );
    const cfg = await loadConfig(p);
    expect(cfg.evidenceGalleries).toHaveLength(1);
    expect(cfg.evidenceGalleries?.[0]).toMatchObject({
      source: "./e2e-screenshots",
      path: "/e2e-evidence",
      title: "E2E Test Evidence",
      navCategory: "Quality",
      navOrder: 10,
      hidden: false,
    });
  });

  it("defaults hidden to false and leaves optionals undefined", async () => {
    const p = path.join(dir, "static-docs.config.json");
    await writeFile(
      p,
      JSON.stringify({
        evidenceGalleries: [{ source: "./shots", path: "evidence" }],
      }),
    );
    const cfg = await loadConfig(p);
    expect(cfg.evidenceGalleries?.[0].hidden).toBe(false);
    expect(cfg.evidenceGalleries?.[0].title).toBeUndefined();
  });

  it("rejects an entry without source", async () => {
    const p = path.join(dir, "static-docs.config.json");
    await writeFile(p, JSON.stringify({ evidenceGalleries: [{ path: "/x" }] }));
    await expect(loadConfig(p)).rejects.toThrow("Invalid config");
  });

  it("is optional", async () => {
    const p = path.join(dir, "static-docs.config.json");
    await writeFile(p, JSON.stringify({}));
    const cfg = await loadConfig(p);
    expect(cfg.evidenceGalleries).toBeUndefined();
  });
});
```

### tests/evidence/manifest.test.ts

```typescript
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { EvidenceManifestSchema, loadEvidenceManifest } from "../../src/evidence/manifest.js";

const VALID = {
  generatedAt: "2026-09-16T13:27:10.400Z",
  evidence: [
    {
      id: "authenticated-list",
      title: "Authentifizierte Dokumentliste",
      shows: "Breadcrumbs und Dokumenttabelle",
      proves: "Angemeldete Benutzer sehen die Liste",
      spec: "specs/authenticated-list.spec.ts",
      test: "renders authenticated list",
      status: "passed",
      browsers: {
        chromium: { file: "authenticated-list-chromium.png", status: "passed" },
        firefox: { file: "authenticated-list-firefox.png", status: "failed" },
      },
    },
  ],
};

describe("EvidenceManifestSchema", () => {
  it("accepts a valid manifest and keeps unknown fields", () => {
    const raw = { ...VALID, futureField: 1 };
    raw.evidence = [{ ...VALID.evidence[0], metadata: "present" }];
    const parsed = EvidenceManifestSchema.parse(raw);
    expect(parsed.evidence[0].id).toBe("authenticated-list");
    expect((parsed.evidence[0] as Record<string, unknown>).metadata).toBe("present");
  });

  it("accepts a 0.1.5 manifest unchanged", () => {
    const parsed = EvidenceManifestSchema.parse(structuredClone(VALID));
    expect(parsed.evidence[0].title).toBe("Authentifizierte Dokumentliste");
    expect(parsed.evidence[0].status).toBe("passed");
    expect(parsed.evidence[0].browsers.firefox?.status).toBe("failed");
  });

  it("accepts entries without title/shows/proves (optional since 0.2.0)", () => {
    const raw = structuredClone(VALID);
    const entry = raw.evidence[0] as Record<string, unknown>;
    delete entry.title;
    delete entry.shows;
    delete entry.proves;
    const parsed = EvidenceManifestSchema.parse(raw);
    expect(parsed.evidence[0].id).toBe("authenticated-list");
    expect(parsed.evidence[0].title).toBeUndefined();
  });

  it("accepts flaky and skipped statuses (added in 0.2.0)", () => {
    const raw = structuredClone(VALID);
    raw.evidence[0].status = "flaky";
    raw.evidence[0].browsers.chromium.status = "skipped";
    const parsed = EvidenceManifestSchema.parse(raw);
    expect(parsed.evidence[0].status).toBe("flaky");
    expect(parsed.evidence[0].browsers.chromium?.status).toBe("skipped");
  });

  it("accepts an optional $schema field", () => {
    const raw = { ...structuredClone(VALID), $schema: "./evidence-manifest.schema.json" };
    const parsed = EvidenceManifestSchema.parse(raw);
    expect(parsed.$schema).toBe("./evidence-manifest.schema.json");
  });

  it("rejects a missing id", () => {
    const bad = structuredClone(VALID);
    delete (bad.evidence[0] as Record<string, unknown>).id;
    expect(EvidenceManifestSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects an invalid status", () => {
    const bad = structuredClone(VALID);
    (bad.evidence[0] as Record<string, unknown>).status = "exploded";
    expect(EvidenceManifestSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects an invalid per-browser status", () => {
    const bad = structuredClone(VALID);
    bad.evidence[0].browsers.chromium.status = "exploded" as never;
    expect(EvidenceManifestSchema.safeParse(bad).success).toBe(false);
  });
});

describe("loadEvidenceManifest", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "evidence-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("loads a valid manifest from disk", async () => {
    const p = path.join(dir, "manifest.json");
    await writeFile(p, JSON.stringify(VALID));
    const manifest = await loadEvidenceManifest(p);
    expect(manifest.evidence).toHaveLength(1);
  });

  it("throws a clear error when the file is missing", async () => {
    await expect(loadEvidenceManifest(path.join(dir, "manifest.json"))).rejects.toThrow(
      "Evidence manifest not found",
    );
  });

  it("throws with Zod issues when invalid", async () => {
    const p = path.join(dir, "manifest.json");
    await writeFile(p, JSON.stringify({ generatedAt: "x", evidence: [{}] }));
    await expect(loadEvidenceManifest(p)).rejects.toThrow("Invalid evidence manifest");
  });

  it("rejects duplicate evidence ids", async () => {
    const p = path.join(dir, "manifest.json");
    const dup = {
      ...VALID,
      evidence: [VALID.evidence[0], VALID.evidence[0]],
    };
    await writeFile(p, JSON.stringify(dup));
    await expect(loadEvidenceManifest(p)).rejects.toThrow(
      'duplicate evidence id "authenticated-list"',
    );
  });
});
```

### tests/playwright/manifest-builder.test.ts

```typescript
import { describe, expect, it } from "vitest";
import {
  buildEvidenceManifest,
  EVIDENCE_ANNOTATIONS,
  type EvidenceRun,
  extractEvidenceMeta,
} from "../../src/playwright/manifest-builder.js";

const GENERATED_AT = "2026-09-28T00:00:00.000Z";
const SPEC_FILE = "specs/newsletter.spec.ts";

const ANNOTATIONS = [
  { type: EVIDENCE_ANNOTATIONS.title, description: "Newsletter abonnieren" },
  { type: EVIDENCE_ANNOTATIONS.shows, description: "Der Newsletter-Tab" },
  { type: EVIDENCE_ANNOTATIONS.proves, description: "Toggle speichert den Status" },
];

function run(overrides: Partial<EvidenceRun>): EvidenceRun {
  return {
    logicalKey: `${SPEC_FILE}::toggles a newsletter`,
    specFile: SPEC_FILE,
    testTitle: "toggles a newsletter",
    browser: "chromium",
    outcome: "passed",
    annotations: ANNOTATIONS,
    shots: [],
    ...overrides,
  };
}

describe("extractEvidenceMeta", () => {
  it("extracts the three evidence annotations", () => {
    expect(extractEvidenceMeta(ANNOTATIONS)).toEqual({
      title: "Newsletter abonnieren",
      shows: "Der Newsletter-Tab",
      proves: "Toggle speichert den Status",
    });
  });

  it("returns empty strings when metadata is missing", () => {
    expect(extractEvidenceMeta([{ type: "unrelated", description: "x" }])).toEqual({
      title: "",
      shows: "",
      proves: "",
    });
  });
});

describe("buildEvidenceManifest", () => {
  it("fails the entry when another browser run of the same test fails", () => {
    const manifest = buildEvidenceManifest(
      [
        run({ shots: [{ name: "newsletter", file: "newsletter-chromium.png" }] }),
        run({ browser: "firefox", outcome: "failed" }),
      ],
      GENERATED_AT,
    );

    expect(manifest.evidence).toHaveLength(1);
    const entry = manifest.evidence[0];
    expect(entry.id).toBe("newsletter");
    expect(entry.title).toBe("Newsletter abonnieren");
    expect(entry.spec).toBe(SPEC_FILE);
    expect(entry.test).toBe("toggles a newsletter");
    expect(entry.status).toBe("failed");
    expect(entry.browsers.chromium).toEqual({
      file: "newsletter-chromium.png",
      status: "passed",
    });
    expect(entry.browsers.firefox).toBeUndefined();
  });

  it("aggregates screenshots of the same name across browser projects", () => {
    const manifest = buildEvidenceManifest(
      [
        run({ shots: [{ name: "a", file: "a-chromium.png" }] }),
        run({
          browser: "firefox",
          shots: [{ name: "a", file: "a-firefox.png" }],
        }),
      ],
      GENERATED_AT,
    );

    expect(manifest.evidence).toHaveLength(1);
    const entry = manifest.evidence[0];
    expect(entry.status).toBe("passed");
    expect(Object.keys(entry.browsers)).toEqual(["chromium", "firefox"]);
  });

  it("omits metadata fields when the test has no evidence annotations", () => {
    const manifest = buildEvidenceManifest(
      [run({ annotations: [], shots: [{ name: "a", file: "a-chromium.png" }] })],
      GENERATED_AT,
    );
    const entry = manifest.evidence[0];
    expect("title" in entry).toBe(false);
    expect("shows" in entry).toBe(false);
    expect("proves" in entry).toBe(false);
  });

  it("throws naming both tests when a name is produced by two tests", () => {
    expect(() =>
      buildEvidenceManifest(
        [
          run({ shots: [{ name: "x", file: "x-chromium.png" }] }),
          run({
            logicalKey: "specs/other.spec.ts::renders other state",
            specFile: "specs/other.spec.ts",
            testTitle: "renders other state",
            browser: "firefox",
            shots: [{ name: "x", file: "x-firefox.png" }],
          }),
        ],
        GENERATED_AT,
      ),
    ).toThrow(
      'Screenshot name "x" is produced by 2 different tests: ' +
        `"toggles a newsletter" (${SPEC_FILE}), "renders other state" (specs/other.spec.ts)`,
    );
  });

  it("maps outcomes to manifest statuses", () => {
    const cases: Array<[EvidenceRun["outcome"], string]> = [
      ["passed", "passed"],
      ["flaky", "flaky"],
      ["skipped", "skipped"],
      ["timedOut", "failed"],
      ["interrupted", "failed"],
      ["unknown", "failed"],
      ["failed", "failed"],
    ];
    for (const [outcome, status] of cases) {
      const manifest = buildEvidenceManifest(
        [run({ outcome, shots: [{ name: "a", file: "a-chromium.png" }] })],
        GENERATED_AT,
      );
      expect(manifest.evidence[0]?.status).toBe(status);
      expect(manifest.evidence[0]?.browsers.chromium?.status).toBe(status);
    }
  });

  it("marks the worst outcome across browser runs as the entry status", () => {
    const manifest = buildEvidenceManifest(
      [
        run({ shots: [{ name: "a", file: "a-chromium.png" }] }),
        run({ browser: "firefox", outcome: "flaky" }),
      ],
      GENERATED_AT,
    );
    expect(manifest.evidence[0]?.status).toBe("flaky");
  });

  it("sorts entries by id and browsers by name", () => {
    const manifest = buildEvidenceManifest(
      [
        run({ shots: [{ name: "b", file: "b-webkit.png" }], browser: "webkit" }),
        run({ shots: [{ name: "b", file: "b-chromium.png" }] }),
        run({
          logicalKey: "specs/other.spec.ts::a test",
          specFile: "specs/other.spec.ts",
          testTitle: "a test",
          shots: [{ name: "a", file: "a-chromium.png" }],
        }),
      ],
      GENERATED_AT,
    );
    expect(manifest.evidence.map((e) => e.id)).toEqual(["a", "b"]);
    expect(Object.keys(manifest.evidence[1]?.browsers ?? {})).toEqual(["chromium", "webkit"]);
  });

  it("produces an empty manifest when no run took screenshots", () => {
    const manifest = buildEvidenceManifest([run({})], GENERATED_AT);
    expect(manifest).toEqual({ generatedAt: GENERATED_AT, evidence: [] });
  });
});
```

### tests/playwright/reporter.test.ts

```typescript
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { FullConfig, TestCase, TestResult } from "@playwright/test/reporter";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { type EvidenceManifest, EvidenceManifestSchema } from "../../src/evidence/manifest.js";
import EvidenceReporter from "../../src/playwright/reporter.js";

const SPEC_FILE = "specs/newsletter.spec.ts";

const ANNOTATIONS = [
  { type: "evidence-title", description: "Newsletter abonnieren" },
  { type: "evidence-shows", description: "Der Newsletter-Tab" },
  { type: "evidence-proves", description: "Toggle speichert den Status" },
];

type FakeOutcome = ReturnType<TestCase["outcome"]>;

function evidenceAttachment(name: string, file: string): TestResult["attachments"][number] {
  return {
    name: "static-docs-evidence",
    contentType: "application/json",
    body: Buffer.from(JSON.stringify({ name, file })),
  } as TestResult["attachments"][number];
}

function fakeResult(overrides: Partial<TestResult>): TestResult {
  return { attachments: [], annotations: [], ...overrides } as TestResult;
}

function fakeTestCase(options: {
  id?: string;
  title?: string;
  file: string;
  project?: string;
  outcome: FakeOutcome;
  results: TestResult[];
  annotations?: TestCase["annotations"];
}): TestCase {
  const projectName = options.project;
  const test = {
    id: options.id ?? "t1",
    title: options.title ?? "toggles a newsletter",
    location: { file: options.file, line: 1, column: 1 },
    parent: { project: () => (projectName === undefined ? undefined : { name: projectName }) },
    annotations: options.annotations ?? [],
    results: options.results,
    outcome: () => options.outcome,
  };
  return test as unknown as TestCase;
}

describe("EvidenceReporter", () => {
  let rootDir: string;
  beforeEach(async () => {
    rootDir = await mkdtemp(path.join(tmpdir(), "static-docs-reporter-"));
  });
  afterEach(async () => {
    await rm(rootDir, { recursive: true, force: true });
  });

  async function runReporter(tests: TestCase[]): Promise<EvidenceManifest> {
    const reporter = new EvidenceReporter({ outputDir: "out" });
    reporter.onBegin({ rootDir } as FullConfig);
    for (const test of tests) reporter.onTestEnd(test);
    await reporter.onEnd();
    const raw = JSON.parse(await readFile(path.join(rootDir, "out", "manifest.json"), "utf8"));
    return EvidenceManifestSchema.parse(raw);
  }

  /** Test file paths are absolute in Playwright; the reporter relativizes them. */
  const specFile = (rel = SPEC_FILE): string => path.join(rootDir, rel);

  it("writes a manifest that passes EvidenceManifestSchema", async () => {
    const manifest = await runReporter([
      fakeTestCase({
        file: specFile(),
        project: "chromium",
        outcome: "expected",
        results: [
          fakeResult({
            annotations: ANNOTATIONS,
            attachments: [evidenceAttachment("newsletter", "newsletter-chromium.png")],
          }),
        ],
      }),
    ]);

    expect(manifest.evidence).toHaveLength(1);
    const entry = manifest.evidence[0];
    expect(entry.id).toBe("newsletter");
    expect(entry.title).toBe("Newsletter abonnieren");
    expect(entry.spec).toBe(SPEC_FILE);
    expect(entry.status).toBe("passed");
    expect(entry.browsers.chromium).toEqual({
      file: "newsletter-chromium.png",
      status: "passed",
    });
  });

  it('uses "default" as the browser key for the unnamed default project', async () => {
    const manifest = await runReporter([
      fakeTestCase({
        file: specFile(),
        outcome: "expected",
        results: [fakeResult({ attachments: [evidenceAttachment("a", "a.png")] })],
      }),
    ]);
    expect(Object.keys(manifest.evidence[0]?.browsers ?? {})).toEqual(["default"]);
  });

  it("maps outcomes: expected→passed, flaky→flaky, skipped→skipped, unexpected→failed", async () => {
    const cases: Array<[FakeOutcome, string]> = [
      ["expected", "passed"],
      ["flaky", "flaky"],
      ["skipped", "skipped"],
      ["unexpected", "failed"],
    ];
    for (const [outcome, status] of cases) {
      const manifest = await runReporter([
        fakeTestCase({
          file: specFile(),
          project: "chromium",
          outcome,
          results: [fakeResult({ attachments: [evidenceAttachment("a", "a-chromium.png")] })],
        }),
      ]);
      expect(manifest.evidence[0]?.status).toBe(status);
    }
  });

  it("collects attachments and annotations across retries", async () => {
    const manifest = await runReporter([
      fakeTestCase({
        file: specFile(),
        project: "chromium",
        outcome: "flaky",
        results: [
          fakeResult({
            attachments: [evidenceAttachment("a", "a-chromium.png")],
          }),
          fakeResult({
            annotations: ANNOTATIONS,
            attachments: [evidenceAttachment("a", "a-chromium.png")],
          }),
        ],
      }),
    ]);

    const entry = manifest.evidence[0];
    expect(entry.status).toBe("flaky");
    expect(entry.title).toBe("Newsletter abonnieren");
    expect(Object.keys(entry.browsers)).toEqual(["chromium"]);
  });

  it("skips tests without evidence screenshots", async () => {
    const manifest = await runReporter([
      fakeTestCase({
        file: specFile(),
        project: "chromium",
        outcome: "expected",
        results: [fakeResult({})],
      }),
    ]);
    expect(manifest.evidence).toEqual([]);
  });

  it("aggregates browser projects under one entry", async () => {
    const manifest = await runReporter([
      fakeTestCase({
        id: "abc-chromium",
        file: specFile(),
        project: "chromium",
        outcome: "expected",
        results: [fakeResult({ attachments: [evidenceAttachment("a", "a-chromium.png")] })],
      }),
      fakeTestCase({
        id: "abc-firefox",
        file: specFile(),
        project: "firefox",
        outcome: "unexpected",
        results: [fakeResult({ attachments: [evidenceAttachment("a", "a-firefox.png")] })],
      }),
    ]);

    expect(manifest.evidence).toHaveLength(1);
    expect(manifest.evidence[0]?.status).toBe("failed");
    expect(Object.keys(manifest.evidence[0]?.browsers ?? {})).toEqual(["chromium", "firefox"]);
  });

  it("throws when two tests produce the same screenshot name", async () => {
    await expect(
      runReporter([
        fakeTestCase({
          file: specFile(),
          project: "chromium",
          outcome: "expected",
          results: [fakeResult({ attachments: [evidenceAttachment("x", "x-chromium.png")] })],
        }),
        fakeTestCase({
          id: "t2",
          title: "renders other state",
          file: specFile("specs/other.spec.ts"),
          project: "chromium",
          outcome: "expected",
          results: [fakeResult({ attachments: [evidenceAttachment("x", "x-chromium.png")] })],
        }),
      ]),
    ).rejects.toThrow('Screenshot name "x" is produced by 2 different tests');
  });
});
```

### tests/router.test.ts

```typescript
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";
import { resolveRoutes } from "../src/router.js";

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
      },
    },
  ],
};

describe("resolveRoutes with evidenceGalleries", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "router-"));
    await mkdir(path.join(dir, "shots"), { recursive: true });
    await writeFile(path.join(dir, "shots", "manifest.json"), JSON.stringify(MANIFEST));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  async function configFor(gallery: Record<string, unknown>) {
    const p = path.join(dir, "static-docs.config.json");
    await writeFile(
      p,
      JSON.stringify({
        routes: [],
        evidenceGalleries: [gallery],
      }),
    );
    return loadConfig(p);
  }

  it("creates an evidence FileNode with normalized route and frontmatter", async () => {
    const cfg = await configFor({
      source: "./shots",
      path: "e2e-evidence",
      title: "E2E Test Evidence",
      description: "Proof",
      navCategory: "Quality",
      navOrder: 10,
    });
    const nodes = await resolveRoutes(cfg);
    const node = nodes.find((n) => n.routePath === "/e2e-evidence");
    expect(node).toBeDefined();
    expect(node?.evidence).toBeDefined();
    expect(node?.evidence?.sourceDirAbs).toBe(path.join(dir, "shots"));
    expect(node?.evidence?.manifest.evidence[0].id).toBe("empty-list");
    expect(node?.frontmatter).toMatchObject({
      title: "E2E Test Evidence",
      description: "Proof",
      navCategory: "Quality",
      navOrder: 10,
      hidden: false,
      toc: false,
    });
    expect(node?.sourcePath).toBe("");
  });

  it("derives a default title from the route path", async () => {
    const cfg = await configFor({ source: "./shots", path: "/e2e-evidence" });
    const nodes = await resolveRoutes(cfg);
    expect(nodes[0].frontmatter.title).toBe("E2e Evidence");
  });

  it("throws when the manifest is missing", async () => {
    const cfg = await configFor({ source: "./nope", path: "/evidence" });
    await expect(resolveRoutes(cfg)).rejects.toThrow("Evidence manifest not found");
  });
});
```

### tests/search.integration.mjs

```javascript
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
```

### tests/serve.integration.mjs

```javascript
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));

for (const mode of ["serve", "serve --watch", "dev"]) {
  test(`consumer CLI: ${mode}`, { timeout: 20000 }, async (t) => {
    const root = await mkdtemp(path.join(tmpdir(), "static-docs-serve-"));
    t.after(() => rm(root, { force: true, recursive: true }));
    await writeFile(
      path.join(root, "docs.json"),
      JSON.stringify({ basePath: "/manual/", outputDir: "public" }),
    );
    await writeFile(path.join(root, "README.md"), "# Original\n");
    const child = spawn(
      process.execPath,
      [cli, ...mode.split(" "), "--config", "docs.json", "--port", "0"],
      { cwd: root },
    );
    t.after(async () => {
      if (child.exitCode === null && child.signalCode === null) {
        const stopped = once(child, "exit");
        child.kill();
        await stopped;
      }
    });
    let logs = "";
    child.stderr.on("data", (chunk) => {
      logs += chunk;
    });
    const url = await new Promise((resolve, reject) => {
      child.once("exit", () => reject(new Error(logs)));
      child.stdout.on("data", (chunk) => {
        logs += chunk;
        const match = logs.match(/http:\/\/[^ \n]+:\d+\/manual\//);
        if (match) resolve(match[0]);
      });
    });
    const html = await (await fetch(url)).text();
    assert.match(html, /Original/);
    assert.equal(html.includes("new EventSource("), mode !== "serve");
    assert.equal((await fetch(new URL("theme.css", url))).status, 200);
    const extra = new URL("extra/", url);
    if (mode === "serve") {
      await writeFile(path.join(root, "extra.md"), "# Added during session");
      assert.equal((await fetch(extra)).status, 404);
      return;
    }
    const controller = new AbortController();
    t.after(() => controller.abort());
    const stream = await fetch(new URL("/__reload", url), { signal: controller.signal });
    const reader = stream.body.getReader();
    await reader.read(); // initial SSE connection
    await writeFile(path.join(root, "extra.md"), "# Added during session");
    const event = await reader.read();
    assert.match(new TextDecoder().decode(event.value), /data: reload/);
    for (let i = 0; i < 80; i++) {
      if ((await (await fetch(extra)).text()).includes("Added during session")) return;
      await delay(100);
    }
    assert.fail(`Markdown addition not served: ${logs}`);
  });
}
```

### tests/server-stream-error.test.ts

```typescript
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Simulate the stat/open race: `stat` (fs/promises, unmocked) still sees the
// file, but by the time the handler opens a read stream the file is gone
// (e.g. a dev rebuild rm -rf's the output dir). Only the file named
// "vanished.txt" fails; everything else streams normally.
vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs")>();
  return {
    ...actual,
    createReadStream: ((file: unknown) => {
      if (String(file).endsWith("vanished.txt")) {
        return new Readable({
          read() {
            this.destroy(new Error("ENOENT: file vanished between stat and open"));
          },
        });
      }
      return actual.createReadStream(file as Parameters<typeof actual.createReadStream>[0]);
    }) as typeof actual.createReadStream,
  };
});

const { createStaticHandler } = await import("../src/server.js");

describe("createStaticHandler stream errors", () => {
  let root: string;
  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), "static-docs-stream-"));
    await mkdir(root, { recursive: true });
    await writeFile(path.join(root, "index.html"), "<html><body>home</body></html>");
    await writeFile(path.join(root, "vanished.txt"), "still visible to stat");
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("destroys the response instead of crashing and keeps serving", async () => {
    const server = http.createServer(createStaticHandler({ root }));
    await new Promise<void>((resolveListen) => server.listen(0, "127.0.0.1", resolveListen));
    const address = server.address();
    const port = typeof address === "object" && address ? address.port : 0;
    const base = `http://127.0.0.1:${port}`;
    try {
      // The response is aborted mid-flight; the client sees a network failure.
      await expect(fetch(`${base}/vanished.txt`)).rejects.toThrow();
      // The server must survive and keep serving other files.
      const res = await fetch(`${base}/`);
      expect(res.status).toBe(200);
      expect(await res.text()).toContain("home");
    } finally {
      await new Promise((resolveClose) => server.close(resolveClose));
    }
  });
});
```

### tests/server.test.ts

```typescript
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createStaticHandler, type StaticHandlerOptions } from "../src/server.js";

async function withServer(
  options: StaticHandlerOptions,
  fn: (base: string) => Promise<void>,
): Promise<void> {
  const server = http.createServer(createStaticHandler(options));
  await new Promise<void>((resolveListen) => server.listen(0, "127.0.0.1", resolveListen));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolveClose) => server.close(resolveClose));
  }
}

describe("createStaticHandler", () => {
  let root: string;
  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), "static-docs-server-"));
    await mkdir(path.join(root, "sub"), { recursive: true });
    await writeFile(path.join(root, "index.html"), "<html><body>home</body></html>");
    await writeFile(path.join(root, "sub", "index.html"), "<html><body>sub</body></html>");
    await writeFile(path.join(root, "data.json"), '{"ok":true}');
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("serves index.html for the root directory", async () => {
    await withServer({ root }, async (base) => {
      const res = await fetch(`${base}/`);
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe("text/html; charset=utf-8");
      expect(await res.text()).toContain("home");
    });
  });

  it("answers 403 without file contents for encoded path traversal", async () => {
    await withServer({ root }, async (base) => {
      const res = await fetch(`${base}/%2e%2e%2f%2e%2e%2fetc%2fpasswd`);
      expect(res.status).toBe(403);
      const body = await res.text();
      expect(body).not.toContain("root:");
    });
  });

  it("answers 403 for traversal mixing plain and encoded segments", async () => {
    await withServer({ root }, async (base) => {
      const res = await fetch(`${base}/sub/..%2f..%2fetc%2fpasswd`);
      expect(res.status).toBe(403);
    });
  });

  it("answers 400 for malformed percent-encoding and keeps serving", async () => {
    await withServer({ root }, async (base) => {
      const bad = await fetch(`${base}/%`);
      expect(bad.status).toBe(400);
      // The server must survive the malformed request.
      const good = await fetch(`${base}/`);
      expect(good.status).toBe(200);
    });
  });

  it("redirects directory URLs without a trailing slash", async () => {
    await withServer({ root }, async (base) => {
      const res = await fetch(`${base}/sub`, { redirect: "manual" });
      expect(res.status).toBe(302);
      expect(res.headers.get("location")).toBe("/sub/");
      const followed = await fetch(`${base}/sub/`);
      expect(followed.status).toBe(200);
      expect(await followed.text()).toContain("sub");
    });
  });

  it("redirects the root-less basePath itself", async () => {
    await withServer({ root, basePath: "/docs" }, async (base) => {
      const res = await fetch(`${base}/docs`, { redirect: "manual" });
      expect(res.status).toBe(302);
      expect(res.headers.get("location")).toBe("/docs/");
    });
  });

  it("strips basePath before resolving and keeps it in redirects", async () => {
    await withServer({ root, basePath: "/docs" }, async (base) => {
      const page = await fetch(`${base}/docs/data.json`);
      expect(page.status).toBe(200);
      expect(await page.json()).toEqual({ ok: true });
      const redirect = await fetch(`${base}/docs/sub`, { redirect: "manual" });
      expect(redirect.status).toBe(302);
      expect(redirect.headers.get("location")).toBe("/docs/sub/");
    });
  });

  it("answers 404 for missing files", async () => {
    await withServer({ root }, async (base) => {
      const res = await fetch(`${base}/nope.png`);
      expect(res.status).toBe(404);
    });
  });

  it("serves a full MIME map", async () => {
    await withServer({ root }, async (base) => {
      const res = await fetch(`${base}/data.json`);
      expect(res.headers.get("content-type")).toBe("application/json; charset=utf-8");
    });
  });

  it("applies transformHtml to HTML but not to other files", async () => {
    await withServer(
      { root, transformHtml: (html) => html.replace("</body>", "<!--x--></body>") },
      async (base) => {
        const html = await (await fetch(`${base}/`)).text();
        expect(html).toContain("<!--x-->");
        const json = await (await fetch(`${base}/data.json`)).text();
        expect(json).not.toContain("<!--x-->");
      },
    );
  });

  it("answers HEAD with the same status and headers but no body", async () => {
    await withServer({ root }, async (base) => {
      const res = await fetch(`${base}/`, { method: "HEAD" });
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe("text/html; charset=utf-8");
      expect(await res.text()).toBe("");

      const json = await fetch(`${base}/data.json`, { method: "HEAD" });
      expect(json.status).toBe(200);
      expect(json.headers.get("content-type")).toBe("application/json; charset=utf-8");
      expect(await json.text()).toBe("");
    });
  });

  it("answers HEAD for error statuses without a body", async () => {
    await withServer({ root }, async (base) => {
      const res = await fetch(`${base}/nope.png`, { method: "HEAD" });
      expect(res.status).toBe(404);
      expect(await res.text()).toBe("");
    });
  });

  it("answers 405 with Allow for non-GET/HEAD methods", async () => {
    await withServer({ root }, async (base) => {
      const res = await fetch(`${base}/`, { method: "POST" });
      expect(res.status).toBe(405);
      expect(res.headers.get("allow")).toBe("GET, HEAD");
      // The server must survive the rejected method.
      const good = await fetch(`${base}/`);
      expect(good.status).toBe(200);
    });
  });
});
```

### tsconfig.json

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "lib": ["ES2022"],
    "strict": true,
    "declaration": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "outDir": "dist",
    "rootDir": "src"
  },
  "include": ["src"],
  "exclude": ["node_modules", "dist"]
}
```

### tsup.config.ts

```typescript
import { createRequire } from "node:module";
import { defineConfig } from "tsup";

// The config is an ES module, so createRequire avoids JSON import assertions,
// whose syntax varies across Node versions.
const pkg = createRequire(import.meta.url)("./package.json") as {
  version: string;
};

export default defineConfig({
  entry: ["src/index.ts", "src/cli.ts", "src/playwright/index.ts", "src/playwright/reporter.ts"],
  format: ["esm"],
  target: "node18",
  dts: false,
  clean: true,
  sourcemap: true,
  splitting: false,
  define: {
    __PKG_VERSION__: JSON.stringify(pkg.version),
  },
});
```

## Stats

- Files listed: 67
- Files embedded: 66 (188.0 KB)
- Skipped (binary): 0
- Skipped (over --max-bytes): 1
- Skipped (over --max-total-bytes budget): 0
- Generated in: 22ms
