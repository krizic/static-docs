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
