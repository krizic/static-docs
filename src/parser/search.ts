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
