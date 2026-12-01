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
