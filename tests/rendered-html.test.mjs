import assert from "node:assert/strict";
import { access, readFile, readdir } from "node:fs/promises";
import test from "node:test";

test("build produces a self-contained GitHub Pages site", async () => {
  const html = await readFile(new URL("../dist/index.html", import.meta.url), "utf8");
  assert.match(html, /<html lang="cs">/i);
  assert.match(html, /<title>Luna — menstruační kalendář<\/title>/i);
  assert.match(html, /\.\/assets\//);
  assert.match(html, /\.\/og\.png/);
  await access(new URL("../dist/og.png", import.meta.url));
  await access(new URL("../dist/favicon.png", import.meta.url));
  const assets = await readdir(new URL("../dist/assets/", import.meta.url));
  assert.ok(assets.some((file) => file.endsWith(".js")));
  assert.ok(assets.some((file) => file.endsWith(".css")));
});
