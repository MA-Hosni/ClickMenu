import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";

const componentsDirectory = fileURLToPath(new URL("../../components/", import.meta.url));

function collectTsx(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    return entry.isDirectory()
      ? collectTsx(fullPath)
      : entry.isFile() && entry.name.endsWith(".tsx")
        ? [fullPath]
        : [];
  });
}

describe("shared shadcn primitive adoption", () => {
  it("routes component action buttons through the shared Button primitive", () => {
    const nativeButtons = collectTsx(componentsDirectory).filter((file) =>
      /<button(?:\s|>)/u.test(readFileSync(file, "utf8")),
    );
    assert.deepEqual(nativeButtons, []);
  });

  it("uses the configured Base UI implementations for Button, Dialog, Sheet, Tabs, and Input", () => {
    const read = (name) => readFileSync(path.join(componentsDirectory, "ui", name), "utf8");
    assert.match(read("button.tsx"), /@base-ui\/react\/button/u);
    assert.match(read("dialog.tsx"), /@base-ui\/react\/dialog/u);
    assert.match(read("sheet.tsx"), /@base-ui\/react\/dialog/u);
    assert.match(read("tabs.tsx"), /@base-ui\/react\/tabs/u);
    assert.match(read("input.tsx"), /@base-ui\/react\/input/u);
  });
});
