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
