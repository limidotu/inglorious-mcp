import { Client } from "@modelcontextprotocol/client"
import { InMemoryTransport } from "@modelcontextprotocol/server"
import { describe, expect, it } from "vitest"

import { createServer, SLIM_TOOLS } from "./index.js"

async function connect(options) {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair()
  await createServer(options).connect(serverSide)
  const client = new Client({ name: "test", version: "0.0.0" })
  await client.connect(clientSide)
  return client
}

describe("slim mode", () => {
  it("names the four tools", () => {
    expect([...SLIM_TOOLS].sort()).toEqual([
      "get-api",
      "get-example",
      "search",
      "validate-imports",
    ])
  })

  it("registers only those tools, and no resources or prompts", async () => {
    const client = await connect({ slim: true })
    const { tools } = await client.listTools()
    expect(tools.map((tool) => tool.name).sort()).toEqual(
      [...SLIM_TOOLS].sort(),
    )
    expect(client.getServerCapabilities().resources).toBeUndefined()
    expect(client.getServerCapabilities().prompts).toBeUndefined()
    await client.close()
  })

  it("still answers a slim tool", async () => {
    const client = await connect({ slim: true })
    const result = await client.callTool({
      name: "get-api",
      arguments: { specs: ["@inglorious/web/form"] },
    })
    expect(result.isError).toBeFalsy()
    expect(result.content[0].text).toMatch(/getFieldValue/)
    await client.close()
  })

  it("gives slim instructions that name no missing tool", async () => {
    const client = await connect({ slim: true })
    const text = client.getInstructions()
    expect(text).toMatch(/slim mode/)
    expect(text).toMatch(/Forge snapshot|snapshot of Forge/)
    expect(text).not.toMatch(/read-skill|create-command|read-file/)
    await client.close()
  })

  it("keeps the full server at 14 tools with resources and prompts", async () => {
    const client = await connect()
    const { tools } = await client.listTools()
    expect(tools).toHaveLength(14)
    expect(client.getServerCapabilities().resources).toBeDefined()
    expect(client.getServerCapabilities().prompts).toBeDefined()
    expect(client.getInstructions()).toMatch(/snapshot of Forge/)
    await client.close()
  })

  it.each([
    ["slim", { slim: true }],
    ["full", {}],
  ])(
    "names only registered tools in the %s instructions",
    async (_, options) => {
      const full = await connect()
      const all = (await full.listTools()).tools.map((tool) => tool.name)
      await full.close()
      const client = await connect(options)
      const registered = new Set(
        (await client.listTools()).tools.map((tool) => tool.name),
      )
      const named = all.filter((name) =>
        new RegExp(String.raw`(?<![\w-])${name}(?![\w-])`).test(
          client.getInstructions(),
        ),
      )
      expect(named.length).toBeGreaterThan(0)
      for (const name of named) expect(registered.has(name), name).toBe(true)
      await client.close()
    },
  )
})
