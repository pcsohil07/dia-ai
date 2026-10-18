import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const cwd = new URL("..", import.meta.url);
test("catalog builder works as ESM and generated catalog matches real export", () => {
  const r = spawnSync(process.execPath, ["build-catalog.js"], { cwd, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const js = fs.readFileSync(new URL("../public/catalog.js", import.meta.url), "utf8");
  const catalog = JSON.parse(js.slice(js.indexOf("const PRODUCTS = ") + 17).replace(/;\s*$/, ""));
  assert.deepEqual(
    catalog,
    JSON.parse(fs.readFileSync(new URL("../zuli_products.json", import.meta.url))),
  );
});
test("builder fails missing source or invalid price without overwriting output", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dia-build-"));
  try {
    const out = path.join(tmp, "out.json");
    fs.writeFileSync(out, "original");
    let r = spawnSync(
      process.execPath,
      ["build-catalog.js", "--source", path.join(tmp, "missing.json"), "--output", out],
      { cwd, encoding: "utf8" },
    );
    assert.equal(r.status, 1);
    assert.match(r.stderr, /source missing/);
    const src = path.join(tmp, "bad.json");
    fs.writeFileSync(
      src,
      JSON.stringify([{ id: 1, name: "Invalid", category: "x", subcategory: "x", price: "100" }]),
    );
    r = spawnSync(process.execPath, ["build-catalog.js", "--source", src, "--output", out], {
      cwd,
      encoding: "utf8",
    });
    assert.equal(r.status, 1);
    assert.equal(fs.readFileSync(out, "utf8"), "original");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
