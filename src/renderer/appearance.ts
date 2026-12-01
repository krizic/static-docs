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
