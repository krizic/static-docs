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
