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
