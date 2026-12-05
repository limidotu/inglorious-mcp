import { describe, expect, it } from "vitest"

import { LiveLine } from "."

describe("LiveLine", () => {
  it("has the stream handlers", () => {
    expect(typeof LiveLine.streamPush).toBe("function")
  })
})
