import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { describe, expect, it } from "vitest"

import { extractTar } from "./release.js"

const BLOCK = 512

// One tar entry: a ustar header, then the body padded to whole blocks.
function entry(name, body, type = "0") {
  const header = Buffer.alloc(BLOCK)
  header.write(name, 0)
  header.write(`${body.length.toString(8).padStart(11, "0")}\0`, 124)
  header.write(type, 156)
  const padded = Buffer.alloc(Math.ceil(body.length / BLOCK) * BLOCK)
  Buffer.from(body).copy(padded)
  return Buffer.concat([header, padded])
}

describe("the minimal tar reader", () => {
  it("extracts files without the top folder, and skips node_modules and escapes", () => {
    const dir = mkdtempSync(join(tmpdir(), "tar-test-"))
    try {
      const tar = Buffer.concat([
        entry("root/", "", "5"),
        entry("root/a/b.txt", "hello"),
        entry("root/node_modules/x.js", "no"),
        entry("root/../../escape.txt", "no"),
        Buffer.alloc(BLOCK * 2),
      ])
      expect(extractTar(tar, dir)).toBe(1)
      expect(readFileSync(join(dir, "a/b.txt"), "utf8")).toBe("hello")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
